// Server-side helpers for invitations: headcount summaries and the pieces of a form that make it an invitation.
import { prisma } from './db';
import { eventRange } from './calendar';
import { parseSchema } from './forms';
import { summarizeRsvp } from './rsvp';
import type { FormSchema, RsvpSummary } from './types';
import { safeJson } from './utils';

/** RSVP summaries for many invitations at once (two queries, whatever the number of forms). */
export async function rsvpSummaries(forms: { id: string; schema: FormSchema }[]): Promise<Map<string, RsvpSummary>> {
  const ids = forms.filter((f) => f.schema.event).map((f) => f.id);
  const out = new Map<string, RsvpSummary>();
  if (!ids.length) return out;
  const [subs, guests] = await Promise.all([
    prisma.submission.findMany({ where: { formId: { in: ids } }, select: { formId: true, data: true, guestId: true, createdAt: true } }),
    prisma.guest.findMany({ where: { formId: { in: ids } }, select: { id: true, formId: true, openedAt: true } }),
  ]);
  for (const f of forms) {
    if (!f.schema.event) continue;
    const rows = subs.filter((s) => s.formId === f.id).map((s) => ({ data: safeJson(s.data, {}), guestId: s.guestId, createdAt: s.createdAt }));
    out.set(f.id, summarizeRsvp(f.schema.fields, rows, guests.filter((g) => g.formId === f.id), f.schema.event.capacity));
  }
  return out;
}

/** One invitation's summary. */
export async function rsvpSummary(formId: string, schema?: FormSchema): Promise<RsvpSummary | null> {
  const s = schema ?? parseSchema((await prisma.form.findUnique({ where: { id: formId }, select: { schema: true } }))?.schema ?? '{}');
  return (await rsvpSummaries([{ id: formId, schema: s }])).get(formId) ?? null;
}

/** Event start as an ISO instant, for sorting and the calendar. */
export function eventStartIso(schema: FormSchema): string | null {
  return schema.event ? eventRange(schema.event)?.start.toISOString() ?? null : null;
}
