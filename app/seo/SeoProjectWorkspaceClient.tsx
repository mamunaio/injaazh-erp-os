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
import ReportModal from './_workspace/ReportModal';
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
}: {
  initialProject: any;
  userRole?: string;
}) {
  const ws = useSeoWorkspace(initialProject);

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-white font-sans selection:bg-[#6324FC] selection:text-white pb-20">

      {/* Ambient background glows */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-1/6 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] bg-[#6324FC]/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-[#00E5FF]/5 rounded-full blur-[130px]" />
      </div>

      <div className="max-w-[1750px] mx-auto relative z-10 space-y-6">

        <WorkspaceHeader ws={ws} />

        <TelemetryCards ws={ws} />

        <WorkspaceTabs ws={ws} />

        <TasksTab ws={ws} />

        <KeywordsTab ws={ws} />

        <ObservationsTab ws={ws} />

        <AeoTab ws={ws} />

        <ReportsTab ws={ws} />

      </div>

      <TaskModal ws={ws} />

      <KeywordModal ws={ws} />

      <ReportModal ws={ws} />

      <ObservationModal ws={ws} />

      <AeoModal ws={ws} />

      <KeywordImportModal ws={ws} />

    </div>
  );
}
