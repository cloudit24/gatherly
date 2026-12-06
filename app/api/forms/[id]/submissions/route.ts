import { NextResponse } from 'next/server';
import { canEditForm, canViewForm, forbidden, getCurrentUser, unauthorized } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { parseSchema, toSubmissionDTO } from '@/lib/forms';
import { formLanguages } from '@/lib/form-i18n';
import { notifySubmission } from '@/lib/notify';
import { sendConfirmation } from '@/lib/form-alerts';
import { notifySubmissionInApp } from '@/lib/activity';
import { responseFileExists } from '@/lib/response-files';
import { trashSubmissions } from '@/lib/trash';
import { computeScore } from '@/lib/scoring';
import { validateAnswers } from '@/lib/validation';
import { duplicateAnswers } from '@/lib/unique-answers';
import { rsvpClosed } from '@/lib/calendar';
import { findGuest, isGuestToken } from '@/lib/guests';
import { rsvpSummary } from '@/lib/invitations';
import { partySize, replyOf, RSVP_YES } from '@/lib/rsvp';
import { countPrevious, ipHashOf, newRespondentId, perPersonLimit, rememberRespondent, respondentIds } from '@/lib/respondent';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  if (!canViewForm(me, params.id)) return forbidden();
  const submissions = await prisma.submission.findMany({
    where: { formId: params.id },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(submissions.map(toSubmissionDTO));
}

/** Public endpoint: record a response. Only accepted while the form is ACTIVE. */
export async function POST(req: Request, { params }: Ctx) {
  const form = await prisma.form.findUnique({ where: { id: params.id } });
  if (!form) return NextResponse.json({ error: 'Form not found' }, { status: 404 });
  if (form.status !== 'ACTIVE') {
    return NextResponse.json({ error: 'This form is not accepting responses right now.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const answers = body && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : null;
  if (!answers) return NextResponse.json({ error: 'Invalid submission' }, { status: 400 });

  const schema = parseSchema(form.schema);
  const event = schema.event;
  if (rsvpClosed(event)) return NextResponse.json({ error: 'closed', message: 'Replies for this invitation are closed.' }, { status: 403 });

  // Personal guest link: fills in the guest, limits their party size, and a new reply replaces their earlier one.
  const guest = body.guest !== undefined && body.guest !== null ? await findGuest(form.id, body.guest) : null;
  if (body.guest && (!isGuestToken(body.guest) || !guest)) return NextResponse.json({ error: 'This personal invitation link is not valid any more.' }, { status: 403 });

  const { valid, errors, clean } = validateAnswers(schema.fields, answers, undefined, { fileExists: (stored) => responseFileExists(form.id, stored), guestMax: guest?.partyMax });
  if (!valid) return NextResponse.json({ error: 'Please fix the highlighted fields.', errors }, { status: 422 });

  // Responses per person (device cookie / local-storage id, optionally the network). Guests change their reply instead.
  const limit = guest ? 0 : perPersonLimit(schema.settings);
  const previous = limit ? await countPrevious(form.id, req, schema.settings) : 0;
  if (limit && previous >= limit) {
    return NextResponse.json({ error: 'limit', message: schema.settings.limitMessage || null }, { status: 409 });
  }
  // "No duplicates" questions (one registration per email / phone number).
  const earlier = guest ? await prisma.submission.findFirst({ where: { formId: form.id, guestId: guest.id }, orderBy: { createdAt: 'desc' } }) : null;
  const dupes = await duplicateAnswers(form.id, schema.fields, clean);
  if (earlier) for (const k of Object.keys(dupes)) if (safeEqual(earlier.data, k, clean[k])) delete dupes[k];
  if (Object.keys(dupes).length) return NextResponse.json({ error: 'duplicate', errors: dupes }, { status: 409 });

  // Capacity: the people this reply brings must still fit (a guest's earlier reply doesn't count against them).
  const reply = replyOf(schema.fields, clean) ?? RSVP_YES;
  if (event?.capacity && reply === RSVP_YES) {
    const summary = await rsvpSummary(form.id, schema);
    const before = earlier ? partySize(schema.fields, JSON.parse(earlier.data)) : 0;
    const wasYes = earlier ? (replyOf(schema.fields, JSON.parse(earlier.data)) ?? RSVP_YES) === RSVP_YES : false;
    const taken = (summary?.headcount ?? 0) - (wasYes ? before : 0);
    const left = Math.max(0, event.capacity - taken);
    if (partySize(schema.fields, clean) > left) {
      return NextResponse.json({ error: 'full', message: left > 0 ? `Only ${left} ${left === 1 ? 'place is' : 'places are'} left.` : 'This event is full.', left }, { status: 409 });
    }
  }

  const { fromCookie, fromClient } = respondentIds(req);
  const respondentId = fromCookie ?? fromClient ?? newRespondentId();

  const result = computeScore(schema, clean);
  const language = typeof body.language === 'string' && formLanguages(schema).includes(body.language) ? body.language : formLanguages(schema)[0];
  const row = {
    data: JSON.stringify(clean),
    score: result?.score ?? null,
    maxScore: result?.maxScore ?? null,
    language,
    respondentId,
    ipHash: await ipHashOf(req),
  };
  const submission = earlier
    ? await prisma.submission.update({ where: { id: earlier.id }, data: { ...row, createdAt: new Date() } })
    : await prisma.submission.create({ data: { ...row, formId: form.id, guestId: guest?.id ?? null } });
  if (guest) await prisma.guest.update({ where: { id: guest.id }, data: { respondedAt: new Date(), openedAt: guest.openedAt ?? new Date() } });

  // Fire-and-forget: alerts must never delay or fail the respondent's submission.
  const origin = `${req.headers.get('x-forwarded-proto') ?? 'http'}://${req.headers.get('x-forwarded-host') ?? req.headers.get('host')}`;
  void notifySubmission({ formId: form.id, answers: clean, origin, submissionId: submission.id, score: submission.score, maxScore: submission.maxScore });
  void notifySubmissionInApp(form);
  if (schema.settings.confirm) {
    void sendConfirmation({
      form,
      fields: schema.fields,
      quiz: !!schema.settings.quiz,
      confirm: schema.settings.confirm,
      answers: clean,
      submissionId: submission.id,
      score: submission.score,
      maxScore: submission.maxScore,
    });
  }

  const left = limit ? Math.max(0, limit - previous - 1) : null;
  // The meeting link is handed over once the guest is attending (it may be hidden on the page until then).
  const meetingUrl = reply === RSVP_YES && event?.online?.url && event.mode !== 'in_person' ? event.online.url : null;
  const res = NextResponse.json(
    { id: submission.id, result: schema.settings.showScore ? result : null, remaining: left, respondentId, reply, meetingUrl, meetingDetails: meetingUrl ? event?.online?.details ?? null : null, updated: !!earlier },
    { status: earlier ? 200 : 201 },
  );
  if (!fromCookie) rememberRespondent(res, respondentId, (req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')) === 'https');
  return res;
}

/** Bulk delete: { ids: string[] } */
export async function DELETE(req: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  if (!canEditForm(me, params.id)) return forbidden();
  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === 'string') : [];
  if (!ids.length) return NextResponse.json({ error: 'No ids provided' }, { status: 400 });
  // Into the Trash (Settings → Trash) for 30 days; attached files stay until they leave the Trash.
  const count = await trashSubmissions(params.id, ids, me);
  return NextResponse.json({ deleted: count });
}

/** Whether an earlier reply already held this same answer (a guest re-sending their own email isn't a duplicate). */
function safeEqual(data: string, key: string, value: unknown) {
  try {
    return JSON.stringify((JSON.parse(data) as Record<string, unknown>)[key]) === JSON.stringify(value);
  } catch {
    return false;
  }
}
