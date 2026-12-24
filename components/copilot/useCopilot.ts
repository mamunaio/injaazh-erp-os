'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ERP_CHANGED, failedTry, type ActionBlock, type Block, type ChatMessage, type CopilotEvent, type CopilotHome, type CopilotStatus, type Lang, type QuickAction } from '@/lib/copilot/types';
import { wordsIn } from './words';

/** The answer while it comes in. */
export interface Live {
  text: string;
  blocks: Block[];
  looked: string[];
  /** What is happening right now, in words. */
  now: string;
}

/**
 * A question on its way. halt() ends it from the outside. The request is not aborted for that: browsers
 * then report an error of their own besides the one that is caught here. The reader is closed instead,
 * which ends the request as well.
 */
interface Run {
  reader?: ReadableStreamDefaultReader<Uint8Array>;
  halted: boolean;
  halt(): void;
}

const EMPTY: Live = { text: '', blocks: [], looked: [], now: '' };
/** The last chat opens again within this time, later a new one begins. */
const GO_ON_MS = 12 * 3_600_000;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const localId = () => `local-${Math.random().toString(36).slice(2)}`;

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(`copilot-${key}`);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(`copilot-${key}`, value);
    } catch {
      // Private windows may refuse it. Then it is only for now.
    }
  },
};

export function useStored(key: string, first: () => string): [string, (v: string) => void] {
  const [value, setValue] = useState(first);
  useEffect(() => {
    const saved = store.get(key);
    if (saved !== null) setValue(saved);
  }, [key]);
  return [value, (v) => (store.set(key, v), setValue(v))];
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init && { ...init, headers: { 'Content-Type': 'application/json' } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || String(res.status));
  return body;
}

/** The conversation: asking, reading the answer as it streams in, pressing cards, and earlier chats. */
export function useCopilot(userId: string, lang: Lang, onAnswer: () => void) {
  const router = useRouter();
  const page = usePathname();
  const [home, setHome] = useState<CopilotHome | null>(null);
  const [status, setStatus] = useState<CopilotStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chat, setChatId] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [opening, setOpening] = useState(true);
  const [homeFailed, setHomeFailed] = useState(false);
  const running = useRef<Run | null>(null);
  /** Goes up when another chat comes on screen. What was begun before that no longer belongs here. */
  const visit = useRef(0);
  const chatRef = useRef('');
  /** Set by a question that was asked before the last chat was back. */
  const touched = useRef(false);

  const setChat = useCallback((id: string) => {
    chatRef.current = id;
    setChatId(id);
    store.set(`chat-${userId}`, id);
  }, [userId]);

  const loadHome = useCallback(async () => {
    try {
      const next = await call<CopilotHome>(`/api/copilot?lang=${lang}&tz=${encodeURIComponent(timeZone())}`);
      setHome(next);
      setStatus(next.status);
      setHomeFailed(false);
      return next;
    } catch {
      setHomeFailed(true);
      return null;
    }
  }, [lang]);

  const load = useCallback(async (id: string) => (await call<{ messages: ChatMessage[] }>(`/api/copilot?chat=${id}&lang=${lang}&tz=${encodeURIComponent(timeZone())}`)).messages, [lang]);

  const started = useRef(false);
  useEffect(() => {
    void loadHome().then(async (next) => {
      if (started.current) return;
      started.current = true;
      const last = store.get(`chat-${userId}`);
      // Nothing noted: another browser or device. Empty: a new chat was begun here.
      const known = next?.chats.find((c) => (last === null || c.id === last) && Date.now() - c.at < GO_ON_MS);
      if (known && !touched.current) {
        const saved = await load(known.id).catch(() => null);
        if (saved && !touched.current) {
          setMessages(saved);
          setChat(known.id);
        }
      }
      setOpening(false);
    });
  }, [loadHome, load, setChat, userId]);

  /** Open pages show what changed, and older cards of this chat get their new state. */
  const changed = useCallback(async () => {
    router.refresh();
    window.dispatchEvent(new CustomEvent(ERP_CHANGED));
    const id = chatRef.current;
    const saved = id ? await load(id).catch(() => null) : null;
    if (saved && id === chatRef.current) setMessages((now) => (now.length > saved.length ? now : saved));
  }, [load, router]);

  /** Another chat takes the screen, so a running answer ends without a word. */
  const leave = useCallback(() => {
    visit.current++;
    const run = running.current;
    running.current = null;
    setLive(null);
    run?.halt();
  }, []);

  const ask = useCallback(async (question: { text: string; ready?: string; again?: boolean }, fresh = false) => {
    if (fresh) leave();
    if (running.current) return;
    const t = wordsIn(lang);
    touched.current = true;
    setOpening(false);
    if (fresh) setChat('');
    const asked: ChatMessage = { id: localId(), from: 'user', text: question.text, at: Date.now() };
    setMessages((m) => (fresh ? [asked] : [...(question.again ? m.slice(0, m.length - failedTry(m).length) : m), asked]));
    const run: Run = { halted: false, halt: () => {} };
    const halted = new Promise<void>((done) => {
      run.halt = () => {
        run.halted = true;
        run.reader?.cancel().catch(() => {});
        done();
      };
    });
    running.current = run;
    let state: Live = { ...EMPTY, now: t('thinking') };
    const draw = (patch: Partial<Live>) => setLive((state = { ...state, ...patch }));
    draw({});
    let final: ChatMessage | null = null;
    let problem = '';
    const take = (e: CopilotEvent) => {
      if (e.t === 'chat') setChat(e.id);
      else if (e.t === 'look') draw({ now: e.label, looked: state.looked.includes(e.page) ? state.looked : [...state.looked, e.page] });
      else if (e.t === 'text') draw({ text: state.text + e.piece, now: '' });
      else if (e.t === 'wait') draw({ now: e.label });
      else if (e.t === 'restart') draw({ text: '', now: t('thinking') });
      else if (e.t === 'block') draw({ blocks: [...state.blocks, e.block], now: t(state.text ? 'writing' : 'thinking') });
      else {
        final = e.message;
        setStatus(e.status);
      }
    };
    const read = async () => {
      try {
        const res = await fetch('/api/copilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat: chatRef.current, ...(question.ready ? { ready: question.ready } : { text: question.text, again: question.again }), lang, timeZone: timeZone(), page }),
        });
        if (run.halted) return void res.body?.cancel().catch(() => {});
        if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error || t('offline'));
        const reader = (run.reader = res.body.getReader());
        const decoder = new TextDecoder();
        let rest = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (run.halted) return;
          rest += decoder.decode(value, { stream: !done });
          const lines = rest.split('\n');
          rest = lines.pop() || '';
          for (const line of lines) if (line) take(JSON.parse(line));
          if (done) break;
        }
        if (!final) problem = t('offline');
      } catch (err) {
        problem = err instanceof TypeError ? t('offline') : (err as Error).message;
      }
    };
    await Promise.race([read(), halted]);
    if (running.current !== run) return; // the person has moved on to another chat
    if (run.halted) problem = t('stopped');
    running.current = null;
    setLive(null);
    const answer = final || { id: localId(), from: 'ai' as const, at: Date.now(), text: state.text.trim(), blocks: state.blocks, looked: state.looked, problem };
    setMessages((m) => [...m, answer]);
    onAnswer();
    void loadHome();
  }, [lang, leave, loadHome, onAnswer, page, setChat]);

  const stop = useCallback(() => running.current?.halt(), []);

  const open = useCallback(async (id: string) => {
    leave();
    const mine = visit.current;
    setOpening(true);
    try {
      const saved = await load(id);
      if (mine !== visit.current) return;
      setMessages(saved);
      setChat(id);
    } finally {
      if (mine === visit.current) setOpening(false);
    }
  }, [leave, load, setChat]);

  const startNew = useCallback(() => {
    leave();
    setOpening(false);
    setMessages([]);
    setChat('');
  }, [leave, setChat]);

  const remove = useCallback(async (id: string) => {
    await call(`/api/copilot?chat=${id}`, { method: 'DELETE' });
    setHome((h) => h && { ...h, chats: h.chats.filter((c) => c.id !== id) });
    if (chatRef.current === id) startNew();
  }, [startNew]);

  /** The person's press on a card. */
  const press = useCallback(async (id: string, what: 'confirm' | 'cancel' | 'undo') => {
    const { block } = await call<{ block: ActionBlock }>(`/api/copilot/actions/${id}`, { method: 'POST', body: JSON.stringify({ press: what, lang, timeZone: timeZone() }) });
    setMessages((all) => all.map((m) => ({ ...m, blocks: m.blocks?.map((b) => (b.type === 'action' && b.id === id ? block : b)) })));
    if (block.state === 'done' || block.state === 'undone') void changed();
  }, [changed, lang]);

  /** A button on a card. It brings the card that says what would change. */
  const offer = useCallback(async (action: QuickAction) => {
    const mine = visit.current;
    const { message, chat: id } = await call<{ message: ChatMessage; chat: string }>('/api/copilot/actions', {
      method: 'POST',
      body: JSON.stringify({ kind: action.kind, args: action.args, chat: chatRef.current, lang, timeZone: timeZone() }),
    });
    if (mine !== visit.current) return;
    setChat(id);
    setMessages((m) => [...m, message]);
  }, [lang, setChat]);

  return { home, homeFailed, status, messages, live, chat, opening, ask, stop, open, startNew, remove, press, offer, changed, loadHome };
}

export type Copilot = ReturnType<typeof useCopilot>;
