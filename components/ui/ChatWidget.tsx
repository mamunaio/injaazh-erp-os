'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Bot } from 'lucide-react';
import { useUser } from '@/components/layout/UserContext';

/** Only loaded once someone opens it. */
const CopilotPanel = dynamic(() => import('@/components/copilot/CopilotPanel'), { ssr: false, loading: () => null });

/** Pages that clients see. */
const isPublic = (path: string) =>
  ['/', '/login', '/register', '/forgot-password', '/proposal'].includes(path) ||
  ['/reset-password', '/proposal/', '/requirement/'].some((p) => path.startsWith(p)) ||
  (path.startsWith('/requirements/') && !path.startsWith('/requirements/create') && !path.includes('/edit')) ||
  (path.startsWith('/seo/') && !path.startsWith('/seo/create') && !path.includes('/manage') && !path.includes('/edit'));

/** The button in the corner that opens the Copilot. Other parts of the ERP open it with the event 'open-ai-chat'. */
export default function ChatWidget() {
  const path = usePathname() || '';
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  /** From the first opening on it stays, so an answer goes on while the window is closed. */
  const [used, setUsed] = useState(false);
  const [asked, setAsked] = useState<{ text: string } | null>(null);
  const [news, setNews] = useState(false);
  const isOpen = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  const show = useCallback((visible: boolean) => {
    isOpen.current = visible;
    setOpen(visible);
    if (visible) {
      setUsed(true);
      setNews(false);
    }
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const text = (e as CustomEvent).detail?.initialPrompt;
      if (typeof text === 'string' && text.trim()) setAsked({ text });
      show(true);
    };
    window.addEventListener('open-ai-chat', onOpen);
    return () => window.removeEventListener('open-ai-chat', onOpen);
  }, [show]);

  const close = useCallback(() => {
    show(false);
    // It is back in view after the next paint.
    requestAnimationFrame(() => button.current?.focus());
  }, [show]);
  const onAnswer = useCallback(() => !isOpen.current && setNews(true), []);

  if (!user || isPublic(path)) return null;

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => show(true)}
        aria-label={news ? 'Open Copilot, there is a new answer' : 'Open Copilot'}
        title="Copilot"
        className={`floating-widget fixed bottom-24 right-4 z-[998] grid h-12 w-12 cursor-pointer place-items-center rounded-2xl border border-white/20 bg-brand text-white transition-transform hover:scale-105 active:scale-95 print:hidden lg:bottom-6 lg:right-6 ${open ? 'invisible' : ''}`}
      >
        <Bot className="h-5 w-5" />
        {news && <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-surface bg-amber-500" />}
      </button>
      {used && <CopilotPanel key={user._id} user={user} open={open} asked={asked} onClose={close} onAnswer={onAnswer} />}
    </>
  );
}
