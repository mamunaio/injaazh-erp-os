import React from 'react';
import { format } from 'date-fns';
import { ArrowDown, ArrowUp, Check, Minus } from 'lucide-react';
import { COMPANY } from '@/lib/companyInfo';
import { INJAAZH_LOGO_BASE64 } from '@/lib/brandLogo';
import { changeOf, firstNumber, numberGroups, webLink, type ClientReport, type ReportItem, type ReportNumber, type ReportQuestion } from '@/lib/seo/report';

/**
 * The SEO report itself: one white sheet. The client's page and the preview show it as it is; with
 * `paper` it becomes the copy for Print and the PDF, where nothing can be pressed, so addresses are
 * written out and questions say how to answer. It lays itself out by its own width (container queries).
 * `data-block` marks what must not be cut across two pages and `data-keep` what stays with the block
 * after it (the PDF); the `break-` classes beside them say the same to Print. Colours are the ERP's
 * own (`erp-paper` in globals.css).
 */
const PaperCopy = React.createContext(false);
const usePaper = () => React.useContext(PaperCopy);

/** A short list: the first two rows go with the heading, and no row stands alone on the last page. */
const keepsNext = (i: number, count: number, endsReport?: boolean) => (i === 0 && count > 1) || i === count - 2 || (!!endsReport && i === count - 1);
const block = (keep: boolean) => ({ 'data-block': true, 'data-keep': keep || undefined, style: keep ? { breakAfter: 'avoid' as const } : undefined });

const FONT = 'var(--font-public), "Nirmala UI", "Noto Sans Bengali", "Bangla Sangam MN", "Kohinoor Bangla", system-ui, sans-serif';
const sheetStyle = { '--font-sans': FONT, '--font-heading': FONT, fontFamily: FONT, colorScheme: 'light' } as React.CSSProperties;

// Letters keep their own widths instead of whole screen pixels, or words come out uneven on paper.
const paperStyle: React.CSSProperties = { ...sheetStyle, textRendering: 'geometricPrecision' };

const day = (value: string, shape = 'MMMM d, yyyy') => {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '' : format(d, shape);
};

/** The address as a person would type it. */
const plainAddress = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

const linkClass = 'font-semibold text-brand-ink underline decoration-brand-ink/40 underline-offset-4 hover:decoration-brand-ink';

/** Plain text with two extras: **bold** and [words](address). Everything else stays as typed. */
function Inline({ text }: { text: string }) {
  const paper = usePaper();
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i} className="font-semibold text-primary">{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\((\S+)\)$/);
    const url = link && webLink(link[2]);
    if (link && url && paper) {
      const address = <a href={url} className="font-semibold text-brand-ink">{plainAddress(url)}</a>;
      return <React.Fragment key={i}>{plainAddress(link[1]) === plainAddress(url) ? address : <>{link[1]} ({address})</>}</React.Fragment>;
    }
    if (link && url) return <a key={i} href={url} target="_blank" rel="noopener noreferrer" className={linkClass}>{link[1]}</a>;
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/** Paragraphs, and lists where the lines start with a hyphen. */
function Prose({ text, className }: { text: string; className: string }) {
  const paper = usePaper();
  return (
    <div className={`max-w-[66ch] space-y-3 [overflow-wrap:anywhere] ${className}`}>
      {text.split(/\n\s*\n/).filter((p) => p.trim()).map((p, i) => {
        const lines = p.split('\n').map((l) => l.trim()).filter(Boolean);
        const bullet = /^(?:[-*]|\d+[.)])\s+/;
        return lines.every((l) => bullet.test(l)) ? (
          <ul key={i} className={`space-y-2 pl-5 marker:text-muted ${paper ? '' : 'list-disc'}`}>
            {lines.map((l, j) => (
              <li key={j} {...block(keepsNext(j, lines.length))} className="relative break-inside-avoid">
                {/* The PDF draws only what is in the page, and a list marker is not. */}
                {paper && <span className="absolute -left-4 text-muted">•</span>}
                <Inline text={l.replace(bullet, '')} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i} data-block className="break-inside-avoid whitespace-pre-line"><Inline text={p.trim()} /></p>
        );
      })}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div data-block data-keep className={`break-after-avoid ${usePaper() ? 'pb-2 pt-7' : 'pb-3 pt-8'}`}>
      <h2 className="text-[21px] font-bold leading-snug text-primary">{children}</h2>
    </div>
  );
}

function ChangeMark({ n }: { n: ReportNumber }) {
  const change = changeOf(n);
  if (change === 'unknown') return null;
  const up = (firstNumber(n.now) ?? 0) > (firstNumber(n.before) ?? 0);
  const Icon = change === 'same' ? Minus : up ? ArrowUp : ArrowDown;
  const look = { better: 'text-emerald-800', worse: 'text-amber-800', same: 'text-secondary' }[change];
  const words = { better: 'Better', worse: 'Not better yet', same: 'About the same' }[change];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold ${look}`}>
      <Icon size={14} strokeWidth={2.5} aria-hidden="true" /> {words}
    </span>
  );
}

function Figure({ value, when, strong }: { value: string; when: string; strong?: boolean }) {
  return (
    <>
      <span className={`block tabular-nums leading-tight [overflow-wrap:anywhere] ${strong ? 'text-[20px] font-bold text-primary' : 'text-[17px] font-medium text-secondary'}`}>{value || 'Not measured'}</span>
      {when && <span className="mt-0.5 block text-[13px] leading-snug text-secondary">{when}</span>}
    </>
  );
}

function Numbers({ numbers }: { numbers: ReportNumber[] }) {
  const paper = usePaper();
  // A table that fits on one page easily stays in one piece, with its heading.
  const whole = numbers.length <= 7;
  return (
    <div role="table" data-block={whole || undefined} className={`text-left ${whole ? 'break-inside-avoid' : ''}`}>
      <div role="row" {...(whole ? {} : block(true))} className="hidden grid-cols-[minmax(0,1fr)_8.75rem_8.75rem_8rem] gap-x-5 pb-2 text-[13px] text-secondary @xl:grid">
        <span role="columnheader">Measure</span>
        <span role="columnheader">Before</span>
        <span role="columnheader">Now</span>
        <span role="columnheader" className="sr-only">Change</span>
      </div>
      {numbers.map((n, i) => (
        <div key={i} role="row" {...(whole ? {} : block(keepsNext(i, numbers.length)))} className={`grid break-inside-avoid grid-cols-2 gap-x-5 gap-y-2 border-t border-line ${paper ? 'py-2.5' : 'py-3.5'} @xl:grid-cols-[minmax(0,1fr)_8.75rem_8.75rem_8rem]`}>
          <span role="rowheader" className="col-span-2 text-[15px] font-semibold leading-snug text-primary [overflow-wrap:anywhere] @xl:col-span-1">{n.label}</span>
          <span role="cell"><span className="block text-[13px] text-secondary @xl:hidden">Before</span><Figure value={n.before} when={n.beforeWhen} /></span>
          <span role="cell"><span className="block text-[13px] text-secondary @xl:hidden">Now</span><Figure value={n.now} when={n.nowWhen} strong /></span>
          <span role="cell" className="col-span-2 @xl:col-span-1 @xl:pt-1"><ChangeMark n={n} /></span>
        </div>
      ))}
    </div>
  );
}

function PageLink({ url }: { url: string }) {
  const paper = usePaper();
  if (!url) return null;
  if (paper) return <p className="mt-0.5 text-[14px] leading-relaxed [overflow-wrap:anywhere]"><a href={url} className="text-brand-ink">{plainAddress(url)}</a></p>;
  return <a href={url} target="_blank" rel="noopener noreferrer" className={`text-[14px] ${linkClass}`}>See the page</a>;
}

function DoneRow({ item, keep }: { item: ReportItem; keep: boolean }) {
  const paper = usePaper();
  return (
    <li {...block(keep)} className="flex break-inside-avoid gap-3 border-t border-line py-3">
      <Check size={18} strokeWidth={2.75} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-ink" />
      <div className="min-w-0 flex-1 @xl:flex @xl:justify-between @xl:gap-8">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-snug text-primary [overflow-wrap:anywhere]">{item.title}</p>
          {item.detail && <p className="mt-0.5 max-w-[60ch] whitespace-pre-line text-[14px] leading-relaxed text-secondary [overflow-wrap:anywhere]">{item.detail}</p>}
          {paper && <PageLink url={item.link} />}
        </div>
        {(item.date || (item.link && !paper)) && (
          <p className="mt-1 flex shrink-0 gap-3 text-[14px] text-secondary @xl:mt-0 @xl:flex-col @xl:items-end @xl:gap-0.5">
            {item.date && <span className="whitespace-nowrap">{day(item.date, 'MMM d')}</span>}
            {!paper && <PageLink url={item.link} />}
          </p>
        )}
      </div>
    </li>
  );
}

function Items({ items, numbered, endsReport }: { items: ReportItem[]; numbered?: boolean; endsReport: boolean }) {
  return (
    <ol>
      {items.map((item, i) => (
        <li key={i} {...block(keepsNext(i, items.length, endsReport))} className="flex break-inside-avoid gap-3 border-t border-line py-3">
          {numbered && <span className="w-5 shrink-0 text-[15px] font-bold tabular-nums leading-snug text-brand-ink">{i + 1}</span>}
          <div className="min-w-0">
            <p className="text-[15px] font-semibold leading-snug text-primary [overflow-wrap:anywhere]">{item.title}</p>
            {item.detail && <p className="mt-0.5 max-w-[62ch] whitespace-pre-line text-[14px] leading-relaxed text-secondary [overflow-wrap:anywhere]">{item.detail}</p>}
            <PageLink url={item.link} />
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface ReportDocumentProps {
  report: ClientReport;
  client: { clientName: string; clientCompany: string; url: string };
  /** The box to answer in, on the client's page only. */
  answerBox?: (question: ReportQuestion) => React.ReactNode;
  /** The copy for Print and the PDF: no edge of its own, and it makes sense without a screen. */
  paper?: boolean;
}

export default function ReportDocument({ report, client, answerBox, paper = false }: ReportDocumentProps) {
  const c = report.content;
  // The last list keeps the last lines of the report from standing alone on a page.
  const ends = c.questions.length ? 'questions' : c.next.length ? 'next' : c.doing.length ? 'doing' : 'done';
  return (
    <PaperCopy value={paper}>
    <article style={paper ? paperStyle : sheetStyle} className="report-sheet erp-paper @container bg-white tracking-normal text-primary">
      <div className={paper ? '' : 'px-5 pb-10 pt-7 @xl:px-14 @xl:pt-12'}>
        <div data-block className="flex items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INJAAZH_LOGO_BASE64} alt={COMPANY.name} className="h-10 w-auto object-contain" />
          <p className="text-right text-[13px] leading-relaxed text-secondary">
            <span className="block">{day(report.date)}</span>
            <span className="block">{report.reportId}</span>
          </p>
        </div>

        <div data-block className={paper ? 'pt-8' : 'pt-9 @xl:pt-12'}>
          <p className="text-[15px] font-semibold text-brand-ink">Website report</p>
          <h1 className="mt-1 max-w-[26ch] text-balance text-[28px] font-bold leading-[1.18] text-primary [overflow-wrap:anywhere] @xl:text-[36px]">{report.title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-secondary [overflow-wrap:anywhere]">
            For <span className="font-semibold text-primary">{client.clientName}{client.clientCompany && client.clientCompany !== client.clientName ? `, ${client.clientCompany}` : ''}</span>
            {client.url && <span className="block">{plainAddress(client.url)}</span>}
          </p>
        </div>

        {c.summary && <Prose text={c.summary} className="mt-6 text-[17px] leading-relaxed text-primary" />}

        {numberGroups(c.numbers).map((g) => (
          <section key={g.title}>
            <SectionTitle>{g.title}</SectionTitle>
            <Numbers numbers={g.numbers} />
          </section>
        ))}
        {c.numbersNote && (
          <section>
            {c.numbers.length > 0 && <SectionTitle>How to read these numbers</SectionTitle>}
            <Prose text={c.numbersNote} className={`text-[15px] leading-relaxed text-primary ${c.numbers.length > 0 ? '' : 'mt-6'}`} />
          </section>
        )}

        {c.done.length > 0 && (
          <section>
            <SectionTitle>Finished work you can check</SectionTitle>
            <ul>{c.done.map((item, i) => <DoneRow key={i} item={item} keep={keepsNext(i, c.done.length, ends === 'done')} />)}</ul>
          </section>
        )}
        {c.doing.length > 0 && (
          <section>
            <SectionTitle>Working on now</SectionTitle>
            <Items items={c.doing} endsReport={ends === 'doing'} />
          </section>
        )}
        {c.next.length > 0 && (
          <section>
            <SectionTitle>What comes next</SectionTitle>
            <Items items={c.next} numbered endsReport={ends === 'next'} />
          </section>
        )}
        {c.questions.length > 0 && (
          <section id={paper ? undefined : 'questions'} className="scroll-mt-16">
            <SectionTitle>{c.questions.length === 1 ? 'A question for you' : 'Questions for you'}</SectionTitle>
            {paper && c.questions.some((q) => !q.answer) && (
              <p {...block(true)} className="pb-3 text-[14px] leading-relaxed text-secondary">To answer, reply to the message this report came with.</p>
            )}
            <ol>
              {c.questions.map((q, i) => (
                <li key={q.id} {...block(keepsNext(i, c.questions.length, true))} className="flex break-inside-avoid gap-3 border-t border-line py-4">
                  <span className="w-5 shrink-0 text-[15px] font-bold tabular-nums leading-snug text-brand-ink">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug text-primary [overflow-wrap:anywhere]">{q.title}</p>
                    {q.detail && <p className="mt-0.5 max-w-[62ch] whitespace-pre-line text-[14px] leading-relaxed text-secondary [overflow-wrap:anywhere]">{q.detail}</p>}
                    <PageLink url={q.link} />
                    {answerBox
                      ? answerBox(q)
                      : q.answer && (
                          <p className="mt-2 whitespace-pre-line border-l-2 border-emerald-600 pl-3 text-[14px] leading-relaxed text-primary [overflow-wrap:anywhere]">
                            <span className="block text-[13px] text-secondary">Your answer</span>
                            {q.answer}
                          </p>
                        )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <footer data-block className="mt-7 break-inside-avoid border-t border-line pt-4 text-[13px] leading-relaxed text-secondary">
          {c.sources && <p className="mb-3 max-w-[72ch] [overflow-wrap:anywhere]">Sources: {c.sources}</p>}
          <p><span className="font-semibold text-primary">Prepared by {COMPANY.name}</span>, {COMPANY.address}</p>
        </footer>
      </div>
    </article>
    </PaperCopy>
  );
}
