import { cleanContent } from './report';

const iso = (value: any) => (value ? new Date(value).toISOString() : null);

/**
 * Helper to slugify client/project title
 */
export function generateSeoSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Deep-clones and serializes a Mongoose document/subdocuments to a plain object
 * safe to be sent over Server Actions boundary to Client Components
 */
export function serializeSeoProject(p: any) {
  const idStr = p._id ? p._id.toString() : (p.id || '');
  return {
    _id: idStr,
    id: idStr,
    docNumber: p.docNumber || 'SEO-2026-001',
    slug: p.slug || generateSeoSlug(p.clientName || 'seo-project'),
    clientName: p.clientName || '',
    clientCompany: p.clientCompany || '',
    clientEmail: p.clientEmail || '',
    url: p.url || '',
    status: p.status || 'Active',
    lastAudited: p.lastAudited || new Date().toISOString(),

    lighthouse: {
      performance: p.lighthouse?.performance ?? 48,
      accessibility: p.lighthouse?.accessibility ?? 88,
      bestPractices: p.lighthouse?.bestPractices ?? 90,
      seo: p.lighthouse?.seo ?? 85,
    },
    vitals: {
      lcp: { value: p.vitals?.lcp?.value ?? 17.8, unit: p.vitals?.lcp?.unit ?? 's', status: p.vitals?.lcp?.status ?? 'Failed' },
      cls: { value: p.vitals?.cls?.value ?? 0.0, unit: p.vitals?.cls?.unit ?? '', status: p.vitals?.cls?.status ?? 'Passed' },
      inp: { value: p.vitals?.inp?.value ?? 340, unit: p.vitals?.inp?.unit ?? 'ms', status: p.vitals?.inp?.status ?? 'Needs Improvement' },
    },
    aeo: {
      chatgptMentions: p.aeo?.chatgptMentions ?? 142,
      chatgptTrend: p.aeo?.chatgptTrend ?? 'up',
      chatgptTrendValue: p.aeo?.chatgptTrendValue ?? 14,
      perplexityScore: p.aeo?.perplexityScore ?? 82,
      perplexityTrend: p.aeo?.perplexityTrend ?? 'up',
      perplexityTrendValue: p.aeo?.perplexityTrendValue ?? 8,
      historicalData: (p.aeo?.historicalData || []).map((h: any) => ({
        date: h.date,
        chatgpt: h.chatgpt,
        perplexity: h.perplexity,
      })),
    },

    tasks: (p.tasks || []).map((t: any) => ({
      _id: t._id ? t._id.toString() : (t.id || ''),
      taskId: t.taskId || '',
      priority: t.priority || 'Medium',
      status: t.status || 'Pending',
      workType: t.workType || 'Audit',
      pageOrPlatform: t.pageOrPlatform || '',
      task: t.task || '',
      beforeFinding: t.beforeFinding || '',
      doneProposedAction: t.doneProposedAction || '',
      whyItMatters: t.whyItMatters || '',
      nextStep: t.nextStep || '',
      owner: t.owner || 'Team',
      loggedDate: t.loggedDate || '',
      completedDate: t.completedDate || '',
      evidence: t.evidence || '',
      approvalScope: t.approvalScope || 'Not required',
      clientApprovedAt: t.clientApprovedAt ? new Date(t.clientApprovedAt).toISOString() : null,
      clientNotes: t.clientNotes || '',
    })),

    keywords: (p.keywords || []).map((k: any) => ({
      _id: k._id ? k._id.toString() : (k.id || ''),
      keyword: k.keyword || '',
      keywordRole: k.keywordRole || 'Primary',
      keywordType: k.keywordType || 'Primary',
      searchIntent: k.searchIntent || 'Commercial',
      targetUrl: k.targetUrl || '',
      targetLocation: k.targetLocation || 'New Jersey, US',
      searchVolume: k.searchVolume ?? 0,
      keywordDifficulty: k.keywordDifficulty ?? 0,
      currentPosition: k.currentPosition ?? null,
      targetPosition: k.targetPosition ?? null,
      priority: k.priority || 'Medium',
      mappingStatus: k.mappingStatus || 'Not Mapped',
      selectionRationale: k.selectionRationale || '',
      notes: k.notes || '',
      lastUpdated: k.lastUpdated || (k.updatedAt ? new Date(k.updatedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
      createdAt: k.createdAt ? new Date(k.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: k.updatedAt ? new Date(k.updatedAt).toISOString() : new Date().toISOString(),
    })),

    baseline: {
      gsc: {
        period: p.baseline?.gsc?.period || 'Last 3 months / US / Web',
        organicClicks: p.baseline?.gsc?.organicClicks ?? 20,
        impressions: p.baseline?.gsc?.impressions ?? 374,
        ctr: p.baseline?.gsc?.ctr ?? 0.053,
        averagePosition: p.baseline?.gsc?.averagePosition ?? 28.5,
        exactBrandClicks: p.baseline?.gsc?.exactBrandClicks ?? 15,
        exactBrandShare: p.baseline?.gsc?.exactBrandShare ?? 0.75,
      },
      gbp: {
        period: p.baseline?.gbp?.period || 'Oct 2026',
        profileViews: p.baseline?.gbp?.profileViews ?? 246,
        profileInteractions: p.baseline?.gbp?.profileInteractions ?? 36,
        calls: p.baseline?.gbp?.calls ?? 3,
        websiteClicks: p.baseline?.gbp?.websiteClicks ?? 2,
        directionRequests: p.baseline?.gbp?.directionRequests ?? 31,
        chatClicks: p.baseline?.gbp?.chatClicks ?? 0,
        reportedBookings: p.baseline?.gbp?.reportedBookings ?? 0,
      },
      pageSpeed: {
        mobile: {
          performance: p.baseline?.pageSpeed?.mobile?.performance ?? 48,
          fcp: p.baseline?.pageSpeed?.mobile?.fcp ?? 5.5,
          lcp: p.baseline?.pageSpeed?.mobile?.lcp ?? 17.8,
          tbt: p.baseline?.pageSpeed?.mobile?.tbt ?? 340,
          cls: p.baseline?.pageSpeed?.mobile?.cls ?? 0,
        },
        desktop: {
          performance: p.baseline?.pageSpeed?.desktop?.performance ?? 44,
          fcp: p.baseline?.pageSpeed?.desktop?.fcp ?? 0.9,
          lcp: p.baseline?.pageSpeed?.desktop?.lcp ?? 3.3,
          tbt: p.baseline?.pageSpeed?.desktop?.tbt ?? 830,
          cls: p.baseline?.pageSpeed?.desktop?.cls ?? 0,
        },
      },
      onSite: {
        platform: p.baseline?.onSite?.platform || 'Squarespace',
        pagesWithMetadata: p.baseline?.onSite?.pagesWithMetadata ?? 16,
        totalPages: p.baseline?.onSite?.totalPages ?? 16,
        imagesWithAlt: p.baseline?.onSite?.imagesWithAlt ?? 51,
        totalImages: p.baseline?.onSite?.totalImages ?? 52,
      },
    },

    weeklyNotes: p.weeklyNotes || '',
    cadence: p.cadence || 'Weekly',
    targetLocation: p.targetLocation || 'New Jersey, US',
    viewCount: p.viewCount ?? 0,
    shareKey: p.shareKey || '',
    lastViewedAt: p.lastViewedAt ? new Date(p.lastViewedAt).toISOString() : null,

    reports: (p.reports || []).map((r: any) => ({
      _id: r._id ? r._id.toString() : (r.id || ''),
      reportId: r.reportId || '',
      sprintTitle: r.sprintTitle || '',
      reportingDate: r.reportingDate || '',
      accountCadence: r.accountCadence || 'Weekly Sprint',
      executiveSummary: r.executiveSummary || '',
      highlights: Array.isArray(r.highlights) ? r.highlights : [],
      nextSprintFocus: r.nextSprintFocus || '',
      status: r.status || 'Draft',
      tasksSnapshot: Array.isArray(r.tasksSnapshot) ? JSON.parse(JSON.stringify(r.tasksSnapshot)) : [],
      baselineSnapshot: r.baselineSnapshot ? JSON.parse(JSON.stringify(r.baselineSnapshot)) : {},
      vitalsSnapshot: r.vitalsSnapshot ? JSON.parse(JSON.stringify(r.vitalsSnapshot)) : {},
      lighthouseSnapshot: r.lighthouseSnapshot ? JSON.parse(JSON.stringify(r.lighthouseSnapshot)) : {},
      aeoSnapshot: r.aeoSnapshot ? JSON.parse(JSON.stringify(r.aeoSnapshot)) : {},
      content: r.content ? cleanContent(r.content) : null,
      publishedAt: iso(r.publishedAt),
      deliveries: (r.deliveries || []).map((d: any) => ({ channel: d.channel, to: d.to || '', at: d.at || '', by: d.by || '' })),
      opens: { count: r.opens?.count || 0, firstAt: iso(r.opens?.firstAt), lastAt: iso(r.opens?.lastAt) },
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : new Date().toISOString(),
    })),

    observations: (p.observations || []).map((o: any) => ({
      _id: o._id ? o._id.toString() : (o.id || ''),
      metricName: o.metricName || '',
      source: o.source || 'Manual',
      category: o.category || 'General',
      metricValue: o.metricValue || '',
      unit: o.unit || '',
      observationDate: o.observationDate || (o.createdAt ? new Date(o.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
      period: o.period || '',
      targetUrl: o.targetUrl || '',
      device: o.device || 'All',
      location: o.location || '',
      notes: o.notes || '',
      evidence: o.evidence || '',
      isManual: o.isManual !== false,
      createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: o.updatedAt ? new Date(o.updatedAt).toISOString() : new Date().toISOString(),
    })),

    aeoItems: (p.aeoItems || []).map((a: any) => ({
      _id: a._id ? a._id.toString() : (a.id || ''),
      title: a.title || '',
      targetQuery: a.targetQuery || '',
      platform: a.platform || 'ChatGPT',
      targetUrl: a.targetUrl || '',
      category: a.category || 'Brand Authority',
      currentVisibility: a.currentVisibility || 'Not Mentioned',
      targetVisibility: a.targetVisibility || 'Primary Source',
      brandMention: a.brandMention || 'No',
      competitorMention: a.competitorMention || '',
      recommendedAction: a.recommendedAction || '',
      priority: a.priority || 'Medium',
      status: a.status || 'Discovered',
      assignedTo: a.assignedTo || 'Team',
      lastCheckedDate: a.lastCheckedDate || (a.createdAt ? new Date(a.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
      notes: a.notes || '',
      evidence: a.evidence || '',
      isManual: a.isManual !== false,
      createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : new Date().toISOString(),
    })),

    createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : new Date().toISOString(),
  };
}
