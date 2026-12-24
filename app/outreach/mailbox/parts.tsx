'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ImageIcon, Loader2 } from 'lucide-react';
import { splitLinks, splitQuoted } from '@/lib/outreach/text';
import type { Interest } from '@/lib/outreach/mailboxTypes';
import { mailApi } from './api';

const noChange = () => () => {};
/** False on the server and for the first drawing, when the reader's time zone is not known yet. */
const useInBrowser = () => useSyncExternalStore(noChange, () => true, () => false);

const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "8:42 PM" today, "Yesterday", "Dec 21", and with the year when it is another one. */
export function shortTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((midnight(now) - midnight(d)) / DAY);
  if (days === 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days === -1) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

export function longTime(iso: string, now = new Date()): string {
  const day = shortTime(iso, now);
  const time = new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return day === time ? `Today, ${time}` : `${day}, ${time}`;
}

export function Time({ at, long, className = '' }: { at: string; long?: boolean; className?: string }) {
  const ready = useInBrowser();
  return (
    <time dateTime={at} title={ready ? new Date(at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }) : undefined} className={`whitespace-nowrap text-[13px] ${className}`}>
      {ready ? (long ? longTime(at) : shortTime(at)) : ''}
    </time>
  );
}

const COLOURS = ['#0c6b6f', '#8a4b12', '#5b4a9c', '#a23a55', '#2b6496', '#4f6b1e'];

export function Avatar({ name, seed, small }: { name: string; seed: string; small?: boolean }) {
  const letters = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  const colour = COLOURS[[...seed].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % COLOURS.length];
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${small ? 'h-9 w-9 text-[13px]' : 'h-10 w-10 text-[14px]'}`}
      style={{ backgroundColor: colour }}
    >
      {letters || '?'}
    </span>
  );
}

export const INTEREST_WORDS: Record<Interest, string> = { '': 'Not set', Positive: 'Interested', Neutral: 'Maybe later', Negative: 'Not interested' };

export function Tag({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'hot' | 'bad' }) {
  const look = { plain: 'bg-surface-raised text-secondary', hot: 'bg-sun text-sun-ink', bad: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-px text-[13px] font-semibold ${look}`}>{children}</span>;
}

/** The words of a mail. Links can be pressed, everything else is only text. */
export function MailText({ text }: { text: string }) {
  const [showQuoted, setShowQuoted] = useState(false);
  const { own, quoted } = splitQuoted(text);
  const words = (value: string) =>
    splitLinks(value).map((part, i) =>
      part.href ? (
        <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className="text-brand-ink underline underline-offset-2">
          {part.text}
        </a>
      ) : (
        <React.Fragment key={i}>{part.text}</React.Fragment>
      )
    );
  return (
    <div className="whitespace-pre-wrap text-[16px] tracking-normal leading-relaxed text-primary [overflow-wrap:anywhere]">
      {own ? words(own) : <span className="text-secondary">This mail has no text.</span>}
      {quoted && (
        <>
          <button type="button" aria-expanded={showQuoted} onClick={() => setShowQuoted((s) => !s)} className="btn btn-plain btn-sm mt-2 flex px-2">
            {showQuoted ? 'Hide the earlier mail' : 'Show the earlier mail'}
          </button>
          {showQuoted && <div className="mt-1 border-l-2 border-line pl-3 text-secondary">{words(quoted)}</div>}
        </>
      )}
    </div>
  );
}

/** Mail comes from strangers: no scripts, no forms, and nothing is fetched until pictures are asked for. */
export function frameDocument(html: string, pictures: boolean): string {
  // The policy already blocks pictures. Taking their address away as well keeps a browser from fetching ahead.
  const body = pictures ? html : html.replace(/\s(src|srcset|background|poster)\s*=/gi, ' data-off-$1=');
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${pictures ? ' https:' : ''}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{margin:12px;background:#fff;color:#111;font:15px/1.5 Arial,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${body}</body></html>`;
}

export function MailFrame({ html, pictures, className = 'h-[60vh]' }: { html: string; pictures: boolean; className?: string }) {
  return (
    <iframe
      title="Mail as it was designed"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={frameDocument(html, pictures)}
      className={`w-full rounded-xl border border-line bg-white ${className}`}
    />
  );
}

/** A mail with a layout of its own, fetched when someone wants to see it that way. */
export function DesignedMail({ messageId }: { messageId: string }) {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pictures, setPictures] = useState(false);
  useEffect(() => {
    let here = true;
    mailApi.layout(messageId).then((r) => here && setHtml(r.html), (e) => here && setError(e.message));
    return () => {
      here = false;
    };
  }, [messageId]);
  if (error) return <p className="text-[14px] text-rose-700 dark:text-rose-300">{error}</p>;
  if (html === null) return <Loader2 aria-label="Loading" className="h-5 w-5 animate-spin text-secondary" />;
  const hasPictures = /<img\b|url\(/i.test(html);
  return (
    <div className="space-y-2">
      {hasPictures && !pictures && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-secondary">
          Pictures are off. Loading them tells the sender that you opened the mail.
          <button type="button" onClick={() => setPictures(true)} className="btn btn-quiet btn-sm">
            <ImageIcon /> Show pictures
          </button>
        </div>
      )}
      <MailFrame key={String(pictures)} html={html} pictures={pictures} />
    </div>
  );
}

export const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** A web address as people write it, and a safe link to it. Empty when it is not a web address. */
export function websiteLink(value: string): { href: string; label: string } | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null;
    return { href: url.href, label: url.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}
