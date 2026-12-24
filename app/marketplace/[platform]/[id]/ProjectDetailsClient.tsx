'use client';

import { Figures, PageHeader, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Clock, Briefcase, ShoppingCart, Globe, Users, CheckCircle2, Circle, UploadCloud, FileText, Search, Check, MoreHorizontal, Pencil, Archive, Trash, ChevronDown, Lock, XCircle, AlertTriangle, Plus, File, Download, Copy, Edit3, Sparkles } from 'lucide-react';
import PageSkeleton from '@/components/skeletons/PageSkeleton';
import EditMarketplaceProjectModal from '@/components/EditMarketplaceProjectModal';
import { getMarketplaceProjectById, updateMarketplaceProject, deleteMarketplaceProject } from '@/app/actions/marketplaceActions';
import DatePicker from '@/components/ui/DatePicker';
import toast from 'react-hot-toast';

export default function ProjectDetailsClient({ platform, projectId }: { platform: string; projectId: string }) {
  // State Management
  const [tasks, setTasks] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'Details' | 'Payments' | 'Tasklists' | 'Files'>('Details');
  const [loading, setLoading] = useState(true);
  
  // Dropdown States
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [currentStatus, setCurrentStatus] = useState('Planning');

  // Modal States
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  // Project Data State
  const [projectData, setProjectData] = useState<any>({
    title: "",
    client: "",
    budget: "",
    scope: "",
    startDate: "",
    deadline: ""
  });

  // Milestones State
  const [milestones, setMilestones] = useState<any[]>([]);
  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<{ id?: number | string, description: string, date: string, status: string, amount: number } | null>(null);
  const [milestoneDate, setMilestoneDate] = useState('');

  // Task State
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<{ id?: number | string, title: string, completed: boolean } | null>(null);

  // Files State
  const [files, setFiles] = useState<any[]>([]);
  const [fileSearchQuery, setFileSearchQuery] = useState('');
  const activeFileCategoryState = useState('All Files');
  const activeFileCategory = activeFileCategoryState[0];
  const setActiveFileCategory = activeFileCategoryState[1];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCopiedScope, setIsCopiedScope] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (statusRef.current && !statusRef.current.contains(event.target as Node)) {
        setIsStatusOpen(false);
      }
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) {
        setIsActionsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const router = useRouter();

  useEffect(() => {
    async function loadProject() {
      try {
        const data = await getMarketplaceProjectById(projectId);
        if (data) {
          setProjectData({
            ...data,
            title: data.title || '',
            client: data.clientDetails?.clientName || data.client || '',
            clientName: data.clientDetails?.clientName || data.client || '',
            clientId: data.clientId ? String(data.clientId) : '',
            platform: data.platform || platform,
            budget: data.budget || '',
            scope: data.scope || '',
            startDate: data.startDate || '',
            deadline: data.deadline || '',
            tasks: data.tasks || []
          });
          setCurrentStatus(data.status || 'Planning');
          setTasks(data.tasks || []);
          setMilestones(data.milestones || []);
          setFiles(data.files || []);
        } else {
          router.push(`/marketplace/${platform.toLowerCase()}`);
        }
      } catch (error) {
        console.error("Failed to load project details", error);
      } finally {
        setLoading(false);
      }
    }
    loadProject();
  }, [projectId, platform, router]);

  // Unified save handler
  const saveToServer = async (updates: any, silent = false): Promise<boolean> => {
    try {
      if (!silent) toast.loading('Saving...', { id: 'save' });
      const res = await updateMarketplaceProject(projectId, updates);
      if (res.success) {
        if (!silent) toast.success('Saved successfully', { id: 'save' });
        return true;
      } else {
        if (!silent) toast.error(res.error || 'Failed to save', { id: 'save' });
        return false;
      }
    } catch (e: any) {
      if (!silent) toast.error(e?.message || 'Failed to save', { id: 'save' });
      return false;
    }
  };

  // Helper to generate a clean project code from title
  const generateProjectCode = (title: string, id: string) => {
    if (!title) return `PRJ-${id.slice(-4).toUpperCase()}`;
    const words = title.split(/\s+/).filter(Boolean);
    let code = '';
    if (words.length >= 2) {
      code = words.map(w => w[0].toUpperCase()).join('').replace(/[^A-Z]/g, '');
    } else {
      code = title.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, '');
    }
    const prefix = code.slice(0, 5) || 'PRJ';
    const suffix = id.slice(-4).toUpperCase();
    return `${prefix}-${suffix}`;
  };

  // Derived State
  const completedTasks = tasks.filter(t => t.completed).length;
  const progressPercentage = tasks.length > 0
    ? Math.round((completedTasks / tasks.length) * 100)
    : (currentStatus === 'Completed' ? 100 : 0);

  const handleTaskToggle = (id: number | string) => {
    const newTasks = tasks.map(task => 
      task.id === id ? { ...task, completed: !task.completed } : task
    );
    setTasks(newTasks);
    
    // Also save progress automatically when a task is toggled
    const newCompleted = newTasks.filter(t => t.completed).length;
    const newProgress = Math.round((newCompleted / newTasks.length) * 100) || 0;
    saveToServer({ tasks: newTasks, progress: newProgress }, true);
  };

  const getPlatformConfig = () => {
    const p = platform.toLowerCase();
    switch(p) {
      case 'upwork': return { 
        name: 'Upwork', 
        icon: <Briefcase size={14} />,
        color: '#1A9A6C',
        glowColor: 'rgba(16,185,129,0.25)',
        badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        accent: 'text-emerald-700 dark:text-emerald-300'
      };
      case 'fiverr': return { 
        name: 'Fiverr', 
        icon: <ShoppingCart size={14} />,
        color: '#D2478A',
        glowColor: 'rgba(236,72,153,0.25)',
        badge: 'bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/30',
        accent: 'text-pink-700 dark:text-pink-300'
      };
      case 'freelancer': return { 
        name: 'Freelancer', 
        icon: <Globe size={14} />,
        color: '#3B7DD8',
        glowColor: 'rgba(0,229,255,0.25)',
        badge: 'bg-brand-ink/10 text-cyan-600 dark:text-brand-ink border-brand-ink/30',
        accent: 'text-cyan-600 dark:text-brand-ink'
      };
      case 'direct': default: return { 
        name: 'Direct Client', 
        icon: <Users size={14} />,
        color: '#0E8A8F',
        glowColor: 'rgba(99,36,252,0.25)',
        badge: 'bg-brand/10 text-brand-ink border-brand/30',
        accent: 'text-brand-ink'
      };
    }
  };

  const updateStatus = (newStatus: string) => {
    setCurrentStatus(newStatus);
    setIsStatusOpen(false);
    
    const completedCount = tasks.filter(t => t.completed).length;
    const progress = tasks.length > 0
      ? Math.round((completedCount / tasks.length) * 100)
      : (newStatus === 'Completed' ? 100 : 0);
      
    saveToServer({ status: newStatus, progress }, true);
  };

  const pConf = getPlatformConfig();

  const filteredFiles = files.filter(f => 
    (activeFileCategory === 'All Files' || f.category === activeFileCategory) &&
    f.name.toLowerCase().includes(fileSearchQuery.toLowerCase())
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const uploadedFile = e.target.files[0];
      const uploadToast = toast.loading('Uploading file...');
      
      const formData = new FormData();
      formData.append('file', uploadedFile);
      
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        
        const data = await res.json();
        
        if (data.success) {
          const newFile = {
            id: Date.now(),
            name: uploadedFile.name,
            size: (uploadedFile.size / 1024 > 1024) 
              ? (uploadedFile.size / 1024 / 1024).toFixed(2) + ' MB' 
              : (uploadedFile.size / 1024).toFixed(0) + ' KB',
            category: activeFileCategory === 'All Files' ? 'Documents' : activeFileCategory,
            date: new Date().toISOString().split('T')[0],
            url: data.url
          };
          
          const updatedFiles = [newFile, ...files];
          setFiles(updatedFiles);
          await saveToServer({ files: updatedFiles }, true);
          toast.success('File uploaded successfully', { id: uploadToast });
        } else {
          toast.error(data.error || 'Upload failed', { id: uploadToast });
        }
      } catch (error) {
        console.error('File upload error', error);
        toast.error('Upload failed', { id: uploadToast });
      }
    }
  };
  

  if (loading) return <PageSkeleton />;

  return (
    <div className="text-primary">

      
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        {/* Executive Glass Navigation Bar */}
        

        {/* Dynamic Header & Overview Panel (Executive Glass Banner) */}
        <PageHeader title={projectData.title || 'Project'} note={`${projectData.client || 'Direct client'} on ${pConf.name}`}>
          <Link href={`/marketplace/${platform.toLowerCase()}`} className={quietButton}><ArrowLeft className="h-4 w-4" /> {pConf.name}</Link>
          <div className="relative" ref={statusRef}>
              <button 
                onClick={() => setIsStatusOpen(!isStatusOpen)}
                className={quietButton}
              >
                {currentStatus} <ChevronDown className="h-4 w-4" />
              </button>
              
              <AnimatePresence>
                {isStatusOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 5, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 5, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-0 mt-2 w-48 bg-surface border border-line rounded-xl z-[100] p-1.5 shadow-2xl "
                  >
                    <div className="flex flex-col gap-1">
                      <button onClick={() => updateStatus('Planning')} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-amber-700 dark:text-amber-300 hover:bg-surface-raised flex items-center gap-2 transition-all cursor-pointer">
                        <Clock size={14} /> Planning
                      </button>
                      <button onClick={() => updateStatus('In Progress')} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-blue-700 dark:text-blue-300 hover:bg-surface-raised flex items-center gap-2 transition-all cursor-pointer">
                        <Circle size={14} /> In Progress
                      </button>
                      <button onClick={() => updateStatus('Completed')} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-emerald-700 dark:text-emerald-300 hover:bg-surface-raised flex items-center gap-2 transition-all cursor-pointer">
                        <CheckCircle2 size={14} /> Completed
                      </button>
                      <button onClick={() => updateStatus('Cancelled')} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-red-700 dark:text-red-300 hover:bg-surface-raised flex items-center gap-2 transition-all cursor-pointer">
                        <XCircle size={14} /> Cancelled
                      </button>
                      <div className="h-px w-full bg-surface-raised my-0.5" />
                      <button onClick={() => updateStatus('Private')} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-slate-600 dark:text-gray-400 hover:bg-surface-raised flex items-center gap-2 transition-all cursor-pointer">
                        <Lock size={14} /> Private
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          <div className="relative z-50" ref={actionsRef}>
              <button 
                onClick={() => setIsActionsOpen(!isActionsOpen)}
                aria-label="Project actions"
                className={`${quietButton} px-3`}
                title="Project Actions"
              >
                <MoreHorizontal size={18} />
              </button>

              <AnimatePresence>
                {isActionsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 5, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 5, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full right-0 mt-2 w-56 bg-surface border border-line rounded-xl z-[100] p-1.5 shadow-2xl "
                  >
                    <div className="flex flex-col gap-1">
                      <button onClick={() => { setIsEditModalOpen(true); setIsActionsOpen(false); }} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-slate-700 dark:text-gray-200 hover:bg-surface-raised flex items-center gap-3 transition-all cursor-pointer">
                        <Pencil size={15} className="text-secondary" /> Edit Project Details
                      </button>
                      <button onClick={() => { setIsArchiveModalOpen(true); setIsActionsOpen(false); }} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-slate-700 dark:text-gray-200 hover:bg-surface-raised flex items-center gap-3 transition-all cursor-pointer">
                        <Archive size={15} className="text-secondary" /> Archive Project
                      </button>
                      <div className="h-px w-full bg-surface-raised my-0.5" />
                      <button onClick={() => { setIsDeleteModalOpen(true); setIsActionsOpen(false); }} className="w-full px-3 py-2 rounded-lg text-left text-xs font-heading font-bold text-red-600 hover:bg-red-500/10 dark:text-red-400 flex items-center gap-3 transition-all cursor-pointer">
                        <Trash size={15} className="text-red-700 dark:text-red-300" /> Delete Project
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
        </PageHeader>
        <Figures
          items={[
            { label: 'Budget', value: projectData.budget || 'Not set' },
            { label: 'Due', value: projectData.deadline ? new Date(projectData.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set' },
            { label: 'Tasks done', value: `${progressPercentage}%` },
            { label: 'Project code', value: generateProjectCode(projectData.title, projectId) },
          ]}
        />

        {/* Sliding Navigation Tabs */}
        <Tabs
          label="Project"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'Details', label: 'Scope' },
            { id: 'Payments', label: 'Payments' },
            { id: 'Tasklists', label: 'Tasks' },
            { id: 'Files', label: 'Files' },
          ]}
        />

        {/* Tab Contents */}
        <div className="rounded-3xl bg-surface border border-line min-h-[500px] relative overflow-hidden shadow-sm dark:shadow-xl">
          <AnimatePresence mode="wait">
            
            {activeTab === 'Tasklists' && (
              <motion.div
                key="Tasklists"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="p-6 md:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-heading font-extrabold text-primary">Project Deliverables</h2>
                    <span className="px-3 py-1 bg-surface-raised border border-line rounded-full text-xs tabular-nums text-secondary">
                      {completedTasks} of {tasks.length} Completed
                    </span>
                  </div>
                  <button 
                    onClick={() => { setEditingTask(null); setIsTaskModalOpen(true); }}
                    className="px-4 py-2 rounded-xl text-xs font-heading font-bold bg-brand hover:brightness-110 text-white transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Plus size={14} /> Add Task
                  </button>
                </div>
                
                <div className="space-y-3">
                  {tasks.map(task => (
                    <div 
                      key={task.id}
                      onClick={() => handleTaskToggle(task.id)}
                      className={`group flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all border ${
                        task.completed 
                          ? 'bg-surface-raised border-line opacity-75' 
                          : 'bg-surface-raised border-line hover:border-brand/40 shadow-sm'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all flex-shrink-0 ${
                          task.completed 
                            ? 'bg-emerald-500 border-emerald-500 text-white ' 
                            : 'border-line group-hover:border-brand'
                        }`}>
                          {task.completed && <Check size={12} strokeWidth={3} />}
                        </div>
                        <span className={`text-sm font-medium transition-colors ${
                          task.completed 
                            ? 'text-secondary line-through' 
                            : 'text-primary'
                        }`}>
                          {task.title}
                        </span>
                      </div>
                      
                      {/* Task Actions */}
                      <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setEditingTask(task); setIsTaskModalOpen(true); }}
                          className="p-1.5 text-secondary hover:text-primary hover:bg-surface-raised rounded-lg transition-colors cursor-pointer"
                          title="Edit Task"
                        >
                          <Pencil size={14} />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setTasks(tasks.filter(t => t.id !== task.id)); }}
                          className="p-1.5 text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                          title="Delete Task"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {tasks.length === 0 && (
                    <div className="text-center p-10 bg-surface-raised rounded-2xl border border-dashed border-line">
                      <p className="text-xs font-heading text-secondary font-bold">No tasks found. Click &quot;Add Task&quot; to begin tracking milestones.</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === 'Details' && (
              <motion.div
                key="Details"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="p-6 md:p-10"
              >
                <div className="max-w-4xl mx-auto space-y-6">
                  {/* Scope Header Card */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-line">
                    <div className="flex items-center gap-3.5">
                      <div 
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm"
                        style={{
                          backgroundColor: `${pConf.color}15`,
                          border: `1px solid ${pConf.color}35`,
                          color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))`,
                        }}
                      >
                        <FileText size={22} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-heading font-extrabold text-primary">
                            Project scope
                          </h2>
                        </div>
                        <p className="text-xs font-sans text-secondary mt-0.5">
                          What will be built and delivered
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {projectData.scope && (
                        <button
                          type="button"
                          onClick={() => {
                            const plainText = projectData.scope.replace(/<[^>]*>/g, '').trim();
                            navigator.clipboard.writeText(plainText);
                            setIsCopiedScope(true);
                            toast.success('Scope statement copied to clipboard');
                            setTimeout(() => setIsCopiedScope(false), 2000);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-heading font-bold text-secondary hover:text-primary bg-surface-raised border border-line hover:border-black/15 dark:hover:border-white/20 transition-all shadow-sm"
                          title="Copy scope text to clipboard"
                        >
                          {isCopiedScope ? <Check size={13} className="text-emerald-700 dark:text-emerald-300" /> : <Copy size={13} />}
                          <span>{isCopiedScope ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsEditModalOpen(true)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-heading font-bold text-white transition-all shadow-md hover:brightness-110 active:scale-95"
                        style={{
                          backgroundColor: 'var(--brand)',
                        }}
                        title="Edit scope details or re-generate with AI"
                      >
                        <Edit3 size={13} />
                        <span>Edit scope</span>
                      </button>
                    </div>
                  </div>

                  {/* Scope Content Render */}
                  {!projectData.scope || !projectData.scope.trim() ? (
                    <div className="text-center py-12 px-4 rounded-3xl border border-dashed border-line bg-surface-raised">
                      <FileText size={32} className="mx-auto text-secondary mb-3 opacity-40" />
                      <h3 className="text-sm font-heading font-bold text-primary">
                        No scope yet
                      </h3>
                      <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                        Copilot can write a first version for you to edit.
                      </p>
                      <button
                        onClick={() => setIsEditModalOpen(true)}
                        className="mt-4 px-4 py-2 rounded-xl text-xs font-heading font-bold text-white transition-all shadow-md hover:brightness-110 flex items-center gap-1.5 mx-auto"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        <Sparkles size={13} />
                        <span>Write scope with AI</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(() => {
                        const rawScope = projectData.scope.trim();
                        
                        // Check if content has bullet points or clean newlines
                        const bulletItems = rawScope
                          .split(/\n+/)
                          .map((line: string) => line.trim())
                          .filter(Boolean);
                        
                        const hasBullets = bulletItems.some((line: string) => 
                          line.startsWith('•') || line.startsWith('-') || line.startsWith('*')
                        );
                        
                        if (hasBullets) {
                          return (
                            <div className="grid grid-cols-1 gap-3.5">
                              {bulletItems.map((item: string, idx: number) => {
                                const cleanItem = item.replace(/^[•\-*]\s*/, '').trim();
                                const colonIndex = cleanItem.indexOf(':');
                                const hasTitle = colonIndex > 0 && colonIndex < 45;
                                const title = hasTitle ? cleanItem.slice(0, colonIndex).trim() : null;
                                const desc = hasTitle ? cleanItem.slice(colonIndex + 1).trim() : cleanItem;

                                return (
                                  <div 
                                    key={idx}
                                    className="p-4 sm:p-5 rounded-2xl bg-surface-raised border border-line shadow-sm transition-all hover:border-black/15 dark:hover:border-white/20 flex items-start gap-3.5 group"
                                  >
                                    <div 
                                      className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm transition-transform "
                                      style={{
                                        backgroundColor: `${pConf.color}15`,
                                        color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))`,
                                        border: `1px solid ${pConf.color}30`
                                      }}
                                    >
                                      <CheckCircle2 size={14} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      {title && (
                                        <h4 
                                          className="text-xs font-heading font-bold mb-1"
                                          style={{ color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))` }}
                                        >
                                          {title}
                                        </h4>
                                      )}
                                      <p className="text-xs sm:text-sm leading-relaxed text-primary font-sans">
                                        {desc}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }

                        // Intelligent Segmentation: If it's a dense wall of text, split into logical cards
                        const sentences = rawScope.split(/(?<=[.!?])\s+/).filter(Boolean);
                        const chunks: string[] = [];
                        let current: string[] = [];
                        
                        sentences.forEach((s: string) => {
                          current.push(s);
                          if (current.length >= 2) {
                            chunks.push(current.join(' '));
                            current = [];
                          }
                        });
                        if (current.length > 0) chunks.push(current.join(' '));

                        const phaseLabels = [
                          'Project Overview & Mission',
                          'Architecture & UI/UX Design System',
                          'Core Deliverables & Specifications',
                          'Scope Boundaries & Integrations',
                          'Quality Assurance & Handover'
                        ];

                        return (
                          <div className="grid grid-cols-1 gap-3.5">
                            {chunks.map((chunk: string, idx: number) => {
                              const label = phaseLabels[idx] || `Deliverable Phase ${idx + 1}`;
                              return (
                                <div 
                                  key={idx}
                                  className="p-4 sm:p-5 rounded-2xl bg-surface-raised border border-line shadow-sm transition-all hover:border-black/15 dark:hover:border-white/20 flex items-start gap-3.5 group"
                                >
                                  <div 
                                    className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm transition-transform "
                                    style={{
                                      backgroundColor: `${pConf.color}15`,
                                      color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))`,
                                      border: `1px solid ${pConf.color}30`
                                    }}
                                  >
                                    <CheckCircle2 size={14} />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h4 
                                      className="text-xs font-heading font-bold mb-1"
                                      style={{ color: `color-mix(in srgb, ${pConf.color} 65%, var(--text-primary))` }}
                                    >
                                      {label}
                                    </h4>
                                    <p className="text-xs sm:text-sm leading-relaxed text-primary font-sans">
                                      {chunk}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === 'Payments' && (
              <motion.div
                key="Payments"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="p-6 md:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-lg font-heading font-extrabold text-primary">Milestone Payments</h2>
                    <p className="text-xs font-sans text-secondary">Payment escrow, milestone releases, and financial tracking.</p>
                  </div>
                  <button 
                    onClick={() => { 
                      setEditingMilestone(null); 
                      setMilestoneDate('');
                      setIsMilestoneModalOpen(true); 
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-heading font-bold bg-brand hover:brightness-110 text-white transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Plus size={14} /> Add Milestone
                  </button>
                </div>
                
                <div className="overflow-hidden rounded-2xl bg-surface-raised border border-line shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-raised border-b border-line text-slate-600 dark:text-secondary font-heading font-bold">
                      <tr>
                        <th className="p-4">Description</th>
                        <th className="p-4 w-32">Date</th>
                        <th className="p-4 w-28">Status</th>
                        <th className="p-4 text-right w-32">Amount</th>
                        <th className="p-4 text-right w-24">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5 dark:divide-white/5">
                      {milestones.map((milestone) => (
                        <tr key={milestone.id} className="hover:bg-surface-raised transition-colors group">
                          <td className="p-4 text-primary font-semibold">{milestone.description}</td>
                          <td className="p-4 text-secondary tabular-nums">{new Date(milestone.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                          <td className="p-4">
                            <span className={`px-2.5 py-1 text-[13px] font-heading font-bold rounded-lg border ${
                              milestone.status === 'Paid' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' : 
                              milestone.status === 'Pending' ? 'bg-brand/10 text-brand-ink border-brand/25' :
                              'bg-black/5 text-secondary dark:bg-white/5 border-line'
                            }`}>
                              {milestone.status}
                            </span>
                          </td>
                          <td className="p-4 text-primary font-bold tabular-nums text-right">${milestone.amount.toLocaleString()}</td>
                          <td className="p-4 text-right">
                            <div className="flex justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => { 
                                  setEditingMilestone(milestone); 
                                  setMilestoneDate(milestone.date);
                                  setIsMilestoneModalOpen(true); 
                                }}
                                className="p-1.5 text-secondary hover:text-primary hover:bg-surface-raised rounded-lg transition-colors cursor-pointer"
                                title="Edit Milestone"
                              >
                                <Pencil size={13} />
                              </button>
                              <button 
                                onClick={() => setMilestones(milestones.filter(m => m.id !== milestone.id))}
                                className="p-1.5 text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Delete Milestone"
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {milestones.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-secondary italic">No milestones defined yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {activeTab === 'Files' && (
              <motion.div
                key="Files"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="p-6 md:p-8 flex flex-col md:flex-row gap-6 md:gap-8 min-h-[400px]"
              >
                {/* Filters Sidebar */}
                <div className="w-full md:w-64 flex flex-col gap-4 flex-shrink-0">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
                    <input 
                      type="text" 
                      value={fileSearchQuery}
                      onChange={(e) => setFileSearchQuery(e.target.value)}
                      placeholder="Search files..." 
                      className="w-full pl-9 pr-4 py-2.5 bg-surface-raised border border-line focus:border-brand rounded-xl text-xs outline-none transition-colors" 
                    />
                  </div>
                  
                  <div className="flex flex-col gap-1 mt-2">
                    <p className="text-[13px] font-heading font-bold text-secondary mb-2 px-2">Categories</p>
                    {['All Files', 'Design Assets', 'Documents', 'Invoices'].map((cat) => (
                      <button 
                        key={cat} 
                        onClick={() => setActiveFileCategory(cat)}
                        className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-heading font-bold transition-all cursor-pointer ${
                          activeFileCategory === cat 
                            ? 'bg-brand text-white shadow-sm' 
                            : 'text-secondary hover:text-primary hover:bg-surface-raised'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Main Files Area */}
                <div className="flex-1 flex flex-col gap-6">
                  {/* Drag and Drop Zone */}
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed border-line hover:border-brand dark:hover:border-brand-ink bg-surface-raised flex flex-col items-center justify-center p-8 text-center group transition-all cursor-pointer shadow-sm"
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      onChange={handleFileUpload} 
                    />
                    <div className="w-12 h-12 rounded-2xl bg-surface-raised border border-line flex items-center justify-center mb-3 group-hover:border-brand transition-all">
                      <UploadCloud size={22} className="text-secondary group-hover:text-brand-ink transition-colors" />
                    </div>
                    <h3 className="text-sm font-heading font-bold text-primary mb-1">Upload Project Assets</h3>
                    <p className="text-secondary text-xs max-w-sm">
                      Drag and drop your files here, or click to browse. Supports PDF, PNG, JPG, ZIP up to 50MB.
                    </p>
                  </div>

                  {/* File List */}
                  <div className="flex flex-col gap-3 overflow-y-auto pr-2 max-h-[300px]">
                    {filteredFiles.map(file => (
                      <div key={file.id} className="group flex items-center justify-between p-4 bg-surface-raised border border-line rounded-2xl transition-all shadow-sm">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 bg-brand/10 rounded-xl flex items-center justify-center text-brand-ink border border-brand/25">
                            <File size={18} />
                          </div>
                          <div>
                            <p className="text-xs font-heading font-bold text-primary">{file.name}</p>
                            <div className="flex items-center gap-2.5 text-[13px] text-secondary mt-0.5">
                              <span>{file.size}</span>
                              <span className="w-1 h-1 rounded-full bg-black/20 dark:bg-white/20" />
                              <span>{new Date(file.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                              <span className="w-1 h-1 rounded-full bg-black/20 dark:bg-white/20" />
                              <span className="font-heading font-bold">{file.category}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          {file.url ? (
                            <a href={file.url} download className="p-2 text-secondary hover:text-primary hover:bg-surface-raised rounded-lg transition-colors inline-flex cursor-pointer">
                              <Download size={14} />
                            </a>
                          ) : (
                            <button className="p-2 text-secondary hover:text-primary hover:bg-surface-raised rounded-lg transition-colors cursor-pointer">
                              <Download size={14} />
                            </button>
                          )}
                          <button 
                            onClick={() => {
                              const updatedFiles = files.filter(f => f.id !== file.id);
                              setFiles(updatedFiles);
                              saveToServer({ files: updatedFiles }, true);
                            }}
                            className="p-2 text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                            title="Delete File"
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {filteredFiles.length === 0 && (
                      <div className="text-center p-8 bg-surface-raised rounded-2xl border border-dashed border-line">
                        <p className="text-secondary text-xs font-heading font-bold">No files found matching criteria.</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>

      {/* Edit Project Modal */}
      <EditMarketplaceProjectModal 
        isOpen={isEditModalOpen} 
        onClose={() => setIsEditModalOpen(false)} 
        project={projectData}
        onSave={async (updatedData) => {
          const taskList = updatedData.tasks && updatedData.tasks.length > 0
            ? updatedData.tasks.map((t: string, idx: number) => ({ 
                id: Date.now() + idx, 
                title: t, 
                completed: false 
              }))
            : projectData.tasks || [];

          const updatePayload: any = {
            title: updatedData.title,
            clientDetails: updatedData.clientDetails || { clientName: updatedData.clientName || 'Unknown Client' },
            budget: updatedData.budget ? (updatedData.budget.startsWith('$') ? updatedData.budget : `$${updatedData.budget}`) : projectData.budget,
            scope: updatedData.scope,
            startDate: updatedData.startDate ? new Date(updatedData.startDate) : undefined,
            deadline: updatedData.deadline ? new Date(updatedData.deadline) : undefined,
            tasks: taskList,
          };

          if (updatedData.clientId && updatedData.clientId.trim() !== '') {
            updatePayload.clientId = updatedData.clientId;
          }

          const success = await saveToServer(updatePayload);
          if (success) {
            setProjectData((prev: any) => ({
              ...prev,
              ...updatePayload,
              client: updatePayload.clientDetails?.clientName || prev?.client,
              scope: updatePayload.scope,
            }));
            setTasks(taskList);
            setIsEditModalOpen(false);
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {isDeleteModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDeleteModalOpen(false)}
              className="absolute inset-0 bg-slate-950/70 "
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md bg-surface border border-line rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center shadow-2xl overflow-hidden"
            >
              <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4 text-red-700 dark:text-red-300 shadow-sm">
                <AlertTriangle size={28} />
              </div>
              <h3 className="text-xl font-heading font-extrabold text-primary mb-2">Delete Project</h3>
              <p className="text-xs font-sans text-secondary mb-6 leading-relaxed">
                Are you sure? All deliverables, milestone payments, and attached files will be permanently erased. This action cannot be reversed.
              </p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="flex-1 py-2.5 text-xs font-heading font-bold text-slate-700 dark:text-secondary hover:text-primary bg-surface-raised border border-line rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  onClick={async () => {
                    const loadingToast = toast.loading('Deleting project...');
                    const res = await deleteMarketplaceProject(projectId);
                    if (res.success) {
                      toast.success('Project deleted', { id: loadingToast });
                      router.push(`/marketplace/${platform.toLowerCase()}`);
                    } else {
                      toast.error(res.error || 'Failed to delete project', { id: loadingToast });
                    }
                  }}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-heading font-bold rounded-xl transition-all cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Archive Confirmation Modal */}
      <AnimatePresence>
        {isArchiveModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsArchiveModalOpen(false)}
              className="absolute inset-0 bg-slate-950/70 "
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md bg-surface border border-line rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center shadow-2xl overflow-hidden"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-4 text-amber-700 dark:text-amber-300 shadow-sm">
                <Archive size={28} />
              </div>
              <h3 className="text-xl font-heading font-extrabold text-primary mb-2">Archive Project?</h3>
              <p className="text-xs font-sans text-secondary mb-6 leading-relaxed">
                Archiving will hide this project from active platform boards. You can restore it later from workspace settings.
              </p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setIsArchiveModalOpen(false)}
                  className="flex-1 py-2.5 text-xs font-heading font-bold text-slate-700 dark:text-secondary hover:text-primary bg-surface-raised border border-line rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => router.push(`/marketplace/${platform.toLowerCase()}`)}
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-heading font-bold rounded-xl transition-all cursor-pointer"
                >
                  Archive It
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Milestone Add/Edit Modal */}
      <AnimatePresence>
        {isMilestoneModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMilestoneModalOpen(false)}
              className="absolute inset-0 bg-slate-950/70 "
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-lg bg-surface border border-line rounded-3xl p-6 sm:p-8 flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xl font-heading font-extrabold text-primary">
                  {editingMilestone ? 'Edit Milestone' : 'Add Milestone'}
                </h3>
                <button 
                  onClick={() => setIsMilestoneModalOpen(false)}
                  className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                >
                  <XCircle size={18} />
                </button>
              </div>
              
              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const newMilestone = {
                  id: editingMilestone?.id || Date.now(),
                  description: formData.get('description') as string,
                  date: formData.get('date') as string,
                  status: formData.get('status') as string,
                  amount: Number(formData.get('amount'))
                };

                if (editingMilestone) {
                  const updatedMilestones = milestones.map(m => m.id === editingMilestone.id ? newMilestone : m);
                  setMilestones(updatedMilestones);
                  saveToServer({ milestones: updatedMilestones }, true);
                } else {
                  const updatedMilestones = [...milestones, newMilestone];
                  setMilestones(updatedMilestones);
                  saveToServer({ milestones: updatedMilestones }, true);
                }
                setIsMilestoneModalOpen(false);
              }} className="flex flex-col gap-4">
                
                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1.5">Description</label>
                  <input 
                    name="description" 
                    required 
                    defaultValue={editingMilestone?.description} 
                    type="text" 
                    placeholder="e.g. Initial UI & Discovery Release" 
                    className="w-full px-4 py-2.5 bg-surface-raised border border-line focus:border-brand rounded-xl text-xs text-primary outline-none transition-colors" 
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1.5">Amount ($)</label>
                    <input 
                      name="amount" 
                      required 
                      defaultValue={editingMilestone?.amount} 
                      type="number" 
                      placeholder="1500" 
                      className="w-full px-4 py-2.5 bg-surface-raised border border-line focus:border-brand rounded-xl text-xs text-primary outline-none transition-colors" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-heading font-bold text-primary mb-1.5">Expected Date</label>
                    <DatePicker 
                      name="date"
                      value={milestoneDate}
                      onChange={(val) => setMilestoneDate(val)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1.5">Status</label>
                  <select 
                    name="status" 
                    defaultValue={editingMilestone?.status || 'Pending'} 
                    className="w-full px-4 py-2.5 bg-surface-raised border border-line focus:border-brand rounded-xl text-xs text-primary outline-none cursor-pointer transition-colors"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                    <option value="Locked">Locked</option>
                  </select>
                </div>

                <div className="flex gap-3 mt-3">
                  <button 
                    type="button"
                    onClick={() => setIsMilestoneModalOpen(false)}
                    className="flex-1 py-2.5 text-xs font-heading font-bold text-slate-700 dark:text-secondary hover:text-primary bg-surface-raised border border-line rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-2.5 bg-brand hover:brightness-110 text-white text-xs font-heading font-bold rounded-xl transition-all cursor-pointer"
                  >
                    {editingMilestone ? 'Save Changes' : 'Create Milestone'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Task Add/Edit Modal */}
      <AnimatePresence>
        {isTaskModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTaskModalOpen(false)}
              className="absolute inset-0 bg-slate-950/70 "
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-lg bg-surface border border-line rounded-3xl p-6 sm:p-8 flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xl font-heading font-extrabold text-primary">
                  {editingTask ? 'Edit Task' : 'Add Task'}
                </h3>
                <button 
                  onClick={() => setIsTaskModalOpen(false)}
                  className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-raised transition-colors"
                >
                  <XCircle size={18} />
                </button>
              </div>
              
              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const newTask = {
                  id: editingTask?.id || Date.now(),
                  title: formData.get('title') as string,
                  completed: editingTask ? editingTask.completed : false
                };

                if (editingTask) {
                  const updatedTasks = tasks.map(t => t.id === editingTask.id ? { ...t, title: newTask.title } : t);
                  setTasks(updatedTasks);
                  saveToServer({ tasks: updatedTasks }, true);
                } else {
                  const updatedTasks = [...tasks, newTask];
                  setTasks(updatedTasks);
                  const newProgress = Math.round((updatedTasks.filter(t => t.completed).length / updatedTasks.length) * 100) || 0;
                  saveToServer({ tasks: updatedTasks, progress: newProgress }, true);
                }
                setIsTaskModalOpen(false);
              }} className="flex flex-col gap-4">
                
                <div>
                  <label className="block text-xs font-heading font-bold text-primary mb-1.5">Task Deliverable</label>
                  <input 
                    name="title" 
                    required 
                    defaultValue={editingTask?.title} 
                    type="text" 
                    placeholder="e.g. Design System Implementation & Tokens" 
                    className="w-full px-4 py-2.5 bg-surface-raised border border-line focus:border-brand rounded-xl text-xs text-primary outline-none transition-colors" 
                  />
                </div>

                <div className="flex gap-3 mt-3">
                  <button 
                    type="button"
                    onClick={() => setIsTaskModalOpen(false)}
                    className="flex-1 py-2.5 text-xs font-heading font-bold text-slate-700 dark:text-secondary hover:text-primary bg-surface-raised border border-line rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-2.5 bg-brand hover:brightness-110 text-white text-xs font-heading font-bold rounded-xl transition-all cursor-pointer"
                  >
                    {editingTask ? 'Save Changes' : 'Create Task'}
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
