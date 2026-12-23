'use client';

import { fieldClass, Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, ArrowLeft, Search, Clock, Briefcase, ShoppingCart, Globe, Users, ChevronRight, ChevronLeft, DollarSign, AlertCircle, CheckCircle2, CheckSquare } from 'lucide-react';
import CreateMarketplaceProjectModal from '@/components/CreateMarketplaceProjectModal';
import { getMarketplaceProjects, createMarketplaceProject } from '@/app/actions/marketplaceActions';
import toast from 'react-hot-toast';

export default function PlatformClient({ platform }: { platform: string }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 9;
  const router = useRouter();

  useEffect(() => {
    async function loadProjects() {
      try {
        const fetchedProjects = await getMarketplaceProjects(platform);
        setProjects(fetchedProjects);
      } catch (error) {
        console.error('Failed to load projects', error);
      } finally {
        setLoading(false);
      }
    }
    loadProjects();
  }, [platform]);
  
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.06 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 350, damping: 26 } }
  };

  const getPlatformConfig = () => {
    const p = platform.toLowerCase();
    switch(p) {
      case 'upwork': return { 
        name: 'Upwork', 
        tagline: 'Global Freelance & Agency Network',
        icon: Briefcase,
        color: '#1A9A6C',
        glowColor: 'rgba(16,185,129,0.25)',
        accent: 'text-emerald-700 dark:text-emerald-300',
        badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        bgAccent: 'bg-emerald-500',
      };
      case 'fiverr': return { 
        name: 'Fiverr', 
        tagline: 'Gigs and custom offers',
        icon: ShoppingCart,
        color: '#D2478A',
        glowColor: 'rgba(236,72,153,0.25)',
        accent: 'text-pink-700 dark:text-pink-300',
        badge: 'bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/30',
        bgAccent: 'bg-pink-500',
      };
      case 'freelancer': return { 
        name: 'Freelancer.com', 
        tagline: 'Bids, contests and milestones',
        icon: Globe,
        color: '#3B7DD8',
        glowColor: 'rgba(0,229,255,0.25)',
        accent: 'text-brand-ink',
        badge: 'bg-brand-ink/10 text-brand-ink border-brand-ink/30',
        bgAccent: 'bg-brand-ink',
      };
      case 'direct': default: return { 
        name: 'Direct Clients', 
        tagline: 'Contracts and direct invoices',
        icon: Users,
        color: '#0E8A8F',
        glowColor: 'rgba(99,36,252,0.25)',
        accent: 'text-purple-700 dark:text-purple-300',
        badge: 'bg-brand/10 text-purple-300 border-brand/30',
        bgAccent: 'bg-brand',
      };
    }
  };

  const pConf = getPlatformConfig();

  // Calculate platform financial telemetry
  const telemetry = useMemo(() => {
    let totalEarned = 0;
    let totalPipeline = 0;
    let inProgressCount = 0;
    let inReviewCount = 0;
    let planningCount = 0;
    let completedCount = 0;

    projects.forEach((project) => {
      const budgetValue = project.budget 
        ? parseFloat(project.budget.replace(/[^0-9.-]+/g, '')) 
        : 0;
        
      let paidMilestonesSum = 0;
      if (project.milestones && Array.isArray(project.milestones)) {
        project.milestones.forEach((m: any) => {
          if (m.status === 'Paid') {
            paidMilestonesSum += parseFloat(m.amount) || 0;
          }
        });
      }
      
      const earned = paidMilestonesSum > 0 
        ? paidMilestonesSum 
        : (project.status === 'Completed' ? budgetValue : 0);
        
      const pipelineAmount = project.status === 'Cancelled' ? 0 : Math.max(0, budgetValue - earned);

      totalEarned += earned;
      if (project.status !== 'Completed' && project.status !== 'Cancelled') {
        totalPipeline += pipelineAmount;
      }

      if (project.status === 'In Progress') inProgressCount++;
      else if (project.status === 'In Review') inReviewCount++;
      else if (project.status === 'Planning') planningCount++;
      else if (project.status === 'Completed') completedCount++;
    });

    const totalProjects = projects.length;
    const completionRate = totalProjects > 0 ? Math.round((completedCount / totalProjects) * 100) : 0;

    return {
      totalEarned,
      totalPipeline,
      inProgressCount,
      inReviewCount,
      planningCount,
      completedCount,
      activeCount: inProgressCount + inReviewCount,
      totalProjects,
      completionRate,
    };
  }, [projects]);

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'In Progress': return 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20';
      case 'Planning': return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20';
      case 'In Review': return 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20';
      case 'Completed': return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';
      default: return 'bg-white/5 text-secondary border-white/10';
    }
  };

  const filteredProjects = useMemo(() => {
    return projects
      .filter((p) => {
        if (statusFilter !== 'All' && p.status !== statusFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const titleMatch = (p.title || '').toLowerCase().includes(q);
          const clientMatch = (p.clientDetails?.clientName || p.clientName || '').toLowerCase().includes(q);
          if (!titleMatch && !clientMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || a.deadline || 0).getTime();
        const dateB = new Date(b.createdAt || b.deadline || 0).getTime();
        return dateB - dateA;
      });
  }, [projects, statusFilter, searchQuery]);

  // Reset pagination to page 1 whenever filters or search query change
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery]);

  const totalItems = filteredProjects.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedProjects = useMemo(() => {
    const startIndex = (validPage - 1) * ITEMS_PER_PAGE;
    return filteredProjects.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredProjects, validPage]);

  return (
    <div className="text-primary">


      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        
        {/* Navigation Breadcrumb Bar */}
        

        {/* Dynamic Channel Header Banner */}
        <PageHeader title={pConf.name} note={`${telemetry.totalProjects} projects. ${pConf.tagline}`}>
          <Link href="/marketplace" className={quietButton}><ArrowLeft className="h-4 w-4" /> Marketplace</Link>
          <button type="button" onClick={() => setIsModalOpen(true)} className={primaryButton}><Plus className="h-4 w-4" /> New project</button>
        </PageHeader>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or clients"
              aria-label="Search projects"
              className={`${fieldClass} pl-9`}
            />
          </div>
          <Tabs label="View" value={viewMode} onChange={setViewMode} items={[{ id: 'grid', label: 'Cards' }, { id: 'table', label: 'Table' }]} />
        </div>

        {/* ========================================================================= */}
        {/* EXECUTIVE TELEMETRY 4 KPI CARDS */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'Earned so far', value: `$${telemetry.totalEarned.toLocaleString('en-US')}`, note: 'Paid milestones and completed projects' },
            { label: 'Waiting to be paid', value: `$${telemetry.totalPipeline.toLocaleString('en-US')}`, note: 'Unreleased milestones' },
            { label: 'Active', value: telemetry.activeCount },
            { label: 'Completed', value: telemetry.completedCount, note: `${telemetry.completionRate}% of ${telemetry.totalProjects}` },
          ]}
        />

        {/* Status Filters Navigation Bar with Modern Icons & Interactive Hover */}
        <Tabs
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'All', label: 'All', count: telemetry.totalProjects },
            { id: 'In Progress', label: 'In progress', count: telemetry.inProgressCount },
            { id: 'In Review', label: 'In review', count: telemetry.inReviewCount },
            { id: 'Planning', label: 'Planning', count: telemetry.planningCount },
            { id: 'Completed', label: 'Completed', count: telemetry.completedCount },
          ]}
        />

        {/* ========================================================================= */}
        {/* MAIN DELIVERABLES SECTION (GRID OR TABLE) */}
        {/* ========================================================================= */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-t-transparent border-brand animate-spin" />
            <p className="text-xs tabular-nums text-secondary">Loading {pConf.name} deliverables...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="text-center py-20 bg-surface rounded-3xl border border-line p-6 shadow-md dark:shadow-xl">
            <AlertCircle size={32} className="text-secondary mx-auto mb-2" />
            <h3 className="text-base font-heading font-bold text-primary mb-1">No {pConf.name} Projects Found</h3>
            <p className="text-xs font-sans text-secondary max-w-sm mx-auto mb-4">
              {searchQuery || statusFilter !== 'All' 
                ? 'No projects match your active search query or status filter.' 
                : `No active contracts found for ${pConf.name}. Create your first project to start tracking milestones!`}
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold transition-all"
            >
              + Create New Project
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          /* ========================================================================= */
          /* GRID VIEW (KANBAN CARDS) */
          /* ========================================================================= */
          <motion.div 
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-6"
          >
            {paginatedProjects.map((project) => {
              const clientName = project.clientDetails?.clientName || project.clientName || 'Direct Client';
              const tasksCount = project.tasks && Array.isArray(project.tasks) ? project.tasks.length : 0;
              const completedTasksCount = project.tasks && Array.isArray(project.tasks) 
                ? project.tasks.filter((t: any) => t.completed).length 
                : 0;

              const milestonesCount = project.milestones && Array.isArray(project.milestones) ? project.milestones.length : 0;
              const paidMilestones = project.milestones && Array.isArray(project.milestones)
                ? project.milestones.filter((m: any) => m.status === 'Paid')
                : [];

              const isCompleted = project.status === 'Completed' || (project.progress || 0) >= 100;
              const accentColor = isCompleted ? '#1A9A6C' : pConf.color;

              return (
                <motion.div
                  key={project._id}
                  variants={itemVariants}
                >
                  <Link
                    href={`/marketplace/${platform.toLowerCase()}/${project._id}`}
                    className="block group h-full outline-none focus:outline-none"
                  >
                    <div className={`group glass-card rounded-2xl p-6 bg-surface border border-line transition-all duration-300 flex flex-col justify-between h-full shadow-sm dark:shadow-lg relative overflow-hidden ${
                      isCompleted 
                        ? 'hover:border-emerald-500/60 ' 
                        : 'hover:border-brand-ink/60 '
                    }`}>
                      



                      {/* Left Accent Bar */}
                      <div 
                        className="absolute left-0 top-6 bottom-6 w-[3px] rounded-r-full transition-all duration-300 opacity-80 group-hover:opacity-100"
                        style={{
                          backgroundColor: accentColor,
                        }}
                      />

                      {/* Header: Client & Status */}
                      <div className="relative z-10">
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div 
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-heading font-bold shrink-0 transition-transform duration-300 "
                              style={{
                                backgroundColor: `${accentColor}15`,
                                border: `1px solid ${accentColor}30`,
                                color: `color-mix(in srgb, ${accentColor} 65%, var(--text-primary))`
                              }}
                            >
                              {clientName.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13px] font-heading font-bold text-secondary block truncate">
                                {clientName}
                              </span>
                            </div>
                          </div>

                          <span className={`px-2.5 py-0.5 text-[13px] font-bold rounded-lg border shrink-0 ${
                            isCompleted 
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' 
                              : getStatusBadge(project.status)
                          }`}>
                            {isCompleted ? 'Completed' : project.status}
                          </span>
                        </div>

                        {/* Title */}
                        <h3 className="text-base font-heading font-bold text-primary group-hover:text-slate-900 transition-all line-clamp-2 mb-2 leading-snug group-hover:text-brand-ink">
                          {project.title}
                        </h3>

                        {/* Scope preview if available */}
                        {project.scope && (
                          <p className="text-xs text-secondary font-sans line-clamp-2 mb-4 leading-relaxed">
                            {project.scope}
                          </p>
                        )}
                      </div>

                      {/* Middle: Progress Rate (Green Bar for Completed!) */}
                      <div className="space-y-3 my-3 pt-3 border-t border-line relative z-10">
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center text-[13px]">
                            <span className="text-secondary">Progress</span>
                            {isCompleted ? (
                              <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                <CheckCircle2 size={11} className="text-emerald-700 dark:text-emerald-300" />
                                100% Completed
                              </span>
                            ) : (
                              <span className="font-bold text-primary">{project.progress || 0}%</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full bg-surface-raised rounded-full overflow-hidden">
                            <div 
                              className="h-full rounded-full transition-all duration-700"
                              style={{ 
                                width: `${isCompleted ? 100 : (project.progress || 0)}%`,
                                backgroundColor: isCompleted ? '#1A9A6C' : pConf.color,
                                boxShadow: isCompleted ? '0 0 10px rgba(16,185,129,0.6)' : `0 0 10px ${pConf.glowColor}`
                              }}
                            />
                          </div>
                        </div>

                        {/* Task & Milestone Mini Pills */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[13px] text-secondary">
                          {tasksCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-surface-raised border border-line flex items-center gap-1 text-slate-700 dark:text-secondary group-hover:border-black/10 dark:group-hover:border-white/10 transition-colors">
                              <CheckSquare size={10} className={isCompleted ? "text-emerald-700 dark:text-emerald-300" : "text-brand-ink"} />
                              {completedTasksCount}/{tasksCount} Tasks
                            </span>
                          )}
                          {milestonesCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-surface-raised border border-line flex items-center gap-1 text-slate-700 dark:text-secondary group-hover:border-black/10 dark:group-hover:border-white/10 transition-colors">
                              <DollarSign size={10} className="text-emerald-700 dark:text-emerald-300" />
                              {paidMilestones.length}/{milestonesCount} Milestones
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Footer: Budget & Deadline */}
                      <div className="pt-3 border-t border-line flex items-center justify-between mt-auto relative z-10">
                        <div>
                          <span className="text-[13px] font-heading font-bold text-secondary block">Budget</span>
                          <span className="text-sm tabular-nums font-bold text-primary">{project.budget || '$0'}</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-[13px] font-heading font-bold text-secondary block">Due</span>
                            <span className="text-xs tabular-nums text-secondary">
                              {project.deadline 
                                ? new Date(project.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                : 'Flexible'}
                            </span>
                          </div>
                          
                          <div 
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-300 shadow-sm ${
                              isCompleted
                                ? 'bg-surface-raised group-hover:bg-brand text-secondary group-hover:text-white '
                                : 'bg-surface-raised group-hover:bg-brand-ink text-secondary group-hover:text-black '
                            }`}
                          >
                            <ChevronRight size={15} className=" transition-transform" />
                          </div>
                        </div>
                      </div>

                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          /* ========================================================================= */
          /* TABLE VIEW (HIGH DENSITY ROWS) */
          /* ========================================================================= */
          <div className="space-y-3 pb-6">
            <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-2 text-[13px] font-heading font-bold text-secondary">
              <div className="col-span-4">Project & Client Details</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-3">Progress Rate</div>
              <div className="col-span-1">Budget</div>
              <div className="col-span-2 text-right">Target Deadline</div>
            </div>

            <motion.div 
              variants={containerVariants}
              initial="hidden"
              animate="show"
              className="space-y-3"
            >
              {paginatedProjects.map((project) => {
                const isCompleted = project.status === 'Completed' || (project.progress || 0) >= 100;

                return (
                  <motion.div
                    key={project._id}
                    variants={itemVariants}
                    className="group block relative"
                  >
                    <Link 
                      href={`/marketplace/${platform.toLowerCase()}/${project._id}`} 
                      className={`block rounded-2xl p-5 md:p-6 bg-surface border border-line transition-all duration-300 shadow-sm group ${
                        isCompleted
                          ? 'hover:border-emerald-500/60 '
                          : 'hover:border-brand-ink/60 '
                      }`}
                    >
                      <div className="flex flex-col md:grid md:grid-cols-12 gap-4 md:items-center relative z-10">
                        
                        {/* Project Title & Client */}
                        <div className="col-span-4 min-w-0">
                          <h3 className="text-sm font-heading font-bold text-primary group-hover:text-slate-900 transition-all truncate group-hover:text-brand-ink">
                            {project.title}
                          </h3>
                          <p className="text-xs font-sans text-secondary mt-0.5 flex items-center gap-1.5 truncate">
                            <Users size={12} className="opacity-70" /> 
                            <span>{project.clientDetails?.clientName || project.clientName || 'Direct Client'}</span>
                          </p>
                        </div>

                        {/* Status */}
                        <div className="col-span-2 flex items-center">
                          <span className={`px-2.5 py-0.5 text-[13px] font-bold rounded-lg border ${
                            isCompleted ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : getStatusBadge(project.status)
                          }`}>
                            {isCompleted ? 'Completed' : project.status}
                          </span>
                        </div>

                        {/* Progress (Green Bar for Completed) */}
                        <div className="col-span-3 flex items-center">
                          <div className="flex flex-col w-full max-w-[200px] gap-1.5">
                            <div className="flex justify-between items-center text-[13px]">
                              <span className="text-secondary">Completion</span>
                              {isCompleted ? (
                                <span className="text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
                                  <CheckCircle2 size={11} /> 100%
                                </span>
                              ) : (
                                <span className="text-primary font-bold">{project.progress || 0}%</span>
                              )}
                            </div>
                            <div className="h-1.5 w-full bg-surface-raised rounded-full overflow-hidden">
                              <div 
                                className="h-full rounded-full transition-all duration-700"
                                style={{ 
                                  width: `${isCompleted ? 100 : (project.progress || 0)}%`,
                                  backgroundColor: isCompleted ? '#1A9A6C' : pConf.color,
                                  boxShadow: isCompleted ? '0 0 10px rgba(16,185,129,0.5)' : `0 0 10px ${pConf.glowColor}`
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Budget */}
                        <div className="col-span-1 flex items-center">
                          <span className="tabular-nums font-bold text-sm text-primary bg-surface-raised border border-line px-2.5 py-1 rounded-lg">
                            {project.budget || '$0'}
                          </span>
                        </div>

                        {/* Deadline */}
                        <div className="col-span-2 flex items-center justify-between md:justify-end gap-3">
                          <div className="flex items-center gap-1.5 text-xs tabular-nums text-secondary">
                            <Clock size={13} className={isCompleted ? "text-emerald-700 dark:text-emerald-300" : "text-brand-ink"} />
                            <span>
                              {project.deadline 
                                ? new Date(project.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                                : 'Flexible'}
                            </span>
                          </div>

                          <div 
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                              isCompleted 
                                ? 'bg-surface-raised group-hover:bg-brand text-secondary group-hover:text-white' 
                                : 'bg-surface-raised group-hover:bg-brand-ink text-secondary group-hover:text-black'
                            }`}
                          >
                            <ChevronRight size={13} className=" transition-transform" />
                          </div>
                        </div>

                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGINATION CONTROLS (MAX 9 PROJECTS PER PAGE) */}
        {/* ========================================================================= */}
        {filteredProjects.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-5 pb-12 border-t border-line">
            {/* Range counter */}
            <div className="text-xs tabular-nums text-secondary">
              Showing <span className="font-bold text-primary">{(validPage - 1) * ITEMS_PER_PAGE + 1}</span> - <span className="font-bold text-primary">{Math.min(validPage * ITEMS_PER_PAGE, totalItems)}</span> of <span className="font-bold text-primary">{totalItems}</span> projects
            </div>

            {/* Page navigation buttons */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                {/* Prev Button */}
                <button
                  onClick={() => {
                    setCurrentPage((prev) => Math.max(1, prev - 1));
                    window.scrollTo({ top: 350, behavior: 'smooth' });
                  }}
                  disabled={validPage === 1}
                  className="px-3.5 py-1.5 rounded-xl border border-line bg-surface text-xs font-heading font-bold text-primary disabled:opacity-30 disabled:cursor-not-allowed hover:bg-surface-raised transition-all flex items-center gap-1 shadow-sm"
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>

                {/* Page numbers */}
                <div className="flex items-center gap-1 px-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    const isActive = pageNum === validPage;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => {
                          setCurrentPage(pageNum);
                          window.scrollTo({ top: 350, behavior: 'smooth' });
                        }}
                        className={`w-8 h-8 rounded-xl text-xs tabular-nums font-bold transition-all flex items-center justify-center ${
                          isActive
                            ? 'scale-105 font-extrabold'
                            : 'bg-surface border border-line text-secondary hover:text-primary hover:border-black/20 dark:hover:border-white/20'
                        }`}
                        style={isActive ? {
                          backgroundColor: pConf.color,
                          color: '#fff',
                        } : {}}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                {/* Next Button */}
                <button
                  onClick={() => {
                    setCurrentPage((prev) => Math.min(totalPages, prev + 1));
                    window.scrollTo({ top: 350, behavior: 'smooth' });
                  }}
                  disabled={validPage === totalPages}
                  className="px-3.5 py-1.5 rounded-xl border border-line bg-surface text-xs font-heading font-bold text-primary disabled:opacity-30 disabled:cursor-not-allowed hover:bg-surface-raised transition-all flex items-center gap-1 shadow-sm"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* CREATE MARKETPLACE PROJECT MODAL */}
      {/* ========================================================================= */}
      <CreateMarketplaceProjectModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        defaultPlatform={platform.charAt(0).toUpperCase() + platform.slice(1)}
        onSave={async (data) => {
          const loadingToast = toast.loading('Creating project...');
          
          const initialTasks = data.tasks && data.tasks.length > 0
            ? data.tasks.map((t: string, idx: number) => ({ id: Date.now() + idx, title: t, completed: false }))
            : [];
            
          const newProject = {
            title: data.title,
            clientId: data.clientId,
            clientDetails: data.clientDetails || { clientName: data.clientName || 'Unknown Client' },
            platform: platform.charAt(0).toUpperCase() + platform.slice(1),
            status: 'Planning',
            progress: 0,
            budget: data.budget ? `$${data.budget}` : '$0',
            startDate: data.startDate ? new Date(data.startDate) : undefined,
            deadline: data.deadline ? new Date(data.deadline) : undefined,
            scope: data.scope,
            tasks: initialTasks,
            milestones: [],
            files: []
          };
          
          const res = await createMarketplaceProject(newProject);
          if (res.success) {
            toast.success('Project created!', { id: loadingToast });
            setIsModalOpen(false);
            router.push(`/marketplace/${platform.toLowerCase()}/${res.data._id}`);
          } else {
            toast.error(res.error || 'Failed to create project', { id: loadingToast });
          }
        }}
      />
    </div>
  );
}
