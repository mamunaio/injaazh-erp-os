'use client';

import React, { useState } from 'react';
import { Copy, Edit, Eye, EyeOff, FileText, Link2, Plus, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { primaryButton } from '@/components/ui/page';
import { deleteSeoReport, publishSeoReport, renewSeoReportLink } from '@/app/actions/seoReportActions';
import NewReportDialog from './NewReportDialog';
import ReportEditor from './ReportEditor';
import SendReportDialog from './SendReportDialog';
import type { SeoWorkspace } from './useSeoWorkspace';

const when = (value: string) => new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const isOut = (r: any) => r.status === 'Published' && !!r.publishedAt;

/** What happened after it went out, in one line. */
function history(r: any): string {
  const last = r.deliveries?.[r.deliveries.length - 1];
  const parts: string[] = [];
  if (last) parts.push(last.channel === 'email' ? `Emailed to ${last.to}, ${when(last.at)}` : `Sent on WhatsApp, ${when(last.at)}`);
  else if (isOut(r)) parts.push('Not sent yet');
  if (r.opens?.count > 0) parts.push(`opened ${r.opens.count === 1 ? 'once' : `${r.opens.count} times`}, last ${when(r.opens.lastAt)}`);
  else if (last) parts.push('not opened yet');
  return parts.join('. ').replace(/\. opened/, '. Opened').replace(/\. not/, '. Not');
}

export default function ReportsTab({ ws, readOnly }: { ws: SeoWorkspace; readOnly: boolean }) {
  const { project, setProject, activeMainTab, reports, confirm, clientLink, handleCopyLink, isNewReportOpen, setIsNewReportOpen } = ws;
  const [editing, setEditing] = useState<{ id: string; notes: string[] } | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  const open = editing && reports.find((r: any) => r._id === editing.id);
  const sendingReport = sending && reports.find((r: any) => r._id === sending);
  const lastReportDate = reports.filter(isOut).map((r: any) => r.reportingDate).sort().pop() || '';

  const run = async (work: () => Promise<any>) => {
    const res = await work().catch(() => null);
    if (!res?.success) return toast.error(res?.error || 'That did not work. Check your connection and try again.');
    setProject(res.project);
    toast.success(res.message);
  };

  const takeDown = async (r: any) => {
    if (await confirm({ title: 'Take this report off the client page?', message: `"${r.sprintTitle}" becomes a draft again. Whoever opens the link no longer sees it.`, confirmText: 'Take it off' })) {
      await run(() => publishSeoReport(project._id, r._id, false));
    }
  };
  const remove = async (r: any) => {
    const answers = r.content?.questions?.filter((q: any) => q.answer).length || 0;
    const lost = [isOut(r) && 'The client can no longer open it.', answers > 0 && "The client's answers in it are deleted too."].filter(Boolean).join(' ');
    if (await confirm({ title: 'Delete this report?', message: `"${r.sprintTitle}" (${r.reportId}) is deleted for good. ${lost}`.trim(), confirmText: 'Delete report', danger: true })) {
      await run(() => deleteSeoReport(project._id, r._id));
    }
  };
  const renew = async () => {
    if (await confirm({ title: 'Make a new link for the client?', message: 'The link they have now stops working at once. You have to send them the new one.', confirmText: 'Make a new link', danger: true })) {
      await run(() => renewSeoReportLink(project._id));
    }
  };

  if (activeMainTab !== 'reports') return null;

  return (
    <>
      {open ? (
        <ReportEditor
          key={open._id}
          project={project}
          report={open}
          notes={editing.notes}
          onProject={setProject}
          onClose={() => setEditing(null)}
          onPublished={(id) => {
            setEditing(null);
            setSending(id);
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="mr-auto min-w-0">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-primary"><FileText size={18} className="text-brand-ink" /> Reports for the client</h3>
              <p className="mt-0.5 text-xs text-secondary">
                {clientLink ? 'The client reads published reports behind a private link.' : 'A draft stays here until you publish it.'}
              </p>
            </div>
            {clientLink && (
              <>
                <button type="button" onClick={handleCopyLink} className="btn btn-quiet"><Copy /> Copy client link</button>
                {!readOnly && <button type="button" onClick={renew} className="btn btn-plain"><Link2 /> New link</button>}
              </>
            )}
            {!readOnly && <button type="button" onClick={() => setIsNewReportOpen(true)} className={primaryButton}><Plus /> New report</button>}
          </div>

          {reports.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
              <h4 className="text-sm font-bold text-primary">No reports yet</h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-secondary">Bring in your tracker or a finished report. You read it, publish it and send {project.clientName} the link.</p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {reports.map((r: any) => {
                const out = isOut(r);
                const questions = r.content?.questions || [];
                const answered = questions.filter((q: any) => q.answer);
                return (
                  <li key={r._id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                      <div className="mr-auto min-w-0 max-w-3xl space-y-1">
                        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-secondary">
                          <span className={`rounded-full px-2.5 py-0.5 font-bold ${out ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'}`}>
                            {out ? 'On the client page' : r.content ? 'Draft' : 'Old report, not shown to the client'}
                          </span>
                          <span className="tabular-nums">{r.reportId}</span>
                          <span>{r.reportingDate}</span>
                        </p>
                        <h4 className="text-base font-bold text-primary [overflow-wrap:anywhere]">{r.sprintTitle}</h4>
                        {history(r) && <p className="text-xs text-secondary">{history(r)}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!readOnly && out && <button type="button" onClick={() => setSending(r._id)} className="btn btn-primary btn-sm"><Send /> {r.deliveries?.length > 0 ? 'Send again' : 'Send'}</button>}
                        {!readOnly && <button type="button" onClick={() => setEditing({ id: r._id, notes: [] })} className={`btn btn-sm ${out ? 'btn-quiet' : 'btn-primary'}`}><Edit /> {out ? 'Edit' : 'Check and publish'}</button>}
                        <a href={`/seo/${project.slug}?report=${r._id}`} target="_blank" rel="noopener" className="btn btn-quiet btn-sm"><Eye /> Preview</a>
                        {!readOnly && out && <button type="button" onClick={() => takeDown(r)} aria-label={`Take ${r.reportId} off the client page`} title="Take off the client page" className="icon-btn"><EyeOff size={16} /></button>}
                        {!readOnly && <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.reportId}`} title="Delete" className="icon-btn icon-btn-danger"><Trash2 size={16} /></button>}
                      </div>
                    </div>
                    {out && questions.length > 0 && (
                      <div className="mt-3 border-t border-line pt-3">
                        <p className="text-xs font-bold text-primary">{answered.length} of {questions.length} {questions.length === 1 ? 'question' : 'questions'} answered</p>
                        {answered.length > 0 && (
                          <dl className="mt-2 grid gap-2 text-xs">
                            {answered.map((q: any) => (
                              <div key={q.id} className="border-l-2 border-emerald-600 pl-3">
                                <dt className="text-secondary">{q.title}, {when(q.answeredAt)}</dt>
                                <dd className="whitespace-pre-line text-primary [overflow-wrap:anywhere]">{q.answer}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {isNewReportOpen && !readOnly && (
        <NewReportDialog
          projectId={project._id}
          lastReportDate={lastReportDate}
          hasTasks={project.tasks?.length > 0}
          onClose={() => setIsNewReportOpen(false)}
          onMade={(next, reportId, notes) => {
            setProject(next);
            setIsNewReportOpen(false);
            setEditing({ id: reportId, notes });
          }}
        />
      )}
      {sendingReport && (
        <SendReportDialog
          key={sendingReport._id}
          project={project}
          report={sendingReport}
          onClose={() => setSending(null)}
          onSent={(next) => {
            setProject(next);
            setSending(null);
          }}
        />
      )}
    </>
  );
}
