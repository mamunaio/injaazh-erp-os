'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarRange,
  DollarSign,
  Filter,
  Mail,
  MessageSquareReply,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Wallet,
  NotebookPen,
} from 'lucide-react';
import type { DatabaseState, Prospect } from '@/types/leadGen';
import {
  RANGE_PRESETS,
  activitySeries,
  buildActionItems,
  buildFunnel,
  cashflowSeries,
  currentMrr,
  delta,
  earliestRecordDate,
  getRange,
  localDateStr,
  moneyTotals,
  mrrForecast,
  mrrHistory,
  mrrOnDate,
  newClientsInRange,
  outreachTotals,
  weeklyRateSeries,
  type RangePreset,
} from '@/lib/leadGen/dashboardMetrics';
import { autoDailyLogs, linkedInFunnel, messageQueue, withoutDate } from '@/lib/leadGen/steps';
import { isLinkedIn } from '@/lib/leadGen/channels';
import { DeltaChip, Panel, PanelHeader, money, percent } from './dashboard/parts';
import { CashflowChart, MrrChart, OutreachActivityChart, RatesChart } from './dashboard/Charts';
import ActionCenter, { type ActionHandlers } from './dashboard/ActionCenter';
import LinkedInPanel from './dashboard/LinkedInPanel';
import MessageToday from './dashboard/MessageToday';
import NoDatePanel from './dashboard/NoDatePanel';
import GoalForecast from './dashboard/GoalForecast';
import SopChecklist from './dashboard/SopChecklist';

/** Below this many emails, rates are too noisy to alert on. */
const MIN_SENT_FOR_ALERT = 20;
const RANGE_STORAGE_KEY = 'leadGen.dashboard.range';

interface DashboardViewProps {
  data: DatabaseState;
  onNavigateTab: (tab: string) => void;
  onSelectProspect: (prospect: Prospect) => void;
  onNewProspect: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  readOnly: boolean;
  actions: Omit<ActionHandlers, 'onOpenProspect'> & {
    /** The message to a LinkedIn lead went out. */
    onSent: (prospectId: string) => Promise<void>;
    onSchedule: (dates: { id: string; nextFollowUp: string }[]) => Promise<void>;
  };
}

function useToday(): string {
  const [today, setToday] = useState(() => localDateStr());
  useEffect(() => {
    const id = window.setInterval(() => setToday(localDateStr()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}

function useRelativeTime(timestamp: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const mins = Math.floor((now - timestamp) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ago`;
}

function KpiCard({
  icon: Icon,
  label,
  value,
  accent,
  children,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  accent: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-5 relative overflow-hidden shadow-sm">
      <div className="flex items-center gap-2 text-secondary">
        <Icon size={15} style={{ color: accent }} />
        <p className="text-[13px] font-heading font-bold">{label}</p>
      </div>
      <p className="text-2xl lg:text-[28px] tabular-nums font-extrabold text-primary mt-2 leading-none">{value}</p>
      <div className="mt-3 space-y-1.5 text-[13px] text-secondary">{children}</div>
    </div>
  );
}

export default function DashboardView({
  data,
  onNavigateTab,
  onSelectProspect,
  onNewProspect,
  onRefresh,
  refreshing,
  readOnly,
  actions,
}: DashboardViewProps) {
  const today = useToday();
  const { settings } = data;

  const [preset, setPreset] = useState<RangePreset>('30d');
  useEffect(() => {
    const saved = window.localStorage.getItem(RANGE_STORAGE_KEY) as RangePreset | null;
    if (saved && RANGE_PRESETS.some((p) => p.id === saved)) setPreset(saved);
  }, []);
  const choosePreset = (p: RangePreset) => {
    setPreset(p);
    window.localStorage.setItem(RANGE_STORAGE_KEY, p);
  };

  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  useEffect(() => setUpdatedAt(Date.now()), [data]);
  const updatedText = useRelativeTime(updatedAt);

  const maxBounce = (settings.maxBounceRate || 0.02) * 100;
  const minPositive = (settings.minPositiveReplyRate || 0.01) * 100;

  const m = useMemo(() => {
    // Saved logs hold what was typed in or synced from email; the rest is counted from Prospects.
    const auto = autoDailyLogs(data.prospects);
    const logs = [...data.dailyLogs, ...auto];
    const earliest = earliestRecordDate({ ...data, dailyLogs: logs });
    const { current, previous } = getRange(preset, today, earliest);

    const outreach = outreachTotals(logs, current);
    const outreachPrev = previous ? outreachTotals(logs, previous) : null;

    const mrrNow = currentMrr(data.clients);
    const mrrBefore = previous ? mrrOnDate(data.clients, previous.end) : null;

    const won = newClientsInRange(data.clients, current);
    const wonPrev = previous ? newClientsInRange(data.clients, previous) : null;

    const cash = moneyTotals(data.invoices, data.expenses, current);
    const cashPrev = previous ? moneyTotals(data.invoices, data.expenses, previous) : null;

    // Sending target scales with the number of days in the window.
    const target = Math.round(((settings.targetColdEmails30DaysLow || 300) / 30) * current.days);

    const openPipeline = data.prospects.filter((p) => !['Won', 'Lost', 'Suppressed'].includes(p.status));

    return {
      current,
      previous,
      outreach,
      outreachPrev,
      mrrNow,
      mrrBefore,
      won,
      wonPrev,
      cash,
      cashPrev,
      target,
      openPipeline,
      funnel: buildFunnel(outreach, won.length),
      activity: activitySeries(logs, current, earliest),
      rates: weeklyRateSeries(logs, current, earliest),
      mrrSeries: mrrHistory(data.clients, today, 12),
      cashflow: cashflowSeries(data.invoices, data.expenses, today, 6),
      forecast: mrrForecast(data.clients, today, [
        { label: 'Month 6 goal', value: settings.targetMrrMonth6 || 0 },
        { label: 'Month 12 goal', value: settings.targetMrrMonth12 || 0 },
      ]),
      actionItems: buildActionItems(data, today),
      linkedin: linkedInFunnel(data.prospects, current),
      linkedinToday: auto.find((l) => l.channel === 'linkedin' && l.date === today),
      hasLinkedIn: data.prospects.some(isLinkedIn),
      toWrite: messageQueue(data.prospects, today),
      waiting: data.prospects
        .filter((p) => p.status === 'Invite sent')
        .sort((a, b) => (a.contactName || a.company).localeCompare(b.contactName || b.company)),
      noDate: withoutDate(data.prospects, today),
    };
  }, [data, preset, today, settings]);

  const prevLabel = m.previous ? m.previous.label.toLowerCase() : '';
  const bounceUnsafe = m.outreach.sent >= MIN_SENT_FOR_ALERT && m.outreach.bounceRate > maxBounce;
  const replyLow = m.outreach.sent >= MIN_SENT_FOR_ALERT * 5 && m.outreach.positiveRate < minPositive;

  const handlers: ActionHandlers = {
    ...actions,
    onOpenProspect: (id) => {
      const p = data.prospects.find((x) => x.id === id);
      if (p) onSelectProspect(p);
    },
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Toolbar: range filter, freshness, quick actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-heading font-bold text-secondary mr-1">
            <CalendarRange size={14} /> Period
          </div>
          <div className="inline-flex p-1 rounded-xl bg-surface border border-line shadow-sm">
            {RANGE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => choosePreset(p.id)}
                aria-pressed={preset === p.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold transition ${
                  preset === p.id
                    ? 'bg-brand text-white shadow'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="text-[13px] text-secondary">
            {m.current.start ? `${m.current.start} → ${m.current.end}` : `All records → ${m.current.end}`}
            {m.previous && <> · compared with {prevLabel}</>}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 text-[13px] text-secondary hover:text-primary transition"
            title="Refresh data"
          >
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
            Updated {updatedText}
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab('daily-log')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand hover:brightness-110 px-3.5 py-2 text-xs font-heading font-bold text-white transition shadow"
              >
                <NotebookPen size={14} /> Log today’s stats
              </button>
              <button
                type="button"
                onClick={onNewProspect}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface hover:bg-surface-raised px-3.5 py-2 text-xs font-heading font-bold text-primary transition"
              >
                <PlusCircle size={14} /> New prospect
              </button>
            </>
          )}
        </div>
      </div>

      {/* Deliverability alerts for the selected period */}
      {(bounceUnsafe || replyLow) && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-rose-700 dark:text-rose-300 shrink-0 mt-0.5" />
            <div className="text-sm">
              {bounceUnsafe && (
                <p className="font-heading font-bold text-rose-700 dark:text-rose-200">
                  Bounce rate {percent(m.outreach.bounceRate)} is above your {percent(maxBounce, 0)} ceiling ({m.current.label.toLowerCase()}).
                  Pause sending and re-verify the list.
                </p>
              )}
              {replyLow && (
                <p className="font-heading font-bold text-rose-700 dark:text-rose-200">
                  Positive reply rate {percent(m.outreach.positiveRate, 2)} is below the {percent(minPositive)} target. Review your copy and targeting.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('daily-log')}
            className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-heading font-bold text-white transition shrink-0"
          >
            Review Daily Log
          </button>
        </div>
      )}

      {/* LinkedIn numbers */}
      {m.hasLinkedIn && (
        <LinkedInPanel
          funnel={m.linkedin}
          today={m.linkedinToday}
          periodLabel={m.current.label}
          onOpenProspects={() => onNavigateTab('prospects')}
        />
      )}

      {/* Today's work: who to write to, who has no date, everything that is due */}
      {(m.hasLinkedIn || m.noDate.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {m.hasLinkedIn && (
            <div className={m.noDate.length ? 'min-w-0 xl:col-span-2' : 'min-w-0 xl:col-span-3'}>
              <MessageToday
                queue={m.toWrite}
                waiting={m.waiting}
                today={today}
                readOnly={readOnly}
                onSent={actions.onSent}
                onAccepted={actions.onAccepted}
                onOpen={handlers.onOpenProspect}
              />
            </div>
          )}
          {m.noDate.length > 0 && (
            <div className={m.hasLinkedIn ? 'min-w-0' : 'min-w-0 xl:col-span-3'}>
              <NoDatePanel
                prospects={m.noDate}
                today={today}
                readOnly={readOnly}
                onSchedule={actions.onSchedule}
                onOpen={handlers.onOpenProspect}
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="min-w-0 xl:col-span-2">
          <ActionCenter items={m.actionItems} handlers={handlers} readOnly={readOnly} />
        </div>
        <SopChecklist
          today={today}
          goals={{ m6: settings.targetMrrMonth6 || 0, m12: settings.targetMrrMonth12 || 0 }}
          readOnly={readOnly}
          onNavigateTab={onNavigateTab}
        />
      </div>

      {/* Activity + funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel className="xl:col-span-2">
          <PanelHeader
            icon={<Activity size={18} className="text-brand-ink" />}
            title="Outreach activity"
            subtitle={`Emails and LinkedIn invitations per ${m.activity[0]?.label.startsWith('Wk') ? 'week' : 'day'} · ${m.outreach.daysLogged} day${m.outreach.daysLogged === 1 ? '' : 's'} of cold email in this period`}
          />
          <OutreachActivityChart data={m.activity} />
        </Panel>

        <Panel>
          <PanelHeader
            icon={<Filter size={18} className="text-brand-ink" />}
            title="Cold email funnel"
            subtitle="From Daily Logs and clients started in this period"
          />
          <div className="space-y-3">
            {m.funnel.map((step, i) => (
              <div key={step.key}>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <span className="text-xs font-heading font-bold text-primary">{step.label}</span>
                  <span className="text-xs tabular-nums">
                    <span className="font-extrabold text-primary">{step.value.toLocaleString()}</span>
                    {i > 0 && (
                      <span className="text-secondary ml-1.5">
                        {step.conversion === null ? '—' : `${step.conversion.toFixed(step.conversion < 10 ? 1 : 0)}%`}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-raised overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand dark:bg-brand"
                    style={{ width: `${step.value > 0 ? Math.max(step.share, 1) : 0}%`, opacity: 1 - i * 0.12 }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-secondary mt-4 pt-3 border-t border-line">
            % = conversion from the step above. Open pipeline, all channels:{' '}
            <button
              type="button"
              onClick={() => onNavigateTab('prospects')}
              className="tabular-nums font-bold text-brand-ink hover:underline"
            >
              {m.openPipeline.length} prospects
            </button>
          </p>
        </Panel>
      </div>

      {/* Cold email */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
          <KpiCard icon={Mail} label="Cold emails sent" value={m.outreach.sent.toLocaleString()} accent="#0E8A8F">
            {m.outreachPrev && <DeltaChip value={delta(m.outreach.sent, m.outreachPrev.sent)} />}
            <div>
              <div className="flex justify-between mb-1">
                <span>Pace vs {m.target.toLocaleString()} target</span>
                <span className="tabular-nums font-bold text-primary">
                  {m.target > 0 ? Math.round((m.outreach.sent / m.target) * 100) : 0}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-raised overflow-hidden">
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${m.target > 0 ? Math.min(100, (m.outreach.sent / m.target) * 100) : 0}%` }}
                />
              </div>
            </div>
          </KpiCard>

          <KpiCard
            icon={MessageSquareReply}
            label="Reply rate"
            value={m.outreach.sent ? percent(m.outreach.replyRate) : '—'}
            accent="#00B8D9"
          >
            {m.outreachPrev && m.outreachPrev.sent > 0 && m.outreach.sent > 0 && (
              <DeltaChip value={delta(m.outreach.replyRate, m.outreachPrev.replyRate)} format="points" />
            )}
            <p>
              Positive <span className="tabular-nums font-bold text-primary">{percent(m.outreach.positiveRate, 2)}</span>
              {' · '}Bounce{' '}
              <span
                className={`tabular-nums font-bold ${
                  m.outreach.bounceRate > maxBounce ? 'text-rose-700 dark:text-rose-300' : 'text-primary'
                }`}
              >
                {percent(m.outreach.bounceRate)}
              </span>{' '}
              (max {percent(maxBounce, 0)})
            </p>
          </KpiCard>
        </div>
        <Panel className="xl:col-span-2">
          <PanelHeader
            icon={<MessageSquareReply size={18} className="text-brand-ink" />}
            title="Deliverability & replies"
            subtitle="Weekly reply and bounce rate"
          />
          <RatesChart data={m.rates} maxBounce={maxBounce} minPositive={minPositive} />
        </Panel>
      </div>

      {/* Money */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
          <KpiCard icon={DollarSign} label="MRR (active clients)" value={money(m.mrrNow)} accent="#1A9A6C">
            {m.mrrBefore !== null && <DeltaChip value={delta(m.mrrNow, m.mrrBefore)} suffix={`vs ${m.previous?.end}`} />}
            <p>
              {m.won.length} new client{m.won.length === 1 ? '' : 's'} in period
              {m.wonPrev && <> · {m.wonPrev.length} before</>}
            </p>
          </KpiCard>

          <KpiCard icon={Wallet} label="Net cash (collected − spent)" value={money(m.cash.net)} accent="#BF7A10">
            {m.cashPrev && <DeltaChip value={delta(m.cash.net, m.cashPrev.net)} />}
            <p>
              In <span className="tabular-nums font-bold text-primary">{money(m.cash.collected)}</span> · Out{' '}
              <span className="tabular-nums font-bold text-primary">{money(m.cash.expenses)}</span> · Unpaid{' '}
              <span className="tabular-nums font-bold text-primary">{money(m.cash.outstanding)}</span>
            </p>
          </KpiCard>
        </div>
        <div className="xl:col-span-2">
          <GoalForecast forecast={m.forecast} />
        </div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Panel>
          <PanelHeader
            icon={<TrendingUp size={18} className="text-emerald-700 dark:text-emerald-300" />}
            title="MRR growth"
            subtitle="Last 12 months · counts clients that are active today from their start date"
          />
          <MrrChart data={m.mrrSeries} goal={settings.targetMrrMonth12 || 0} goalLabel="Month 12 goal" />
        </Panel>
        <Panel>
          <PanelHeader
            icon={<Wallet size={18} className="text-amber-700 dark:text-amber-300" />}
            title="Cash flow"
            subtitle="Collected revenue (paid invoices) vs expenses, last 6 months"
            action={
              <button
                type="button"
                onClick={() => onNavigateTab('financials')}
                className="text-[13px] font-heading font-bold text-brand-ink hover:underline"
              >
                Financials →
              </button>
            }
          />
          <CashflowChart data={m.cashflow} />
        </Panel>
      </div>
    </div>
  );
}
