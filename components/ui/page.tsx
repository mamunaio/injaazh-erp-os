'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, ChevronRight } from 'lucide-react';

/** Shared building blocks of the Focus design, so every page starts and reads the same way. */

export const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50';

export const quietButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-primary transition-colors hover:border-brand-ink disabled:cursor-not-allowed disabled:opacity-50';

export const fieldClass =
  'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-primary placeholder:text-muted';

/** Page title on the left, what you can do on the right. One line on a laptop. */
export function PageHeader({ title, note, children }: { title: React.ReactNode; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="mr-auto min-w-0">
        <h1 className="text-lg font-extrabold leading-tight text-primary sm:text-xl">{title}</h1>
        {note && <p className="mt-0.5 text-xs text-secondary">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  href,
  linkLabel = 'See all',
  action,
  className = '',
  children,
}: {
  title?: React.ReactNode;
  href?: string;
  linkLabel?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {(title || href || action) && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="mr-auto text-sm font-bold text-primary">{title}</h2>
          {action}
          {href && (
            <Link href={href} className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-ink hover:underline">
              {linkLabel} <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export interface Figure {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  href?: string;
  /** Filters the list below; `active` marks the filter in use. */
  onClick?: () => void;
  active?: boolean;
  tone?: 'good' | 'bad';
}

/** Shared with the skeleton of this panel, so both keep the same size. */
export const figuresGrid = 'grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] overflow-hidden rounded-2xl border border-line bg-surface';
export const figureCell = 'px-4 py-3.5 shadow-[0_0_0_0.5px_var(--line)]';

/** The page's key numbers in one panel. Columns never get narrower than a five-digit amount. */
export function Figures({ items, className = '' }: { items: Figure[]; className?: string }) {
  return (
    <dl className={`${figuresGrid} ${className}`}>
      {items.map((f) => {
        const body = (
          <>
            <dt className="text-xs text-secondary">{f.label}</dt>
            <dd
              className={`text-lg font-extrabold tabular-nums leading-tight ${
                f.tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : f.tone === 'bad' ? 'text-rose-700 dark:text-rose-300' : 'text-primary'
              }`}
            >
              {f.value}
            </dd>
            {f.note && <dd className="text-xs text-secondary">{f.note}</dd>}
          </>
        );
        return f.href ? (
          <Link key={f.label} href={f.href} className={`block transition-colors hover:bg-surface-raised ${figureCell}`}>
            {body}
          </Link>
        ) : (
          <div key={f.label} className={`relative ${figureCell} ${f.onClick ? 'transition-colors hover:bg-surface-raised' : ''}`}>
            {body}
            {f.active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-brand-ink" />}
            {f.onClick && (
              <button type="button" onClick={f.onClick} aria-pressed={!!f.active} aria-label={`Show ${f.label.toLowerCase()}`} className="absolute inset-0 cursor-pointer" />
            )}
          </div>
        );
      })}
    </dl>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

/** Row of views or filters. Scrolls sideways on a phone instead of wrapping. */
export function Tabs<T extends string>({ items, value, onChange, label }: { items: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={value === t.id}
          onClick={() => onChange(t.id)}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${
            value === t.id ? 'bg-rail text-white dark:bg-brand' : 'text-secondary hover:bg-surface hover:text-primary'
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className="tabular-nums opacity-75">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Opens the assistant with a question about this page. */
export function AskCopilot({ prompt, children = 'Ask Copilot' }: { prompt: string; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      className={quietButton}
      onClick={() => window.dispatchEvent(new CustomEvent('open-ai-chat', { detail: { initialPrompt: prompt } }))}
    >
      <Bot className="h-4 w-4 text-brand-ink" /> {children}
    </button>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-xs text-secondary">{children}</p>;
}
