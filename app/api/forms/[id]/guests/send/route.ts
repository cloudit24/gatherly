import { NextResponse } from 'next/server';
import { canEditForm, forbidden, getCurrentUser, unauthorized } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { eventDateText, eventTimeText } from '@/lib/event-format';
import { parseSchema } from '@/lib/forms';
import { guestLink, inviteMessage } from '@/lib/guests';
import { deliver, emailLayout, esc, sendEmail, sendWhatsApp } from '@/lib/notify';
import { getSettings } from '@/lib/settings';
import { requestOrigin } from '@/lib/form-links';
import { waStatus } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

const MAX_PER_SEND = 500;

/**
 * Sends each chosen guest their personal link by email or WhatsApp, through this server's own SMTP
 * or linked WhatsApp (nothing goes through a third-party service), and marks them as invited.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  if (!canEditForm(me, params.id)) return forbidden();
  const body = (await req.json().catch(() => null)) as { ids?: unknown; channel?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body!.ids.filter((x): x is string => typeof x === 'string').slice(0, MAX_PER_SEND) : [];
  const channel = body?.channel === 'whatsapp' ? 'whatsapp' : body?.channel === 'email' ? 'email' : null;
  if (!ids.length || !channel) return NextResponse.json({ error: 'Choose guests and a channel.' }, { status: 400 });

  const settings = await getSettings();
  if (channel === 'email' && !(settings.smtp.enabled && settings.smtp.host)) return NextResponse.json({ error: 'Set up email in Settings first.' }, { status: 400 });
  if (channel === 'whatsapp' && !(settings.whatsapp.enabled && waStatus().status === 'on')) return NextResponse.json({ error: 'Link WhatsApp in Settings first.' }, { status: 400 });

  const form = await prisma.form.findUnique({ where: { id: params.id } });
  if (!form) return NextResponse.json({ error: 'Form not found' }, { status: 404 });
  if (form.status !== 'ACTIVE') return NextResponse.json({ error: 'Publish the invitation before sending it.' }, { status: 400 });
  const schema = parseSchema(form.schema);
  const when = schema.event ? [eventDateText(schema.event), eventTimeText(schema.event)].filter(Boolean).join(', ') : '';
  const base = `${requestOrigin(req, settings.app.publicUrl)}/f/${form.slug || form.id}`;
  const appName = settings.app.name.trim() || 'Gatherly';

  const guests = await prisma.guest.findMany({ where: { formId: params.id, id: { in: ids } } });
  let sent = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const g of guests) {
    const target = channel === 'email' ? g.email : g.phone;
    if (!target) {
      skipped++;
      continue;
    }
    const link = guestLink(base, g.token);
    const msg = inviteMessage({ guest: g.name, title: form.title, when, link });
    const r = await deliver(channel, target, msg.subject, () =>
      channel === 'email'
        ? sendEmail(
            settings.smtp,
            target,
            msg.subject,
            emailLayout(appName, esc(form.title), `<p style="white-space:pre-line">${esc(msg.text.split('\n\nPlease reply')[0])}</p><p><a href="${esc(link)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#1d2a44;color:#fff;text-decoration:none;font-weight:600">Open your invitation</a></p>`),
            msg.text,
          )
        : sendWhatsApp(target, msg.text, undefined, settings.whatsapp.defaultCountryCode),
    );
    if (r.ok) {
      sent++;
      await prisma.guest.update({ where: { id: g.id }, data: { invitedAt: new Date() } });
    } else errors.push(`${g.name}: ${r.error}`);
  }
  return NextResponse.json({ sent, skipped, failed: errors.length, errors: errors.slice(0, 20) });
}
