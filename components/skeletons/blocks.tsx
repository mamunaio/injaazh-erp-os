import React from 'react';
import { PageHeader, figureCell, figuresGrid } from '@/components/ui/page';

/**
 * Pieces of the page skeletons. They copy the paddings, borders and text sizes of the real page,
 * so nothing moves when it takes over.
 */

const fill = 'bg-secondary/15 motion-safe:animate-pulse';
const card = 'rounded-2xl border border-line bg-surface';

export const times = <T,>(n: number, render: (i: number) => T) => Array.from({ length: n }, (_, i) => render(i));

/** Uneven widths, so rows look like text and not like a grid. The same on server and browser. */
const WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-3/5'];
export const uneven = (i: number) => WIDTHS[i % WIDTHS.length];

/** Stands for one line of text. `1lh` makes it exactly as tall as the text would be. */
export function Line({ w = 'w-24', className = '' }: { w?: string; className?: string }) {
  return (
    <span className={`flex h-[1lh] min-w-0 max-w-full items-center leading-[inherit] ${className}`}>
      <span className={`block h-[0.7em] max-w-full rounded-md ${fill} ${w}`} />
    </span>
  );
}

/** Stands for a button, icon, picture or field. */
export function Block({ className }: { className: string }) {
  return <span className={`block max-w-full ${/\brounded/.test(className) ? '' : 'rounded-xl'} ${fill} ${className}`} />;
}

export function Page({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1600px] space-y-5 ${className}`}>{children}</div>;
}

/** `buttons` are widths, in the order of the real ones. A `long` note takes two lines on a phone. */
export function Header({ title = 'w-32', note = 'w-64', long, buttons = [] }: { title?: string; note?: string | null; long?: boolean; buttons?: string[] }) {
  return (
    <PageHeader title={<Line w={title} />} note={note && <><Line w={note} />{long && <Line w="w-32" className="sm:hidden" />}</>}>
      {buttons.length > 0 && buttons.map((w, i) => <Block key={i} className={`h-11 ${w}`} />)}
    </PageHeader>
  );
}

/**
 * One character per number: "0" has no note under it, "1" has one line, "2" has a note that wraps
 * on a phone, and "p" has a label that wraps there.
 */
export function FigureRow({ notes }: { notes: string }) {
  return (
    <div className={figuresGrid}>
      {[...notes].map((note, i) => (
        <div key={i} className={figureCell}>
          <div className="text-xs"><Line w={uneven(i + 2)} /></div>
          <div className="text-lg leading-tight"><Line w="w-16" /></div>
          {(note === '1' || note === '2') && <div className="text-xs"><Line w={uneven(i)} /></div>}
          {(note === '2' || note === 'p') && <div className="text-xs sm:hidden"><Line w="w-1/2" /></div>}
        </div>
      ))}
    </div>
  );
}

/** Tabs or filters: the first one is open. */
export function Pills({ widths, className = 'h-10 rounded-full px-3.5' }: { widths: string[]; className?: string }) {
  return (
    <div className="flex max-w-full gap-1 overflow-hidden">
      {widths.map((w, i) => (
        <span key={i} className={`flex shrink-0 items-center text-xs ${className} ${i === 0 ? 'bg-secondary/15' : ''}`}>
          <Line w={w} />
        </span>
      ))}
    </div>
  );
}

export function Panel({ title = 'w-28', link, children, className = '' }: { title?: string | null; link?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 p-4 sm:p-5 ${card} ${className}`}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-sm"><Line w={title} /></div>
          {link && <div className="text-xs"><Line w={link} /></div>}
        </div>
      )}
      {children}
    </div>
  );
}

/** Two texts at the ends of a line, one or two lines high. */
export function ListRows({ rows, lines = 1 }: { rows: number; lines?: 1 | 2 }) {
  return times(rows, (i) => (
    <div key={i} className="border-b border-line py-2.5 text-xs last:border-0">
      {times(lines, (l) => (
        <div key={l} className="flex justify-between gap-6">
          <Line w={uneven(i + l)} className="flex-1" />
          <Line w={l ? 'w-12' : 'w-16'} />
        </div>
      ))}
    </div>
  ));
}

/** Label, amount and a bar. */
export function BarRows({ rows }: { rows: number }) {
  return (
    <div className="space-y-3">
      {times(rows, (i) => (
        <div key={i} className="text-xs">
          <div className="flex justify-between gap-3"><Line w="w-24" /><Line w="w-12" /></div>
          <Block className={`mt-1 h-2 rounded-full ${uneven(i)}`} />
        </div>
      ))}
    </div>
  );
}

const COLUMN_HEIGHTS = ['h-2/5', 'h-3/5', 'h-1/2', 'h-4/5', 'h-3/4', 'h-1/3', 'h-2/3'];

export function Chart({ className, columns = 14 }: { className: string; columns?: number }) {
  return (
    <div className={`flex items-end gap-2 sm:gap-3 ${className}`}>
      {times(columns, (i) => <Block key={i} className={`flex-1 rounded-t-lg rounded-b-none ${COLUMN_HEIGHTS[(i * 3) % COLUMN_HEIGHTS.length]}`} />)}
    </div>
  );
}

/**
 * Rows of a table. `lines` is the height of the tallest cell in text lines. On a phone the last
 * columns are out of view in the real table, so they are left out here.
 */
export function Table({ columns, rows = 8, lines = 1, head = 'py-3', cell = 'py-3.5', icon }: { columns: number; rows?: number; lines?: 1 | 2 | 3; head?: string; cell?: string; icon?: string }) {
  const show = (c: number) => (c === 0 ? 'flex-[2]' : c < 3 ? 'flex-1' : 'hidden flex-1 md:block');
  return (
    <div className="overflow-hidden text-xs">
      <div className={`flex gap-6 border-b border-line bg-surface-raised px-5 text-[13px] ${head}`}>
        {times(columns, (c) => <div key={c} className={`min-w-0 ${show(c)}`}><Line w="w-16" /></div>)}
      </div>
      {times(rows, (r) => (
        <div key={r} className={`flex items-center gap-6 border-b border-line px-5 last:border-0 ${cell}`}>
          {times(columns, (c) => (
            <div key={c} className={`flex min-w-0 items-center gap-3 ${show(c)}`}>
              {c === 0 && icon && <Block className={`shrink-0 ${icon}`} />}
              <div className="min-w-0 flex-1">
                <Line w={uneven(r + c)} />
                {c < 2 && lines > 1 && <Line w={uneven(r + c + 1)} className="text-[13px]" />}
                {c === 1 && lines === 3 && <Line w="w-3/4" className="text-[13px]" />}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Label above a field. */
export function Field({ field = 'h-11', className = '' }: { field?: string; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="mb-1.5 text-[13px]"><Line w="w-24" /></div>
      <Block className={`w-full ${field}`} />
    </div>
  );
}

export { card };
