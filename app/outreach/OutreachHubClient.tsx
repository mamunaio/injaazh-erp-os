'use client';

import { Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import { useAppearance } from '@/components/layout/AppearanceContext';
import { useUser } from '@/components/layout/UserContext';
import { useSearchParams } from 'next/navigation';
import type { Folder, MailboxList, MailboxRow, MailDraft } from '@/lib/outreach/mailboxTypes';
import Composer from './mailbox/Composer';
import MailList from './mailbox/MailList';
import Reader from './mailbox/Reader';
import SideMenu, { ViewPicker, isFolder, viewOf, type View } from './mailbox/SideMenu';
import { useMailbox } from './mailbox/useMailbox';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import React, { useMemo, useState } from 'react';
import { Send, ShieldCheck, Plus, Play, Pause, Trash2, RefreshCw, CheckCircle2, XCircle, Loader2, Edit3, X, Zap, Globe, Search, Pencil } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import toast from 'react-hot-toast';
import {
  deleteOutreachCampaign,
  deleteOutreachSender,
  deleteOutreachTemplate,
  getCampaignRecipients,
  getOutreachWorkspaceData,
  runBulkEmailVerification,
  runDomainDeliverabilityCheck,
  saveOutreachSender,
  saveOutreachTemplate,
  testOutreachSender,
  triggerManualQueueRun,
  updateCampaignStatus,
} from '@/app/actions/outreachActions';
import { mayUseSender, sendsByItself } from '@/lib/outreach/campaignRules';
import CampaignWizardModal from './CampaignWizardModal';
import SuppressionPanel from './SuppressionPanel';

interface OutreachHubData {
  senders: any[];
  templates: any[];
  campaigns: any[];
  recentEvents: any[];
  chartData: any[];
  totals: {
    totalRecipients: number;
    sent: number;
    watched: number;
    opened: number;
    clicked: number;
    replied: number;
    bounced: number;
    unsubscribed: number;
  };
  suppressionCount?: number;
  quickSendStats?: { sent: number; total: number } | null;
  /** The job that sends campaigns by itself. Null when it never ran. */
  sendingJob?: { lastRunAt: string; error: string } | null;
}

const USE_WORDS: Record<string, string> = { cold: 'Cold only', client: 'Clients only', both: 'Cold and clients' };

const agoWords = (at: string): string => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return minutes < 48 * 60 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`;
};

const NEW_SENDER = {
  _id: undefined,
  name: '',
  email: '',
  fromName: '',
  replyTo: '',
  providerType: 'smtp',
  usageMode: 'both',
  smtpHost: 'smtp.hostinger.com',
  smtpPort: 465,
  smtpSecure: true,
  smtpUser: '',
  smtpPass: '',
  imapEnabled: true,
  imapHost: 'imap.hostinger.com',
  imapPort: 993,
  imapSecure: true,
  imapUser: '',
  imapPass: '',
  apiKey: '',
  dailyLimit: 50,
  minDelaySeconds: 120,
  status: 'active',
};

type OutreachTab =
  | 'overview'
  | 'campaigns'
  | 'templates'
  | 'senders'
  | 'deliverability'
  | 'suppression'
  | 'activity';

/** The panels behind each entry of the side menu that is not a mail folder. */
const PANELS: Record<Exclude<View, Folder>, OutreachTab[]> = {
  campaigns: ['campaigns'],
  templates: ['templates'],
  results: ['overview', 'activity'],
  settings: ['senders', 'deliverability', 'suppression'],
};

function Notice({ words, action, onAction }: { words: string; action: string; onAction: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-amber-500/10 px-3.5 py-2.5 text-[14px] leading-snug text-amber-900 dark:text-amber-200">
      <span className="min-w-40 flex-1 [overflow-wrap:anywhere]">{words}</span>
      <button type="button" onClick={onAction} className="btn btn-quiet btn-sm">{action}</button>
    </p>
  );
}

export default function OutreachHubClient({ initialData, firstMail }: { initialData: OutreachHubData; firstMail: MailboxList | null }) {
  const { confirm } = useConfirm();
  const { user } = useUser();
  const { sidebarLayout, mounted } = useAppearance();
  const isDock = mounted && sidebarLayout === 'dock';
  const canWrite = user?.role !== 'viewer';
  const [data, setData] = useState<OutreachHubData>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [runningQueue, setRunningQueue] = useState(false);

  // Modals
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  /** Counts up after each campaign, so the next one starts empty and not with the same people. */
  const [campaignsMade, setCampaignsMade] = useState(0);
  /** A new mail is being written, or one from Drafts is gone on with. */
  const [writing, setWriting] = useState<{ draft?: MailDraft } | null>(null);
  const [isSenderModalOpen, setIsSenderModalOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [viewingCampaign, setViewingCampaign] = useState<any | null>(null);
  const [campaignRecipients, setCampaignRecipients] = useState<any[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  // Sender form state
  const [senderForm, setSenderForm] = useState<any>(NEW_SENDER);
  const [savingSender, setSavingSender] = useState(false);
  const [testingSenderId, setTestingSenderId] = useState<string | null>(null);

  // Template form state
  const [templateForm, setTemplateForm] = useState<any>({
    _id: undefined,
    name: '',
    category: 'cold',
    subject: '',
    bodyHtml: '',
  });
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Deliverability & Verify state
  const [domainInput, setDomainInput] = useState('');
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [domainReport, setDomainReport] = useState<any | null>(null);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyingEmails, setVerifyingEmails] = useState(false);
  const [verifyResults, setVerifyResults] = useState<any[]>([]);

  // Activity filter
  const [eventFilter, setEventFilter] = useState('all');
  const [eventSearch, setEventSearch] = useState('');

  const reloadData = async () => {
    setRefreshing(true);
    try {
      const res = await getOutreachWorkspaceData();
      if (res.success && res.data) {
        setData(res.data);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleRunQueue = async (campaignId?: string) => {
    setRunningQueue(true);
    try {
      const res = await triggerManualQueueRun(campaignId);
      if (res.success) {
        toast.success(res.message || 'Queued emails processed');
        await reloadData();
      } else {
        toast.error(res.error || 'Could not send queued emails');
      }
    } finally {
      setRunningQueue(false);
    }
  };

  // ---------- Where in Outreach we are is in the address, so Back and a reload keep the place ----------
  const params = useSearchParams();
  const view = viewOf(params.get('view'));
  const openId = isFolder(view) ? params.get('mail') || '' : '';
  const go = (to: { view?: View; mail?: string; tab?: OutreachTab }) => {
    const next = new URLSearchParams();
    const nextView = to.view || view;
    if (nextView !== 'inbox') next.set('view', nextView);
    if (to.mail) next.set('mail', to.mail);
    if (to.tab) next.set('tab', to.tab);
    const address = `/outreach${next.size ? `?${next}` : ''}`;
    // From one mail to the next Back still goes to the list.
    if (openId && to.mail) window.history.replaceState(null, '', address);
    else window.history.pushState(null, '', address);
  };
  const panels = isFolder(view) ? [] : PANELS[view];
  const activeTab = panels.find((t) => t === params.get('tab')) || panels[0];
  const setActiveTab = (tab: OutreachTab) => go({ view: (Object.keys(PANELS) as (keyof typeof PANELS)[]).find((v) => PANELS[v].includes(tab)), tab });

  const activeSenders = data.senders.filter((s) => s.status === 'active');
  const automatic = sendsByItself(data.sendingJob?.lastRunAt) && !data.sendingJob?.error;
  const jobWords = automatic
    ? `Campaigns go out by themselves. Last run ${agoWords(data.sendingJob!.lastRunAt)}.`
    : data.sendingJob?.error
      ? `Campaigns are not going out: the last run ${agoWords(data.sendingJob.lastRunAt)} failed (${data.sendingJob.error}).`
      : data.sendingJob
        ? `Campaigns are not going out by themselves: the sending job last ran ${agoWords(data.sendingJob.lastRunAt)}.`
        : 'Campaigns do not go out by themselves yet: the sending job was never started.';
  /** Why a running campaign stands still, or ''. */
  const standsStill = (c: any): string => {
    if (c.status !== 'running') return '';
    const own = data.senders.filter((s) => c.senderIds?.includes(s._id));
    if (!own.some((s) => mayUseSender(c.mode, s.usageMode))) return 'None of its mail accounts may send this kind of mail. Look at Mail settings.';
    if (!own.some((s) => s.status === 'active' && mayUseSender(c.mode, s.usageMode))) return `Its mail account is not active${own.find((s) => s.lastError)?.lastError ? `: ${own.find((s) => s.lastError).lastError}` : ''}. Test it under Mail settings.`;
    return automatic ? '' : 'It waits for the sending job, or for “Send batch”.';
  };
  const box = useMailbox({
    first: firstMail,
    folder: isFolder(view) ? view : null,
    openId,
    onOpen: (id) => go({ mail: id }),
    readsMail: data.senders.some((s) => s.imapEnabled && s.status !== 'paused'),
    canWrite,
  });
  const pickRow = (row: MailboxRow) => {
    if (row.kind === 'conversation') go({ mail: row.id });
    else if (row.kind === 'queued') go({ mail: row.conversationId || `q-${row.id}` });
    else if (row.draft.conversationId) go({ mail: row.draft.conversationId });
    else setWriting({ draft: row.draft });
  };
  const queued = box.rows?.find((r) => r.kind === 'queued' && `q-${r.id}` === openId);

  const openSenderForm = () => {
    setSenderForm(NEW_SENDER);
    setIsSenderModalOpen(true);
  };

  const applySenderPreset = (preset: 'hostinger' | 'gmail' | 'resend' | 'brevo' | 'sendgrid') => {
    if (preset === 'hostinger') {
      setSenderForm((f: any) => ({
        ...f,
        providerType: 'smtp',
        smtpHost: 'smtp.hostinger.com',
        smtpPort: 465,
        smtpSecure: true,
        imapEnabled: true,
        imapHost: 'imap.hostinger.com',
        imapPort: 993,
        imapSecure: true,
      }));
    } else if (preset === 'gmail') {
      setSenderForm((f: any) => ({
        ...f,
        providerType: 'smtp',
        smtpHost: 'smtp.gmail.com',
        smtpPort: 465,
        smtpSecure: true,
        imapEnabled: true,
        imapHost: 'imap.gmail.com',
        imapPort: 993,
        imapSecure: true,
      }));
    } else {
      setSenderForm((f: any) => ({
        ...f,
        providerType: preset,
        imapEnabled: false,
      }));
    }
  };

  const handleSaveSender = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSender(true);
    try {
      const res = await saveOutreachSender(senderForm);
      if (res.success) {
        toast.success(res.message || 'Sender saved');
        setIsSenderModalOpen(false);
        await reloadData();
      } else {
        toast.error(res.error || 'Failed to save sender');
      }
    } finally {
      setSavingSender(false);
    }
  };

  const handleTestSender = async (senderId: string) => {
    setTestingSenderId(senderId);
    try {
      const res = await testOutreachSender(senderId);
      if (res.success) {
        toast.success(res.message || 'Sender verified');
        await reloadData();
      } else {
        toast.error(res.error || 'Verification failed');
      }
    } finally {
      setTestingSenderId(null);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTemplate(true);
    try {
      const res = await saveOutreachTemplate(templateForm);
      if (res.success) {
        toast.success(res.message || 'Template saved');
        setIsTemplateModalOpen(false);
        await reloadData();
      } else {
        toast.error(res.error || 'Failed to save template');
      }
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleInspectCampaign = async (campaign: any) => {
    setViewingCampaign(campaign);
    setLoadingRecipients(true);
    try {
      const res = await getCampaignRecipients(campaign._id);
      if (res.success && res.data) {
        setCampaignRecipients(res.data);
      }
    } finally {
      setLoadingRecipients(false);
    }
  };

  const handleCheckDomain = async (domainOrEmail?: string, senderId?: string) => {
    const target = domainOrEmail || domainInput;
    if (!target.trim()) {
      toast.error('Enter a domain or email address');
      return;
    }
    setCheckingDomain(true);
    try {
      const res = await runDomainDeliverabilityCheck(target, senderId);
      if (res.success && res.data) {
        setDomainReport(res.data);
        setDomainInput(res.data.domain);
        if (senderId) await reloadData();
      } else {
        toast.error(res.error || 'Domain check failed');
      }
    } finally {
      setCheckingDomain(false);
    }
  };

  const handleVerifyEmails = async () => {
    if (!verifyInput.trim()) {
      toast.error('Paste emails to verify');
      return;
    }
    setVerifyingEmails(true);
    try {
      const res = await runBulkEmailVerification(verifyInput);
      if (res.success && res.data) {
        setVerifyResults(res.data);
      } else {
        toast.error(res.error || 'Verification failed');
      }
    } finally {
      setVerifyingEmails(false);
    }
  };

  const filteredEvents = useMemo(() => {
    return (data.recentEvents || []).filter((ev) => {
      if (eventFilter !== 'all' && ev.type !== eventFilter) return false;
      if (eventSearch.trim()) {
        const q = eventSearch.toLowerCase();
        return (
          (ev.recipientEmail || '').toLowerCase().includes(q) ||
          (ev.senderEmail || '').toLowerCase().includes(q) ||
          (ev.type || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data.recentEvents, eventFilter, eventSearch]);

  const openRate =
    data.totals.watched > 0 ? Math.min(100, Math.round((data.totals.opened / data.totals.watched) * 100)) : 0;
  const replyRate =
    data.totals.sent > 0 ? Math.round((data.totals.replied / data.totals.sent) * 100) : 0;
  const bounceRate =
    data.totals.sent > 0 ? Math.round((data.totals.bounced / data.totals.sent) * 100) : 0;

  const accountNotice = !isFolder(view) || view === 'drafts' || view === 'done' || view === 'starred' ? null : !data.senders.length ? (
    <Notice words="Connect a mail account to send and receive mail here." action="Connect" onAction={() => { go({ view: 'settings' }); openSenderForm(); }} />
  ) : box.checkErrors.length ? (
    <Notice words={`${box.checkErrors[0].email} could not be read: ${box.checkErrors[0].error}`} action="Mail settings" onAction={() => go({ view: 'settings' })} />
  ) : view === 'inbox' && !data.senders.some((s) => s.imapEnabled) ? (
    <Notice words="Replies do not come in here yet: reading mail (IMAP) is off for your account." action="Mail settings" onAction={() => go({ view: 'settings' })} />
  ) : null;

  return (
    <div className={`mx-auto flex w-full max-w-[1600px] flex-col gap-3 text-primary ${isDock ? 'lg:h-[calc(100dvh-184px)]' : 'lg:-mb-20 lg:h-[calc(100dvh-104px)]'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <h1 className="text-lg font-extrabold leading-tight sm:text-xl">Outreach</h1>
        <label className="relative order-last w-full sm:order-none sm:mx-auto sm:w-auto sm:max-w-[460px] sm:flex-1">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            type="search"
            value={box.search}
            onChange={(e) => {
              box.setSearch(e.target.value);
              if (!isFolder(view)) go({ view: 'inbox' });
              else if (openId) go({});
            }}
            placeholder="Search people, companies, mail"
            aria-label="Search mail"
            autoComplete="off"
            className="control pl-10"
          />
        </label>
        <ViewPicker view={view} counts={box.counts} onPick={(v) => { box.setSearch(''); go({ view: v }); }} />
        {canWrite && (
          <button type="button" onClick={() => setWriting({})} className={`${primaryButton} ml-auto sm:ml-0`}><Pencil /> New mail</button>
        )}
      </div>

      <div className="-mx-3 min-h-0 flex-1 border-y border-line bg-surface sm:mx-0 sm:overflow-hidden sm:rounded-2xl sm:border-x lg:grid lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)] xl:grid-cols-[208px_minmax(0,1fr)]">
        <SideMenu view={view} counts={box.counts} senders={activeSenders} onPick={(v) => { box.setSearch(''); go({ view: v }); }} />
        {isFolder(view) ? (
          <div className="min-h-0 lg:grid lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            <MailList box={box} folder={view} openId={openId} onPick={pickRow} notice={accountNotice} />
            <Reader
              box={box}
              openId={openId}
              queued={queued?.kind === 'queued' ? queued : undefined}
              templates={data.templates}
              canWrite={canWrite}
              onClose={() => go({})}
              onSettings={() => go({ view: 'settings' })}
            />
          </div>
        ) : (
          <div className="min-h-0 space-y-5 bg-background/40 p-3 sm:p-5 lg:overflow-y-auto lg:pb-24">
            <PageHeader title={{ campaigns: 'Campaigns', templates: 'Templates', results: 'Results', settings: 'Mail settings' }[view]}>
              {view === 'campaigns' && (
                <>
                  <button type="button" onClick={() => handleRunQueue()} disabled={runningQueue} className={quietButton}>
                    {runningQueue ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send queued emails
                  </button>
                  <button type="button" onClick={() => setIsCampaignModalOpen(true)} className={primaryButton}><Plus className="h-4 w-4" /> New campaign</button>
                </>
              )}
              <button type="button" onClick={reloadData} disabled={refreshing} aria-label="Refresh" title="Refresh" className={`${quietButton} px-3`}>
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </PageHeader>
            {panels.length > 1 && (
              <Tabs
                label={view === 'results' ? 'Results' : 'Mail settings'}
                value={activeTab!}
                onChange={setActiveTab}
                items={([
                  { id: 'overview', label: 'Numbers' },
                  { id: 'activity', label: 'Activity' },
                  { id: 'senders', label: 'Accounts', count: data.senders.length },
                  { id: 'deliverability', label: 'Deliverability' },
                  { id: 'suppression', label: 'Do not contact', count: data.suppressionCount ?? 0 },
                ] as { id: OutreachTab; label: string; count?: number }[]).filter((t) => panels.includes(t.id))}
              />
            )}

      {/* ================================================================= */}
      {/* TAB 1: OVERVIEW & ANALYTICS                                       */}
      {/* ================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <Figures
            items={[
              { label: 'Emails sent', value: data.totals.sent, note: `${data.totals.totalRecipients} people in total` },
              { label: 'Opened', value: data.totals.watched > 0 ? `${openRate}%` : '-', note: data.totals.watched > 0 ? `${data.totals.opened} people, ${data.totals.watched} mails tracked` : 'Not tracked' },
              { label: 'Link clicks', value: data.totals.clicked },
              { label: 'Replied', value: `${replyRate}%`, note: `${data.totals.replied} people` },
              { label: 'Bounced', value: `${bounceRate}%`, note: `${data.totals.bounced} bounced, ${data.totals.unsubscribed} unsubscribed`, tone: bounceRate > 2 ? 'bad' : undefined },
            ]}
          />

          {/* 14-Day Chart */}
          <div>
            <div className="p-5 rounded-2xl bg-surface border border-line">
              <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1">
                <h2 className="mr-auto text-sm font-extrabold text-primary">Last 14 days</h2>
                {[['Sent', '#0E8A8F'], ['Opened', '#3B7DD8'], ['Replied', '#D2642B']].map(([label, color]) => (
                  <span key={label} className="inline-flex items-center gap-1.5 text-xs text-secondary">
                    <i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} /> {label}
                  </span>
                ))}
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.chartData}>
                    <defs>
                      <linearGradient id="sentGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0E8A8F" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0E8A8F" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="date" tick={{ fontSize: 13 }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis tick={{ fontSize: 13 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)', color: 'var(--text-primary)',
                        borderColor: 'var(--line)',
                        borderRadius: 12,
                        fontSize: 14,
                      }}
                    />
                    <Area type="monotone" name="Sent" dataKey="sent" stroke="#0E8A8F" fill="url(#sentGrad)" strokeWidth={2} />
                    <Area type="monotone" name="Opened" dataKey="opened" stroke="#3B7DD8" fill="none" strokeWidth={2} />
                    <Area type="monotone" name="Replied" dataKey="replied" stroke="#D2642B" fill="none" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CAMPAIGNS                                                  */}
      {/* ================================================================= */}
      {activeTab === 'campaigns' && (
        <div className="space-y-4">
          <p
            role="status"
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3.5 py-2.5 text-[14px] leading-snug ${
              automatic ? 'border-line bg-surface text-secondary' : 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200'
            }`}
          >
            <span className="min-w-40 flex-1 [overflow-wrap:anywhere]">{jobWords}</span>
            {!automatic && <button type="button" onClick={() => go({ view: 'settings' })} className="btn btn-quiet btn-sm">How to turn it on</button>}
          </p>
          {data.campaigns.length === 0 ? (
            <div className="p-12 rounded-2xl bg-surface border border-dashed border-line text-center space-y-3">
              <Send size={28} className="mx-auto text-brand-ink" />
              <h3 className="text-base font-heading font-bold">No outreach campaigns yet</h3>
              <p className="text-xs text-secondary max-w-md mx-auto">
                Launch a Cold Outreach sequence directly from Lead Gen Prospects or send a Client Update to your ERP Clients.
              </p>
              <button
                type="button"
                onClick={() => setIsCampaignModalOpen(true)}
                className="btn btn-primary"
              >
                <Plus size={14} /> Create First Campaign
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {data.campaigns.map((c) => (
                <div
                  key={c._id}
                  className="p-5 rounded-2xl bg-surface border border-line flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                          c.mode === 'cold_outreach'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        {c.mode === 'cold_outreach' ? 'Cold Outreach' : 'Client Update'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                          c.status === 'running'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : c.status === 'paused'
                              ? 'bg-amber-500/15 text-amber-600'
                              : c.status === 'completed'
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                : 'bg-slate-500/15 text-slate-500'
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="text-[13px] text-secondary">
                        {c.steps?.length || 1} step(s) • {c.senderIds?.length || 0} sender(s)
                      </span>
                    </div>
                    <h3 className="text-base font-heading font-bold">{c.name}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-secondary">
                      <span>Total: <strong className="text-primary">{c.stats?.total || 0}</strong></span>
                      <span>Sent: <strong className="text-brand-ink">{c.stats?.sent || 0}</strong></span>
                      {c.trackOpens && <span>Opened: <strong className="text-cyan-700 dark:text-cyan-300">{c.stats?.opened || 0}</strong></span>}
                      <span>Replied: <strong className="text-emerald-700 dark:text-emerald-300">{c.stats?.replied || 0}</strong></span>
                      <span>Bounced: <strong className="text-rose-700 dark:text-rose-300">{c.stats?.bounced || 0}</strong></span>
                      {c.stats?.unsubscribed > 0 && <span>Unsubscribed: <strong className="text-primary">{c.stats.unsubscribed}</strong></span>}
                      {c.stats?.failed > 0 && <span>Failed: <strong className="text-rose-700 dark:text-rose-300">{c.stats.failed}</strong></span>}
                    </div>
                    {standsStill(c) && <p className="text-[14px] text-amber-900 dark:text-amber-200 [overflow-wrap:anywhere]">{standsStill(c)}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleInspectCampaign(c)}
                      className="btn btn-quiet btn-sm"
                    >
                      Recipients
                    </button>
                    {c.status !== 'running' && c.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await updateCampaignStatus(c._id, 'running');
                          if (res.success) {
                            toast.success(res.message || 'Campaign started');
                            await reloadData();
                          } else toast.error(res.error || 'The campaign could not be started');
                        }}
                        className="btn btn-soft btn-sm"
                      >
                        <Play size={12} /> Start
                      </button>
                    ) : c.status === 'running' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRunQueue(c._id)}
                          disabled={runningQueue}
                          title="Sends now, also outside the sending hours"
                          className="btn btn-soft btn-sm"
                        >
                          <Zap size={12} /> Send Batch
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await updateCampaignStatus(c._id, 'paused');
                            if (res.success) {
                              toast.success('Campaign paused');
                              await reloadData();
                            }
                          }}
                          className="btn btn-quiet btn-sm"
                        >
                          <Pause size={12} /> Pause
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirm({ title: 'Delete this campaign?', message: `"${c.name}" will be deleted, and nothing more is sent. This cannot be undone.`, danger: true }))) return;
                        const res = await deleteOutreachCampaign(c._id);
                        if (res.success) {
                          toast.success('Campaign deleted');
                          await reloadData();
                        } else toast.error(res.error || 'The campaign could not be deleted');
                      }}
                      className="icon-btn icon-btn-danger"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: TEMPLATES                                                  */}
      {/* ================================================================= */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-heading font-bold">Reusable Email Templates</h2>
            <button
              type="button"
              onClick={() => {
                setTemplateForm({
                  _id: undefined,
                  name: '',
                  category: 'cold',
                  subject: '',
                  bodyHtml: '<p>Hi {{name|there}},</p><p></p>',
                });
                setIsTemplateModalOpen(true);
              }}
              className="btn btn-primary"
            >
              <Plus size={14} /> Add Template
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.templates.map((t) => (
              <div
                key={t._id}
                className="p-4 rounded-2xl bg-surface border border-line flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand-ink text-[13px] font-bold">
                    {t.category}
                  </span>
                  <h3 className="text-sm font-heading font-bold">{t.name}</h3>
                  <p className="text-xs text-secondary truncate">Subject: {t.subject}</p>
                  {t.variables?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {t.variables.map((v: string) => (
                        <span key={v} className="px-1.5 py-0.5 rounded bg-surface-raised text-[13px]">
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateForm({
                        _id: t._id,
                        name: t.name,
                        category: t.category,
                        subject: t.subject,
                        bodyHtml: t.bodyHtml,
                      });
                      setIsTemplateModalOpen(true);
                    }}
                    className="btn btn-plain btn-sm"
                  >
                    <Edit3 size={12} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await confirm({ title: 'Delete this template?', message: `"${t.name}" will be deleted. This cannot be undone.`, danger: true }))) return;
                      await deleteOutreachTemplate(t._id);
                      toast.success('Template deleted');
                      await reloadData();
                    }}
                    className="btn btn-danger-quiet btn-sm"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {data.templates.length === 0 && (
              <div className="col-span-full p-10 rounded-2xl border border-dashed border-line text-center text-xs text-secondary">
                No templates yet. Save your best cold outreach pitches and client update templates here.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SENDERS (HYBRID SMTP + API)                                */}
      {/* ================================================================= */}
      {activeTab === 'senders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-heading font-bold">Mail accounts</h2>
              <p className="text-xs text-secondary">
                Passwords are kept encrypted. Campaigns take turns between the accounts you choose.
              </p>
            </div>
            <button
              type="button"
              onClick={openSenderForm}
              className="btn btn-primary"
            >
              <Plus size={14} /> Add account
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.senders.map((s) => {
              const quotaPct = Math.min(100, Math.round(((s.sentToday || 0) / (s.dailyLimit || 1)) * 100));
              return (
                <div
                  key={s._id}
                  className="p-5 rounded-2xl bg-surface border border-line space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-brand/15 text-brand-ink text-[13px] font-bold">
                          {s.providerType}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-surface-raised text-[13px] font-semibold">
                          {USE_WORDS[s.usageMode] || s.usageMode}
                        </span>
                        {s.imapEnabled && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[13px] font-semibold">
                            IMAP Sync
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-heading font-bold mt-1.5">{s.name}</h3>
                      <div className="text-xs tabular-nums text-secondary">{s.email}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[13px] font-bold ${
                        s.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : s.status === 'error'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-amber-500/15 text-amber-600'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  {/* Daily Quota Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[13px] text-secondary">
                      <span>Daily Quota: {s.sentToday || 0} / {s.dailyLimit}</span>
                      <span>Min Delay: {s.minDelaySeconds}s • DNS Score: {s.healthScore ?? '—'}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-brand"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>

                  {s.lastError && (
                    <div className="text-[13px] text-rose-700 dark:text-rose-300 bg-rose-500/10 p-2 rounded-lg">
                      {s.lastError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('deliverability');
                        handleCheckDomain(s.email, s._id);
                      }}
                      className="btn btn-quiet btn-sm"
                    >
                      Check DNS
                    </button>
                    <button
                      type="button"
                      disabled={testingSenderId === s._id}
                      onClick={() => handleTestSender(s._id)}
                      className="btn btn-soft btn-sm"
                    >
                      {testingSenderId === s._id ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                      Test & Send
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSenderForm({ ...s });
                        setIsSenderModalOpen(true);
                      }}
                      className="btn btn-plain btn-sm"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirm({ title: 'Delete this sender?', message: `"${s.name}" will be deleted. This cannot be undone.`, danger: true }))) return;
                        await deleteOutreachSender(s._id);
                        toast.success('Sender deleted');
                        await reloadData();
                      }}
                      className="btn btn-danger-quiet btn-sm"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
            {data.senders.length === 0 && (
              <div className="col-span-full p-10 rounded-2xl border border-dashed border-line text-center text-xs text-secondary">
                No mail account is connected yet. Press &ldquo;Add account&rdquo; to connect Hostinger, Gmail, Resend, Brevo or SendGrid.
              </div>
            )}
          </div>
            {/* Setup */}
            <div className="p-5 rounded-2xl bg-surface border border-line space-y-4">
              <h2 className="text-sm font-heading font-bold">Setup</h2>
              <div className="grid gap-2.5 text-xs lg:grid-cols-3">
                <div className="p-3 rounded-xl bg-surface-raised border border-line">
                  <div className="font-bold text-primary">1. Connect a mail account</div>
                  <p className="text-secondary mt-0.5">
                    SMTP sends your mail, IMAP brings replies into the inbox. Hostinger and Gmail have both. Resend, Brevo and SendGrid only send.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-surface-raised border border-line">
                  <div className="font-bold text-primary">2. Check your domain</div>
                  <p className="text-secondary mt-0.5">
                    Look at SPF, DKIM and DMARC under Deliverability before the first campaign.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-surface-raised border border-line">
                  <div className="font-bold text-primary">3. Let campaigns go out by themselves</div>
                  <p className="text-secondary mt-0.5">
                    Add a job to the ERP’s hosting that runs this command every 5 minutes. It also reads new mail while nobody has Outreach open.
                  </p>
                  <code className="block mt-1.5 text-[13px] break-all">npm run outreach:send</code>
                  <p className={`mt-1.5 font-semibold ${automatic ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>{jobWords}</p>
                </div>
              </div>
            </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: DELIVERABILITY & EMAIL VERIFICATION                        */}
      {/* ================================================================= */}
      {activeTab === 'deliverability' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Domain DNS Checker */}
          <div className="p-5 rounded-2xl bg-surface border border-line space-y-4">
            <div>
              <h2 className="text-sm font-heading font-bold flex items-center gap-2">
                <Globe size={15} className="text-brand-ink" /> Domain Deliverability Health (MX / SPF / DKIM / DMARC)
              </h2>
              <p className="text-xs text-secondary mt-0.5">
                Inspect live DNS records and get Cloudflare setup recommendations.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="e.g. taiomei.com or hello@yourdomain.com"
                className="control flex-1"
              />
              <button
                type="button"
                disabled={checkingDomain}
                onClick={() => handleCheckDomain()}
                className="btn btn-primary"
              >
                {checkingDomain ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                Scan DNS
              </button>
            </div>

            {domainReport && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-raised border border-line">
                  <div>
                    <div className="text-xs text-secondary">Domain</div>
                    <div className="text-sm tabular-nums font-bold">{domainReport.domain}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-secondary">Health Score</div>
                    <div
                      className={`text-2xl font-heading font-extrabold ${
                        domainReport.score >= 75
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : domainReport.score >= 50
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {domainReport.score}/100
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {[
                    { label: 'MX Records', ok: domainReport.mx.valid, detail: domainReport.mx.records[0] || 'Missing' },
                    { label: 'SPF', ok: domainReport.spf.valid, detail: domainReport.spf.record || 'Missing' },
                    {
                      label: 'DKIM',
                      ok: domainReport.dkim.valid,
                      detail: domainReport.dkim.matchedSelector
                        ? `Selector: ${domainReport.dkim.matchedSelector}`
                        : 'Not detected',
                    },
                    {
                      label: 'DMARC',
                      ok: domainReport.dmarc.valid,
                      detail: domainReport.dmarc.policy ? `p=${domainReport.dmarc.policy}` : 'Missing',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl border border-line bg-surface-raised"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{item.label}</span>
                        {item.ok ? (
                          <CheckCircle2 size={14} className="text-emerald-700 dark:text-emerald-300" />
                        ) : (
                          <XCircle size={14} className="text-rose-700 dark:text-rose-300" />
                        )}
                      </div>
                      <div className="text-[13px] text-secondary truncate mt-1" title={item.detail}>
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>

                {domainReport.recommendations?.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Recommendations</div>
                    {domainReport.recommendations.map((rec: string, i: number) => (
                      <p key={i} className="text-[13px] text-amber-800 dark:text-amber-200/90">
                        • {rec}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bulk Email Verifier */}
          <div className="p-5 rounded-2xl bg-surface border border-line space-y-4">
            <div>
              <h2 className="text-sm font-heading font-bold">Quick Email Verifier (Syntax + MX)</h2>
              <p className="text-xs text-secondary mt-0.5">
                Paste up to 100 emails (comma or newline separated) to verify domain mail servers before sending.
              </p>
            </div>
            <textarea
              rows={5}
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder={'info@example.com\nhello@invalid-domain-xyz123.com'}
              className="control tabular-nums"
            />
            <button
              type="button"
              disabled={verifyingEmails}
              onClick={handleVerifyEmails}
              className="btn btn-primary"
            >
              {verifyingEmails ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
              Verify Emails
            </button>

            {verifyResults.length > 0 && (
              <div className="max-h-60 overflow-y-auto divide-y divide-black/5 dark:divide-white/5 border border-line rounded-xl">
                {verifyResults.map((r, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="tabular-nums truncate">{r.email}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[13px] font-bold ${
                        r.status === 'valid'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-500'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: ACTIVITY LOGS                                              */}
      {/* ================================================================= */}
      {activeTab === 'suppression' && <SuppressionPanel onChanged={reloadData} />}

      {activeTab === 'activity' && (
        <div className="p-5 rounded-2xl bg-surface border border-line space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Search recipient or sender email..."
                className="control pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'sent', 'opened', 'clicked', 'replied', 'bounced', 'unsubscribed', 'failed'].map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEventFilter(t)}
                    className={`h-8 px-2.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                      eventFilter === t
                        ? 'bg-brand text-white'
                        : 'bg-surface-raised text-secondary'
                    }`}
                  >
                    {t}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-secondary">
                  <th className="py-2 px-3">Event</th>
                  <th className="py-2 px-3">Recipient</th>
                  <th className="py-2 px-3">Sender</th>
                  <th className="py-2 px-3">Step</th>
                  <th className="py-2 px-3">Details</th>
                  <th className="py-2 px-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {filteredEvents.map((ev) => (
                  <tr key={ev._id}>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[13px] font-bold ${
                          ev.type === 'replied'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : ev.type === 'bounced' || ev.type === 'failed'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : ev.type === 'opened' || ev.type === 'clicked'
                                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                : 'bg-brand/15 text-brand-ink'
                        }`}
                      >
                        {ev.type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{ev.recipientEmail}</td>
                    <td className="py-2.5 px-3 tabular-nums text-secondary">{ev.senderEmail || '—'}</td>
                    <td className="py-2.5 px-3">#{ev.stepNumber || 1}</td>
                    <td className="py-2.5 px-3 text-secondary max-w-xs truncate">
                      {ev.metadata?.subject || ev.metadata?.url || ev.metadata?.error || ev.metadata?.snippet || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-secondary whitespace-nowrap">
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
                {filteredEvents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-secondary">
                      No activity events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

          </div>
        )}
      </div>

      {writing && (
        <Composer
          key={writing.draft?.id || 'new'}
          draft={writing.draft}
          senders={data.senders}
          templates={data.templates}
          onClose={() => {
            setWriting(null);
            void box.updated();
          }}
          onSaved={() => void box.updated()}
          onSent={() => {
            setWriting(null);
            void box.updated();
            void reloadData();
          }}
          onSettings={() => go({ view: 'settings' })}
        />
      )}

      <CampaignWizardModal
        key={campaignsMade}
        automatic={automatic}
        isOpen={isCampaignModalOpen}
        onClose={() => setIsCampaignModalOpen(false)}
        senders={data.senders}
        templates={data.templates}
        onCreated={() => {
          setIsCampaignModalOpen(false);
          setCampaignsMade((n) => n + 1);
          void reloadData();
        }}
      />

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT SENDER                                          */}
      {/* ================================================================= */}
      {isSenderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveSender}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-line">
              <h2 className="text-base font-heading font-bold">
                {senderForm._id ? 'Edit Sender' : 'Connect Email Sender (SMTP / API)'}
              </h2>
              <button type="button" onClick={() => setIsSenderModalOpen(false)} className="icon-btn">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-secondary font-semibold mr-1">Quick Preset:</span>
                {[
                  { id: 'hostinger', label: 'Hostinger SMTP' },
                  { id: 'gmail', label: 'Gmail / Workspace' },
                  { id: 'resend', label: 'Resend API' },
                  { id: 'brevo', label: 'Brevo API' },
                  { id: 'sendgrid', label: 'SendGrid API' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applySenderPreset(p.id as any)}
                    className="chip"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Sender Label *</label>
                  <input
                    required
                    value={senderForm.name}
                    onChange={(e) => setSenderForm({ ...senderForm, name: e.target.value })}
                    placeholder="e.g. Outreach Inbox #1"
                    className="control"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">From Name *</label>
                  <input
                    required
                    value={senderForm.fromName}
                    onChange={(e) => setSenderForm({ ...senderForm, fromName: e.target.value })}
                    placeholder="e.g. Mamun from Injaazh"
                    className="control"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sender Email *</label>
                  <input
                    required
                    type="email"
                    value={senderForm.email}
                    onChange={(e) => setSenderForm({ ...senderForm, email: e.target.value })}
                    placeholder="outreach@yourdomain.com"
                    className="control"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Provider & Mode</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={senderForm.providerType}
                      onChange={(e) => setSenderForm({ ...senderForm, providerType: e.target.value })}
                      className="control w-auto"
                    >
                      <option value="smtp">SMTP</option>
                      <option value="resend">Resend API</option>
                      <option value="brevo">Brevo API</option>
                      <option value="sendgrid">SendGrid API</option>
                    </select>
                    <select
                      value={senderForm.usageMode}
                      onChange={(e) => setSenderForm({ ...senderForm, usageMode: e.target.value })}
                      className="control w-auto"
                    >
                      <option value="both">Cold and clients</option>
                      <option value="cold">Cold only</option>
                      <option value="client">Clients only</option>
                    </select>
                  </div>
                </div>
              </div>

              {senderForm.providerType === 'smtp' ? (
                <div className="space-y-3 p-3.5 rounded-xl bg-surface-raised border border-line">
                  <div className="font-bold text-primary">SMTP Configuration</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <input
                      value={senderForm.smtpHost}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpHost: e.target.value })}
                      placeholder="SMTP Host (smtp.hostinger.com)"
                      className="control md:col-span-2"
                    />
                    <input
                      type="number"
                      value={senderForm.smtpPort}
                      onChange={(e) =>
                        setSenderForm({
                          ...senderForm,
                          smtpPort: Number(e.target.value),
                          smtpSecure: Number(e.target.value) === 465,
                        })
                      }
                      placeholder="Port (465/587)"
                      className="control"
                    />
                    <input
                      value={senderForm.smtpUser}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpUser: e.target.value })}
                      placeholder="SMTP Username (defaults to email)"
                      className="control md:col-span-1"
                    />
                    <input
                      type="password"
                      value={senderForm.smtpPass}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpPass: e.target.value })}
                      placeholder="SMTP Password / App Password"
                      className="control md:col-span-2"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(senderForm.imapEnabled)}
                      onChange={(e) => setSenderForm({ ...senderForm, imapEnabled: e.target.checked })}
                      className="accent-brand"
                    />
                    Enable IMAP Auto Reply & Bounce Detection
                  </label>

                  {senderForm.imapEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <input
                        value={senderForm.imapHost}
                        onChange={(e) => setSenderForm({ ...senderForm, imapHost: e.target.value })}
                        placeholder="IMAP Host (imap.hostinger.com)"
                        className="control md:col-span-2"
                      />
                      <input
                        type="number"
                        value={senderForm.imapPort}
                        onChange={(e) => setSenderForm({ ...senderForm, imapPort: Number(e.target.value) })}
                        placeholder="Port (993)"
                        className="control"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-surface-raised border border-line space-y-2">
                  <label className="block font-bold">
                    {senderForm.providerType.toUpperCase()} API Key *
                  </label>
                  <input
                    type="password"
                    value={senderForm.apiKey}
                    onChange={(e) => setSenderForm({ ...senderForm, apiKey: e.target.value })}
                    placeholder="Paste API key (stored encrypted)"
                    className="control tabular-nums"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Daily Send Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={senderForm.dailyLimit}
                    onChange={(e) => setSenderForm({ ...senderForm, dailyLimit: Number(e.target.value) })}
                    className="control"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Min Delay Between Cold Emails (sec)</label>
                  <input
                    type="number"
                    min={5}
                    value={senderForm.minDelaySeconds}
                    onChange={(e) => setSenderForm({ ...senderForm, minDelaySeconds: Number(e.target.value) })}
                    className="control"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-line">
              <button
                type="button"
                onClick={() => setIsSenderModalOpen(false)}
                className="btn btn-quiet"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSender}
                className="btn btn-primary"
              >
                {savingSender && <Loader2 size={13} className="animate-spin" />}
                Save Sender
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT TEMPLATE                                        */}
      {/* ================================================================= */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveTemplate}
            className="w-full max-w-2xl rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-line">
              <h2 className="text-base font-heading font-bold">
                {templateForm._id ? 'Edit Template' : 'New Email Template'}
              </h2>
              <button type="button" onClick={() => setIsTemplateModalOpen(false)} className="icon-btn">
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  required
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                  placeholder="Template Name *"
                  className="control"
                />
                <select
                  value={templateForm.category}
                  onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })}
                  className="control w-auto"
                >
                  <option value="cold">Cold Outreach</option>
                  <option value="followup">Follow-up</option>
                  <option value="client_update">Client Update</option>
                  <option value="proposal">Proposal Follow-up</option>
                  <option value="seo_report">SEO Report Update</option>
                </select>
              </div>
              <input
                required
                value={templateForm.subject}
                onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })}
                placeholder="Subject line (supports {{company}}, {{name}}, {{city}}...)"
                className="control"
              />
              <textarea
                required
                rows={8}
                value={templateForm.bodyHtml}
                onChange={(e) => setTemplateForm({ ...templateForm, bodyHtml: e.target.value })}
                placeholder="<p>Hi {{name|there}},</p>..."
                className="control tabular-nums"
              />
            </div>
            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-line">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="btn btn-quiet"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTemplate}
                className="btn btn-primary"
              >
                {savingTemplate && <Loader2 size={13} className="animate-spin" />}
                Save Template
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CAMPAIGN RECIPIENTS INSPECTOR                              */}
      {/* ================================================================= */}
      {viewingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-line">
              <div>
                <h2 className="text-base font-heading font-bold">{viewingCampaign.name}</h2>
                <p className="text-xs text-secondary">People and delivery status</p>
              </div>
              <button type="button" onClick={() => setViewingCampaign(null)} className="icon-btn">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {loadingRecipients ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-secondary">
                  <Loader2 size={16} className="animate-spin" /> Loading recipients...
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-secondary">
                      <th className="py-2 px-2">Email</th>
                      <th className="py-2 px-2">Company</th>
                      <th className="py-2 px-2">Step</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2">Next Send / Last Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {campaignRecipients.map((r) => (
                      <tr key={r._id}>
                        <td className="py-2 px-2 tabular-nums">{r.email}</td>
                        <td className="py-2 px-2">{r.company || r.name || '—'}</td>
                        <td className="py-2 px-2">{r.currentStep}</td>
                        <td className="py-2 px-2">
                          <span className="px-2 py-0.5 rounded-full bg-surface-raised text-[13px] font-bold">
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-secondary">
                          {r.lastError ? (
                            <span className="text-rose-700 dark:text-rose-300">{r.lastError}</span>
                          ) : r.nextSendAt ? (
                            new Date(r.nextSendAt).toLocaleString()
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
