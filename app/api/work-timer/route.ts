import { NextResponse } from 'next/server';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { deleteSessionPictures } from '@/lib/workTimer/pictures';
import { TimerError, discardTimer, getTimer, renameTask, startTimer, stopTimer, timerChoices, timerEvent } from '@/lib/workTimer/server';

/**
 * The signed-in person's own work timer. The person always comes from the session, never from the request.
 * A plain route instead of server actions: a tab that stays open for days keeps working after a deploy,
 * and a desktop helper can use the same address later.
 */

export const dynamic = 'force-dynamic';

const reply = (data: object) => NextResponse.json({ success: true, now: Date.now(), ...data });

function failure(error: unknown) {
  if (error instanceof TimerError) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
  console.error('Work timer error:', error);
  return NextResponse.json({ success: false, error: 'The timer could not be reached. Please try again.' }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    const userId = auth.user!.id;
    if (new URL(req.url).searchParams.get('choices')) return reply({ choices: await timerChoices(userId) });
    return reply({ timer: await getTimer(userId) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    const userId = auth.user!.id;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ success: false, error: 'Invalid request.' }, { status: 400 });

    if (body.action === 'start') return reply({ timer: await startTimer(userId, body) });

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    switch (body.action) {
      case 'touch': {
        const idle = body.idleSince;
        const idleSince = idle === null ? null : typeof idle === 'number' && Number.isFinite(idle) ? idle : undefined;
        return reply({ timer: await timerEvent(userId, sessionId, { type: 'touch', idleSince }) });
      }
      case 'pause':
      case 'resume':
        return reply({ timer: await timerEvent(userId, sessionId, { type: body.action }) });
      case 'answer':
        return reply({ timer: await timerEvent(userId, sessionId, { type: 'answer', from: Number(body.from), keep: body.keep === true }) });
      case 'task':
        return reply({ timer: await renameTask(userId, sessionId, body.task) });
      case 'discard':
        await discardTimer(userId, sessionId);
        await deleteSessionPictures(userId, sessionId);
        return reply({ timer: null });
      case 'stop': {
        const result = await stopTimer(userId, sessionId);
        return reply({ result, timer: result.status === 'question' ? result.timer : result.status === 'none' ? await getTimer(userId) : null });
      }
      default:
        return NextResponse.json({ success: false, error: 'Invalid request.' }, { status: 400 });
    }
  } catch (error) {
    return failure(error);
  }
}
