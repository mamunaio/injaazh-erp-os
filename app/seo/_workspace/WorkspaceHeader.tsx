'use client';

import { PageHeader, primaryButton, quietButton } from '@/components/ui/page';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, ExternalLink, Eye, Gauge, UploadCloud } from 'lucide-react';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function WorkspaceHeader({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    isAuditing,
    copiedLink,
    clientLink,
    reports,
    handleOpenImportModal,
    handleAudit,
    handleCopyLink,
    contextualPrimaryAction,
    ContextualActionIcon,
  } = ws;

  return (
    <PageHeader
      title={project.clientName}
      note={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a href={project.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-ink hover:underline">
            {project.url} <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {project.targetLocation && <span>{project.targetLocation}</span>}
          <span>{project.docNumber || 'No document number'}, {String(project.status).toLowerCase()}</span>
        </span>
      }
    >
      <Link href="/seo" className={quietButton}><ArrowLeft className="h-4 w-4" /> All projects</Link>
      <button type="button" onClick={handleCopyLink} title="Copy the client's report link" className={quietButton}>
        {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiedLink ? 'Copied' : 'Copy client link'}
      </button>
      {reports.length > 0 && <Link href={clientLink || `/seo/${project.slug}`} target="_blank" className={quietButton}><Eye className="h-4 w-4" /> {clientLink ? 'Client page' : 'Preview report'}</Link>}
      <button type="button" onClick={handleAudit} disabled={isAuditing} className={quietButton}>
        <Gauge className={`h-4 w-4 ${isAuditing ? 'animate-spin' : ''}`} /> {isAuditing ? 'Checking speed' : 'Speed check'}
      </button>
      {activeMainTab === 'keywords' && (
        <button type="button" onClick={handleOpenImportModal} className={quietButton}><UploadCloud className="h-4 w-4" /> Import keywords</button>
      )}
      <button type="button" onClick={contextualPrimaryAction.onClick} className={primaryButton}>
        <ContextualActionIcon className="h-4 w-4" /> {contextualPrimaryAction.label}
      </button>
    </PageHeader>
  );
}
