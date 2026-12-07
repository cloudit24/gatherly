'use client';

import { useEffect, useId, useState } from 'react';
import { useT } from '@/components/i18n';
import { eventRange, googleCalendarUrl, meetingProvider, outlookCalendarUrl, venueMapLink, type CalendarEntry } from '@/lib/calendar';
import { eventDateText, eventTimeText, zoneLabel } from '@/lib/event-format';
import { intlLocale } from '@/lib/utils';
import type { DetailPart } from '@/lib/page-layout';
import type { EventDetails as Event } from '@/lib/types';

/** "Add to calendar": Google and Outlook links open in the guest's browser; the .ics file comes from this server. */
export function CalendarButtons({ entry, icsHref }: { entry: CalendarEntry; icsHref: string }) {
  const t = useT();
  const google = googleCalendarUrl(entry);
  const outlook = outlookCalendarUrl(entry);
  return (
    <div className="inv-actions">
      <a className="inv-btn" href={icsHref} download>
        {t('Apple or other calendar (.ics)')}
      </a>
      {google && (
        <a className="inv-btn" href={google} target="_blank" rel="noopener noreferrer">
          {t('Google Calendar')}
        </a>
      )}
      {outlook && (
        <a className="inv-btn" href={outlook} target="_blank" rel="noopener noreferrer">
          {t('Outlook')}
        </a>
      )}
    </div>
  );
}

/** Which rows of the details card have something to show; `parts` limits it to some of them. */
export function detailRows(event: Event, parts?: DetailPart[]) {
  const want = (p: DetailPart) => !parts || parts.includes(p);
  const venue = event.mode !== 'online' ? event.venue : undefined;
  return {
    when: want('when'),
    where: want('where') && !!venue && !!(venue.name || venue.address),
    online: want('online') && event.mode !== 'in_person' && !!event.online,
    host: want('host') && !!event.host,
    dress: want('dress') && !!event.dressCode,
    agenda: want('agenda') && !!event.agenda?.length,
  };
}
export const hasDetails = (event: Event, parts?: DetailPart[]) => Object.values(detailRows(event, parts)).some(Boolean);

/** The guest's own time, when they are in another time zone than the event. */
function useLocalTime(event: Event, locale: string) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (event.allDay) return;
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!here || here === event.timezone) return;
    const r = eventRange(event);
    if (!r) return;
    const f = new Intl.DateTimeFormat(intlLocale(locale), { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    if (f.format(r.start) !== new Intl.DateTimeFormat(intlLocale(locale), { timeZone: event.timezone, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(r.start)) setText(f.format(r.start));
  }, [event, locale]);
  return text;
}

/**
 * The details card: when, where, how to join, what to wear and the running order, plus
 * "add to calendar". Like the enclosure card that comes with a printed invitation.
 * `parts` limits it to some of those (a page layout can spread them over columns); then it has no
 * "Details" heading, and it draws nothing when the event has none of them.
 */
export function EventDetailsCard({
  event,
  entry,
  icsHref,
  locale,
  meetingUrl,
  parts,
}: {
  event: Event;
  entry: CalendarEntry;
  icsHref: string;
  locale: string;
  meetingUrl?: string | null;
  parts?: DetailPart[];
}) {
  const t = useT();
  const titleId = useId();
  const local = useLocalTime(event, locale);
  const date = eventDateText(event, locale);
  const time = eventTimeText(event, locale);
  const online = event.mode !== 'in_person' ? event.online : undefined;
  const joinUrl = meetingUrl ?? online?.url;
  const provider = meetingProvider(online ? { ...online, url: joinUrl ?? '' } : undefined);
  const venue = event.mode !== 'online' ? event.venue : undefined;
  const map = venueMapLink(venue);
  const show = detailRows(event, parts);
  if (!Object.values(show).some(Boolean)) return null;

  return (
    <section className="inv-sheet light" aria-labelledby={parts ? undefined : titleId} aria-label={parts ? t('Details') : undefined}>
      {!parts && (
        <h2 id={titleId} className="inv-sheet__title">
          {t('Details')}
        </h2>
      )}
      <dl className="inv-facts">
        {show.when && (
        <div className="inv-facts__row">
          <dt>{t('When')}</dt>
          <dd>
            <div className="inv-facts__big">{date}</div>
            {time && (
              <div>
                {time} <span className="inv-facts__note">({zoneLabel(event, locale)})</span>
              </div>
            )}
            {event.allDay && <div>{t('All day')}</div>}
            {local && <p className="inv-facts__note">{t('That’s {time} where you are.', { time: local })}</p>}
            <CalendarButtons entry={{ ...entry, meetingUrl: joinUrl ?? undefined }} icsHref={icsHref} />
          </dd>
        </div>
        )}

        {show.where && venue && (
          <div className="inv-facts__row">
            <dt>{t('Where')}</dt>
            <dd>
              {venue.name && <div className="inv-facts__big">{venue.name}</div>}
              {venue.address && <div style={{ whiteSpace: 'pre-line' }}>{venue.address}</div>}
              {venue.notes && <p className="inv-facts__note">{venue.notes}</p>}
              {map && (
                <div className="inv-actions">
                  <a className="inv-btn" href={map.href} target="_blank" rel="noopener noreferrer">
                    {map.google ? t('Open in Google Maps') : t('Open map')}
                  </a>
                </div>
              )}
            </dd>
          </div>
        )}

        {show.online && online && (
          <div className="inv-facts__row">
            <dt>{t('Join online')}</dt>
            <dd>
              {joinUrl ? (
                <>
                  <div className="inv-actions" style={{ marginTop: 0 }}>
                    <a className="inv-btn inv-btn--primary" href={joinUrl} target="_blank" rel="noopener noreferrer">
                      {provider ? t('Join on {service}', { service: provider }) : t('Join the meeting')}
                    </a>
                  </div>
                  {online.details && <p className="inv-facts__note" style={{ whiteSpace: 'pre-line', marginTop: 8 }}>{online.details}</p>}
                </>
              ) : (
                <p>{t('The meeting link is sent to you once you reply that you’re coming.')}</p>
              )}
            </dd>
          </div>
        )}

        {show.host && (
          <div className="inv-facts__row">
            <dt>{t('Host')}</dt>
            <dd>{event.host}</dd>
          </div>
        )}
        {show.dress && (
          <div className="inv-facts__row">
            <dt>{t('Dress code')}</dt>
            <dd>{event.dressCode}</dd>
          </div>
        )}
        {show.agenda && (
          <div className="inv-facts__row">
            <dt>{t('Programme')}</dt>
            <dd>
              <ol className="inv-agenda">
                {event.agenda!.map((a) => (
                  <li key={a.id}>
                    <time>{a.time}</time>
                    <span>{a.title}</span>
                  </li>
                ))}
              </ol>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
