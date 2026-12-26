'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Download, FileText, FolderOpen, Loader2, Paperclip, Plus, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { useScrollLock } from '@/lib/useScrollLock';
import { expenseDay } from '@/lib/dailyExpenses';
import { prepareReceipt } from '@/lib/receiptFile';
import { RECEIPT_ACCEPT, RECEIPT_RULES, fileSize, receiptUrl, type ExpenseReceipt } from '@/lib/receipts';

/** Receipts of daily expenses: choosing one, seeing which expense has one, and opening it. */

interface ExpenseWithReceipt {
  _id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  receipt?: ExpenseReceipt;
}

/** A new file for the expense, its receipt taken away, or nothing changed. Done when the expense is saved. */
export type ReceiptChange = { file: File } | 'remove' | null;

const isPdf = (type: string) => type === 'application/pdf';
const label = 'block text-[13px] font-heading font-bold text-secondary mb-1.5';

function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  useScrollLock(true);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex max-h-full w-full flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}>{children}</div>
    </div>,
    document.body
  );
}

/** The box to choose a file in. It checks the file and makes a photo smaller before it gives it on. */
function ReceiptPicker({ onFile, disabled }: { onFile: (file: File) => void; disabled?: boolean }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const busy = working || !!disabled;

  const take = async (file: File | undefined) => {
    if (!file || busy) return;
    setWorking(true);
    setError('');
    try {
      onFile(await prepareReceipt(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file cannot be used.');
    }
    setWorking(false);
  };
  const input = (e: React.ChangeEvent<HTMLInputElement>) => {
    void take(e.target.files?.[0]);
    // So that the same file can be chosen again.
    e.target.value = '';
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${over ? 'border-brand bg-brand/5' : 'border-line'}`}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {/* A phone has a camera to take the photo with. A computer has not, and drops files here instead. */}
          <button type="button" disabled={busy} onClick={() => camera.current?.click()} className="btn btn-soft hidden [@media(pointer:coarse)]:inline-flex"><Camera /> Take a photo</button>
          <button type="button" disabled={busy} onClick={() => files.current?.click()} className="btn btn-quiet">
            {working ? <Loader2 className="animate-spin" /> : <FolderOpen />} {working ? 'Preparing' : 'Choose a file'}
          </button>
        </div>
        <p className="text-[13px] text-secondary"><span className="[@media(pointer:coarse)]:hidden">Or drop it here. </span>{RECEIPT_RULES}</p>
        <input ref={camera} type="file" accept="image/*" capture="environment" onChange={input} className="hidden" aria-label="Photo of the receipt" />
        <input ref={files} type="file" accept={RECEIPT_ACCEPT} onChange={input} className="hidden" aria-label="Receipt file" />
      </div>
      {error && <p role="alert" className="mt-2 text-[13px] font-medium text-[var(--danger)]">{error}</p>}
    </div>
  );
}

/** One receipt as a line: a small picture, its name and size, and what can be done with it. */
function ReceiptLine({ picture, name, note, children }: { picture: string | null; name: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line p-2.5">
      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-surface-raised text-secondary">
        {/* eslint-disable-next-line @next/next/no-img-element -- private picture, must not go through the image cache */}
        {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : <FileText className="h-5 w-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-heading font-bold text-primary">{name}</p>
        <p className="text-[13px] text-secondary">{note}</p>
      </div>
      {children}
    </div>
  );
}

function ChosenFile({ file, note, onCancel, disabled }: { file: File; note: string; onCancel: () => void; disabled?: boolean }) {
  const picture = useMemo(() => (isPdf(file.type) ? null : URL.createObjectURL(file)), [file]);
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture)), [picture]);
  return (
    <ReceiptLine picture={picture} name={file.name} note={`${fileSize(file.size)}. ${note}`}>
      <button type="button" onClick={onCancel} disabled={disabled} aria-label="Take this file out" title="Take this file out" className="icon-btn"><X size={16} /></button>
    </ReceiptLine>
  );
}

/** The receipt in the form of an expense. */
export function ReceiptField({ receipt, change, onChange, expenseId, onOpen, disabled }: {
  receipt?: ExpenseReceipt;
  change: ReceiptChange;
  onChange: (change: ReceiptChange) => void;
  expenseId?: string;
  onOpen: () => void;
  disabled?: boolean;
}) {
  const [replacing, setReplacing] = useState(false);
  let content: React.ReactNode;
  if (change === 'remove') {
    content = (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line p-2.5 pl-4">
        <p className="text-[13px] text-secondary">The receipt is removed when you save.</p>
        <button type="button" onClick={() => onChange(null)} disabled={disabled} className="btn btn-sm btn-quiet shrink-0">Keep it</button>
      </div>
    );
  } else if (change) {
    content = <ChosenFile file={change.file} note={receipt ? 'Replaces the old one when you save.' : 'Not saved yet.'} onCancel={() => onChange(null)} disabled={disabled} />;
  } else if (receipt && expenseId && !replacing) {
    content = (
      <>
        <ReceiptLine picture={isPdf(receipt.type) ? null : receiptUrl(expenseId, receipt)} name={receipt.name} note={fileSize(receipt.size)}>
          <button type="button" onClick={() => onChange('remove')} disabled={disabled} aria-label="Remove the receipt" title="Remove the receipt" className="icon-btn icon-btn-danger"><Trash2 size={15} /></button>
        </ReceiptLine>
        <div className="mt-2 flex gap-2">
          {isPdf(receipt.type)
            ? <a href={receiptUrl(expenseId, receipt, true)} target="_blank" rel="noopener" className="btn btn-sm btn-quiet">Open</a>
            : <button type="button" onClick={onOpen} className="btn btn-sm btn-quiet">Open</button>}
          <button type="button" onClick={() => setReplacing(true)} disabled={disabled} className="btn btn-sm btn-quiet">Replace</button>
        </div>
      </>
    );
  } else {
    content = (
      <>
        <ReceiptPicker disabled={disabled} onFile={(file) => { setReplacing(false); onChange({ file }); }} />
        {receipt && <button type="button" onClick={() => setReplacing(false)} className="btn btn-sm btn-plain mt-1">Keep the old receipt</button>}
      </>
    );
  }
  return <div role="group" aria-label="Receipt"><span className={label}>Receipt</span>{content}</div>;
}

/** In a list: only expenses that really have a receipt show it. */
export function ReceiptButton({ expense, onOpen }: { expense: ExpenseWithReceipt; onOpen: () => void }) {
  if (!expense.receipt) return null;
  const look = 'inline-flex items-center gap-1 rounded-md bg-brand/10 px-1.5 py-0.5 font-bold text-brand-ink hover:bg-brand/20 transition-colors';
  const name = `Open the receipt of ${expense.description || 'this expense'}`;
  // The whole row opens the expense, so the press must not reach it.
  return isPdf(expense.receipt.type) ? (
    <a href={receiptUrl(expense._id, expense.receipt, true)} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} aria-label={name} className={look}><Paperclip size={12} /> Receipt</a>
  ) : (
    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} aria-label={name} className={`${look} cursor-pointer`}><Paperclip size={12} /> Receipt</button>
  );
}

/** The photo of a receipt, as big as the screen allows. A PDF opens in the browser's own viewer instead. */
export function ReceiptViewer({ expense, onClose, onChange }: { expense: ExpenseWithReceipt; onClose: () => void; onChange?: () => void }) {
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  const [big, setBig] = useState(false);
  if (!expense.receipt) return null;
  const src = receiptUrl(expense._id, expense.receipt);
  return (
    <Dialog title={`Receipt of ${expense.description || 'this expense'}`} onClose={onClose} wide>
      <div className="flex items-center gap-3 border-b border-line p-3 pl-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-heading font-extrabold text-primary">{expense.description}</p>
          <p className="truncate text-[13px] text-secondary">{expense.receipt.name}, {fileSize(expense.receipt.size)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="icon-btn icon-btn-boxed"><X size={16} /></button>
      </div>
      <div className="custom-scrollbar relative grid min-h-[240px] flex-1 [place-items:safe_center] overflow-auto bg-surface-raised">
        {state === 'loading' && <Loader2 className="absolute h-6 w-6 animate-spin text-secondary" />}
        {state === 'failed' ? (
          <p role="alert" className="p-6 text-center text-sm text-primary">This receipt could not be loaded.</p>
        ) : (
          <button type="button" onClick={() => setBig(!big)} aria-label={big ? 'Make it fit' : 'Make it bigger'} className={big ? 'cursor-zoom-out' : 'cursor-zoom-in'}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private picture, must not go through the image cache */}
            <img src={src} alt={`Receipt of ${expense.description}`} onLoad={() => setState('shown')} onError={() => setState('failed')} className={big ? 'max-w-none' : 'max-h-[70vh] max-w-full object-contain'} />
          </button>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line p-3">
        {onChange && <button type="button" onClick={onChange} className="btn btn-quiet">Replace or remove</button>}
        <a href={src} download className="btn btn-primary"><Download /> Download</a>
      </div>
    </Dialog>
  );
}

const LISTED = 30;

/** Starts from the receipt: choose it, then say which expense it belongs to. That expense opens with it, ready to save. */
export function UploadReceiptDialog({ expenses, formatCurrency, onClose, onPick }: {
  expenses: ExpenseWithReceipt[];
  formatCurrency: (amount: number) => string;
  onClose: () => void;
  onPick: (file: File, expense: ExpenseWithReceipt | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [search, setSearch] = useState('');
  const found = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => !q || `${e.description} ${e.category} ${e.amount}`.toLowerCase().includes(q))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, search]);

  return (
    <Dialog title="Upload receipt" onClose={onClose}>
      <div className="flex items-center gap-3 border-b border-line p-5">
        <div className="grid h-9 w-9 place-items-center rounded-2xl border border-brand/20 bg-brand/10 text-brand-ink"><UploadCloud size={16} /></div>
        <h2 className="flex-1 text-base font-heading font-extrabold tracking-tight text-primary">Upload receipt</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="icon-btn icon-btn-boxed"><X size={14} /></button>
      </div>
      <div className="custom-scrollbar space-y-4 overflow-y-auto p-5">
        {!file ? (
          <ReceiptPicker onFile={setFile} />
        ) : (
          <>
            <ChosenFile file={file} note="Not saved yet." onCancel={() => setFile(null)} />
            <div>
              <span className={label}>Which expense is it for?</span>
              <button type="button" onClick={() => onPick(file, null)} className="btn btn-primary w-full"><Plus /> A new expense</button>
            </div>
            {expenses.length > 0 && (
              <div>
                <label className={label} htmlFor="receipt-expense-search">Or one that is saved already</label>
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                  <input id="receipt-expense-search" type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or amount" className="control pl-9" />
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {found.slice(0, LISTED).map((e) => (
                    <li key={e._id}>
                      <button type="button" onClick={() => onPick(file, e)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-surface-raised">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-heading font-bold text-primary">{e.description || e.category}</span>
                          <span className="block text-[13px] text-secondary">
                            {new Date(`${expenseDay(e.date)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                            {e.receipt && ', has a receipt'}
                          </span>
                        </span>
                        <span className="text-[13px] font-bold tabular-nums text-primary">{formatCurrency(e.amount)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {found.length === 0 && <p className="mt-3 text-[13px] text-secondary">No expense found.</p>}
                {found.length > LISTED && <p className="mt-2 text-[13px] text-secondary">The newest {LISTED} are shown. Search for an older one.</p>}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
