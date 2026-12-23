'use client';

import { fieldClass, Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Building2, Mail, Globe, Clock, User as UserIcon, Link as LinkIcon, Image as ImageIcon, X, Edit2, Trash2, FileText, ExternalLink, ChevronRight, ChevronLeft, Activity, StickyNote, DownloadCloud, Loader2, Sparkles, ArrowLeft, Users, Briefcase, ShoppingCart, Shield, Copy, Check, FolderKanban } from 'lucide-react';
import { 
  createMarketplaceClient, 
  deleteMarketplaceClient, 
  updateMarketplaceClient 
} from '@/actions/marketplaceClientActions';
import { createMarketplaceProject } from '@/app/actions/marketplaceActions';
import { countryToTimezoneMap } from '@/lib/countryToTimezone';
import { useUser } from '@/components/layout/UserContext';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import toast from 'react-hot-toast';
import CreateMarketplaceProjectModal from '@/components/CreateMarketplaceProjectModal';
import { useScrollLock } from '@/lib/useScrollLock';

interface ClientHubClientProps {
  initialClients: any[];
  allProjects?: any[];
}

type PanelTab = 'profile' | 'notes' | 'timeline';
type ViewMode = 'grid' | 'table';
type SortOption = 'revenue-desc' | 'revenue-asc' | 'name-asc' | 'newest' | 'projects-desc';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtCurrency(v: number) {
  const hasCents = (v || 0) % 1 !== 0;
  return new Intl.NumberFormat('en-US', { 
    style: 'currency', 
    currency: 'USD', 
    minimumFractionDigits: hasCents ? 2 : 0, 
    maximumFractionDigits: hasCents ? 2 : 0 
  }).format(v || 0);
}

function fmtDate(d?: string) {
  if (!d) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    }).format(new Date(d));
  } catch {
    return '—';
  }
}

function getInitials(name: string) { 
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase(); 
}

const PLATFORMS_CONFIG: Record<string, { 
  name: string; 
  icon: any; 
  color: string; 
  glowColor: string;
  borderColor: string;
  badgeClass: string;
  bg: string;
  dot: string; 
}> = {
  'Freelancer': { 
    name: 'Freelancer', 
    icon: Globe, 
    color: '#3B7DD8', 
    glowColor: 'rgba(0,229,255,0.25)',
    borderColor: 'hover:border-brand-ink/60',
    badgeClass: 'bg-brand-ink/10 text-cyan-800 dark:text-brand-ink border-brand-ink/30',
    bg: 'bg-brand-ink/10', 
    dot: 'bg-brand-ink' 
  },
  'Direct': { 
    name: 'Direct Client', 
    icon: Users, 
    color: '#0E8A8F', 
    glowColor: 'rgba(99,36,252,0.25)',
    borderColor: 'hover:border-brand/60',
    badgeClass: 'bg-brand/10 text-brand-ink border-brand/30',
    bg: 'bg-brand/10', 
    dot: 'bg-brand' 
  },
  'Upwork': { 
    name: 'Upwork', 
    icon: Briefcase, 
    color: '#1A9A6C', 
    glowColor: 'rgba(16,185,129,0.25)',
    borderColor: 'hover:border-[#10B981]/60',
    badgeClass: 'bg-[#10B981]/10 text-emerald-700 dark:text-emerald-300 border-[#10B981]/30',
    bg: 'bg-[#10B981]/10', 
    dot: 'bg-[#10B981]' 
  },
  'Fiverr': { 
    name: 'Fiverr', 
    icon: ShoppingCart, 
    color: '#D2478A', 
    glowColor: 'rgba(236,72,153,0.25)',
    borderColor: 'hover:border-[#EC4899]/60',
    badgeClass: 'bg-[#EC4899]/10 text-pink-700 dark:text-pink-300 border-[#EC4899]/30',
    bg: 'bg-[#EC4899]/10', 
    dot: 'bg-[#EC4899]' 
  },
  'Other': { 
    name: 'Other', 
    icon: Shield, 
    color: '#BF7A10', 
    glowColor: 'rgba(245,158,11,0.25)',
    borderColor: 'hover:border-[#F59E0B]/60',
    badgeClass: 'bg-[#F59E0B]/10 text-amber-700 dark:text-amber-300 border-[#F59E0B]/30',
    bg: 'bg-[#F59E0B]/10', 
    dot: 'bg-[#F59E0B]' 
  }
};

const getPlatformBadge = (platform: string) => {
  const norm = Object.keys(PLATFORMS_CONFIG).find(k => k.toLowerCase() === (platform || '').toLowerCase());
  return norm ? PLATFORMS_CONFIG[norm] : PLATFORMS_CONFIG['Direct'];
};

const getLocalTime = (timezone: string) => {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat('en-US', { 
      hour: 'numeric', 
      minute: 'numeric',
      timeZone: timezone.includes('/') ? timezone : undefined 
    }).format(new Date());
  } catch {
    return null;
  }
};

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

export default function ClientHubClient({ initialClients = [] }: ClientHubClientProps) {
  const router = useRouter();
  const { user } = useUser();
  const { confirm } = useConfirm();
  
  const [clients, setClients] = useState(initialClients);
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [tierFilter, setTierFilter] = useState<'All' | 'VIP' | 'Growth' | 'Starter'>('All');
  const [sortBy, setSortBy] = useState<SortOption>('revenue-desc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  // Modals & Panels
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>('profile');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Create project shortcut modal from client
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [createProjectPlatform, setCreateProjectPlatform] = useState('Freelancer');

  // Client Notes State
  const [notesDraft, setNotesDraft] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  // Form State for Add / Edit
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    email: '',
    timezone: '',
    country: '',
    profileLink: '',
    profilePic: '',
    platform: 'Freelancer',
    totalSpent: 0,
    notes: '',
  });

  useEffect(() => {
    setClients(initialClients);
  }, [initialClients]);

  useEffect(() => {
    if (selectedClient) {
      setNotesDraft(selectedClient.notes || '');
    }
  }, [selectedClient]);

  // Prevent background page scrolling when modal is open
  const isAnyModalOpen = Boolean(selectedClient || isAddModalOpen || isCreateProjectOpen);
  useScrollLock(isAnyModalOpen);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Client name is required');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingClient) {
        const result = await updateMarketplaceClient(editingClient._id, formData);
        if (result.success && result.data) {
          setClients(prev => prev.map(c => c._id === editingClient._id ? { ...c, ...result.data } : c));
          if (selectedClient?._id === editingClient._id) {
            setSelectedClient((prev: any) => ({ ...prev, ...result.data }));
          }
          toast.success('Client updated successfully');
          closeModal();
        } else {
          toast.error(result.error || 'Failed to update client');
        }
      } else {
        const result = await createMarketplaceClient(formData);
        if (result.success && result.data) {
          setClients(prev => [{ ...result.data, totalSpent: 0, projectCount: 0, projects: [] }, ...prev]);
          toast.success(`Client "${result.data.name}" added!`);
          closeModal();
        } else {
          toast.error(result.error || 'Failed to add client');
        }
      }
    } catch {
      toast.error('An unexpected error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (client: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingClient(client);
    setFormData({
      name: client.name || '',
      company: client.company || '',
      email: client.email || '',
      timezone: client.timezone || '',
      country: client.country || '',
      profileLink: client.profileLink || '',
      profilePic: client.profilePic || '',
      platform: client.platform || 'Freelancer',
      totalSpent: client.totalSpent || 0,
      notes: client.notes || '',
    });
    setIsAddModalOpen(true);
  };

  const closeModal = () => {
    setIsAddModalOpen(false);
    setEditingClient(null);
    setFormData({
      name: '',
      company: '',
      email: '',
      timezone: '',
      country: '',
      profileLink: '',
      profilePic: '',
      platform: 'Freelancer',
      totalSpent: 0,
      notes: '',
    });
  };

  const handleCountryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const country = e.target.value;
    let timezone = formData.timezone;
    const tz = countryToTimezoneMap[country.toLowerCase().trim()];
    if (tz) timezone = tz;
    setFormData({ ...formData, country, timezone });
  };

  const handleDeleteClient = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isConfirmed = await confirm({
      title: 'Delete Client Record?',
      message: 'Are you sure you want to delete this client? This action cannot be undone.',
      danger: true,
      confirmText: 'Delete Client',
    });
    if (!isConfirmed) return;

    try {
      const result = await deleteMarketplaceClient(id);
      if (result.success) {
        setClients(prev => prev.filter(c => c._id !== id));
        if (selectedClient?._id === id) setSelectedClient(null);
        toast.success('Client deleted');
      } else {
        toast.error(result.error || 'Failed to delete client');
      }
    } catch {
      toast.error('Error deleting client');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedClient) return;
    setIsSavingNotes(true);
    try {
      const res = await updateMarketplaceClient(selectedClient._id, { notes: notesDraft });
      if (res.success && res.data) {
        setClients(prev => prev.map(c => c._id === selectedClient._id ? { ...c, notes: notesDraft } : c));
        setSelectedClient((prev: any) => ({ ...prev, notes: notesDraft }));
        toast.success('Notes saved');
      } else {
        toast.error('Failed to save notes');
      }
    } catch {
      toast.error('An error occurred');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleCopyEmail = (email: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    toast.success('Email copied to clipboard');
    setTimeout(() => setCopiedEmail(null), 2000);
  };

  const handleExportCSV = () => {
    if (clients.length === 0) {
      toast.error('No clients to export');
      return;
    }

    const headers = ['Name', 'Company', 'Email', 'Platform', 'Country', 'Timezone', 'Total Spent', 'Projects', 'Created At'];
    const rows = clients.map(c => [
      `"${c.name || ''}"`,
      `"${c.company || ''}"`,
      `"${c.email || ''}"`,
      `"${c.platform || ''}"`,
      `"${c.country || ''}"`,
      `"${c.timezone || ''}"`,
      c.totalSpent || 0,
      c.projectCount || (c.projects ? c.projects.length : 0),
      `"${fmtDate(c.createdAt)}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `marketplace_clients_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Exported clients to CSV');
  };

  // ── Filtered & Sorted Clients ─────────────────────────────────────────────
  const filteredClients = useMemo(() => {
    return clients.filter(client => {
      if (user?.role === 'marketplace_team' && client.platform === 'Direct') return false;
      
      // Platform filter
      if (platformFilter !== 'All') {
        if ((client.platform || '').toLowerCase() !== platformFilter.toLowerCase()) return false;
      }

      // Spending tier filter
      const spent = client.totalSpent || 0;
      if (tierFilter === 'VIP' && spent < 5000) return false;
      if (tierFilter === 'Growth' && (spent < 1000 || spent >= 5000)) return false;
      if (tierFilter === 'Starter' && spent >= 1000) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = client.name?.toLowerCase().includes(q);
        const companyMatch = client.company?.toLowerCase().includes(q);
        const emailMatch = client.email?.toLowerCase().includes(q);
        const countryMatch = client.country?.toLowerCase().includes(q);
        const notesMatch = client.notes?.toLowerCase().includes(q);
        if (!nameMatch && !companyMatch && !emailMatch && !countryMatch && !notesMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'revenue-desc') return (b.totalSpent || 0) - (a.totalSpent || 0);
      if (sortBy === 'revenue-asc') return (a.totalSpent || 0) - (b.totalSpent || 0);
      if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'newest') return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (sortBy === 'projects-desc') return (b.projectCount || b.projects?.length || 0) - (a.projectCount || a.projects?.length || 0);
      return 0;
    });
  }, [clients, platformFilter, tierFilter, searchQuery, sortBy, user]);

  // Reset pagination to page 1 whenever filters or search query change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, platformFilter, tierFilter, sortBy]);

  const totalItems = filteredClients.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedClients = useMemo(() => {
    const startIndex = (validPage - 1) * ITEMS_PER_PAGE;
    return filteredClients.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredClients, validPage]);

  // ── KPI Telemetry Calculations ────────────────────────────────────────────
  const totalRevenue = clients.reduce((acc, c) => acc + (c.totalSpent || 0), 0);
  const vipCount = clients.filter(c => (c.totalSpent || 0) >= 5000).length;
  const avgSpent = clients.length > 0 ? Math.round(totalRevenue / clients.length) : 0;
  
  const uniqueCountries = useMemo(() => {
    const set = new Set(clients.map(c => c.country?.trim()).filter(Boolean));
    return set.size;
  }, [clients]);

  const platformCounts = useMemo(() => {
    const counts: Record<string, number> = { Freelancer: 0, Direct: 0, Upwork: 0, Fiverr: 0 };
    clients.forEach(c => {
      const p = c.platform || 'Direct';
      if (counts[p] !== undefined) counts[p]++;
      else counts['Direct']++;
    });
    return counts;
  }, [clients]);

  return (
    <div className="text-primary">
      

      <div className="mx-auto w-full max-w-[1600px] space-y-5">

        {/* ── Page Header & Telemetry Actions ───────────────────────────────── */}
        <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-4">
          
          {/* Navigation Breadcrumb Bar */}
          

          {/* Dynamic Channel Header Banner (Unified Card matching Executive Hub) */}
          <PageHeader title="Clients" note={`${clients.length} clients across every channel`}>
            <Link href="/marketplace" className={quietButton}><ArrowLeft className="h-4 w-4" /> Marketplace</Link>
            <button type="button" onClick={() => setIsAddModalOpen(true)} className={primaryButton}><Plus className="h-4 w-4" /> Add client</button>
          </PageHeader>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clients or projects"
                aria-label="Search clients"
                className={`${fieldClass} pl-9`}
              />
            </div>
            <Tabs label="View" value={viewMode} onChange={setViewMode} items={[{ id: 'grid', label: 'Cards' }, { id: 'table', label: 'Table' }]} />
          </div>

          {/* ── Executive KPI Telemetry Cards (Dashboard Elevation) ── */}
          <Figures
            items={[
              { label: 'Clients', value: clients.length, note: Object.entries(platformCounts).filter(([, n]) => n > 0).map(([name, n]) => `${n} ${name}`).join(', ') },
              { label: 'Spent so far', value: fmtCurrency(totalRevenue), note: `${fmtCurrency(avgSpent)} per client on average` },
              { label: 'Over $5,000', value: vipCount, onClick: () => setTierFilter('VIP'), active: tierFilter === 'VIP' },
              { label: 'Countries', value: uniqueCountries },
            ]}
          />

          {/* ── Secondary Platform & Tier Filter Toolbar ─────────────────────── */}
          <div className="p-4 bg-surface border border-line rounded-2xl space-y-3.5 shadow-sm dark:shadow-lg">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              
              {/* Platform Pills */}
              <div className="flex items-center gap-1 p-1 bg-surface-raised border border-line rounded-xl overflow-x-auto scrollbar-none">
                {['All', 'Freelancer', 'Direct', 'Upwork', 'Fiverr'].map(p => {
                  if (user?.role === 'marketplace_team' && p === 'Direct') return null;
                  const isSelected = platformFilter.toLowerCase() === p.toLowerCase();
                  const pConf = p === 'All' ? null : PLATFORMS_CONFIG[p];
                  return (
                    <button
                      key={p}
                      onClick={() => setPlatformFilter(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                        isSelected 
                          ? 'bg-surface text-primary border border-line shadow-sm' 
                          : 'text-slate-600 dark:text-secondary hover:text-primary hover:bg-surface-raised'
                      }`}
                      style={{
                        borderColor: isSelected && pConf ? pConf.color : undefined,
                        color: isSelected && pConf ? pConf.color : undefined
                      }}
                    >
                      {pConf && <pConf.icon size={12} />}
                      <span>{p === 'Direct' ? 'Direct Client' : p}</span>
                    </button>
                  );
                })}
              </div>

              {/* Controls: Tier Filter, Sort, & Export CSV */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Tier Filter */}
                <select
                  value={tierFilter}
                  onChange={(e: any) => setTierFilter(e.target.value)}
                  className="bg-surface-raised border border-line rounded-xl px-3 py-2 text-xs font-heading font-bold text-slate-700 dark:text-secondary focus:text-slate-900 dark:focus:text-white outline-none cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all"
                >
                  <option value="All">All sizes</option>
                  <option value="VIP">Over $5,000</option>
                  <option value="Growth">$1,000 to $5,000</option>
                  <option value="Starter">Under $1,000</option>
                </select>

                {/* Sort Filter */}
                <select
                  value={sortBy}
                  onChange={(e: any) => setSortBy(e.target.value)}
                  className="bg-surface-raised border border-line rounded-xl px-3 py-2 text-xs font-heading font-bold text-slate-700 dark:text-secondary focus:text-slate-900 dark:focus:text-white outline-none cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all"
                >
                  <option value="revenue-desc">Highest spend</option>
                  <option value="revenue-asc">Lowest spend</option>
                  <option value="projects-desc">Most Projects</option>
                  <option value="newest">Newest Added</option>
                  <option value="name-asc">Name (A-Z)</option>
                </select>

                {/* Export CSV Button */}
                <button 
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-heading font-bold bg-surface-raised hover:bg-surface-raised text-slate-700 dark:text-secondary hover:text-primary border border-line hover:border-black/20 dark:hover:border-white/20 transition-all cursor-pointer shadow-sm"
                  title="Export Clients to CSV"
                >
                  <DownloadCloud size={14} />
                  <span>Export CSV</span>
                </button>
              </div>

            </div>

            {/* Active Filters Summary */}
            <div className="flex items-center justify-between text-[13px] text-secondary pt-1 border-t border-line">
              <div>
                Showing <span className="text-primary font-bold">{totalItems === 0 ? 0 : (validPage - 1) * ITEMS_PER_PAGE + 1} - {Math.min(validPage * ITEMS_PER_PAGE, totalItems)}</span> of <span className="text-primary font-bold">{totalItems}</span> clients (<span className="font-bold text-primary">{clients.length}</span> total)
              </div>
              {(searchQuery || platformFilter !== 'All' || tierFilter !== 'All') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setPlatformFilter('All');
                    setTierFilter('All');
                  }}
                  className="text-brand-ink hover:underline font-bold"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

        </motion.div>

        {/* ── Main Content: Grid vs Table View ──────────────────────────────── */}
        {filteredClients.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-12 md:p-16 rounded-3xl bg-surface border border-line text-center flex flex-col items-center justify-center shadow-sm dark:shadow-xl"
          >
            <div className="w-16 h-16 rounded-2xl bg-surface-raised border border-line flex items-center justify-center text-secondary mb-4">
              <Users size={28} />
            </div>
            <h3 className="text-base sm:text-lg font-heading font-bold text-primary mb-1">
              No clients matched your criteria
            </h3>
            <p className="text-xs text-secondary max-w-sm mb-6">
              Try adjusting your search query, platform filter, or add a new client to your CRM database.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold transition-all"
            >
              <Plus size={14} /> Add New Client
            </button>
          </motion.div>
        ) : viewMode === 'grid' ? (
          /* ── GRID VIEW (CARDS WITH EXACT SYSTEM DESIGN & HOVER EFFECTS) ── */
          <motion.div 
            variants={containerVariants} 
            initial="hidden" 
            animate="show"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4"
          >
            {paginatedClients.map((client: any) => {
              const pBadge = getPlatformBadge(client.platform);
              const localTime = getLocalTime(client.timezone);
              const projectCount = client.projectCount || (client.projects ? client.projects.length : 0);

              return (
                <motion.div
                  key={client._id}
                  variants={itemVariants}
                  onClick={() => setSelectedClient(client)}
                  className={`group glass-card rounded-2xl p-5 md:p-6 min-h-[220px] flex flex-col justify-between cursor-pointer relative overflow-hidden transition-all duration-300 bg-surface border border-line hover:border-black/25 dark:hover:border-white/25 shadow-sm ${pBadge.borderColor}`}
                >



                  {/* Left Accent Bar (Dashboard Signature) */}
                  <div 
                    className="absolute left-0 top-6 bottom-6 w-[3px] rounded-r-full transition-all duration-300 opacity-80 group-hover:opacity-100"
                    style={{
                      backgroundColor: pBadge.color,
                    }}
                  />

                  {/* Card Header: Avatar & Platform Badge */}
                  <div className="relative z-10">
                    <div className="flex items-start justify-between gap-3 mb-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        {client.profilePic ? (
                          <img 
                            src={client.profilePic} 
                            alt={client.name} 
                            className="w-10 h-10 rounded-xl object-cover border border-line shrink-0 shadow-sm group-hover:border-black/20 dark:group-hover:border-white/30 transition-all duration-300"
                          />
                        ) : (
                          <div 
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-heading font-extrabold text-xs shrink-0 shadow-sm transition-all duration-300 "
                            style={{
                              backgroundColor: `${pBadge.color}15`,
                              border: `1px solid ${pBadge.color}35`,
                              color: `color-mix(in srgb, ${pBadge.color} 65%, var(--text-primary))`,
                            }}
                          >
                            {getInitials(client.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-heading font-extrabold text-primary truncate transition-all duration-300">
                            <span className="transition-all group-hover:text-brand-ink">
                              {client.name}
                            </span>
                          </h3>
                          <p className="text-[13px] text-secondary truncate flex items-center gap-1 mt-0.5">
                            {client.company ? (
                              <>
                                <Building2 size={11} className="shrink-0 text-secondary/70" />
                                <span className="truncate">{client.company}</span>
                              </>
                            ) : (
                              <span className="text-[13px] font-bold text-secondary/70">Individual Client</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Platform Pill */}
                      <span 
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[13px] font-bold shrink-0 border ${pBadge.bg} ${pBadge.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${pBadge.dot}`} />
                        {client.platform || 'Direct'}
                      </span>
                    </div>

                    {/* Metadata & Location / Local Time */}
                    <div className="space-y-1.5 py-2.5 border-y border-line text-xs text-secondary">
                      {/* Location & Time */}
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="flex items-center gap-1.5 truncate">
                          <Globe size={12} className="text-secondary/70 shrink-0" />
                          <span className="truncate">{client.country || 'International'}</span>
                        </span>
                        {localTime ? (
                          <span className="text-cyan-800 dark:text-brand-ink text-[13px] font-bold">
                            {localTime}
                          </span>
                        ) : client.timezone ? (
                          <span className="text-secondary text-[13px]">
                            {client.timezone}
                          </span>
                        ) : null}
                      </div>

                      {/* Email */}
                      {client.email && (
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="flex items-center gap-1.5 truncate text-secondary hover:text-primary">
                            <Mail size={12} className="text-secondary/70 shrink-0" />
                            <span className="truncate">{client.email}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyEmail(client.email, e)}
                            className="p-1 text-secondary hover:text-brand-ink transition-colors"
                            title="Copy Email"
                          >
                            {copiedEmail === client.email ? <Check size={11} className="text-emerald-700 dark:text-emerald-300" /> : <Copy size={11} />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer: Financial Telemetry & Quick Actions */}
                  <div className="pt-3.5 mt-2 relative z-10">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <div className="text-[13px] font-heading font-bold text-secondary">
                          Spent
                        </div>
                        <div className="text-base tabular-nums font-extrabold text-emerald-700 dark:text-emerald-300">
                          {fmtCurrency(client.totalSpent)}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[13px] font-heading font-bold text-secondary">
                          Contracts
                        </div>
                        <div className="text-xs tabular-nums font-bold text-primary">
                          {projectCount} Project{projectCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>

                    {/* Quick Button Toolbar */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-line">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClient(client);
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-surface-raised hover:bg-brand/10 dark:hover:bg-brand/20 text-slate-700 dark:text-secondary hover:text-brand-ink text-[13px] font-heading font-bold transition-all flex items-center justify-center gap-1 border border-line hover:border-indigo-300 dark:hover:border-brand/40"
                      >
                        <FileText size={12} /> Details
                      </button>

                      {client.profileLink && (
                        <a
                          href={client.profileLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 rounded-lg bg-surface-raised hover:bg-surface-raised text-slate-600 dark:text-secondary hover:text-primary transition-colors border border-line"
                          title="Open Platform Profile"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={(e) => openEditModal(client, e)}
                        className="p-1.5 rounded-lg bg-surface-raised hover:bg-surface-raised text-slate-600 dark:text-secondary hover:text-primary transition-colors border border-line"
                        title="Edit Client"
                      >
                        <Edit2 size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteClient(client._id, e)}
                        className="p-1.5 rounded-lg bg-surface-raised hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-600 dark:text-secondary hover:text-rose-600 dark:hover:text-rose-400 transition-colors border border-line hover:border-rose-200 dark:hover:border-rose-500/30"
                        title="Delete Client"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          /* ── TABLE VIEW (TELEMETRY TABLE) ── */
          <div className="overflow-hidden bg-surface border border-line rounded-2xl shadow-sm dark:shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-surface-raised border-b border-line">
                  <tr>
                    <th className="pl-5 pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[220px]">
                      Client & Company
                    </th>
                    <th className="pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[120px]">
                      Platform
                    </th>
                    <th className="pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[160px]">
                      Location & Time
                    </th>
                    <th className="pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[180px] hidden md:table-cell">
                      Contact Info
                    </th>
                    <th className="pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[100px] text-center">
                      Contracts
                    </th>
                    <th className="pr-4 py-3.5 text-[13px] font-heading font-bold text-secondary min-w-[130px] text-right">
                      Spent
                    </th>
                    <th className="pr-5 py-3.5 text-[13px] font-heading font-bold text-secondary text-right w-24">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5">
                  <AnimatePresence>
                    {paginatedClients.map((client: any) => {
                      const pBadge = getPlatformBadge(client.platform);
                      const localTime = getLocalTime(client.timezone);
                      const projectCount = client.projectCount || (client.projects ? client.projects.length : 0);

                      return (
                        <motion.tr
                          key={client._id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          onClick={() => setSelectedClient(client)}
                          className="hover:bg-surface-raised transition-colors cursor-pointer group"
                        >
                          {/* Client & Avatar */}
                          <td className="pl-5 pr-4 py-3.5">
                            <div className="flex items-center gap-3">
                              {client.profilePic ? (
                                <img 
                                  src={client.profilePic} 
                                  alt="" 
                                  className="w-9 h-9 rounded-xl object-cover border border-line shrink-0 shadow-sm" 
                                />
                              ) : (
                                <div 
                                  className="w-9 h-9 rounded-xl flex items-center justify-center font-heading font-bold text-xs shrink-0 shadow-sm"
                                  style={{
                                    backgroundColor: `${pBadge.color}15`,
                                    border: `1px solid ${pBadge.color}35`,
                                    color: `color-mix(in srgb, ${pBadge.color} 65%, var(--text-primary))`
                                  }}
                                >
                                  {getInitials(client.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-heading font-bold text-primary truncate group-hover:text-brand-ink transition-colors text-xs">
                                  {client.name}
                                </p>
                                <p className="text-[13px] text-secondary truncate flex items-center gap-1 mt-0.5">
                                  {client.company ? (
                                    <>
                                      <Building2 size={10} className="shrink-0" /> {client.company}
                                    </>
                                  ) : (
                                    <span className="text-[13px] text-secondary/70">Individual</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Platform */}
                          <td className="pr-4 py-3.5">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-bold border ${pBadge.bg} ${pBadge.badgeClass}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${pBadge.dot}`} />
                              {client.platform || 'Direct'}
                            </span>
                          </td>

                          {/* Location & Time */}
                          <td className="pr-4 py-3.5">
                            <div className="flex flex-col">
                              <span className="text-xs text-primary flex items-center gap-1.5 truncate">
                                <Globe size={12} className="text-secondary shrink-0" />
                                <span className="truncate">{client.country || '—'}</span>
                              </span>
                              {localTime && (
                                <span className="text-[13px] font-bold text-cyan-800 dark:text-brand-ink pl-4 mt-0.5">
                                  🕙 {localTime}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Contact */}
                          <td className="pr-4 py-3.5 hidden md:table-cell">
                            {client.email ? (
                              <div className="flex items-center gap-1.5 text-xs text-secondary hover:text-primary">
                                <Mail size={12} className="shrink-0" />
                                <span className="truncate">{client.email}</span>
                              </div>
                            ) : (
                              <span className="text-secondary/50 text-[13px]">—</span>
                            )}
                          </td>

                          {/* Contracts Count */}
                          <td className="pr-4 py-3.5 text-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-surface-raised border border-line text-xs tabular-nums font-bold text-primary">
                              <FolderKanban size={11} className="text-secondary" /> {projectCount}
                            </span>
                          </td>

                          {/* Spent */}
                          <td className="pr-4 py-3.5 text-right tabular-nums font-extrabold text-emerald-700 dark:text-emerald-300 text-xs">
                            {fmtCurrency(client.totalSpent)}
                          </td>

                          {/* Actions */}
                          <td className="pr-5 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedClient(client)}
                                className="p-1.5 rounded-lg bg-surface-raised hover:bg-surface-raised text-slate-600 dark:text-secondary hover:text-primary transition-colors"
                                title="Open details"
                              >
                                <FileText size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => openEditModal(client, e)}
                                className="p-1.5 rounded-lg bg-surface-raised hover:bg-surface-raised text-slate-600 dark:text-secondary hover:text-primary transition-colors"
                                title="Edit"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteClient(client._id, e)}
                                className="p-1.5 rounded-lg bg-surface-raised hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-600 dark:text-secondary hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGINATION CONTROLS (MAX 12 CLIENTS PER PAGE) */}
        {/* ========================================================================= */}
        {filteredClients.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-5 pb-8 border-t border-line">
            {/* Range counter */}
            <div className="text-xs tabular-nums text-secondary">
              Showing <span className="font-bold text-primary">{(validPage - 1) * ITEMS_PER_PAGE + 1}</span> - <span className="font-bold text-primary">{Math.min(validPage * ITEMS_PER_PAGE, totalItems)}</span> of <span className="font-bold text-primary">{totalItems}</span> clients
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
                            ? 'bg-brand text-white scale-105 font-extrabold'
                            : 'bg-surface border border-line text-secondary hover:text-primary hover:border-black/20 dark:hover:border-white/20'
                        }`}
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

        {/* ── Slide-Over Dossier Drawer (Client Details) ────────────────────── */}
        <AnimatePresence>
          {selectedClient && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/55" onClick={() => setSelectedClient(null)} />

              {/* Dossier Modal Box */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ type: "spring", damping: 28, stiffness: 320 }}
                className="relative w-full max-w-2xl my-auto bg-surface border border-line rounded-3xl flex flex-col overflow-hidden z-10 max-h-[92vh] overscroll-contain"
                onClick={(e) => e.stopPropagation()}
              >

                {/* Dossier Header */}
                <div className="p-5 md:p-6 border-b border-line bg-surface-raised">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      {selectedClient.profilePic ? (
                        <img 
                          src={selectedClient.profilePic} 
                          alt="" 
                          className="w-14 h-14 rounded-2xl object-cover border border-line shadow-md shrink-0" 
                        />
                      ) : (
                        <div 
                          className="w-14 h-14 rounded-2xl flex items-center justify-center font-heading font-extrabold text-xl shadow-md shrink-0"
                          style={{
                            backgroundColor: `${getPlatformBadge(selectedClient.platform).color}15`,
                            border: `1px solid ${getPlatformBadge(selectedClient.platform).color}35`,
                            color: getPlatformBadge(selectedClient.platform).color
                          }}
                        >
                          {getInitials(selectedClient.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-lg md:text-xl font-heading font-extrabold text-primary tracking-tight truncate">
                            {selectedClient.name}
                          </h2>
                          <span 
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[13px] font-bold border ${getPlatformBadge(selectedClient.platform).bg} ${getPlatformBadge(selectedClient.platform).badgeClass}`}
                          >
                            {selectedClient.platform || 'Direct'}
                          </span>
                        </div>
                        <p className="text-xs font-sans text-secondary mt-0.5 flex items-center gap-1.5">
                          {selectedClient.company ? (
                            <>
                              <Building2 size={12} className="text-secondary/80" /> {selectedClient.company}
                            </>
                          ) : (
                            <span>Individual Client</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <button 
                      onClick={() => setSelectedClient(null)} 
                      className="p-2 rounded-xl bg-surface-raised hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-600 dark:text-secondary hover:text-rose-600 dark:hover:text-rose-400 border border-line hover:border-rose-200 dark:hover:border-rose-500/30 transition-colors shrink-0"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Top Metric Callouts */}
                  <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-line">
                    <div className="p-3 rounded-xl bg-surface-raised border border-line">
                      <div className="text-[13px] font-heading font-bold text-secondary">
                        Spent so far
                      </div>
                      <div className="text-lg tabular-nums font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        {fmtCurrency(selectedClient.totalSpent)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface-raised border border-line">
                      <div className="text-[13px] font-heading font-bold text-secondary">
                        Associated Projects
                      </div>
                      <div className="text-lg tabular-nums font-extrabold text-primary mt-0.5">
                        {selectedClient.projectCount || selectedClient.projects?.length || 0} Contracts
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tabs Selector */}
                <div className="flex items-center border-b border-line px-5 md:px-6 bg-surface-raised">
                  {[
                    { key: 'profile' as const, label: 'Overview & Contracts', icon: UserIcon },
                    { key: 'notes' as const, label: 'Strategic CRM Notes', icon: StickyNote },
                    { key: 'timeline' as const, label: 'Activity Timeline', icon: Activity }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => setPanelTab(tab.key)}
                      className={`relative flex items-center gap-2 px-4 py-3 text-xs font-heading font-bold transition-all ${
                        panelTab === tab.key 
                          ? 'text-primary' 
                          : 'text-slate-600 dark:text-secondary hover:text-primary'
                      }`}
                    >
                      <tab.icon size={13} />
                      <span>{tab.label}</span>
                      {panelTab === tab.key && (
                        <motion.div 
                          layoutId="clientPanelTabGlow" 
                          className="absolute bottom-0 left-0 right-0 h-[2px] bg-brand" 
                        />
                      )}
                    </button>
                  ))}
                </div>

                {/* Tab Body */}
                <div className="p-5 md:p-6 overflow-y-auto max-h-[55vh] custom-scrollbar space-y-5 overscroll-contain">
                  <AnimatePresence mode="wait">
                    
                    {/* TAB 1: OVERVIEW & ASSOCIATED CONTRACTS */}
                    {panelTab === 'profile' && (
                      <motion.div
                        key="tab-profile"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className="space-y-5"
                      >
                        {/* Contact Information Card */}
                        <div>
                          <h4 className="text-[13px] font-heading font-bold text-secondary mb-2.5">
                            Client Details & Location
                          </h4>
                          <div className="p-4 rounded-2xl bg-surface-raised border border-line space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <span className="text-[13px] text-secondary block">Email Address</span>
                                <span className="text-xs tabular-nums text-primary font-medium break-all">
                                  {selectedClient.email || 'Not provided'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[13px] text-secondary block">Location & Country</span>
                                <span className="text-xs text-primary font-medium flex items-center gap-1 mt-0.5">
                                  <Globe size={12} className="text-brand-ink" /> {selectedClient.country || 'International'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[13px] text-secondary block">Timezone & Local Clock</span>
                                <span className="text-xs tabular-nums text-brand-ink font-bold mt-0.5 block">
                                  {selectedClient.timezone ? `${selectedClient.timezone}` : 'UTC'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[13px] text-secondary block">Added to CRM</span>
                                <span className="text-xs tabular-nums text-primary font-medium mt-0.5 block">
                                  {fmtDate(selectedClient.createdAt)}
                                </span>
                              </div>
                            </div>

                            {selectedClient.profileLink && (
                              <div className="pt-2 border-t border-line">
                                <a
                                  href={selectedClient.profileLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-raised hover:bg-surface-raised text-xs font-heading font-bold text-brand-ink border border-line transition-colors"
                                >
                                  <span>View {selectedClient.platform} Profile</span>
                                  <ExternalLink size={12} />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Associated Projects List */}
                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <h4 className="text-[13px] font-heading font-bold text-secondary">
                              Associated Contracts ({selectedClient.projects?.length || 0})
                            </h4>
                            <button
                              type="button"
                              onClick={() => {
                                setCreateProjectPlatform(selectedClient.platform || 'Freelancer');
                                setIsCreateProjectOpen(true);
                              }}
                              className="text-[13px] font-heading font-bold text-brand-ink hover:underline flex items-center gap-1"
                            >
                              <Plus size={11} /> Create Project
                            </button>
                          </div>

                          {selectedClient.projects && selectedClient.projects.length > 0 ? (
                            <div className="space-y-2">
                              {selectedClient.projects.map((proj: any) => (
                                <div
                                  key={proj._id}
                                  className="p-3.5 rounded-xl bg-surface-raised border border-line hover:border-black/20 dark:hover:border-white/20 transition-all flex items-center justify-between gap-3 group"
                                >
                                  <div className="min-w-0">
                                    <h5 className="text-xs font-heading font-bold text-primary group-hover:text-brand-ink transition-colors truncate">
                                      {proj.title}
                                    </h5>
                                    <div className="flex items-center gap-2 mt-1 text-[13px] text-secondary">
                                      <span className="px-1.5 py-0.5 rounded bg-surface-raised text-primary">
                                        {proj.platform}
                                      </span>
                                      <span>·</span>
                                      <span className={proj.status === 'Completed' ? 'text-emerald-700 dark:text-emerald-300' : 'text-brand-ink'}>
                                        {proj.status}
                                      </span>
                                      <span>·</span>
                                      <span>{fmtDate(proj.createdAt)}</span>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="text-xs tabular-nums font-bold text-emerald-700 dark:text-emerald-300 block">
                                      {proj.budget || fmtCurrency(proj.earned)}
                                    </span>
                                    <Link
                                      href={`/marketplace/${(proj.platform || 'freelancer').toLowerCase()}/${proj._id}`}
                                      className="text-[13px] text-secondary hover:text-primary inline-flex items-center gap-0.5 mt-0.5"
                                    >
                                      Details <ChevronRight size={11} />
                                    </Link>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="p-5 rounded-2xl bg-surface-raised border border-line text-center text-xs text-secondary">
                              No active or past contracts linked to this client yet.
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}

                    {/* TAB 2: STRATEGIC NOTES */}
                    {panelTab === 'notes' && (
                      <motion.div
                        key="tab-notes"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <label className="text-[13px] font-heading font-bold text-secondary">
                            Client Preferences, Meeting Logs & Brief
                          </label>
                          <span className="text-[13px] text-secondary">
                            {notesDraft.length} characters
                          </span>
                        </div>
                        <textarea
                          rows={10}
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                          placeholder="Record project briefs, negotiation notes, preferred communication channels, hourly rates, or delivery expectations..."
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-2xl p-4 text-xs text-primary placeholder:text-secondary outline-none transition-colors resize-none leading-relaxed font-sans"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={handleSaveNotes}
                            disabled={isSavingNotes || notesDraft === (selectedClient.notes || '')}
                            className="px-5 py-2 rounded-xl bg-brand hover:brightness-110 disabled:opacity-40 text-xs font-heading font-bold text-white transition-all flex items-center gap-1.5"
                          >
                            <Sparkles size={13} />
                            <span>{isSavingNotes ? 'Saving...' : 'Save Notes'}</span>
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* TAB 3: ACTIVITY TIMELINE */}
                    {panelTab === 'timeline' && (
                      <motion.div
                        key="tab-timeline"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className="space-y-4"
                      >
                        <h4 className="text-[13px] font-heading font-bold text-secondary">
                          History
                        </h4>
                        <div className="space-y-3">
                          <div className="p-3.5 rounded-xl bg-surface-raised border border-line flex items-start gap-3">
                            <div className="w-7 h-7 rounded-lg bg-brand/15 text-brand-ink flex items-center justify-center shrink-0 mt-0.5">
                              <UserIcon size={14} />
                            </div>
                            <div>
                              <p className="text-xs font-heading font-bold text-primary">Client Account Created</p>
                              <p className="text-[13px] text-secondary mt-0.5">{fmtDate(selectedClient.createdAt)}</p>
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-surface-raised border border-line flex items-start gap-3">
                            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                              <Clock size={14} />
                            </div>
                            <div>
                              <p className="text-xs font-heading font-bold text-primary">Last Modified</p>
                              <p className="text-[13px] text-secondary mt-0.5">{fmtDate(selectedClient.updatedAt)}</p>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                  </AnimatePresence>
                </div>

                {/* Dossier Footer Toolbar */}
                <div className="p-4 md:px-6 md:py-4 border-t border-line bg-surface-raised flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={(e) => handleDeleteClient(selectedClient._id, e)}
                    className="px-3.5 py-2 rounded-xl text-xs font-heading font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors border border-transparent hover:border-rose-200 dark:hover:border-rose-500/30 flex items-center gap-1.5"
                  >
                    <Trash2 size={13} /> Delete Client
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedClient)}
                      className="px-4 py-2 rounded-xl bg-surface-raised hover:bg-surface-raised text-xs font-heading font-bold text-primary border border-line transition-colors flex items-center gap-1.5"
                    >
                      <Edit2 size={13} /> Edit Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateProjectPlatform(selectedClient.platform || 'Freelancer');
                        setIsCreateProjectOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-brand hover:brightness-110 text-xs font-heading font-bold text-white transition-all flex items-center gap-1.5"
                    >
                      <Plus size={13} /> New Project
                    </button>
                  </div>
                </div>

              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ── Add / Edit Client Modal ───────────────────────────────────────── */}
        <AnimatePresence>
          {isAddModalOpen && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/55" onClick={closeModal} />

              {/* Modal Box */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ type: "spring", damping: 28, stiffness: 320 }}
                className="relative w-full max-w-2xl my-auto bg-surface border border-line rounded-3xl flex flex-col overflow-hidden z-10 overscroll-contain"
                onClick={(e) => e.stopPropagation()}
              >

                {/* Header */}
                <div className="p-5 md:p-6 border-b border-line bg-surface-raised flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-11 h-11 rounded-xl flex items-center justify-center shadow-sm shrink-0"
                      style={{
                        backgroundColor: `${getPlatformBadge(formData.platform).color}15`,
                        border: `1px solid ${getPlatformBadge(formData.platform).color}35`,
                        color: getPlatformBadge(formData.platform).color,
                      }}
                    >
                      {editingClient ? <Edit2 size={20} /> : <UserIcon size={20} />}
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-heading font-extrabold text-primary tracking-tight">
                        {editingClient ? 'Edit Client Profile' : 'Add New Marketplace Client'}
                      </h2>
                      <p className="text-xs text-secondary mt-0.5">
                        Name, platform and how to reach them
                      </p>
                    </div>
                  </div>

                  <button 
                    onClick={closeModal} 
                    className="p-2 rounded-xl bg-surface-raised hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-600 dark:text-secondary hover:text-rose-600 dark:hover:text-rose-400 border border-line hover:border-rose-200 dark:hover:border-rose-500/30 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Form */}
                <form id="client-form" onSubmit={handleSaveClient} className="p-5 md:p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar overscroll-contain">
                  
                  {/* Platform Selector */}
                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                      Platform Channel
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {['Freelancer', 'Direct', 'Upwork', 'Fiverr'].map(p => {
                        if (user?.role === 'marketplace_team' && p === 'Direct') return null;
                        const pConf = PLATFORMS_CONFIG[p];
                        const PIcon = pConf.icon;
                        const isSelected = formData.platform.toLowerCase() === p.toLowerCase();
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setFormData({ ...formData, platform: p })}
                            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-heading font-bold transition-all border ${
                              isSelected 
                                ? 'bg-brand/10 text-brand-ink border-brand/25 dark:border-white/30 shadow-sm' 
                                : 'bg-surface-raised text-slate-700 dark:text-secondary hover:text-primary border-line hover:border-black/20 dark:hover:border-white/15'
                            }`}
                            style={{
                              borderColor: isSelected ? pConf.color : undefined,
                            }}
                          >
                            <PIcon size={14} style={{ color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))` }} />
                            <span>{p === 'Direct' ? 'Direct Client' : p}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Name & Company */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Client Name <span className="text-rose-700 dark:text-rose-300">*</span>
                      </label>
                      <div className="relative">
                        <UserIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={e => setFormData({ ...formData, name: e.target.value })}
                          placeholder="e.g. Sarah Jenkins"
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Company / Brand Name
                      </label>
                      <div className="relative">
                        <Building2 size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="text"
                          value={formData.company}
                          onChange={e => setFormData({ ...formData, company: e.target.value })}
                          placeholder="e.g. Apex Digital Corp"
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Email & Country */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="email"
                          value={formData.email}
                          onChange={e => setFormData({ ...formData, email: e.target.value })}
                          placeholder="sarah@apexdigital.com"
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Country (Auto Timezone)
                      </label>
                      <div className="relative">
                        <Globe size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="text"
                          value={formData.country}
                          onChange={handleCountryChange}
                          placeholder="e.g. United States, Germany, UAE"
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Timezone */}
                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                      Timezone Identifier
                    </label>
                    <div className="relative">
                      <Clock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                      <input
                        type="text"
                        value={formData.timezone}
                        onChange={e => setFormData({ ...formData, timezone: e.target.value })}
                        placeholder="e.g. America/New_York or EST (UTC-5)"
                        className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary tabular-nums placeholder:text-secondary outline-none transition-colors"
                      />
                    </div>
                  </div>

                  {/* Profile URL & Avatar URL */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Platform Profile URL
                      </label>
                      <div className="relative">
                        <LinkIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="url"
                          value={formData.profileLink}
                          onChange={e => setFormData({ ...formData, profileLink: e.target.value })}
                          placeholder="https://freelancer.com/u/clientname"
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Avatar Image URL (Optional)
                      </label>
                      <div className="relative">
                        <ImageIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        <input
                          type="url"
                          value={formData.profilePic}
                          onChange={e => setFormData({ ...formData, profilePic: e.target.value })}
                          placeholder="https://..."
                          className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-10 pr-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                      Initial Notes / Scope Brief
                    </label>
                    <textarea
                      rows={3}
                      value={formData.notes}
                      onChange={e => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="Brief notes about the client, project preferences, or contract details..."
                      className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl p-3 text-xs text-primary placeholder:text-secondary outline-none transition-colors resize-none leading-relaxed"
                    />
                  </div>

                </form>

                {/* Footer */}
                <div className="p-4 md:px-6 md:py-4 border-t border-line bg-surface-raised flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2.5 rounded-xl text-xs font-heading font-bold text-slate-600 dark:text-secondary hover:text-primary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="client-form"
                    disabled={isSubmitting || !formData.name.trim()}
                    className="px-6 py-2.5 rounded-xl bg-brand hover:brightness-110 disabled:opacity-50 text-xs font-heading font-bold text-white transition-all flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} />
                        <span>{editingClient ? 'Update Client' : 'Save Client'}</span>
                      </>
                    )}
                  </button>
                </div>

              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ── Create Project Modal (Launched from Client Dossier) ────────────── */}
        <CreateMarketplaceProjectModal
          isOpen={isCreateProjectOpen}
          onClose={() => setIsCreateProjectOpen(false)}
          defaultPlatform={createProjectPlatform}
          onSave={async (projectData) => {
            try {
              const res = await createMarketplaceProject(projectData);
              if (res.success && res.data) {
                toast.success('Project launched successfully!');
                setIsCreateProjectOpen(false);
                router.refresh();
              } else {
                toast.error(res.error || 'Failed to create project');
              }
            } catch {
              toast.error('Error launching project');
            }
          }}
        />

      </div>
    </div>
  );
}
