'use client';

import { Ban, BookOpen, Cake, DoorOpen, FlipHorizontal2, Mail, Maximize2, MoveUp, Theater, CalendarHeart, CircleDot, Flower2, Leaf, MapPin, Minus, Palette, PartyPopper, Play, Plus, Rocket, Sparkles, Sun, Trash2, Video, Zap, type LucideIcon } from 'lucide-react';
import { REPLAY_EVENT } from '@/components/invitation/motion';
import { useMemo } from 'react';
import { useT } from '@/components/i18n';
import { ImageUpload } from '@/components/image-upload';
import { InvitationCard, designVars } from '@/components/invitation/invitation-card';
import { EVENT_KINDS, isTimeZone, venueMapLink } from '@/lib/calendar';
import { BACKGROUNDS, BACKGROUND_DIMS, hostBackground, CARD_SHAPES, contrastRatio, EFFECTS, OPENINGS, PROFESSIONAL_EFFECTS, DESIGN_FONTS, FONT_NAMES, ORNAMENTS, PRESETS, PRESET_FOR_KIND, resolveDesign } from '@/lib/design';
import { isChoice } from '@/lib/fields';
import { DEFAULT_MAX_PARTY, DEFAULT_RSVP_LABELS, MAX_PARTY_LIMIT, RSVP_VALUES, rsvpOptions } from '@/lib/rsvp';
import type { EventDetails, EventKind, EventMode, FormField, GuestPrefill, InvitationDesign, InvitationEffect } from '@/lib/types';
import { cn, uid } from '@/lib/utils';
import { PillRow, Section, ToggleRow } from './inspector';
import { TextStyleControls } from './text-style-controls';

const KIND_LABELS: Record<EventKind, string> = { wedding: 'Wedding', party: 'Party', birthday: 'Birthday', meeting: 'Meeting', conference: 'Conference', other: 'Other' };
const ORNAMENT_LABELS = { none: 'None', rule: 'Rule', frame: 'Frame', corners: 'Corners' } as const;
const SHAPE_LABELS = { auto: 'Fit', portrait: 'Portrait', square: 'Square', landscape: 'Landscape' } as const;
/** Plays the opening and effect on the card you are editing (components/invitation/motion.tsx). */
const playIt = () => window.dispatchEvent(new CustomEvent(REPLAY_EVENT));
const BACKGROUND_LABELS = { card: 'From the card', colour: 'Colour', photo: 'Photo' } as const;
const DIM_LABELS = { none: 'None', light: 'Light', strong: 'Strong' } as const;
const OPENING_META: Record<(typeof OPENINGS)[number], { label: string; Icon: LucideIcon }> = {
  none: { label: 'None', Icon: Ban },
  reveal: { label: 'Gentle reveal', Icon: MoveUp },
  envelope: { label: 'Envelope', Icon: Mail },
  curtains: { label: 'Curtains', Icon: Theater },
  doors: { label: 'Doors', Icon: DoorOpen },
  unfold: { label: 'Unfold', Icon: BookOpen },
  flip: { label: 'Flip', Icon: FlipHorizontal2 },
  pop: { label: 'Pop in', Icon: Maximize2 },
};
const EFFECT_META: Record<(typeof EFFECTS)[number], { label: string; Icon: LucideIcon }> = {
  none: { label: 'No effect', Icon: Ban },
  glitter: { label: 'Glitter', Icon: Sparkles },
  confetti: { label: 'Confetti', Icon: PartyPopper },
  fireworks: { label: 'Fireworks', Icon: Rocket },
  balloons: { label: 'Balloons', Icon: Cake },
  flowers: { label: 'Flowers', Icon: Flower2 },
  leaves: { label: 'Falling leaves', Icon: Leaf },
  lasers: { label: 'Lasers', Icon: Zap },
  shimmer: { label: 'Shimmer', Icon: Sun },
  dots: { label: 'Rising dots', Icon: CircleDot },
  lines: { label: 'Accent lines', Icon: Minus },
};
const EFFECT_GROUPS: { label: string; items: InvitationEffect[] }[] = [
  { label: '', items: ['none'] },
  { label: 'Celebration', items: EFFECTS.filter((e) => e !== 'none' && !PROFESSIONAL_EFFECTS.includes(e)) },
  { label: 'Professional', items: PROFESSIONAL_EFFECTS },
];

/** A fresh event: next week, 6 pm, in the host's time zone. */
export function newEvent(kind: EventKind = 'other'): EventDetails {
  const d = new Date(Date.now() + 7 * 86_400_000);
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { kind, start: `${ymd}T18:00`, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', mode: 'in_person' };
}

function useTimeZones() {
  return useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    } catch {
      return [];
    }
  }, []);
}

/* --------------------------------- event --------------------------------- */

/** When, where and how: the invitation's event details in the builder's settings panel. */
export function EventEditor({ event, onChange }: { event: EventDetails; onChange: (patch: Partial<EventDetails>) => void }) {
  const t = useT();
  const zones = useTimeZones();
  const venue = event.venue ?? {};
  const online = event.online ?? {};
  const agenda = event.agenda ?? [];
  const setVenue = (p: Partial<NonNullable<EventDetails['venue']>>) => onChange({ venue: { ...venue, ...p } });
  const setOnline = (p: Partial<NonNullable<EventDetails['online']>>) => onChange({ online: { ...online, ...p } });
  const dateOnly = (v: string) => v.slice(0, 10);
  const timeOf = (v: string | undefined) => (v && v.length > 10 ? v.slice(11, 16) : '');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <CalendarHeart className="h-4 w-4 text-brand-600" /> {t('Event')}
      </div>

      <Section label={t('Kind of event')}>
        <select className="input" value={event.kind} onChange={(e) => onChange({ kind: e.target.value as EventKind })}>
          {EVENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(KIND_LABELS[k])}
            </option>
          ))}
        </select>
      </Section>

      <ToggleRow label={t('All day')} description={t('No start time, like a festival day')} checked={!!event.allDay} onChange={(allDay) => onChange({ allDay, start: allDay ? dateOnly(event.start) : `${dateOnly(event.start)}T18:00`, end: undefined })} />

      <div className="grid grid-cols-2 gap-2">
        <Section label={t('Date')}>
          <input type="date" className="input" value={dateOnly(event.start)} onChange={(e) => e.target.value && onChange({ start: event.allDay ? e.target.value : `${e.target.value}T${timeOf(event.start) || '18:00'}` })} />
        </Section>
        {!event.allDay && (
          <Section label={t('Starts')}>
            <input type="time" className="input" value={timeOf(event.start)} onChange={(e) => e.target.value && onChange({ start: `${dateOnly(event.start)}T${e.target.value}` })} />
          </Section>
        )}
        <Section label={event.allDay ? t('Last day') : t('End date')} hint={t('Optional')}>
          <input
            type="date"
            className="input"
            value={event.end ? dateOnly(event.end) : ''}
            onChange={(e) => onChange({ end: e.target.value ? (event.allDay ? e.target.value : `${e.target.value}T${timeOf(event.end) || timeOf(event.start) || '20:00'}`) : undefined })}
          />
        </Section>
        {!event.allDay && (
          <Section label={t('Ends')} hint={t('Optional')}>
            <input type="time" className="input" value={timeOf(event.end)} onChange={(e) => onChange({ end: e.target.value ? `${event.end ? dateOnly(event.end) : dateOnly(event.start)}T${e.target.value}` : undefined })} />
          </Section>
        )}
      </div>

      <Section label={t('Time zone')}>
        <input className="input" list="gl-zones" value={event.timezone} onChange={(e) => onChange({ timezone: e.target.value })} aria-invalid={!isTimeZone(event.timezone)} />
        <datalist id="gl-zones">
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
        {!isTimeZone(event.timezone) && <p className="mt-1 text-xs text-rose-600">{t('Pick a time zone from the list, e.g. Europe/London.')}</p>}
      </Section>

      <PillRow<EventMode>
        label={t('Where it happens')}
        value={event.mode}
        onChange={(mode) => onChange({ mode })}
        options={[
          { value: 'in_person', label: t('In person'), icon: <MapPin className="h-3.5 w-3.5" /> },
          { value: 'online', label: t('Online'), icon: <Video className="h-3.5 w-3.5" /> },
          { value: 'hybrid', label: t('Both') },
        ]}
      />

      {event.mode !== 'online' && (
        <div className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
          <Section label={t('Venue')}>
            <input className="input" value={venue.name ?? ''} onChange={(e) => setVenue({ name: e.target.value })} placeholder={t('e.g. The Old Mill')} />
          </Section>
          <Section label={t('Address')}>
            <textarea className="input resize-none" rows={2} value={venue.address ?? ''} onChange={(e) => setVenue({ address: e.target.value })} />
          </Section>
          <Section label={t('Google Maps location')} hint={t('Optional')}>
            <input className="input" type="url" dir="ltr" value={venue.mapUrl ?? ''} onChange={(e) => setVenue({ mapUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" aria-describedby="map-help" />
            <p id="map-help" className="mt-1 text-[11px] text-slate-500">
              {t('In Google Maps, open the place, tap Share and copy the link. Without a link, guests get a Google Maps search for the venue and address.')}
            </p>
            {!venue.mapUrl && (venue.name || venue.address) && (
              <a className="mt-1 inline-flex text-xs font-medium text-brand-700 underline-offset-2 hover:underline" href={venueMapLink({ name: venue.name, address: venue.address })?.href} target="_blank" rel="noopener noreferrer">
                {t('Find this place on Google Maps')}
              </a>
            )}
          </Section>
          <Section label={t('Directions or parking')} hint={t('Optional')}>
            <input className="input" value={venue.notes ?? ''} onChange={(e) => setVenue({ notes: e.target.value })} />
          </Section>
        </div>
      )}

      {event.mode !== 'in_person' && (
        <div className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
          <Section label={t('Meeting link')}>
            <input className="input" type="url" dir="ltr" value={online.url ?? ''} onChange={(e) => setOnline({ url: e.target.value })} placeholder="https://zoom.us/j/… or meet.google.com/…" />
          </Section>
          <Section label={t('Meeting ID, passcode or dial-in')} hint={t('Optional')}>
            <textarea className="input resize-none" rows={2} value={online.details ?? ''} onChange={(e) => setOnline({ details: e.target.value })} />
          </Section>
          <ToggleRow
            label={t('Share the link only with people who accept')}
            description={t('Guests see the link after replying “attending”, and in their calendar file.')}
            checked={!!online.revealAfterRsvp}
            onChange={(revealAfterRsvp) => setOnline({ revealAfterRsvp })}
          />
        </div>
      )}

      <Section label={t('Host')} hint={t('Optional')}>
        <input className="input" value={event.host ?? ''} onChange={(e) => onChange({ host: e.target.value })} />
      </Section>
      <Section label={t('Dress code')} hint={t('Optional')}>
        <input className="input" value={event.dressCode ?? ''} onChange={(e) => onChange({ dressCode: e.target.value })} />
      </Section>

      <Section label={t('Programme')} hint={t('Optional')}>
        <div className="space-y-2">
          {agenda.map((a, i) => (
            <div key={a.id} className="flex items-center gap-2">
              <input type="time" className="input w-28 shrink-0" value={a.time} aria-label={t('Time')} onChange={(e) => onChange({ agenda: agenda.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)) })} />
              <input className="input min-w-0 flex-1" value={a.title} aria-label={t('What happens')} onChange={(e) => onChange({ agenda: agenda.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <button type="button" onClick={() => onChange({ agenda: agenda.filter((_, j) => j !== i) })} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-rose-600" aria-label={t('Remove')}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => onChange({ agenda: [...agenda, { id: uid('a_'), time: '', title: '' }] })} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            <Plus className="h-4 w-4" /> {t('Add a programme item')}
          </button>
        </div>
      </Section>

      <div className="grid grid-cols-2 gap-2">
        <Section label={t('Reply by')} hint={t('Optional')}>
          <input type="date" className="input" value={event.rsvpBy ?? ''} onChange={(e) => onChange({ rsvpBy: e.target.value || undefined })} />
        </Section>
        <Section label={t('Capacity')} hint={t('People')}>
          <input type="number" min={0} className="input" value={event.capacity ?? ''} placeholder={t('No limit')} onChange={(e) => onChange({ capacity: Math.max(0, Math.floor(Number(e.target.value))) || undefined })} />
        </Section>
      </div>
    </div>
  );
}

/* --------------------------------- design --------------------------------- */

/** The card's look: preset, colours, face, ornament, photo and opening line. */
export function DesignEditor({ design, event, title, onChange }: { design: InvitationDesign | undefined; event: EventDetails; title: string; onChange: (d: InvitationDesign) => void }) {
  const t = useT();
  const d = resolveDesign(design, event.kind);
  const set = (patch: Partial<InvitationDesign>) => onChange({ ...(design ?? { preset: d.preset }), ...patch });
  // Switching preset swaps colours and type but keeps what the host chose on purpose.
  const hostChoices: Partial<InvitationDesign> = { ...hostBackground(design), imageUrl: design?.imageUrl, eyebrow: design?.eyebrow, titleStyle: design?.titleStyle, messageStyle: design?.messageStyle, shape: design?.shape, opening: design?.opening, effect: design?.effect };
  const inkOk = contrastRatio(d.ink, d.paper) >= 4.5;
  const accentOk = contrastRatio(d.accent, d.paper) >= 3;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Palette className="h-4 w-4 text-brand-600" /> {t('Card design')}
      </div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Card design')}>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={d.preset === p.id}
            onClick={() => onChange({ ...hostChoices, preset: p.id })}
            className={cn('overflow-hidden rounded-lg text-start ring-offset-2 transition-shadow duration-150', d.preset === p.id ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400')}
          >
            <div className="inv-page pointer-events-none" style={{ ...designVars({ preset: p.id }, event), minHeight: 0, padding: 0, background: 'none' }}>
              <InvitationCard title={title || t('Untitled invitation')} event={event} design={{ preset: p.id }} compact />
            </div>
            <div className="bg-white px-2 py-1.5">
              <div className="text-xs font-semibold text-slate-900">{t(p.name)}</div>
            </div>
          </button>
        ))}
      </div>

      <Section label={t('Opening line')} hint={t('Optional')}>
        <input className="input" value={design?.eyebrow ?? ''} onChange={(e) => set({ eyebrow: e.target.value })} placeholder={t('e.g. Together with their families')} />
      </Section>

      <ImageUpload label={t('Photo on the card')} variant="cover" value={design?.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />

      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['paper', t('Paper')],
            ['ink', t('Ink')],
            ['accent', t('Accent')],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            <span className="label">{label}</span>
            <input type="color" className="h-10 w-full cursor-pointer rounded-md border border-slate-200 bg-white p-1" value={d[k].toLowerCase()} onChange={(e) => set({ [k]: e.target.value.toUpperCase() })} />
          </label>
        ))}
      </div>
      {(!inkOk || !accentOk) && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-200">
          {!inkOk ? t('The ink is hard to read on this paper. Pick a darker ink or a lighter paper.') : t('The accent is faint on this paper.')}
        </p>
      )}

      <PillRow
        label={t('Typeface')}
        value={d.font}
        onChange={(font) => set({ font })}
        options={DESIGN_FONTS.map((f) => ({ value: f, label: FONT_NAMES[f].split(' ')[0] }))}
      />
      <TextStyleControls label={t('Title size')} value={design?.titleStyle} onChange={(patch) => set({ titleStyle: { ...design?.titleStyle, ...patch } })} />
      <TextStyleControls label={t('Message size')} value={design?.messageStyle} onChange={(patch) => set({ messageStyle: { ...design?.messageStyle, ...patch } })} />
      <PillRow label={t('Card shape')} value={d.shape} onChange={(shape) => set({ shape })} options={CARD_SHAPES.map((s) => ({ value: s, label: t(SHAPE_LABELS[s]) }))} />
      <PillRow label={t('Ornament')} value={d.ornament} onChange={(ornament) => set({ ornament })} options={ORNAMENTS.map((o) => ({ value: o, label: t(ORNAMENT_LABELS[o]) }))} />
      <PillRow
        label={t('Alignment')}
        value={d.align}
        onChange={(align) => set({ align })}
        options={[
          { value: 'center', label: t('Centred') },
          { value: 'start', label: t('Left') },
        ]}
      />
      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="sr-only">{t('Page background')}</legend>
        <PillRow label={t('Page background')} value={d.background} onChange={(background) => set({ background })} options={BACKGROUNDS.map((b) => ({ value: b, label: t(BACKGROUND_LABELS[b]) }))} />
        {d.background === 'colour' && (
          <label className="block">
            <span className="label">{t('Background colour')}</span>
            <input type="color" className="h-10 w-full cursor-pointer rounded-md border border-slate-200 bg-white p-1" value={(d.backgroundColour ?? d.paper).toLowerCase()} onChange={(e) => set({ backgroundColour: e.target.value.toUpperCase() })} />
          </label>
        )}
        {d.background === 'photo' && (
          <>
            <ImageUpload label={t('Background photo')} variant="cover" value={design?.backgroundUrl} onChange={(backgroundUrl) => set({ backgroundUrl })} />
            <PillRow label={t('Soften the photo')} value={d.backgroundDim} onChange={(backgroundDim) => set({ backgroundDim })} options={BACKGROUND_DIMS.map((b) => ({ value: b, label: t(DIM_LABELS[b]) }))} />
          </>
        )}
      </fieldset>

      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="sr-only">{t('Opening')}</legend>
        <IconChoices label={t('When a guest opens it')} id="opening-label" items={OPENINGS.map((o) => ({ value: o, ...OPENING_META[o] }))} value={d.opening} onPick={(opening) => { set({ opening }); playIt(); }} />
        <div>
          <div className="mb-1.5 text-xs text-slate-500" id="fx-label">
            {t('Effect')}
          </div>
          <div className="space-y-2" role="radiogroup" aria-labelledby="fx-label">
            {EFFECT_GROUPS.map((group) => (
              <div key={group.label || 'none'}>
                {group.label && <div className="mb-1 text-[11px] font-medium text-slate-500">{t(group.label)}</div>}
                <div className="grid grid-cols-3 gap-1.5">
                  {group.items.map((fx) => {
                    const { label, Icon } = EFFECT_META[fx];
                    const on = d.effect === fx;
                    return (
                      <IconChoiceButton key={fx} label={t(label)} Icon={Icon} on={on} onPick={() => { set({ effect: fx }); playIt(); }} />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={playIt}
          disabled={d.opening === 'none' && d.effect === 'none'}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden /> {t('Play it again')}
        </button>
        <p className="text-[11px] text-slate-500">{t('Clicking an opening or effect plays it on the card. Guests (and you) with motion turned off in device settings see the page straight away.')}</p>
      </fieldset>

      <button type="button" onClick={() => onChange({ ...hostBackground(design), preset: d.preset, imageUrl: design?.imageUrl, eyebrow: design?.eyebrow, shape: design?.shape, opening: design?.opening, effect: design?.effect })} className="text-xs font-medium text-slate-600 underline-offset-2 hover:underline">
        {t('Reset colours and type to the preset')}
      </button>
    </div>
  );
}

/** Offered on plain forms: add an event and a reply question, turning the form into an invitation. */
export function MakeInvitation({ onMake }: { onMake: (kind: EventKind) => void }) {
  const t = useT();
  return (
    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
      <div className="text-sm font-medium text-slate-800">{t('Make this an invitation')}</div>
      <p className="mt-0.5 text-xs text-slate-600">{t('Adds a date, a place or meeting link, a designed card and an RSVP question.')}</p>
      <button type="button" onClick={() => onMake('other')} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
        <CalendarHeart className="h-4 w-4" /> {t('Add event details')}
      </button>
    </div>
  );
}

export const presetForKind = (k: EventKind) => PRESET_FOR_KIND[k];

/* ------------------------------ field settings ------------------------------ */

/** RSVP question: whether "Maybe" is offered, and the wording of each answer. */
export function RsvpSettings({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const t = useT();
  const labels = Object.fromEntries(rsvpOptions({ ...field, allowMaybe: true }).map((o) => [o.id, o.label]));
  const setLabel = (id: string, label: string) => onChange({ options: RSVP_VALUES.map((v) => ({ id: v, label: v === id ? label : labels[v] })) });
  return (
    <div className="space-y-3">
      <ToggleRow label={t('Offer “Maybe”')} description={t('A third answer between yes and no')} checked={!!field.allowMaybe} onChange={(allowMaybe) => onChange({ allowMaybe })} />
      {RSVP_VALUES.filter((v) => v !== 'maybe' || field.allowMaybe).map((v) => (
        <Section key={v} label={t('Wording for “{answer}”', { answer: t(DEFAULT_RSVP_LABELS[v]) })}>
          <input className="input" value={labels[v]} onChange={(e) => setLabel(v, e.target.value)} />
        </Section>
      ))}
    </div>
  );
}

/** Party-size question: the most people one reply may bring. */
export function PartySizeSettings({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const t = useT();
  return (
    <Section label={t('Most people per reply')} hint={t('Guest links can set less')}>
      <input
        type="number"
        min={1}
        max={MAX_PARTY_LIMIT}
        className="input"
        value={field.max ?? DEFAULT_MAX_PARTY}
        onChange={(e) => onChange({ max: Math.min(MAX_PARTY_LIMIT, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })}
      />
    </Section>
  );
}

/** "Only ask when…": show this question only for some answers to an earlier one (e.g. meal choice when attending). */
export function ConditionEditor({ field, fields, onChange }: { field: FormField; fields: FormField[]; onChange: (patch: Partial<FormField>) => void }) {
  const t = useT();
  const sources = fields.filter((f) => f.id !== field.id && (f.type === 'rsvp' || isChoice(f.type)) && fields.indexOf(f) < fields.indexOf(field));
  if (!sources.length) return null;
  const cond = field.showWhen;
  const source = sources.find((f) => f.id === cond?.fieldId);
  const values = source ? (source.type === 'rsvp' ? rsvpOptions({ ...source, allowMaybe: true }).map((o) => ({ value: o.id, label: o.label })) : (source.options ?? []).map((o) => ({ value: o.label, label: o.label }))) : [];
  return (
    <Section label={t('Only ask when')} hint={t('Optional')}>
      <select
        className="input"
        value={cond?.fieldId ?? ''}
        onChange={(e) => {
          const src = sources.find((f) => f.id === e.target.value);
          onChange({ showWhen: src ? { fieldId: src.id, values: src.type === 'rsvp' ? ['yes'] : [] } : undefined });
        }}
      >
        <option value="">{t('Always ask')}</option>
        {sources.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label || t('Untitled question')}
          </option>
        ))}
      </select>
      {source && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {values.map((v) => {
            const on = cond!.values.includes(v.value);
            return (
              <button
                key={v.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ showWhen: { fieldId: source.id, values: on ? cond!.values.filter((x) => x !== v.value) : [...cond!.values, v.value] } })}
                className={cn('rounded-md border px-2 py-1 text-xs font-medium transition-colors duration-150', on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600 hover:border-slate-300')}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      )}
      {source && !cond?.values.length && <p className="mt-1 text-xs text-amber-700">{t('Pick at least one answer, or the question is always asked.')}</p>}
    </Section>
  );
}

/** Text, email and phone questions can be filled in from the guest list on personal links. */
export function PrefillSetting({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const t = useT();
  if (!['text', 'email', 'phone'].includes(field.type)) return null;
  return (
    <Section label={t('Fill in from the guest list')} hint={t('Personal links')}>
      <select className="input" value={field.prefill ?? ''} onChange={(e) => onChange({ prefill: (e.target.value || undefined) as GuestPrefill | undefined })}>
        <option value="">{t('No')}</option>
        <option value="name">{t('Guest’s name')}</option>
        <option value="email">{t('Guest’s email')}</option>
        <option value="phone">{t('Guest’s phone')}</option>
      </select>
    </Section>
  );
}

/** One choice in an icon grid (openings, effects): a radio with an icon over a short label. */
function IconChoiceButton({ label, Icon, on, onPick }: { label: string; Icon: LucideIcon; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={cn(
        'flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium ring-1 ring-inset transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
        on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:text-slate-900 hover:ring-slate-400',
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

/** A labelled grid of icon choices. */
function IconChoices<T extends string>({ label, id, items, value, onPick }: { label: string; id: string; items: { value: T; label: string; Icon: LucideIcon }[]; value: T; onPick: (v: T) => void }) {
  const t = useT();
  return (
    <div>
      <div className="mb-1.5 text-xs text-slate-500" id={id}>
        {label}
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-labelledby={id}>
        {items.map((it) => (
          <IconChoiceButton key={it.value} label={t(it.label)} Icon={it.Icon} on={value === it.value} onPick={() => onPick(it.value)} />
        ))}
      </div>
    </div>
  );
}
