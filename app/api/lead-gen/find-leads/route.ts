import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { wakeFinder } from '@/lib/leadGen/finder/run';
import { listSearches, startSearch } from '@/lib/leadGen/finder/store';
import { ACTIVE } from '@/lib/leadGen/finder/types';

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const searches = await listSearches();
    // Goes on with a search that a restart of the server cut off.
    if (searches.some((s) => ACTIVE.includes(s.status))) wakeFinder();
    return NextResponse.json({ searches });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

const Ask = z.object({ city: z.string().min(1).max(80), state: z.string().length(2), trade: z.string().max(40), miles: z.number().int() });

export async function POST(req: Request) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const ask = Ask.safeParse(await req.json().catch(() => null));
    if (!ask.success) return NextResponse.json({ error: 'Pick a town, a kind of business and a distance.' }, { status: 400 });
    let id: string;
    try {
      id = await startSearch(ask.data, auth.user.name || auth.user.email || '');
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
    wakeFinder();
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
