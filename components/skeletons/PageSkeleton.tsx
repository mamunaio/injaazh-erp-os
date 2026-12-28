'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/components/layout/UserContext';
import { isPublicPage } from '@/components/layout/publicPages';
import { SCREEN_WINDOW } from '@/lib/workTimer/screen';
import * as pages from './pages';
import { skeletonFor, type SkeletonName } from './routes';

const SHAPES: Record<SkeletonName, React.ReactNode> = {
  dashboard: <pages.Dashboard />,
  expenses: <pages.Expenses />,
  expenseArchive: <pages.ExpenseArchive />,
  finance: <pages.Finance />,
  invoices: <pages.Invoices />,
  invoiceForm: <pages.InvoiceForm />,
  projects: <pages.Projects />,
  tasks: <pages.Tasks />,
  timesheets: <pages.Timesheets />,
  teamTime: <pages.TeamTime />,
  teamLogs: <pages.TeamLogs />,
  roadmap: <pages.Roadmap />,
  seo: <pages.Seo />,
  seoWorkspace: <pages.SeoWorkspace />,
  requirements: <pages.Documents />,
  requirementForm: <pages.RequirementForm />,
  proposals: <pages.Documents notes="1101" />,
  proposalForm: <pages.ProposalForm />,
  marketplace: <pages.Marketplace />,
  platform: <pages.Platform />,
  projectDetails: <pages.ProjectDetails />,
  clients: <pages.Clients />,
  outreach: <pages.Outreach />,
  settings: <pages.Settings />,
  lgDashboard: <pages.LeadGenDashboard />,
  lgProspects: <pages.LeadGenProspects />,
  lgFindLeads: <pages.LeadGenFindLeads />,
  lgDailyOutreach: <pages.LeadGenList />,
  lgClients: <pages.LeadGenList figures={5} filters={2} />,
  lgTime: <pages.LeadGenList filters={2} />,
  lgTasks: <pages.LeadGenList filters={3} />,
  lgDelivery: <pages.LeadGenList filters={3} />,
  lgFinancials: <pages.LeadGenFinancials />,
  lgSettings: <pages.LeadGenSettings />,
  plain: <pages.Plain />,
};

/** Says "Loading" once to a screen reader. The shapes themselves mean nothing there. */
export function Loading({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" data-skeleton="">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="pointer-events-none select-none">{children}</div>
    </div>
  );
}

/**
 * The page that is being opened, in grey. Every loading.tsx shows this one, because Next.js may
 * go through several of them on the way to a nested page and the picture must not change.
 * The menu and the top bar belong to the layout and stay usable.
 */
export default function PageSkeleton() {
  const pathname = usePathname();
  const { user } = useUser();

  // Client pages, sign-in and the small screenshot window have no menu and no ERP look.
  if (isPublicPage(pathname) || pathname === SCREEN_WINDOW) {
    return (
      <Loading>
        <div className="grid min-h-screen place-items-center">
          <span className="block h-7 w-7 rounded-full border-2 border-secondary/25 border-t-secondary motion-safe:animate-spin" />
        </div>
      </Loading>
    );
  }

  const name = skeletonFor(pathname, user?.role);
  if (!name.startsWith('lg')) return <Loading>{SHAPES[name]}</Loading>;
  return (
    <Loading>
      <div className="mx-auto w-full max-w-[1600px] space-y-4">
        <pages.LeadGenTabs />
        {SHAPES[name]}
      </div>
    </Loading>
  );
}

/** A Lead Gen page under its real tabs. */
export function LeadGenSkeleton() {
  return <Loading>{SHAPES[skeletonFor(usePathname(), undefined)]}</Loading>;
}
