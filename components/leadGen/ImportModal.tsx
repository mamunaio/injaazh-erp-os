'use client';

import React, { useState } from 'react';
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import { useScrollLock } from '@/lib/useScrollLock';
import type { SkippedRow } from '@/lib/leadGen/prospectImport';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ImportModal({ isOpen, onClose, onSuccess }: ImportModalProps) {
  useScrollLock(isOpen);

  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<SkippedRow[]>([]);

  if (!isOpen) return null;

  const close = () => {
    setFile(null);
    setMessage(null);
    setError(null);
    setSkipped([]);
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setMessage(null);
      setSkipped([]);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setMessage(null);
    setSkipped([]);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/lead-gen/import-prospects', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to import spreadsheet file');
      }
      const left: SkippedRow[] = data.skipped || [];
      setMessage(`${data.count} ${data.count === 1 ? 'prospect' : 'prospects'} added.`);
      setSkipped(left);
      onSuccess();
      // With rows left out, the dialog stays open so the reasons can be read.
      if (!left.length) setTimeout(close, 1500);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div 
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md overscroll-contain"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-surface p-6 lg:p-8 shadow-2xl text-primary overscroll-contain">
        <button
          onClick={close}
          aria-label="Close"
          className="absolute right-5 top-5 text-secondary hover:text-slate-700 dark:hover:text-white p-1 rounded-lg transition"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 className="text-lg font-bold text-primary mb-2 flex items-center space-x-2.5">
          <FileSpreadsheet className="h-6 w-6 text-emerald-700 dark:text-emerald-300" />
          <span>Import Prospects from File</span>
        </h3>
        <p className="text-xs sm:text-sm text-secondary mb-5">
          Upload an .xlsx, .xls, or .csv file with &apos;Company&apos; and &apos;Business Email&apos; columns. For LinkedIn leads, use
          &apos;Contact Name&apos;, &apos;Company&apos; and &apos;LinkedIn URL&apos;; the email can be empty.
        </p>

        <div className="rounded-2xl border-2 border-dashed border-line bg-surface-raised p-7 text-center hover:border-brand/50 transition cursor-pointer">
          <input
            type="file"
            accept=".xlsx, .xls, .csv"
            onChange={handleFileChange}
            className="hidden"
            id="fileUploadInput"
          />
          <label htmlFor="fileUploadInput" className="cursor-pointer block">
            <Upload className="mx-auto h-9 w-9 text-brand-ink mb-2.5" />
            <span className="text-sm font-semibold text-primary block truncate">
              {file ? file.name : 'Click to select spreadsheet file'}
            </span>
            <p className="text-xs text-secondary mt-1">
              Supports .xlsx, .xls, and .csv formats
            </p>
          </label>
        </div>

        {message && (
          <div className="mt-4 flex items-center space-x-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 font-semibold">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {skipped.length > 0 && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-primary">
            <p className="font-semibold">
              {skipped.length} {skipped.length === 1 ? 'row was' : 'rows were'} left out
            </p>
            <ul className="mt-1.5 max-h-40 space-y-1 overflow-y-auto">
              {skipped.map((s) => (
                <li key={s.row}>
                  Row {s.row}{s.name && `, ${s.name}`}: {s.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center space-x-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 font-semibold">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex justify-end space-x-3.5 pt-4 border-t border-line">
          <button
            onClick={close}
            className="rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold text-secondary hover:text-primary transition"
          >
            {message ? 'Close' : 'Cancel'}
          </button>
          <button
            disabled={!file || uploading}
            onClick={handleUpload}
            className="rounded-xl bg-emerald-700 px-6 py-2.5 text-xs sm:text-sm font-bold text-white hover:opacity-95 disabled:opacity-50 transition shadow active:scale-95"
          >
            {uploading ? 'Importing...' : 'Upload & Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
