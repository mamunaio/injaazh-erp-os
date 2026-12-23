'use client';

import { AskCopilot, Figures, PageHeader, primaryButton } from '@/components/ui/page';
import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { FileCode2, Plus, Search, Trash2, Edit, ExternalLink, Send, Copy, Check, Clock, CheckCircle2, MessageSquare, Eye, Loader2, Layers } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { deleteRequirement, sendRequirementEmailAction } from '@/app/actions/requirementActions';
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
  { id: 'In Review', label: 'In Review' },
  { id: 'Approved', label: 'Approved' },
  { id: 'Changes Requested', label: 'Revisions' },
];

export default function RequirementsManagerClient({ 
  initialRequirements,
}: { 
  initialRequirements: any[]; 
  userRole?: string; 
}) {
  const { confirm } = useConfirm();
  const [requirements, setRequirements] = useState<any[]>(initialRequirements || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  // Filtered List
  const filteredRequirements = useMemo(() => {
    return requirements.filter((doc) => {
      const matchSearch =
        (doc.title?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.clientName?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.clientCompany?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.docNumber?.toLowerCase() || '').includes(searchQuery.toLowerCase());

      const matchStatus = statusFilter === 'All' || doc.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [requirements, searchQuery, statusFilter]);

  // Analytics Metrics
  const metrics = useMemo(() => {
    const totalCount = requirements.length;
    const approvedCount = requirements.filter((d) => d.status === 'Approved').length;
    const inReviewCount = requirements.filter((d) => ['Sent', 'In Review'].includes(d.status)).length;
    const revisionsCount = requirements.filter((d) => d.status === 'Changes Requested').length;

    return { totalCount, approvedCount, inReviewCount, revisionsCount };
  }, [requirements]);

  // Copy Link Handler (Canonical Title Slug Link)
  const handleCopyClientLink = (doc: any) => {
    if (typeof window !== 'undefined') {
      const identifier = doc.slug || doc.docNumber || doc._id;
      const url = `${window.location.origin}/requirements/${identifier}`;
      navigator.clipboard.writeText(url);
      setCopiedId(doc._id);
      toast.success('Client scope specification link copied!');
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // Send Email Action
  const handleSendEmail = async (doc: any) => {
    if (!doc.clientEmail) {
      toast.error('Client email is required. Please edit and add an email address.');
      return;
    }

    const isConfirmed = await confirm({
      title: 'Send Requirements Email',
      message: `Send Project Scope "${doc.title}" (${doc.docNumber}) to ${doc.clientEmail}?`,
      variant: 'primary',
      confirmText: 'Send Email',
    });
    if (!isConfirmed) return;

    setSendingEmailId(doc._id);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res = await sendRequirementEmailAction(doc._id, origin);
      if (res.success) {
        toast.success(res.message || 'Requirements emailed successfully');
        setRequirements(
          requirements.map((d) =>
            d._id === doc._id && d.status === 'Draft' ? { ...d, status: 'Sent' } : d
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
      title: 'Delete Requirements Document',
      message: 'Are you sure you want to delete this project specification? This action cannot be undone.',
      variant: 'danger',
      confirmText: 'Delete Permanently',
    });
    if (!isConfirmed) return;

    const res = await deleteRequirement(id);
    if (res.success) {
      toast.success('Requirement document deleted');
      setRequirements(requirements.filter((d) => d._id !== id));
    } else {
      toast.error(res.error || 'Failed to delete requirement document');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            <CheckCircle2 size={12} /> Approved
          </span>
        );
      case 'Changes Requested':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            <MessageSquare size={12} /> Revisions
          </span>
        );
      case 'In Review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand/10 text-brand-ink border border-brand/25">
            <Eye size={12} /> In Review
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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-500/10 text-secondary border border-slate-500/20">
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
        <PageHeader title="Requirements" note="Project scope documents and client sign-off">
          <AskCopilot prompt="Review my active project requirement documents, open scope revisions, and pending approvals" />
          <Link href="/requirements/create" className={primaryButton}><Plus className="h-4 w-4" /> New document</Link>
        </PageHeader>

        {/* ========================================================================= */}
        {/* HIGH-LEVEL REQUIREMENTS TELEMETRY SECTION (DASHBOARD 1:1 KPI CARDS) */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'Documents', value: metrics.totalCount, onClick: () => setStatusFilter('All'), active: statusFilter === 'All' },
            { label: 'Approved', value: metrics.approvedCount, onClick: () => setStatusFilter('Approved'), active: statusFilter === 'Approved' },
            { label: 'With the client', value: metrics.inReviewCount, onClick: () => setStatusFilter('In Review'), active: statusFilter === 'In Review' },
            { label: 'Changes requested', value: metrics.revisionsCount, tone: metrics.revisionsCount ? 'bad' : undefined, onClick: () => setStatusFilter('Changes Requested'), active: statusFilter === 'Changes Requested' },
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
              placeholder="Search specifications by title, client, or doc number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface-raised border border-line text-primary text-xs rounded-xl pl-9 pr-3.5 py-2.5 focus:outline-none focus:border-brand transition-all placeholder:text-secondary font-medium"
            />
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 w-full md:w-auto">
            {TABS.map((tab) => {
              const isActive = statusFilter === tab.id;
              const count = tab.id === 'All' 
                ? requirements.length 
                : requirements.filter((d) => d.status === tab.id).length;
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
        {/* REQUIREMENTS LIST TABLE CONTAINER */}
        {/* ========================================================================= */}
        <motion.div 
          variants={itemVariants}
          className="bg-surface rounded-2xl border border-line shadow-sm overflow-hidden"
        >
          {filteredRequirements.length === 0 ? (
            <div className="py-20 px-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-brand/10 text-brand-ink flex items-center justify-center mx-auto mb-4 border border-brand/20">
                <FileCode2 size={26} />
              </div>
              <h3 className="text-base font-heading font-bold text-primary mb-1">
                No Requirements Documents Found
              </h3>
              <p className="text-xs text-secondary max-w-sm mx-auto mb-6">
                {searchQuery || statusFilter !== 'All'
                  ? 'Try adjusting your search query or status filter.'
                  : 'Create your first project scope specification to share with prospective or active clients.'}
              </p>
              <Link
                href="/requirements/create"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold transition-all"
              >
                <Plus size={14} /> Create Requirement Doc
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-[13px] font-heading font-bold text-secondary bg-surface-raised">
                    <th className="py-3.5 px-5">Document &amp; Scope Title</th>
                    <th className="py-3.5 px-4">Client</th>
                    <th className="py-3.5 px-4">Modules &amp; Specs</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Activity</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {filteredRequirements.map((doc) => {
                    const totalFeatures = Array.isArray(doc.modules)
                      ? doc.modules.reduce((acc: number, m: any) => acc + (m.features?.length || 0), 0)
                      : 0;
                    const prerequisitesCount = Array.isArray(doc.clientPrerequisites) ? doc.clientPrerequisites.length : 0;

                    return (
                      <tr
                        key={doc._id}
                        className="hover:bg-brand/[0.02] dark:hover:bg-white/[0.02] transition-colors group"
                      >
                        {/* Title & Doc Number */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/20 text-brand-ink flex items-center justify-center shrink-0 transition-transform">
                              <FileCode2 size={18} />
                            </div>
                            <div>
                              <Link
                                href={`/requirements/${doc._id}/edit`}
                                className="font-heading font-bold text-sm text-primary hover:text-brand-ink transition-colors"
                              >
                                {doc.title}
                              </Link>
                              <div className="flex items-center gap-2 mt-0.5 text-[13px] text-secondary">
                                <span className="font-semibold text-secondary">{doc.docNumber}</span>
                                <span>•</span>
                                <span>{doc.version || 'v1.0'}</span>
                                <span>•</span>
                                <span>{format(new Date(doc.createdAt), 'MMM dd, yyyy')}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Client Info */}
                        <td className="py-4 px-4">
                          <div className="font-heading font-semibold text-primary">
                            {doc.clientName}
                          </div>
                          {doc.clientCompany && (
                            <div className="text-[13px] text-secondary">{doc.clientCompany}</div>
                          )}
                          {doc.clientEmail && (
                            <div className="text-[13px] text-secondary truncate max-w-[160px]">
                              {doc.clientEmail}
                            </div>
                          )}
                        </td>

                        {/* Modules & Specs */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-1.5 font-medium text-primary">
                            <Layers size={13} className="text-brand-ink" />
                            <span>{doc.modules?.length || 0} Modules</span>
                            <span className="text-secondary">•</span>
                            <span className="text-secondary text-[13px]">{totalFeatures} Specs</span>
                          </div>
                          {prerequisitesCount > 0 && (
                            <div className="text-[13px] text-secondary mt-0.5">
                              {prerequisitesCount} Client Prerequisites
                            </div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-4 px-4">
                          {getStatusBadge(doc.status)}
                        </td>

                        {/* Activity */}
                        <td className="py-4 px-4 text-secondary text-[13px]">
                          <div className="flex items-center gap-1.5">
                            <Eye size={12} className="text-secondary" />
                            <span className="tabular-nums">{doc.viewCount || 0} views</span>
                          </div>
                          {doc.status === 'Approved' && doc.clientSignoff?.approvedAt && (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium block mt-0.5">
                              Approved {format(new Date(doc.clientSignoff.approvedAt), 'MMM dd')}
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            
                            {/* Client Public Link */}
                            <Link
                              href={`/requirements/${doc.slug || doc.docNumber || doc._id}`}
                              target="_blank"
                              className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                              title="Open Client Public Scope View"
                            >
                              <ExternalLink size={15} />
                            </Link>

                            {/* Copy Link */}
                            <button
                              type="button"
                              onClick={() => handleCopyClientLink(doc)}
                              className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                              title="Copy Shareable Public Link"
                            >
                              {copiedId === doc._id ? (
                                <Check size={15} className="text-emerald-700 dark:text-emerald-300" />
                              ) : (
                                <Copy size={15} />
                              )}
                            </button>

                            {/* Email Requirements */}
                            <button
                              type="button"
                              onClick={() => handleSendEmail(doc)}
                              disabled={sendingEmailId === doc._id}
                              className="p-2 rounded-xl text-secondary hover:text-blue-500 hover:bg-blue-500/10 transition-colors disabled:opacity-50"
                              title="Send Specification Email to Client"
                            >
                              {sendingEmailId === doc._id ? (
                                <Loader2 size={15} className="animate-spin text-blue-700 dark:text-blue-300" />
                              ) : (
                                <Send size={15} />
                              )}
                            </button>

                            {/* Edit */}
                            <Link
                              href={`/requirements/${doc._id}/edit`}
                              className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand-ink/10 transition-colors"
                              title="Edit Requirement Document"
                            >
                              <Edit size={15} />
                            </Link>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => handleDelete(doc._id)}
                              className="p-2 rounded-xl text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                              title="Delete Requirement Document"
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

