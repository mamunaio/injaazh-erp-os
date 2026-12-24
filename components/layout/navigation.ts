import {
  Briefcase, CheckSquare, ClipboardList, Clock, DollarSign, FileText, Flame, Globe, Home,
  Map, Send, Settings, TrendingUp, Users, Wallet, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
}

export interface NavGroup {
  name: string;
  icon: LucideIcon;
  items: NavItem[];
}

/** The whole menu, shared by the desktop rail, the wide sidebar and the phone bar. */
export const NAV_GROUPS: NavGroup[] = [
  { name: 'Home', icon: Home, items: [{ name: 'Dashboard', href: '/dashboard', icon: Home }] },
  {
    name: 'Sales',
    icon: Flame,
    items: [
      { name: 'Lead Gen', href: '/lead-gen/dashboard', icon: Flame },
      { name: 'Outreach', href: '/outreach', icon: Send },
      { name: 'Marketplace', href: '/marketplace', icon: Globe },
      { name: 'Clients', href: '/marketplace/clients', icon: Users },
      { name: 'Proposals', href: '/proposals', icon: FileText },
    ],
  },
  {
    name: 'Work',
    icon: Briefcase,
    items: [
      { name: 'Projects', href: '/projects', icon: Briefcase },
      { name: 'Requirements', href: '/requirements', icon: ClipboardList },
      { name: 'SEO & reporting', href: '/seo', icon: TrendingUp },
      { name: 'Tasks & work log', href: '/tasks', icon: CheckSquare },
      { name: 'Roadmap', href: '/roadmap', icon: Map },
      { name: 'Timesheets', href: '/timesheets', icon: Clock },
      { name: 'Team time', href: '/timesheets/team', icon: Users },
    ],
  },
  {
    name: 'Money',
    icon: DollarSign,
    items: [
      { name: 'Finance', href: '/finance', icon: DollarSign },
      { name: 'Expenses', href: '/daily-expenses', icon: Wallet },
    ],
  },
  { name: 'Settings', icon: Settings, items: [{ name: 'Settings', href: '/settings', icon: Settings }] },
];

const ROLE_PAGES: Record<string, string[]> = {
  editor: ['/dashboard', '/lead-gen/dashboard', '/outreach', '/marketplace', '/marketplace/clients', '/projects', '/proposals', '/requirements', '/seo', '/tasks', '/roadmap', '/timesheets'],
  marketplace_team: ['/dashboard', '/lead-gen/dashboard', '/outreach', '/marketplace', '/marketplace/clients', '/proposals', '/requirements', '/seo', '/tasks', '/timesheets'],
};

/** Everyone's hours are for the owner alone. */
const OWNER_PAGES = ['/daily-expenses', '/timesheets/team'];

function canSee(role: string | undefined, href: string): boolean {
  if (role === 'owner') return true;
  if (role === 'admin') return !OWNER_PAGES.includes(href);
  return role ? (ROLE_PAGES[role] || []).includes(href) : false;
}

/** Menu groups this role may open. Groups with nothing left are dropped. */
export function navGroupsFor(role: string | undefined): NavGroup[] {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => canSee(role, i.href)) }))
    .filter((g) => g.items.length > 0);
}

export function isActivePath(href: string, pathname: string): boolean {
  if (href === '/dashboard') return pathname === '/' || pathname === '/dashboard';
  if (href === '/lead-gen/dashboard') return pathname.startsWith('/lead-gen');
  if (href === '/marketplace') return pathname.startsWith('/marketplace') && !pathname.startsWith('/marketplace/clients');
  if (href === '/timesheets') return pathname === '/timesheets';
  return pathname === href || pathname.startsWith(`${href}/`);
}
