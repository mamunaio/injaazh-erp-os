'use client';

import { AskCopilot, Figures, PageHeader, primaryButton } from '@/components/ui/page';
import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { FileText, Plus, Search, Trash2, Edit, ExternalLink, Send, Copy, Check, Clock, CheckCircle2, XCircle, Eye, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { deleteProposal, sendProposalEmailAction } from '@/app/actions/proposalActions';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 350, damping: 26 } }
};

const TABS = [
  { id: 'All', label: 'All' },
  { id: 'Draft', label: 'Draft' },
  { id: 'Sent', label: 'Sent' },
  { id: 'Viewed', label: 'Viewed' },
  { id: 'Accepted', label: 'Accepted' },
  { id: 'Declined', label: 'Declined' },
];

export default function ProposalsManagerClient({ 
  initialProposals,
}: { 
  initialProposals: any[]; 
  userRole?: string; 
}) {
  const { confirm } = useConfirm();
  const [proposals, setProposals] = useState<any[]>(initialProposals || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  // Filtered List
  const filteredProposals = useMemo(() => {
    return proposals.filter((p) => {
      const matchSearch =
        (p.title?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (p.clientName?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (p.clientCompany?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (p.proposalNumber?.toLowerCase() || '').includes(searchQuery.toLowerCase());

      const matchStatus = statusFilter === 'All' || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [proposals, searchQuery, statusFilter]);

  // Analytics Metrics
  const metrics = useMemo(() => {
    const totalCount = proposals.length;
    const totalValue = proposals.reduce((acc, p) => acc + (p.total || 0), 0);
    const acceptedList = proposals.filter((p) => p.status === 'Accepted');
    const acceptedCount = acceptedList.length;
    const acceptedValue = acceptedList.reduce((acc, p) => acc + (p.total || 0), 0);
    const pendingCount = proposals.filter((p) => ['Draft', 'Sent', 'Viewed'].includes(p.status)).length;
    const winRate = totalCount > 0 ? Math.round((acceptedCount / totalCount) * 100) : 0;

    return { totalCount, totalValue, acceptedCount, acceptedValue, pendingCount, winRate };
  }, [proposals]);

  // Copy Link Handler (Canonical Title Slug Link)
  const handleCopyClientLink = (proposal: any) => {
    if (typeof window !== 'undefined') {
      const identifier = proposal.slug || proposal.proposalNumber || proposal._id;
      const url = `${window.location.origin}/proposal/${identifier}`;
      navigator.clipboard.writeText(url);
      setCopiedId(proposal._id);
      toast.success('Client proposal link copied!');
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // Send Email Action
  const handleSendEmail = async (proposal: any) => {
    if (!proposal.clientEmail) {
      toast.error('Client email is required. Please edit and add an email address.');
      return;
    }

    const isConfirmed = await confirm({
      title: 'Send Proposal Email',
      message: `Send proposal "${proposal.title}" directly to ${proposal.clientEmail}?`,
      variant: 'primary',
      confirmText: 'Send Email',
    });
    if (!isConfirmed) return;

    setSendingEmailId(proposal._id);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res = await sendProposalEmailAction(proposal._id, origin);
      if (res.success) {
        toast.success(res.message || 'Proposal emailed successfully');
        setProposals(
          proposals.map((p) =>
            p._id === proposal._id && p.status === 'Draft' ? { ...p, status: 'Sent' } : p
          )
        );
      } else {
        toast.error(res.error || 'Failed to send email');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error sending email');
    } finally {
      setSendingEmailId(null);
    }
  };

  // Delete Action
  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Proposal',
      message: 'Are you sure you want to delete this proposal? This action cannot be undone.',
      variant: 'danger',
      confirmText: 'Delete Permanently',
    });
    if (!isConfirmed) return;

    const res = await deleteProposal(id);
    if (res.success) {
      toast.success('Proposal deleted');
      setProposals(proposals.filter((p) => p._id !== id));
    } else {
      toast.error(res.error || 'Failed to delete proposal');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Accepted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            <CheckCircle2 size={12} /> Accepted
          </span>
        );
      case 'Declined':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
            <XCircle size={12} /> Declined
          </span>
        );
      case 'Viewed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand/10 text-brand-ink border border-brand/25">
            <Eye size={12} /> Viewed
          </span>
        );
      case 'Sent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
            <Send size={12} /> Sent
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            <Clock size={12} /> Draft
          </span>
        );
    }
  };


  return (
    <div className="text-primary">


      <motion.div 
        variants={containerVariants} 
        initial="hidden" 
        animate="show" 
        className="mx-auto w-full max-w-[1600px] space-y-5"
      >
        
        {/* ========================================================================= */}
        {/* EXECUTIVE HEADER & LIVE TELEMETRY BAR (Standardized to Match Dashboard) */}
        {/* ========================================================================= */}
        <PageHeader title="Proposals" note="Write, send and follow client proposals">
          <AskCopilot prompt="Review my client proposals pipeline, win rate, and pending client agreements" />
          <Link href="/proposals/create" className={primaryButton}><Plus className="h-4 w-4" /> New proposal</Link>
        </PageHeader>

        {/* ========================================================================= */}
        {/* HIGH-LEVEL PROPOSALS TELEMETRY SECTION (DASHBOARD 1:1 KPI CARDS) */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'Proposals', value: metrics.totalCount, note: `$${metrics.totalValue.toLocaleString()} in total`, onClick: () => setStatusFilter('All'), active: statusFilter === 'All' },
            { label: 'Accepted', value: metrics.acceptedCount, note: `$${metrics.acceptedValue.toLocaleString()} won`, onClick: () => setStatusFilter('Accepted'), active: statusFilter === 'Accepted' },
            { label: 'Waiting for an answer', value: metrics.pendingCount, onClick: () => setStatusFilter('Viewed'), active: statusFilter === 'Viewed' },
            { label: 'Win rate', value: `${metrics.winRate}%`, note: `${metrics.acceptedCount} of ${metrics.totalCount}` },
          ]}
        />

        {/* ========================================================================= */}
        {/* FILTER & SEARCH CONTROL BAR */}
        {/* ========================================================================= */}
        <motion.div 
          variants={itemVariants}
          className="bg-surface border border-line rounded-2xl p-3.5 shadow-sm flex flex-col md:flex-row gap-3 justify-between items-center"
        >
          {/* Search Box */}
          <div className="relative flex-1 w-full md:w-auto group">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-brand-ink transition-colors" />
            <input
              type="text"
              placeholder="Search proposals by title, client, or number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface-raised border border-line text-primary text-xs rounded-xl pl-9 pr-3.5 py-2.5 focus:outline-none focus:border-brand transition-all placeholder:text-secondary font-medium"
            />
          </div>

          {/* Status Tabs with Count Badges */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 w-full md:w-auto">
            {TABS.map((tab) => {
              const isActive = statusFilter === tab.id;
              const count = tab.id === 'All' 
                ? proposals.length 
                : proposals.filter((p) => p.status === tab.id).length;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-heading font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-brand text-white '
                      : 'text-secondary hover:text-primary hover:bg-surface-raised border border-transparent'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
                  }`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* ========================================================================= */}
        {/* PROPOSALS LIST TABLE CONTAINER */}
        {/* ========================================================================= */}
        <motion.div 
          variants={itemVariants}
          className="bg-surface rounded-2xl border border-line shadow-sm overflow-hidden"
        >
          {filteredProposals.length === 0 ? (
            <div className="py-20 px-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-brand/10 text-brand-ink flex items-center justify-center mx-auto mb-4 border border-brand/20">
                <FileText size={26} />
              </div>
              <h3 className="text-base font-heading font-bold text-primary mb-1">
                No Proposals Found
              </h3>
              <p className="text-xs text-secondary max-w-sm mx-auto mb-6">
                {searchQuery || statusFilter !== 'All'
                  ? 'Try adjusting your search criteria or filter to see more proposals.'
                  : 'Create your first project proposal and share it seamlessly with clients.'}
              </p>
              <Link
                href="/proposals/create"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold transition-all"
              >
                <Plus size={14} /> Create Proposal
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-[13px] font-heading font-bold text-secondary bg-surface-raised">
                    <th className="py-3.5 px-5">Proposal</th>
                    <th className="py-3.5 px-4">Client</th>
                    <th className="py-3.5 px-4">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Activity</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {filteredProposals.map((proposal) => {
                    const currency = proposal.currency || '$';
                    return (
                      <tr
                        key={proposal._id}
                        className="hover:bg-brand/[0.02] dark:hover:bg-white/[0.02] transition-colors group"
                      >
                        {/* Proposal Info */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/20 text-brand-ink flex items-center justify-center shrink-0 transition-transform">
                              <FileText size={18} />
                            </div>
                            <div>
                              <Link
                                href={`/proposals/${proposal._id}/edit`}
                                className="font-heading font-bold text-sm text-primary hover:text-brand-ink transition-colors"
                              >
                                {proposal.title}
                              </Link>
                              <div className="flex items-center gap-2 mt-0.5 text-[13px] text-secondary">
                                <span className="font-semibold text-secondary">{proposal.proposalNumber}</span>
                                <span>•</span>
                                <span>Issued {format(new Date(proposal.issueDate), 'MMM dd, yyyy')}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Client Info */}
                        <td className="py-4 px-4">
                          <div className="font-heading font-semibold text-primary">
                            {proposal.clientName}
                          </div>
                          {proposal.clientCompany && (
                            <div className="text-[13px] text-secondary">{proposal.clientCompany}</div>
                          )}
                          {proposal.clientEmail && (
                            <div className="text-[13px] text-secondary truncate max-w-[160px]">
                              {proposal.clientEmail}
                            </div>
                          )}
                        </td>

                        {/* Financial Value */}
                        <td className="py-4 px-4 tabular-nums font-extrabold text-primary">
                          {currency}{Number(proposal.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>

                        {/* Status */}
                        <td className="py-4 px-4">
                          {getStatusBadge(proposal.status)}
                        </td>

                        {/* Activity */}
                        <td className="py-4 px-4 text-secondary text-[13px]">
                          <div className="flex items-center gap-1.5">
                            <Eye size={12} className="text-secondary" />
                            <span className="tabular-nums">{proposal.viewCount || 0} views</span>
                          </div>
                          {proposal.status === 'Accepted' && proposal.clientSignature?.signedAt && (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium block mt-0.5">
                              Signed {format(new Date(proposal.clientSignature.signedAt), 'MMM dd')}
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            
                            {/* Client Public Link */}
                            <Link
                              href={`/proposal/${proposal.slug || proposal.proposalNumber || proposal._id}`}
                              target="_blank"
                              className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                              title="Open Client View"
                            >
                              <ExternalLink size={15} />
                            </Link>

                            {/* Copy Link */}
                            <button
                              type="button"
                              onClick={() => handleCopyClientLink(proposal)}
                              className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                              title="Copy Client Proposal Link"
                            >
                              {copiedId === proposal._id ? (
                                <Check size={15} className="text-emerald-700 dark:text-emerald-300" />
                              ) : (
                                <Copy size={15} />
                              )}
                            </button>

                            {/* Email Proposal */}
                            <button
                              type="button"
                              onClick={() => handleSendEmail(proposal)}
                              disabled={sendingEmailId === proposal._id}
                              className="p-2 rounded-xl text-secondary hover:text-blue-500 hover:bg-blue-500/10 transition-colors disabled:opacity-50"
                              title="Send Proposal Email to Client"
                            >
                              {sendingEmailId === proposal._id ? (
                                <Loader2 size={15} className="animate-spin text-blue-700 dark:text-blue-300" />
                              ) : (
                                <Send size={15} />
                              )}
                            </button>

                            {/* Edit */}
                            <Link
                              href={`/proposals/${proposal._id}/edit`}
                              className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand-ink/10 transition-colors"
                              title="Edit Proposal"
                            >
                              <Edit size={15} />
                            </Link>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => handleDelete(proposal._id)}
                              className="p-2 rounded-xl text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                              title="Delete Proposal"
                            >
                              <Trash2 size={15} />
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>

      </motion.div>
    </div>
  );
}
