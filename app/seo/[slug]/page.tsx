import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { getReportPreview } from '@/lib/seo/clientReport';
import ReportClientView from '../ReportClientView';
import ReportNotOpen from '../ReportNotOpen';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Website report | Injaazh Global', robots: { index: false, follow: false } };

/**
 * A look at a report before it goes out, for whoever is signed in to the ERP: /seo/<client>?report=<id>.
 * Clients read theirs under /seo/<client>/<key>. This address alone tells a stranger nothing.
 */
export default async function ReportPreviewPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ report?: string | string[] }> }) {
  if (!(await getAuthUser())) return <ReportNotOpen />;
  const [{ slug }, { report }] = await Promise.all([params, searchParams]);
  const preview = await getReportPreview(decodeURIComponent(slug), typeof report === 'string' ? report : undefined);
  if (!preview) redirect(`/seo/${slug}/manage`);
  return <ReportClientView page={preview.page} selected={preview.page.reports[0].id} preview={{ isOut: preview.isOut }} />;
}
