'use client';

import React, { useState } from 'react';
import { FileUp, ListChecks, Loader2, PenLine } from 'lucide-react';
import toast from 'react-hot-toast';
import DatePicker from '@/components/ui/DatePicker';
import { importSeoReport, startSeoReport } from '@/app/actions/seoReportActions';
import ReportDialog from './ReportDialog';

export interface NewReportDialogProps {
  projectId: string;
  /** The date of the last report the client has: work up to then is not news to them. */
  lastReportDate: string;
  hasTasks: boolean;
  onClose: () => void;
  onMade: (project: any, reportId: string, notes: string[]) => void;
}

/** How a report starts: from the tracker, from a finished report, from the tasks here, or empty. */
export default function NewReportDialog({ projectId, lastReportDate, hasTasks, onClose, onMade }: NewReportDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [finishedAfter, setFinishedAfter] = useState(lastReportDate);
  const [busy, setBusy] = useState<'file' | 'tasks' | 'empty' | null>(null);
  const [error, setError] = useState('');
  const isTracker = !!file && /\.xlsx$/i.test(file.name);

  const run = async (kind: 'file' | 'tasks' | 'empty') => {
    setBusy(kind);
    setError('');
    try {
      let res;
      if (kind === 'file') {
        const form = new FormData();
        form.set('file', file!);
        if (isTracker) form.set('finishedAfter', finishedAfter);
        res = await importSeoReport(projectId, form);
      } else {
        res = await startSeoReport(projectId, kind);
      }
      if (!res.success) return setError(res.error);
      toast.success(res.message);
      onMade(res.project, res.reportId, 'notes' in res ? (res.notes as string[]) : []);
    } catch {
      setError('The file did not reach the ERP. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ReportDialog title="New report" onClose={() => !busy && onClose()}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run('file');
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="report-file" className="mb-1 block text-xs font-bold text-primary">Tracker or finished report</label>
          <input
            id="report-file"
            type="file"
            accept=".xlsx,.md,.markdown,.txt"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setError('');
            }}
            className="control file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-raised file:px-3 file:py-1.5 file:font-semibold file:text-primary"
          />
          <p className="mt-1.5 text-xs text-secondary">
            An Excel tracker (.xlsx) with the columns Status and What, or a finished report saved as Markdown (.md). In a Claude Doc: Export, Markdown.
          </p>
        </div>
        {isTracker && (
          <div>
            <label className="mb-1 block text-xs font-bold text-primary">Leave out work finished up to</label>
            <DatePicker value={finishedAfter} onChange={setFinishedAfter} />
            <p className="mt-1.5 text-xs text-secondary">{lastReportDate ? 'The date of the last report. ' : ''}Empty takes all finished work.</p>
          </div>
        )}
        {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
        <button type="submit" disabled={!file || !!busy} className="btn btn-primary w-full">
          {busy === 'file' ? <Loader2 className="animate-spin" /> : <FileUp />} {busy === 'file' ? 'Reading the file' : 'Make a draft from this file'}
        </button>
      </form>
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="mr-auto text-xs text-secondary">Or start without a file</span>
        {hasTasks && (
          <button type="button" disabled={!!busy} onClick={() => run('tasks')} className="btn btn-quiet btn-sm">
            {busy === 'tasks' ? <Loader2 className="animate-spin" /> : <ListChecks />} From the tasks here
          </button>
        )}
        <button type="button" disabled={!!busy} onClick={() => run('empty')} className="btn btn-quiet btn-sm">
          {busy === 'empty' ? <Loader2 className="animate-spin" /> : <PenLine />} Empty
        </button>
      </div>
    </ReportDialog>
  );
}
