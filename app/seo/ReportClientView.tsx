'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Download, Eye, Loader2, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { answerReportQuestion, noteReportOpened } from '@/app/actions/seoReportActions';
import { INJAAZH_EMBLEM_BASE64 } from '@/lib/brandLogo';
import { COMPANY } from '@/lib/companyInfo';
import { PAPER_SCALE, paperPage, printCss } from '@/lib/seo/paper';
import { saveReportPdf } from '@/lib/seo/pdf';
import { ANSWER_MAX, clientPath, type ClientReportPage, type ReportQuestion } from '@/lib/seo/report';
import ReportDocument from './ReportDocument';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink';
const plainButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-[14px] font-semibold text-primary transition-colors hover:border-brand-ink disabled:opacity-60 ${focusRing}`;

/** The sheet stays white in dark mode, so everything in here keeps its light colours. */
function AnswerBox({ question, send, preview }: { question: ReportQuestion; send: (answer: string) => Promise<string | null>; preview: boolean }) {
  const [words, setWords] = useState(question.answer);
  const [writing, setWriting] = useState(!question.answer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = `answer-${question.id}`;

  if (!writing) {
    return (
      <div className="mt-2 border-l-2 border-emerald-600 pl-3">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-800"><Check size={14} strokeWidth={2.75} aria-hidden="true" /> Your answer is with us</p>
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-primary [overflow-wrap:anywhere]">{question.answer}</p>
        {!preview && <button type="button" onClick={() => setWriting(true)} className={`min-h-9 text-[14px] font-semibold text-brand-ink underline underline-offset-4 ${focusRing}`}>Change my answer</button>}
      </div>
    );
  }
  return (
    <form
      className="mt-3 max-w-[34rem]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        const problem = await send(words);
        setBusy(false);
        if (problem) return setError(problem);
        setWriting(false);
      }}
    >
      <label htmlFor={id} className="mb-1 block text-[14px] font-medium text-primary">Your answer</label>
      <textarea
        id={id}
        rows={2}
        maxLength={ANSWER_MAX}
        value={words}
        disabled={preview}
        onChange={(e) => setWords(e.target.value)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="w-full rounded-lg border border-muted bg-surface px-3.5 py-2.5 text-[16px] text-primary focus:border-brand-ink focus:outline-none disabled:border-line disabled:bg-surface-raised"
      />
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-[14px] text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || preview || !words.trim()} className={`mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white hover:brightness-110 disabled:bg-surface-elevated disabled:text-secondary disabled:hover:brightness-100 ${focusRing}`}>
        {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} Send answer
      </button>
    </form>
  );
}

export interface ReportClientViewProps {
  page: ClientReportPage;
  selected: string;
  /** The secret of the link. A preview in the ERP has none. */
  shareKey?: string;
  preview?: { isOut: boolean };
}

export default function ReportClientView({ page, selected, shareKey = '', preview }: ReportClientViewProps) {
  const stored = page.reports.find((r) => r.id === selected) || page.reports[0];
  // Answers sent from this page, so that the paper copy has them too.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const report = {
    ...stored,
    content: { ...stored.content, questions: stored.content.questions.map((q) => ({ ...q, answer: answers[`${stored.id}-${q.id}`] ?? q.answer })) },
  };
  const [makingPdf, setMakingPdf] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);
  const ref = { slug: page.slug, key: shareKey, report: report.id };
  const { slug, paper, clientName } = page;
  const { id, reportId, title } = report;

  // One visit per report and browser tab. Reading it again after a reload is not a new visit.
  useEffect(() => {
    if (!shareKey) return;
    const mark = `seo-report-${id}`;
    try {
      if (sessionStorage.getItem(mark)) return;
      sessionStorage.setItem(mark, '1');
    } catch {
      // Storage can be switched off; then a reload counts again.
    }
    void noteReportOpened({ slug, key: shareKey, report: id });
  }, [slug, shareKey, id]);

  // The PDF is made from the paper copy at the width of the paper, so it is the same from a phone and a laptop.
  useEffect(() => {
    if (!makingPdf) return;
    let cancelled = false;
    (async () => {
      try {
        const sheet = paperRef.current;
        if (!sheet) throw new Error('The report is not ready');
        await Promise.all(Array.from(sheet.querySelectorAll('img')).map((img) => img.decode().catch(() => undefined)));
        await saveReportPdf(sheet, paper, { reportId, title, author: COMPANY.name, fileName: `${clientName} ${reportId}`.replace(/[^\w-]+/g, '_') });
      } catch (err) {
        console.error('PDF error:', err);
        toast.error('The PDF could not be made. Use Print and choose "Save as PDF" instead.');
      } finally {
        if (!cancelled) setMakingPdf(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [makingPdf, paper, reportId, title, clientName]);

  return (
    <div className="relative min-h-screen bg-canvas pb-16 text-primary print:bg-white print:p-0">
      <style dangerouslySetInnerHTML={{ __html: printCss(paper, reportId) }} />

      <header className="sticky top-0 z-40 border-b border-line bg-surface print:hidden">
        {preview && (
          <p role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-2 text-center text-[14px] font-medium text-amber-950">
            <span className="inline-flex items-center gap-1.5"><Eye size={16} aria-hidden="true" /> {preview.isOut ? 'Preview. This report is on the client page.' : 'Preview. The client cannot see this draft.'}</span>
            <Link href={`/seo/${page.slug}/manage?tab=reports`} className="font-semibold underline underline-offset-4">Back to the reports</Link>
          </p>
        )}
        <div className="mx-auto flex min-h-16 max-w-[880px] items-center gap-3 px-4 py-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INJAAZH_EMBLEM_BASE64} alt="" className="h-9 w-9 shrink-0" />
          <p className="mr-auto min-w-0 truncate text-[14px] font-semibold text-primary">{COMPANY.name}</p>
          <button type="button" onClick={() => window.print()} aria-label="Print" title="Print" className={`${plainButton} max-md:hidden`}><Printer size={16} aria-hidden="true" /> Print</button>
          <button type="button" onClick={() => setMakingPdf(true)} disabled={makingPdf} aria-label="Download PDF" className={plainButton}>
            {makingPdf ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />} {makingPdf ? 'Making PDF' : 'PDF'}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-[842px] sm:px-6 sm:pt-8 print:hidden">
        {page.reports.length > 1 && (
          <nav aria-label="Reports" className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-0 sm:pt-0">
            {page.reports.map((r) => (
              <Link key={r.id} href={clientPath(page.slug, shareKey, r.reportId)} aria-current={r.id === report.id ? 'page' : undefined} className={`${plainButton} shrink-0 aria-[current=page]:border-brand-ink aria-[current=page]:text-brand-ink`}>
                {new Date(`${r.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </Link>
            ))}
          </nav>
        )}
        <div className="shadow-[0_1px_3px_rgba(15,23,42,0.12)]">
          <ReportDocument
            report={report}
            client={page}
            answerBox={(q) => (
              <AnswerBox
                key={`${report.id}-${q.id}`}
                question={q}
                preview={!!preview}
                send={async (answer) => {
                  const res = await answerReportQuestion(ref, q.id, answer).catch(() => null);
                  if (res?.success) setAnswers((all) => ({ ...all, [`${report.id}-${q.id}`]: answer.trim() }));
                  return res?.success ? null : res?.error || 'Your answer was not saved. Please check your connection and try again.';
                }}
              />
            )}
          />
        </div>
      </div>

      {/* The paper copy: what Print prints, and for a moment out of sight what the PDF is made from. */}
      <div aria-hidden={makingPdf || undefined} className={makingPdf ? 'pointer-events-none fixed left-0 top-0 -z-10 opacity-0' : 'hidden print:block'} style={makingPdf ? undefined : { zoom: PAPER_SCALE }}>
        <div ref={paperRef} style={makingPdf ? { width: paperPage(paper).contentWidth } : undefined}><ReportDocument report={report} client={page} paper /></div>
      </div>
    </div>
  );
}
