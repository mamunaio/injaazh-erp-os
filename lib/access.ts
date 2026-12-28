/** Which role may open which page. The menu and the Copilot both go by this list. */

const ROLE_PAGES: Record<string, string[]> = {
  editor: ['/dashboard', '/lead-gen/dashboard', '/find-leads', '/outreach', '/marketplace', '/marketplace/clients', '/projects', '/proposals', '/requirements', '/seo', '/tasks', '/roadmap', '/timesheets'],
  marketplace_team: ['/dashboard', '/lead-gen/dashboard', '/find-leads', '/outreach', '/marketplace', '/marketplace/clients', '/proposals', '/requirements', '/seo', '/tasks', '/timesheets'],
};

/** Everyone's hours and the private expenses are for the owner alone. */
const OWNER_PAGES = ['/daily-expenses', '/timesheets/team'];

/** The marketplace pages send every other role back to the dashboard. */
export const MARKETPLACE_ROLES = ['owner', 'admin', 'marketplace_team'];

/** Shown in the menu. */
export function canSee(role: string | undefined, href: string): boolean {
  if (role === 'owner') return true;
  if (role === 'admin') return !OWNER_PAGES.includes(href);
  return role ? (ROLE_PAGES[role] || []).includes(href) : false;
}

/** In the menu, and the page itself lets the role in as well. */
export function canOpen(role: string | undefined, href: string): boolean {
  if (href.startsWith('/marketplace') && !MARKETPLACE_ROLES.includes(role || '')) return false;
  return canSee(role, href);
}
