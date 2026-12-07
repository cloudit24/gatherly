/**
 * Event time maths, "add to calendar" links and iCalendar (.ics) files.
 *
 * Event times are stored as local wall time ("2027-05-14T18:00") plus an IANA time zone, the way a
 * host thinks about them. They are turned into real instants here, with the runtime's own time-zone
 * database (Intl), so no library or outside service is involved.
 *
 * This module has no runtime imports on purpose: `node --test` runs lib/calendar.test.ts directly.
 */
import type { AgendaItem, EventDetails, EventKind, EventMode, EventOnline, EventVenue } from './types';

export const EVENT_KINDS: EventKind[] = ['wedding', 'party', 'birthday', 'meeting', 'conference', 'other'];
export const EVENT_MODES: EventMode[] = ['in_person', 'online', 'hybrid'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Whether the runtime knows this IANA time zone. */
export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset of `tz` from UTC at the instant `utcMs`, in milliseconds (Dubai → +4h). */
export function zoneOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** "2027-05-14T18:00" in `tz` → the real instant. Date-only values mean midnight. */
export function wallTimeToUtc(wall: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(wall);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  if (Number.isNaN(guess)) return null;
  const zone = isTimeZone(tz) ? tz : 'UTC';
  // Two passes settle the offset across daylight-saving changes.
  let utc = guess - zoneOffsetMs(guess, zone);
  utc = guess - zoneOffsetMs(utc, zone);
  return new Date(utc);
}

/** When the event starts and ends, as instants. A missing end means two hours (one day when all-day). */
export function eventRange(event: EventDetails): { start: Date; end: Date } | null {
  const start = wallTimeToUtc(event.start, event.timezone);
  if (!start) return null;
  let end = event.end ? wallTimeToUtc(event.end, event.timezone) : null;
  if (event.allDay) {
    // All-day ends are exclusive in calendars: the day after the last day.
    const last = end ?? start;
    end = new Date(last.getTime() + 24 * 3600_000);
  }
  if (!end || end <= start) end = new Date(start.getTime() + 2 * 3600_000);
  return { start, end };
}

/** Whether replies are closed: the "reply by" day is over in the event's time zone. */
export function rsvpClosed(event: EventDetails | undefined, now = new Date()): boolean {
  if (!event?.rsvpBy || !DATE_RE.test(event.rsvpBy)) return false;
  const endOfDay = wallTimeToUtc(event.rsvpBy, event.timezone);
  return !!endOfDay && now.getTime() >= endOfDay.getTime() + 24 * 3600_000;
}

/** Whether the event is over. */
export function eventPast(event: EventDetails, now = new Date()): boolean {
  const r = eventRange(event);
  return !!r && r.end.getTime() < now.getTime();
}

/* --------------------------------- sanitizing --------------------------------- */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Only http(s) links; anything else (javascript:, data:) is dropped. */
export function safeHttpUrl(v: unknown): string {
  const s = str(v, 2000);
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

/** Cleans event details coming from the builder. Returns undefined when there is no usable start. */
export function sanitizeEvent(input: unknown): EventDetails | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const v = input as Record<string, unknown>;
  const allDay = v.allDay === true;
  const okWall = (x: unknown) => typeof x === 'string' && (allDay ? DATE_RE.test(x.slice(0, 10)) : DATETIME_RE.test(x) || DATE_RE.test(x));
  const wall = (x: unknown) => (typeof x === 'string' ? (allDay ? x.slice(0, 10) : x) : '');
  if (!okWall(v.start)) return undefined;
  const venueIn = (v.venue ?? {}) as Record<string, unknown>;
  const onlineIn = (v.online ?? {}) as Record<string, unknown>;
  const venue: EventVenue = { name: str(venueIn.name, 200), address: str(venueIn.address, 500), mapUrl: safeHttpUrl(venueIn.mapUrl), notes: str(venueIn.notes, 1000) };
  const online: EventOnline = { url: safeHttpUrl(onlineIn.url), provider: str(onlineIn.provider, 40), details: str(onlineIn.details, 500), revealAfterRsvp: onlineIn.revealAfterRsvp === true };
  const agenda: AgendaItem[] = (Array.isArray(v.agenda) ? v.agenda : [])
    .slice(0, 30)
    .map((a, i) => {
      const item = (a ?? {}) as Record<string, unknown>;
      return { id: str(item.id, 40) || `a_${i}`, time: TIME_RE.test(str(item.time, 5)) ? str(item.time, 5) : '', title: str(item.title, 200) };
    })
    .filter((a) => a.title);
  const capacity = Math.max(0, Math.min(100_000, Math.floor(Number(v.capacity) || 0)));
  return {
    kind: EVENT_KINDS.includes(v.kind as EventKind) ? (v.kind as EventKind) : 'other',
    start: wall(v.start),
    end: okWall(v.end) ? wall(v.end) : undefined,
    allDay: allDay || undefined,
    timezone: isTimeZone(v.timezone) ? v.timezone : 'UTC',
    mode: EVENT_MODES.includes(v.mode as EventMode) ? (v.mode as EventMode) : 'in_person',
    venue: Object.values(venue).some(Boolean) ? venue : undefined,
    online: online.url || online.details ? online : undefined,
    host: str(v.host, 200) || undefined,
    dressCode: str(v.dressCode, 200) || undefined,
    agenda: agenda.length ? agenda : undefined,
    capacity: capacity || undefined,
    rsvpBy: typeof v.rsvpBy === 'string' && DATE_RE.test(v.rsvpBy) ? v.rsvpBy : undefined,
  };
}

/** The event as guests may see it before replying: a private meeting link stays on the server. */
export function publicEvent(event: EventDetails | undefined): EventDetails | undefined {
  if (!event?.online?.revealAfterRsvp) return event;
  return { ...event, online: { ...event.online, url: undefined } };
}

/** Meeting service name for the join button, from the link when the host didn't name it. */
export function meetingProvider(online: EventOnline | undefined): string {
  if (!online) return '';
  if (online.provider) return online.provider;
  const host = (() => {
    try {
      return new URL(online.url ?? '').hostname.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (host.endsWith('zoom.us')) return 'Zoom';
  if (host === 'meet.google.com') return 'Google Meet';
  if (host.endsWith('teams.microsoft.com') || host.endsWith('teams.live.com')) return 'Microsoft Teams';
  if (host.includes('jit.si') || host.startsWith('meet.jit')) return 'Jitsi Meet';
  if (host.endsWith('webex.com')) return 'Webex';
  return '';
}

/* ------------------------------- calendar output ------------------------------- */

/** Text for a calendar entry's location: venue and/or meeting link. */
export function eventLocation(event: EventDetails, meetingUrl?: string): string {
  const place = [event.venue?.name, event.venue?.address].filter(Boolean).join(', ');
  const link = meetingUrl ?? event.online?.url ?? '';
  if (event.mode === 'online') return link || place;
  if (event.mode === 'hybrid') return [place, link].filter(Boolean).join(' · ');
  return place;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 20270514T140000Z */
export function icsUtc(d: Date) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}
/** 20270514 (all-day values are calendar dates, not instants). */
const icsDate = (wall: string) => wall.slice(0, 10).replace(/-/g, '');
const nextDay = (wall: string) => {
  const d = new Date(`${wall.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
};

/** RFC 5545 text escaping. */
export function icsText(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Lines longer than 75 octets are folded (continuation lines start with a space). */
function fold(line: string) {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export interface CalendarEntry {
  /** Stable id, e.g. the invitation id. */
  uid: string;
  title: string;
  description?: string;
  url?: string;
  event: EventDetails;
  /** Meeting link to include (only for guests who may see it). */
  meetingUrl?: string;
  /** When the entry last changed (DTSTAMP). */
  updatedAt?: Date;
  cancelled?: boolean;
}

function vevent(e: CalendarEntry, domain: string): string[] | null {
  const range = eventRange(e.event);
  if (!range) return null;
  const lines = ['BEGIN:VEVENT', `UID:${e.uid}@${domain}`, `DTSTAMP:${icsUtc(e.updatedAt ?? new Date())}`];
  if (e.event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(e.event.start)}`, `DTEND;VALUE=DATE:${nextDay(e.event.end || e.event.start)}`);
  } else {
    lines.push(`DTSTART:${icsUtc(range.start)}`, `DTEND:${icsUtc(range.end)}`);
  }
  lines.push(`SUMMARY:${icsText(e.title)}`);
  const desc = [e.description, e.meetingUrl ? `Join: ${e.meetingUrl}` : '', e.event.online?.details && e.meetingUrl ? e.event.online.details : '', e.url ? `Invitation: ${e.url}` : '']
    .filter(Boolean)
    .join('\n\n');
  if (desc) lines.push(`DESCRIPTION:${icsText(desc)}`);
  const loc = eventLocation(e.event, e.meetingUrl ?? '');
  if (loc) lines.push(`LOCATION:${icsText(loc)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  if (e.cancelled) lines.push('STATUS:CANCELLED');
  lines.push('END:VEVENT');
  return lines;
}

/** A complete .ics calendar with one or more events. */
export function buildIcs(entries: CalendarEntry[], opts: { name?: string; domain?: string } = {}): string {
  const domain = opts.domain || 'gatherly.local';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gatherly//Invitations//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (opts.name) lines.push(`X-WR-CALNAME:${icsText(opts.name)}`);
  for (const e of entries) {
    const ev = vevent(e, domain);
    if (ev) lines.push(...ev);
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/**
 * Where the guest's "map" button goes: the host's own map link, else a Google Maps search for the venue's
 * name and address. Only a link: nothing is fetched or embedded, so no map provider sees anyone until
 * the guest taps it.
 */
export function venueMapLink(venue: EventVenue | undefined): { href: string; google: boolean } | null {
  if (!venue) return null;
  if (venue.mapUrl) {
    let host = '';
    try {
      host = new URL(venue.mapUrl).hostname;
    } catch {
      return null;
    }
    return { href: venue.mapUrl, google: /(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$/.test(host) };
  }
  const query = [venue.name, venue.address].map((s) => s?.trim()).filter(Boolean).join(', ');
  return query ? { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, google: true } : null;
}

/** "Add to Google Calendar" link (opens Google in the guest's browser; nothing passes through this server). */
export function googleCalendarUrl(e: CalendarEntry): string | null {
  const range = eventRange(e.event);
  if (!range) return null;
  const dates = e.event.allDay ? `${icsDate(e.event.start)}/${nextDay(e.event.end || e.event.start)}` : `${icsUtc(range.start)}/${icsUtc(range.end)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates });
  const details = [e.description, e.meetingUrl ? `Join: ${e.meetingUrl}` : '', e.url].filter(Boolean).join('\n\n');
  if (details) q.set('details', details);
  const loc = eventLocation(e.event, e.meetingUrl ?? '');
  if (loc) q.set('location', loc);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** "Add to Outlook" link (outlook.live.com deep link). */
export function outlookCalendarUrl(e: CalendarEntry): string | null {
  const range = eventRange(e.event);
  if (!range) return null;
  const q = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.title,
    startdt: e.event.allDay ? e.event.start.slice(0, 10) : range.start.toISOString(),
    enddt: e.event.allDay ? (e.event.end || e.event.start).slice(0, 10) : range.end.toISOString(),
  });
  if (e.event.allDay) q.set('allday', 'true');
  const body = [e.description, e.meetingUrl ? `Join: ${e.meetingUrl}` : '', e.url].filter(Boolean).join('\n\n');
  if (body) q.set('body', body);
  const loc = eventLocation(e.event, e.meetingUrl ?? '');
  if (loc) q.set('location', loc);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q.toString()}`;
}

/** File-name-safe slug for downloads. */
export function fileSlug(title: string) {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .slice(0, 60) || 'invitation'
  );
}
