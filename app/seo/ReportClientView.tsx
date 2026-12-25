'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Download, Eye, Loader2, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { answerReportQuestion, noteReportOpened } from '@/app/actions/seoReportActions';
import { INJAAZH_EMBLEM_BASE64 } from '@/lib/brandLogo';
import { COMPANY } from '@/lib/companyInfo';
import { SHEET_WIDTH, saveRequirementPdf } from '@/lib/requirements/pdf';
import { ANSWER_MAX, clientPath, type ClientReportPage, type ReportQuestion } from '@/lib/seo/report';
import ReportDocument from './ReportDocument';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6324FC] dark:focus-visible:outline-violet-300';
const plainButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-[14px] font-semibold text-slate-800 transition-colors hover:border-slate-500 disabled:opacity-60 dark:border-white/20 dark:bg-white/5 dark:text-slate-100 dark:hover:border-white/50 ${focusRing}`;

/** The sheet stays white in dark mode, so everything in here keeps its light colours. */
function AnswerBox({ question, send, preview }: { question: ReportQuestion; send: (answer: string) => Promise<string | null>; preview: boolean }) {
  const [saved, setSaved] = useState(question.answer);
  const [words, setWords] = useState(question.answer);
  const [writing, setWriting] = useState(!question.answer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = `answer-${question.id}`;

  if (!writing) {
    return (
      <div className="mt-2 border-l-2 border-emerald-600 pl-3">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-800"><Check size={14} strokeWidth={2.75} aria-hidden="true" /> Your answer is with us</p>
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{saved}</p>
        {!preview && <button type="button" onClick={() => setWriting(true)} className={`min-h-9 text-[14px] font-semibold text-[#5a1fe0] underline underline-offset-4 print:hidden ${focusRing}`}>Change my answer</button>}
      </div>
    );
  }
  return (
    <form
      className="mt-3 max-w-[34rem] print:hidden"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        const problem = await send(words);
        setBusy(false);
        if (problem) return setError(problem);
        setSaved(words.trim());
        setWriting(false);
      }}
    >
      <label htmlFor={id} className="mb-1 block text-[14px] font-medium text-slate-700">Your answer</label>
      <textarea
        id={id}
        rows={2}
        maxLength={ANSWER_MAX}
        value={words}
        disabled={preview}
        onChange={(e) => setWords(e.target.value)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-[#6324FC] focus:outline-none disabled:border-slate-200 disabled:bg-slate-50"
      />
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-[14px] text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || preview || !words.trim()} className={`mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#6324FC] px-4 text-[14px] font-semibold text-white hover:bg-[#521bd9] disabled:bg-slate-200 disabled:text-slate-600 ${focusRing}`}>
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
  const report = page.reports.find((r) => r.id === selected) || page.reports[0];
  const [makingPdf, setMakingPdf] = useState(false);
  const pdfSheetRef = useRef<HTMLDivElement>(null);
  const ref = { slug: page.slug, key: shareKey, report: report.id };
  const { slug } = page;
  const { id } = report;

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

  // The PDF is made from a copy of the sheet at A4 width, so it is the same from a phone and a laptop.
  useEffect(() => {
    if (!makingPdf) return;
    let cancelled = false;
    (async () => {
      try {
        const sheet = pdfSheetRef.current;
        if (!sheet) throw new Error('The report is not ready');
        await Promise.all(Array.from(sheet.querySelectorAll('img')).map((img) => img.decode().catch(() => undefined)));
        await saveRequirementPdf(sheet, { docNumber: report.reportId, title: report.title, fileName: `${page.clientName} ${report.reportId}`.replace(/[^\w-]+/g, '_') });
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
  }, [makingPdf, report, page.clientName]);

  return (
    <div className="relative min-h-screen bg-[#f1f2f6] pb-16 text-slate-900 dark:bg-[#0b0c12] dark:text-slate-100 print:bg-white print:p-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page { size: A4; margin: 15mm 15mm 18mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 9pt sans-serif; color: #475569; } }
            @media print {
              html, body, .public-page { background: #fff !important; min-height: 0 !important; }
              .fixed, .sticky { display: none !important; }
              * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            }
          `,
        }}
      />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white print:hidden dark:border-white/10 dark:bg-[#12141d]">
        {preview && (
          <p role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-2 text-center text-[14px] font-medium text-amber-950">
            <span className="inline-flex items-center gap-1.5"><Eye size={16} aria-hidden="true" /> {preview.isOut ? 'Preview. This report is on the client page.' : 'Preview. The client cannot see this draft.'}</span>
            <Link href={`/seo/${page.slug}/manage?tab=reports`} className="font-semibold underline underline-offset-4">Back to the reports</Link>
          </p>
        )}
        <div className="mx-auto flex min-h-16 max-w-[880px] items-center gap-3 px-4 py-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INJAAZH_EMBLEM_BASE64} alt="" className="h-9 w-9 shrink-0" />
          <p className="mr-auto min-w-0 truncate text-[14px] font-semibold text-slate-900 dark:text-white">{COMPANY.name}</p>
          <button type="button" onClick={() => window.print()} aria-label="Print" title="Print" className={`${plainButton} max-md:hidden`}><Printer size={16} aria-hidden="true" /> Print</button>
          <button type="button" onClick={() => setMakingPdf(true)} disabled={makingPdf} aria-label="Download PDF" className={plainButton}>
            {makingPdf ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />} {makingPdf ? 'Making PDF' : 'PDF'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[842px] sm:px-6 sm:pt-8 print:m-0 print:max-w-none print:p-0">
        {page.reports.length > 1 && (
          <nav aria-label="Reports" className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-0 sm:pt-0 print:hidden">
            {page.reports.map((r) => (
              <Link key={r.id} href={clientPath(page.slug, shareKey, r.reportId)} aria-current={r.id === report.id ? 'page' : undefined} className={`${plainButton} shrink-0 aria-[current=page]:border-[#6324FC] aria-[current=page]:text-[#5a1fe0] dark:aria-[current=page]:border-violet-300 dark:aria-[current=page]:text-violet-200`}>
                {new Date(`${r.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </Link>
            ))}
          </nav>
        )}
        <div className="shadow-[0_1px_3px_rgba(15,23,42,0.12)] print:shadow-none">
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
                  return res?.success ? null : res?.error || 'Your answer was not saved. Please check your connection and try again.';
                }}
              />
            )}
          />
        </div>
      </main>

      {makingPdf && (
        <div aria-hidden="true" className="pointer-events-none fixed left-0 top-0 -z-10 opacity-0">
          <div ref={pdfSheetRef} style={{ width: SHEET_WIDTH }}><ReportDocument report={report} client={page} /></div>
        </div>
      )}
    </div>
  );
}
