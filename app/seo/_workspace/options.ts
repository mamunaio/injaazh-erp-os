import type { CustomSelectOption } from '@/components/ui/CustomSelect';

// =========================================================================
// CANONICAL CONSTANTS & TAXONOMY (Matching Hector Rivera Excel Spreadsheet)
// =========================================================================

export const TASK_STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Verified', label: 'Verified', color: '#10B981' },
  { value: 'In Progress', label: 'In Progress', color: '#3B82F6' },
  { value: 'Needs Approval', label: 'Needs Approval', color: '#F59E0B' },
  { value: 'Pending', label: 'Pending', color: '#94A3B8' },
];

export const TASK_PRIORITY_OPTIONS: CustomSelectOption[] = [
  { value: 'High', label: 'High Priority', color: '#EF4444' },
  { value: 'Medium', label: 'Medium Priority', color: '#F59E0B' },
  { value: 'Low', label: 'Low Priority', color: '#10B981' },
];

export const TASK_WORK_TYPE_OPTIONS: CustomSelectOption[] = [
  { value: 'Review', label: 'Review' },
  { value: 'Audit', label: 'Audit' },
  { value: 'Measurement', label: 'Measurement' },
  { value: 'Implementation', label: 'Implementation' },
  { value: 'Verification', label: 'Verification' },
  { value: 'Content', label: 'Content' },
  { value: 'Research', label: 'Research' },
  { value: 'Reporting', label: 'Reporting' },
];

export const TASK_WORK_TYPE_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Work Types' },
  ...TASK_WORK_TYPE_OPTIONS,
];

export const TASK_APPROVAL_SCOPE_OPTIONS: CustomSelectOption[] = [
  { value: 'Not required', label: 'Not required (Direct Technical Fix)' },
  { value: 'Required', label: 'Required (Needs Client Approval)' },
  { value: 'Review before changes', label: 'Review before changes' },
  { value: 'User implemented', label: 'User implemented' },
  { value: 'Not yet applied', label: 'Not yet applied' },
  { value: 'Required for corrections', label: 'Required for corrections' },
];

export const KEYWORD_TYPE_OPTIONS: CustomSelectOption[] = [
  { value: 'Primary', label: 'Primary Target', color: '#6324FC' },
  { value: 'Secondary', label: 'Secondary / Long-Tail', color: '#00E5FF' },
];

export const KEYWORD_TYPE_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Keyword Types' },
  ...KEYWORD_TYPE_OPTIONS,
];

export const SEARCH_INTENT_OPTIONS: CustomSelectOption[] = [
  { value: 'Commercial', label: 'Commercial (High Intent)', color: '#10B981' },
  { value: 'Transactional', label: 'Transactional (Booking/Purchase)', color: '#6324FC' },
  { value: 'Informational', label: 'Informational (Guides/Articles)', color: '#3B82F6' },
  { value: 'Navigational', label: 'Navigational (Brand/Location)', color: '#F59E0B' },
];

export const SEARCH_INTENT_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Search Intents' },
  ...SEARCH_INTENT_OPTIONS,
];

export const KEYWORD_STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Mapped', label: 'Mapped to Page', color: '#10B981' },
  { value: 'Needs Review', label: 'Needs Review / Optimization', color: '#F59E0B' },
  { value: 'Not Mapped', label: 'Not Mapped (Orphan Keyword)', color: '#EF4444' },
];

export const KEYWORD_STATUS_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Mapping Statuses' },
  ...KEYWORD_STATUS_OPTIONS,
];

export const REPORT_CADENCE_OPTIONS: CustomSelectOption[] = [
  { value: 'Weekly Sprint', label: 'Weekly Sprint' },
  { value: 'Bi-weekly Sprint', label: 'Bi-weekly Sprint' },
  { value: 'Monthly Retainer', label: 'Monthly Retainer' },
];

export const REPORT_STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Published', label: 'Published (Visible in Portal)', color: '#10B981' },
  { value: 'Draft', label: 'Draft (Internal Preview)', color: '#F59E0B' },
];

export const KEYWORD_ROLE_OPTIONS: CustomSelectOption[] = [
  { value: 'Primary', label: 'Primary Strategic Role', color: '#6324FC' },
  { value: 'Secondary', label: 'Secondary / Supporting Role', color: '#00E5FF' },
];

export const KEYWORD_ROLE_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Keyword Roles' },
  ...KEYWORD_ROLE_OPTIONS,
];

export const OBSERVATION_SOURCE_OPTIONS: CustomSelectOption[] = [
  { value: 'Manual', label: 'Manual Entry', color: '#6324FC' },
  { value: 'GSC', label: 'Google Search Console', color: '#3B82F6' },
  { value: 'GBP', label: 'Google Business Profile', color: '#10B981' },
  { value: 'PageSpeed', label: 'Google PageSpeed Insights', color: '#F59E0B' },
];

export const OBSERVATION_SOURCE_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Data Sources' },
  ...OBSERVATION_SOURCE_OPTIONS,
];

export const OBSERVATION_CATEGORY_OPTIONS: CustomSelectOption[] = [
  { value: 'Performance', label: 'Performance / Speed' },
  { value: 'Rankings', label: 'Rankings & Search' },
  { value: 'Traffic', label: 'Traffic & Clicks' },
  { value: 'Local', label: 'Local & GBP Presence' },
  { value: 'Technical', label: 'Technical SEO' },
  { value: 'Conversion', label: 'Conversion & Engagement' },
  { value: 'General', label: 'General Benchmark' },
];

export const OBSERVATION_CATEGORY_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Categories' },
  ...OBSERVATION_CATEGORY_OPTIONS,
];

export const OBSERVATION_DEVICE_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Devices' },
  { value: 'Mobile', label: 'Mobile' },
  { value: 'Desktop', label: 'Desktop' },
];

export const AEO_PLATFORM_OPTIONS: CustomSelectOption[] = [
  { value: 'ChatGPT', label: 'OpenAI ChatGPT', color: '#10A37F' },
  { value: 'Perplexity', label: 'Perplexity AI', color: '#20B2AA' },
  { value: 'Gemini', label: 'Google Gemini', color: '#1A73E8' },
  { value: 'Claude', label: 'Anthropic Claude', color: '#D97706' },
  { value: 'Other', label: 'Other AI Platform', color: '#6324FC' },
];

export const AEO_PLATFORM_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All AI Platforms' },
  ...AEO_PLATFORM_OPTIONS,
];

export const AEO_STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Discovered', label: 'Discovered', color: '#94A3B8' },
  { value: 'In Progress', label: 'In Progress', color: '#3B82F6' },
  { value: 'Optimized', label: 'Optimized', color: '#F59E0B' },
  { value: 'Verified', label: 'Verified Citation', color: '#10B981' },
];

export const AEO_STATUS_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'All', label: 'All Statuses' },
  ...AEO_STATUS_OPTIONS,
];

export const AEO_BRAND_MENTION_OPTIONS: CustomSelectOption[] = [
  { value: 'Yes', label: 'Brand Mentioned (Yes)', color: '#10B981' },
  { value: 'Partial', label: 'Partial / Indirect Mention', color: '#F59E0B' },
  { value: 'No', label: 'Not Mentioned (No)', color: '#EF4444' },
];
