/**
 * RSVP answers and headcount: who is coming, who might, who can't, and who hasn't replied.
 * No runtime imports on purpose: `node --test` runs lib/rsvp.test.ts directly.
 */
import type { AnswerValue, Answers, FieldOption, FormField, RsvpSummary } from './types';

export const RSVP_YES = 'yes';
export const RSVP_MAYBE = 'maybe';
export const RSVP_NO = 'no';
export type RsvpValue = typeof RSVP_YES | typeof RSVP_MAYBE | typeof RSVP_NO;
export const RSVP_VALUES: RsvpValue[] = [RSVP_YES, RSVP_MAYBE, RSVP_NO];

export const DEFAULT_RSVP_LABELS: Record<RsvpValue, string> = {
  yes: 'Attending',
  maybe: 'Maybe',
  no: 'Can’t make it',
};

/** Largest party size a single reply may bring when the question sets none. */
export const DEFAULT_MAX_PARTY = 4;
export const MAX_PARTY_LIMIT = 50;

export const isRsvpValue = (v: unknown): v is RsvpValue => typeof v === 'string' && (RSVP_VALUES as string[]).includes(v);

/** The reply choices an RSVP question offers, with the host's own wording (option ids are the stored values). */
export function rsvpOptions(field: FormField): FieldOption[] {
  return RSVP_VALUES.filter((v) => v !== RSVP_MAYBE || field.allowMaybe).map((v) => {
    const own = field.options?.find((o) => o.id === v);
    return { id: v, label: own?.label?.trim() || DEFAULT_RSVP_LABELS[v], display: own?.display };
  });
}

/** Human label for a stored reply ("yes" → "Joyfully accepts"). */
export function rsvpLabel(field: FormField, value: AnswerValue | undefined): string {
  if (!isRsvpValue(value)) return value === undefined ? '' : String(value);
  return field.options?.find((o) => o.id === value)?.label?.trim() || DEFAULT_RSVP_LABELS[value];
}

export const rsvpField = (fields: FormField[]) => fields.find((f) => f.type === 'rsvp');
export const guestsField = (fields: FormField[]) => fields.find((f) => f.type === 'guests');

/** Party-size bounds of a guests question; a personal guest link may lower the maximum. */
export function partyBounds(field: FormField, guestMax?: number | null) {
  const fieldMax = Math.min(MAX_PARTY_LIMIT, Math.max(1, Math.floor(Number(field.max) || DEFAULT_MAX_PARTY)));
  const max = guestMax && guestMax > 0 ? Math.min(fieldMax, guestMax) : fieldMax;
  return { min: 1, max };
}

/** Whether a question is asked, given the answers so far (its `showWhen` condition). */
export function isFieldVisible(field: FormField, answers: Answers, fields?: FormField[]): boolean {
  const cond = field.showWhen;
  if (!cond || !cond.fieldId || !Array.isArray(cond.values) || !cond.values.length) return true;
  // A condition on a question that no longer exists never hides anything.
  if (fields && !fields.some((f) => f.id === cond.fieldId)) return true;
  const v = answers[cond.fieldId];
  if (Array.isArray(v)) return v.some((x) => cond.values.includes(String(x)));
  return v !== undefined && cond.values.includes(String(v));
}

/** How many people one reply stands for. Declines and replies without an RSVP question's answer count as 0. */
export function partySize(fields: FormField[], data: Answers): number {
  const rsvp = rsvpField(fields);
  const reply = rsvp ? data[rsvp.id] : RSVP_YES;
  if (reply !== RSVP_YES && reply !== RSVP_MAYBE) return 0;
  const g = guestsField(fields);
  const n = g ? Math.floor(Number(data[g.id])) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** The reply of one response: yes / maybe / no, or null when the invitation has no RSVP question. */
export function replyOf(fields: FormField[], data: Answers): RsvpValue | null {
  const rsvp = rsvpField(fields);
  if (!rsvp) return null;
  const v = data[rsvp.id];
  return isRsvpValue(v) ? v : null;
}

export interface ReplyRow {
  data: Answers;
  guestId?: string | null;
  createdAt: string | Date;
}

export interface GuestRow {
  id: string;
  openedAt?: string | Date | null;
}

/** Replies that count: the latest one per guest link, plus every reply from the open link. */
export function countedReplies<T extends ReplyRow>(rows: T[]): T[] {
  const latest = new Map<string, T>();
  const open: T[] = [];
  for (const r of rows) {
    if (!r.guestId) {
      open.push(r);
      continue;
    }
    const prev = latest.get(r.guestId);
    if (!prev || new Date(r.createdAt).getTime() > new Date(prev.createdAt).getTime()) latest.set(r.guestId, r);
  }
  return [...open, ...latest.values()];
}

/** Headline numbers for an invitation. */
export function summarizeRsvp(fields: FormField[], rows: ReplyRow[], guests: GuestRow[] = [], capacity?: number | null): RsvpSummary {
  const counted = countedReplies(rows);
  const s: RsvpSummary = {
    replies: counted.length,
    attending: 0,
    maybe: 0,
    declined: 0,
    headcount: 0,
    maybeHeadcount: 0,
    invited: guests.length,
    pending: 0,
    opened: guests.filter((g) => !!g.openedAt).length,
    capacity: capacity && capacity > 0 ? capacity : null,
  };
  const hasRsvp = !!rsvpField(fields);
  for (const r of counted) {
    const reply = hasRsvp ? replyOf(fields, r.data) : RSVP_YES;
    const size = partySize(fields, r.data);
    if (reply === RSVP_YES) {
      s.attending++;
      s.headcount += size;
    } else if (reply === RSVP_MAYBE) {
      s.maybe++;
      s.maybeHeadcount += size;
    } else if (reply === RSVP_NO) {
      s.declined++;
    }
  }
  const replied = new Set(rows.map((r) => r.guestId).filter(Boolean));
  s.pending = guests.filter((g) => !replied.has(g.id)).length;
  return s;
}

/** Seats left under the capacity (null = no limit). */
export function seatsLeft(s: RsvpSummary): number | null {
  return s.capacity === null ? null : Math.max(0, s.capacity - s.headcount);
}
