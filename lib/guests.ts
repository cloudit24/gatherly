// Guest lists: personal invitation links, imports and the guest table's rows.
import crypto from 'node:crypto';
import type { Guest } from '@prisma/client';
import { prisma } from './db';
import { MAX_PARTY_LIMIT, replyOf, partySize, type RsvpValue } from './rsvp';
import type { Answers, FormField } from './types';
import { isValidEmail, isValidPhone } from './validation';
import { safeJson } from './utils';

export const MAX_GUESTS_PER_INVITATION = 5000;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** 128-bit random secret for a personal link. */
export const newGuestToken = () => crypto.randomBytes(16).toString('base64url');

export const isGuestToken = (v: unknown): v is string => typeof v === 'string' && TOKEN_RE.test(v);

export async function findGuest(formId: string, token: unknown) {
  if (!isGuestToken(token)) return null;
  return prisma.guest.findFirst({ where: { formId, token } });
}

export type GuestStatus = 'pending' | 'opened' | RsvpValue;

export interface GuestDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  group: string;
  partyMax: number | null;
  token: string;
  notes: string;
  status: GuestStatus;
  /** People coming (or maybe coming) from this guest's reply. */
  party: number;
  openedAt: string | null;
  invitedAt: string | null;
  respondedAt: string | null;
  createdAt: string;
}

/** Guest rows with their latest reply. */
export async function listGuests(formId: string, fields: FormField[]): Promise<GuestDTO[]> {
  const [guests, subs] = await Promise.all([
    prisma.guest.findMany({ where: { formId }, orderBy: [{ group: 'asc' }, { name: 'asc' }] }),
    prisma.submission.findMany({ where: { formId, guestId: { not: null } }, orderBy: { createdAt: 'asc' }, select: { guestId: true, data: true } }),
  ]);
  const latest = new Map<string, Answers>();
  for (const s of subs) latest.set(s.guestId!, safeJson<Answers>(s.data, {}));
  return guests.map((g) => toGuestDTO(g, latest.get(g.id), fields));
}

export function toGuestDTO(g: Guest, reply: Answers | undefined, fields: FormField[]): GuestDTO {
  const answer = reply ? replyOf(fields, reply) ?? 'yes' : null;
  return {
    id: g.id,
    name: g.name,
    email: g.email ?? '',
    phone: g.phone ?? '',
    group: g.group,
    partyMax: g.partyMax,
    token: g.token,
    notes: g.notes,
    status: answer ?? (g.openedAt ? 'opened' : 'pending'),
    party: reply ? partySize(fields, reply) : 0,
    openedAt: g.openedAt?.toISOString() ?? null,
    invitedAt: g.invitedAt?.toISOString() ?? null,
    respondedAt: g.respondedAt?.toISOString() ?? null,
    createdAt: g.createdAt.toISOString(),
  };
}

export interface GuestInput {
  name: string;
  email: string | null;
  phone: string | null;
  group: string;
  partyMax: number | null;
  notes: string;
}

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Cleans one guest from the API. Returns an error message for unusable input. */
export function cleanGuest(v: unknown): GuestInput | string {
  const o = (v ?? {}) as Record<string, unknown>;
  const name = s(o.name, 120);
  if (!name) return 'Enter the guest’s name.';
  const email = s(o.email, 200);
  if (email && !isValidEmail(email)) return `“${email}” is not a valid email address.`;
  const phone = s(o.phone, 40);
  if (phone && !isValidPhone(phone)) return `“${phone}” is not a valid phone number.`;
  const max = Math.floor(Number(o.partyMax));
  return {
    name,
    email: email || null,
    phone: phone || null,
    group: s(o.group, 80),
    partyMax: Number.isFinite(max) && max > 0 ? Math.min(max, MAX_PARTY_LIMIT) : null,
    notes: s(o.notes, 500),
  };
}

/**
 * Pasted guest list → rows. One guest per line: name, email, phone, group, party size
 * (comma, semicolon or tab separated; only the name is required). A header row is skipped.
 */
export function parseGuestLines(text: string): { guests: GuestInput[]; errors: string[] } {
  const guests: GuestInput[] = [];
  const errors: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.forEach((line, i) => {
    const cells = line.split(/\t|;|,/).map((c) => c.trim().replace(/^"(.*)"$/, '$1'));
    if (i === 0 && /^name$/i.test(cells[0] ?? '')) return;
    // Cells can come in any order after the name: recognise emails, phones and small numbers.
    const [name, ...rest] = cells;
    if (name.includes('@')) {
      errors.push(`Line ${i + 1}: start the line with the guest’s name.`);
      return;
    }
    const row: Record<string, unknown> = { name };
    for (const c of rest) {
      if (!c) continue;
      if (c.includes('@')) row.email = c;
      else if (/^\d{1,2}$/.test(c)) row.partyMax = c;
      else if (/^\+?[\d\s\-().]{7,}$/.test(c)) row.phone = c;
      else row.group = c;
    }
    const g = cleanGuest(row);
    if (typeof g === 'string') errors.push(`Line ${i + 1}: ${g}`);
    else guests.push(g);
  });
  return { guests, errors };
}

/** Personal link for a guest. `base` is the invitation's public link. */
export function guestLink(base: string, token: string) {
  return `${base}${base.includes('?') ? '&' : '?'}g=${encodeURIComponent(token)}`;
}

/** The invitation message sent to one guest by email or WhatsApp. Plain words; the link does the rest. */
export function inviteMessage({ guest, title, when, link }: { guest: string; title: string; when: string; link: string }) {
  const text = `Dear ${guest},\n\nYou're invited: ${title}${when ? `\n${when}` : ''}\n\nPlease reply here (this link is just for you):\n${link}`;
  return { subject: `You're invited: ${title}`, text };
}
