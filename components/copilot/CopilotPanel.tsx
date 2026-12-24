'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, Bot, Briefcase, CalendarCheck, Clock, FileText, History, Languages, ListChecks, Loader2, Mail, Maximize2, MessageCircle,
  Minimize2, Receipt, Send, Square, SquarePen, Store, Trash2, Users, Wallet, X, type LucideIcon,
} from 'lucide-react';
import { DEFAULT_TIME_ZONE } from '@/lib/workTimer/time';
import type { ChatMessage, CopilotStatus, Lang } from '@/lib/copilot/types';
import { Answer, LiveAnswer, UserMessage } from './Message';
import { usePress, type Presses } from './Blocks';
import { useCopilot, useStored, type Copilot } from './useCopilot';
import { EXAMPLES, wordsIn, type Words } from './words';

const READY_ICONS: Record<string, LucideIcon> = {
  today: CalendarCheck, 'follow-up': MessageCircle, leads: Users, money: Wallet, invoices: Receipt, projects: Briefcase, marketplace: Store,
  proposals: FileText, time: Clock, team: Users, 'my-money': Wallet, tasks: ListChecks, emails: Mail,
};

const iconButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-secondary transition-colors hover:bg-surface-raised hover:text-primary';
/** A press on a card that opens a page closes the panel where it covers the page. */
const isPhone = () => window.matchMedia('(max-width: 639px)').matches;

interface Props {
  user: { _id: string; name: string };
  open: boolean;
  /** A question from a button elsewhere in the ERP. */
  asked: { text: string } | null;
  onClose(): void;
  onAnswer(): void;
}

export default function CopilotPanel({ user, open, asked, onClose, onAnswer }: Props) {
  const [savedLang, setLang] = useStored('lang', () => (Intl.DateTimeFormat().resolvedOptions().timeZone === DEFAULT_TIME_ZONE ? 'bn' : 'en'));
  const lang: Lang = savedLang === 'bn' ? 'bn' : 'en';
  const [size, setSize] = useStored('size', () => 'normal');
  const wide = size === 'wide';
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [input, setInput] = useState('');
  const t = useMemo(() => wordsIn(lang), [lang]);
  const copilot = useCopilot(user._id, lang, onAnswer);
  const { ask, messages, live, home, press, offer, changed } = copilot;
  const box = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const send = useCallback((question: { text: string; ready?: string; again?: boolean }, fresh = false) => {
    if (!question.text.trim()) return;
    setView('chat');
    void ask({ ...question, text: question.text.trim() }, fresh);
  }, [ask]);

  // Buttons on other pages begin a chat of their own.
  const answered = useRef<Props['asked']>(null);
  useEffect(() => {
    if (!asked || answered.current === asked) return;
    answered.current = asked;
    send({ text: asked.text }, true);
  }, [asked, send]);

  useEffect(() => {
    // On a phone the keyboard would cover the ready questions.
    if (open && !isPhone()) box.current?.focus();
  }, [open]);

  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 140)}px`;
  }, [input, open]);

  // The keyboard of a phone lies over the page, so the panel has to end above it.
  useEffect(() => {
    const seen = window.visualViewport;
    if (!open || !seen) return;
    const fit = () => panel.current?.style.setProperty('--seen', `${seen.height}px`);
    fit();
    seen.addEventListener('resize', fit);
    return () => seen.removeEventListener('resize', fit);
  }, [open]);

  const submit = () => {
    if (live || !input.trim()) return;
    send({ text: input });
    setInput('');
  };

  const presses: Presses = useMemo(() => ({
    press,
    offer,
    changed: () => void changed(),
    go: () => isPhone() && onClose(),
  }), [press, offer, changed, onClose]);

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label="AI Copilot"
      lang={lang}
      hidden={!open}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className={`fixed inset-x-0 top-0 z-[999] flex h-[var(--seen,100dvh)] flex-col overflow-hidden bg-surface print:hidden sm:inset-auto sm:bottom-6 sm:right-6 sm:rounded-3xl sm:border sm:border-line sm:shadow-2xl [&[hidden]]:hidden ${
        wide ? 'sm:h-[calc(100dvh-3rem)] sm:w-[min(860px,calc(100vw-3rem))]' : 'sm:h-[min(760px,calc(100dvh-3rem))] sm:w-[460px]'
      } transition-[opacity,translate] duration-200 motion-reduce:transition-none starting:translate-y-2 starting:opacity-0`}
    >
      <header className="flex items-center gap-1 border-b border-line py-2.5 pl-4 pr-2">
        {view === 'history' ? (
          <>
            <button type="button" onClick={() => setView('chat')} aria-label={t('back')} title={t('back')} className={`${iconButton} -ml-2`}><ArrowLeft className="h-5 w-5" /></button>
            <h2 className="mr-auto text-sm font-extrabold text-primary">{t('history')}</h2>
          </>
        ) : (
          <>
            <span className="mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-white"><Bot className="h-5 w-5" /></span>
            <div className="mr-auto min-w-0 leading-tight">
              <h2 className="text-sm font-extrabold text-primary">Copilot</h2>
              <Status status={copilot.status} failed={copilot.homeFailed} t={t} />
            </div>
            <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} aria-label={t('language')} title={t('language')} className={iconButton}><Languages className="h-[18px] w-[18px]" /></button>
            <button type="button" onClick={() => { copilot.startNew(); box.current?.focus(); }} disabled={!messages.length} aria-label={t('newChat')} title={t('newChat')} className={`${iconButton} disabled:opacity-40`}><SquarePen className="h-[18px] w-[18px]" /></button>
            <button type="button" onClick={() => setView('history')} aria-label={t('history')} title={t('history')} className={iconButton}><History className="h-[18px] w-[18px]" /></button>
          </>
        )}
        <button type="button" onClick={() => setSize(wide ? 'normal' : 'wide')} aria-label={t(wide ? 'narrow' : 'wide')} title={t(wide ? 'narrow' : 'wide')} className={`${iconButton} max-sm:hidden`}>
          {wide ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}
        </button>
        <button type="button" onClick={onClose} aria-label={t('close')} title={t('close')} className={iconButton}><X className="h-5 w-5" /></button>
      </header>

      {view === 'history' ? (
        <Earlier copilot={copilot} t={t} lang={lang} onOpened={() => setView('chat')} />
      ) : (
        <>
          {messages.length || live ? (
            <Conversation copilot={copilot} open={open} t={t} presses={presses} onAsk={(text, again) => send({ text, again })} />
          ) : copilot.opening ? (
            <p className="flex flex-1 items-center justify-center gap-2 text-xs text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> {t('opening')}…</p>
          ) : (
            <Welcome copilot={copilot} name={user.name} lang={lang} t={t} onReady={(q) => send({ text: q.label, ready: q.id })} onExample={(text) => { setInput(text); box.current?.focus(); }} />
          )}
          <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface-raised p-1.5 focus-within:border-brand-ink">
              <textarea
                ref={box}
                value={input}
                maxLength={4000}
                rows={1}
                aria-label={t('placeholder')}
                placeholder={t(home?.canAct ? 'placeholder' : 'placeholderCards')}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  // While a Bangla word is being composed, Enter belongs to the keyboard.
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  submit();
                }}
                className="min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-xs leading-relaxed text-primary outline-none placeholder:text-muted"
              />
              {live ? (
                <button type="button" onClick={copilot.stop} aria-label={t('stop')} title={t('stop')} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rail text-white"><Square className="h-3.5 w-3.5 fill-current" /></button>
              ) : (
                <button type="submit" disabled={!input.trim()} aria-label={t('send')} title={t('send')} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white transition hover:brightness-110 disabled:opacity-40"><ArrowUp className="h-5 w-5" /></button>
              )}
            </div>
          </form>
        </>
      )}
    </div>
  );
}

function Status({ status, failed, t }: { status: CopilotStatus | null; failed: boolean; t: Words }) {
  if (!status) return <p className="text-[13px] text-secondary">{failed ? t('offline') : `${t('opening')}…`}</p>;
  const ready = status.state === 'ready';
  return (
    <p className="flex items-center gap-1.5 truncate text-[13px] text-secondary">
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${ready ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      <span className="truncate" title={ready && status.left !== undefined ? t('leftMeans') : undefined}>{status.label}{ready ? status.left !== undefined && ` · ${status.left} ${t('leftToday')}` : ` · ${t('cardsOnly')}`}</span>
    </p>
  );
}

function Welcome({ copilot, name, lang, t, onReady, onExample }: { copilot: Copilot; name: string; lang: Lang; t: Words; onReady(q: { id: string; label: string }): void; onExample(text: string): void }) {
  const { home, status } = copilot;
  const first = name.trim().split(/\s+/)[0] || '';
  const examples = home?.canAct ? [...EXAMPLES[lang].act, EXAMPLES[lang].read[0]] : EXAMPLES[lang].read;
  return (
    <div className="@container flex-1 overflow-y-auto px-4 py-5">
      <h3 className="text-base font-extrabold text-primary">{t('hello')}{first && ` ${first}`}</h3>
      <p className="mt-1 text-xs leading-relaxed text-secondary">{t(home && !home.canAct ? 'introRead' : 'intro')}</p>
      {!!home?.ready.length && (
        <>
          <h4 className="mb-2 mt-5 text-[13px] font-semibold text-secondary">{t('ready')}</h4>
          <div className="grid gap-2 @xs:grid-cols-2">
            {home.ready.map((q) => {
              const Icon = READY_ICONS[q.id] || Bot;
              return (
                <button key={q.id} type="button" onClick={() => onReady(q)} className="flex min-h-14 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-2 text-left text-xs font-semibold leading-snug text-primary transition-colors hover:border-brand-ink hover:bg-surface-raised">
                  <Icon className="h-[18px] w-[18px] shrink-0 text-brand-ink" /> {q.label}
                </button>
              );
            })}
          </div>
        </>
      )}
      {status?.state === 'ready' && (
        <>
          <h4 className="mb-1 mt-5 text-[13px] font-semibold text-secondary">{t('tryAlso')}</h4>
          <ul>
            {examples.map((e) => (
              <li key={e}>
                <button type="button" onClick={() => onExample(e)} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-1 text-left text-xs leading-snug text-brand-ink hover:underline"><Send className="h-3.5 w-3.5 shrink-0" /> {e.trim()}{e.endsWith(' ') && ' …'}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Conversation({ copilot, open, t, presses, onAsk }: { copilot: Copilot; open: boolean; t: Words; presses: Presses; onAsk(text: string, again?: boolean): void }) {
  const { messages, live } = copilot;
  const area = useRef<HTMLDivElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  // One question with everything that came after it.
  const turns: ChatMessage[][] = [];
  for (const m of messages) {
    if (m.from === 'user' || !turns.length) turns.push([m]);
    else turns[turns.length - 1].push(m);
  }
  const count = turns.length;
  const extra = turns[count - 1]?.length ?? 0;

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const watch = new ResizeObserver(() => el.clientHeight && setHeight(el.clientHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // The newest question goes to the top and stays there, so the answer can be read while it grows.
  useLayoutEffect(() => {
    if (open && height && area.current && lastTurn.current) area.current.scrollTop = lastTurn.current.offsetTop - 12;
  }, [count, open, height, copilot.chat]);

  // A card that was asked for with a button comes in further down.
  const before = useRef(extra);
  useEffect(() => {
    const grown = extra > Math.max(before.current, 2);
    before.current = extra;
    if (grown) lastTurn.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [extra]);

  const retry = () => {
    const asked = [...messages].reverse().find((m) => m.from === 'user');
    if (asked) onAsk(asked.text, true);
  };

  return (
    <div ref={area} role="log" aria-live="polite" className="@container relative flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-3">
      {turns.map((turn, n) => {
        const newest = n === count - 1;
        return (
          <div key={turn[0].id} ref={newest ? lastTurn : undefined} className="space-y-3" style={newest && height ? { minHeight: height - 24 } : undefined}>
            {turn.map((m, i) =>
              m.from === 'user' ? <UserMessage key={m.id} text={m.text} /> : (
                <Answer key={m.id} message={m} last={newest && i === turn.length - 1 && !live} onAsk={onAsk} onRetry={retry} t={t} presses={presses} />
              )
            )}
            {newest && live && <LiveAnswer live={live} t={t} presses={presses} />}
          </div>
        );
      })}
    </div>
  );
}

function Earlier({ copilot, t, lang, onOpened }: { copilot: Copilot; t: Words; lang: Lang; onOpened(): void }) {
  const { busy, run } = usePress();
  const [sure, setSure] = useState('');
  const chats = copilot.home?.chats || [];
  const when = (at: number) =>
    new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-US', Date.now() - at < 20 * 3_600_000 ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' }).format(at);
  return (
    <div className="flex-1 overflow-y-auto p-3">
      {!chats.length ? <p className="py-10 text-center text-xs text-secondary">{t('noHistory')}</p> : (
        <ul className="space-y-1">
          {chats.map((c) => (
            <li key={c.id} className={`flex items-center rounded-xl hover:bg-surface-raised ${c.id === copilot.chat ? 'bg-surface-raised' : ''}`}>
              <button type="button" disabled={!!busy} onClick={() => void run(c.id, async () => { await copilot.open(c.id); onOpened(); })} className="min-h-12 min-w-0 flex-1 px-3 py-1.5 text-left leading-snug">
                <span className="block truncate text-xs font-semibold text-primary">{c.title}</span>
                <span className="block text-[13px] text-secondary">{when(c.at)}</span>
              </button>
              <button
                type="button"
                disabled={!!busy}
                onBlur={() => setSure('')}
                onClick={() => (sure === c.id ? void run(`x${c.id}`, () => copilot.remove(c.id)) : setSure(c.id))}
                aria-label={sure === c.id ? t('reallyRemove') : `${t('remove')}: ${c.title}`}
                className={sure === c.id ? 'mr-1 min-h-10 shrink-0 rounded-xl px-3 text-[13px] font-bold text-rose-700 dark:text-rose-300' : iconButton}
              >
                {busy === `x${c.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : sure === c.id ? t('reallyRemove') : <Trash2 className="h-4 w-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="px-3 py-3 text-[13px] text-secondary">{t('keeps')}</p>
    </div>
  );
}
