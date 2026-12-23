/**
 * What a requirements document says and how it splits into pages.
 * Plain functions with no React or browser code, shared by the form, the client page and the PDF.
 */

export type FeaturePriority = 'Must Have' | 'Should Have' | 'Nice to Have';
export type FeatureStatus = 'Included' | 'Future Scope' | 'Optional Add-on';

export interface DocFeature {
  title: string;
  description?: string;
  priority?: FeaturePriority;
  status?: FeatureStatus;
}

export interface DocModule {
  name: string;
  description?: string;
  features: DocFeature[];
}

export interface DocPrerequisite {
  title: string;
  provided?: boolean;
  notes?: string;
}

export interface RequirementDoc {
  _id?: string;
  slug?: string;
  docNumber?: string;
  version?: string;
  title: string;
  status?: string;
  createdAt?: string | Date;
  companyName?: string;
  companyEmail?: string;
  companyWebsite?: string;
  clientName: string;
  clientCompany?: string;
  clientEmail?: string;
  clientPhone?: string;
  executiveSummary?: string;
  targetAudience?: string;
  timelineEstimate?: string;
  techStack?: string[];
  modules?: DocModule[];
  clientPrerequisites?: DocPrerequisite[];
  outOfScope?: string[];
  clientSignoff?: {
    approved?: boolean;
    approvedBy?: string;
    approvedAt?: string | Date;
    feedbackNotes?: string;
  };
}

export const PRIORITY_LABEL: Record<FeaturePriority, string> = {
  'Must Have': 'Must have',
  'Should Have': 'Should have',
  'Nice to Have': 'Nice to have',
};

/** Only the two exceptions get a label. The document says that everything else is included. */
export const STATUS_LABEL: Partial<Record<FeatureStatus, string>> = {
  'Future Scope': 'Later phase',
  'Optional Add-on': 'Optional extra',
};

const list = <T,>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function countScope(modules: DocModule[] | undefined) {
  const features = list(modules).flatMap((m) => list(m?.features));
  const later = features.filter((f) => f.status === 'Future Scope').length;
  const optional = features.filter((f) => f.status === 'Optional Add-on').length;
  return { modules: list(modules).length, included: features.length - later - optional, later, optional };
}

/** "3 modules with 12 features included. 2 features are planned for a later phase and 1 is an optional extra." */
export function scopeSentence(modules: DocModule[] | undefined): string {
  const c = countScope(modules);
  if (c.modules === 0) return '';
  const first = `${plural(c.modules, 'module')} with ${plural(c.included, 'feature')} included.`;
  if (c.later && c.optional) {
    return `${first} ${plural(c.later, 'feature')} ${c.later === 1 ? 'is' : 'are'} planned for a later phase and ${c.optional} ${c.optional === 1 ? 'is an optional extra' : 'are optional extras'}.`;
  }
  if (c.later) return `${first} ${plural(c.later, 'feature')} ${c.later === 1 ? 'is' : 'are'} planned for a later phase.`;
  if (c.optional) return `${first} ${plural(c.optional, 'feature')} ${c.optional === 1 ? 'is an optional extra' : 'are optional extras'}.`;
  return first;
}

/** What the client sees as the state of the document. */
export function clientStatus(status: string | undefined): { label: string; tone: 'done' | 'changes' | 'open' } {
  if (status === 'Approved') return { label: 'Approved', tone: 'done' };
  if (status === 'Changes Requested') return { label: 'Changes requested', tone: 'changes' };
  if (status === 'Draft') return { label: 'Draft', tone: 'open' };
  return { label: 'Waiting for your approval', tone: 'open' };
}

export function paragraphs(text: string | undefined): string[] {
  return (text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// --- Checks before saving -------------------------------------------------------------------

export interface FormIssue {
  /** Id of the form field to move to. */
  field: string;
  message: string;
}

const filled = (v: string | undefined) => !!v && v.trim() !== '';

/** Things that must be fixed first. Text that would otherwise be dropped on save counts as one. */
export function findBlockingIssues(doc: RequirementDoc): FormIssue[] {
  const issues: FormIssue[] = [];
  if (!filled(doc.title)) issues.push({ field: 'req-title', message: 'Add a project title' });
  if (!filled(doc.clientName)) issues.push({ field: 'req-client-name', message: "Add the client's name" });
  if (!filled(doc.clientEmail)) issues.push({ field: 'req-client-email', message: "Add the client's email" });
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(doc.clientEmail!.trim())) {
    issues.push({ field: 'req-client-email', message: 'Check the client email, it does not look complete' });
  }

  const modules = list(doc.modules);
  modules.forEach((m, i) => {
    const hasContent = filled(m.description) || list(m.features).some((f) => filled(f.title) || filled(f.description));
    if (!filled(m.name) && hasContent) issues.push({ field: `req-module-${i}`, message: `Name module ${i + 1}` });
    list(m.features).forEach((f, j) => {
      if (!filled(f.title) && filled(f.description)) {
        issues.push({ field: `req-feature-${i}-${j}`, message: `Name feature ${j + 1} in module ${i + 1}` });
      }
    });
  });
  if (!modules.some((m) => filled(m.name))) issues.push({ field: 'req-modules', message: 'Add at least one module' });

  list(doc.clientPrerequisites).forEach((p, i) => {
    if (!filled(p.title) && filled(p.notes)) issues.push({ field: `req-need-${i}`, message: `Name item ${i + 1} in "What you need from the client"` });
  });
  return issues;
}

/** Things worth a look before the client opens it. They never stop a save. */
export function findGaps(doc: RequirementDoc): FormIssue[] {
  const gaps: FormIssue[] = [];
  if (!filled(doc.executiveSummary)) gaps.push({ field: 'req-summary', message: 'No project summary yet' });
  if (!filled(doc.timelineEstimate)) gaps.push({ field: 'req-timeline', message: 'No timeline yet' });
  list(doc.modules).forEach((m, i) => {
    if (filled(m.name) && !list(m.features).some((f) => filled(f.title))) {
      gaps.push({ field: `req-module-${i}`, message: `"${m.name.trim()}" has no features` });
    }
  });
  if (!list(doc.outOfScope).some(filled)) gaps.push({ field: 'req-exclusions', message: 'Nothing listed as not included' });
  return gaps;
}

// --- Pages of the PDF -----------------------------------------------------------------------

export interface PageBlock {
  top: number;
  bottom: number;
  /** A heading moves to the next page together with what follows it. */
  keepWithNext?: boolean;
}

export interface PageSlice {
  start: number;
  end: number;
}

/**
 * Splits a tall document into pages without cutting through a block. A block taller than a page
 * is cut at the last of `lineBreaks` (the gaps between its lines of text) that still fits.
 */
export function paginate(blocks: PageBlock[], pageHeight: number, lineBreaks: number[] = []): PageSlice[] {
  if (blocks.length === 0 || pageHeight <= 0) return [];
  const sorted = [...blocks].sort((a, b) => a.top - b.top);
  const breaks = [...lineBreaks].sort((a, b) => a - b);

  const groups: PageSlice[] = [];
  let open: PageSlice | null = null;
  for (const b of sorted) {
    if (open) open.end = Math.max(open.end, b.bottom);
    else open = { start: b.top, end: b.bottom };
    if (!b.keepWithNext) {
      groups.push(open);
      open = null;
    }
  }
  if (open) groups.push(open);

  const pages: PageSlice[] = [];
  let start = groups[0].start;
  let end = start;
  for (const g of groups) {
    if (g.end - start > pageHeight && g.start > start) {
      pages.push({ start, end });
      start = g.start;
    }
    while (g.end - start > pageHeight) {
      const limit = start + pageHeight;
      const fit = breaks.filter((y) => y > start + 1 && y <= limit).pop();
      const cut = fit ?? limit;
      pages.push({ start, end: cut });
      start = cut;
    }
    end = Math.max(g.end, start);
  }
  if (end > start) pages.push({ start, end });
  return pages;
}
