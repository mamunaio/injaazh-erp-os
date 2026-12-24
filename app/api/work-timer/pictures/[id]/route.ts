import { NextResponse } from 'next/server';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { deletePicture, readPicture } from '@/lib/workTimer/pictures';
import { isOwner } from '@/lib/workTimer/server';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ success: false, error: 'This picture does not exist any more.' }, { status: 404 });

/** The picture itself. There is no other way to it: the storage is private and gives out no links. */
export async function GET(req: Request, { params }: Params) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    const me = auth.user!.id;
    const q = new URL(req.url).searchParams;
    const picture = await readPicture((await params).id, { id: me, isOwner: await isOwner(me) }, q.get('size') === 'thumb' ? 'thumb' : 'full');
    if (!picture) return notFound();
    const name = `screen-${picture.takenAt.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${picture.type === 'image/webp' ? 'webp' : 'jpg'}`;
    return new NextResponse(new Uint8Array(picture.body), {
      headers: {
        'Content-Type': picture.type,
        'Content-Length': String(picture.body.length),
        'Content-Disposition': `${q.get('download') ? 'attachment' : 'inline'}; filename="${name}"`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Cache-Control': 'private, max-age=600',
        // Another person on the same computer must not get it from the browser's memory.
        Vary: 'Cookie',
      },
    });
  } catch (error) {
    console.error('Work picture error:', error);
    return NextResponse.json({ success: false, error: 'Could not load the picture.' }, { status: 502 });
  }
}

/** Your own picture, together with the minutes it stands for. */
export async function DELETE(req: Request, { params }: Params) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth && auth.errorResponse) return auth.errorResponse;
    const result = await deletePicture((await params).id, auth.user!.id);
    return result ? NextResponse.json({ success: true, ...result }) : notFound();
  } catch (error) {
    console.error('Work picture error:', error);
    return NextResponse.json({ success: false, error: 'Could not delete the picture.' }, { status: 500 });
  }
}
