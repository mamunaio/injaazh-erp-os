import { NextResponse } from 'next/server';
import { requireApiAuth } from '@/lib/auth';
import { readFile } from '@/lib/fileStorage';

/**
 * Serves a file uploaded through /api/upload from MongoDB GridFS.
 * Authentication is required (also enforced by the proxy for all /api routes).
 * The same hardening headers that previously applied to /uploads/* are kept:
 * the file is always downloaded, never rendered or executed in the app's origin.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    const file = await readFile(id);
    if (!file) {
      return NextResponse.json({ success: false, error: 'File not found' }, { status: 404 });
    }

    const asciiName = file.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Content-Length': String(file.buffer.length),
        'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Error serving file:', error);
    return NextResponse.json({ success: false, error: 'Failed to load file' }, { status: 500 });
  }
}
