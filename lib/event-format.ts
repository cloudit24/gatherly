// Human wording for event dates and times, always in the event's own time zone.
import { eventRange, wallTimeToUtc } from './calendar';
import { intlLocale } from './utils';
import type { EventDetails } from './types';

/**
 * A formatter in the event's zone. The locale defaults to English rather than the runtime's own, and
 * output is passed through `plain`, so the server and the guest's browser render the same text.
 */
const fmt = (locale: string | undefined, tz: string, o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(intlLocale(locale ?? 'en'), { timeZone: tz, ...o });
  return { format: (d: Date) => plain(f.format(d)), formatRange: (a: Date, b: Date) => plain(f.formatRange(a, b)), formatToParts: (d: Date) => f.formatToParts(d) };
};
/** ICU versions differ in narrow and thin spaces (Node vs Chrome); use ordinary spaces. */
const plain = (s: string) => s.replace(/[   ]/g, ' ');

/** "Saturday, 14 May 2027" */
export function eventDateText(event: EventDetails, locale?: string) {
  const r = eventRange(event);
  if (!r) return '';
  const day = fmt(locale, event.timezone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (event.allDay && event.end && event.end.slice(0, 10) !== event.start.slice(0, 10)) {
    const last = wallTimeToUtc(event.end.slice(0, 10), event.timezone);
    return last ? `${day.format(r.start)} – ${day.format(last)}` : day.format(r.start);
  }
  return day.format(r.start);
}

/** "6:00 – 11:00 PM" (empty for all-day events). */
export function eventTimeText(event: EventDetails, locale?: string) {
  if (event.allDay) return '';
  const r = eventRange(event);
  if (!r) return '';
  const time = fmt(locale, event.timezone, { hour: 'numeric', minute: '2-digit' });
  return event.end ? time.formatRange(r.start, r.end) : time.format(r.start);
}

/** "GST" / "GMT+4": the short zone name shown next to a time. */
export function zoneLabel(event: EventDetails, locale?: string) {
  const r = eventRange(event);
  if (!r) return event.timezone;
  return fmt(locale, event.timezone, { timeZoneName: 'short' }).formatToParts(r.start).find((p) => p.type === 'timeZoneName')?.value ?? event.timezone;
}

/** "Sat, Mar 6, 2027, 5:00 PM": an event's start on the dashboard, in the event's zone. */
export function startText(iso: string, tz: string, allDay: boolean, locale?: string) {
  const o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
  return fmt(locale, tz, allDay ? o : { ...o, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

/** "Friday 1 May": a reply-by date. */
export function shortDateText(date: string, tz: string, locale?: string) {
  const d = wallTimeToUtc(date, tz);
  return d ? fmt(locale, tz, { weekday: 'long', day: 'numeric', month: 'long' }).format(d) : date;
}
