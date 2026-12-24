import { NextResponse } from 'next/server';
import { ActionError, offerAction } from '@/lib/copilot/act';
import { newId, saveMessages } from '@/lib/copilot/chats';
import { contextOf } from '@/lib/copilot/context';

/** A button on a card asks for a change. The answer is the card that says exactly what will change; nothing is written yet. */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || typeof body.kind !== 'string') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    const who = await contextOf(req, { lang: body.lang, timeZone: body.timeZone });
    if ('errorResponse' in who) return who.errorResponse;
    const block = await offerAction(who.ctx, body.kind, body.args);
    const message = { id: newId(), from: 'ai' as const, text: '', at: Date.now(), blocks: [block] };
    const chat = await saveMessages(who.ctx, body.chat, [message]);
    return NextResponse.json({ message, chat });
  } catch (err) {
    if (err instanceof ActionError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error('[copilot] offer failed:', (err as Error)?.message);
    return NextResponse.json({ error: 'It could not be prepared. Please try again.' }, { status: 500 });
  }
}
