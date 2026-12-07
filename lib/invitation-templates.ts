// Starting points for invitations. Every text here is sample wording the host replaces in the builder.
import { DEFAULT_SETTINGS, opt } from './fields';
import { PRESET_FOR_KIND } from './design';
import { starterPage, type StarterId } from './page-layout';
import type { EventDetails, EventKind, FormField, FormSchema, InvitationDesign } from './types';
import { uid } from './utils';

export type InvitationTemplateId =
  | 'inv-wedding'
  | 'inv-engagement'
  | 'inv-anniversary'
  | 'inv-birthday'
  | 'inv-baby-shower'
  | 'inv-graduation'
  | 'inv-dinner'
  | 'inv-housewarming'
  | 'inv-holiday'
  | 'inv-meeting'
  | 'inv-board'
  | 'inv-client'
  | 'inv-webinar'
  | 'inv-launch'
  | 'inv-away-day'
  | 'inv-training'
  | 'inv-networking'
  | 'inv-workshop'
  | 'inv-blank';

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
    id: 'inv-engagement',
    name: 'Engagement party',
    tagline: 'Yes or no, party size and a note; a blush card with a script name.',
    title: 'Our engagement',
    description: 'Come and celebrate with us.',
    category: 'Invitations',
    tags: ['party', 'engagement'],
    build: () => {
      const d = inDays(45, '19:00');
      return schema(
        replyCard({ kind: 'party', maybe: false, party: 2, yes: 'Joyfully accepts', no: 'Regretfully declines', extras: [{ type: 'text', label: 'Allergies or dietary needs', required: false, placeholder: 'Optional' }] }),
        { kind: 'party', start: d.start, end: d.at('23:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Venue name', address: 'Street, city' }, dressCode: 'Smart', rsvpBy: inDays(30, '00:00').date },
      );
    },
  },
  {
    id: 'inv-anniversary',
    name: 'Anniversary',
    tagline: 'A letter-style page for a dinner or a party.',
    title: 'Our anniversary',
    description: 'Join us to mark the years together.',
    category: 'Invitations',
    tags: ['party', 'anniversary'],
    build: () => {
      const d = inDays(40, '19:30');
      return schema(
        replyCard({ kind: 'party', maybe: true, party: 2, extras: [{ type: 'text', label: 'Anything you don’t eat?', required: false, placeholder: 'Optional' }] }),
        { kind: 'party', start: d.start, end: d.at('23:30'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Venue name', address: 'Street, city' }, rsvpBy: inDays(25, '00:00').date },
      );
    },
  },
  {
    id: 'inv-baby-shower',
    name: 'Baby shower',
    tagline: 'Yes, maybe or no, party size and a wish for the baby.',
    title: 'Baby shower',
    description: 'Help us welcome the little one.',
    category: 'Invitations',
    tags: ['party', 'baby'],
    build: () => {
      const d = inDays(30, '15:00');
      return schema(
        replyCard({ kind: 'party', maybe: true, party: 2, extras: [{ type: 'textarea', label: 'A wish for the baby', required: false, placeholder: 'Optional' }] }),
        { kind: 'party', start: d.start, end: d.at('18:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Our place', address: 'Street, city' }, rsvpBy: inDays(21, '00:00').date },
      );
    },
  },
  {
    id: 'inv-graduation',
    name: 'Graduation',
    tagline: 'In person or online, with a programme for the day.',
    title: 'Graduation party',
    description: 'Celebrate the graduate with us.',
    category: 'Invitations',
    tags: ['party', 'graduation'],
    build: () => {
      const d = inDays(35, '16:00');
      return schema(
        replyCard({ kind: 'party', maybe: true, party: 3 }),
        {
          kind: 'party',
          start: d.start,
          end: d.at('20:00'),
          timezone: 'UTC',
          mode: 'in_person',
          venue: { name: 'Venue name', address: 'Street, city' },
          agenda: [
            { id: uid('a_'), time: '16:00', title: 'Welcome' },
            { id: uid('a_'), time: '17:00', title: 'Speeches' },
            { id: uid('a_'), time: '18:00', title: 'Dinner' },
          ],
        },
      );
    },
  },
  {
    id: 'inv-housewarming',
    name: 'Housewarming',
    tagline: 'Drop in any time; a simple card with the address.',
    title: 'Housewarming',
    description: 'We’ve moved. Come and see the new place.',
    category: 'Invitations',
    tags: ['party', 'housewarming'],
    build: () => {
      const d = inDays(21, '14:00');
      return schema(
        replyCard({ kind: 'party', maybe: true, party: 4 }),
        { kind: 'party', start: d.start, end: d.at('20:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Our new place', address: 'Street, city' } },
      );
    },
  },
  {
    id: 'inv-holiday',
    name: 'Eid or holiday gathering',
    tagline: 'Family and friends, party size and dietary needs.',
    title: 'Holiday gathering',
    description: 'Join us to celebrate together.',
    category: 'Invitations',
    tags: ['party', 'holiday', 'eid'],
    build: () => {
      const d = inDays(28, '18:00');
      return schema(
        replyCard({ kind: 'other', maybe: true, party: 6, extras: [{ type: 'text', label: 'Allergies or dietary needs', required: false, placeholder: 'Optional' }] }),
        { kind: 'other', start: d.start, end: d.at('22:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Venue name', address: 'Street, city' } },
      );
    },
  },
  {
    id: 'inv-board',
    name: 'Board meeting',
    tagline: 'In person, with the agenda and a place to suggest items.',
    title: 'Board meeting',
    description: 'Quarterly meeting of the board.',
    category: 'Business',
    tags: ['meeting', 'board'],
    build: () => {
      const d = inDays(21, '09:00');
      return schema(
        replyCard({ kind: 'meeting', maybe: false, party: 1, email: true, extras: [{ type: 'textarea', label: 'Items you want on the agenda', required: false, placeholder: 'Optional' }] }),
        {
          kind: 'meeting',
          start: d.start,
          end: d.at('11:00'),
          timezone: 'UTC',
          mode: 'in_person',
          venue: { name: 'Boardroom', address: 'Street, city' },
          agenda: [
            { id: uid('a_'), time: '09:00', title: 'Welcome and apologies' },
            { id: uid('a_'), time: '09:15', title: 'Minutes of the last meeting' },
            { id: uid('a_'), time: '09:30', title: 'Reports' },
            { id: uid('a_'), time: '10:30', title: 'Any other business' },
          ],
          rsvpBy: inDays(14, '00:00').date,
        },
        'Send reply',
      );
    },
  },
  {
    id: 'inv-client',
    name: 'Client meeting',
    tagline: 'At the office or online; guests say how they will join.',
    title: 'Meeting with your team',
    description: 'A short meeting to review progress and next steps.',
    category: 'Business',
    tags: ['meeting', 'client'],
    build: () => {
      const d = inDays(10, '14:00');
      return schema(
        replyCard({
          kind: 'meeting',
          maybe: true,
          party: 1,
          email: true,
          extras: [
            { type: 'text', label: 'Company', required: false },
            { type: 'radio', label: 'How will you join?', required: true, options: [opt('In person'), opt('Online')] },
          ],
        }),
        {
          kind: 'meeting',
          start: d.start,
          end: d.at('15:00'),
          timezone: 'UTC',
          mode: 'hybrid',
          venue: { name: 'Our office', address: 'Street, city' },
          online: { url: 'https://meet.example.com/your-meeting', revealAfterRsvp: true },
        },
        'Send reply',
      );
    },
  },
  {
    id: 'inv-webinar',
    name: 'Webinar',
    tagline: 'Online only; the link goes to people who register.',
    title: 'Webinar title',
    description: 'A live online session with time for questions.',
    category: 'Business',
    tags: ['webinar', 'online'],
    build: () => {
      const d = inDays(14, '16:00');
      return schema(
        replyCard({
          kind: 'conference',
          maybe: false,
          party: 1,
          email: true,
          extras: [
            { type: 'text', label: 'Company or organisation', required: false },
            { type: 'textarea', label: 'Questions for the speaker', required: false, placeholder: 'Optional' },
          ],
        }),
        { kind: 'conference', start: d.start, end: d.at('17:00'), timezone: 'UTC', mode: 'online', online: { url: 'https://meet.example.com/your-webinar', revealAfterRsvp: true }, capacity: 100 },
        'Register',
      );
    },
  },
  {
    id: 'inv-launch',
    name: 'Product launch',
    tagline: 'An evening launch with a guest, company and dietary needs.',
    title: 'Product launch',
    description: 'Be the first to see what we have been building.',
    category: 'Business',
    tags: ['launch', 'event'],
    build: () => {
      const d = inDays(30, '18:30');
      return schema(
        replyCard({
          kind: 'conference',
          maybe: false,
          party: 2,
          email: true,
          extras: [
            { type: 'text', label: 'Company and role', required: false },
            { type: 'text', label: 'Allergies or dietary needs', required: false, placeholder: 'Optional' },
          ],
        }),
        { kind: 'conference', start: d.start, end: d.at('21:30'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Venue name', address: 'Street, city' }, dressCode: 'Business', capacity: 150, rsvpBy: inDays(21, '00:00').date },
        'Register',
      );
    },
  },
  {
    id: 'inv-away-day',
    name: 'Team away day',
    tagline: 'A day out of the office: programme, transport and food.',
    title: 'Team away day',
    description: 'A day together away from the office.',
    category: 'Business',
    tags: ['team', 'offsite'],
    build: () => {
      const d = inDays(28, '09:30');
      return schema(
        replyCard({
          kind: 'meeting',
          maybe: true,
          party: 1,
          extras: [
            { type: 'radio', label: 'Do you need transport?', required: true, options: [opt('Yes'), opt('No')] },
            { type: 'text', label: 'Allergies or dietary needs', required: false, placeholder: 'Optional' },
          ],
        }),
        {
          kind: 'meeting',
          start: d.start,
          end: d.at('17:00'),
          timezone: 'UTC',
          mode: 'in_person',
          venue: { name: 'Venue name', address: 'Street, city' },
          dressCode: 'Casual',
          agenda: [
            { id: uid('a_'), time: '09:30', title: 'Coffee' },
            { id: uid('a_'), time: '10:00', title: 'Morning session' },
            { id: uid('a_'), time: '12:30', title: 'Lunch' },
            { id: uid('a_'), time: '14:00', title: 'Afternoon activity' },
          ],
        },
      );
    },
  },
  {
    id: 'inv-training',
    name: 'Training session',
    tagline: 'In the room or online, with sessions to pick and a seat limit.',
    title: 'Training session',
    description: 'A hands-on session. Join in the room or online.',
    category: 'Business',
    tags: ['training', 'meeting'],
    build: () => {
      const d = inDays(18, '10:00');
      return schema(
        replyCard({
          kind: 'conference',
          maybe: false,
          party: 1,
          email: true,
          extras: [
            { type: 'radio', label: 'How will you attend?', required: true, options: [opt('In the room'), opt('Online')] },
            { type: 'checkbox', label: 'Sessions you plan to join', required: false, options: [opt('Morning session'), opt('Afternoon session')] },
          ],
        }),
        {
          kind: 'conference',
          start: d.start,
          end: d.at('15:00'),
          timezone: 'UTC',
          mode: 'hybrid',
          venue: { name: 'Training room', address: 'Street, city' },
          online: { url: 'https://meet.example.com/your-training', revealAfterRsvp: true },
          capacity: 20,
        },
        'Register',
      );
    },
  },
  {
    id: 'inv-networking',
    name: 'Networking event',
    tagline: 'Company, role and what guests would like to talk about.',
    title: 'Networking evening',
    description: 'Meet people from across the industry.',
    category: 'Business',
    tags: ['networking', 'event'],
    build: () => {
      const d = inDays(24, '18:00');
      return schema(
        replyCard({
          kind: 'conference',
          maybe: true,
          party: 1,
          email: true,
          extras: [
            { type: 'text', label: 'Company and role', required: false },
            { type: 'text', label: 'What would you like to talk about?', required: false, placeholder: 'Optional' },
          ],
        }),
        { kind: 'conference', start: d.start, end: d.at('21:00'), timezone: 'UTC', mode: 'in_person', venue: { name: 'Venue name', address: 'Street, city' }, dressCode: 'Business casual' },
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

/**
 * Each template's look: its page layout and, where it differs from the event kind's default, its card
 * design. Templates differ in arrangement as well as colour.
 */
const TEMPLATE_LOOK: Record<InvitationTemplateId, { starter: StarterId; design?: InvitationDesign }> = {
  'inv-wedding': { starter: 'hero', design: { preset: 'garden', opening: 'envelope', effect: 'flowers' } },
  'inv-engagement': { starter: 'hero', design: { preset: 'blossom', shape: 'portrait', opening: 'envelope', effect: 'glitter' } },
  'inv-anniversary': { starter: 'letter', design: { preset: 'midnight', opening: 'envelope', effect: 'glitter' } },
  'inv-birthday': { starter: 'magazine', design: { preset: 'confetti', opening: 'reveal', effect: 'balloons' } },
  'inv-baby-shower': { starter: 'side', design: { preset: 'sky', shape: 'square', opening: 'reveal', effect: 'balloons' } },
  'inv-graduation': { starter: 'split', design: { preset: 'laurel', opening: 'reveal', effect: 'lasers' } },
  'inv-dinner': { starter: 'side', design: { preset: 'letterpress', opening: 'reveal' } },
  'inv-housewarming': { starter: 'classic', design: { preset: 'letterpress', shape: 'landscape', opening: 'reveal', effect: 'leaves' } },
  'inv-holiday': { starter: 'hero', design: { preset: 'deco', opening: 'envelope', effect: 'glitter' } },
  'inv-meeting': { starter: 'split' },
  'inv-board': { starter: 'split', design: { preset: 'harbour', opening: 'reveal', effect: 'lines' } },
  'inv-client': { starter: 'side', design: { preset: 'memo', opening: 'reveal', effect: 'shimmer' } },
  'inv-webinar': { starter: 'magazine', design: { preset: 'slate', opening: 'reveal', effect: 'dots' } },
  'inv-launch': { starter: 'hero', design: { preset: 'slate', opening: 'envelope', effect: 'fireworks' } },
  'inv-away-day': { starter: 'magazine', design: { preset: 'harbour', opening: 'reveal', effect: 'dots' } },
  'inv-training': { starter: 'split', design: { preset: 'memo', opening: 'reveal', effect: 'lines' } },
  'inv-networking': { starter: 'hero', design: { preset: 'deco', opening: 'reveal', effect: 'shimmer' } },
  'inv-workshop': { starter: 'magazine' },
  'inv-blank': { starter: 'classic' },
};

export const INVITATION_TEMPLATES: InvitationTemplate[] = BASE_TEMPLATES.map((tpl) => ({
  ...tpl,
  build: () => {
    const s = tpl.build();
    const look = TEMPLATE_LOOK[tpl.id];
    return { ...s, settings: { ...s.settings, design: look.design ?? s.settings.design, page: starterPage(look.starter) } };
  },
}));
