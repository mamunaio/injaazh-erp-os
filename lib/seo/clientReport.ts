import connectToDatabase from '@/lib/mongodb';
import SeoProject from '@/models/SeoProject';
import { SHARE_KEY, cleanContent, contentFromTasks, type ClientReport, type ClientReportPage } from './report';
import { paperFor } from './paper';

const toClient = (r: any): ClientReport => ({
  id: String(r._id),
  reportId: r.reportId || '',
  title: r.sprintTitle || '',
  date: r.reportingDate || '',
  content: cleanContent(r.content),
});

const page = (p: any, reports: ClientReport[]): ClientReportPage => ({ slug: p.slug, clientName: p.clientName || '', clientCompany: p.clientCompany || '', url: p.url || '', paper: paperFor(p.targetLocation || 'New Jersey, US'), reports });

const newestFirst = (a: any, b: any) => String(b.reportingDate).localeCompare(String(a.reportingDate)) || +new Date(b.publishedAt || 0) - +new Date(a.publishedAt || 0);

/** What stands behind a client's link: the published reports, newest first. Null for a wrong link. */
export async function getClientReports(slug: string, key: string): Promise<ClientReportPage | null> {
  if (!SHARE_KEY.test(key)) return null;
  await connectToDatabase();
  const p: any = await SeoProject.findOne({ slug: String(slug).toLowerCase(), shareKey: key, isDeleted: { $ne: true } }).select('slug clientName clientCompany url targetLocation reports').lean();
  const out = (p?.reports || []).filter((r: any) => r.status === 'Published' && r.publishedAt && r.content).sort(newestFirst);
  return out.length > 0 ? page(p, out.map(toClient)) : null;
}

/** One report as the client would see it, for a signed-in person. The caller checks the sign-in. */
export async function getReportPreview(slug: string, reportId?: string): Promise<{ page: ClientReportPage; isOut: boolean } | null> {
  await connectToDatabase();
  const p: any = await SeoProject.findOne({ slug: String(slug).toLowerCase(), isDeleted: { $ne: true } }).select('slug clientName clientCompany url targetLocation reports').lean();
  const r = reportId ? p?.reports?.find((x: any) => String(x._id) === reportId) : p?.reports?.[0];
  if (!r) return null;
  const report = toClient(r);
  // A report from before Dec 2026 has no words for the client yet: show what the editor will start from.
  if (!r.content) report.content = contentFromTasks(r.tasksSnapshot, { summary: r.executiveSummary, next: r.nextSprintFocus });
  return { page: page(p, [report]), isOut: r.status === 'Published' && !!r.publishedAt };
}
