import { NextResponse } from 'next/server';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { MAX_PICTURE_BYTES, actWithPicture, isPictureAction, listPictures, UnusablePicture, savePicture } from '@/lib/workTimer/pictures';
import { TimerError, isOwner } from '@/lib/workTimer/server';
import { isDayKey } from '@/lib/workTimer/time';

export const dynamic = 'force-dynamic';

/** One day of pictures: your own, or anyone's for the owner. */
export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    const q = new URL(req.url).searchParams;
    const day = q.get('day');
    if (!isDayKey(day)) return NextResponse.json({ success: false, error: 'Invalid request.' }, { status: 400 });
    const me = auth.user!.id;
    const person = q.get('user') || me;
    if (person !== me && !(await isOwner(me))) {
      return NextResponse.json({ success: false, error: 'You can only see your own pictures.' }, { status: 403 });
    }
    return NextResponse.json({ success: true, pictures: await listPictures(person, day) });
  } catch (error) {
    console.error('Work pictures error:', error);
    return NextResponse.json({ success: false, error: 'Could not load the pictures.' }, { status: 500 });
  }
}

/**
 * A new picture of the signed-in person's running session. With `action` it comes with a start, a
 * resume, a pause or a stop, and that only happens once the picture is saved.
 */
export async function POST(req: Request) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    if (Number(req.headers.get('content-length') || 0) > MAX_PICTURE_BYTES + 200_000) {
      return NextResponse.json({ success: false, error: 'The picture is too large.' }, { status: 413 });
    }
    const form = await req.formData().catch(() => null);
    const [full, thumb, sessionId] = [form?.get('full'), form?.get('thumb'), form?.get('sessionId')];
    if (!(full instanceof Blob) || !(thumb instanceof Blob) || typeof sessionId !== 'string') {
      return NextResponse.json({ success: false, error: 'Invalid request.' }, { status: 400 });
    }
    const bytes = async (b: Blob) => Buffer.from(await b.arrayBuffer());
    const files = { full: await bytes(full), thumb: await bytes(thumb) };
    const action = form?.get('action');
    if (isPictureAction(action)) {
      const start = JSON.parse(String(form?.get('start') || '{}'));
      const done = await actWithPicture(auth.user!.id, action, { ...start, sessionId }, files);
      return NextResponse.json({ success: true, now: Date.now(), ...done }, { status: 201 });
    }
    const saved = await savePicture(auth.user!.id, sessionId, files.full, files.thumb);
    return NextResponse.json({ success: true, ...saved }, { status: 201 });
  } catch (error) {
    if (error instanceof TimerError) return NextResponse.json({ success: false, error: error.message, notSaved: error instanceof UnusablePicture }, { status: 409 });
    console.error('Work pictures error:', error);
    return NextResponse.json({ success: false, notSaved: true, error: 'The screenshot could not be saved. Please try again.' }, { status: 502 });
  }
}
