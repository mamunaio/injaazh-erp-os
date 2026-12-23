'use client';

import { AskCopilot, Figures, PageHeader, primaryButton, quietButton } from '@/components/ui/page';
import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { TrendingUp, Plus, Search, Trash2, Edit2, ExternalLink, Copy, Check, AlertCircle, Globe, Gauge, CheckSquare, RefreshCw, Eye, Loader2, MapPin, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { 
  createSeoProject, 
  updateSeoProject, 
  deleteSeoProject, 
  auditSeoProject, 
  seedHectorRiveraProject 
} from '@/app/actions/seoActions';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import CustomSelect, { CustomSelectOption } from '@/components/ui/CustomSelect';

const PROJECT_STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Active', label: 'Active Retainer', color: '#1A9A6C' },
  { value: 'Paused', label: 'Paused', color: '#BF7A10' },
  { value: 'Completed', label: 'Completed', color: '#0E8A8F' },
];

const PROJECT_CADENCE_OPTIONS: CustomSelectOption[] = [
  { value: 'Weekly', label: 'Weekly Sprint' },
  { value: 'Bi-weekly', label: 'Bi-weekly Sprint' },
  { value: 'Monthly', label: 'Monthly Retainer' },
];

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
  { id: 'All', label: 'All Projects' },
  { id: 'Active', label: 'Active' },
  { id: 'Paused', label: 'Paused' },
  { id: 'Completed', label: 'Completed' },
];

export default function SeoManagerClient({ 
  initialProjects,
}: { 
  initialProjects: any[]; 
  userRole?: string; 
}) {
  const { confirm } = useConfirm();
  const [projects, setProjects] = useState<any[]>(initialProjects || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [auditingId, setAuditingId] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  // Active Dropdown Menu
  const [, setOpenActionMenuId] = useState<string | null>(null);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    clientName: '',
    clientCompany: '',
    clientEmail: '',
    url: '',
    status: 'Active',
    cadence: 'Weekly',
    targetLocation: 'New Jersey, US',
    weeklyNotes: '',
    docNumber: '',
  });

  // Close open dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.action-menu-container')) {
        setOpenActionMenuId(null);
      }
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  // Filtered List
  const filteredProjects = useMemo(() => {
    return projects.filter((doc) => {
      const matchSearch =
        (doc.clientName?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.clientCompany?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.url?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (doc.docNumber?.toLowerCase() || '').includes(searchQuery.toLowerCase());

      const matchStatus = statusFilter === 'All' || doc.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [projects, searchQuery, statusFilter]);

  // Overall Analytics Across All SEO Trackers
  const metrics = useMemo(() => {
    const totalProjects = projects.length;
    let totalTasks = 0;
    let verifiedTasks = 0;
    let pendingApprovalTasks = 0;
    let totalReports = 0;

    projects.forEach((p) => {
      if (Array.isArray(p.tasks)) {
        totalTasks += p.tasks.length;
        verifiedTasks += p.tasks.filter((t: any) => t.status === 'Verified').length;
        pendingApprovalTasks += p.tasks.filter((t: any) => t.status === 'Needs Approval').length;
      }
      if (Array.isArray(p.reports)) {
        totalReports += p.reports.length;
      }
    });

    const activeCount = projects.filter((p) => p.status === 'Active').length;

    return { totalProjects, activeCount, totalTasks, verifiedTasks, pendingApprovalTasks, totalReports };
  }, [projects]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    const year = new Date().getFullYear();
    const count = projects.length + 1;
    setFormData({
      clientName: '',
      clientCompany: '',
      clientEmail: '',
      url: '',
      status: 'Active',
      cadence: 'Weekly',
      targetLocation: 'New Jersey, US',
      weeklyNotes: '',
      docNumber: `SEO-${year}-${String(count).padStart(3, '0')}`,
    });
    setIsCreateModalOpen(true);
  };

  // Submit Create Project
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientName.trim()) {
      toast.error('Client name is required');
      return;
    }
    if (!formData.url.trim()) {
      toast.error('Website URL is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createSeoProject(formData);
      if (res.success && res.data) {
        toast.success(res.message || 'SEO Project created successfully!');
        setProjects((prev) => [res.data, ...prev]);
        setIsCreateModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to create project');
      }
    } catch {
      toast.error('An unexpected error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEditModal = (project: any) => {
    setEditingProject(project);
    setFormData({
      clientName: project.clientName || '',
      clientCompany: project.clientCompany || '',
      clientEmail: project.clientEmail || '',
      url: project.url || '',
      status: project.status || 'Active',
      cadence: project.cadence || 'Weekly',
      targetLocation: project.targetLocation || 'New Jersey, US',
      weeklyNotes: project.weeklyNotes || '',
      docNumber: project.docNumber || '',
    });
    setOpenActionMenuId(null);
    setIsEditModalOpen(true);
  };

  // Submit Edit Project
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;

    if (!formData.clientName.trim()) {
      toast.error('Client name is required');
      return;
    }
    if (!formData.url.trim()) {
      toast.error('Website URL is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateSeoProject(editingProject._id, formData);
      if (res.success && res.data) {
        toast.success(res.message || 'Project updated successfully!');
        setProjects((prev) =>
          prev.map((p) => (p._id === editingProject._id ? res.data : p))
        );
        setIsEditModalOpen(false);
        setEditingProject(null);
      } else {
        toast.error(res.error || 'Failed to update project');
      }
    } catch {
      toast.error('Failed to update project');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Project with Confirmation
  const handleDeleteProject = async (project: any) => {
    setOpenActionMenuId(null);

    const isConfirmed = await confirm({
      title: 'Delete SEO Project?',
      message: `Are you sure you want to delete "${project.clientName}" (${project.docNumber || 'SEO Project'})? All associated task matrices and reports will be archived safely.`,
      danger: true,
      confirmText: 'Delete Project',
    });

    if (!isConfirmed) return;

    try {
      const res = await deleteSeoProject(project._id);
      if (res.success) {
        toast.success(res.message || 'SEO Project deleted');
        setProjects((prev) => prev.filter((p) => p._id !== project._id));
      } else {
        toast.error(res.error || 'Failed to delete project');
      }
    } catch {
      toast.error('Failed to delete project');
    }
  };

  // Copy Client Report Link
  const handleCopyClientLink = (doc: any) => {
    if (typeof window !== 'undefined') {
      const identifier = doc.slug || doc.docNumber || doc._id;
      const url = `${window.location.origin}/seo/${identifier}`;
      navigator.clipboard.writeText(url);
      setCopiedId(doc._id);
      toast.success('Client weekly SEO report link copied!');
      setTimeout(() => setCopiedId(null), 2000);
      setOpenActionMenuId(null);
    }
  };

  // Run Google PageSpeed API Audit Live
  const handleRunAudit = async (projectId: string) => {
    setAuditingId(projectId);
    setOpenActionMenuId(null);
    try {
      const res = await auditSeoProject(projectId);
      if (res.success && res.data) {
        toast.success(res.message || 'Live Google PageSpeed audit completed!');
        setProjects((prev) =>
          prev.map((p) => (p._id === projectId ? { ...p, ...res.data } : p))
        );
      } else {
        toast.error(res.error || 'Failed to complete audit');
      }
    } catch {
      toast.error('Audit failed. Please try again.');
    } finally {
      setAuditingId(null);
    }
  };

  // Seed / Reset Hector Rivera Excel Data
  const handleSeedHectorData = async () => {
    const isConfirmed = await confirm({
      title: 'Reset Hector Rivera Photography Tracker',
      message: 'This will seed or reset the complete 24-task matrix, GSC, GBP, and Lighthouse benchmarks from your Excel sheet.',
      variant: 'primary',
      confirmText: 'Seed Excel Data',
    });

    if (!isConfirmed) return;

    setIsSeeding(true);
    try {
      const res = await seedHectorRiveraProject();
      if (res.success && res.data) {
        toast.success('Hector Rivera Photography SEO Tracker seeded successfully!');
        setProjects((prev) => {
          const index = prev.findIndex((p) => p.slug === 'hector-rivera-photography');
          if (index >= 0) {
            const updated = [...prev];
            updated[index] = res.data;
            return updated;
          }
          return [res.data, ...prev];
        });
      } else {
        toast.error(res.error || 'Failed to seed project');
      }
    } catch {
      toast.error('Network error. Failed to seed.');
    } finally {
      setIsSeeding(false);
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
        {/* EXECUTIVE HEADER & LIVE TELEMETRY BAR (Matching Main Dashboard) */}
        {/* ========================================================================= */}
        <PageHeader title="SEO and reporting" note="Client SEO work, keywords and weekly reports">
          <button type="button" onClick={handleSeedHectorData} disabled={isSeeding} title="Sync or reset the Hector Rivera Photography tracker from Excel" className={quietButton}>
            <RefreshCw className={`h-4 w-4 ${isSeeding ? 'animate-spin' : ''}`} /> {isSeeding ? 'Syncing' : 'Sync Excel'}
          </button>
          <AskCopilot prompt="Analyze our active SEO project trackers, pending client approvals, and next steps" />
          <button type="button" onClick={handleOpenCreateModal} className={primaryButton}><Plus className="h-4 w-4" /> New project</button>
        </PageHeader>

        {/* ========================================================================= */}
        {/* 4 TELEMETRY KPI METRICS CARDS (Dashboard-Matching Glass & Spotlight) */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'Active projects', value: metrics.activeCount, note: `${metrics.totalProjects} in total` },
            { label: 'Verified tasks', value: metrics.verifiedTasks, note: `of ${metrics.totalTasks} logged` },
            { label: 'Waiting for client approval', value: metrics.pendingApprovalTasks },
            { label: 'Reports delivered', value: metrics.totalReports },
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
              placeholder="Search by client, website or number"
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
                ? projects.length 
                : projects.filter((p) => p.status === tab.id).length;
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
        {/* SEO PROJECTS LIST & CARDS (Redesigned to Match Dashboard Cards) */}
        {/* ========================================================================= */}
        <motion.div variants={itemVariants} className="space-y-4">
          {filteredProjects.length === 0 ? (
            <div className="py-20 px-6 text-center bg-surface rounded-2xl border border-line">
              <div className="w-14 h-14 rounded-2xl bg-brand/10 text-brand-ink flex items-center justify-center mx-auto mb-4 border border-brand/20">
                <TrendingUp size={26} />
              </div>
              <h3 className="text-base font-heading font-bold text-primary">
                No SEO Projects Found
              </h3>
              <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                Nothing matches these filters. Add a project or sync the Excel tracker.
              </p>
              <div className="flex items-center justify-center gap-3 mt-5">
                <button
                  onClick={handleOpenCreateModal}
                  className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold shadow-md hover:brightness-110 transition-all flex items-center gap-1.5"
                >
                  <Plus size={14} /> Create First Project
                </button>
                <button
                  onClick={handleSeedHectorData}
                  disabled={isSeeding}
                  className="px-4 py-2 rounded-xl bg-surface border border-line text-xs font-bold hover:bg-surface-raised transition-all flex items-center gap-1.5"
                >
                  <RefreshCw size={14} className={isSeeding ? 'animate-spin' : ''} /> Sync Excel Tracker
                </button>
              </div>
            </div>
          ) : (
            filteredProjects.map((project: any) => {
              const tasks = Array.isArray(project.tasks) ? project.tasks : [];
              const totalTasks = tasks.length;
              const verifiedCount = tasks.filter((t: any) => t.status === 'Verified').length;
              const pendingApprovalCount = tasks.filter((t: any) => t.status === 'Needs Approval').length;
              const isAuditingThis = auditingId === project._id;

              return (
                <div
                  key={project._id}
                  className="p-5 sm:p-6 bg-surface rounded-2xl border border-line hover:border-brand/40 transition-all shadow-xs relative overflow-visible group"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    
                    {/* Left Column: Client & Project Info */}
                    <div className="space-y-2.5 flex-1 min-w-0">
                      
                      {/* Top Meta Badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums font-bold text-xs text-brand-ink">
                          {project.docNumber || 'SEO-2026-001'}
                        </span>
                        <span className="text-secondary">•</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold border ${
                          project.status === 'Active' 
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' 
                            : project.status === 'Paused'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                            : 'bg-slate-500/10 text-slate-500 border-slate-500/20'
                        }`}>
                          {project.status || 'Active'} Retainer
                        </span>

                        {project.cadence && (
                          <span className="px-2 py-0.5 rounded-full text-[13px] text-secondary bg-surface-raised border border-line">
                            {project.cadence} Sprint
                          </span>
                        )}

                        {pendingApprovalCount > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1 ">
                            <AlertCircle size={11} /> {pendingApprovalCount} Needs Approval
                          </span>
                        )}
                      </div>

                      {/* Client Title and URL */}
                      <div>
                        <Link
                          href={`/seo/${project.slug || project._id}/manage`}
                          className="font-heading font-extrabold text-lg sm:text-xl text-primary hover:text-brand-ink transition-colors flex items-center gap-2"
                        >
                          <span>{project.clientName}</span>
                          {project.clientCompany && (
                            <span className="font-normal text-secondary text-sm">
                              ({project.clientCompany})
                            </span>
                          )}
                        </Link>
                        
                        <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
                          <a
                            href={project.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tabular-nums text-secondary hover:text-brand-ink flex items-center gap-1 transition-colors"
                          >
                            <Globe size={13} />
                            <span>{project.url}</span>
                            <ExternalLink size={11} />
                          </a>

                          {project.targetLocation && (
                            <span className="text-secondary flex items-center gap-1 font-medium">
                              <MapPin size={12} className="text-brand-ink" />
                              <span>{project.targetLocation}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Verified Deliverables Progress Bar */}
                      <div className="pt-1 max-w-lg">
                        <div className="flex items-center justify-between text-xs font-semibold text-secondary mb-1">
                          <span>Tasks verified: {verifiedCount} of {totalTasks}</span>
                          <span className="tabular-nums font-bold text-brand-ink">
                            {totalTasks > 0 ? Math.round((verifiedCount / totalTasks) * 100) : 0}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-raised overflow-hidden flex">
                          <div
                            className="bg-brand rounded-full transition-all duration-500"
                            style={{ width: `${totalTasks > 0 ? (verifiedCount / totalTasks) * 100 : 0}%` }}
                          />
                        </div>
                      </div>

                    </div>

                    {/* Middle Column: Google Lighthouse & Core Web Vitals */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-surface-raised border border-line self-stretch lg:self-center">
                      
                      <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-background border border-line">
                        <span className="text-[13px] font-heading font-bold text-secondary block">Performance</span>
                        <span className={`text-lg tabular-nums font-black ${
                          project.lighthouse?.performance >= 90 
                            ? 'text-emerald-700 dark:text-emerald-300' 
                            : project.lighthouse?.performance >= 50 
                            ? 'text-amber-700 dark:text-amber-300' 
                            : 'text-rose-700 dark:text-rose-300'
                        }`}>
                          {project.lighthouse?.performance || 0}
                        </span>
                      </div>

                      <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-background border border-line">
                        <span className="text-[13px] font-heading font-bold text-secondary block">SEO Audit</span>
                        <span className="text-lg tabular-nums font-black text-emerald-700 dark:text-emerald-300">
                          {project.lighthouse?.seo || 0}
                        </span>
                      </div>

                      <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-background border border-line">
                        <span className="text-[13px] font-heading font-bold text-secondary block">Mobile LCP</span>
                        <span className={`text-lg tabular-nums font-black ${
                          (project.vitals?.lcp?.value || 0) > 4 
                            ? 'text-rose-700 dark:text-rose-300' 
                            : (project.vitals?.lcp?.value || 0) > 2.5 
                            ? 'text-amber-700 dark:text-amber-300' 
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}>
                          {project.vitals?.lcp?.value || 0}s
                        </span>
                      </div>

                      <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-background border border-line">
                        <span className="text-[13px] font-heading font-bold text-secondary block">AEO Score</span>
                        <span className="text-lg tabular-nums font-black text-brand-ink">
                          {project.aeo?.perplexityScore || 82}
                        </span>
                      </div>

                    </div>

                    {/* Right Column: Actions (Workspace, Client Report, Edit, Delete, Menu) */}
                    <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between lg:justify-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-line shrink-0">
                      
                      {/* Primary Workspace CTA */}
                      <Link
                        href={`/seo/${project.slug || project._id}/manage`}
                        className="px-4 py-2 rounded-xl bg-rail text-white dark:bg-brand text-xs font-heading font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 shadow-sm w-full sm:w-auto"
                      >
                        <CheckSquare size={14} />
                        <span>Workspace ({totalTasks})</span>
                      </Link>

                      {/* Secondary Client Report CTA */}
                      <Link
                        href={`/seo/${project.slug || project._id}`}
                        target="_blank"
                        className="px-4 py-2 rounded-xl bg-surface border border-line text-primary hover:border-brand/50 text-xs font-heading font-semibold transition-all flex items-center justify-center gap-1.5 w-full sm:w-auto shadow-xs"
                      >
                        <Eye size={14} className="text-brand-ink" />
                        <span>Client Report</span>
                      </Link>

                      {/* Icon Buttons Row: Live Audit, Edit, Delete, Dropdown */}
                      <div className="flex items-center gap-1.5 self-center lg:self-end">
                        
                        {/* Live Audit Button */}
                        <button
                          type="button"
                          onClick={() => handleRunAudit(project._id)}
                          disabled={isAuditingThis}
                          className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors disabled:opacity-50"
                          title="Run Live Google PageSpeed Audit"
                        >
                          <Gauge size={15} className={isAuditingThis ? 'animate-spin text-brand-ink' : ''} />
                        </button>

                        {/* Copy Client Link */}
                        <button
                          type="button"
                          onClick={() => handleCopyClientLink(project)}
                          className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand-ink/10 transition-colors"
                          title="Copy Client Weekly Report Link"
                        >
                          {copiedId === project._id ? (
                            <Check size={15} className="text-emerald-700 dark:text-emerald-300" />
                          ) : (
                            <Copy size={15} />
                          )}
                        </button>

                        {/* Edit Project Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(project)}
                          className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                          title="Edit Project Details"
                        >
                          <Edit2 size={15} />
                        </button>

                        {/* Delete Project Button */}
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(project)}
                          className="p-2 rounded-xl text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          title="Delete Project"
                        >
                          <Trash2 size={15} />
                        </button>

                      </div>

                    </div>

                  </div>
                </div>
              );
            })
          )}
        </motion.div>

      </motion.div>

      {/* ========================================================================= */}
      {/* CREATE PROJECT MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl border border-line shadow-2xl max-w-xl w-full overflow-hidden text-primary"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-line flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2 h-2 rounded-full bg-brand" />
                    <span className="text-[13px] font-bold text-brand-ink">
                      New SEO project
                    </span>
                  </div>
                  <h3 className="text-lg font-heading font-extrabold text-primary">
                    Create SEO Project &amp; Audit Tracker
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body Form */}
              <form onSubmit={handleCreateSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Client Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Hector Rivera"
                      value={formData.clientName}
                      onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Company / Brand Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Hector Rivera Photography"
                      value={formData.clientCompany}
                      onChange={(e) => setFormData({ ...formData, clientCompany: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Website URL *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="https://example.com"
                      value={formData.url}
                      onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs tabular-nums focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Client Notification Email
                    </label>
                    <input
                      type="email"
                      placeholder="client@company.com"
                      value={formData.clientEmail}
                      onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Doc Number
                    </label>
                    <input
                      type="text"
                      value={formData.docNumber}
                      onChange={(e) => setFormData({ ...formData, docNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs tabular-nums focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Status
                    </label>
                    <CustomSelect
                      value={formData.status}
                      onChange={(val) => setFormData({ ...formData, status: val })}
                      options={PROJECT_STATUS_OPTIONS}
                      className="w-full"
                      triggerClassName="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Reporting Cadence
                    </label>
                    <CustomSelect
                      value={formData.cadence}
                      onChange={(val) => setFormData({ ...formData, cadence: val })}
                      options={PROJECT_CADENCE_OPTIONS}
                      className="w-full"
                      triggerClassName="w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1">
                    Target Geographic Focus
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. New Jersey, United States"
                    value={formData.targetLocation}
                    onChange={(e) => setFormData({ ...formData, targetLocation: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1">
                    Initial Project &amp; Strategy Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Document baseline observations, technical platform (Squarespace/WordPress/Custom), and commercial SEO goals..."
                    value={formData.weeklyNotes}
                    onChange={(e) => setFormData({ ...formData, weeklyNotes: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                {/* Modal Footer Buttons */}
                <div className="pt-4 border-t border-line flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-secondary hover:text-primary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <>
                        <Plus size={14} />
                        <span>Create SEO Project</span>
                      </>
                    )}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* EDIT PROJECT MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isEditModalOpen && editingProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl border border-line shadow-2xl max-w-xl w-full overflow-hidden text-primary"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-line flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2 h-2 rounded-full bg-brand-ink" />
                    <span className="text-[13px] font-bold text-brand-ink">
                      EDIT PROJECT METADATA
                    </span>
                  </div>
                  <h3 className="text-lg font-heading font-extrabold text-primary">
                    Edit SEO Project Details
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body Form */}
              <form onSubmit={handleEditSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Client Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.clientName}
                      onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Company / Brand Name
                    </label>
                    <input
                      type="text"
                      value={formData.clientCompany}
                      onChange={(e) => setFormData({ ...formData, clientCompany: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Website URL *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.url}
                      onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs tabular-nums focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Client Notification Email
                    </label>
                    <input
                      type="email"
                      value={formData.clientEmail}
                      onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Doc Number
                    </label>
                    <input
                      type="text"
                      value={formData.docNumber}
                      onChange={(e) => setFormData({ ...formData, docNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs tabular-nums focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Status
                    </label>
                    <CustomSelect
                      value={formData.status}
                      onChange={(val) => setFormData({ ...formData, status: val })}
                      options={PROJECT_STATUS_OPTIONS}
                      className="w-full"
                      triggerClassName="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1">
                      Reporting Cadence
                    </label>
                    <CustomSelect
                      value={formData.cadence}
                      onChange={(val) => setFormData({ ...formData, cadence: val })}
                      options={PROJECT_CADENCE_OPTIONS}
                      className="w-full"
                      triggerClassName="w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1">
                    Target Geographic Focus
                  </label>
                  <input
                    type="text"
                    value={formData.targetLocation}
                    onChange={(e) => setFormData({ ...formData, targetLocation: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1">
                    Internal Strategy Notes
                  </label>
                  <textarea
                    rows={3}
                    value={formData.weeklyNotes}
                    onChange={(e) => setFormData({ ...formData, weeklyNotes: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                {/* Modal Footer Buttons */}
                <div className="pt-4 border-t border-line flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-secondary hover:text-primary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check size={14} />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
