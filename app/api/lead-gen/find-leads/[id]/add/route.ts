import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireApiWriteAuth } from '@/lib/auth';
import { addToProspects } from '@/lib/leadGen/finder/store';

const Body = z.object({
  today: z.iso.date(),
  leads: z
    .array(
      z.object({
        id: z.string().refine((v) => isValidObjectId(v)),
        contactName: z.string().trim().max(120),
        businessEmail: z.string().trim().toLowerCase().pipe(z.email({ error: 'This is not an email address.' })),
        gap: z.string().trim().max(600),
      })
    )
    .min(1)
    .max(200),
});

/** Adds found leads to Prospects. Whoever the ERP knows or must not write to is left out, with the reason. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;
    const { id } = await params;
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!isValidObjectId(id) || !body.success) {
      return NextResponse.json({ error: body.error?.issues[0]?.message || 'Nothing to add.' }, { status: 400 });
    }
    return NextResponse.json(await addToProspects(id, body.data.leads, body.data.today));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
