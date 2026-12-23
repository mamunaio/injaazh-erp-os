'use client';

import { Figures, PageHeader, primaryButton, quietButton } from '@/components/ui/page';
import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Briefcase, ShoppingCart, Globe, Users, TrendingUp, Plus, Search, ChevronRight, Activity, AlertCircle } from 'lucide-react';
import { IMarketplaceProject } from '@/models/MarketplaceProject';
import CreateMarketplaceProjectModal from '@/components/CreateMarketplaceProjectModal';
import { createMarketplaceProject } from '@/app/actions/marketplaceActions';
import toast from 'react-hot-toast';

interface MarketplaceClientProps {
  allProjects?: IMarketplaceProject[];
}



export default function MarketplaceClient({ allProjects = [] }: MarketplaceClientProps) {
  const router = useRouter();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedPlatformForNew, setSelectedPlatformForNew] = useState('Freelancer');
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'All' | 'Freelancer' | 'Direct' | 'Upwork' | 'Fiverr'>('All');

  // Calculate detailed financial and operational stats per platform
  const platformStats = useMemo(() => {
    const stats = {
      freelancer: { inProgress: 0, completed: 0, inReview: 0, cancelled: 0, totalEarned: 0, pipeline: 0, totalProjects: 0 },
      direct: { inProgress: 0, completed: 0, inReview: 0, cancelled: 0, totalEarned: 0, pipeline: 0, totalProjects: 0 },
      upwork: { inProgress: 0, completed: 0, inReview: 0, cancelled: 0, totalEarned: 0, pipeline: 0, totalProjects: 0 },
      fiverr: { inProgress: 0, completed: 0, inReview: 0, cancelled: 0, totalEarned: 0, pipeline: 0, totalProjects: 0 }
    };

    let totalEarnedAll = 0;
    let totalPipelineAll = 0;
    let totalActiveAll = 0;
    let totalCompletedAll = 0;

    allProjects.forEach((project: any) => {
      const platform = (project.platform || '').toLowerCase();
      if (stats[platform as keyof typeof stats]) {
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
        
        stats[platform as keyof typeof stats].totalEarned += earned;
        stats[platform as keyof typeof stats].totalProjects++;
        totalEarnedAll += earned;

        if (project.status === 'In Progress') {
          stats[platform as keyof typeof stats].inProgress++;
          stats[platform as keyof typeof stats].pipeline += pipelineAmount;
          totalActiveAll++;
          totalPipelineAll += pipelineAmount;
        } else if (project.status === 'In Review') {
          stats[platform as keyof typeof stats].inReview++;
          stats[platform as keyof typeof stats].pipeline += pipelineAmount;
          totalActiveAll++;
          totalPipelineAll += pipelineAmount;
        } else if (project.status === 'Completed') {
          stats[platform as keyof typeof stats].completed++;
          totalCompletedAll++;
        } else if (project.status === 'Cancelled') {
          stats[platform as keyof typeof stats].cancelled++;
        } else {
          // Planning or others
          stats[platform as keyof typeof stats].pipeline += pipelineAmount;
          totalPipelineAll += pipelineAmount;
        }
      }
    });

    return {
      platforms: stats,
      overall: {
        totalEarned: totalEarnedAll,
        totalPipeline: totalPipelineAll,
        totalActive: totalActiveAll,
        totalCompleted: totalCompletedAll,
        totalProjects: allProjects.length,
      }
    };
  }, [allProjects]);

  // Handle Save New Project
  const handleSaveProject = async (data: any) => {
    try {
      const result = await createMarketplaceProject(data);
      if (result.success) {
        toast.success('Marketplace project created successfully!');
        setIsCreateModalOpen(false);
        router.refresh();
      } else {
        toast.error(result.error || 'Failed to create project');
      }
    } catch {
      toast.error('Network error while creating project');
    }
  };

  // Filtered project list for recent stream (Latest 5 deliverables sorted newest first)
  const filteredProjects = useMemo(() => {
    return allProjects
      .filter((p: any) => {
        if (channelFilter !== 'All' && p.platform?.toLowerCase() !== channelFilter.toLowerCase()) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const titleMatch = (p.title || '').toLowerCase().includes(q);
          const clientMatch = (p.clientDetails?.clientName || p.clientName || '').toLowerCase().includes(q);
          const platMatch = (p.platform || '').toLowerCase().includes(q);
          if (!titleMatch && !clientMatch && !platMatch) return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || a.deadline || 0).getTime();
        const dateB = new Date(b.createdAt || b.deadline || 0).getTime();
        return dateB - dateA;
      })
      .slice(0, 5);
  }, [allProjects, channelFilter, searchQuery]);

  const platformChannels = [
    {
      id: 'freelancer',
      name: 'Freelancer',
      subtitle: 'Bids and milestones',
      href: '/marketplace/freelancer',
      icon: Globe,
      color: '#3B7DD8',
      glowColor: 'rgba(0,229,255,0.25)',
      borderColor: 'hover:border-brand-ink/60',
      badgeClass: 'bg-brand-ink/10 text-brand-ink border-brand-ink/30',
      stats: platformStats.platforms.freelancer,
    },
    {
      id: 'direct',
      name: 'Direct Clients',
      subtitle: 'Contracts and monthly work',
      href: '/marketplace/direct',
      icon: Users,
      color: '#0E8A8F',
      glowColor: 'rgba(99,36,252,0.25)',
      borderColor: 'hover:border-brand/60',
      badgeClass: 'bg-brand/10 text-purple-300 border-brand/30',
      stats: platformStats.platforms.direct,
    },
    {
      id: 'upwork',
      name: 'Upwork',
      subtitle: 'Fixed price and hourly',
      href: '/marketplace/upwork',
      icon: Briefcase,
      color: '#1A9A6C',
      glowColor: 'rgba(16,185,129,0.25)',
      borderColor: 'hover:border-[#10B981]/60',
      badgeClass: 'bg-[#10B981]/10 text-emerald-700 dark:text-emerald-300 border-[#10B981]/30',
      stats: platformStats.platforms.upwork,
    },
    {
      id: 'fiverr',
      name: 'Fiverr',
      subtitle: 'Gigs and custom offers',
      href: '/marketplace/fiverr',
      icon: ShoppingCart,
      color: '#D2478A',
      glowColor: 'rgba(236,72,153,0.25)',
      borderColor: 'hover:border-[#EC4899]/60',
      badgeClass: 'bg-[#EC4899]/10 text-pink-700 dark:text-pink-300 border-[#EC4899]/30',
      stats: platformStats.platforms.fiverr,
    },
  ];

  return (
    <div className="text-primary">


      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        
        {/* ========================================================================= */}
        {/* EXECUTIVE HEADER & LIVE DIRECTORY BAR */}
        {/* ========================================================================= */}
        <PageHeader title="Marketplace" note="Freelancer, Upwork, Fiverr and direct clients in one place">
          <Link href="/marketplace/clients" className={quietButton}><Users className="h-4 w-4" /> Clients</Link>
          <button
            type="button"
            onClick={() => {
              setSelectedPlatformForNew('Freelancer');
              setIsCreateModalOpen(true);
            }}
            className={primaryButton}
          >
            <Plus className="h-4 w-4" /> New project
          </button>
        </PageHeader>

        {/* ========================================================================= */}
        {/* EXECUTIVE KPI METRIC CARDS (COMMAND CENTER) */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'Earned so far', value: `$${platformStats.overall.totalEarned.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, note: 'Paid milestones and completed projects' },
            { label: 'Waiting to be paid', value: `$${platformStats.overall.totalPipeline.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, note: 'Unreleased milestones and budgets' },
            { label: 'Active projects', value: platformStats.overall.totalActive },
            { label: 'Completed projects', value: platformStats.overall.totalCompleted },
          ]}
        />

        {/* ========================================================================= */}
        {/* MULTI-CHANNEL PLATFORM HUBS (THE 4 PILLARS) */}
        {/* ========================================================================= */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {platformChannels.map((channel) => {
            const total = channel.stats.inProgress + channel.stats.completed + channel.stats.cancelled + (channel.stats.inReview || 0);
            const done = total > 0 ? Math.round((channel.stats.completed / total) * 100) : 0;
            const Icon = channel.icon;
            return (
              <Link key={channel.id} href={channel.href} className="group rounded-3xl border border-line bg-surface p-4 transition-colors hover:border-brand-ink sm:p-5">
                <div className="flex items-center gap-2.5">
                  <Icon className="h-5 w-5 shrink-0" style={{ color: `color-mix(in srgb, ${channel.color} 65%, var(--text-primary))` }} />
                  <h2 className="min-w-0 flex-1 truncate text-sm font-extrabold text-primary">{channel.name}</h2>
                  <ChevronRight className="h-4 w-4 text-secondary group-hover:text-brand-ink" />
                </div>
                <p className="mt-3 text-lg font-extrabold tabular-nums text-primary">${channel.stats.totalEarned.toLocaleString('en-US')}</p>
                <p className="text-xs text-secondary">earned, ${channel.stats.pipeline.toLocaleString('en-US')} waiting</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div className="h-full rounded-full" style={{ width: `${done}%`, backgroundColor: channel.color }} />
                </div>
                <p className="mt-2 text-xs text-secondary">
                  {channel.stats.inProgress + (channel.stats.inReview || 0)} active, {channel.stats.completed} completed
                </p>
              </Link>
            );
          })}
        </div>

        {/* ========================================================================= */}
        {/* RECENT MARKETPLACE DELIVERABLES STREAM & PERFORMANCE SHARE */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
          
          {/* Left 2 Cols: Live Deliverables Stream */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-heading font-bold text-secondary flex items-center gap-2">
                  <Activity size={14} className="text-brand-ink" /> Latest projects
                </h2>
                <span className="text-[13px] font-bold px-2 py-0.5 rounded-md bg-brand/10 dark:bg-brand-ink/10 text-brand-ink border border-brand/20 dark:border-brand-ink/20">
                  Latest 5
                </span>
              </div>

              {/* Platform Filter Pills */}
              <div className="flex items-center gap-1 p-0.5 bg-surface border border-line rounded-xl overflow-x-auto custom-scrollbar">
                {(['All', 'Freelancer', 'Direct', 'Upwork', 'Fiverr'] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setChannelFilter(ch)}
                    className={`px-3 py-1 rounded-lg text-xs font-heading font-bold transition-all whitespace-nowrap ${
                      channelFilter === ch 
                        ? 'bg-brand text-white ' 
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
              <input 
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects, clients or platforms"
                className="w-full bg-surface border border-line focus:border-brand rounded-xl pl-9 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
              />
            </div>

            {/* Deliverables Cards Grid */}
            <div className="space-y-2.5">
              {filteredProjects.length > 0 ? (
                filteredProjects.map((p: any) => {
                  const plat = (p.platform || 'Freelancer').toLowerCase();
                  const platColor = plat === 'freelancer' ? '#3B7DD8' : plat === 'direct' ? '#0E8A8F' : plat === 'upwork' ? '#1A9A6C' : '#D2478A';

                  return (
                    <div
                      key={p._id || p.id}
                      onClick={() => router.push(`/marketplace/${plat}/${p._id || p.id}`)}
                      className="group p-4 rounded-2xl bg-surface border border-line hover:border-brand/50 dark:hover:border-brand-ink/40 transition-all duration-300 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative overflow-hidden"
                    >
                      {/* Left Accent Neon Bar on Hover */}
                      <div 
                        className="absolute left-0 top-0 bottom-0 w-[3px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        style={{ backgroundColor: platColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span 
                            className="text-[13px] font-bold px-2 py-0.5 rounded border"
                            style={{ 
                              backgroundColor: `${platColor}15`,
                              borderColor: `${platColor}35`,
                              color: `color-mix(in srgb, ${platColor} 65%, var(--text-primary))` 
                            }}
                          >
                            {p.platform || 'Platform'}
                          </span>

                          <span className={`text-[13px] font-bold px-1.5 py-0.5 rounded ${
                            p.status === 'Completed' 
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20' 
                              : p.status === 'In Progress'
                              ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                          }`}>
                            {p.status}
                          </span>
                        </div>

                        <h4 className="text-xs md:text-sm font-heading font-semibold text-primary group-hover:text-brand-ink transition-colors truncate">
                          {p.title}
                        </h4>

                        <p className="text-[13px] font-sans text-secondary mt-0.5 flex items-center gap-2">
                          <span>Client: <strong className="text-primary/80">{p.clientDetails?.clientName || p.clientName || 'Direct Client'}</strong></span>
                          {p.deadline && <span>• Due: {new Date(p.deadline).toLocaleDateString()}</span>}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-line">
                        <div className="text-right">
                          <span className="text-[13px] font-heading font-bold text-secondary block">Budget</span>
                          <span className="text-sm tabular-nums font-bold text-primary">{p.budget || '$0'}</span>
                        </div>

                        <div className="w-8 h-8 rounded-lg bg-surface-raised group-hover:bg-brand text-secondary group-hover:text-white flex items-center justify-center transition-all">
                          <ChevronRight size={15} className=" transition-transform" />
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12 bg-surface rounded-2xl border border-line p-6 shadow-sm">
                  <AlertCircle size={22} className="text-secondary mx-auto mb-2" />
                  <p className="text-xs font-heading font-bold text-primary mb-0.5">No Projects Found</p>
                  <p className="text-[13px] font-sans text-secondary">
                    {searchQuery ? 'No projects match this search.' : 'Add a project to see it here.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right 1 Col: Platform Workload & Performance Distribution */}
          <div className="space-y-4">
            <h2 className="text-xs font-heading font-bold text-secondary flex items-center gap-2">
              <TrendingUp size={14} className="text-brand-ink" /> Share of work
            </h2>

            <div className="p-6 rounded-2xl bg-surface border border-line space-y-4 shadow-sm relative overflow-hidden">
              {/* Radial Backlights */}

              <div className="flex items-center justify-between pb-3 border-b border-line relative z-10">
                <span className="text-xs font-heading font-bold text-primary">Earned by platform</span>
              </div>

              <div className="space-y-3.5">
                {platformChannels.map((channel) => {
                  const totalEarned = channel.stats.totalEarned;
                  const sharePct = platformStats.overall.totalEarned > 0 
                    ? Math.round((totalEarned / platformStats.overall.totalEarned) * 100) 
                    : 0;

                  return (
                    <div key={channel.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-heading font-semibold text-primary flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: channel.color }} />
                          {channel.name}
                        </span>
                        <span className="tabular-nums text-secondary">
                          ${totalEarned.toLocaleString()} ({sharePct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-raised rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-500"
                          style={{ 
                            width: `${sharePct}%`,
                            backgroundColor: channel.color 
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Navigation Card Banner */}
              <div className="mt-6 pt-4 border-t border-line">
                <div className="p-3.5 rounded-xl bg-brand/10 border border-brand/25 flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-heading font-bold text-primary">Client Directory</h5>
                    <p className="text-[13px] font-sans text-secondary mt-0.5">Manage contacts & contracts</p>
                  </div>
                  <Link
                    href="/marketplace/clients"
                    className="px-3 py-1.5 rounded-lg bg-brand hover:brightness-110 text-white text-[13px] font-heading font-bold transition-all flex items-center gap-1"
                  >
                    <span>View Clients</span>
                    <ChevronRight size={12} />
                  </Link>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* ========================================================================= */}
      {/* CREATE MARKETPLACE PROJECT MODAL */}
      {/* ========================================================================= */}
      <CreateMarketplaceProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSave={handleSaveProject}
        defaultPlatform={selectedPlatformForNew}
      />
    </div>
  );
}
