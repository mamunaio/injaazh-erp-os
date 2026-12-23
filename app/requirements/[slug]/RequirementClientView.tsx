'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Clock, Download, Link2, Loader2, MessageSquare, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { clientApproveRequirementAction, clientRequestChangesAction } from '@/app/actions/requirementActions';
import RequirementDocument from '@/app/requirements/RequirementDocument';
import { INJAAZH_EMBLEM_BASE64 } from '@/lib/brandLogo';
import { COMPANY } from '@/lib/companyInfo';
import { clientStatus, type RequirementDoc } from '@/lib/requirements/document';
import { SHEET_WIDTH, saveRequirementPdf } from '@/lib/requirements/pdf';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6324FC] dark:focus-visible:outline-violet-300';
const plainButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-[14px] font-semibold text-slate-800 transition-colors hover:border-slate-500 disabled:opacity-60 dark:border-white/20 dark:bg-white/5 dark:text-slate-100 dark:hover:border-white/50 ${focusRing}`;
const mainButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#6324FC] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#521bd9] disabled:opacity-60 ${focusRing}`;
const field =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-500 focus:border-[#6324FC] focus:outline-none dark:border-white/20 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-400';

function StatusNote({ status }: { status?: string }) {
  const { label, tone } = clientStatus(status);
  const Icon = tone === 'done' ? CheckCircle2 : tone === 'changes' ? AlertCircle : Clock;
  const color =
    tone === 'done'
      ? 'text-emerald-800 dark:text-emerald-300'
      : tone === 'changes'
        ? 'text-amber-800 dark:text-amber-300'
        : 'text-slate-600 dark:text-slate-300';
  return (
    <span className={`flex items-center gap-1.5 text-[13px] font-medium ${color}`}>
      <Icon size={14} aria-hidden="true" /> {label}
    </span>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    boxRef.current?.querySelector<HTMLElement>('input, textarea')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key !== 'Tab' || !boxRef.current) return;
      const stops = Array.from(boxRef.current.querySelectorAll<HTMLElement>('input, textarea, button:not([disabled])'));
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 sm:items-center sm:p-4 print:hidden">
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="req-dialog-title"
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 pb-7 sm:rounded-2xl sm:p-7 dark:bg-[#12141d]"
      >
        <h2 id="req-dialog-title" className="text-[20px] font-bold leading-snug text-slate-900 dark:text-white">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export default function RequirementClientView({ requirement: initialRequirement }: { requirement: RequirementDoc & { _id: string } }) {
  const [requirement, setRequirement] = useState(initialRequirement);
  const [makingPdf, setMakingPdf] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<'approve' | 'changes' | null>(null);
  const [name, setName] = useState(requirement.clientName || '');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [changeNotes, setChangeNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pdfSheetRef = useRef<HTMLDivElement>(null);

  const isApproved = requirement.status === 'Approved';

  // The PDF is made from a copy of the sheet at A4 width, so it is the same from a phone and a laptop.
  useEffect(() => {
    if (!makingPdf) return;
    let cancelled = false;
    (async () => {
      try {
        const sheet = pdfSheetRef.current;
        if (!sheet) throw new Error('The document is not ready');
        await Promise.all(Array.from(sheet.querySelectorAll('img')).map((img) => img.decode().catch(() => undefined)));
        await saveRequirementPdf(sheet, requirement);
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
  }, [makingPdf, requirement]);

  const copyLink = async () => {
    const url = `${window.location.origin}/requirements/${requirement.slug || requirement.docNumber || requirement._id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('The link could not be copied. Copy it from the address bar.');
    }
  };

  const approve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter your full name');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await clientApproveRequirementAction(requirement._id, { approvedBy: name.trim(), feedbackNotes: approvalNotes.trim() });
      if (res.success && res.data) {
        setRequirement(res.data);
        setDialog(null);
        toast.success('Approved. We have been told and will be in touch about the next step.');
      } else {
        toast.error(res.error || 'The approval was not saved. Please try again.');
      }
    } catch (err: any) {
      toast.error(err.message || 'The approval was not saved. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeNotes.trim()) {
      toast.error('Please write what you would like to change');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await clientRequestChangesAction(requirement._id, {
        requestedBy: name.trim() || requirement.clientName || 'Client',
        feedbackNotes: changeNotes.trim(),
      });
      if (res.success && res.data) {
        setRequirement(res.data);
        setDialog(null);
        setChangeNotes('');
        toast.success('Sent. We will go through it and get back to you.');
      } else {
        toast.error(res.error || 'Your message was not sent. Please try again.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Your message was not sent. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Letters and digits only: this text goes into a style rule.
  const printLabel = [requirement.docNumber, requirement.version].filter(Boolean).join(', ').replace(/[^\w .,-]/g, '');

  const decisionButtons = (
    <>
      <button type="button" onClick={() => setDialog('changes')} className={plainButton}>
        <MessageSquare size={16} aria-hidden="true" /> Request changes
      </button>
      <button type="button" onClick={() => setDialog('approve')} className={mainButton}>
        <Check size={16} strokeWidth={2.5} aria-hidden="true" /> Approve
      </button>
    </>
  );

  return (
    <div className="relative min-h-screen bg-[#f1f2f6] pb-28 text-slate-900 md:pb-16 dark:bg-[#0b0c12] dark:text-slate-100 print:bg-white print:p-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4;
              margin: 15mm 15mm 18mm;
              @bottom-left { content: "${printLabel}"; font: 9pt sans-serif; color: #475569; }
              @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 9pt sans-serif; color: #475569; }
            }
            @media print {
              html, body, .public-page { background: #fff !important; min-height: 0 !important; }
              .fixed, .sticky { display: none !important; }
              * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
              .requirement-sheet p { orphans: 3; widows: 3; }
            }
          `,
        }}
      />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white print:hidden dark:border-white/10 dark:bg-[#12141d]">
        <div className="mx-auto flex min-h-16 max-w-[880px] items-center gap-3 px-4 py-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INJAAZH_EMBLEM_BASE64} alt="" className="h-9 w-9 shrink-0" />
          <div className="mr-auto min-w-0">
            <p className="truncate text-[14px] font-semibold leading-snug text-slate-900 dark:text-white">
              {requirement.companyName || COMPANY.name}
              <span className="font-normal text-slate-600 dark:text-slate-300"> {requirement.docNumber}</span>
            </p>
            <StatusNote status={requirement.status} />
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={copyLink} aria-label={copied ? 'Link copied' : 'Copy link'} title="Copy link" className={`${plainButton} max-md:hidden`}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
              <span className="max-lg:hidden">{copied ? 'Copied' : 'Copy link'}</span>
            </button>
            <button type="button" onClick={() => window.print()} aria-label="Print" title="Print" className={`${plainButton} max-md:hidden`}>
              <Printer size={16} aria-hidden="true" />
              <span className="max-lg:hidden">Print</span>
            </button>
            <button type="button" onClick={() => setMakingPdf(true)} disabled={makingPdf} aria-label="Download PDF" className={plainButton}>
              {makingPdf ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
              <span>{makingPdf ? 'Making PDF' : 'PDF'}</span>
            </button>
            {!isApproved && <div className="hidden gap-2 md:flex">{decisionButtons}</div>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[842px] sm:px-6 sm:pt-8 print:m-0 print:max-w-none print:p-0">
        <div className="shadow-[0_1px_3px_rgba(15,23,42,0.12)] print:shadow-none">
          <RequirementDocument
            doc={requirement}
            signAction={
              isApproved ? undefined : (
                <>
                  <p className="mb-3 text-[14px] leading-relaxed text-slate-600">Read the document, then approve it or tell us what to change.</p>
                  {/* The sheet stays white in dark mode, so these buttons keep their light colours. */}
                  <div className="flex flex-wrap gap-2 [&>button:first-child]:border-slate-300 [&>button:first-child]:bg-white [&>button:first-child]:text-slate-800">
                    {decisionButtons}
                  </div>
                </>
              )
            }
          />
        </div>
      </div>

      {/* On a phone the decision stays within reach of the thumb */}
      {!isApproved && (
        <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden print:hidden dark:border-white/10 dark:bg-[#12141d]">
          {decisionButtons}
        </div>
      )}

      {makingPdf && (
        <div aria-hidden="true" className="pointer-events-none fixed left-0 top-0 -z-10 opacity-0">
          <div ref={pdfSheetRef} style={{ width: SHEET_WIDTH }}>
            <RequirementDocument doc={requirement} idPrefix="pdf-" />
          </div>
        </div>
      )}

      {dialog === 'approve' && (
        <Dialog title="Approve these requirements" onClose={() => !isSubmitting && setDialog(null)}>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
            {requirement.title}, {requirement.docNumber} {requirement.version}
          </p>
          <form onSubmit={approve} className="mt-5 space-y-4">
            <div>
              <label htmlFor="req-approve-name" className="mb-1.5 block text-[14px] font-semibold text-slate-900 dark:text-white">
                Your full name
              </label>
              <input id="req-approve-name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="req-approve-notes" className="mb-1.5 block text-[14px] font-semibold text-slate-900 dark:text-white">
                Anything to add <span className="font-normal text-slate-600 dark:text-slate-300">(optional)</span>
              </label>
              <textarea id="req-approve-notes" rows={3} value={approvalNotes} onChange={(e) => setApprovalNotes(e.target.value)} className={field} />
            </div>
            <p className="text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
              Your name acts as your digital signature. By approving, you accept the features, the list of what we need from you and what is not included in
              this document.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDialog(null)} disabled={isSubmitting} className={plainButton}>
                Cancel
              </button>
              <button type="submit" disabled={isSubmitting} className={mainButton}>
                {isSubmitting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} strokeWidth={2.5} aria-hidden="true" />}
                Approve
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {dialog === 'changes' && (
        <Dialog title="Request changes" onClose={() => !isSubmitting && setDialog(null)}>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
            Tell us what to add, remove or explain. We will update the document and send it back to you.
          </p>
          <form onSubmit={requestChanges} className="mt-5 space-y-4">
            <div>
              <label htmlFor="req-change-name" className="mb-1.5 block text-[14px] font-semibold text-slate-900 dark:text-white">
                Your name
              </label>
              <input id="req-change-name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="req-change-notes" className="mb-1.5 block text-[14px] font-semibold text-slate-900 dark:text-white">
                What should change?
              </label>
              <textarea
                id="req-change-notes"
                rows={5}
                required
                placeholder="For example: in module 2, customers should also be able to pay by bank transfer."
                value={changeNotes}
                onChange={(e) => setChangeNotes(e.target.value)}
                className={field}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDialog(null)} disabled={isSubmitting} className={plainButton}>
                Cancel
              </button>
              <button type="submit" disabled={isSubmitting} className={mainButton}>
                {isSubmitting && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                Send
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
