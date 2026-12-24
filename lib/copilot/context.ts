import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import { canOpen } from '@/lib/access';
import { requireApiAuth } from '@/lib/auth';
import { DEFAULT_TIME_ZONE, dayKey, safeTimeZone } from '@/lib/workTimer/time';
import type { Lang } from './types';

/** Who is asking, and from where. Every look-up and every action gets this from the server, never from the AI. */
export interface Ctx {
  userId: string;
  name: string;
  role: string;
  lang: Lang;
  timeZone: string;
  /** Calendar day where the person is. */
  today: string;
  now: number;
  /** Page they are on, or '' */
  page: string;
}

/** English or Bangla, whichever the person writes in. */
export const say = (ctx: Pick<Ctx, 'lang'>, en: string, bn: string) => (ctx.lang === 'bn' ? bn : en);

export const mayOpen = (ctx: Pick<Ctx, 'role'>, page: string) => canOpen(ctx.role, page);
export const mayWrite = (ctx: Pick<Ctx, 'role'>) => !!ctx.role && ctx.role !== 'viewer';

const BANGLISH = /\b(ami|amar|amader|apni|tumi|koto|kot[oa]|kon|kono|kobe|keno|kivabe|kemon|ache|achhe|nai|dekhao|dekhan|koro|korun|korbo|korte|hobe|hoyeche|holo|kaj|kajer|aj|ajke|ajker|kal|kalke|taka|kar|kake|er|bolo|bolun|dao|den|theke|eita|oita|shob|sob|baki)\b/gi;

export function languageOf(text: string, fallback: Lang): Lang {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if ((text.match(BANGLISH) || []).length >= 2) return 'bn';
  return /[a-z]{3}/i.test(text) ? 'en' : fallback;
}

/** The role comes from the database, so a changed role counts at once and not after the next sign-in. */
export async function contextOf(req: Request, input: { lang?: unknown; timeZone?: unknown; page?: unknown }): Promise<{ ctx: Ctx } | { errorResponse: Response }> {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth && auth.errorResponse) return { errorResponse: auth.errorResponse };
  await connectDB();
  const user: any = await User.findById(auth.user!.id).select('name role');
  const timeZone = safeTimeZone(input.timeZone ?? DEFAULT_TIME_ZONE);
  const now = Date.now();
  const page = typeof input.page === 'string' && /^\/[a-z0-9/-]{0,120}$/i.test(input.page) ? input.page : '';
  return {
    ctx: {
      userId: auth.user!.id,
      name: String(user?.name || '').slice(0, 80),
      role: user?.role || '',
      lang: input.lang === 'bn' ? 'bn' : 'en',
      timeZone,
      today: dayKey(now, timeZone),
      now,
      page,
    },
  };
}
