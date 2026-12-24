'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, ChevronDown, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { DayScreenshots } from '@/components/timer/Screenshots';
import { EmptyNote, Figures, PageHeader, Panel, quietButton } from '@/components/ui/page';
import type { MemberStatus, MissingReason, TeamEntry, TeamMember, TeamTime } from '@/lib/workTimer/server';
import { addDays, hoursMinutes, stopwatch } from '@/lib/workTimer/time';

const REFRESH_MS = 30_000;

const STATUS: Record<MemberStatus, { label: string; dot: string }> = {
  working: { label: 'Working', dot: 'bg-emerald-500' },
  idle: { label: 'Away', dot: 'bg-amber-500' },
  unseen: { label: 'Not seen', dot: 'bg-amber-500' },
  paused: { label: 'Paused', dot: 'bg-amber-500' },
  off: { label: 'No timer', dot: 'bg-slate-300 dark:bg-slate-600' },
};

const ROLES: Record<string, string> = { owner: 'Owner', admin: 'Admin', editor: 'Editor', marketplace_team: 'Marketplace team', viewer: 'View only' };

const NO_PICTURE: Record<MissingReason, string> = {
  device: 'stopped on a device that cannot take one',
  'not-shared': 'the screen was not shared any more',
  failed: 'it could not be saved',
};

const dayDate = (key: string) => new Date(`${key}T12:00:00`);
const shortDay = (key: string) => dayDate(key).toLocaleDateString('en-US', { weekday: 'short' });
const longDay = (key: string) => dayDate(key).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const hhmm = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return Number.isNaN(h) || Number.isNaN(m) ? v : new Date(2000, 0, 1, h, m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};
const total = (m: TeamMember) => Object.values(m.days).reduce((a, b) => a + b, 0);
const compact = (s?: number) => (s ? `${Math.floor(Math.round(s / 60) / 60)}:${String(Math.round(s / 60) % 60).padStart(2, '0')}` : '–');

export default function TeamTimeClient() {
  const [week, setWeek] = useState<string | null>(null);
  const [data, setData] = useState<TeamTime | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async (signal?: AbortSignal) => {
    const q = new URLSearchParams({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(week ? { week } : {}) });
    try {
      const res = await (await fetch(`/api/work-timer/team?${q}`, { cache: 'no-store', signal })).json();
      if (!res.success) return setError(res.error);
      setData(res.data);
      setLoadedAt(Date.now());
      setError('');
    } catch {
      if (!signal?.aborted) setError('No connection. The page tries again by itself.');
    }
  }, [week]);

  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal);
    const id = setInterval(() => document.visibilityState === 'visible' && void load(stop.signal), REFRESH_MS);
    const seconds = setInterval(() => setTick(Date.now()), 1000);
    return () => {
      stop.abort();
      clearInterval(id);
      clearInterval(seconds);
    };
  }, [load]);

  const projects = useMemo(() => {
    const map = new Map<string, { name: string; seconds: number; people: Set<string> }>();
    data?.members.forEach((m) => m.entries.forEach((e) => {
      const p = map.get(e.project) || { name: e.project, seconds: 0, people: new Set<string>() };
      p.seconds += e.seconds;
      p.people.add(m.name);
      map.set(e.project, p);
    }));
    return [...map.values()].sort((a, b) => b.seconds - a.seconds);
  }, [data]);

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        <PageHeader title="Team time" note="Who is working on what, and everyone's hours" />
        <Panel>{error ? <EmptyNote>{error}</EmptyNote> : <p className="flex items-center justify-center gap-2 py-6 text-xs text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Loading</p>}</Panel>
      </div>
    );
  }

  const { days, today, members } = data;
  const thisWeek = days.includes(today);
  // Running timers move on between two loads.
  const extra = Math.max(0, Math.floor((tick - loadedAt) / 1000));
  const working = members.filter((m) => m.status === 'working');
  const sumToday = members.reduce((n, m) => n + (m.days[today] || 0), 0);
  const sumWeek = members.reduce((n, m) => n + total(m), 0);
  const byHand = members.reduce((n, m) => n + m.entries.reduce((k, e) => k + (e.manual ? e.seconds : 0), 0), 0);
  const range = `${dayDate(days[0]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to ${dayDate(days[6]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <PageHeader title="Team time" note="Who is working on what, and everyone's hours">
        <button type="button" aria-label="Week before" onClick={() => setWeek(addDays(days[0], -7))} className={`${quietButton} !px-3`}><ChevronLeft className="h-4 w-4" /></button>
        <span className="min-w-[130px] text-center text-xs font-bold tabular-nums text-primary">{thisWeek ? 'This week' : range}</span>
        <button type="button" aria-label="Week after" disabled={thisWeek} onClick={() => setWeek(addDays(days[0], 7))} className={`${quietButton} !px-3`}><ChevronRight className="h-4 w-4" /></button>
        {!thisWeek && <button type="button" onClick={() => setWeek(null)} className={quietButton}>This week</button>}
      </PageHeader>

      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}

      <Figures
        items={[
          { label: 'Working now', value: `${working.length} of ${members.length}` },
          ...(thisWeek ? [{ label: 'Team today', value: hoursMinutes(sumToday) }] : []),
          { label: thisWeek ? 'Team this week' : `Team, ${range}`, value: hoursMinutes(sumWeek) },
          { label: 'Typed in by hand', value: hoursMinutes(byHand), note: 'Added without the timer' },
        ]}
      />

      <Panel title="People" className="!p-0 [&>div:first-child]:px-4 [&>div:first-child]:pt-4 sm:[&>div:first-child]:px-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-y border-line bg-surface-raised text-[13px] text-secondary">
                <th className="px-4 py-2.5 font-semibold sm:px-5">Name</th>
                <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Now</th>
                {thisWeek && <th className="px-3 py-2.5 text-right font-semibold">Today</th>}
                <th className="px-3 py-2.5 text-right font-semibold">Week</th>
                {days.map((d) => (
                  <th key={d} className={`hidden px-2 py-2.5 text-right font-semibold xl:table-cell ${d === today ? 'text-brand-ink' : ''}`}>{shortDay(d)}</th>
                ))}
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <React.Fragment key={m.id}>
                  <tr className="cursor-pointer border-b border-line hover:bg-surface-raised" onClick={() => setOpen(open === m.id ? null : m.id)}>
                    <td className="px-4 py-3 align-top sm:px-5">
                      <p className="font-bold leading-snug text-primary">{m.name}</p>
                      <p className="text-[13px] leading-snug text-secondary">{ROLES[m.role] || m.role}</p>
                      <div className="mt-1.5 md:hidden"><Now member={m} extra={extra} screenshots={data.pictures} now={data.now} /></div>
                    </td>
                    <td className="hidden max-w-[360px] px-3 py-3 align-top md:table-cell"><Now member={m} extra={extra} screenshots={data.pictures} now={data.now} /></td>
                    {thisWeek && <td className="whitespace-nowrap px-3 py-3 text-right align-top font-bold tabular-nums text-primary">{hoursMinutes(m.days[today] || 0)}</td>}
                    <td className="whitespace-nowrap px-3 py-3 text-right align-top font-bold tabular-nums text-primary">{hoursMinutes(total(m))}</td>
                    {days.map((d) => (
                      <td key={d} title={`${longDay(d)}: ${hoursMinutes(m.days[d] || 0)}`} className={`hidden px-2 py-3 text-right align-top tabular-nums xl:table-cell ${m.days[d] ? 'text-primary' : 'text-muted'}`}>
                        {d > today ? '' : compact(m.days[d])}
                      </td>
                    ))}
                    <td className="pr-3 align-top">
                      <button type="button" aria-expanded={open === m.id} aria-label={`Entries of ${m.name}`} className="grid h-10 w-10 place-items-center rounded-xl text-secondary" onClick={(e) => { e.stopPropagation(); setOpen(open === m.id ? null : m.id); }}>
                        <ChevronDown className={`h-4 w-4 transition-transform ${open === m.id ? 'rotate-180' : ''}`} />
                      </button>
                    </td>
                  </tr>
                  {open === m.id && (
                    <tr className="border-b border-line">
                      <td colSpan={12} className="bg-surface-raised px-4 py-3 sm:px-5"><Entries member={m} today={today} /></td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title={thisWeek ? 'Projects this week' : `Projects, ${range}`}>
        {projects.length === 0 ? (
          <EmptyNote>No time in this week yet.</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {projects.map((p) => (
              <li key={p.name}>
                <div className="mb-1 flex items-baseline gap-3 text-xs">
                  <span className="min-w-0 truncate font-semibold text-primary">{p.name}</span>
                  <span className="hidden min-w-0 truncate text-secondary sm:inline">{[...p.people].join(', ')}</span>
                  <span className="ml-auto shrink-0 font-bold tabular-nums text-primary">{hoursMinutes(p.seconds)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-raised">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(1, (p.seconds / projects[0].seconds) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Now({ member: m, extra, screenshots, now }: { member: TeamMember; extra: number; screenshots: boolean; now: number }) {
  const s = STATUS[m.status];
  const note =
    m.status === 'idle' ? `Away from the computer since ${clock(m.now!.since)}`
    : m.status === 'unseen' ? `ERP closed or computer asleep since ${clock(m.now!.since)}`
    : m.status === 'paused' ? `Paused at ${clock(m.now!.since)}`
    : null;
  // A picture comes every 4 to 6 minutes, so ten without one means that nothing is shared.
  const lastPicture = m.now?.lastPictureAt ?? m.now?.since ?? now;
  const missing = !screenshots || m.status !== 'working' ? null
    : !m.now!.pictures ? 'No screenshots from this device'
    : now - lastPicture > 10 * 60_000 ? `No screenshot since ${clock(lastPicture)}`
    : null;
  return (
    <div className="flex gap-2">
      <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
      <div className="min-w-0">
        {m.now ? (
          <>
            <p className="leading-snug text-primary">
              <span className="font-semibold">{m.now.task}</span>{' '}
              <span className="whitespace-nowrap tabular-nums text-secondary">{stopwatch(m.now.seconds + (m.status === 'working' ? extra : 0))}</span>
            </p>
            <p className="text-[13px] leading-snug text-secondary">{m.now.project}</p>
            {note && <p className="text-[13px] leading-snug text-amber-700 dark:text-amber-300">{note}</p>}
            {missing && <p className="text-[13px] leading-snug text-amber-700 dark:text-amber-300">{missing}</p>}
          </>
        ) : (
          <p className="text-secondary">{s.label}</p>
        )}
      </div>
    </div>
  );
}

function Entries({ member, today }: { member: TeamMember; today: string }) {
  const [shown, setShown] = useState<string | null>(null);
  if (!member.entries.length) return <p className="text-xs text-secondary">No time in this week yet.</p>;
  const byDay = new Map<string, TeamEntry[]>();
  member.entries.forEach((e) => byDay.set(e.day, [...(byDay.get(e.day) || []), e]));
  return (
    <div className="space-y-4">
      {[...byDay.entries()].map(([day, entries]) => (
        <div key={day}>
          <p className="mb-1 flex justify-between text-[13px] font-bold text-secondary">
            <span>{day === today ? 'Today' : longDay(day)}</span>
            <span className="tabular-nums">{hoursMinutes(member.days[day] || 0)}</span>
          </p>
          {member.pictures[day] && (
            <div className="mb-2">
              <button type="button" aria-expanded={shown === day} onClick={() => setShown(shown === day ? null : day)} className="inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-brand-ink hover:underline">
                <Camera className="h-4 w-4" />
                {shown === day ? 'Hide screenshots' : `${member.pictures[day].count} screenshot${member.pictures[day].count === 1 ? '' : 's'}`}
                {member.pictures[day].deleted > 0 && <span className="font-normal text-secondary">{member.pictures[day].deleted} deleted by {member.name}</span>}
              </button>
              {shown === day && <div className="mt-1 rounded-xl border border-line bg-surface p-3"><DayScreenshots day={day} person={member.id} version={member.pictures[day].count} /></div>}
            </div>
          )}
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {entries.map((e) => {
              const notes = [
                e.manual && 'typed in by hand',
                e.edited && 'length changed afterwards',
                e.missingPicture && `no last screenshot, ${NO_PICTURE[e.missingPicture]}`,
                e.keptAwaySeconds && `${hoursMinutes(e.keptAwaySeconds)} of it away from the computer`,
              ].filter(Boolean);
              return (
                <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 px-3 py-2 text-xs">
                  <span className="w-[150px] shrink-0 tabular-nums text-secondary">{hhmm(e.start)} – {hhmm(e.end)}</span>
                  <span className="min-w-0 flex-1 basis-[180px]">
                    <span className="font-semibold text-primary">{e.task}</span> <span className="text-secondary">{e.project}</span>
                    {e.live && <span className="block text-[13px] text-emerald-700 dark:text-emerald-300">running now</span>}
                    {notes.length > 0 && <span className="block text-[13px] text-amber-700 dark:text-amber-300">{notes.join(', ')}</span>}
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-primary">{hoursMinutes(e.seconds)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
