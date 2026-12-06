import { NextResponse } from 'next/server';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { createFeed, revokeFeed } from '@/lib/calendar-feed';

export const dynamic = 'force-dynamic';

/** Makes a new private feed link for the signed-in user. The secret is returned once. */
export async function POST() {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  return NextResponse.json({ token: await createFeed(me.id) });
}

/** Turns the feed off. */
export async function DELETE() {
  const me = await getCurrentUser();
  if (!me) return unauthorized();
  await revokeFeed(me.id);
  return NextResponse.json({ ok: true });
}
