'use client';

import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Copy, Link2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-context';
import { AppFooter } from '@/components/app-footer';
import { AppHeader } from '@/components/app-header';
import { useI18n } from '@/components/i18n';
import { useToast } from '@/components/toast';
import { Button, buttonClass, ConfirmDialog, EmptyState } from '@/components/ui';
import type { EventKind, FormStatus } from '@/lib/types';
import { cn, formatDateTime, intlLocale } from '@/lib/utils';

export interface CalendarItem {
  id: string;
  title: string;
  status: FormStatus;
  kind: EventKind;
  /** First and last day (YYYY-MM-DD) in the event's own time zone. */
  first: string;
  last: string;
  sortKey: string;
  time: string;
  place: string;
  coming: number;
  waiting: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** The weeks (Monday first) covering a month, as YYYY-MM-DD strings. */
function monthGrid(year: number, month: number): string[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const start = Date.UTC(year, month, 1 - lead);
  const days = Math.ceil((lead + new Date(Date.UTC(year, month + 1, 0)).getUTCDate()) / 7) * 7;
  const out: string[][] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start + i * 86_400_000);
    if (i % 7 === 0) out.push([]);
    out[out.length - 1].push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function CalendarView({ items, today, feedSince }: { items: CalendarItem[]; today: string; feedSince: string | null }) {
  const { t, locale } = useI18n();
  const [ym, setYm] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const [localToday, setLocalToday] = useState(today);
  useEffect(() => {
    const d = new Date();
    setLocalToday(ymd(d.getFullYear(), d.getMonth(), d.getDate()));
  }, []);

  const weeks = useMemo(() => monthGrid(ym.y, ym.m), [ym]);
  const monthStart = ymd(ym.y, ym.m, 1);
  const monthEnd = ymd(ym.y, ym.m, new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate());
  const inMonth = items.filter((i) => i.last >= monthStart && i.first <= monthEnd);
  const on = (day: string) => items.filter((i) => i.first <= day && i.last >= day);

  const monthName = new Intl.DateTimeFormat(intlLocale(locale ?? 'en'), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(ym.y, ym.m, 1)));
  const weekday = new Intl.DateTimeFormat(intlLocale(locale ?? 'en'), { weekday: 'short', timeZone: 'UTC' });
  const longDay = new Intl.DateTimeFormat(intlLocale(locale ?? 'en'), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
  const shift = (n: number) => setYm(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }));
  const upcoming = items.filter((i) => i.last >= localToday).slice(0, 1)[0];

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        <nav className="mb-4">
          <Link href="/" className={buttonClass('secondary', 'sm')}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('Dashboard')}
          </Link>
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{t('Calendar')}</h1>
          <div className="ms-auto flex items-center gap-1">
            <Button onClick={() => shift(-1)} aria-label={t('Previous month')}>
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </Button>
            <span className="min-w-[10rem] text-center text-sm font-semibold text-slate-900" aria-live="polite">
              {monthName}
            </span>
            <Button onClick={() => shift(1)} aria-label={t('Next month')}>
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </Button>
            <Button variant="ghost" onClick={() => setYm({ y: Number(localToday.slice(0, 4)), m: Number(localToday.slice(5, 7)) - 1 })}>
              {t('Today')}
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={<CalendarDays />}
              title={t('No invitations with a date yet')}
              description={t('Invitations show up here on the day they happen. Give an invitation a date in the builder.')}
              action={
                <Button href="/" variant="primary">
                  {t('Go to the dashboard')}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Month grid: chips on wide screens, a dot per event on phones (the list below has the details). */}
            <div className="card mt-6 overflow-hidden">
              <div className="grid grid-cols-7 border-b border-slate-200 text-xs text-slate-600">
                {weeks[0].map((d) => (
                  <div key={d} className="px-2 py-2 text-center sm:text-start">
                    {weekday.format(asDate(d))}
                  </div>
                ))}
              </div>
              {weeks.map((w) => (
                <div key={w[0]} className="grid grid-cols-7 border-b border-slate-100 last:border-b-0">
                  {w.map((d) => {
                    const list = on(d);
                    const outside = d < monthStart || d > monthEnd;
                    return (
                      <div key={d} className={cn('min-h-[52px] border-e border-slate-100 p-1 last:border-e-0 sm:min-h-[104px] sm:p-1.5', outside && 'bg-slate-50/60')}>
                        <div
                          className={cn(
                            'mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums',
                            d === localToday ? 'bg-brand-600 font-semibold text-onaccent' : outside ? 'text-slate-400' : 'text-slate-700',
                          )}
                        >
                          {Number(d.slice(8))}
                        </div>
                        <div className="hidden space-y-1 sm:block">
                          {list.slice(0, 3).map((i) => (
                            <Link
                              key={i.id}
                              href={`/forms/${i.id}/guests`}
                              className={cn(
                                'block truncate rounded-md px-1.5 py-0.5 text-xs font-medium transition hover:ring-2 hover:ring-brand-300',
                                i.status === 'ACTIVE' ? 'bg-brand-50 text-brand-900' : 'border border-dashed border-slate-300 text-slate-700',
                              )}
                              title={`${i.title}${i.time ? `, ${i.time}` : ''}`}
                            >
                              {i.first === d && i.time ? `${i.time.split(' – ')[0]} ` : ''}
                              {i.title}
                            </Link>
                          ))}
                          {list.length > 3 && <div className="px-1.5 text-xs text-slate-600">{t('+{n} more', { n: list.length - 3 })}</div>}
                        </div>
                        {list.length > 0 && (
                          <div className="flex flex-wrap gap-0.5 sm:hidden" aria-label={t('{n} invitations', { n: list.length })}>
                            {list.slice(0, 4).map((i) => (
                              <span key={i.id} className={cn('h-1.5 w-1.5 rounded-full', i.status === 'ACTIVE' ? 'bg-brand-600' : 'bg-slate-400')} />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <section aria-labelledby="month-list">
                <h2 id="month-list" className="text-base font-semibold text-slate-900">
                  {t('In {month}', { month: monthName })}
                </h2>
                {inMonth.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-600">
                    {t('Nothing this month.')}
                    {upcoming && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="font-semibold text-brand-700 hover:underline"
                          onClick={() => setYm({ y: Number(upcoming.first.slice(0, 4)), m: Number(upcoming.first.slice(5, 7)) - 1 })}
                        >
                          {t('Next: {title}', { title: upcoming.title })}
                        </button>
                      </>
                    )}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {inMonth.map((i) => (
                      <li key={i.id}>
                        <Link href={`/forms/${i.id}/guests`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 transition hover:bg-slate-50">
                          <span className="w-full shrink-0 text-sm font-semibold tabular-nums text-slate-900 sm:w-28">{longDay.format(asDate(i.first))}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-slate-900">
                              {i.title}
                              {i.status !== 'ACTIVE' && <span className="ms-2 text-xs font-normal text-slate-600">{t('Draft')}</span>}
                            </span>
                            <span className="block text-sm text-slate-600">{[i.time, i.place].filter(Boolean).join(', ')}</span>
                          </span>
                          <span className="text-sm tabular-nums text-slate-800">
                            {t('{n} coming', { n: i.coming })}
                            {i.waiting > 0 && <span className="text-slate-600">{t(', {n} to reply', { n: i.waiting })}</span>}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <FeedPanel since={feedSince} />
            </div>
          </>
        )}
      </main>
      <AppFooter />
    </div>
  );
}

/** The private feed: subscribe once and every invitation (with its headcount) appears in the host's own calendar app. */
function FeedPanel({ since: initial }: { since: string | null }) {
  const { t, locale } = useI18n();
  const { app } = useApp();
  const toast = useToast();
  const [since, setSince] = useState(initial);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  async function make() {
    setBusy(true);
    const res = await fetch('/api/calendar/feed-link', { method: 'POST' }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast(t('Couldn’t make the link. Try again.'), 'error');
    const { token } = (await res.json()) as { token: string };
    setUrl(`${(app.publicUrl || window.location.origin).replace(/\/$/, '')}/api/calendar/feed?token=${token}`);
    setSince(new Date().toISOString());
  }

  async function turnOff() {
    setBusy(true);
    const res = await fetch('/api/calendar/feed-link', { method: 'DELETE' }).catch(() => null);
    setBusy(false);
    setConfirmOff(false);
    if (!res?.ok) return toast(t('Couldn’t turn the feed off. Try again.'), 'error');
    setUrl(null);
    setSince(null);
    toast(t('Calendar feed turned off'));
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast(t('Feed link copied'));
    } catch {
      toast(t('Couldn’t copy. Select the link and copy it by hand.'), 'error');
    }
  }

  return (
    <section aria-labelledby="feed-title" className="card h-fit p-5">
      <h2 id="feed-title" className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Link2 className="h-4 w-4" /> {t('See these in your own calendar')}
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        {t('Subscribe once in Apple Calendar, Google Calendar or Outlook. New invitations and headcounts update there by themselves. The link is private: anyone who has it can see your invitations.')}
      </p>
      {url ? (
        <div className="mt-4">
          <label className="text-sm font-medium text-slate-800" htmlFor="feed-url">
            {t('Your feed link (shown only now)')}
          </label>
          <div className="mt-1 flex gap-2">
            <input id="feed-url" readOnly value={url} className="input h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={copy} aria-label={t('Copy feed link')}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : since ? (
        <p className="mt-4 text-sm text-slate-800">{t('Feed on since {date}. For safety the link is shown only once; make a new one if you lost it.', { date: formatDateTime(since, locale) })}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={since ? 'secondary' : 'primary'} onClick={make} loading={busy}>
          {since && <RefreshCw className="h-4 w-4" />} {since ? t('Make a new link') : t('Make my feed link')}
        </Button>
        {since && (
          <Button variant="ghost" onClick={() => setConfirmOff(true)}>
            {t('Turn off')}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        onConfirm={turnOff}
        loading={busy}
        title={t('Turn off the calendar feed?')}
        description={t('Calendars subscribed to it stop updating and the invitations disappear from them.')}
        confirmLabel={t('Turn off')}
      />
    </section>
  );
}
