'use server';

/**
 * SEO reports for clients: bring one in, write it, publish it, send it.
 * The first part is for the ERP and needs a signed-in person who may write. The last two actions
 * belong to the client's page: they work with the secret of the client's link and nothing else.
 */
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import connectToDatabase from '@/lib/mongodb';
import SeoProject from '@/models/SeoProject';
import User from '@/models/User';
import { getAuthUser, requireWriteAuth } from '@/lib/auth';
import { getSystemSettings } from '@/app/actions/settingsActions';
import { isValidEmail, sendSeoReportEmail } from '@/lib/emailService';
import { createNotification } from '@/lib/notificationService';
import { getClientIpFromHeaders, hitRateLimit } from '@/lib/rateLimit';
import { serializeSeoProject } from '@/lib/seo/serialize';
import { NothingFound, readMarkdown, readTracker, type ReadResult } from '@/lib/seo/readReport';
import { NotASpreadsheet, readXlsx } from '@/lib/seo/xlsxCells';
import { ANSWER_MAX, SHARE_KEY, cleanContent, clientPath, contentFromTasks, dayOnly, keepAnswers, publishProblems, type ReportContent } from '@/lib/seo/report';

const FILE_MAX = 5 * 1024 * 1024;
const ID = /^[a-f\d]{24}$/i;
const today = () => new Date().toISOString().slice(0, 10);

type Result<T = object> = ({ success: true; project: any; message: string } & T) | { success: false; error: string };

const fail = (error: string): { success: false; error: string } => ({ success: false, error });

/** Signs in, finds the project and turns anything unexpected into a line the person can read. */
async function withProject<T>(projectId: string, work: (project: any, user: { id: string; email: string }) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const user = await requireWriteAuth();
    if (!ID.test(String(projectId))) return fail('This project was not found.');
    await connectToDatabase();
    const project = await SeoProject.findById(projectId);
    if (!project || project.isDeleted) return fail('This project was not found.');
    return await work(project, user);
  } catch (error: any) {
    console.error('SEO report action failed:', error?.message || error);
    return fail(error?.message || 'That did not work. Please try again.');
  }
}

function done<T extends object>(project: any, message: string, extra: T): Result<T> {
  try {
    revalidatePath('/seo');
    revalidatePath(`/seo/${project.slug}`, 'layout');
  } catch {
    // Outside a request, as in tests, there is nothing to refresh.
  }
  return { success: true, project: serializeSeoProject(project.toObject()), message, ...extra };
}

const find = (project: any, id: string) => (project.reports || []).find((r: any) => String(r._id) === String(id));

function nextNumber(project: any): string {
  const year = new Date().getFullYear();
  const used = new Set((project.reports || []).map((r: any) => r.reportId));
  for (let n = used.size + 1; ; n++) {
    const id = `REP-${year}-${String(n).padStart(2, '0')}`;
    if (!used.has(id)) return id;
  }
}

async function addDraft(project: any, draft: { title: string; date: string; content: ReportContent }) {
  project.reports.unshift({
    reportId: nextNumber(project),
    sprintTitle: draft.title || `Website report, ${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`,
    reportingDate: draft.date || today(),
    accountCadence: project.cadence || '',
    status: 'Draft',
    content: draft.content,
  });
  await project.save();
  return String(project.reports[0]._id);
}

/** A draft from an Excel tracker (.xlsx) or from a finished report saved as Markdown (.md). */
export async function importSeoReport(projectId: string, form: FormData): Promise<Result<{ reportId: string; notes: string[] }>> {
  return withProject(projectId, async (project) => {
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return fail('Choose a file first.');
    if (file.size > FILE_MAX) return fail('This file is over 5 MB. Save the tracker without pictures and try again.');

    let read: ReadResult;
    try {
      if (/\.(md|markdown|txt)$/i.test(file.name)) read = readMarkdown(await file.text());
      else if (/\.xlsx$/i.test(file.name)) read = readTracker(readXlsx(Buffer.from(await file.arrayBuffer())), dayOnly(form.get('finishedAfter')));
      else return fail('Choose an Excel file (.xlsx) or a report saved as Markdown (.md).');
    } catch (error) {
      if (error instanceof NothingFound || error instanceof NotASpreadsheet) return fail(error.message);
      throw error;
    }
    const reportId = await addDraft(project, read);
    return done(project, 'Draft made. Nothing is visible to the client yet.', { reportId, notes: read.notes });
  });
}

/** A draft to write by hand, empty or filled from the tasks in the workspace. */
export async function startSeoReport(projectId: string, from: 'tasks' | 'empty'): Promise<Result<{ reportId: string }>> {
  return withProject(projectId, async (project) => {
    const content = from === 'tasks' ? contentFromTasks(project.toObject().tasks) : cleanContent({});
    const reportId = await addDraft(project, { title: '', date: '', content });
    return done(project, 'Draft made. Nothing is visible to the client yet.', { reportId });
  });
}

/** Saves the words. A report that is out already changes on the client's page at once. */
export async function saveSeoReport(projectId: string, reportId: string, input: { title: string; date: string; content: ReportContent }): Promise<Result> {
  return withProject(projectId, async (project) => {
    const report = find(project, reportId);
    if (!report) return fail('This report was not found.');
    const title = String(input?.title || '').trim().slice(0, 200);
    const content = keepAnswers(cleanContent(input?.content), cleanContent(report.content));
    const isOut = report.status === 'Published' && report.publishedAt;
    if (isOut) {
      const problems = publishProblems(title, content);
      if (problems.length > 0) return fail(problems.join(' '));
    } else {
      // Also for a report from before Dec 2026: it said Published, but no client can see it.
      report.status = 'Draft';
    }
    report.sprintTitle = title || 'Report without a title';
    report.reportingDate = dayOnly(input?.date) || report.reportingDate;
    report.content = content;
    project.markModified('reports');
    await project.save();
    return done(project, isOut ? "Saved. The client's page shows it now." : 'Draft saved.', {});
  });
}

export async function publishSeoReport(projectId: string, reportId: string, publish: boolean): Promise<Result> {
  return withProject(projectId, async (project) => {
    const report = find(project, reportId);
    if (!report) return fail('This report was not found.');
    if (publish) {
      const problems = publishProblems(report.sprintTitle, cleanContent(report.content));
      if (problems.length > 0) return fail(problems.join(' '));
      report.status = 'Published';
      report.publishedAt = new Date();
      if (!SHARE_KEY.test(project.shareKey || '')) project.shareKey = crypto.randomBytes(16).toString('hex');
    } else {
      report.status = 'Draft';
      report.publishedAt = null;
    }
    await project.save();
    return done(project, publish ? 'Published. The client has not been told yet.' : 'Taken off the client page.', {});
  });
}

export async function deleteSeoReport(projectId: string, reportId: string): Promise<Result> {
  return withProject(projectId, async (project) => {
    if (!find(project, reportId)) return fail('This report was not found.');
    project.reports = project.reports.filter((r: any) => String(r._id) !== String(reportId));
    await project.save();
    return done(project, 'Report deleted.', {});
  });
}

/** A new link for the client. The old one stops working at once. */
export async function renewSeoReportLink(projectId: string): Promise<Result> {
  return withProject(projectId, async (project) => {
    project.shareKey = crypto.randomBytes(16).toString('hex');
    await project.save();
    return done(project, 'New link made. The old link no longer opens.', {});
  });
}

/** The address the mail goes out from, or an empty one when mail is not set up. */
export async function getReportSender(): Promise<{ from: string; name: string }> {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();
    const [settings, person] = await Promise.all([getSystemSettings('smtp'), User.findById(user.id).select('name').lean() as Promise<any>]);
    const smtp = settings.success ? settings.data : null;
    const ready = smtp?.host && smtp?.user && smtp?.pass;
    return { from: ready ? String(smtp.fromEmail || smtp.user) : '', name: person?.name || '' };
  } catch {
    return { from: '', name: '' };
  }
}

export async function emailSeoReport(projectId: string, reportId: string, mail: { to: string; subject: string; message: string }): Promise<Result> {
  return withProject(projectId, async (project, user) => {
    const report = find(project, reportId);
    if (!report || report.status !== 'Published' || !report.publishedAt) return fail('Publish the report first.');
    const to = String(mail?.to || '').trim();
    const subject = String(mail?.subject || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const message = String(mail?.message || '').trim().slice(0, 5000);
    if (!isValidEmail(to) || /[,;<>]/.test(to)) return fail('Enter one email address.');
    if (!subject || !message) return fail('Write a subject and a message.');

    const base = (process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const sent = await sendSeoReportEmail({ to, subject, message, viewUrl: base + clientPath(project.slug, project.shareKey, report.reportId) });
    if (!sent.success) return fail(`The email was not sent. ${'error' in sent ? sent.error : ''}`.trim());

    // The mail is out. If noting it fails, saying "not sent" would make someone send it twice.
    try {
      report.deliveries.push({ channel: 'email', to, at: new Date().toISOString(), by: user.email });
      await project.save();
    } catch (error) {
      console.error('SEO report was sent, but not noted:', error);
    }
    return done(project, `Sent to ${to}.`, {});
  });
}

/** WhatsApp sends from the person's own phone, so they tell the ERP that it went out. */
export async function noteWhatsappDelivery(projectId: string, reportId: string): Promise<Result> {
  return withProject(projectId, async (project, user) => {
    const report = find(project, reportId);
    if (!report || report.status !== 'Published') return fail('Publish the report first.');
    report.deliveries.push({ channel: 'whatsapp', to: project.clientName, at: new Date().toISOString(), by: user.email });
    await project.save();
    return done(project, 'Noted as sent on WhatsApp.', {});
  });
}

// ---------- The client's page ----------

interface ClientRef {
  slug: string;
  key: string;
  report: string;
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Only a published report behind the right link. Every value is checked to be text, never a query. */
function published(ref: ClientRef) {
  const slug = text(ref?.slug, 200).toLowerCase();
  const key = text(ref?.key, 64);
  const report = text(ref?.report, 40);
  if (!slug || !SHARE_KEY.test(key) || !ID.test(report)) return null;
  return { report, filter: { slug, shareKey: key, isDeleted: { $ne: true }, reports: { $elemMatch: { _id: report, status: 'Published', publishedAt: { $ne: null } } } } };
}

/** Counted from the page itself, so the preview that WhatsApp or a mail program makes is not a visit. */
export async function noteReportOpened(ref: ClientRef): Promise<void> {
  try {
    const target = published(ref);
    if (!target || (await getAuthUser())) return;
    await connectToDatabase();
    const now = new Date();
    await SeoProject.updateOne(target.filter, { $inc: { 'reports.$.opens.count': 1, viewCount: 1 }, $set: { 'reports.$.opens.lastAt': now, lastViewedAt: now }, $min: { 'reports.$.opens.firstAt': now } }, { timestamps: false });
  } catch (error) {
    console.error('SEO report visit was not counted:', error);
  }
}

export async function answerReportQuestion(ref: ClientRef, questionId: string, answer: string): Promise<{ success: boolean; answeredAt?: string; error?: string }> {
  const sorry = 'Your answer was not saved. Please try again, or reply to our message.';
  try {
    const target = published(ref);
    const question = text(questionId, 40);
    const words = text(answer, ANSWER_MAX);
    if (!target || !/^[\w-]+$/.test(question)) return { success: false, error: sorry };
    if (!words) return { success: false, error: 'Please write your answer first.' };

    const limit = await hitRateLimit(`seo-answer:${getClientIpFromHeaders(await headers())}`, 30, 10 * 60);
    if (!limit.allowed) return { success: false, error: 'That was a lot at once. Please try again in a few minutes.' };

    await connectToDatabase();
    const answeredAt = new Date().toISOString();
    // Straight to the one answer, so a report that is being edited in the ERP keeps everything else.
    const saved = await SeoProject.findOneAndUpdate(
      { ...target.filter, 'reports.content.questions.id': question },
      { $set: { 'reports.$[report].content.questions.$[question].answer': words, 'reports.$[report].content.questions.$[question].answeredAt': answeredAt } },
      { arrayFilters: [{ 'report._id': new mongoose.Types.ObjectId(target.report) }, { 'question.id': question }], new: true, strict: false }
    ).lean();
    const now = (saved as any)?.reports?.find((r: any) => String(r._id) === target.report)?.content?.questions?.find((q: any) => q.id === question);
    if (now?.answer !== words) return { success: false, error: sorry };

    await createNotification('proposal', `${(saved as any).clientName} answered "${now.title}" in the SEO report.`, `/seo/${(saved as any).slug}/manage`);
    return { success: true, answeredAt };
  } catch (error) {
    console.error('SEO report answer was not saved:', error);
    return { success: false, error: sorry };
  }
}
