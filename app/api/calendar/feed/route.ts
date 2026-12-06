import { buildIcs } from '@/lib/calendar';
import { hostEntries, userForFeed } from '@/lib/calendar-feed';
import { requestOrigin } from '@/lib/form-links';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/**
 * The host's private calendar feed (?token=…): all their invitations with live headcounts, for
 * Apple Calendar, Google Calendar or Outlook to subscribe to. Served by this server only.
 */
export async function GET(req: Request) {
  const user = await userForFeed(new URL(req.url).searchParams.get('token'));
  if (!user) return new Response('Not found', { status: 404 });
  const settings = await getSettings();
  const origin = requestOrigin(req, settings.app.publicUrl);
  const ics = buildIcs(await hostEntries(user, origin), { name: settings.app.name || 'Gatherly', domain: new URL(origin).hostname });
  return new Response(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } });
}
