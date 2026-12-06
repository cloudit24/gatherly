import { NextResponse } from 'next/server';
import { canEditForm, canViewForm, forbidden, getCurrentUser, unauthorized } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { parseSchema } from '@/lib/forms';
import { cleanGuest, listGuests, MAX_GUESTS_PER_INVITATION, newGuestToken, parseGuestLines, type GuestInput } from '@/lib/guests';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

async function formFields(id: string) {
  const form = await prisma.form.findUnique({ where: { id }, select: { schema: true } });
  return form ? parseSchema(form.schema).fields : null;
}

/** The guest list with each guest's latest reply. */
export async function GET(_req: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  if (!canViewForm(me, params.id)) return forbidden();
  const fields = await formFields(params.id);
  if (!fields) return NextResponse.json({ error: 'Form not found' }, { status: 404 });
  return NextResponse.json({ guests: await listGuests(params.id, fields) });
}

/** Adds one guest (`{ guest }`) or a pasted list (`{ paste }`, one guest per line). */
export async function POST(req: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  if (!canEditForm(me, params.id)) return forbidden();
  const fields = await formFields(params.id);
  if (!fields) return NextResponse.json({ error: 'Form not found' }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { guest?: unknown; paste?: unknown } | null;
  if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  let rows: GuestInput[];
  let errors: string[] = [];
  if (typeof body.paste === 'string') {
    ({ guests: rows, errors } = parseGuestLines(body.paste.slice(0, 500_000)));
    if (!rows.length) return NextResponse.json({ error: errors[0] ?? 'Paste at least one name.', errors }, { status: 400 });
  } else {
    const g = cleanGuest(body.guest);
    if (typeof g === 'string') return NextResponse.json({ error: g }, { status: 400 });
    rows = [g];
  }

  const count = await prisma.guest.count({ where: { formId: params.id } });
  if (count + rows.length > MAX_GUESTS_PER_INVITATION) {
    return NextResponse.json({ error: `An invitation can have up to ${MAX_GUESTS_PER_INVITATION} guests.` }, { status: 400 });
  }
  await prisma.guest.createMany({ data: rows.map((g) => ({ ...g, formId: params.id, token: newGuestToken() })) });
  return NextResponse.json({ added: rows.length, errors, guests: await listGuests(params.id, fields) });
}
