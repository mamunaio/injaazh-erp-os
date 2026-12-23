'use client';

import { Figures, PageHeader, primaryButton, quietButton } from '@/components/ui/page';
import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { FileText, Plus, Search, Trash2, Edit, ArrowLeft } from 'lucide-react';
import { deleteInvoice } from '@/app/actions/invoiceActions';
import toast from 'react-hot-toast';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { format } from 'date-fns';

export default function InvoicesClient({ initialInvoices }: { initialInvoices: any[] }) {
  const { confirm } = useConfirm();
  const [invoices, setInvoices] = useState(initialInvoices || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const matchSearch = (inv.clientName?.toLowerCase() || '').includes(searchQuery.toLowerCase()) || 
                          (inv.invoiceNumber?.toLowerCase() || '').includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === 'All' || inv.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [invoices, searchQuery, statusFilter]);

  // Invoice Analytics
  const totalInvoiced = useMemo(() => invoices.reduce((sum, inv) => sum + (inv.total || 0), 0), [invoices]);
  const totalPaid = useMemo(() => invoices.filter(i => i.status === 'Paid').reduce((sum, inv) => sum + (inv.total || 0), 0), [invoices]);
  const totalPending = useMemo(() => invoices.filter(i => i.status === 'Sent' || i.status === 'Draft').reduce((sum, inv) => sum + (inv.total || 0), 0), [invoices]);
  const overdueCount = useMemo(() => invoices.filter(i => i.status === 'Overdue').length, [invoices]);

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({ 
      title: 'Delete Invoice',
      message: 'Are you sure you want to delete this invoice permanently?', 
      variant: 'danger',
      confirmText: 'Delete'
    });
    if (!isConfirmed) return;

    const res = await deleteInvoice(id);
    if (res.success) {
      toast.success('Invoice deleted successfully');
      setInvoices(invoices.filter(i => i._id !== id));
    } else {
      toast.error(res.error || 'Failed to delete');
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'Paid': return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/20';
      case 'Sent': return 'text-brand-ink bg-brand/10 border-brand/20';
      case 'Overdue': return 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/20';
      case 'Cancelled': return 'text-secondary bg-surface-raised border-line';
      default: return 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/20'; // Draft
    }
  };

  return (
    <div className="text-primary">
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        
        {/* Header */}
        <PageHeader title="Invoices" note="Send, track and download client invoices">
          <Link href="/finance" className={quietButton}><ArrowLeft className="h-4 w-4" /> Finance</Link>
          <Link href="/finance/invoices/create" className={primaryButton}><Plus className="h-4 w-4" /> New invoice</Link>
        </PageHeader>

        {/* ── KPI Summary Cards ─────────────────────────────────────────── */}
        <Figures
          items={[
            { label: 'Invoiced', value: `$${totalInvoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, note: `${invoices.length} invoices` },
            { label: 'Paid', value: `$${totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
            { label: 'Waiting for payment', value: `$${totalPending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
            { label: 'Overdue', value: overdueCount, tone: overdueCount ? 'bad' : undefined },
          ]}
        />

        {/* Filters */}
        <div className="bg-surface border border-line rounded-3xl p-3.5 shadow-sm flex flex-col md:flex-row gap-3 justify-between items-center">
          <div className="relative w-full md:w-80 group">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-brand-ink transition-colors" />
            <input 
              type="text" 
              placeholder="Search by client or invoice #..." 
              value={searchQuery} 
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-surface-raised border border-line text-primary text-xs rounded-xl pl-9 pr-3.5 py-2 focus:outline-none focus:border-brand transition-all placeholder:text-secondary" 
            />
          </div>
          
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            {['All', 'Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-heading font-bold transition-all whitespace-nowrap ${
                  statusFilter === status 
                    ? 'bg-brand/15 text-brand-ink border border-brand/30' 
                    : 'text-secondary hover:text-primary hover:bg-surface-raised'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Invoice List */}
        <div className="bg-surface border border-line rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-raised border-b border-line">
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Invoice #</th>
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Client</th>
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Issued / Due</th>
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap text-right">Total Amount</th>
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap text-center">Status</th>
                  <th className="px-5 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-surface-raised border border-line mb-3">
                        <FileText size={20} className="text-secondary" />
                      </div>
                      <p className="text-xs font-heading font-bold text-primary">No invoices found</p>
                      <p className="text-[13px] text-secondary mt-0.5">Adjust your search or create your first invoice.</p>
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                    <tr key={inv._id} className="hover:bg-surface-raised transition-colors group">
                      <td className="px-5 py-3.5">
                        <span className="font-heading font-bold tabular-nums text-brand-ink block">{inv.invoiceNumber}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-heading font-bold text-primary block">{inv.clientName}</span>
                        {inv.clientEmail && <span className="text-[13px] text-secondary">{inv.clientEmail}</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="text-xs text-primary block tabular-nums">{format(new Date(inv.issueDate || Date.now()), 'MMM d, yyyy')}</span>
                        <span className="text-[13px] text-secondary block mt-0.5">Due: {format(new Date(inv.dueDate || Date.now()), 'MMM d, yyyy')}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="font-heading font-bold tabular-nums text-primary block">
                          ${(inv.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[13px] font-heading font-bold border ${getStatusColor(inv.status)}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/finance/invoices/create?edit=${inv._id}`} className="p-1.5 text-secondary hover:text-brand-ink hover:bg-surface-raised rounded-xl transition-colors" title="Edit & Preview PDF">
                            <Edit size={14} />
                          </Link>
                          <button onClick={() => handleDelete(inv._id)} className="p-1.5 text-secondary hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors" title="Delete">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
