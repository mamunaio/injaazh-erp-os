'use client';

import { useSeoWorkspace } from './_workspace/useSeoWorkspace';
import WorkspaceHeader from './_workspace/WorkspaceHeader';
import TelemetryCards from './_workspace/TelemetryCards';
import WorkspaceTabs from './_workspace/WorkspaceTabs';
import TasksTab from './_workspace/TasksTab';
import KeywordsTab from './_workspace/KeywordsTab';
import ObservationsTab from './_workspace/ObservationsTab';
import AeoTab from './_workspace/AeoTab';
import ReportsTab from './_workspace/ReportsTab';
import TaskModal from './_workspace/TaskModal';
import KeywordModal from './_workspace/KeywordModal';
import ObservationModal from './_workspace/ObservationModal';
import AeoModal from './_workspace/AeoModal';
import KeywordImportModal from './_workspace/KeywordImportModal';

/**
 * SEO project workspace (/seo/[slug]/manage): tasks, keyword mapping, baseline observations,
 * AI search (AEO) tracking and weekly reports. State and handlers live in useSeoWorkspace;
 * each section and modal is its own component in ./_workspace.
 */
export default function SeoProjectWorkspaceClient({
  initialProject,
  userRole,
  openReports = false,
}: {
  initialProject: any;
  userRole?: string;
  openReports?: boolean;
}) {
  const ws = useSeoWorkspace(initialProject, openReports ? 'reports' : 'tasks');

  return (
    <div className="relative min-h-screen text-primary font-sans selection:bg-brand selection:text-white pb-20">


      <div className="max-w-[1750px] mx-auto relative z-10 space-y-6">

        <WorkspaceHeader ws={ws} />

        <TelemetryCards ws={ws} />

        <WorkspaceTabs ws={ws} />

        <TasksTab ws={ws} />

        <KeywordsTab ws={ws} />

        <ObservationsTab ws={ws} />

        <AeoTab ws={ws} />

        <ReportsTab ws={ws} readOnly={userRole === 'viewer'} />

      </div>

      <TaskModal ws={ws} />

      <KeywordModal ws={ws} />

      <ObservationModal ws={ws} />

      <AeoModal ws={ws} />

      <KeywordImportModal ws={ws} />

    </div>
  );
}
