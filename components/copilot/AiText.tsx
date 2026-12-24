'use client';

import React, { memo, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Mail } from 'lucide-react';
import type { Words } from './words';

export function CopyButton({ text, t, className = '' }: { text: string; t: Words; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // The browser refused it, the text can still be selected.
    }
  };
  return (
    <button type="button" onClick={copy} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-secondary hover:bg-surface-raised hover:text-primary ${className}`}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {t(copied ? 'copied' : 'copy')}
    </button>
  );
}

/** Text that is meant to be used somewhere else: an email, a message. */
function Draft({ text, t }: { text: string; t: Words }) {
  const subject = /^subject:\s*(.+)\r?\n+/i.exec(text);
  const body = subject ? text.slice(subject[0].length) : text;
  return (
    <div className="my-2 overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-1 border-b border-line bg-surface-raised py-0.5 pl-3 pr-1">
        <span className="mr-auto text-[13px] font-semibold text-secondary">{t('draft')}</span>
        {subject && (
          <a href={`mailto:?subject=${encodeURIComponent(subject[1])}&body=${encodeURIComponent(body)}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-secondary hover:bg-surface hover:text-primary">
            <Mail className="h-3.5 w-3.5" /> {t('openMail')}
          </a>
        )}
        <CopyButton text={text} t={t} />
      </div>
      <div className="whitespace-pre-wrap break-words px-3 py-2.5 text-xs leading-relaxed text-primary">
        {subject && <p className="mb-2 font-bold">{subject[1]}</p>}
        {body}
      </div>
    </div>
  );
}

const textOf = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join('') : node?.props ? textOf(node.props.children) : '');

/**
 * What the AI wrote. It may have read notes and messages of strangers, so it cannot load pictures and
 * cannot link outside the ERP: either could carry business data to someone else's address.
 */
export const AiText = memo(function AiText({ text, t }: { text: string; t: Words }) {
  const components: Components = {
    img: () => null,
    a: ({ href, children }) =>
      href && /^\/(?!\/)[\w\-/?=&#%.]*$/.test(href) ? <Link href={href} className="font-semibold text-brand-ink underline underline-offset-2">{children}</Link> : <span>{children}</span>,
    pre: ({ children }) => <Draft text={textOf(children).trim()} t={t} />,
    code: ({ children }) => <code className="rounded bg-surface-raised px-1 text-[0.95em]">{children}</code>,
    p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
    ul: ({ children }) => <ul className="my-1.5 list-disc space-y-1 pl-5">{children}</ul>,
    ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-1 pl-5">{children}</ol>,
    h1: ({ children }) => <p className="mb-1 mt-3 font-bold">{children}</p>,
    h2: ({ children }) => <p className="mb-1 mt-3 font-bold">{children}</p>,
    h3: ({ children }) => <p className="mb-1 mt-3 font-bold">{children}</p>,
    table: ({ children }) => <div className="my-2 overflow-x-auto rounded-xl border border-line"><table className="w-full text-[13px]">{children}</table></div>,
    th: ({ children }) => <th className="bg-surface-raised px-2.5 py-1.5 text-left font-semibold text-secondary">{children}</th>,
    td: ({ children }) => <td className="border-t border-line px-2.5 py-1.5">{children}</td>,
  };
  return (
    <div className="break-words text-xs leading-relaxed text-primary">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  );
});
