import { NextResponse } from 'next/server';
import { ActionError, cancelAction, confirmAction, undoAction } from '@/lib/copilot/act';
import { contextOf } from '@/lib/copilot/context';

/** The person's press on a card. Only the id counts: what it does was written down when the card was made. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await req.json().catch(() => null);
    const press = { confirm: confirmAction, cancel: cancelAction, undo: undoAction }[body?.press as string];
    if (!press) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    const who = await contextOf(req, { lang: body.lang, timeZone: body.timeZone });
    if ('errorResponse' in who) return who.errorResponse;
    return NextResponse.json({ block: await press(who.ctx, (await params).id) });
  } catch (err) {
    if (err instanceof ActionError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error('[copilot] press failed:', (err as Error)?.message);
    return NextResponse.json({ error: 'It could not be saved. Please try again.' }, { status: 500 });
  }
}
