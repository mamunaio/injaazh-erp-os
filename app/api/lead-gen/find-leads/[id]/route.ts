import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { wakeFinder } from '@/lib/leadGen/finder/run';
import { deleteSearch, openSearch, setAside, stopSearch } from '@/lib/leadGen/finder/store';
import { ACTIVE } from '@/lib/leadGen/finder/types';

type Params = { params: Promise<{ id: string }> };
const missing = () => NextResponse.json({ error: 'This search is gone.' }, { status: 404 });

export async function GET(req: Request, { params }: Params) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const opened = await openSearch((await params).id);
    if (!opened) return missing();
    if (ACTIVE.includes(opened.search.status)) wakeFinder();
    return NextResponse.json(opened);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

const Change = z.union([
  z.object({ stop: z.literal(true) }),
  z.object({ lead: z.string().refine((v) => isValidObjectId(v)), setAside: z.boolean() }),
]);

export async function PATCH(req: Request, { params }: Params) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const { id } = await params;
    const change = Change.safeParse(await req.json().catch(() => null));
    if (!isValidObjectId(id) || !change.success) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });
    if ('stop' in change.data) await stopSearch(id);
    else await setAside(id, change.data.lead, change.data.setAside);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Params) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const { id } = await params;
    if (!isValidObjectId(id)) return missing();
    await deleteSearch(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
