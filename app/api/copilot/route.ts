import { NextResponse } from 'next/server';
import { checkAiRateLimit } from '@/lib/rateLimit';
import { answer, answerReady, statusFor, type Answer } from '@/lib/copilot/answer';
import { deleteChat, dropFailedTry, historyFor, listChats, newId, openChat, saveMessages, type SavedMessage } from '@/lib/copilot/chats';
import { contextOf, languageOf, mayWrite } from '@/lib/copilot/context';
import { readyById, readyQuestions } from '@/lib/copilot/read';
import type { CopilotEvent, CopilotHome } from '@/lib/copilot/types';

/**
 * The AI Copilot. Who is asking always comes from the session, and what they may see from their role in
 * the database; the AI provider only ever gets the results of look-ups that this person may do.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_QUESTION = 4000;
const wrong = (error: string, status = 400, headers?: Record<string, string>) => NextResponse.json({ error }, { status, headers });

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const who = await contextOf(req, { lang: params.get('lang'), timeZone: params.get('tz') });
    if ('errorResponse' in who) return who.errorResponse;
    const { ctx } = who;
    const id = params.get('chat');
    if (id) {
      const messages = await openChat(ctx, id);
      return messages ? NextResponse.json({ messages }) : wrong('This chat is no longer there.', 404);
    }
    const [status, chats] = await Promise.all([statusFor(ctx), listChats(ctx)]);
    return NextResponse.json({ status, ready: readyQuestions(ctx), chats, canAct: mayWrite(ctx) } satisfies CopilotHome);
  } catch (err) {
    console.error('[copilot] could not open:', (err as Error)?.message);
    return wrong('The Copilot could not be reached.', 500);
  }
}

export async function DELETE(req: Request) {
  try {
    const who = await contextOf(req, {});
    if ('errorResponse' in who) return who.errorResponse;
    const gone = await deleteChat(who.ctx, new URL(req.url).searchParams.get('chat'));
    return gone ? NextResponse.json({ ok: true }) : wrong('This chat is no longer there.', 404);
  } catch (err) {
    console.error('[copilot] could not delete:', (err as Error)?.message);
    return wrong('It could not be deleted.', 500);
  }
}

/** Answers line by line: each line is one CopilotEvent as JSON. */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return wrong('Invalid request.');
    const who = await contextOf(req, { lang: body.lang, timeZone: body.timeZone, page: body.page });
    if ('errorResponse' in who) return who.errorResponse;
    const { ctx } = who;

    const ready = typeof body.ready === 'string' ? readyById(ctx, body.ready) : undefined;
    const question = ready ? ready.text : typeof body.text === 'string' ? body.text.trim().slice(0, MAX_QUESTION) : '';
    if (!question) return wrong('Write a question first.');
    if (!ready) {
      ctx.lang = languageOf(question, ctx.lang);
      // One budget per person for everything that uses AI, see lib/rateLimit.ts.
      const limit = await checkAiRateLimit(ctx.userId);
      if (!limit.allowed) return wrong(limit.message, 429, { 'Retry-After': String(limit.retryAfterSec) });
    }

    if (body.again === true) await dropFailedTry(ctx, body.chat);
    const history = ready ? [] : await historyFor(ctx, body.chat);
    const asked: SavedMessage = { id: newId(), from: 'user', text: question, at: ctx.now };
    const stop = new AbortController();
    req.signal.addEventListener('abort', () => stop.abort());

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();
        const emit = (e: CopilotEvent) => {
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
          } catch {
            // The person closed the page. What was found is still saved below.
          }
        };
        try {
          // Saved before the answer, so that a stopped one still belongs to its chat.
          const chat = await saveMessages(ctx, body.chat, [asked]).catch((err) => {
            console.error('[copilot] could not save the question:', err?.message);
            return '';
          });
          if (chat) emit({ t: 'chat', id: chat });
          let found: Answer;
          try {
            found = ready ? await answerReady(ctx, ready.use, emit) : await answer(ctx, history, question, emit, stop.signal);
          } catch (err) {
            console.error('[copilot] answer failed:', (err as Error)?.message);
            found = { text: '', blocks: [], looked: [], suggestions: [], refs: '', problem: ctx.lang === 'bn' ? 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Something went wrong. Please try again.' };
          }
          const { refs, ...shown } = found;
          const reply = { id: newId(), from: 'ai' as const, at: Date.now(), ...shown };
          if (chat) await saveMessages(ctx, chat, [{ ...reply, refs }]).catch((err) => console.error('[copilot] could not save the answer:', err?.message));
          emit({ t: 'end', message: reply, status: await statusFor(ctx).catch(() => ({ state: 'ready' as const, label: 'AI' })) });
        } finally {
          try {
            controller.close();
          } catch {
            // already closed by the browser
          }
        }
      },
      cancel() {
        stop.abort();
      },
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' },
    });
  } catch (err) {
    console.error('[copilot] failed:', (err as Error)?.message);
    return wrong('The Copilot could not be reached. Please try again.', 500);
  }
}
