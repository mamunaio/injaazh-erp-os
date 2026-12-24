'use client';

import React, { memo } from 'react';
import Link from 'next/link';
import { AlertTriangle, Database, Loader2, RotateCcw } from 'lucide-react';
import { NAV_GROUPS } from '@/components/layout/navigation';
import type { Block, ChatMessage } from '@/lib/copilot/types';
import { AiText, CopyButton } from './AiText';
import { BlockCard, type Presses } from './Blocks';
import type { Live } from './useCopilot';
import type { Words } from './words';

const pageNames = new Map(NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.href, i.name] as const)));

/** Where the figures come from, each with its page. */
const Sources = ({ pages, t, go }: { pages: string[]; t: Words; go: () => void }) => (
  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug text-secondary">
    <Database aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {t('looked')}:
    {pages.map((p) => <Link key={p} href={p} onClick={go} className="font-semibold hover:text-primary hover:underline">{pageNames.get(p) || p}</Link>)}
  </p>
);

/** What waits for a press comes first, the look-ups behind it after that. */
const inOrder = (blocks: Block[] = []) => {
  const waits = (b: Block) => b.type === 'action' || b.type === 'timer';
  return [...blocks.filter(waits), ...blocks.filter((b) => !waits(b))];
};

export function UserMessage({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-xs leading-relaxed text-white">{text}</p>
    </div>
  );
}

interface Shared {
  t: Words;
  presses: Presses;
}

export const Answer = memo(function Answer({ message: m, last, onAsk, onRetry, t, presses }: Shared & { message: ChatMessage; last: boolean; onAsk(text: string): void; onRetry(): void }) {
  return (
    <div className="space-y-2.5">
      {m.text && <AiText text={m.text} t={t} />}
      {inOrder(m.blocks).map((b, i) => <BlockCard key={b.type === 'action' ? b.id : i} block={b} t={t} presses={presses} />)}
      {m.problem && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface-raised px-3 py-2 text-[13px] leading-snug text-primary">
          <span className="flex min-w-[200px] flex-1 items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" /> {m.problem}</span>
          {last && <button type="button" onClick={onRetry} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-brand-ink hover:underline"><RotateCcw className="h-3.5 w-3.5" /> {t('retry')}</button>}
        </div>
      )}
      {(m.text || !!m.looked?.length) && (
        <div className="flex min-h-9 flex-wrap items-center gap-x-2">
          {!!m.looked?.length && <Sources pages={m.looked} t={t} go={presses.go} />}
          {m.text && <CopyButton text={m.text} t={t} className="-mr-2 ml-auto" />}
        </div>
      )}
      {last && !!m.suggestions?.length && (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {m.suggestions.map((s) => (
            <button key={s} type="button" onClick={() => onAsk(s)} className="min-h-9 rounded-full border border-line bg-surface px-3 py-1 text-left text-[13px] font-semibold leading-snug text-brand-ink transition-colors hover:border-brand-ink">{s}</button>
          ))}
        </div>
      )}
    </div>
  );
});

export function LiveAnswer({ live, t, presses }: Shared & { live: Live }) {
  return (
    <div className="space-y-2.5" aria-busy="true">
      {live.text && <AiText text={live.text} t={t} />}
      {live.now && (
        <p className="flex items-center gap-2 text-[13px] font-semibold text-brand-ink"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> {live.now}…</p>
      )}
      {inOrder(live.blocks).map((b, i) => <BlockCard key={b.type === 'action' ? b.id : i} block={b} t={t} presses={presses} />)}
    </div>
  );
}
