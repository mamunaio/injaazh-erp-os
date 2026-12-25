import React, { cache } from 'react';
import type { Metadata } from 'next';
import { getClientReports } from '@/lib/seo/clientReport';
import ReportClientView from '../../ReportClientView';
import ReportNotOpen from '../../ReportNotOpen';

export const dynamic = 'force-dynamic';

const load = cache(getClientReports);

type Props = { params: Promise<{ slug: string; key: string }>; searchParams: Promise<{ report?: string | string[] }> };

/** The address is the key to the report, so no other site may learn it and no search engine keep it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, key } = await params;
  const page = await load(decodeURIComponent(slug), key);
  return { title: page ? `Website report for ${page.clientName} | Injaazh Global` : 'Website report | Injaazh Global', robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

/** What a client opens from their mail or WhatsApp: /seo/<client>/<key>, newest report first. */
export default async function ClientReportPage({ params, searchParams }: Props) {
  const [{ slug, key }, { report }] = await Promise.all([params, searchParams]);
  const page = await load(decodeURIComponent(slug), key);
  if (!page) return <ReportNotOpen />;
  const selected = page.reports.find((r) => r.reportId === report) || page.reports[0];
  return <ReportClientView key={selected.id} page={page} selected={selected.id} shareKey={key} />;
}
