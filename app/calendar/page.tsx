import type { Metadata } from 'next';
import { CalendarView, type CalendarItem } from '@/components/calendar/calendar-view';
import { feedCreatedAt } from '@/lib/calendar-feed';
import { formWhere, requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { eventTimeText } from '@/lib/event-format';
import { parseSchema } from '@/lib/forms';
import { getServerT } from '@/lib/i18n/server';
import { rsvpSummaries } from '@/lib/invitations';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerT();
  return { title: t('Calendar') };
}

/** Every invitation on a month grid, on the date it happens where it happens. */
export default async function CalendarPage() {
  const user = await requireUser();
  const rows = await prisma.form.findMany({ where: formWhere(user), select: { id: true, title: true, status: true, schema: true } });
  const forms = rows.map((f) => ({ ...f, schema: parseSchema(f.schema) })).filter((f) => f.schema.event?.start);
  const summaries = await rsvpSummaries(forms);
  const items: CalendarItem[] = forms
    .map((f): CalendarItem => {
      const e = f.schema.event!;
      const s = summaries.get(f.id);
      const first = e.start.slice(0, 10);
      const last = e.end && e.end.slice(0, 10) > first ? e.end.slice(0, 10) : first;
      return {
        id: f.id,
        title: f.title,
        status: f.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
        kind: e.kind,
        first,
        last,
        sortKey: e.start,
        time: eventTimeText(e),
        place: e.mode === 'online' ? e.online?.provider || 'Online' : e.venue?.name || '',
        coming: s?.headcount ?? 0,
        waiting: s?.pending ?? 0,
      };
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return <CalendarView items={items} today={new Date().toISOString().slice(0, 10)} feedSince={await feedCreatedAt(user.id)} />;
}
