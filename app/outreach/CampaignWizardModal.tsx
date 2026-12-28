'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  X,
  Send,
  Users,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  Flame,
  Building2,
  Mail,
  Loader2,
  Eye,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  createOutreachCampaign,
  getAvailableAudienceSources,
  previewCampaignAudience,
} from '@/app/actions/outreachActions';
import type { History } from '@/lib/outreach/audience';
import { DEFAULT_SCHEDULE, TIME_ZONES, hourWords, mayUseSender } from '@/lib/outreach/campaignRules';
import { parseRecipientCsv } from '@/lib/outreach/csvRecipients';
import { renderStep } from '@/lib/outreach/personalize';
import { POSTAL_LINE } from '@/lib/companyInfo';
import { htmlToPlainText, isPlainHtml, mailFooter } from '@/lib/outreach/text';
import { MailFrame } from './mailbox/parts';

interface CampaignWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  senders: any[];
  templates: any[];
  /** The job that sends campaigns ran a few minutes ago. */
  automatic: boolean;
  onCreated: () => void;
}

type Preview = NonNullable<Awaited<ReturnType<typeof previewCampaignAudience>>['data']>;

/** What was done before with a person, as short as a badge has to be. */
const historyWords = (h: History): string =>
  h.kind === 'waiting'
    ? `In “${h.detail}”`
    : h.kind === 'replied'
      ? 'Replied before'
      : h.kind === 'talking'
        ? h.detail
        : `Mailed ${new Date(h.at!).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The sending hours on the clock of whoever makes the campaign. */
function hoursHere(startHour: number, endHour: number, timezone: string): string {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (here === timezone) return '';
  const now = new Date();
  const offset = (zone: string) => new Date(now.toLocaleString('en-US', { timeZone: zone })).getTime();
  const apart = Math.round((offset(here) - offset(timezone)) / 3_600_000);
  const at = (hour: number) => hourWords((((hour + apart) % 24) + 24) % 24);
  return `, which is ${at(startHour)} to ${at(endHour + 1)} for you`;
}

const MERGE_VARS = [
  '{{firstName|there}}',
  '{{name|there}}',
  '{{company}}',
  '{{city}}',
  '{{state}}',
  '{{website}}',
  '{{mapsRank}}',
  '{{rating}}',
  '{{reviewCount}}',
  '{{gap}}',
];

export default function CampaignWizardModal({
  isOpen,
  onClose,
  senders,
  templates,
  automatic,
  onCreated,
}: CampaignWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'cold_outreach' | 'client_update'>('cold_outreach');
  const [selectedSenderIds, setSelectedSenderIds] = useState<string[]>([]);

  // Audience state
  const [audienceTab, setAudienceTab] = useState<'prospects' | 'clients' | 'csv'>('prospects');
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [prospects, setProspects] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [prospectFilter, setProspectFilter] = useState('All');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [includeMailed, setIncludeMailed] = useState(false);
  const [selectedEmails, setSelectedEmails] = useState<Record<string, any>>({});
  const [csvText, setCsvText] = useState('');

  // Sequence steps
  const [steps, setSteps] = useState<
    Array<{ stepNumber: number; delayDays: number; subject: string; bodyHtml: string; sendIfNoReply: boolean }>
  >([
    {
      stepNumber: 1,
      delayDays: 0,
      subject: 'Quick question about {{company|your website}}',
      bodyHtml:
        'Hi {{firstName|there}},\n\nI noticed {{company|your business}} in {{city|your area}} and one thing stood out:\n\n{{gap|Your website could bring in more calls than it does now.}}\n\nOpen to a quick 2-minute breakdown?',
      sendIfNoReply: true,
    },
  ]);

  // Options
  // Off: both can move a mail to Promotions.
  const [trackOpens, setTrackOpens] = useState(false);
  const [trackClicks, setTrackClicks] = useState(false);
  const [stopOnReply, setStopOnReply] = useState(true);
  const [includeUnsubscribe, setIncludeUnsubscribe] = useState(true);
  const [startHour, setStartHour] = useState(DEFAULT_SCHEDULE.startHour);
  const [endHour, setEndHour] = useState(DEFAULT_SCHEDULE.endHour);
  const [timezone, setTimezone] = useState(DEFAULT_SCHEDULE.timezone);
  const [showPreview, setShowPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingAudience(true);
    getAvailableAudienceSources()
      .then((res) => {
        if (res.success && res.data) {
          setProspects(res.data.prospects || []);
          setClients(res.data.clients || []);
        }
      })
      .finally(() => setLoadingAudience(false));
  }, [isOpen]);

  const isCold = mode === 'cold_outreach';
  /** An account for the other kind of mail can't be chosen at all. */
  const usable = useMemo(() => senders.filter((s) => s.status === 'active' && mayUseSender(mode, s.usageMode)), [senders, mode]);
  const chosenSenders = usable.filter((s) => selectedSenderIds.includes(s._id));
  useEffect(() => {
    if (!isOpen) return;
    // Only an account kept for this kind of mail is chosen beforehand. One for both waits for a decision.
    const own = usable.find((s) => s.usageMode === (isCold ? 'cold' : 'client'));
    setSelectedSenderIds((ids) => (usable.some((s) => ids.includes(s._id)) || !own ? ids : [own._id]));
  }, [isOpen, usable, isCold]);

  /** Why this person can't get a cold mail, or '' */
  const blockedBy = (p: any): string =>
    p.suppressed ? 'Do not contact' : isCold && p.history && p.history.kind !== 'mailed' ? historyWords(p.history) : '';

  const filteredProspects = useMemo(
    () => prospects.filter((p) => (prospectFilter === 'All' || p.status === prospectFilter) && (!verifiedOnly || p.emailVerified === 'Yes')),
    [prospects, prospectFilter, verifiedOnly]
  );
  /** "Select" takes everyone who can be mailed for the first time to an address that is not known to be wrong. */
  const easy = (list: any[]) => list.filter((p) => !blockedBy(p) && !(isCold && p.history) && p.emailVerified !== 'No');

  const csvParse = useMemo(() => parseRecipientCsv(csvText), [csvText]);
  const csvRecipients = csvParse.recipients;

  const totalSelectedRecipients = useMemo(() => {
    const map = new Map<string, any>();
    Object.values(selectedEmails).forEach((r) => map.set(r.email, r));
    csvRecipients.forEach((r) => {
      if (!map.has(r.email)) map.set(r.email, r);
    });
    return Array.from(map.values());
  }, [selectedEmails, csvRecipients]);

  const toggleRecipient = (item: any) => {
    if (blockedBy(item) && !selectedEmails[item.email]) return;
    setSelectedEmails((prev) => {
      const next = { ...prev };
      if (next[item.email]) {
        delete next[item.email];
      } else {
        next[item.email] = item;
      }
      return next;
    });
  };

  const selectAllVisible = (list: any[]) => {
    setSelectedEmails((prev) => {
      const next = { ...prev };
      easy(list).forEach((item) => {
        next[item.email] = item;
      });
      return next;
    });
  };

  const toggleSender = (id: string) => {
    setSelectedSenderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addFollowUpStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        stepNumber: prev.length + 1,
        delayDays: 3,
        subject: `Re: ${prev[0]?.subject || 'Following up'}`,
        bodyHtml:
          'Hi {{firstName|there}},\n\nJust bumping this to the top of your inbox in case it got buried. Shall I send the details?',
        sendIfNoReply: true,
      },
    ]);
  };

  const applyTemplateToStep = (stepIdx: number, templateId: string) => {
    const tpl = templates.find((t) => t._id === templateId);
    if (!tpl) return;
    setSteps((prev) =>
      prev.map((s, idx) =>
        idx === stepIdx
          ? { ...s, subject: tpl.subject, bodyHtml: isPlainHtml(tpl.bodyHtml) ? htmlToPlainText(tpl.bodyHtml) : tpl.bodyHtml }
          : s
      )
    );
    toast.success(`Applied template "${tpl.name}"`);
  };

  // The server goes by the same check at the launch, so nobody is dropped as a surprise.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState('');
  useEffect(() => {
    if (!isOpen || step !== 3 || !totalSelectedRecipients.length) return;
    let stale = false;
    setPreview(null);
    void previewCampaignAudience({ mode, steps, recipients: totalSelectedRecipients, includeMailed }).then((res) => {
      if (stale) return;
      setPreview(res.data || null);
      setPreviewError(res.error || '');
    });
    return () => {
      stale = true;
    };
  }, [isOpen, step, mode, steps, totalSelectedRecipients, includeMailed]);
  const notVerified = totalSelectedRecipients.filter((r) => r.emailVerified && r.emailVerified !== 'Yes').length;
  const blind = steps.length > 1 && stopOnReply ? chosenSenders.filter((s) => !s.imapEnabled) : [];

  const handleSubmit = async (launchImmediately: boolean) => {
    if (!name.trim()) {
      toast.error('Enter a campaign name');
      return;
    }
    if (chosenSenders.length === 0) {
      toast.error('Choose a mail account');
      return;
    }
    if (totalSelectedRecipients.length === 0) {
      toast.error('Select at least one recipient');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createOutreachCampaign({
        name,
        mode,
        senderIds: chosenSenders.map((s) => s._id),
        steps,
        schedule: {
          daysOfWeek: isCold ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6],
          startHour,
          endHour,
          timezone,
        },
        trackOpens,
        trackClicks,
        stopOnReply,
        includeUnsubscribe,
        launchImmediately,
        includeMailed,
        recipients: totalSelectedRecipients,
      });

      if (res.success) {
        toast.success(res.message || 'Campaign created');
        onCreated();
        onClose();
      } else {
        toast.error(res.error || 'Failed to create campaign');
      }
    } catch {
      toast.error('Unexpected error creating campaign');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const sampleRecipient = totalSelectedRecipients[0] || {
    email: 'alex@acme.com',
    name: 'Alex',
    company: 'Acme Co',
    variables: { city: 'Austin', state: 'TX', gap: 'Google Maps ranking', mapsRank: '#9' },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <div>
            <span className="text-[13px] text-brand-ink">
              Step {step} of 3 • Outreach Campaign Builder
            </span>
            <h2 className="text-lg font-heading font-bold text-primary">
              Create New Email Campaign
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
          >
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 px-6 py-3 bg-surface-raised border-b border-line text-xs font-semibold">
          {[
            { id: 1, label: '1. Setup & Audience', icon: Users },
            { id: 2, label: '2. Sequence & Content', icon: Mail },
            { id: 3, label: '3. Senders & Launch', icon: Send },
          ].map((item) => {
            const Icon = item.icon;
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id as 1 | 2 | 3)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  active
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-secondary hover:bg-surface-raised'
                }`}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="ml-auto text-xs tabular-nums text-emerald-700 dark:text-emerald-300">
            {totalSelectedRecipients.length} recipients selected
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. NJ HVAC Cold Outreach — Batch 1"
                    className="control"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    Campaign Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('cold_outreach');
                        setStopOnReply(true);
                        setIncludeUnsubscribe(true);
                      }}
                      className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        mode === 'cold_outreach'
                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                          : 'border-line text-slate-500'
                      }`}
                    >
                      <Flame size={14} /> Cold Outreach
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('client_update');
                        setStopOnReply(false);
                      }}
                      className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        mode === 'client_update'
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                          : 'border-line text-slate-500'
                      }`}
                    >
                      <Building2 size={14} /> Client Update
                    </button>
                  </div>
                </div>
              </div>

              {/* Audience Source Tabs */}
              <div className="rounded-xl border border-line overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-surface-raised border-b border-line">
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'prospects', label: `Lead Gen Prospects (${prospects.length})` },
                      { id: 'clients', label: `ERP Clients (${clients.length})` },
                      { id: 'csv', label: `Paste CSV (${csvRecipients.length})` },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setAudienceTab(t.id as any)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          audienceTab === t.id
                            ? 'bg-brand/15 text-brand-ink'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {audienceTab === 'prospects' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={prospectFilter}
                        aria-label="Status of the leads"
                        onChange={(e) => setProspectFilter(e.target.value)}
                        className="control control-sm w-auto"
                      >
                        <option value="All">All Statuses</option>
                        <option value="New">New</option>
                        <option value="Verified">Verified</option>
                        <option value="Email 1 sent">Email 1 sent</option>
                      </select>
                      <label className="flex items-center gap-1.5 text-[13px] font-semibold text-secondary cursor-pointer">
                        <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="accent-brand" />
                        Verified addresses only
                      </label>
                      <button
                        type="button"
                        onClick={() => selectAllVisible(filteredProspects)}
                        title={isCold ? 'People who were mailed before, replied or wait in another campaign are not selected' : undefined}
                        className="btn btn-primary btn-sm"
                      >
                        Select {isCold ? 'new' : 'all'} ({easy(filteredProspects).length})
                      </button>
                    </div>
                  )}
                  {audienceTab === 'clients' && (
                    <button
                      type="button"
                      onClick={() => selectAllVisible(clients)}
                      className="btn btn-primary btn-sm"
                    >
                      Select All ({clients.length})
                    </button>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto p-3">
                  {loadingAudience ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-secondary">
                      <Loader2 size={16} className="animate-spin" /> Loading Lead Gen & ERP contacts...
                    </div>
                  ) : audienceTab === 'csv' ? (
                    <div className="space-y-2">
                      <p className="text-xs text-secondary">
                        Paste from Excel/Sheets or CSV. With a header row (e.g.{' '}
                        <code className="font-mono">email,name,company,website</code>) every column becomes a{' '}
                        <code className="font-mono">{'{{variable}}'}</code>; without one, columns are read as{' '}
                        <code className="font-mono">email, name, company, city</code>.
                      </p>
                      <textarea
                        rows={7}
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        placeholder={'email,name,company,city,website\njohn@acmehvac.com,John Doe,"Acme HVAC, Inc.",Newark,acmehvac.com\nsarah@brightdental.com,Sarah,Bright Dental,Jersey City,'}
                        className="control tabular-nums"
                      />
                      {csvText.trim() && (
                        <div className="mt-2 space-y-1 text-[13px]">
                          <p className="text-secondary">
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">
                              {csvParse.recipients.length} valid
                            </span>
                            {csvParse.skipped.length > 0 && (
                              <span className="font-bold text-amber-700 dark:text-amber-300">
                                {' '}· {csvParse.skipped.length} skipped
                              </span>
                            )}
                            {' '}·{' '}
                            {csvParse.headers ? (
                              <>
                                header detected, variables:{' '}
                                <span className="tabular-nums">
                                  {Array.from(
                                    new Set(csvParse.recipients.flatMap((r) => Object.keys(r.variables)))
                                  )
                                    .map((v) => `{{${v}}}`)
                                    .join(' ')}
                                </span>
                              </>
                            ) : (
                              <>no header: columns read as email, name, company, city</>
                            )}
                          </p>
                          {csvParse.skipped.slice(0, 5).map((sk) => (
                            <p key={`${sk.line}-${sk.value}`} className="tabular-nums text-amber-700 dark:text-amber-300 truncate">
                              Line {sk.line}:{' '}
                              {sk.reason === 'duplicate'
                                ? `duplicate ${sk.value}`
                                : sk.reason === 'empty'
                                  ? 'no email'
                                  : `invalid email "${sk.value}"`}
                            </p>
                          ))}
                          {csvParse.skipped.length > 5 && (
                            <p className="text-secondary">…and {csvParse.skipped.length - 5} more</p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-black/5 dark:divide-white/5">
                      {(audienceTab === 'prospects' ? filteredProspects : clients).map((item) => {
                        const checked = Boolean(selectedEmails[item.email]);
                        const blocked = blockedBy(item);
                        const before = !blocked && isCold && item.history ? historyWords(item.history) : '';
                        return (
                          <label
                            key={`${item.sourceId}-${item.email}`}
                            title={item.suppressed ? 'On the suppression list (unsubscribed or bounced)' : blocked ? 'Gets no cold mail' : undefined}
                            className={`flex items-center justify-between gap-3 py-2 px-2 rounded-lg hover:bg-surface-raised ${
                              blocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={Boolean(blocked) && !checked}
                                onChange={() => toggleRecipient(item)}
                                className="rounded border-slate-400 accent-brand"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-primary truncate">
                                  {item.company || item.name || item.email}
                                </div>
                                <div className="text-[13px] text-secondary truncate">
                                  {item.email}
                                </div>
                              </div>
                            </div>
                            <span className="flex max-w-[55%] shrink-0 flex-wrap justify-end gap-1 text-[13px] font-semibold">
                              {item.emailVerified && item.emailVerified !== 'Yes' && (
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-800 dark:text-amber-300">
                                  {item.emailVerified === 'No' ? 'Bad address' : 'Not verified'}
                                </span>
                              )}
                              <span
                                className={`max-w-48 truncate rounded-full px-2 py-0.5 ${
                                  blocked
                                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                    : before
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : 'bg-surface-raised text-secondary'
                                }`}
                              >
                                {blocked || before || item.status}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                      {(audienceTab === 'prospects' ? filteredProspects : clients).length === 0 && (
                        <div className="py-8 text-center text-xs text-secondary">
                          No contacts found in this source. You can also use Paste CSV.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-secondary">Merge Variables:</span>
                  {MERGE_VARS.map((v) => (
                    <span
                      key={v}
                      className="px-2 py-0.5 rounded-md bg-brand/10 text-brand-ink text-[13px]"
                    >
                      {v}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="btn btn-quiet btn-sm"
                >
                  <Eye size={13} /> {showPreview ? 'Edit Mode' : 'Live Preview'}
                </button>
              </div>

              {steps.map((s, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-line bg-surface-raised space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                        Step {idx + 1}
                      </span>
                      {idx > 0 && (
                        <div className="flex items-center gap-1.5 text-xs text-secondary">
                          <Clock size={13} /> Wait
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={s.delayDays}
                            onChange={(e) =>
                              setSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, delayDays: Number(e.target.value || 1) } : item
                                )
                              )
                            }
                            className="control control-sm w-14 text-center"
                          />
                          {stopOnReply ? 'days if no reply' : 'days'}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {templates.length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) applyTemplateToStep(idx, e.target.value);
                          }}
                          className="control control-sm w-auto"
                        >
                          <option value="">Load Template...</option>
                          {templates.map((t) => (
                            <option key={t._id} value={t._id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                          className="icon-btn icon-btn-danger"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {showPreview ? (
                    <div className="p-4 rounded-xl bg-surface border border-line space-y-2">
                      <div className="text-xs font-semibold text-secondary">
                        Preview for: <span className="text-primary">{sampleRecipient.email}</span>
                      </div>
                      <div className="text-sm font-bold text-primary">
                        Subject: {renderStep(s, sampleRecipient).subject}
                      </div>
                      <MailFrame html={renderStep(s, sampleRecipient).html + mailFooter({ postalLine: isCold ? POSTAL_LINE : undefined, unsubscribeUrl: includeUnsubscribe ? '#' : undefined })} pictures className="h-48" />
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={s.subject}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, subject: e.target.value } : item))
                          )
                        }
                        placeholder="Email subject..."
                        className="control"
                      />
                      <textarea
                        rows={5}
                        value={s.bodyHtml}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, bodyHtml: e.target.value } : item))
                          )
                        }
                        placeholder="Write the mail. {{firstName|there}} becomes the first name, or “there” when it is not known."
                        className="control tabular-nums"
                      />
                    </>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={addFollowUpStep}
                className="btn btn-soft w-full"
              >
                <Plus size={14} /> {stopOnReply ? 'Add a follow-up (stops when they reply)' : 'Add a follow-up'}
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-primary mb-1">Send from</h3>
                <p className="text-[13px] text-secondary mb-2">With more than one account they take turns. A follow-up comes from the account that wrote first.</p>
                {usable.length === 0 && (
                  <div role="alert" className="mb-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[14px] leading-snug text-amber-900 dark:text-amber-200">
                    {isCold
                      ? 'No mail account is kept for cold mail. Add a separate one under Mail settings and set its use to “Cold only”.'
                      : 'No mail account is kept for clients. Look at Mail settings.'}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {senders.map((s) => {
                    const fits = mayUseSender(mode, s.usageMode);
                    const can = fits && s.status === 'active';
                    const active = can && selectedSenderIds.includes(s._id);
                    return (
                      <button
                        key={s._id}
                        type="button"
                        aria-pressed={active}
                        disabled={!can}
                        onClick={() => toggleSender(s._id)}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                          active ? 'border-brand bg-brand/10' : can ? 'border-line hover:border-black/20 dark:hover:border-white/20' : 'border-line opacity-60'
                        } ${can ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-primary truncate">{s.name}</span>
                          <span className="block text-[13px] text-secondary truncate">{s.email}</span>
                          <span className="block text-[13px] text-secondary">
                            {!fits
                              ? `Kept for ${isCold ? 'clients, never used for cold mail' : 'cold mail'}`
                              : s.status !== 'active'
                                ? `Not active (${s.status})`
                                : `Up to ${s.dailyLimit} mails a day`}
                          </span>
                        </span>
                        {active && <CheckCircle2 size={16} className="text-brand-ink shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isCold ? (
                <div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <label className="block text-[13px] font-semibold text-secondary">
                      From
                      <select value={startHour} onChange={(e) => setStartHour(Number(e.target.value))} className="control mt-1">
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={h} disabled={h > endHour}>{hourWords(h)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-[13px] font-semibold text-secondary">
                      Until
                      <select value={endHour} onChange={(e) => setEndHour(Number(e.target.value))} className="control mt-1">
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={h} disabled={h < startHour}>{h === 23 ? 'Midnight' : hourWords(h + 1)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="col-span-2 block text-[13px] font-semibold text-secondary">
                      Time of the leads
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="control mt-1">
                        {TIME_ZONES.map(([zone, label]) => (
                          <option key={zone} value={zone}>{label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="mt-1.5 text-[13px] text-secondary">
                    Monday to Friday, {hourWords(startHour)} to {endHour === 23 ? 'midnight' : hourWords(endHour + 1)}{hoursHere(startHour, endHour, timezone)}.
                  </p>
                </div>
              ) : (
                <p className="text-[14px] text-secondary">Client updates go out at once, at any hour.</p>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                {[
                  { label: 'Track Opens', val: trackOpens, set: setTrackOpens },
                  { label: 'Track Clicks', val: trackClicks, set: setTrackClicks },
                  { label: 'Stop on Reply', val: stopOnReply, set: setStopOnReply },
                  { label: 'Unsubscribe Link', val: includeUnsubscribe, set: setIncludeUnsubscribe },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-2 p-3 rounded-xl border border-line text-xs font-semibold cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-brand"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
              {(trackOpens || trackClicks) && (
                <p className="text-[13px] text-amber-900 dark:text-amber-200">Tracking can move a mail to Promotions or spam.</p>
              )}

              <div className="space-y-2 rounded-xl border border-line bg-surface-raised p-4 text-[14px] leading-snug" aria-live="polite" role="region" aria-label="Before you launch">
                {!totalSelectedRecipients.length ? (
                  <p>Nobody is selected yet.</p>
                ) : previewError ? (
                  <p className="text-rose-700 dark:text-rose-300">{previewError}</p>
                ) : !preview ? (
                  <p className="flex items-center gap-2 text-secondary"><Loader2 size={14} className="animate-spin" /> Checking the people...</p>
                ) : (
                  <>
                    <p className="font-bold text-primary">{count(preview.count, 'person gets', 'people get')} this campaign.</p>
                    {preview.left.suppressed + preview.left.waiting + preview.left.replied + preview.left.talking > 0 && (
                      <p className="text-secondary">
                        Left out:{' '}
                        {[
                          preview.left.waiting && `${preview.left.waiting} in another campaign`,
                          preview.left.replied && `${preview.left.replied} replied before`,
                          preview.left.talking && `${preview.left.talking} already being talked to`,
                          preview.left.suppressed && `${preview.left.suppressed} on “Do not contact”`,
                        ].filter(Boolean).join(', ')}.
                      </p>
                    )}
                    {preview.left.mailed > 0 && (
                      <label className="flex cursor-pointer items-start gap-2">
                        <input type="checkbox" checked={includeMailed} onChange={(e) => setIncludeMailed(e.target.checked)} className="mt-1 accent-brand" />
                        <span>{count(preview.left.mailed, 'person was', 'people were')} mailed before and did not answer. Write to them again.</span>
                      </label>
                    )}
                    {[
                      !chosenSenders.length && 'No mail account is chosen above.',
                      preview.wordProblem,
                      notVerified > 0 && `${count(notVerified, 'address is', 'addresses are')} not verified. Mail that comes back harms the account.`,
                      blind.length > 0 && `${blind.map((s) => s.email).join(', ')} cannot read answers here, so follow-ups go out even to people who replied.`,
                      !automatic && 'Mail does not go out by itself yet: the sending job is not running. See Mail settings.',
                    ].filter((x): x is string => Boolean(x)).map((words) => (
                      <p key={words} className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                        <AlertTriangle size={15} className="mt-0.5 shrink-0" /> <span className="[overflow-wrap:anywhere]">{words}</span>
                      </p>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-line bg-surface-raised">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onClose())}
            className="btn btn-quiet"
          >
            {step > 1 ? 'Back' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as 2 | 3)}
                className="btn btn-primary"
              >
                Continue
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(false)}
                  className="btn btn-quiet"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={submitting || !preview?.count || Boolean(preview.wordProblem) || !chosenSenders.length}
                  onClick={() => handleSubmit(true)}
                  className="btn btn-primary"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  Launch Campaign
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
