import { NextResponse } from 'next/server';
import { requireApiAuth } from '@/lib/auth';
import { findCities } from '@/lib/leadGen/finder/cities';

/** Towns that fit what is typed in the search. */
export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;
  const typed = (new URL(req.url).searchParams.get('q') || '').slice(0, 60);
  return NextResponse.json({ cities: findCities(typed).map(({ name, state }) => ({ name, state })) });
}
