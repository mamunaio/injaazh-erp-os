'use client';

import React, { useMemo, useState } from 'react';
import {
  Send,
  Mail,
  FileText,
  Server,
  ShieldCheck,
  Activity,
  BarChart3,
  Plus,
  Play,
  Pause,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Eye,
  MousePointerClick,
  MessageSquareReply,
  Edit3,
  X,
  Zap,
  Globe,
  Search,
  Ban,
} from 'lucide-react';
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
  triggerManualImapSync,
  triggerManualQueueRun,
  updateCampaignStatus,
} from '@/app/actions/outreachActions';
import CampaignWizardModal from './CampaignWizardModal';
import QuickSendModal from './QuickSendModal';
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
    opened: number;
    clicked: number;
    replied: number;
    bounced: number;
    unsubscribed: number;
  };
  suppressionCount?: number;
  quickSendStats?: { sent: number; total: number } | null;
}

type OutreachTab =
  | 'overview'
  | 'campaigns'
  | 'templates'
  | 'senders'
  | 'deliverability'
  | 'suppression'
  | 'activity';

export default function OutreachHubClient({ initialData }: { initialData: OutreachHubData }) {
  const [data, setData] = useState<OutreachHubData>(initialData);
  const [activeTab, setActiveTab] = useState<OutreachTab>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [runningQueue, setRunningQueue] = useState(false);
  const [syncingImap, setSyncingImap] = useState(false);

  // Modals
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  const [isQuickSendOpen, setIsQuickSendOpen] = useState(false);
  const [isSenderModalOpen, setIsSenderModalOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [viewingCampaign, setViewingCampaign] = useState<any | null>(null);
  const [campaignRecipients, setCampaignRecipients] = useState<any[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  // Sender form state
  const [senderForm, setSenderForm] = useState<any>({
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
  });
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
        toast.success(res.message || 'Queue processed');
        await reloadData();
      } else {
        toast.error(res.error || 'Queue run failed');
      }
    } finally {
      setRunningQueue(false);
    }
  };

  const handleImapSync = async () => {
    setSyncingImap(true);
    try {
      const res = await triggerManualImapSync();
      if (res.success) {
        toast.success(res.message || 'IMAP synced');
        await reloadData();
      } else {
        toast.error(res.error || 'IMAP sync failed');
      }
    } finally {
      setSyncingImap(false);
    }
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
    data.totals.sent > 0 ? Math.round((data.totals.opened / data.totals.sent) * 100) : 0;
  const replyRate =
    data.totals.sent > 0 ? Math.round((data.totals.replied / data.totals.sent) * 100) : 0;
  const bounceRate =
    data.totals.sent > 0 ? Math.round((data.totals.bounced / data.totals.sent) * 100) : 0;

  return (
    <div className="min-h-screen pb-20 text-slate-900 dark:text-white space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#6324FC] dark:text-[#00E5FF]">
            <Send size={13} /> INJAAZH Email & Outreach Hub
          </div>
          <h1 className="text-2xl md:text-3xl font-heading font-extrabold tracking-tight mt-1">
            Cold Outreach & Client Campaigns
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hybrid SMTP + API engine synced with Lead Gen Engine & ERP Clients
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImapSync}
            disabled={syncingImap}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs font-semibold flex items-center gap-1.5 hover:border-[#6324FC] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={syncingImap ? 'animate-spin text-[#00E5FF]' : ''} />
            Sync Replies
          </button>

          <button
            type="button"
            onClick={() => handleRunQueue()}
            disabled={runningQueue}
            className="h-9 px-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 hover:border-emerald-500 cursor-pointer disabled:opacity-50"
          >
            {runningQueue ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
            Process Queue
          </button>

          <button
            type="button"
            onClick={() => setIsQuickSendOpen(true)}
            className="h-9 px-4 rounded-xl bg-white dark:bg-white/5 border border-[#6324FC]/40 text-[#6324FC] dark:text-[#b3a6ff] text-xs font-bold flex items-center gap-1.5 hover:border-[#6324FC] cursor-pointer"
          >
            <Zap size={14} /> Quick Send
          </button>

          <button
            type="button"
            onClick={() => setIsCampaignModalOpen(true)}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#6324FC] to-[#00B4D8] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#6324FC]/25 hover:opacity-95 cursor-pointer"
          >
            <Plus size={15} /> New Campaign
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white/80 dark:bg-white/[0.03] border border-black/5 dark:border-white/10 backdrop-blur-xl">
        {[
          { id: 'overview', label: 'Analytics & Overview', icon: BarChart3 },
          { id: 'campaigns', label: `Campaigns (${data.campaigns.length})`, icon: Send },
          { id: 'templates', label: `Templates (${data.templates.length})`, icon: FileText },
          { id: 'senders', label: `Senders (${data.senders.length})`, icon: Server },
          { id: 'deliverability', label: 'Deliverability & Verify', icon: ShieldCheck },
          { id: 'suppression', label: `Suppression (${data.suppressionCount ?? 0})`, icon: Ban },
          { id: 'activity', label: 'Activity Logs', icon: Activity },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as OutreachTab)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={reloadData}
          disabled={refreshing}
          className="ml-auto h-9 w-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          title="Refresh data"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: OVERVIEW & ANALYTICS                                       */}
      {/* ================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              {
                label: 'Emails Sent',
                value: data.totals.sent,
                sub: `${data.totals.totalRecipients} queued total`,
                icon: Mail,
                accent: 'text-[#6324FC] bg-[#6324FC]/10',
              },
              {
                label: 'Open Rate',
                value: `${openRate}%`,
                sub: `${data.totals.opened} unique opens`,
                icon: Eye,
                accent: 'text-cyan-500 bg-cyan-500/10',
              },
              {
                label: 'Clicks',
                value: data.totals.clicked,
                sub: 'Tracked link clicks',
                icon: MousePointerClick,
                accent: 'text-indigo-500 bg-indigo-500/10',
              },
              {
                label: 'Reply Rate',
                value: `${replyRate}%`,
                sub: `${data.totals.replied} replies synced`,
                icon: MessageSquareReply,
                accent: 'text-emerald-500 bg-emerald-500/10',
              },
              {
                label: 'Bounce Rate',
                value: `${bounceRate}%`,
                sub: `${data.totals.bounced} bounced • ${data.totals.unsubscribed} unsub`,
                icon: AlertTriangle,
                accent: 'text-rose-500 bg-rose-500/10',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="p-4 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 shadow-xs"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500">{kpi.label}</span>
                    <span className={`p-2 rounded-xl ${kpi.accent}`}>
                      <Icon size={15} />
                    </span>
                  </div>
                  <div className="text-2xl font-heading font-extrabold">{kpi.value}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{kpi.sub}</div>
                </div>
              );
            })}
          </div>

          {/* 14-Day Chart + Quick Start */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-heading font-bold">14-Day Outreach Performance</h2>
                  <p className="text-xs text-slate-500">Daily emails sent, opened, and replied</p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.chartData}>
                    <defs>
                      <linearGradient id="sentGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6324FC" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#6324FC" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="replyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11121a',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="sent" stroke="#6324FC" fill="url(#sentGrad)" strokeWidth={2} />
                    <Area type="monotone" dataKey="opened" stroke="#00E5FF" fill="none" strokeWidth={2} />
                    <Area type="monotone" dataKey="replied" stroke="#10B981" fill="url(#replyGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Hostinger Business Cron & Quick Start */}
            <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 space-y-4">
              <h2 className="text-sm font-heading font-bold">Quick Setup & Hostinger Cron</h2>
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
                  <div className="font-bold text-slate-900 dark:text-white">1. Connect Senders</div>
                  <p className="text-slate-500 mt-0.5">
                    Add Hostinger/Gmail SMTP (with IMAP) for Cold Outreach, or Resend/Brevo/SendGrid API for Client Updates.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
                  <div className="font-bold text-slate-900 dark:text-white">2. Check Domain DNS</div>
                  <p className="text-slate-500 mt-0.5">
                    Verify SPF, DKIM, and DMARC in the Deliverability tab before launching cold campaigns.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#6324FC]/5 border border-[#6324FC]/20">
                  <div className="font-bold text-[#6324FC] dark:text-[#00E5FF]">3. Hostinger hPanel Cron URLs</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Set <code className="font-mono">CRON_SECRET</code> in env, then schedule every 5 min with the header{' '}
                    <code className="font-mono">Authorization: Bearer &lt;CRON_SECRET&gt;</code>:
                  </p>
                  <code className="block mt-1.5 p-2 rounded-lg bg-black/5 dark:bg-black/40 text-[10px] font-mono break-all">
                    POST /api/outreach/cron/send
                  </code>
                  <code className="block mt-1 p-2 rounded-lg bg-black/5 dark:bg-black/40 text-[10px] font-mono break-all">
                    POST /api/outreach/cron/sync-replies
                  </code>
                </div>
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
          {data.campaigns.length === 0 ? (
            <div className="p-12 rounded-2xl bg-white dark:bg-white/[0.03] border border-dashed border-black/15 dark:border-white/15 text-center space-y-3">
              <Send size={28} className="mx-auto text-[#6324FC]" />
              <h3 className="text-base font-heading font-bold">No outreach campaigns yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Launch a Cold Outreach sequence directly from Lead Gen Prospects or send a Client Update to your ERP Clients.
              </p>
              <button
                type="button"
                onClick={() => setIsCampaignModalOpen(true)}
                className="h-9 px-4 rounded-xl bg-[#6324FC] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Create First Campaign
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {data.campaigns.map((c) => (
                <div
                  key={c._id}
                  className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          c.mode === 'cold_outreach'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                        }`}
                      >
                        {c.mode === 'cold_outreach' ? 'Cold Outreach' : 'Client Update'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          c.status === 'running'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : c.status === 'paused'
                              ? 'bg-amber-500/15 text-amber-600'
                              : c.status === 'completed'
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                                : 'bg-slate-500/15 text-slate-500'
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {c.steps?.length || 1} step(s) • {c.senderIds?.length || 0} sender(s)
                      </span>
                    </div>
                    <h3 className="text-base font-heading font-bold">{c.name}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span>Total: <strong className="text-slate-900 dark:text-white">{c.stats?.total || 0}</strong></span>
                      <span>Sent: <strong className="text-[#6324FC] dark:text-[#00E5FF]">{c.stats?.sent || 0}</strong></span>
                      <span>Opened: <strong className="text-cyan-600 dark:text-cyan-300">{c.stats?.opened || 0}</strong></span>
                      <span>Replied: <strong className="text-emerald-600 dark:text-emerald-400">{c.stats?.replied || 0}</strong></span>
                      <span>Bounced: <strong className="text-rose-500">{c.stats?.bounced || 0}</strong></span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleInspectCampaign(c)}
                      className="h-8 px-3 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#6324FC] cursor-pointer"
                    >
                      Recipients
                    </button>
                    {c.status !== 'running' && c.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await updateCampaignStatus(c._id, 'running');
                          if (res.success) {
                            toast.success('Campaign started');
                            await reloadData();
                          }
                        }}
                        className="h-8 px-3 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play size={12} /> Start
                      </button>
                    ) : c.status === 'running' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRunQueue(c._id)}
                          disabled={runningQueue}
                          className="h-8 px-3 rounded-lg bg-[#6324FC]/15 text-[#6324FC] dark:text-[#00E5FF] text-xs font-semibold flex items-center gap-1 cursor-pointer"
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
                          className="h-8 px-3 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Pause size={12} /> Pause
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Delete campaign "${c.name}"?`)) return;
                        const res = await deleteOutreachCampaign(c._id);
                        if (res.success) {
                          toast.success('Campaign deleted');
                          await reloadData();
                        }
                      }}
                      className="h-8 w-8 rounded-lg text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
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
              className="h-9 px-3.5 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} /> Add Template
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.templates.map((t) => (
              <div
                key={t._id}
                className="p-4 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-[#6324FC]/10 text-[#6324FC] dark:text-[#00E5FF] text-[10px] font-bold uppercase">
                    {t.category}
                  </span>
                  <h3 className="text-sm font-heading font-bold">{t.name}</h3>
                  <p className="text-xs text-slate-500 truncate">Subject: {t.subject}</p>
                  {t.variables?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {t.variables.map((v: string) => (
                        <span key={v} className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[10px]">
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/5 dark:border-white/5">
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
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 size={12} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Delete template "${t.name}"?`)) return;
                      await deleteOutreachTemplate(t._id);
                      toast.success('Template deleted');
                      await reloadData();
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {data.templates.length === 0 && (
              <div className="col-span-full p-10 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-center text-xs text-slate-500">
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
              <h2 className="text-sm font-heading font-bold">Connected Senders & Inbox Rotation</h2>
              <p className="text-xs text-slate-500">
                Credentials are encrypted at rest (AES-256-CBC). Mix SMTP & API senders freely.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSenderForm({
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
                });
                setIsSenderModalOpen(true);
              }}
              className="h-9 px-3.5 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} /> Add Sender
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.senders.map((s) => {
              const quotaPct = Math.min(100, Math.round(((s.sentToday || 0) / (s.dailyLimit || 1)) * 100));
              return (
                <div
                  key={s._id}
                  className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#6324FC]/15 text-[#6324FC] dark:text-[#00E5FF] font-mono text-[10px] font-bold uppercase">
                          {s.providerType}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[10px] font-semibold uppercase">
                          {s.usageMode}
                        </span>
                        {s.imapEnabled && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-semibold">
                            IMAP Sync
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-heading font-bold mt-1.5">{s.name}</h3>
                      <div className="text-xs font-mono text-slate-500">{s.email}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        s.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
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
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Daily Quota: {s.sentToday || 0} / {s.dailyLimit}</span>
                      <span>Min Delay: {s.minDelaySeconds}s • DNS Score: {s.healthScore ?? '—'}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#6324FC] to-[#00E5FF]"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>

                  {s.lastError && (
                    <div className="text-[11px] text-rose-500 bg-rose-500/10 p-2 rounded-lg">
                      {s.lastError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('deliverability');
                        handleCheckDomain(s.email, s._id);
                      }}
                      className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
                    >
                      Check DNS
                    </button>
                    <button
                      type="button"
                      disabled={testingSenderId === s._id}
                      onClick={() => handleTestSender(s._id)}
                      className="h-8 px-2.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                      className="h-8 px-2.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Delete sender "${s.name}"?`)) return;
                        await deleteOutreachSender(s._id);
                        toast.success('Sender deleted');
                        await reloadData();
                      }}
                      className="h-8 px-2.5 rounded-lg text-rose-500 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
            {data.senders.length === 0 && (
              <div className="col-span-full p-10 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-center text-xs text-slate-500">
                No senders connected yet. Click &ldquo;Add Sender&rdquo; to connect Hostinger SMTP, Gmail SMTP, Resend, Brevo, or SendGrid.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: DELIVERABILITY & EMAIL VERIFICATION                        */}
      {/* ================================================================= */}
      {activeTab === 'deliverability' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Domain DNS Checker */}
          <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 space-y-4">
            <div>
              <h2 className="text-sm font-heading font-bold flex items-center gap-2">
                <Globe size={15} className="text-[#6324FC]" /> Domain Deliverability Health (MX / SPF / DKIM / DMARC)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect live DNS records and get Cloudflare setup recommendations.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="e.g. taiomei.com or hello@yourdomain.com"
                className="flex-1 h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs"
              />
              <button
                type="button"
                disabled={checkingDomain}
                onClick={() => handleCheckDomain()}
                className="h-9 px-4 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {checkingDomain ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                Scan DNS
              </button>
            </div>

            {domainReport && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-black/5 dark:border-white/10">
                  <div>
                    <div className="text-xs text-slate-500">Domain</div>
                    <div className="text-sm font-mono font-bold">{domainReport.domain}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Health Score</div>
                    <div
                      className={`text-2xl font-heading font-extrabold ${
                        domainReport.score >= 75
                          ? 'text-emerald-500'
                          : domainReport.score >= 50
                            ? 'text-amber-500'
                            : 'text-rose-500'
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
                      className="p-3 rounded-xl border border-black/5 dark:border-white/10 bg-slate-50/50 dark:bg-black/20"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{item.label}</span>
                        {item.ok ? (
                          <CheckCircle2 size={14} className="text-emerald-500" />
                        ) : (
                          <XCircle size={14} className="text-rose-500" />
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 truncate mt-1" title={item.detail}>
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>

                {domainReport.recommendations?.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Recommendations</div>
                    {domainReport.recommendations.map((rec: string, i: number) => (
                      <p key={i} className="text-[11px] text-amber-800 dark:text-amber-200/90">
                        • {rec}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bulk Email Verifier */}
          <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 space-y-4">
            <div>
              <h2 className="text-sm font-heading font-bold">Quick Email Verifier (Syntax + MX)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste up to 100 emails (comma or newline separated) to verify domain mail servers before sending.
              </p>
            </div>
            <textarea
              rows={5}
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder={'info@example.com\nhello@invalid-domain-xyz123.com'}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs font-mono"
            />
            <button
              type="button"
              disabled={verifyingEmails}
              onClick={handleVerifyEmails}
              className="h-9 px-4 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {verifyingEmails ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
              Verify Emails
            </button>

            {verifyResults.length > 0 && (
              <div className="max-h-60 overflow-y-auto divide-y divide-black/5 dark:divide-white/5 border border-black/5 dark:border-white/10 rounded-xl">
                {verifyResults.map((r, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="font-mono truncate">{r.email}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        r.status === 'valid'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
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
        <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Search recipient or sender email..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'sent', 'opened', 'clicked', 'replied', 'bounced', 'unsubscribed', 'failed'].map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEventFilter(t)}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold uppercase cursor-pointer ${
                      eventFilter === t
                        ? 'bg-[#6324FC] text-white'
                        : 'bg-black/5 dark:bg-white/5 text-slate-500'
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
                <tr className="border-b border-black/5 dark:border-white/10 text-slate-500">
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
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          ev.type === 'replied'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : ev.type === 'bounced' || ev.type === 'failed'
                              ? 'bg-rose-500/15 text-rose-500'
                              : ev.type === 'opened' || ev.type === 'clicked'
                                ? 'bg-cyan-500/15 text-cyan-500'
                                : 'bg-[#6324FC]/15 text-[#6324FC] dark:text-[#00E5FF]'
                        }`}
                      >
                        {ev.type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{ev.recipientEmail}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{ev.senderEmail || '—'}</td>
                    <td className="py-2.5 px-3">#{ev.stepNumber || 1}</td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                      {ev.metadata?.subject || ev.metadata?.url || ev.metadata?.error || ev.metadata?.snippet || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
                {filteredEvents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No activity events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CAMPAIGN WIZARD                                            */}
      {/* ================================================================= */}
      <QuickSendModal
        isOpen={isQuickSendOpen}
        onClose={() => setIsQuickSendOpen(false)}
        senders={data.senders}
        templates={data.templates}
        onSent={reloadData}
      />

      <CampaignWizardModal
        isOpen={isCampaignModalOpen}
        onClose={() => setIsCampaignModalOpen(false)}
        senders={data.senders}
        templates={data.templates}
        onCreated={reloadData}
      />

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT SENDER                                          */}
      {/* ================================================================= */}
      {isSenderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveSender}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0e0f15] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/5 dark:border-white/10">
              <h2 className="text-base font-heading font-bold">
                {senderForm._id ? 'Edit Sender' : 'Connect Email Sender (SMTP / API)'}
              </h2>
              <button type="button" onClick={() => setIsSenderModalOpen(false)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 font-semibold mr-1">Quick Preset:</span>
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
                    className="px-2.5 py-1 rounded-lg bg-[#6324FC]/10 text-[#6324FC] dark:text-[#00E5FF] font-semibold cursor-pointer hover:bg-[#6324FC]/20"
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
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">From Name *</label>
                  <input
                    required
                    value={senderForm.fromName}
                    onChange={(e) => setSenderForm({ ...senderForm, fromName: e.target.value })}
                    placeholder="e.g. Mamun from Injaazh"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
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
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Provider & Mode</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={senderForm.providerType}
                      onChange={(e) => setSenderForm({ ...senderForm, providerType: e.target.value })}
                      className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#14151f] border border-black/10 dark:border-white/10"
                    >
                      <option value="smtp">SMTP</option>
                      <option value="resend">Resend API</option>
                      <option value="brevo">Brevo API</option>
                      <option value="sendgrid">SendGrid API</option>
                    </select>
                    <select
                      value={senderForm.usageMode}
                      onChange={(e) => setSenderForm({ ...senderForm, usageMode: e.target.value })}
                      className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#14151f] border border-black/10 dark:border-white/10"
                    >
                      <option value="both">Cold + Client</option>
                      <option value="cold">Cold Only</option>
                      <option value="client">Client Only</option>
                    </select>
                  </div>
                </div>
              </div>

              {senderForm.providerType === 'smtp' ? (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/10">
                  <div className="font-bold text-slate-700 dark:text-slate-200">SMTP Configuration</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <input
                      value={senderForm.smtpHost}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpHost: e.target.value })}
                      placeholder="SMTP Host (smtp.hostinger.com)"
                      className="md:col-span-2 h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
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
                      className="h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
                    />
                    <input
                      value={senderForm.smtpUser}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpUser: e.target.value })}
                      placeholder="SMTP Username (defaults to email)"
                      className="md:col-span-1 h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
                    />
                    <input
                      type="password"
                      value={senderForm.smtpPass}
                      onChange={(e) => setSenderForm({ ...senderForm, smtpPass: e.target.value })}
                      placeholder="SMTP Password / App Password"
                      className="md:col-span-2 h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(senderForm.imapEnabled)}
                      onChange={(e) => setSenderForm({ ...senderForm, imapEnabled: e.target.checked })}
                      className="accent-[#6324FC]"
                    />
                    Enable IMAP Auto Reply & Bounce Detection
                  </label>

                  {senderForm.imapEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <input
                        value={senderForm.imapHost}
                        onChange={(e) => setSenderForm({ ...senderForm, imapHost: e.target.value })}
                        placeholder="IMAP Host (imap.hostinger.com)"
                        className="md:col-span-2 h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
                      />
                      <input
                        type="number"
                        value={senderForm.imapPort}
                        onChange={(e) => setSenderForm({ ...senderForm, imapPort: Number(e.target.value) })}
                        placeholder="Port (993)"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/10 space-y-2">
                  <label className="block font-bold">
                    {senderForm.providerType.toUpperCase()} API Key *
                  </label>
                  <input
                    type="password"
                    value={senderForm.apiKey}
                    onChange={(e) => setSenderForm({ ...senderForm, apiKey: e.target.value })}
                    placeholder="Paste API key (stored encrypted)"
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-black/30 border border-black/10 dark:border-white/10 font-mono"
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
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Min Delay Between Cold Emails (sec)</label>
                  <input
                    type="number"
                    min={5}
                    value={senderForm.minDelaySeconds}
                    onChange={(e) => setSenderForm({ ...senderForm, minDelaySeconds: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-black/5 dark:border-white/10">
              <button
                type="button"
                onClick={() => setIsSenderModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSender}
                className="h-9 px-5 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveTemplate}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0e0f15] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/5 dark:border-white/10">
              <h2 className="text-base font-heading font-bold">
                {templateForm._id ? 'Edit Template' : 'New Email Template'}
              </h2>
              <button type="button" onClick={() => setIsTemplateModalOpen(false)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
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
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
                />
                <select
                  value={templateForm.category}
                  onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })}
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#14151f] border border-black/10 dark:border-white/10"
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
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10"
              />
              <textarea
                required
                rows={8}
                value={templateForm.bodyHtml}
                onChange={(e) => setTemplateForm({ ...templateForm, bodyHtml: e.target.value })}
                placeholder="<p>Hi {{name|there}},</p>..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-black/10 dark:border-white/10 font-mono"
              />
            </div>
            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-black/5 dark:border-white/10">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTemplate}
                className="h-9 px-5 rounded-xl bg-[#6324FC] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#0e0f15] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/5 dark:border-white/10">
              <div>
                <h2 className="text-base font-heading font-bold">{viewingCampaign.name}</h2>
                <p className="text-xs text-slate-500">Recipient Queue & Delivery Status</p>
              </div>
              <button type="button" onClick={() => setViewingCampaign(null)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {loadingRecipients ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 size={16} className="animate-spin" /> Loading recipients...
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/5 dark:border-white/10 text-slate-500">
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
                        <td className="py-2 px-2 font-mono">{r.email}</td>
                        <td className="py-2 px-2">{r.company || r.name || '—'}</td>
                        <td className="py-2 px-2">{r.currentStep}</td>
                        <td className="py-2 px-2">
                          <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[10px] font-bold uppercase">
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-slate-500">
                          {r.lastError ? (
                            <span className="text-rose-500">{r.lastError}</span>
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
