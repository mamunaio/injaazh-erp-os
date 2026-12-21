'use client';

/**
 * State, derived data and handlers of the SEO project workspace.
 * The section and modal components read what they need from the returned object.
 */
import React, { useMemo, useState } from 'react';
import { AlertCircle, BarChart3, CheckCircle2, CheckSquare, Clock, Cpu, FileText, Key, Layers, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { addOrUpdateAeoItem, addOrUpdateKeyword, addOrUpdateObservation, addOrUpdateTask, auditSeoProject, bulkImportKeywords, createSeoReport, deleteAeoItem, deleteKeyword, deleteObservation, deleteSeoReport, deleteTask, updateSeoReport } from '@/app/actions/seoActions';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';

export function useSeoWorkspace(initialProject: any) {
  const { confirm } = useConfirm();
  const [project, setProject] = useState(initialProject);

  // Tab Order Required: 1. tasks, 2. keywords, 3. baseline, 4. aeo, 5. reports
  const [activeMainTab, setActiveMainTab] = useState<'tasks' | 'keywords' | 'baseline' | 'aeo' | 'reports'>('tasks');

  // Task Filters & Search
  const [statusFilter, setStatusFilter] = useState('All');
  const [taskViewMode, setTaskViewMode] = useState<'grid' | 'table'>('grid');
  const [workTypeFilter, setWorkTypeFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAuditing, setIsAuditing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Task Modal State
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<any | null>(null);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    taskId: '',
    priority: 'High',
    status: 'Pending',
    workType: 'Audit',
    pageOrPlatform: '',
    task: '',
    beforeFinding: '',
    doneProposedAction: '',
    whyItMatters: '',
    nextStep: '',
    owner: 'Mamun',
    evidence: '',
    approvalScope: 'Not required',
  });

  // Keyword Modal State (Phase 5 & 15)
  const keywords = useMemo(() => Array.isArray(project.keywords) ? project.keywords : [], [project.keywords]);
  const [isKeywordModalOpen, setIsKeywordModalOpen] = useState(false);
  const [editingKeyword, setEditingKeyword] = useState<any | null>(null);
  const [isSubmittingKeyword, setIsSubmittingKeyword] = useState(false);
  const [keywordForm, setKeywordForm] = useState({
    keyword: '',
    keywordRole: 'Primary',
    keywordType: 'Primary',
    searchIntent: 'Commercial',
    targetUrl: '',
    targetLocation: project.targetLocation || 'New Jersey, US',
    searchVolume: 0,
    keywordDifficulty: 0,
    currentPosition: '' as string | number,
    targetPosition: '' as string | number,
    priority: 'High',
    mappingStatus: 'Not Mapped',
    selectionRationale: '',
    notes: '',
  });

  // Keyword Filters, Search & Rationale Expansion
  const [keywordSearchQuery, setKeywordSearchQuery] = useState('');
  const [keywordRoleFilter, setKeywordRoleFilter] = useState('All');
  const [keywordTypeFilter, setKeywordTypeFilter] = useState('All');
  const [keywordIntentFilter, setKeywordIntentFilter] = useState('All');
  const [keywordPriorityFilter] = useState('All');
  const [keywordStatusFilter, setKeywordStatusFilter] = useState('All');
  const [keywordSortBy] = useState<'keyword' | 'searchVolume' | 'keywordDifficulty' | 'currentPosition' | 'priority'>('keyword');
  const [keywordSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedRationaleKwId, setExpandedRationaleKwId] = useState<string | null>(null);

  // Bulk Import Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRawText, setImportRawText] = useState('');
  const [isSubmittingImport, setIsSubmittingImport] = useState(false);

  // Baseline Observations State (Phase 15 Stage 5)
  const observations = useMemo(() => Array.isArray(project.observations) ? project.observations : [], [project.observations]);
  const [isObservationModalOpen, setIsObservationModalOpen] = useState(false);
  const [editingObservation, setEditingObservation] = useState<any | null>(null);
  const [isSubmittingObservation, setIsSubmittingObservation] = useState(false);
  const [observationForm, setObservationForm] = useState({
    metricName: '',
    source: 'Manual',
    category: 'Performance',
    metricValue: '',
    unit: '',
    observationDate: new Date().toISOString().split('T')[0],
    period: '',
    targetUrl: '',
    device: 'All',
    location: project.targetLocation || 'New Jersey, US',
    notes: '',
    evidence: '',
    isManual: true,
  });
  const [obsSearchQuery, setObsSearchQuery] = useState('');
  const [obsSourceFilter, setObsSourceFilter] = useState('All');
  const [obsCategoryFilter, setObsCategoryFilter] = useState('All');

  // AI Search Engine Optimization (AEO) Items State (Phase 15 Stage 5)
  const aeoItems = useMemo(() => Array.isArray(project.aeoItems) ? project.aeoItems : [], [project.aeoItems]);
  const [isAeoModalOpen, setIsAeoModalOpen] = useState(false);
  const [editingAeoItem, setEditingAeoItem] = useState<any | null>(null);
  const [isSubmittingAeo, setIsSubmittingAeo] = useState(false);
  const [aeoForm, setAeoForm] = useState({
    title: '',
    targetQuery: '',
    platform: 'ChatGPT',
    targetUrl: '',
    category: 'Brand Authority',
    currentVisibility: 'Not Mentioned',
    targetVisibility: 'Primary Source',
    brandMention: 'No',
    competitorMention: '',
    recommendedAction: '',
    priority: 'Medium',
    status: 'Discovered',
    assignedTo: 'Mamun',
    lastCheckedDate: new Date().toISOString().split('T')[0],
    notes: '',
    evidence: '',
    isManual: true,
  });
  const [aeoSearchQuery, setAeoSearchQuery] = useState('');
  const [aeoPlatformFilter, setAeoPlatformFilter] = useState('All');
  const [aeoStatusFilter, setAeoStatusFilter] = useState('All');

  // Reports Filter & Search State
  const [reportSearchQuery, setReportSearchQuery] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState('All');

  // Reports State
  const reports = useMemo(() => Array.isArray(project.reports) ? project.reports : [], [project.reports]);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<any | null>(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportForm, setReportForm] = useState({
    reportId: '',
    sprintTitle: '',
    reportingDate: new Date().toISOString().split('T')[0],
    accountCadence: 'Weekly Sprint',
    executiveSummary: '',
    nextSprintFocus: '',
    status: 'Published',
  });

  const tasks = useMemo(() => Array.isArray(project.tasks) ? project.tasks : [], [project.tasks]);

  // =========================================================================
  // METRICS & COMPUTED VALUES
  // =========================================================================
  const metrics = useMemo(() => {
    const total = tasks.length;
    const verified = tasks.filter((t: any) => t.status === 'Verified').length;
    const inProgress = tasks.filter((t: any) => t.status === 'In Progress').length;
    const pending = tasks.filter((t: any) => t.status === 'Pending').length;
    const needsApproval = tasks.filter((t: any) => t.status === 'Needs Approval').length;
    return { total, verified, inProgress, pending, needsApproval };
  }, [tasks]);

  const workspaceTelemetry = useMemo(() => {
    const verifiedPercent = metrics.total > 0 ? Math.round((metrics.verified / metrics.total) * 100) : 0;
    return [
      {
        id: 'total-tasks',
        filterValue: 'All',
        label: 'Total Tasks',
        value: metrics.total,
        subtitle: '24 Canonical Action Items',
        badge: '100% Scope',
        icon: CheckSquare,
        color: '#6324FC',
      },
      {
        id: 'verified-live',
        filterValue: 'Verified',
        label: 'Verified Live',
        value: metrics.verified,
        subtitle: 'Confirmed on Public HTML',
        badge: `${verifiedPercent}% Verified`,
        icon: CheckCircle2,
        color: '#10B981',
      },
      {
        id: 'needs-approval',
        filterValue: 'Needs Approval',
        label: 'Client Approvals',
        value: metrics.needsApproval,
        subtitle: 'Required Before Deployment',
        badge: metrics.needsApproval > 0 ? `${metrics.needsApproval} Pending` : 'All Clear',
        icon: AlertCircle,
        color: '#F59E0B',
      },
      {
        id: 'in-progress',
        filterValue: 'In Progress',
        label: 'In Progress',
        value: metrics.inProgress,
        subtitle: 'Active Engineering Fixes',
        badge: 'Active Sprints',
        icon: Clock,
        color: '#00E5FF',
      },
      {
        id: 'pending-backlog',
        filterValue: 'Pending',
        label: 'Pending Backlog',
        value: metrics.pending,
        subtitle: 'Ready for Next Execution',
        badge: 'Queued',
        icon: Layers,
        color: '#8B5CF6',
      },
    ];
  }, [metrics]);

  const keywordMetrics = useMemo(() => {
    const total = keywords.length;
    const mapped = keywords.filter((k: any) => k.mappingStatus === 'Mapped').length;
    const needsReview = keywords.filter((k: any) => k.mappingStatus === 'Needs Review').length;
    const notMapped = keywords.filter((k: any) => k.mappingStatus === 'Not Mapped').length;
    const avgDifficulty = total > 0
      ? Math.round(keywords.reduce((acc: number, k: any) => acc + (k.keywordDifficulty || 0), 0) / total)
      : 0;
    return { total, mapped, needsReview, notMapped, avgDifficulty };
  }, [keywords]);

  // Filtered Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t: any) => {
      const matchStatus = statusFilter === 'All' || t.status === statusFilter;
      const matchWorkType = workTypeFilter === 'All' || t.workType === workTypeFilter;
      const matchSearch =
        (t.taskId?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (t.task?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (t.pageOrPlatform?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (t.whyItMatters?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (t.doneProposedAction?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
        (t.nextStep?.toLowerCase() || '').includes(searchQuery.toLowerCase());

      return matchStatus && matchWorkType && matchSearch;
    });
  }, [tasks, statusFilter, workTypeFilter, searchQuery]);

  // Filtered & Sorted Keywords (Requirement A)
  const filteredKeywords = useMemo(() => {
    return keywords
      .filter((k: any) => {
        const q = keywordSearchQuery.toLowerCase();
        const matchSearch =
          (k.keyword?.toLowerCase() || '').includes(q) ||
          (k.selectionRationale?.toLowerCase() || '').includes(q) ||
          (k.targetUrl?.toLowerCase() || '').includes(q) ||
          (k.notes?.toLowerCase() || '').includes(q);
        const matchRole = keywordRoleFilter === 'All' || (k.keywordRole || 'Primary') === keywordRoleFilter;
        const matchType = keywordTypeFilter === 'All' || k.keywordType === keywordTypeFilter;
        const matchIntent = keywordIntentFilter === 'All' || k.searchIntent === keywordIntentFilter;
        const matchPriority = keywordPriorityFilter === 'All' || k.priority === keywordPriorityFilter;
        const matchStatus = keywordStatusFilter === 'All' || k.mappingStatus === keywordStatusFilter;

        return matchSearch && matchRole && matchType && matchIntent && matchPriority && matchStatus;
      })
      .sort((a: any, b: any) => {
        let valA = a[keywordSortBy] ?? 0;
        let valB = b[keywordSortBy] ?? 0;
        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();
        if (valA < valB) return keywordSortDir === 'asc' ? -1 : 1;
        if (valA > valB) return keywordSortDir === 'asc' ? 1 : -1;
        return 0;
      });
  }, [keywords, keywordSearchQuery, keywordRoleFilter, keywordTypeFilter, keywordIntentFilter, keywordPriorityFilter, keywordStatusFilter, keywordSortBy, keywordSortDir]);

  // Filtered Baseline Observations (Requirement B)
  const filteredObservations = useMemo(() => {
    return observations.filter((o: any) => {
      const q = obsSearchQuery.toLowerCase();
      const matchSearch =
        (o.metricName?.toLowerCase() || '').includes(q) ||
        (o.category?.toLowerCase() || '').includes(q) ||
        (o.notes?.toLowerCase() || '').includes(q) ||
        (o.targetUrl?.toLowerCase() || '').includes(q);
      const matchSource = obsSourceFilter === 'All' || o.source === obsSourceFilter;
      const matchCategory = obsCategoryFilter === 'All' || o.category === obsCategoryFilter;
      return matchSearch && matchSource && matchCategory;
    });
  }, [observations, obsSearchQuery, obsSourceFilter, obsCategoryFilter]);

  // Filtered AEO Optimization Items (Requirement C)
  const filteredAeoItems = useMemo(() => {
    return aeoItems.filter((a: any) => {
      const q = aeoSearchQuery.toLowerCase();
      const matchSearch =
        (a.title?.toLowerCase() || '').includes(q) ||
        (a.targetQuery?.toLowerCase() || '').includes(q) ||
        (a.recommendedAction?.toLowerCase() || '').includes(q) ||
        (a.notes?.toLowerCase() || '').includes(q);
      const matchPlatform = aeoPlatformFilter === 'All' || a.platform === aeoPlatformFilter;
      const matchStatus = aeoStatusFilter === 'All' || a.status === aeoStatusFilter;
      return matchSearch && matchPlatform && matchStatus;
    });
  }, [aeoItems, aeoSearchQuery, aeoPlatformFilter, aeoStatusFilter]);

  // Filtered Weekly Reports (Requirement E)
  const filteredReports = useMemo(() => {
    return reports.filter((r: any) => {
      const q = reportSearchQuery.toLowerCase();
      const matchSearch =
        (r.sprintTitle?.toLowerCase() || '').includes(q) ||
        (r.reportId?.toLowerCase() || '').includes(q) ||
        (r.executiveSummary?.toLowerCase() || '').includes(q);
      const matchStatus = reportStatusFilter === 'All' || r.status === reportStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [reports, reportSearchQuery, reportStatusFilter]);

  // =========================================================================
  // TASK HANDLERS
  // =========================================================================
  const handleOpenAddTask = () => {
    const nextNum = (tasks.length + 1).toString().padStart(3, '0');
    setEditingTask(null);
    setTaskForm({
      taskId: `SEO-${nextNum}`,
      priority: 'High',
      status: 'Pending',
      workType: 'Implementation',
      pageOrPlatform: 'Homepage',
      task: '',
      beforeFinding: '',
      doneProposedAction: '',
      whyItMatters: '',
      nextStep: '',
      owner: 'Mamun',
      evidence: '',
      approvalScope: 'Not required',
    });
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: any) => {
    setEditingTask(task);
    setTaskForm({
      taskId: task.taskId || '',
      priority: task.priority || 'High',
      status: task.status || 'Pending',
      workType: task.workType || 'Audit',
      pageOrPlatform: task.pageOrPlatform || '',
      task: task.task || '',
      beforeFinding: task.beforeFinding || '',
      doneProposedAction: task.doneProposedAction || '',
      whyItMatters: task.whyItMatters || '',
      nextStep: task.nextStep || '',
      owner: task.owner || 'Mamun',
      evidence: task.evidence || '',
      approvalScope: task.approvalScope || 'Not required',
    });
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.task.trim()) {
      toast.error('Task title is required');
      return;
    }

    setIsSubmittingTask(true);
    try {
      const res = await addOrUpdateTask(project._id, taskForm);
      if (res.success && res.data) {
        toast.success(res.message || 'Task saved successfully');
        setProject(res.data);
        setIsTaskModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to save task');
      }
    } catch {
      toast.error('Failed to save task');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const isConfirmed = await confirm({
      title: 'Delete SEO Task?',
      message: `Are you sure you want to delete task "${taskId}"? This will update the project matrix.`,
      danger: true,
      confirmText: 'Delete Task',
    });

    if (!isConfirmed) return;

    try {
      const res = await deleteTask(project._id, taskId);
      if (res.success && res.data) {
        toast.success('Task deleted successfully');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Failed to delete task');
      }
    } catch {
      toast.error('Failed to delete task');
    }
  };

  const handleQuickStatusChange = async (task: any, newStatus: string) => {
    try {
      const payload = {
        ...task,
        status: newStatus,
        completedDate: newStatus === 'Verified' ? new Date().toISOString().split('T')[0] : task.completedDate,
      };
      const res = await addOrUpdateTask(project._id, payload);
      if (res.success && res.data) {
        toast.success(`${task.taskId} marked as ${newStatus}`);
        setProject(res.data);
      }
    } catch {
      toast.error('Failed to update status');
    }
  };

  // =========================================================================
  // KEYWORD HANDLERS (Phase 5)
  // =========================================================================
  const handleOpenAddKeyword = () => {
    setEditingKeyword(null);
    setKeywordForm({
      keyword: '',
      keywordRole: 'Primary',
      keywordType: 'Primary',
      searchIntent: 'Commercial',
      targetUrl: project.url || '/',
      targetLocation: project.targetLocation || 'New Jersey, US',
      searchVolume: 0,
      keywordDifficulty: 0,
      currentPosition: '',
      targetPosition: '',
      priority: 'High',
      mappingStatus: 'Not Mapped',
      selectionRationale: '',
      notes: '',
    });
    setIsKeywordModalOpen(true);
  };

  const handleOpenEditKeyword = (kw: any) => {
    setEditingKeyword(kw);
    setKeywordForm({
      keyword: kw.keyword || '',
      keywordRole: kw.keywordRole || 'Primary',
      keywordType: kw.keywordType || 'Primary',
      searchIntent: kw.searchIntent || 'Commercial',
      targetUrl: kw.targetUrl || '',
      targetLocation: kw.targetLocation || project.targetLocation || 'New Jersey, US',
      searchVolume: kw.searchVolume ?? 0,
      keywordDifficulty: kw.keywordDifficulty ?? 0,
      currentPosition: kw.currentPosition !== null && kw.currentPosition !== undefined ? kw.currentPosition : '',
      targetPosition: kw.targetPosition !== null && kw.targetPosition !== undefined ? kw.targetPosition : '',
      priority: kw.priority || 'High',
      mappingStatus: kw.mappingStatus || 'Not Mapped',
      selectionRationale: kw.selectionRationale || '',
      notes: kw.notes || '',
    });
    setIsKeywordModalOpen(true);
  };

  // Bulk Keyword Import Handlers
  const handleOpenImportModal = () => {
    setImportRawText('');
    setIsImportModalOpen(true);
  };

  const handleBulkImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importRawText.trim()) {
      toast.error('Please paste CSV keyword data to import');
      return;
    }

    const lines = importRawText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      toast.error('No valid lines found');
      return;
    }

    // Parse CSV lines
    const parsedKeywords: any[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Skip header row if present
      if (i === 0 && line.toLowerCase().includes('keyword')) continue;

      const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
      if (!cols[0]) continue;

      parsedKeywords.push({
        keyword: cols[0],
        targetUrl: cols[1] || '/',
        keywordRole: cols[2] && ['Primary', 'Secondary'].includes(cols[2]) ? cols[2] : 'Primary',
        keywordType: cols[2] && ['Primary', 'Secondary'].includes(cols[2]) ? cols[2] : 'Primary',
        searchIntent: cols[3] || 'Commercial',
        searchVolume: parseInt(cols[4]) || 0,
        keywordDifficulty: parseInt(cols[5]) || 0,
        currentPosition: cols[6] ? parseInt(cols[6]) : null,
        targetPosition: cols[7] ? parseInt(cols[7]) : null,
        selectionRationale: cols[8] || '',
        notes: cols[9] || '',
      });
    }

    if (parsedKeywords.length === 0) {
      toast.error('Could not parse any keyword records from the supplied text');
      return;
    }

    setIsSubmittingImport(true);
    try {
      const res = await bulkImportKeywords(project._id, parsedKeywords);
      if (res.success && res.data) {
        toast.success(res.message || 'Keywords imported successfully');
        setProject(res.data);
        setIsImportModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to import keywords');
      }
    } catch {
      toast.error('An unexpected error occurred during import');
    } finally {
      setIsSubmittingImport(false);
    }
  };

  // Baseline Observations Handlers
  const handleOpenAddObservation = () => {
    setEditingObservation(null);
    setObservationForm({
      metricName: '',
      source: 'Manual',
      category: 'Performance',
      metricValue: '',
      unit: '',
      observationDate: new Date().toISOString().split('T')[0],
      period: '',
      targetUrl: project.url || '/',
      device: 'All',
      location: project.targetLocation || 'New Jersey, US',
      notes: '',
      evidence: '',
      isManual: true,
    });
    setIsObservationModalOpen(true);
  };

  const handleOpenEditObservation = (obs: any) => {
    setEditingObservation(obs);
    setObservationForm({
      metricName: obs.metricName || '',
      source: obs.source || 'Manual',
      category: obs.category || 'General',
      metricValue: obs.metricValue || '',
      unit: obs.unit || '',
      observationDate: obs.observationDate || new Date().toISOString().split('T')[0],
      period: obs.period || '',
      targetUrl: obs.targetUrl || '',
      device: obs.device || 'All',
      location: obs.location || project.targetLocation || 'New Jersey, US',
      notes: obs.notes || '',
      evidence: obs.evidence || '',
      isManual: obs.isManual !== false,
    });
    setIsObservationModalOpen(true);
  };

  const handleSaveObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!observationForm.metricName.trim()) {
      toast.error('Observation metric name is required');
      return;
    }
    if (observationForm.metricValue === undefined || observationForm.metricValue === null || String(observationForm.metricValue).trim() === '') {
      toast.error('Metric value is required');
      return;
    }

    setIsSubmittingObservation(true);
    try {
      const payload = {
        ...observationForm,
        _id: editingObservation?._id,
      };
      const res = await addOrUpdateObservation(project._id, payload);
      if (res.success && res.data) {
        toast.success(res.message || 'Baseline observation saved');
        setProject(res.data);
        setIsObservationModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to save observation');
      }
    } catch {
      toast.error('Failed to save observation');
    } finally {
      setIsSubmittingObservation(false);
    }
  };

  const handleDeleteObservation = async (obs: any) => {
    const isConfirmed = await confirm({
      title: 'Delete Baseline Observation?',
      message: `Remove observation "${obs.metricName}" (${obs.metricValue} ${obs.unit || ''})? Historical records will be updated.`,
      danger: true,
      confirmText: 'Delete Observation',
    });
    if (!isConfirmed) return;

    try {
      const res = await deleteObservation(project._id, obs._id);
      if (res.success && res.data) {
        toast.success(res.message || 'Observation deleted');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Failed to delete observation');
      }
    } catch {
      toast.error('Failed to delete observation');
    }
  };

  // AEO Item Handlers
  const handleOpenAddAeoItem = () => {
    setEditingAeoItem(null);
    setAeoForm({
      title: '',
      targetQuery: '',
      platform: 'ChatGPT',
      targetUrl: project.url || '/',
      category: 'Brand Authority',
      currentVisibility: 'Not Mentioned',
      targetVisibility: 'Primary Source',
      brandMention: 'No',
      competitorMention: '',
      recommendedAction: '',
      priority: 'Medium',
      status: 'Discovered',
      assignedTo: 'Mamun',
      lastCheckedDate: new Date().toISOString().split('T')[0],
      notes: '',
      evidence: '',
      isManual: true,
    });
    setIsAeoModalOpen(true);
  };

  const handleOpenEditAeoItem = (item: any) => {
    setEditingAeoItem(item);
    setAeoForm({
      title: item.title || '',
      targetQuery: item.targetQuery || '',
      platform: item.platform || 'ChatGPT',
      targetUrl: item.targetUrl || '',
      category: item.category || 'Brand Authority',
      currentVisibility: item.currentVisibility || 'Not Mentioned',
      targetVisibility: item.targetVisibility || 'Primary Source',
      brandMention: item.brandMention || 'No',
      competitorMention: item.competitorMention || '',
      recommendedAction: item.recommendedAction || '',
      priority: item.priority || 'Medium',
      status: item.status || 'Discovered',
      assignedTo: item.assignedTo || 'Mamun',
      lastCheckedDate: item.lastCheckedDate || new Date().toISOString().split('T')[0],
      notes: item.notes || '',
      evidence: item.evidence || '',
      isManual: item.isManual !== false,
    });
    setIsAeoModalOpen(true);
  };

  const handleSaveAeoItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aeoForm.title.trim()) {
      toast.error('AEO item title is required');
      return;
    }
    if (!aeoForm.targetQuery.trim()) {
      toast.error('Target query / prompt is required');
      return;
    }

    setIsSubmittingAeo(true);
    try {
      const payload = {
        ...aeoForm,
        _id: editingAeoItem?._id,
      };
      const res = await addOrUpdateAeoItem(project._id, payload);
      if (res.success && res.data) {
        toast.success(res.message || 'AEO item saved');
        setProject(res.data);
        setIsAeoModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to save AEO item');
      }
    } catch {
      toast.error('Failed to save AEO item');
    } finally {
      setIsSubmittingAeo(false);
    }
  };

  const handleDeleteAeoItem = async (item: any) => {
    const isConfirmed = await confirm({
      title: 'Delete AEO Item?',
      message: `Remove AI visibility tracking for "${item.title}" on ${item.platform}?`,
      danger: true,
      confirmText: 'Delete AEO Item',
    });
    if (!isConfirmed) return;

    try {
      const res = await deleteAeoItem(project._id, item._id);
      if (res.success && res.data) {
        toast.success(res.message || 'AEO item deleted');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Failed to delete AEO item');
      }
    } catch {
      toast.error('Failed to delete AEO item');
    }
  };

  const handleSaveKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keywordForm.keyword.trim()) {
      toast.error('Keyword string is required');
      return;
    }

    setIsSubmittingKeyword(true);
    try {
      const payload = {
        ...keywordForm,
        _id: editingKeyword?._id,
      };
      const res = await addOrUpdateKeyword(project._id, payload);
      if (res.success && res.data) {
        toast.success(res.message || 'Keyword mapping saved successfully');
        setProject(res.data);
        setIsKeywordModalOpen(false);
      } else {
        toast.error(res.error || 'Failed to save keyword');
      }
    } catch {
      toast.error('An unexpected error occurred while saving keyword');
    } finally {
      setIsSubmittingKeyword(false);
    }
  };

  const handleDeleteKeyword = async (kw: any) => {
    const isConfirmed = await confirm({
      title: 'Delete Keyword Mapping?',
      message: `Delete target keyword "${kw.keyword}"? Its ranking benchmarks and URL mapping will be removed.`,
      danger: true,
      confirmText: 'Delete Keyword',
    });

    if (!isConfirmed) return;

    try {
      const res = await deleteKeyword(project._id, kw._id);
      if (res.success && res.data) {
        toast.success(res.message || 'Keyword deleted');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Failed to delete keyword');
      }
    } catch {
      toast.error('Failed to delete keyword');
    }
  };

  // =========================================================================
  // AUDIT & SHARE HANDLERS
  // =========================================================================
  const handleAudit = async () => {
    setIsAuditing(true);
    try {
      const res = await auditSeoProject(project._id);
      if (res.success && res.data) {
        toast.success('Live Google PageSpeed audit completed!');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Audit failed');
      }
    } catch {
      toast.error('Audit failed');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const identifier = project.slug || project.docNumber || project._id;
      const url = `${window.location.origin}/seo/${identifier}`;
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      toast.success('Client weekly SEO report link copied!');
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  // =========================================================================
  // REPORT HANDLERS
  // =========================================================================
  const handleOpenAddReport = () => {
    const year = new Date().getFullYear();
    const count = reports.length + 1;
    setEditingReport(null);
    setReportForm({
      reportId: `REP-${year}-W${String(count).padStart(2, '0')}`,
      sprintTitle: `Sprint ${count}: Weekly SEO Performance & Technical Deliverables`,
      reportingDate: new Date().toISOString().split('T')[0],
      accountCadence: project.cadence ? `${project.cadence} Sprint` : 'Weekly Sprint',
      executiveSummary: project.weeklyNotes || '',
      nextSprintFocus: '',
      status: 'Published',
    });
    setIsReportModalOpen(true);
  };

  const handleOpenEditReport = (r: any) => {
    setEditingReport(r);
    setReportForm({
      reportId: r.reportId || '',
      sprintTitle: r.sprintTitle || '',
      reportingDate: r.reportingDate || new Date().toISOString().split('T')[0],
      accountCadence: r.accountCadence || 'Weekly Sprint',
      executiveSummary: r.executiveSummary || '',
      nextSprintFocus: r.nextSprintFocus || '',
      status: r.status || 'Published',
    });
    setIsReportModalOpen(true);
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.sprintTitle.trim()) {
      toast.error('Sprint title is required');
      return;
    }

    setIsSubmittingReport(true);
    try {
      if (editingReport) {
        const res = await updateSeoReport(project._id, editingReport._id || editingReport.reportId, reportForm);
        if (res.success && res.data) {
          toast.success(res.message || 'Report updated!');
          setProject(res.data);
          setIsReportModalOpen(false);
        } else {
          toast.error(res.error || 'Failed to update report');
        }
      } else {
        const res = await createSeoReport(project._id, reportForm);
        if (res.success && res.data) {
          toast.success(res.message || 'Weekly report created!');
          setProject(res.data);
          setIsReportModalOpen(false);
        } else {
          toast.error(res.error || 'Failed to create report');
        }
      }
    } catch {
      toast.error('Failed to save report');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleDeleteReport = async (report: any) => {
    const isConfirmed = await confirm({
      title: 'Delete Weekly SEO Report?',
      message: `Delete report "${report.sprintTitle}" (${report.reportId})? This action cannot be undone.`,
      danger: true,
      confirmText: 'Delete Report',
    });

    if (!isConfirmed) return;

    try {
      const res = await deleteSeoReport(project._id, report._id || report.reportId);
      if (res.success && res.data) {
        toast.success(res.message || 'Report deleted');
        setProject(res.data);
      } else {
        toast.error(res.error || 'Failed to delete report');
      }
    } catch {
      toast.error('Failed to delete report');
    }
  };

  // Tab-Specific Contextual Action Button Mapping (Requirement D)
  const contextualPrimaryAction = (() => {
    switch (activeMainTab) {
      case 'keywords':
        return {
          label: '+ Add Keyword',
          onClick: handleOpenAddKeyword,
          icon: Key,
        };
      case 'baseline':
        return {
          label: '+ Add Observation',
          onClick: handleOpenAddObservation,
          icon: BarChart3,
        };
      case 'aeo':
        return {
          label: '+ Add AEO Item',
          onClick: handleOpenAddAeoItem,
          icon: Cpu,
        };
      case 'reports':
        return {
          label: '+ Add Weekly Report',
          onClick: handleOpenAddReport,
          icon: FileText,
        };
      case 'tasks':
      default:
        return {
          label: '+ Add Task',
          onClick: handleOpenAddTask,
          icon: Plus,
        };
    }
  })();

  const ContextualActionIcon = contextualPrimaryAction.icon;

  return {
    confirm,
    project,
    setProject,
    activeMainTab,
    setActiveMainTab,
    statusFilter,
    setStatusFilter,
    taskViewMode,
    setTaskViewMode,
    workTypeFilter,
    setWorkTypeFilter,
    searchQuery,
    setSearchQuery,
    isAuditing,
    setIsAuditing,
    copiedLink,
    setCopiedLink,
    isTaskModalOpen,
    setIsTaskModalOpen,
    editingTask,
    setEditingTask,
    isSubmittingTask,
    setIsSubmittingTask,
    taskForm,
    setTaskForm,
    keywords,
    isKeywordModalOpen,
    setIsKeywordModalOpen,
    editingKeyword,
    setEditingKeyword,
    isSubmittingKeyword,
    setIsSubmittingKeyword,
    keywordForm,
    setKeywordForm,
    keywordSearchQuery,
    setKeywordSearchQuery,
    keywordRoleFilter,
    setKeywordRoleFilter,
    keywordTypeFilter,
    setKeywordTypeFilter,
    keywordIntentFilter,
    setKeywordIntentFilter,
    keywordPriorityFilter,
    keywordStatusFilter,
    setKeywordStatusFilter,
    keywordSortBy,
    keywordSortDir,
    expandedRationaleKwId,
    setExpandedRationaleKwId,
    isImportModalOpen,
    setIsImportModalOpen,
    importRawText,
    setImportRawText,
    isSubmittingImport,
    setIsSubmittingImport,
    observations,
    isObservationModalOpen,
    setIsObservationModalOpen,
    editingObservation,
    setEditingObservation,
    isSubmittingObservation,
    setIsSubmittingObservation,
    observationForm,
    setObservationForm,
    obsSearchQuery,
    setObsSearchQuery,
    obsSourceFilter,
    setObsSourceFilter,
    obsCategoryFilter,
    setObsCategoryFilter,
    aeoItems,
    isAeoModalOpen,
    setIsAeoModalOpen,
    editingAeoItem,
    setEditingAeoItem,
    isSubmittingAeo,
    setIsSubmittingAeo,
    aeoForm,
    setAeoForm,
    aeoSearchQuery,
    setAeoSearchQuery,
    aeoPlatformFilter,
    setAeoPlatformFilter,
    aeoStatusFilter,
    setAeoStatusFilter,
    reportSearchQuery,
    setReportSearchQuery,
    reportStatusFilter,
    setReportStatusFilter,
    reports,
    isReportModalOpen,
    setIsReportModalOpen,
    editingReport,
    setEditingReport,
    isSubmittingReport,
    setIsSubmittingReport,
    reportForm,
    setReportForm,
    tasks,
    metrics,
    workspaceTelemetry,
    keywordMetrics,
    filteredTasks,
    filteredKeywords,
    filteredObservations,
    filteredAeoItems,
    filteredReports,
    handleOpenAddTask,
    handleOpenEditTask,
    handleSaveTask,
    handleDeleteTask,
    handleQuickStatusChange,
    handleOpenAddKeyword,
    handleOpenEditKeyword,
    handleOpenImportModal,
    handleBulkImportSubmit,
    handleOpenAddObservation,
    handleOpenEditObservation,
    handleSaveObservation,
    handleDeleteObservation,
    handleOpenAddAeoItem,
    handleOpenEditAeoItem,
    handleSaveAeoItem,
    handleDeleteAeoItem,
    handleSaveKeyword,
    handleDeleteKeyword,
    handleAudit,
    handleCopyLink,
    handleOpenAddReport,
    handleOpenEditReport,
    handleSaveReport,
    handleDeleteReport,
    contextualPrimaryAction,
    ContextualActionIcon,
  };
}

export type SeoWorkspace = ReturnType<typeof useSeoWorkspace>;
