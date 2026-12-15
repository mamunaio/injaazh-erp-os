'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Loader2, Plus, Search, ShieldOff, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { addSuppressionEntries, getSuppressionList, removeSuppressionEntry } from '@/app/actions/outreachActions';
import { useUser } from '@/components/layout/UserContext';

const REASON_STYLE: Record<string, string> = {
  unsubscribed: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  bounced: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  complaint: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  manual: 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300',
};

export default function SuppressionPanel({ onChanged }: { onChanged: () => void }) {
  const { user } = useUser();
  const canWrite = user?.role !== 'viewer';
  const canRemove = user?.role === 'admin' || user?.role === 'owner';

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
    if (!window.confirm(`Allow emails to ${email} again?`)) return;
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
      <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-heading font-bold flex items-center gap-2">
              <Ban size={15} className="text-rose-500" /> Suppression list
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {total} address{total === 1 ? '' : 'es'} that no campaign or Quick Send will ever email.
            </p>
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email"
              className="h-9 pl-8 pr-3 w-56 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs focus:outline-none focus:border-[#6324FC]"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="animate-spin text-slate-400" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            <ShieldOff className="mx-auto mb-2 text-slate-400" />
            {search ? 'No matching address.' : 'Nobody is suppressed yet. Unsubscribes and hard bounces are added automatically.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-black/5 dark:border-white/10">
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
                    <tr key={r.email} className="border-b border-black/5 dark:border-white/5">
                      <td className="py-2 pr-3 font-mono">{r.email}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${REASON_STYLE[r.reason] || REASON_STYLE.manual}`}>
                          {r.reason}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-slate-500 max-w-[200px] truncate">{r.note || '—'}</td>
                      <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">
                        {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-2 text-right">
                        {removable && (
                          <button
                            type="button"
                            onClick={() => handleRemove(r.email)}
                            disabled={removing === r.email}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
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

      <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/10 h-fit">
        <h2 className="text-sm font-heading font-bold flex items-center gap-2">
          <Plus size={15} className="text-[#6324FC]" /> Add addresses
        </h2>
        <p className="text-[11px] text-slate-500 mt-0.5 mb-3">
          One per line or separated by commas. Anything already queued for them is stopped.
        </p>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={6}
          disabled={!canWrite}
          placeholder={'someone@company.com\nother@domain.com'}
          className="w-full p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs font-mono focus:outline-none focus:border-[#6324FC]"
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={!canWrite}
          placeholder="Note (optional), e.g. asked by phone"
          className="mt-2 w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs focus:outline-none focus:border-[#6324FC]"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!canWrite || saving || !input.trim()}
          className="mt-3 w-full h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
          Suppress
        </button>
        <p className="text-[11px] text-slate-500 mt-3">
          Unsubscribes and complaints are permanent. Admins can remove manual entries and bounces.
        </p>
      </div>
    </div>
  );
}
