import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countedReplies, isFieldVisible, partyBounds, rsvpLabel, rsvpOptions, summarizeRsvp } from '../lib/rsvp.ts';
import type { FormField } from '../lib/types.ts';
import type { ReplyRow } from '../lib/rsvp.ts';

const rsvp: FormField = { id: 'r', type: 'rsvp', label: 'Will you join?', required: true, allowMaybe: true, options: [{ id: 'yes', label: 'Joyfully accepts' }] };
const guests: FormField = { id: 'g', type: 'guests', label: 'How many?', required: true, max: 6, showWhen: { fieldId: 'r', values: ['yes', 'maybe'] } };
const meal: FormField = { id: 'm', type: 'radio', label: 'Meal', required: false, options: [], showWhen: { fieldId: 'r', values: ['yes'] } };
const fields = [rsvp, guests, meal];

test('labels use the host wording with defaults', () => {
  assert.equal(rsvpLabel(rsvp, 'yes'), 'Joyfully accepts');
  assert.equal(rsvpLabel(rsvp, 'no'), 'Can’t make it');
  assert.deepEqual(rsvpOptions(rsvp).map((o) => o.id), ['yes', 'maybe', 'no']);
  assert.deepEqual(rsvpOptions({ ...rsvp, allowMaybe: false }).map((o) => o.id), ['yes', 'no']);
});

test('conditional questions follow the RSVP answer', () => {
  assert.equal(isFieldVisible(guests, { r: 'yes' }), true);
  assert.equal(isFieldVisible(guests, { r: 'no' }), false);
  assert.equal(isFieldVisible(meal, { r: 'maybe' }), false);
  assert.equal(isFieldVisible(meal, {}, [meal]), true, 'condition on a deleted question never hides');
});

test('party bounds respect the guest link limit', () => {
  assert.deepEqual(partyBounds(guests), { min: 1, max: 6 });
  assert.deepEqual(partyBounds(guests, 2), { min: 1, max: 2 });
  assert.deepEqual(partyBounds({ ...guests, max: undefined }), { min: 1, max: 4 });
});

test('latest reply per guest wins; open replies all count', () => {
  const rows = [
    { data: { r: 'yes' }, guestId: 'a', createdAt: '2027-01-01' },
    { data: { r: 'no' }, guestId: 'a', createdAt: '2027-01-02' },
    { data: { r: 'yes' }, guestId: null, createdAt: '2027-01-01' },
    { data: { r: 'yes' }, guestId: null, createdAt: '2027-01-01' },
  ];
  assert.equal(countedReplies(rows).length, 3);
});

test('summary adds up party sizes, pending guests and capacity', () => {
  const rows: ReplyRow[] = [
    { data: { r: 'yes', g: 3 }, guestId: 'a', createdAt: '2027-01-01' },
    { data: { r: 'maybe', g: 2 }, guestId: 'b', createdAt: '2027-01-01' },
    { data: { r: 'no' }, guestId: null, createdAt: '2027-01-01' },
    { data: { r: 'yes' }, guestId: null, createdAt: '2027-01-01' },
  ];
  const s = summarizeRsvp(fields, rows, [{ id: 'a', openedAt: '2027-01-01' }, { id: 'b' }, { id: 'c', openedAt: '2027-01-01' }], 10);
  assert.deepEqual(s, { replies: 4, attending: 2, maybe: 1, declined: 1, headcount: 4, maybeHeadcount: 2, invited: 3, pending: 1, opened: 2, capacity: 10 });
});

test('without an RSVP question every reply counts as one attending', () => {
  const s = summarizeRsvp([], [{ data: {}, createdAt: '2027-01-01' }]);
  assert.equal(s.attending, 1);
  assert.equal(s.headcount, 1);
});
