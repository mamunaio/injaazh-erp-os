'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, Eye, Info, Loader2, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import DatePicker from '@/components/ui/DatePicker';
import CustomSelect from '@/components/ui/CustomSelect';
import { Panel } from '@/components/ui/page';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { publishSeoReport, saveSeoReport } from '@/app/actions/seoReportActions';
import { cleanContent, contentFromTasks, emptyItem, emptyNumber, emptyQuestion, lowerIsBetter, publishProblems, type ReportContent } from '@/lib/seo/report';

const small = 'mb-1 block text-xs text-secondary';
const BETTER = [
  { value: 'up', label: 'Higher is better' },
  { value: 'down', label: 'Lower is better' },
];

/** What the editor starts from: the report's own words, or for a report from before Dec 2026 what it had saved. */
export const contentOf = (report: any): ReportContent =>
  report.content ? cleanContent(report.content) : contentFromTasks(report.tasksSnapshot, { summary: report.executiveSummary, next: report.nextSprintFocus });

function Field({ id, label, value, onChange, rows, ...rest }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={small}>{label}</label>
      {rows ? <textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="control" /> : <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className="control" {...rest} />}
    </div>
  );
}

/** One list of the report. Every row can be changed and taken out; a row without a name is not saved. */
function Rows<T>({ title, note, items, add, addLabel, onChange, children }: {
  title: string;
  note?: string;
  items: T[];
  add: () => T;
  addLabel: string;
  onChange: (items: T[]) => void;
  children: (item: T, set: (part: Partial<T>) => void, index: number) => React.ReactNode;
}) {
  return (
    <Panel title={<>{title} {items.length > 0 && <span className="font-medium text-secondary">{items.length}</span>}</>} action={<button type="button" onClick={() => onChange([...items, add()])} className="btn btn-quiet btn-sm"><Plus /> {addLabel}</button>}>
      {note && <p className="-mt-1 mb-2 text-xs text-secondary">{note}</p>}
      {items.length > 0 && (
        <ul className="divide-y divide-line">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2 py-3 first:pt-0 last:pb-0">
              <div className="grid min-w-0 flex-1 gap-2">{children(item, (part) => onChange(items.map((x, j) => (j === i ? { ...x, ...part } : x))), i)}</div>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove row ${i + 1} of ${title}`} title="Remove" className="icon-btn icon-btn-danger mt-6"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export interface ReportEditorProps {
  project: any;
  report: any;
  /** What the import has to say about the file, shown once. */
  notes: string[];
  onProject: (project: any) => void;
  onClose: () => void;
  onPublished: (reportId: string) => void;
}

export default function ReportEditor({ project, report, notes, onProject, onClose, onPublished }: ReportEditorProps) {
  const { confirm } = useConfirm();
  const start = useMemo(() => ({ title: report.sprintTitle || '', date: report.reportingDate || '', content: contentOf(report) }), [report]);
  const [draft, setDraft] = useState(start);
  const [savedAs, setSavedAs] = useState(() => JSON.stringify(start));
  const [busy, setBusy] = useState<'save' | 'publish' | 'preview' | null>(null);
  const isOut = report.status === 'Published' && !!report.publishedAt;
  const changed = JSON.stringify(draft) !== savedAs;
  const c = draft.content;
  const set = (part: Partial<ReportContent>) => setDraft((d) => ({ ...d, content: { ...d.content, ...part } }));
  const problems = publishProblems(draft.title, cleanContent(c));

  const save = async (): Promise<boolean> => {
    const res = await saveSeoReport(project._id, report._id, draft).catch(() => null);
    if (!res?.success) {
      toast.error(res?.error || 'Not saved. Check your connection and try again.');
      return false;
    }
    setSavedAs(JSON.stringify(draft));
    onProject(res.project);
    return true;
  };

  const run = async (kind: 'save' | 'publish' | 'preview') => {
    // Opened before the waiting starts, or the browser takes it for a pop-up.
    const tab = kind === 'preview' ? window.open('', '_blank') : null;
    setBusy(kind);
    try {
      if ((changed || !report.content) && !(await save())) {
        tab?.close();
        return;
      }
      if (kind === 'save') toast.success(isOut ? "Saved. The client's page shows it now." : 'Draft saved');
      if (kind === 'preview') {
        const url = `/seo/${project.slug}?report=${report._id}`;
        if (tab) tab.location.href = url;
        else toast.error('The browser blocked the new tab. Allow pop-ups for the ERP, or press Preview in the list.');
      }
      if (kind === 'publish') {
        const res = await publishSeoReport(project._id, report._id, true).catch(() => null);
        if (!res?.success) {
          toast.error(res?.error || 'Not published. Check your connection and try again.');
          return;
        }
        toast.success(res.message);
        onProject(res.project);
        onPublished(report._id);
      }
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    if (changed && !(await confirm({ title: 'Leave without saving?', message: 'Your changes to this report are not saved yet.', confirmText: 'Leave without saving', danger: true }))) return;
    onClose();
  };

  const spin = (kind: string, icon: React.ReactNode) => (busy === kind ? <Loader2 className="animate-spin" /> : icon);

  // At both ends: a report is read from top to bottom, and then it is ready to go.
  const actions = (
    <>
      <button type="button" disabled={!!busy} onClick={() => run('preview')} className="btn btn-quiet btn-sm">{spin('preview', <Eye />)} Preview</button>
      <button type="button" disabled={!!busy || (!changed && !!report.content)} onClick={() => run('save')} className={`btn btn-sm ${isOut ? 'btn-primary' : 'btn-quiet'}`}>{spin('save', null)} {isOut ? 'Update client page' : 'Save draft'}</button>
      {!isOut && <button type="button" disabled={!!busy || problems.length > 0} onClick={() => run('publish')} className="btn btn-primary btn-sm">{spin('publish', null)} Publish</button>}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-3">
        <button type="button" onClick={leave} className="btn btn-plain btn-sm"><ArrowLeft /> All reports</button>
        <p className="mr-auto text-xs text-secondary">{report.reportId}, {isOut ? 'on the client page' : 'draft'}{changed ? ', not saved' : ''}</p>
        {actions}
      </div>

      {(notes.length > 0 || problems.length > 0) && (
        <div role="status" className="space-y-1 rounded-2xl border border-line bg-surface p-4 text-xs text-primary">
          {notes.map((n) => <p key={n} className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" /> {n}</p>)}
          {problems.map((p) => <p key={p} className="flex gap-2 text-amber-800 dark:text-amber-200"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> Before you publish: {p}</p>)}
        </div>
      )}

      <Panel title="Beginning">
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <Field id="report-title" label="Title" value={draft.title} maxLength={200} onChange={(title) => setDraft({ ...draft, title })} />
            <div><label className={small}>Date</label><DatePicker value={draft.date} onChange={(date) => setDraft({ ...draft, date })} /></div>
          </div>
          <Field id="report-summary" label="Summary: what changed for the client, in two to four sentences" rows={4} value={c.summary} onChange={(summary) => set({ summary })} />
        </div>
      </Panel>

      <Rows title="Numbers" note="The page puts each one under improved or not improved by itself. Less than 10% either way counts as about the same." items={c.numbers} add={emptyNumber} addLabel="Number" onChange={(numbers) => set({ numbers })}>
        {(n, setN, i) => (
          <>
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_13rem]">
              <Field id={`n${i}-label`} label="Measure" value={n.label} onChange={(label) => setN({ label, ...(lowerIsBetter(label) ? { better: 'down' as const } : {}) })} />
              <div><label className={small}>Good news when</label><CustomSelect value={n.better} onChange={(v) => setN({ better: v === 'down' ? 'down' : 'up' })} options={BETTER} className="w-full" triggerClassName="w-full" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Field id={`n${i}-before`} label="Before" value={n.before} onChange={(before) => setN({ before })} />
              <Field id={`n${i}-beforeWhen`} label="Measured" value={n.beforeWhen} placeholder="Oct 28" onChange={(beforeWhen) => setN({ beforeWhen })} />
              <Field id={`n${i}-now`} label="Now" value={n.now} aria-invalid={!!n.label && !n.now} onChange={(now) => setN({ now })} />
              <Field id={`n${i}-nowWhen`} label="Measured" value={n.nowWhen} placeholder="Dec 25" onChange={(nowWhen) => setN({ nowWhen })} />
            </div>
          </>
        )}
      </Rows>
      <Panel title="How to read the numbers">
        <Field id="report-note" label="Anything that makes them fair to read. A line that starts with a hyphen becomes a list item." rows={4} value={c.numbersNote} onChange={(numbersNote) => set({ numbersNote })} />
      </Panel>

      <Rows title="Finished work" items={c.done} add={emptyItem} addLabel="Finished item" onChange={(done) => set({ done })}>
        {(item, setItem, i) => (
          <>
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_12rem]">
              <Field id={`d${i}-title`} label="What" value={item.title} onChange={(title) => setItem({ title })} />
              <div><label className={small}>Finished</label><DatePicker value={item.date} onChange={(date) => setItem({ date })} /></div>
            </div>
            <Field id={`d${i}-detail`} label="Details" value={item.detail} onChange={(detail) => setItem({ detail })} />
            <Field id={`d${i}-link`} label="Page to look at" type="url" placeholder="https://" value={item.link} onChange={(link) => setItem({ link })} />
          </>
        )}
      </Rows>
      {([['doing', 'Working on now', 'Item'], ['next', 'What comes next', 'Next step']] as const).map(([key, title, label]) => (
        <Rows key={key} title={title} items={c[key]} add={emptyItem} addLabel={label} onChange={(items) => set({ [key]: items })}>
          {(item, setItem, i) => (
            <>
              <Field id={`${key}${i}-title`} label="What" value={item.title} onChange={(v) => setItem({ title: v })} />
              <Field id={`${key}${i}-detail`} label="Details" value={item.detail} onChange={(detail) => setItem({ detail })} />
            </>
          )}
        </Rows>
      ))}
      <Rows title="Questions for the client" note="The client answers on the page. You get a notification, and the answer stands with the report." items={c.questions} add={() => emptyQuestion(`q${Date.now().toString(36)}`)} addLabel="Question" onChange={(questions) => set({ questions })}>
        {(q, setQ, i) => (
          <>
            <Field id={`q${i}-title`} label="About" value={q.title} onChange={(title) => setQ({ title })} />
            <Field id={`q${i}-detail`} label="Question" value={q.detail} onChange={(detail) => setQ({ detail })} />
            {q.answer && <p className="whitespace-pre-line border-l-2 border-emerald-600 pl-3 text-xs text-primary"><span className="block text-secondary">Answer</span>{q.answer}</p>}
          </>
        )}
      </Rows>
      <Panel title="Sources">
        <Field id="report-sources" label="Where the numbers come from, and when they were read" value={c.sources} onChange={(sources) => set({ sources })} />
      </Panel>
      <div className="flex flex-wrap items-center gap-2 pb-16">{actions}</div>
    </div>
  );
}
