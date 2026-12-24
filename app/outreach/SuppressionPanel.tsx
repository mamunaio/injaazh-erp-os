'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { Ban, Loader2, Plus, Search, ShieldOff, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { addSuppressionEntries, getSuppressionList, removeSuppressionEntry } from '@/app/actions/outreachActions';
import { useUser } from '@/components/layout/UserContext';

const REASON_STYLE: Record<string, string> = {
  unsubscribed: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  bounced: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  complaint: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  manual: 'bg-surface-raised text-secondary',
};

export default function SuppressionPanel({ onChanged }: { onChanged: () => void }) {
  const { user } = useUser();
  const canWrite = user?.role !== 'viewer';
  const canRemove = user?.role === 'admin' || user?.role === 'owner';

  const { confirm } = useConfirm();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async (term = '') => {
    setLoading(true);
    const res: any = await getSuppressionList(term);
    if (res.success) {
      setRows(res.data.rows);
      setTotal(res.data.total);
    } else {
      toast.error(res.error || 'Failed to load');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 250);
    return () => clearTimeout(t);
  }, [search, load]);

  const handleAdd = async () => {
    setSaving(true);
    const res: any = await addSuppressionEntries(input, note);
    setSaving(false);
    if (res.success) {
      toast.success(res.message);
      setInput('');
      setNote('');
      load(search);
      onChanged();
    } else {
      toast.error(res.error);
    }
  };

  const handleRemove = async (email: string) => {
    if (!(await confirm({ title: 'Allow emails again?', message: `${email} can get emails from your campaigns again.`, confirmText: 'Allow' }))) return;
    setRemoving(email);
    const res: any = await removeSuppressionEntry(email);
    setRemoving(null);
    if (res.success) {
      toast.success(res.message);
      load(search);
      onChanged();
    } else {
      toast.error(res.error);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 p-5 rounded-2xl bg-surface border border-line">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-heading font-bold flex items-center gap-2">
              <Ban size={15} className="text-rose-700 dark:text-rose-300" /> Suppression list
            </h2>
            <p className="text-[13px] text-secondary mt-0.5">
              {total} address{total === 1 ? '' : 'es'} that no campaign or Quick Send will ever email.
            </p>
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email"
              className="control pl-8 w-56"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="animate-spin text-secondary" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-secondary">
            <ShieldOff className="mx-auto mb-2 text-secondary" />
            {search ? 'No matching address.' : 'Nobody is suppressed yet. Unsubscribes and hard bounces are added automatically.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-secondary border-b border-line">
                  <th className="py-2 pr-3 font-semibold">Email</th>
                  <th className="py-2 pr-3 font-semibold">Reason</th>
                  <th className="py-2 pr-3 font-semibold">Note</th>
                  <th className="py-2 pr-3 font-semibold">Added</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const removable = canRemove && (r.reason === 'manual' || r.reason === 'bounced');
                  return (
                    <tr key={r.email} className="border-b border-line">
                      <td className="py-2 pr-3 font-mono">{r.email}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[13px] font-semibold ${REASON_STYLE[r.reason] || REASON_STYLE.manual}`}>
                          {r.reason}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-secondary max-w-[200px] truncate">{r.note || '—'}</td>
                      <td className="py-2 pr-3 text-secondary whitespace-nowrap">
                        {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-2 text-right">
                        {removable && (
                          <button
                            type="button"
                            onClick={() => handleRemove(r.email)}
                            disabled={removing === r.email}
                            className="icon-btn icon-btn-danger"
                            title="Remove from list"
                            aria-label={`Remove ${r.email}`}
                          >
                            {removing === r.email ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="p-5 rounded-2xl bg-surface border border-line h-fit">
        <h2 className="text-sm font-heading font-bold flex items-center gap-2">
          <Plus size={15} className="text-brand-ink" /> Add addresses
        </h2>
        <p className="text-[13px] text-secondary mt-0.5 mb-3">
          One per line or separated by commas. Anything already queued for them is stopped.
        </p>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={6}
          disabled={!canWrite}
          placeholder={'someone@company.com\nother@domain.com'}
          className="control font-mono"
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={!canWrite}
          placeholder="Note (optional), e.g. asked by phone"
          className="control mt-2"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!canWrite || saving || !input.trim()}
          className="btn btn-danger mt-3 w-full"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
          Suppress
        </button>
        <p className="text-[13px] text-secondary mt-3">
          Unsubscribes and complaints are permanent. Admins can remove manual entries and bounces.
        </p>
      </div>
    </div>
  );
}
