// The host's private calendar feed: every invitation they can see, as one subscribable .ics.
// The secret link is shown once; only its SHA-256 is stored (like sessions), so a database copy can't be used to read it.
import crypto from 'node:crypto';
import { prisma } from './db';
import { toSessionUser } from './auth';
import type { CalendarEntry } from './calendar';
import { parseSchema } from './forms';
import { rsvpSummaries } from './invitations';
import { formWhere, type SessionUser } from './roles';

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const userKey = (userId: string) => `calfeed-user:${userId}`;
const tokenKey = (tokenHash: string) => `calfeed:${tokenHash}`;
const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** When the user's feed link was made, or null if they have none. */
export async function feedCreatedAt(userId: string): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key: userKey(userId) } });
  if (!row) return null;
  try {
    return (JSON.parse(row.value) as { createdAt?: string }).createdAt ?? null;
  } catch {
    return null;
  }
}

/** Turns the feed off: the old link stops working. */
export async function revokeFeed(userId: string) {
  const row = await prisma.setting.findUnique({ where: { key: userKey(userId) } });
  if (!row) return;
  const { hash: h } = JSON.parse(row.value) as { hash: string };
  await prisma.setting.deleteMany({ where: { key: { in: [userKey(userId), tokenKey(h)] } } });
}

/** Makes a new feed link (replacing any old one) and returns its secret, which is shown once. */
export async function createFeed(userId: string): Promise<string> {
  await revokeFeed(userId);
  const token = crypto.randomBytes(24).toString('base64url');
  const h = hash(token);
  await prisma.$transaction([
    prisma.setting.create({ data: { key: tokenKey(h), value: JSON.stringify({ userId }) } }),
    prisma.setting.create({ data: { key: userKey(userId), value: JSON.stringify({ hash: h, createdAt: new Date().toISOString() }) } }),
  ]);
  return token;
}

/** The active user a feed link belongs to. */
export async function userForFeed(token: unknown): Promise<SessionUser | null> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const row = await prisma.setting.findUnique({ where: { key: tokenKey(hash(token)) } });
  if (!row) return null;
  const { userId } = JSON.parse(row.value) as { userId: string };
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { formAccess: { select: { formId: true } } } });
  return user?.active ? toSessionUser(user) : null;
}

/** Every invitation the user can see, as calendar entries with the current headcount in the notes. */
export async function hostEntries(user: SessionUser, origin: string): Promise<CalendarEntry[]> {
  const rows = await prisma.form.findMany({ where: formWhere(user), select: { id: true, title: true, description: true, slug: true, status: true, schema: true, updatedAt: true } });
  const forms = rows.map((f) => ({ ...f, schema: parseSchema(f.schema) })).filter((f) => f.schema.event);
  const summaries = await rsvpSummaries(forms);
  return forms.map((f) => {
    const s = summaries.get(f.id);
    const counts = s ? `Coming: ${s.headcount} people (${s.attending} replies). Maybe: ${s.maybe}. Can't come: ${s.declined}.` : '';
    const draft = f.status === 'ACTIVE' ? '' : 'Draft, not published yet.\n';
    return {
      uid: f.id,
      title: f.status === 'ACTIVE' ? f.title : `${f.title} (draft)`,
      description: `${draft}${counts}\nGuests: ${origin}/forms/${f.id}/guests${f.description ? `\n\n${f.description}` : ''}`,
      url: `${origin}/f/${f.slug ?? f.id}`,
      event: f.schema.event!,
      meetingUrl: f.schema.event!.mode !== 'in_person' ? f.schema.event!.online?.url || undefined : undefined,
      updatedAt: f.updatedAt,
    };
  });
}
