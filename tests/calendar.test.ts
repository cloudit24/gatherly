import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIcs, eventRange, googleCalendarUrl, meetingProvider, publicEvent, rsvpClosed, sanitizeEvent, venueMapLink, wallTimeToUtc } from '../lib/calendar.ts';
import type { EventDetails } from '../lib/types.ts';

const ev = (over: Partial<EventDetails> = {}): EventDetails => ({ kind: 'party', start: '2027-05-14T18:00', timezone: 'Asia/Dubai', mode: 'in_person', ...over });

test('wall time in a fixed-offset zone converts to UTC', () => {
  assert.equal(wallTimeToUtc('2027-05-14T18:00', 'Asia/Dubai')?.toISOString(), '2027-05-14T14:00:00.000Z');
});

test('wall time respects daylight saving', () => {
  // New York: EST (UTC-5) in January, EDT (UTC-4) in July.
  assert.equal(wallTimeToUtc('2027-01-10T09:30', 'America/New_York')?.toISOString(), '2027-01-10T14:30:00.000Z');
  assert.equal(wallTimeToUtc('2027-07-10T09:30', 'America/New_York')?.toISOString(), '2027-07-10T13:30:00.000Z');
});

test('missing end defaults to two hours; bad end is ignored', () => {
  const r = eventRange(ev())!;
  assert.equal(r.end.getTime() - r.start.getTime(), 2 * 3600_000);
  const r2 = eventRange(ev({ end: '2027-05-14T17:00' }))!;
  assert.equal(r2.end.getTime() - r2.start.getTime(), 2 * 3600_000);
});

test('ics has UTC times, escaped text and CRLF line endings', () => {
  const ics = buildIcs([{ uid: 'abc', title: 'Dinner, drinks\; fun', event: ev({ venue: { name: 'The Garden', address: '1 Palm St' } }), updatedAt: new Date('2027-01-01T00:00:00Z') }]);
  assert.match(ics, /DTSTART:20270514T140000Z\r\n/);
  assert.match(ics, /DTEND:20270514T160000Z\r\n/);
  assert.ok(ics.includes('SUMMARY:Dinner\\, drinks\\; fun\r\n'));
  assert.match(ics, /LOCATION:The Garden\\, 1 Palm St\r\n/);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
});

test('all-day ics uses DATE values with an exclusive end', () => {
  const ics = buildIcs([{ uid: 'w', title: 'Wedding', event: ev({ allDay: true, start: '2027-06-01', end: '2027-06-02' }) }]);
  assert.match(ics, /DTSTART;VALUE=DATE:20270601/);
  assert.match(ics, /DTEND;VALUE=DATE:20270603/);
});

test('long lines are folded at 75 octets', () => {
  const ics = buildIcs([{ uid: 'x', title: 'A'.repeat(200), event: ev() }]);
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});

test('private meeting link is removed from the public event', () => {
  const e = ev({ mode: 'online', online: { url: 'https://zoom.us/j/1', revealAfterRsvp: true } });
  assert.equal(publicEvent(e)?.online?.url, undefined);
  assert.equal(publicEvent(ev({ online: { url: 'https://meet.google.com/x' } }))?.online?.url, 'https://meet.google.com/x');
});

test('sanitizeEvent drops unsafe links and unknown zones', () => {
  const s = sanitizeEvent({ start: '2027-05-14T18:00', timezone: 'Mars/Olympus', online: { url: 'javascript:alert(1)' }, venue: { mapUrl: 'https://osm.org/x' }, capacity: '80' })!;
  assert.equal(s.timezone, 'UTC');
  assert.equal(s.online, undefined);
  assert.equal(s.venue?.mapUrl, 'https://osm.org/x');
  assert.equal(s.capacity, 80);
  assert.equal(sanitizeEvent({ start: 'soon' }), undefined);
});

test('rsvp closes after the reply-by day ends in the event zone', () => {
  const e = ev({ rsvpBy: '2027-05-01' });
  assert.equal(rsvpClosed(e, new Date('2027-05-01T19:00:00Z')), false); // 23:00 in Dubai
  assert.equal(rsvpClosed(e, new Date('2027-05-01T20:00:00Z')), true); // midnight in Dubai
});

test('meeting provider is detected from the link', () => {
  assert.equal(meetingProvider({ url: 'https://us02web.zoom.us/j/123' }), 'Zoom');
  assert.equal(meetingProvider({ url: 'https://meet.google.com/abc' }), 'Google Meet');
  assert.equal(meetingProvider({ url: 'https://example.com', provider: 'Custom' }), 'Custom');
});

test('google calendar link carries UTC dates', () => {
  const u = new URL(googleCalendarUrl({ uid: 'a', title: 'Party', event: ev() })!);
  assert.equal(u.searchParams.get('dates'), '20270514T140000Z/20270514T160000Z');
});

test('the map button uses the host link, else a Google Maps search for the venue', () => {
  assert.deepEqual(venueMapLink({ mapUrl: 'https://maps.app.goo.gl/abc' }), { href: 'https://maps.app.goo.gl/abc', google: true });
  assert.deepEqual(venueMapLink({ mapUrl: 'https://www.google.com/maps/place/x' }), { href: 'https://www.google.com/maps/place/x', google: true });
  assert.equal(venueMapLink({ mapUrl: 'https://www.openstreetmap.org/x' })?.google, false);
  assert.equal(venueMapLink({ name: 'The Old Mill', address: '1 Mill Lane, York' })?.href, 'https://www.google.com/maps/search/?api=1&query=The%20Old%20Mill%2C%201%20Mill%20Lane%2C%20York');
  assert.equal(venueMapLink({ notes: 'Park at the back' }), null);
  assert.equal(venueMapLink(undefined), null);
});
