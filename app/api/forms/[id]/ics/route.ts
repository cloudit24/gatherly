import { canViewForm, getCurrentUser } from '@/lib/auth';
import { buildIcs, fileSlug } from '@/lib/calendar';
import { prisma } from '@/lib/db';
import { parseSchema } from '@/lib/forms';
import { findGuest } from '@/lib/guests';
import { replyOf, RSVP_YES } from '@/lib/rsvp';
import { safeJson } from '@/lib/utils';
import type { Answers } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * The invitation as an .ics file. Public while the invitation is published. A meeting link kept
 * private until people reply is only included for a guest link whose latest reply is "attending",
 * or for signed-in team members.
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const form = await prisma.form.findFirst({ where: { OR: [{ id: params.id }, { slug: params.id.toLowerCase() }] } });
  const schema = form ? parseSchema(form.schema) : null;
  if (!form || !schema?.event) return new Response('Not found', { status: 404 });
  const me = form.status === 'ACTIVE' ? null : await getCurrentUser();
  if (form.status !== 'ACTIVE' && !(me && canViewForm(me, form.id))) return new Response('Not found', { status: 404 });

  const url = new URL(req.url);
  const online = schema.event.mode !== 'in_person' ? schema.event.online : undefined;
  let meetingUrl = online?.url && !online.revealAfterRsvp ? online.url : undefined;
  if (online?.url && online.revealAfterRsvp) {
    const guest = await findGuest(form.id, url.searchParams.get('g'));
    const reply = guest ? await prisma.submission.findFirst({ where: { formId: form.id, guestId: guest.id }, orderBy: { createdAt: 'desc' } }) : null;
    const staff = (await getCurrentUser()) !== null;
    if (staff || (reply && (replyOf(schema.fields, safeJson<Answers>(reply.data, {})) ?? RSVP_YES) === RSVP_YES)) meetingUrl = online.url;
  }

  const origin = `${req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '')}://${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host}`;
  const ics = buildIcs(
    [{ uid: form.id, title: form.title, description: form.description, url: `${origin}/f/${form.slug ?? form.id}`, event: schema.event, meetingUrl, updatedAt: form.updatedAt }],
    { domain: url.hostname || undefined },
  );
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileSlug(form.title)}.ics"`,
      'Cache-Control': 'no-store',
    },
  });
}
