'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { FormRenderer, type DoneInfo, type GuestContext } from '@/components/form/form-renderer';
import { useT } from '@/components/i18n';
import type { CalendarEntry } from '@/lib/calendar';
import { shortDateText } from '@/lib/event-format';
import type { DetailPart } from '@/lib/page-layout';
import { RSVP_MAYBE, RSVP_NO, RSVP_YES } from '@/lib/rsvp';
import type { FormSchema } from '@/lib/types';
import { CalendarButtons, EventDetailsCard } from './event-details';

export interface InvitationContext {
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

interface Shared extends InvitationContext {
  /** The meeting link handed over after a "coming" reply; the details blocks show it too. */
  meetingUrl: string | null;
  setMeetingUrl: (u: string | null) => void;
  replied: boolean;
  setReplied: (r: boolean) => void;
}

const Ctx = createContext<Shared | null>(null);
const useInvitation = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('Invitation blocks need an <InvitationProvider>');
  return c;
};

/**
 * Holds what the details and reply blocks share, so a page layout can put them in different columns:
 * once a guest replies "coming", every details block shows the meeting link the reply unlocked.
 */
export function InvitationProvider({ children, ...value }: InvitationContext & { children: ReactNode }) {
  const [meetingUrl, setMeetingUrl] = useState<string | null>(null);
  const [replied, setReplied] = useState(false);
  return <Ctx.Provider value={{ ...value, meetingUrl, setMeetingUrl, replied, setReplied }}>{children}</Ctx.Provider>;
}

/** When, where, how to join and the rest; `parts` shows only some of them. */
export function DetailsBlock({ parts }: { parts?: DetailPart[] }) {
  const c = useInvitation();
  return <EventDetailsCard event={c.schema.event!} entry={c.entry} icsHref={c.icsHref} locale={c.locale} meetingUrl={c.meetingUrl} parts={parts} />;
}

/**
 * The reply card. Once a guest replies, it thanks them and, if they are coming, hands over the
 * calendar entry and the meeting link.
 */
export function ReplyBlock() {
  const t = useT();
  const { formId, title, schema, mode, initialLanguage, guest, closedMessage, entry, icsHref, locale, meetingUrl, setMeetingUrl, replied, setReplied } = useInvitation();
  const event = schema.event!;
  const changing = !!guest?.previous;

  const done = (info: DoneInfo) => {
    if (info.meetingUrl && info.meetingUrl !== meetingUrl) queueMicrotask(() => setMeetingUrl(info.meetingUrl ?? null));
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
  );
}
