import { NextResponse } from 'next/server';
import { apiForbiddenResponse, requireApiAuth } from '@/lib/auth';
import { isOwner, teamTime } from '@/lib/workTimer/server';
import { isDayKey } from '@/lib/workTimer/time';

export const dynamic = 'force-dynamic';

/** Everyone's time for one week. Owner only. */
export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    if (!(await isOwner(auth.user!.id))) return apiForbiddenResponse('Only the owner can see the time of the team.');
    const q = new URL(req.url).searchParams;
    const week = q.get('week');
    return NextResponse.json({ success: true, data: await teamTime({ timeZone: q.get('tz'), week: isDayKey(week) ? week : undefined }) });
  } catch (error) {
    console.error('Team time error:', error);
    return NextResponse.json({ success: false, error: 'Could not load the time of the team.' }, { status: 500 });
  }
}
