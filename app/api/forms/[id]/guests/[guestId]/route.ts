import { NextResponse } from 'next/server';
import { canEditForm, forbidden, getCurrentUser, unauthorized } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { parseSchema } from '@/lib/forms';
import { cleanGuest, newGuestToken, toGuestDTO } from '@/lib/guests';
import { safeJson } from '@/lib/utils';
import type { Answers } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string; guestId: string } };

async function guarded({ id, guestId }: Ctx['params']) {
  const me = await getCurrentUser();
  if (!me) return { res: unauthorized() };
  if (!canEditForm(me, id)) return { res: forbidden() };
  const guest = await prisma.guest.findFirst({ where: { id: guestId, formId: id } });
  if (!guest) return { res: NextResponse.json({ error: 'Guest not found' }, { status: 404 }) };
  return { guest };
}

/**
 * Edits a guest. `{ guest }` replaces the details; `{ invited: true|false }` marks the invitation as
 * sent (for links shared by hand); `{ newLink: true }` replaces the personal link, so the old one stops working.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guarded(params);
  if (g.res) return g.res;
  const body = (await req.json().catch(() => null)) as { guest?: unknown; invited?: unknown; newLink?: unknown } | null;
  if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  const data: Record<string, unknown> = {};
  if (body.guest !== undefined) {
    const clean = cleanGuest(body.guest);
    if (typeof clean === 'string') return NextResponse.json({ error: clean }, { status: 400 });
    Object.assign(data, clean);
  }
  if (typeof body.invited === 'boolean') data.invitedAt = body.invited ? new Date() : null;
  if (body.newLink === true) data.token = newGuestToken();

  const [guest, form, last] = await Promise.all([
    prisma.guest.update({ where: { id: g.guest.id }, data }),
    prisma.form.findUnique({ where: { id: params.id }, select: { schema: true } }),
    prisma.submission.findFirst({ where: { formId: params.id, guestId: g.guest.id }, orderBy: { createdAt: 'desc' }, select: { data: true } }),
  ]);
  return NextResponse.json({ guest: toGuestDTO(guest, last ? safeJson<Answers>(last.data, {}) : undefined, parseSchema(form!.schema).fields) });
}

/** Removes a guest from the list. Their reply stays in the responses, no longer linked to anyone. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const g = await guarded(params);
  if (g.res) return g.res;
  await prisma.$transaction([
    prisma.submission.updateMany({ where: { formId: params.id, guestId: g.guest.id }, data: { guestId: null } }),
    prisma.guest.delete({ where: { id: g.guest.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
