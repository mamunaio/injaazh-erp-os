/** Which skeleton belongs to an address. Kept apart from the drawing, so it can be tested. */
import { MARKETPLACE_ROLES } from '@/lib/access';

export type SkeletonName =
  | 'dashboard' | 'expenses' | 'expenseArchive' | 'finance' | 'invoices' | 'invoiceForm'
  | 'projects' | 'tasks' | 'timesheets' | 'teamTime' | 'teamLogs' | 'roadmap'
  | 'seo' | 'seoWorkspace' | 'requirements' | 'requirementForm' | 'proposals' | 'proposalForm'
  | 'marketplace' | 'platform' | 'projectDetails' | 'clients' | 'outreach' | 'settings'
  | 'lgDashboard' | 'lgProspects' | 'lgFindLeads' | 'lgDailyOutreach' | 'lgClients' | 'lgTime' | 'lgTasks'
  | 'lgDelivery' | 'lgFinancials' | 'lgSettings'
  | 'plain';

const OWNER = ['owner'];
const MARKETPLACE = MARKETPLACE_ROLES;
const NOT_TEAM_MEMBER = ['owner', 'admin', 'editor', 'marketplace_team', 'viewer'];

/**
 * First match wins. The roles repeat the redirect in the page itself: someone who will be sent
 * away sees the plain skeleton and not the shape of a page they may not open.
 */
const ROUTES: [RegExp, SkeletonName, string[]?][] = [
  [/^\/dashboard$/, 'dashboard'],
  [/^\/daily-expenses$/, 'expenses', OWNER],
  [/^\/daily-expenses\/archive$/, 'expenseArchive', OWNER],
  [/^\/finance$/, 'finance', NOT_TEAM_MEMBER],
  [/^\/finance\/invoices$/, 'invoices', NOT_TEAM_MEMBER],
  [/^\/finance\/invoices\/create$/, 'invoiceForm', NOT_TEAM_MEMBER],
  [/^\/projects$/, 'projects', NOT_TEAM_MEMBER],
  [/^\/tasks$/, 'tasks'],
  [/^\/timesheets$/, 'timesheets'],
  [/^\/timesheets\/team$/, 'teamTime', OWNER],
  [/^\/team-logs$/, 'teamLogs', OWNER],
  [/^\/roadmap$/, 'roadmap'],
  [/^\/seo$/, 'seo'],
  [/^\/seo\/[^/]+\/manage$/, 'seoWorkspace'],
  [/^\/requirements$/, 'requirements'],
  [/^\/requirements\/(create|[^/]+\/edit)$/, 'requirementForm', NOT_TEAM_MEMBER],
  [/^\/proposals$/, 'proposals'],
  [/^\/proposals\/(create|[^/]+\/edit)$/, 'proposalForm', NOT_TEAM_MEMBER],
  [/^\/marketplace$/, 'marketplace', MARKETPLACE],
  [/^\/marketplace\/clients$/, 'clients', MARKETPLACE],
  [/^\/marketplace\/[^/]+$/, 'platform', NOT_TEAM_MEMBER],
  [/^\/marketplace\/[^/]+\/[^/]+$/, 'projectDetails', NOT_TEAM_MEMBER],
  [/^\/outreach$/, 'outreach'],
  [/^\/settings$/, 'settings'],
  [/^\/lead-gen(\/dashboard)?$/, 'lgDashboard'],
  [/^\/lead-gen\/prospects$/, 'lgProspects'],
  [/^\/lead-gen\/find-leads$/, 'lgFindLeads'],
  [/^\/lead-gen\/(daily-outreach|daily-log)$/, 'lgDailyOutreach'],
  [/^\/lead-gen\/clients$/, 'lgClients'],
  [/^\/lead-gen\/(time-tracking|time-log)$/, 'lgTime'],
  [/^\/lead-gen\/(team-tasks|tasks)$/, 'lgTasks'],
  [/^\/lead-gen\/(delivery-sops|calendar)$/, 'lgDelivery'],
  [/^\/lead-gen\/financials$/, 'lgFinancials'],
  [/^\/lead-gen\/settings$/, 'lgSettings'],
];

export function skeletonFor(pathname: string, role: string | undefined): SkeletonName {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const match = ROUTES.find(([pattern]) => pattern.test(path));
  if (!match) return 'plain';
  const [, name, roles] = match;
  return !roles || (role && roles.includes(role)) ? name : 'plain';
}
