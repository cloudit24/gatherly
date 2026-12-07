// Starting points for invitations. Every text here is sample wording the host replaces in the builder.
import { DEFAULT_SETTINGS, opt } from './fields';
import { PRESET_FOR_KIND } from './design';
import { starterPage, type StarterId } from './page-layout';
import type { EventDetails, EventKind, FormField, FormSchema } from './types';
import { uid } from './utils';

export type InvitationTemplateId = 'inv-wedding' | 'inv-birthday' | 'inv-dinner' | 'inv-meeting' | 'inv-workshop' | 'inv-blank';

const f = (field: Omit<FormField, 'id'>): FormField => ({ id: uid('f_'), ...field });

/** A date `days` from now at `time`, as event wall time. */
function inDays(days: number, time: string) {
  const d = new Date(Date.now() + days * 86_400_000);
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { date: ymd, at: (t: string) => `${ymd}T${t}`, start: `${ymd}T${time}` };
}

/** Name → RSVP → party size (only when coming) → extras that only apply when coming. */
function replyCard(opts: { kind: EventKind; maybe: boolean; party: number; yes?: string; no?: string; extras?: Omit<FormField, 'id'>[]; email?: boolean }): FormField[] {
  const name = f({ type: 'text', label: 'Your name', required: true, placeholder: 'First and last name', prefill: 'name' });
  const rsvp = f({
    type: 'rsvp',
    label: 'Will you join us?',
    required: true,
    allowMaybe: opts.maybe,
    options: [
      { id: 'yes', label: opts.yes ?? 'Attending' },
      { id: 'maybe', label: 'Maybe' },
      { id: 'no', label: opts.no ?? 'Can’t make it' },
    ],
  });
  const coming = { fieldId: rsvp.id, values: ['yes', 'maybe'] };
  const fields = [name];
  if (opts.email) fields.push(f({ type: 'email', label: 'Email', required: true, placeholder: 'name@example.com', prefill: 'email' }));
  fields.push(rsvp);
  if (opts.party > 1) fields.push(f({ type: 'guests', label: 'How many people are coming, including you?', required: true, min: 1, max: opts.party, showWhen: coming }));
  for (const e of opts.extras ?? []) fields.push(f({ ...e, showWhen: e.showWhen ?? coming }));
  fields.push(f({ type: 'textarea', label: 'A note for the host', required: false, placeholder: 'Optional' }));
  return fields;
}

function schema(fields: FormField[], event: EventDetails, submitLabel = 'Send my reply'): FormSchema {
  return {
    fields,
    settings: { ...DEFAULT_SETTINGS, submitLabel, successMessage: 'Your reply is in. The host can see it now.', design: { preset: PRESET_FOR_KIND[event.kind] } },
    event,
  };
}

export interface InvitationTemplate {
  id: InvitationTemplateId;
  name: string;
  tagline: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  build: () => FormSchema;
}

const BASE_TEMPLATES: InvitationTemplate[] = [
  {
    id: 'inv-wedding',
    name: 'Wedding',
    tagline: 'Reply card with party size and meal choice; a garden design.',
    title: 'Sara & Omar',
    description: 'request the pleasure of your company at their wedding',
    category: 'Invitations',
    tags: ['wedding'],
    build: () => {
      const d = inDays(90, '17:00');
      return schema(
        replyCard({
          kind: 'wedding',
          maybe: false,
          party: 2,
          yes: 'Joyfully accepts',
          no: 'Regretfully declines',
          extras: [
            { type: 'radio', label: 'Dinner choice', required: true, options: [opt('Chicken'), opt('Fish'), opt('Vegetarian')] },
            { type: 'text', label: 'Allergies or dietary needs', required: false, placeholder: 'Optional' },
          ],
        }),
        {
          kind: 'wedding',
          start: d.start,
          end: d.at('23:30'),
          timezone: 'UTC',
          mode: 'in_person',
          venue: { name: 'Venue name', address: 'Street, city' },
          dressCode: 'Formal',
          agenda: [
            { id: uid('a_'), time: '17:00', title: 'Ceremony' },
            { id: uid('a_'), time: '18:30', title: 'Dinner' },
            { id: uid('a_'), time: '20:30', title: 'Dancing' },
          ],
          rsvpBy: inDays(60, '00:00').date,
        },
      );
    },
  },
  {
    id: 'inv-birthday',
    name: 'Birthday party',
    tagline: 'Yes, maybe or no, how many are coming, and allergies.',
    title: 'Maya turns 7',
    description: 'Come for cake, games and a lot of noise.',
    category: 'Invitations',
    tags: ['party', 'birthday'],
    build: () => {
      const d = inDays(21, '15:00');
      return schema(
        replyCard({ kind: 'birthday', maybe: true, party: 4, extras: [{ type: 'text', label: 'Any allergies?', required: false, placeholder: 'Optional' }] }),
        { kind: 'birthday', start: d.start, end: d.at('18:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Our place', address: 'Street, city' }, rsvpBy: inDays(14, '00:00').date },
      );
    },
  },
  {
    id: 'inv-dinner',
    name: 'Dinner party',
    tagline: 'A simple reply card for a small gathering.',
    title: 'Dinner at ours',
    description: 'A long table, good food and friends.',
    category: 'Invitations',
    tags: ['party', 'dinner'],
    build: () => {
      const d = inDays(14, '19:30');
      return schema(
        replyCard({ kind: 'party', maybe: true, party: 2, extras: [{ type: 'text', label: 'Anything you don’t eat?', required: false, placeholder: 'Optional' }] }),
        { kind: 'other', start: d.start, end: d.at('23:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Our place', address: 'Street, city' }, capacity: 12 },
      );
    },
  },
  {
    id: 'inv-meeting',
    name: 'Online meeting',
    tagline: 'Zoom, Meet or Teams link shared with people who accept.',
    title: 'Quarterly planning',
    description: 'We’ll review last quarter and agree the next one.',
    category: 'Invitations',
    tags: ['meeting', 'online'],
    build: () => {
      const d = inDays(7, '10:00');
      return schema(
        replyCard({ kind: 'meeting', maybe: true, party: 1, email: true, extras: [{ type: 'textarea', label: 'Topics you want on the agenda', required: false, placeholder: 'Optional' }] }),
        {
          kind: 'meeting',
          start: d.start,
          end: d.at('11:00'),
          timezone: 'UTC',
          mode: 'online',
          online: { url: 'https://meet.example.com/your-meeting', revealAfterRsvp: true },
          agenda: [
            { id: uid('a_'), time: '10:00', title: 'Review' },
            { id: uid('a_'), time: '10:30', title: 'Next quarter' },
          ],
        },
        'Send reply',
      );
    },
  },
  {
    id: 'inv-workshop',
    name: 'Workshop or conference',
    tagline: 'In person or online, sessions to pick, capacity limit.',
    title: 'Workshop title',
    description: 'A half-day workshop. Join in the room or online.',
    category: 'Invitations',
    tags: ['conference', 'workshop'],
    build: () => {
      const d = inDays(30, '09:00');
      return schema(
        replyCard({
          kind: 'conference',
          maybe: false,
          party: 1,
          email: true,
          extras: [
            { type: 'text', label: 'Company or organisation', required: false },
            { type: 'radio', label: 'How will you attend?', required: true, options: [opt('In the room'), opt('Online')] },
            { type: 'checkbox', label: 'Sessions you plan to join', required: false, options: [opt('Morning session'), opt('Afternoon session')] },
          ],
        }),
        {
          kind: 'conference',
          start: d.start,
          end: d.at('13:00'),
          timezone: 'UTC',
          mode: 'hybrid',
          venue: { name: 'Venue name', address: 'Street, city' },
          online: { url: 'https://meet.example.com/your-workshop', revealAfterRsvp: true },
          capacity: 40,
          rsvpBy: inDays(25, '00:00').date,
        },
        'Register',
      );
    },
  },
  {
    id: 'inv-blank',
    name: 'Blank invitation',
    tagline: 'Name, reply and party size; add the rest yourself.',
    title: 'Untitled invitation',
    description: '',
    category: 'Invitations',
    tags: [],
    build: () => {
      const d = inDays(30, '18:00');
      return schema(replyCard({ kind: 'other', maybe: true, party: 4 }), { kind: 'other', start: d.start, timezone: 'UTC', mode: 'in_person' });
    },
  },
];

/** Each template opens with its own page layout, so templates differ in arrangement as well as colour. */
const TEMPLATE_STARTER: Record<InvitationTemplateId, StarterId> = {
  'inv-wedding': 'hero',
  'inv-birthday': 'magazine',
  'inv-dinner': 'side',
  'inv-meeting': 'split',
  'inv-workshop': 'magazine',
  'inv-blank': 'classic',
};

export const INVITATION_TEMPLATES: InvitationTemplate[] = BASE_TEMPLATES.map((tpl) => ({
  ...tpl,
  build: () => {
    const s = tpl.build();
    return { ...s, settings: { ...s.settings, page: starterPage(TEMPLATE_STARTER[tpl.id]) } };
  },
}));
