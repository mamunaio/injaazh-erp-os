'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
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
} from '@/app/actions/outreachActions';
import { parseRecipientCsv } from '@/lib/outreach/csvRecipients';

interface CampaignWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  senders: any[];
  templates: any[];
  onCreated: () => void;
}

const MERGE_VARS = [
  '{{name}}',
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
  const [selectedEmails, setSelectedEmails] = useState<Record<string, any>>({});
  const [csvText, setCsvText] = useState('');

  // Sequence steps
  const [steps, setSteps] = useState<
    Array<{ stepNumber: number; delayDays: number; subject: string; bodyHtml: string; sendIfNoReply: boolean }>
  >([
    {
      stepNumber: 1,
      delayDays: 0,
      subject: 'Quick question about {{company}}',
      bodyHtml:
        '<p>Hi {{name|there}},</p><p>I noticed {{company}} in {{city}} and spotted a quick opportunity around {{gap|your online visibility}}.</p><p>Open to a quick 2-minute breakdown?</p>',
      sendIfNoReply: true,
    },
  ]);

  // Options
  const [trackOpens, setTrackOpens] = useState(true);
  const [trackClicks, setTrackClicks] = useState(true);
  const [stopOnReply, setStopOnReply] = useState(true);
  const [includeUnsubscribe, setIncludeUnsubscribe] = useState(true);
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(18);
  const [timezone, setTimezone] = useState('UTC');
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

    // Preselect active senders matching mode
    const active = senders.filter((s) => s.status === 'active').map((s) => s._id);
    if (active.length > 0 && selectedSenderIds.length === 0) {
      setSelectedSenderIds([active[0]]);
    }
  }, [isOpen]);

  const filteredProspects = useMemo(() => {
    if (prospectFilter === 'All') return prospects;
    return prospects.filter((p) => p.status === prospectFilter);
  }, [prospects, prospectFilter]);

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
    if (item.suppressed) return;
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
      list.forEach((item) => {
        if (!item.suppressed) next[item.email] = item;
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
          '<p>Hi {{name|there}},</p><p>Just bumping this to the top of your inbox in case it got buried. Happy to share the details whenever convenient.</p>',
        sendIfNoReply: true,
      },
    ]);
  };

  const applyTemplateToStep = (stepIdx: number, templateId: string) => {
    const tpl = templates.find((t) => t._id === templateId);
    if (!tpl) return;
    setSteps((prev) =>
      prev.map((s, idx) =>
        idx === stepIdx ? { ...s, subject: tpl.subject, bodyHtml: tpl.bodyHtml } : s
      )
    );
    toast.success(`Applied template "${tpl.name}"`);
  };

  const handleSubmit = async (launchImmediately: boolean) => {
    if (!name.trim()) {
      toast.error('Enter a campaign name');
      return;
    }
    if (selectedSenderIds.length === 0) {
      toast.error('Select at least one sender');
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
        senderIds: selectedSenderIds,
        steps,
        schedule: {
          daysOfWeek: mode === 'cold_outreach' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6],
          startHour,
          endHour,
          timezone,
        },
        trackOpens,
        trackClicks,
        stopOnReply,
        includeUnsubscribe,
        launchImmediately,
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

  const renderPreviewText = (raw: string) => {
    const vars: Record<string, string> = {
      name: sampleRecipient.name || '',
      company: sampleRecipient.company || '',
      email: sampleRecipient.email || '',
      ...(sampleRecipient.variables || {}),
    };
    return raw.replace(/\{\{\s*([a-zA-Z0-9_]+)(?:\|([^}]*))?\s*\}\}/g, (_m, k, fb) => {
      return vars[k] ? vars[k] : fb || '';
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0e0f15] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/5 dark:border-white/10">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#6324FC] dark:text-[#00E5FF]">
              Step {step} of 3 • Outreach Campaign Builder
            </span>
            <h2 className="text-lg font-heading font-bold text-slate-900 dark:text-white">
              Create New Email Campaign
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 px-6 py-3 bg-slate-50 dark:bg-white/[0.02] border-b border-black/5 dark:border-white/5 text-xs font-semibold">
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
                    ? 'bg-[#6324FC] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="ml-auto text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {totalSelectedRecipients.length} recipients selected
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. NJ HVAC Cold Outreach — Batch 1"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#6324FC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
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
                          : 'border-black/10 dark:border-white/10 text-slate-500'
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
                          : 'border-black/10 dark:border-white/10 text-slate-500'
                      }`}
                    >
                      <Building2 size={14} /> Client Update
                    </button>
                  </div>
                </div>
              </div>

              {/* Audience Source Tabs */}
              <div className="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 dark:bg-white/[0.03] border-b border-black/5 dark:border-white/10">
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
                            ? 'bg-[#6324FC]/15 text-[#6324FC] dark:text-[#00E5FF]'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {audienceTab === 'prospects' && (
                    <div className="flex items-center gap-2">
                      <select
                        value={prospectFilter}
                        onChange={(e) => setProspectFilter(e.target.value)}
                        className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#14151f] border border-black/10 dark:border-white/10 text-xs"
                      >
                        <option value="All">All Statuses</option>
                        <option value="New">New</option>
                        <option value="Verified">Verified</option>
                        <option value="Email 1 sent">Email 1 sent</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => selectAllVisible(filteredProspects)}
                        className="h-8 px-2.5 rounded-lg bg-[#6324FC] text-white text-xs font-semibold cursor-pointer"
                      >
                        Select Visible ({filteredProspects.length})
                      </button>
                    </div>
                  )}
                  {audienceTab === 'clients' && (
                    <button
                      type="button"
                      onClick={() => selectAllVisible(clients)}
                      className="h-8 px-2.5 rounded-lg bg-[#6324FC] text-white text-xs font-semibold cursor-pointer"
                    >
                      Select All ({clients.length})
                    </button>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto p-3">
                  {loadingAudience ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 size={16} className="animate-spin" /> Loading Lead Gen & ERP contacts...
                    </div>
                  ) : audienceTab === 'csv' ? (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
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
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs font-mono focus:outline-none focus:border-[#6324FC]"
                      />
                      {csvText.trim() && (
                        <div className="mt-2 space-y-1 text-[11px]">
                          <p className="text-slate-600 dark:text-slate-300">
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {csvParse.recipients.length} valid
                            </span>
                            {csvParse.skipped.length > 0 && (
                              <span className="font-bold text-amber-600 dark:text-amber-400">
                                {' '}· {csvParse.skipped.length} skipped
                              </span>
                            )}
                            {' '}·{' '}
                            {csvParse.headers ? (
                              <>
                                header detected, variables:{' '}
                                <span className="font-mono">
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
                            <p key={`${sk.line}-${sk.value}`} className="font-mono text-amber-700 dark:text-amber-300 truncate">
                              Line {sk.line}:{' '}
                              {sk.reason === 'duplicate'
                                ? `duplicate ${sk.value}`
                                : sk.reason === 'empty'
                                  ? 'no email'
                                  : `invalid email "${sk.value}"`}
                            </p>
                          ))}
                          {csvParse.skipped.length > 5 && (
                            <p className="text-slate-500">…and {csvParse.skipped.length - 5} more</p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-black/5 dark:divide-white/5">
                      {(audienceTab === 'prospects' ? filteredProspects : clients).map((item) => {
                        const checked = Boolean(selectedEmails[item.email]);
                        return (
                          <label
                            key={`${item.sourceId}-${item.email}`}
                            title={item.suppressed ? 'On the suppression list (unsubscribed or bounced)' : undefined}
                            className={`flex items-center justify-between gap-3 py-2 px-2 rounded-lg hover:bg-black/[0.02] dark:hover:bg-white/[0.03] ${
                              item.suppressed ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={item.suppressed}
                                onChange={() => toggleRecipient(item)}
                                className="rounded border-slate-400 accent-[#6324FC]"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {item.company || item.name || item.email}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 truncate">
                                  {item.email}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                item.suppressed
                                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                  : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {item.suppressed ? 'Suppressed' : item.status}
                            </span>
                          </label>
                        );
                      })}
                      {(audienceTab === 'prospects' ? filteredProspects : clients).length === 0 && (
                        <div className="py-8 text-center text-xs text-slate-500">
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
                  <span className="text-[11px] font-semibold text-slate-500">Merge Variables:</span>
                  {MERGE_VARS.map((v) => (
                    <span
                      key={v}
                      className="px-2 py-0.5 rounded-md bg-[#6324FC]/10 text-[#6324FC] dark:text-[#00E5FF] font-mono text-[11px]"
                    >
                      {v}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="h-8 px-3 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye size={13} /> {showPreview ? 'Edit Mode' : 'Live Preview'}
                </button>
              </div>

              {steps.map((s, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-black/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#6324FC] text-white text-xs font-bold">
                        Step {idx + 1}
                      </span>
                      {idx > 0 && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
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
                            className="w-14 h-7 px-2 rounded-lg bg-white dark:bg-black/40 border border-black/10 dark:border-white/10 text-xs text-center"
                          />
                          days if no reply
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
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#14151f] border border-black/10 dark:border-white/10 text-xs"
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
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {showPreview ? (
                    <div className="p-4 rounded-xl bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 space-y-2">
                      <div className="text-xs font-semibold text-slate-500">
                        Preview for: <span className="text-slate-900 dark:text-white">{sampleRecipient.email}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Subject: {renderPreviewText(s.subject)}
                      </div>
                      <div
                        className="prose prose-sm dark:prose-invert max-w-none text-xs pt-2 border-t border-black/5 dark:border-white/10"
                        dangerouslySetInnerHTML={{ __html: renderPreviewText(s.bodyHtml) }}
                      />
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
                        className="w-full h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs focus:outline-none focus:border-[#6324FC]"
                      />
                      <textarea
                        rows={5}
                        value={s.bodyHtml}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, bodyHtml: e.target.value } : item))
                          )
                        }
                        placeholder="Write HTML or plain message using {{name}}, {{company}}..."
                        className="w-full p-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs font-mono focus:outline-none focus:border-[#6324FC]"
                      />
                    </>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={addFollowUpStep}
                className="w-full h-10 rounded-xl border border-dashed border-[#6324FC]/50 text-[#6324FC] dark:text-[#00E5FF] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#6324FC]/5 cursor-pointer"
              >
                <Plus size={14} /> Add Follow-Up Step (Auto-stops on Reply)
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Select Sender Pool (Select Multiple for Inbox Rotation)
                </h3>
                {senders.length === 0 ? (
                  <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
                    No senders configured yet. Add an SMTP or API sender in the Senders tab first.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {senders.map((s) => {
                      const active = selectedSenderIds.includes(s._id);
                      return (
                        <button
                          key={s._id}
                          type="button"
                          onClick={() => toggleSender(s._id)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                            active
                              ? 'border-[#6324FC] bg-[#6324FC]/10'
                              : 'border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {s.email} • {s.providerType.toUpperCase()}
                            </div>
                          </div>
                          {active && <CheckCircle2 size={16} className="text-[#6324FC] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Start Hour (0-23)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={startHour}
                    onChange={(e) => setStartHour(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">End Hour (0-23)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={endHour}
                    onChange={(e) => setEndHour(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Timezone</label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#14151f] border border-black/10 dark:border-white/10 text-xs"
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="America/Chicago">America/Chicago (CST)</option>
                    <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
                    <option value="Asia/Dhaka">Asia/Dhaka (BST)</option>
                    <option value="Europe/London">Europe/London (GMT)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                {[
                  { label: 'Track Opens', val: trackOpens, set: setTrackOpens },
                  { label: 'Track Clicks', val: trackClicks, set: setTrackClicks },
                  { label: 'Stop on Reply', val: stopOnReply, set: setStopOnReply },
                  { label: 'Unsubscribe Link', val: includeUnsubscribe, set: setIncludeUnsubscribe },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-2 p-3 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-[#6324FC]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-black/5 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onClose())}
            className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
          >
            {step > 1 ? 'Back' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as 2 | 3)}
                className="h-9 px-5 rounded-xl bg-[#6324FC] text-white text-xs font-bold cursor-pointer"
              >
                Continue
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(false)}
                  className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="h-9 px-5 rounded-xl bg-gradient-to-r from-[#6324FC] to-[#00B4D8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
