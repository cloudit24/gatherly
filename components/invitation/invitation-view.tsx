'use client';

import { useState } from 'react';
import { FormRenderer, type DoneInfo, type GuestContext } from '@/components/form/form-renderer';
import { useT } from '@/components/i18n';
import type { CalendarEntry } from '@/lib/calendar';
import { shortDateText } from '@/lib/event-format';
import { RSVP_MAYBE, RSVP_NO, RSVP_YES } from '@/lib/rsvp';
import type { FormSchema } from '@/lib/types';
import { CalendarButtons, EventDetailsCard } from './event-details';

interface Props {
  formId: string;
  title: string;
  schema: FormSchema;
  mode: 'live' | 'preview';
  locale: string;
  initialLanguage?: string;
  guest?: GuestContext & { name: string };
  /** Replies closed (reply-by date passed) or the invitation is a draft. */
  closedMessage?: string | null;
  entry: CalendarEntry;
  icsHref: string;
}

/**
 * Everything under the card: the details card and the reply card. Once a guest replies, the reply
 * card thanks them and, if they are coming, hands over the calendar entry and the meeting link.
 */
export function InvitationView({ formId, title, schema, mode, locale, initialLanguage, guest, closedMessage, entry, icsHref }: Props) {
  const t = useT();
  const event = schema.event!;
  const [meetingUrl, setMeetingUrl] = useState<string | null>(null);
  const [replied, setReplied] = useState(false);
  const changing = !!guest?.previous;

  const done = (info: DoneInfo) => {
    if (info.meetingUrl && info.meetingUrl !== meetingUrl) queueMicrotask(() => setMeetingUrl(info.meetingUrl));
    if (!replied) queueMicrotask(() => setReplied(true));
    const head =
      info.reply === RSVP_NO
        ? t('Thank you for letting us know.')
        : info.reply === RSVP_MAYBE
          ? t('Thanks. We hope you can make it.')
          : t('Wonderful, see you there.');
    const ics = guest ? `${icsHref}${icsHref.includes('?') ? '&' : '?'}g=${encodeURIComponent(guest.token)}` : icsHref;
    return (
      <div style={{ textAlign: 'start' }}>
        <p className="inv-sheet__title" style={{ marginBottom: 8 }}>
          {head}
        </p>
        <p>{info.updated ? t('Your reply has been updated.') : schema.settings.successMessage}</p>
        {info.reply !== RSVP_NO && (
          <>
            <p style={{ marginTop: 24, fontWeight: 600 }}>{t('Put it in your calendar')}</p>
            <CalendarButtons entry={{ ...entry, meetingUrl: info.meetingUrl ?? entry.meetingUrl }} icsHref={ics} />
          </>
        )}
        {info.reply === RSVP_YES && info.meetingUrl && (
          <div className="inv-actions">
            <a className="inv-btn inv-btn--primary" href={info.meetingUrl} target="_blank" rel="noopener noreferrer">
              {t('Join the meeting')}
            </a>
          </div>
        )}
        {info.meetingDetails && <p className="inv-facts__note" style={{ whiteSpace: 'pre-line', marginTop: 8 }}>{info.meetingDetails}</p>}
        {info.preview && <p className="inv-facts__note" style={{ marginTop: 16 }}>{t('Preview mode — this response was not saved')}</p>}
        {guest && (
          <div className="inv-actions" style={{ marginTop: 24 }}>
            <button type="button" className="inv-btn" onClick={() => { setReplied(false); info.again(); }}>
              {t('Change my reply')}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <EventDetailsCard event={event} entry={entry} icsHref={icsHref} locale={locale} meetingUrl={meetingUrl} />

      <section className="inv-sheet inv-reply light" aria-labelledby="inv-reply-title">
        <h2 id="inv-reply-title" className="inv-sheet__title">
          {guest ? t('Your reply, {name}', { name: guest.name }) : t('Your reply')}
        </h2>
        {event.rsvpBy && !closedMessage && !replied && (
          <p className="inv-reply__by">
            {t('Kindly reply by')} <strong>{shortDateText(event.rsvpBy, event.timezone, locale)}</strong>
          </p>
        )}
        {changing && !closedMessage && !replied && <p className="inv-reply__by">{t('You’ve already replied. Change anything below and send it again.')}</p>}
        {closedMessage ? (
          <p className="inv-closed">{closedMessage}</p>
        ) : (
          <FormRenderer formId={formId} title={title} schema={schema} mode={mode} initialLanguage={initialLanguage} guest={guest} renderDone={done} hideHeader />
        )}
      </section>
    </>
  );
}
