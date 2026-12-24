'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, BarChart3, Check, ChevronRight, CircleSlash, ExternalLink, Loader2, Table2, Undo2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { toggleTaskComplete } from '@/app/actions/taskActions';
import type { ActionBlock, Block, ChartBlock, FiguresBlock, LeadsBlock, QuickAction, TableBlock, TasksBlock, Tone, Unit } from '@/lib/copilot/types';
import TimerCard from './TimerCard';
import type { Words } from './words';

const BarsOverTime = dynamic(() => import('./BarsOverTime'), { ssr: false });

export interface Presses {
  press(id: string, what: 'confirm' | 'cancel' | 'undo'): Promise<void>;
  offer(action: QuickAction): Promise<void>;
  changed(): void;
  /** A link was followed. */
  go(): void;
}

const ink = (tone?: Tone) =>
  tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : tone === 'bad' ? 'text-rose-700 dark:text-rose-300' : tone === 'warn' ? 'text-amber-700 dark:text-amber-300' : 'text-primary';

/** Runs one press at a time and says it when it did not work. */
export function usePress() {
  const [busy, setBusy] = useState('');
  const run = async (name: string, work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(name);
    try {
      await work();
    } catch (err) {
      toast.error((err as Error).message || 'It did not work');
    } finally {
      setBusy('');
    }
  };
  return { busy, run };
}

export const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <section className={`overflow-hidden rounded-2xl border border-line bg-surface ${className}`}>{children}</section>
);

function Head({ title, href, total, shown, t, go, children }: { title: string; href?: string; total?: number; shown?: number; t: Words; go: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3.5 pb-1.5 pt-3">
      <h3 className="mr-auto min-w-0 text-xs font-bold leading-snug text-primary">
        {title}
        {total !== undefined && <span className="ml-1.5 font-semibold tabular-nums text-secondary">{shown !== undefined && shown < total ? `${shown} ${t('of')} ${total}` : total}</span>}
      </h3>
      {children}
      {href && (
        <Link href={href} onClick={go} className="inline-flex shrink-0 items-center text-[13px] font-semibold text-brand-ink hover:underline">
          {t(total !== undefined && shown !== undefined && shown < total ? 'seeAll' : 'open')} <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function FiguresCard({ block, go }: { block: FiguresBlock; go: () => void }) {
  return (
    <Card>
      {block.title && <h3 className="px-3.5 pb-2 pt-3 text-xs font-bold text-primary">{block.title}</h3>}
      <dl className={`grid grid-cols-2 [&>:last-child:nth-child(odd)]:col-span-2 ${block.items.length === 3 ? '@xl:grid-cols-3 @xl:[&>:last-child:nth-child(odd)]:col-span-1' : block.items.length === 4 ? '@xl:grid-cols-4' : ''} ${block.title ? 'border-t border-line' : ''}`}>
        {block.items.map((f) => {
          const body = (
            <>
              <dt className="text-[13px] leading-snug text-secondary">{f.label}</dt>
              <dd className={`text-base font-extrabold tabular-nums leading-tight ${ink(f.tone)}`}>{f.value}</dd>
              {f.note && <dd className="mt-0.5 text-[13px] leading-snug text-secondary">{f.note}</dd>}
            </>
          );
          const box = 'px-3.5 py-2.5 shadow-[0_0_0_0.5px_var(--line)]';
          return f.href ? <Link key={f.label} href={f.href} onClick={go} className={`${box} block transition-colors hover:bg-surface-raised`}>{body}</Link> : <div key={f.label} className={box}>{body}</div>;
        })}
      </dl>
    </Card>
  );
}

function TableCard({ block, t, go }: { block: TableBlock; t: Words; go: () => void }) {
  const [first, ...rest] = block.columns;
  const Name = ({ row }: { row: TableBlock['rows'][number] }) =>
    row.href ? <Link href={row.href} onClick={go} className="font-semibold text-primary hover:text-brand-ink hover:underline">{row.cells[0]}</Link> : <span className="font-semibold text-primary">{row.cells[0]}</span>;
  return (
    <Card>
      <Head title={block.title} href={block.href} total={block.total} shown={block.rows.length} t={t} go={go} />
      {/* Four columns do not fit a narrow window, so there each row is its name with the rest beneath. */}
      <ul className="@xl:hidden">
        {block.rows.map((r, n) => (
          <li key={n} className="border-t border-line px-3.5 py-2.5 text-xs leading-snug">
            <Name row={r} />
            <p className={`mt-0.5 flex flex-wrap gap-x-3 text-[13px] ${r.tone ? ink(r.tone) : 'text-secondary'}`}>
              {rest.map((c, i) => r.cells[i + 1] && <span key={c.label} className="tabular-nums"><span className="sr-only">{c.label}: </span>{r.cells[i + 1]}</span>)}
            </p>
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-[13px] @xl:table">
        <thead>
          <tr className="text-secondary">{[first, ...rest].map((c) => <th key={c.label} className={`px-3.5 py-1.5 font-semibold ${c.right ? 'text-right' : 'text-left'}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((r, n) => (
            <tr key={n} className="border-t border-line">
              <td className="px-3.5 py-2"><Name row={r} /></td>
              {rest.map((c, i) => <td key={c.label} className={`px-3.5 py-2 tabular-nums ${c.right ? 'text-right' : ''} ${ink(r.tone)}`}>{r.cells[i + 1]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

const FORMAT: Record<Unit, (n: number) => string> = {
  usd: (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`,
  bdt: (n) => `৳${Math.round(n).toLocaleString('en-US')}`,
  hours: (n) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} h`,
  count: (n) => n.toLocaleString('en-US'),
};
const thousands = (n: number) => (Math.abs(n) >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(+n.toFixed(1)));
const SHORT: Record<Unit, (n: number) => string> = { usd: (n) => `$${thousands(n)}`, bdt: (n) => `৳${thousands(n)}`, hours: (n) => `${thousands(n)}h`, count: thousands };

function ChartCard({ block, t, go }: { block: ChartBlock; t: Words; go: () => void }) {
  const [asTable, setAsTable] = useState(false);
  const format = FORMAT[block.unit];
  const max = Math.max(...block.points.flatMap((p) => p.values), 0) || 1;
  return (
    <Card>
      <Head title={block.title} href={block.href} t={t} go={go}>
        {block.kind === 'bars' && (
          <button type="button" onClick={() => setAsTable(!asTable)} className="inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-secondary hover:text-primary">
            {asTable ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />} {t(asTable ? 'chart' : 'table')}
          </button>
        )}
      </Head>
      {block.kind === 'ranks' ? (
        // Every bar carries its name and value, so there is nothing to look up.
        <ul className="space-y-2 px-3.5 pb-3.5 pt-1">
          {block.points.map((p) => (
            <li key={p.label} className="text-[13px] leading-snug">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-secondary">{p.label}</span>
                <span className="font-semibold tabular-nums text-primary">{format(p.values[0])}</span>
              </span>
              <span aria-hidden="true" className="mt-0.5 block h-2 rounded-full bg-surface-raised">
                <span className="block h-2 rounded-full bg-brand" style={{ width: `${Math.max(0, (p.values[0] / max) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : asTable ? (
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-secondary"><th />{block.series.map((s) => <th key={s} className="px-3.5 py-1.5 text-right font-semibold">{s}</th>)}</tr></thead>
            <tbody>
              {block.points.map((p) => (
                <tr key={p.label} className="border-t border-line">
                  <td className="px-3.5 py-1.5 text-secondary">{p.label}</td>
                  {p.values.map((v, i) => <td key={i} className="px-3.5 py-1.5 text-right tabular-nums text-primary">{format(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-2 pb-3">
          {block.series.length > 1 && (
            <p className="flex gap-4 px-1.5 pb-1 text-[13px] text-secondary">
              {block.series.map((s, i) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-[3px] ${i ? 'bg-[#D2642B] dark:bg-[#EB8A4E]' : 'bg-[#0C6B6F] dark:bg-[#3FB8AF]'}`} /> {s}
                </span>
              ))}
            </p>
          )}
          <div className="h-44"><BarsOverTime block={block} format={format} short={SHORT[block.unit]} /></div>
        </div>
      )}
      {block.note && <p className="px-3.5 pb-3 text-[13px] leading-snug text-secondary">{block.note}</p>}
    </Card>
  );
}

const smallButton = 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-semibold text-primary transition-colors hover:border-brand-ink disabled:opacity-50';

function LeadsCard({ block, t, presses }: { block: LeadsBlock; t: Words; presses: Presses }) {
  const { busy, run } = usePress();
  return (
    <Card>
      <Head title={block.title} href={block.href} total={block.total} shown={block.items.length} t={t} go={presses.go} />
      <ul>
        {block.items.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-3.5 py-2.5">
            <div className="min-w-[180px] flex-1 leading-snug">
              <Link href={`/lead-gen/prospects?lead=${encodeURIComponent(l.id)}`} onClick={presses.go} className="text-xs font-semibold text-primary hover:text-brand-ink hover:underline">{l.name}</Link>
              {l.sub && <p className="text-[13px] text-secondary">{l.sub}</p>}
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px]">
                <span className="font-semibold text-brand-ink">{l.status}</span>
                {l.due && <span className={l.late ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-secondary'}>{l.due}</span>}
                {l.profile && (
                  <a href={l.profile} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-secondary hover:text-primary hover:underline">
                    {t('profile')} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </p>
            </div>
            {l.next && (
              <button type="button" disabled={!!busy} onClick={() => void run(l.id, () => presses.offer(l.next!))} className={smallButton}>
                {busy === l.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {l.next.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function TasksCard({ block, t, presses }: { block: TasksBlock; t: Words; presses: Presses }) {
  /** Ticks of this moment, until the saved ones are back. */
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const tick = async (id: string, done: boolean) => {
    setTicks((x) => ({ ...x, [id]: done }));
    const res = await toggleTaskComplete(id, done).catch(() => null);
    if (res?.success) return presses.changed();
    setTicks((x) => ({ ...x, [id]: !done }));
    toast.error('Could not update the task');
  };
  return (
    <Card>
      <Head title={block.title} href={block.href} total={block.total} shown={block.items.length} t={t} go={presses.go} />
      <ul>
        {block.items.map((task) => {
          const done = ticks[task.id] ?? task.done;
          return (
            <li key={task.id} className="border-t border-line">
              <label className={`flex items-start gap-3 px-3.5 py-2.5 ${block.canTick ? 'cursor-pointer hover:bg-surface-raised' : ''}`}>
                {block.canTick && (
                  <>
                    <input type="checkbox" checked={done} onChange={(e) => void tick(task.id, e.target.checked)} className="peer sr-only" />
                    <span aria-hidden="true" className={`mt-px grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-ink ${done ? 'border-brand bg-brand text-white' : 'border-secondary/50'}`}>
                      {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  </>
                )}
                <span className="min-w-0 text-xs leading-snug">
                  <span className={done ? 'text-secondary line-through' : 'font-semibold text-primary'}>{task.title}</span>
                  {(task.note || task.high) && (
                    <span className={`block text-[13px] ${task.late && !done ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-secondary'}`}>{[task.high ? 'High' : '', task.note].filter(Boolean).join(' · ')}</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ActionCard({ block, t, presses }: { block: ActionBlock; t: Words; presses: Presses }) {
  const { busy, run } = usePress();
  const [all, setAll] = useState(false);
  const waiting = block.state === 'waiting';
  const items = block.items || [];
  const shown = all ? items : items.slice(0, 5);
  const word = block.state === 'cancelled' ? t('cancelled') : block.state === 'expired' ? t('expired') : block.state === 'failed' ? block.result || t('failed') : block.result;
  return (
    <Card className={waiting ? 'border-brand-ink/60 ring-1 ring-brand-ink/25' : ''}>
      <div className={waiting ? '' : 'opacity-75'}>
        <h3 className="px-3.5 pt-3 text-xs font-bold text-primary">{block.title}</h3>
        <dl className="space-y-1 px-3.5 py-2">
          {block.lines.map((l) => (
            <div key={l.label} className="grid grid-cols-[minmax(84px,auto)_1fr] gap-x-3 text-xs leading-snug">
              <dt className="text-secondary">{l.label}</dt>
              <dd className="min-w-0 break-words font-semibold text-primary">
                {l.from !== undefined && (
                  <>
                    <span className="font-normal text-secondary line-through">{l.from}</span> <ArrowRight aria-label={t('before')} className="mx-0.5 inline h-3.5 w-3.5 text-secondary" />{' '}
                  </>
                )}
                {l.to}
              </dd>
            </div>
          ))}
        </dl>
        {!!items.length && (
          <ul className="mx-3.5 mb-2 divide-y divide-line rounded-xl border border-line text-[13px] leading-snug">
            {shown.map((i, n) => <li key={n} className="px-3 py-1.5"><span className="font-semibold text-primary">{i.name}</span>{i.detail && <span className="text-secondary"> · {i.detail}</span>}</li>)}
            {items.length > shown.length && (
              <li><button type="button" onClick={() => setAll(true)} className="min-h-9 w-full px-3 text-left font-semibold text-brand-ink hover:underline">{items.length - shown.length} {t('more')}</button></li>
            )}
          </ul>
        )}
      </div>
      {block.warning && waiting && (
        <p className="mx-3.5 mb-2 flex gap-2 rounded-xl bg-sun px-3 py-2 text-[13px] leading-snug text-[var(--sun-ink)]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {block.warning}</p>
      )}
      {waiting ? (
        <div className="flex gap-2 px-3.5 pb-3.5 pt-1">
          <button type="button" disabled={!!busy} onClick={() => void run('confirm', () => presses.press(block.id, 'confirm'))} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-60">
            {busy === 'confirm' && <Loader2 className="h-4 w-4 animate-spin" />} {block.button}
          </button>
          <button type="button" disabled={!!busy} onClick={() => void run('cancel', () => presses.press(block.id, 'cancel'))} className="min-h-11 rounded-xl border border-line px-4 text-xs font-semibold text-primary hover:border-brand-ink disabled:opacity-60">{t('cancel')}</button>
        </div>
      ) : (
        <div role="status" className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-3.5 py-1.5 text-[13px]">
          <span className={`mr-auto inline-flex items-center gap-1.5 font-semibold ${block.state === 'done' ? ink('good') : block.state === 'failed' ? ink('bad') : 'text-secondary'}`}>
            {block.state === 'done' ? <Check className="h-4 w-4" /> : block.state === 'undone' ? <Undo2 className="h-4 w-4" /> : <CircleSlash className="h-4 w-4" />} {word}
          </span>
          {block.canUndo && (
            <button type="button" disabled={!!busy} onClick={() => void run('undo', () => presses.press(block.id, 'undo'))} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-secondary hover:text-primary disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />} {t('undo')}
            </button>
          )}
          {block.href && block.state === 'done' && <Link href={block.href} onClick={presses.go} className="inline-flex min-h-9 items-center font-semibold text-brand-ink hover:underline">{t('open')} <ChevronRight className="h-3.5 w-3.5" /></Link>}
        </div>
      )}
    </Card>
  );
}

export function BlockCard({ block, t, presses }: { block: Block; t: Words; presses: Presses }) {
  switch (block.type) {
    case 'figures': return <FiguresCard block={block} go={presses.go} />;
    case 'table': return <TableCard block={block} t={t} go={presses.go} />;
    case 'chart': return <ChartCard block={block} t={t} go={presses.go} />;
    case 'leads': return <LeadsCard block={block} t={t} presses={presses} />;
    case 'tasks': return <TasksCard block={block} t={t} presses={presses} />;
    case 'action': return <ActionCard block={block} t={t} presses={presses} />;
    case 'timer': return <TimerCard block={block} t={t} />;
    default: return null;
  }
}
