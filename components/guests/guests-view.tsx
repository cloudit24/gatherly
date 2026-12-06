'use client';

import { ArrowLeft, Check, ChevronRight, ClipboardPaste, Copy, Download, ExternalLink, Inbox, Mail, MoreHorizontal, Pencil, RefreshCw, Search, Send, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-context';
import { useI18n } from '@/components/i18n';
import { useToast } from '@/components/toast';
import { AppFooter } from '@/components/app-footer';
import { AppHeader } from '@/components/app-header';
import { WhatsAppIcon } from '@/components/settings/whatsapp-card';
import { Button, buttonClass, ConfirmDialog, Dropdown, EmptyState, Metric, Modal, Segmented, StatusBadge } from '@/components/ui';
import { csvTable, downloadCsv } from '@/lib/answers';
import type { GuestDTO, GuestStatus } from '@/lib/guests';
import { fmtNumber } from '@/lib/i18n';
import { RSVP_MAYBE, RSVP_NO, RSVP_YES } from '@/lib/rsvp';
import type { FormDTO } from '@/lib/types';
import { cn, timeAgo } from '@/lib/utils';

type Filter = 'all' | 'yes' | 'maybe' | 'no' | 'waiting';
type Channel = 'email' | 'whatsapp';
interface Draft {
  name: string;
  email: string;
  phone: string;
  group: string;
  partyMax: string;
  notes: string;
}
const EMPTY: Draft = { name: '', email: '', phone: '', group: '', partyMax: '', notes: '' };

const STATUS_LABEL: Record<GuestStatus, string> = {
  yes: 'Coming',
  maybe: 'Maybe',
  no: 'Can’t come',
  opened: 'Opened, no reply',
  pending: 'Not opened yet',
};
const STATUS_TONE: Record<GuestStatus, string> = {
  yes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  maybe: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  no: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  opened: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  pending: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

async function api<T>(url: string, method: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: data as T } : { ok: false, error: (data as { error?: string }).error || `Error ${res.status}` };
  } catch {
    return { ok: false, error: 'Network error. Check your connection and try again.' };
  }
}

/**
 * The guest list of one invitation: who is invited, who opened their personal link, who replied and
 * how many people they bring. Hosts add guests one by one or paste a list, copy each guest's link or
 * send it from this server's own email or WhatsApp.
 */
export function GuestsView({ form, initial, canManage, channels }: { form: FormDTO; initial: GuestDTO[]; canManage: boolean; channels: Record<Channel, boolean> }) {
  const { t, locale } = useI18n();
  const { app } = useApp();
  const toast = useToast();
  const [guests, setGuests] = useState(initial);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [removing, setRemoving] = useState<GuestDTO | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => setOrigin((app.publicUrl || window.location.origin).replace(/\/$/, '')), [app.publicUrl]);
  const linkFor = (g: GuestDTO) => `${origin}/f/${form.slug || form.id}?g=${encodeURIComponent(g.token)}`;

  const counts = useMemo(() => {
    const c = { yes: 0, maybe: 0, no: 0, waiting: 0, people: 0, opened: 0, invited: 0 };
    for (const g of guests) {
      if (g.status === RSVP_YES) {
        c.yes++;
        c.people += g.party;
      } else if (g.status === RSVP_MAYBE) c.maybe++;
      else if (g.status === RSVP_NO) c.no++;
      else c.waiting++;
      if (g.openedAt) c.opened++;
      if (g.invitedAt) c.invited++;
    }
    return c;
  }, [guests]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests.filter((g) => {
      if (filter === 'waiting' ? g.status !== 'pending' && g.status !== 'opened' : filter !== 'all' && g.status !== filter) return false;
      return !q || [g.name, g.email, g.phone, g.group, g.notes].some((v) => v.toLowerCase().includes(q));
    });
  }, [guests, query, filter]);

  const allShownSelected = shown.length > 0 && shown.every((g) => selected.has(g.id));
  const toggleAll = () => setSelected(allShownSelected ? new Set() : new Set(shown.map((g) => g.id)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const replace = (g: GuestDTO) => setGuests((list) => list.map((x) => (x.id === g.id ? g : x)));

  async function reload() {
    setBusy('reload');
    const r = await api<{ guests: GuestDTO[] }>(`/api/forms/${form.id}/guests`, 'GET');
    setBusy(null);
    if (r.ok) {
      setGuests(r.data.guests);
      setLoadError(null);
    } else setLoadError(r.error);
  }

  async function save() {
    if (!editing) return;
    const d = editing.draft;
    const guest = { ...d, partyMax: d.partyMax ? Number(d.partyMax) : null };
    setBusy('save');
    const r = editing.id
      ? await api<{ guest: GuestDTO }>(`/api/forms/${form.id}/guests/${editing.id}`, 'PATCH', { guest })
      : await api<{ guests: GuestDTO[] }>(`/api/forms/${form.id}/guests`, 'POST', { guest });
    setBusy(null);
    if (!r.ok) return toast(t(r.error), 'error');
    if ('guest' in r.data) replace(r.data.guest);
    else setGuests(r.data.guests);
    toast(editing.id ? t('Guest updated') : t('Guest added'));
    setEditing(null);
  }

  async function importList() {
    setBusy('paste');
    const r = await api<{ added: number; errors: string[]; guests: GuestDTO[] }>(`/api/forms/${form.id}/guests`, 'POST', { paste: pasteText });
    setBusy(null);
    if (!r.ok) return toast(t(r.error), 'error');
    setGuests(r.data.guests);
    setPasting(false);
    setPasteText('');
    toast(r.data.errors.length ? t('Added {n} guests. {m} lines skipped: {first}', { n: r.data.added, m: r.data.errors.length, first: r.data.errors[0] }) : t('Added {n} guests', { n: r.data.added }), r.data.errors.length ? 'info' : 'success');
  }

  async function copyLink(g: GuestDTO) {
    try {
      await navigator.clipboard.writeText(linkFor(g));
      toast(t('Link for {name} copied', { name: g.name }));
    } catch {
      toast(t('Couldn’t copy. Select the link and copy it by hand.'), 'error');
    }
  }

  async function patchGuest(g: GuestDTO, body: Record<string, unknown>, done: string) {
    setBusy(g.id);
    const r = await api<{ guest: GuestDTO }>(`/api/forms/${form.id}/guests/${g.id}`, 'PATCH', body);
    setBusy(null);
    if (!r.ok) return toast(t(r.error), 'error');
    replace(r.data.guest);
    toast(done);
  }

  async function remove() {
    if (!removing) return;
    setBusy('remove');
    const r = await api(`/api/forms/${form.id}/guests/${removing.id}`, 'DELETE');
    setBusy(null);
    if (!r.ok) return toast(t(r.error), 'error');
    setGuests((list) => list.filter((g) => g.id !== removing.id));
    setSelected((s) => {
      const n = new Set(s);
      n.delete(removing.id);
      return n;
    });
    toast(t('{name} removed from the list', { name: removing.name }));
    setRemoving(null);
  }

  async function send(channel: Channel) {
    const ids = [...selected];
    setBusy('send');
    const r = await api<{ sent: number; skipped: number; failed: number; errors: string[] }>(`/api/forms/${form.id}/guests/send`, 'POST', { ids, channel });
    setBusy(null);
    if (!r.ok) return toast(t(r.error), 'error');
    const { sent, skipped, failed, errors } = r.data;
    const parts = [t('Sent to {n}', { n: sent })];
    if (skipped) parts.push(channel === 'email' ? t('{n} have no email address', { n: skipped }) : t('{n} have no phone number', { n: skipped }));
    if (failed) parts.push(t('{n} failed: {first}', { n: failed, first: errors[0] }));
    toast(parts.join('. '), failed ? 'error' : 'success');
    reload();
  }

  function exportCSV() {
    const rows = shown.map((g) => [g.name, g.email, g.phone, g.group, t(STATUS_LABEL[g.status]), g.party ? String(g.party) : '', g.partyMax ? String(g.partyMax) : '', g.invitedAt ?? '', g.openedAt ?? '', g.respondedAt ?? '', linkFor(g), g.notes]);
    const head = ['Name', 'Email', 'Phone', 'Group', 'Status', 'People coming', 'Party limit', 'Invited', 'Opened', 'Replied', 'Personal link', 'Notes'].map((h) => t(h));
    downloadCsv(csvTable([head, ...rows]), form.title, 'guests');
    toast(t('Exported {n} guests', { n: shown.length }));
  }

  const set = (k: keyof Draft, v: string) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, [k]: v } } : e));
  const openEdit = (g?: GuestDTO) =>
    setEditing(g ? { id: g.id, draft: { name: g.name, email: g.email, phone: g.phone, group: g.group, partyMax: g.partyMax ? String(g.partyMax) : '', notes: g.notes } } : { id: null, draft: EMPTY });

  const addButtons = canManage && (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="primary" onClick={() => openEdit()}>
        <UserPlus className="h-4 w-4" /> {t('Add a guest')}
      </Button>
      <Button onClick={() => setPasting(true)}>
        <ClipboardPaste className="h-4 w-4" /> {t('Paste a list')}
      </Button>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader>
        <Link href={`/forms/${form.id}/submissions`} className={buttonClass('ghost', 'sm')}>
          <Inbox className="h-4 w-4" /> <span className="hidden sm:inline">{t('Replies')}</span>
        </Link>
        {canManage && (
          <Link href={`/forms/${form.id}/edit`} className={buttonClass('secondary', 'sm')}>
            <Pencil className="h-4 w-4" /> <span className="hidden sm:inline">{t('Edit invitation')}</span>
          </Link>
        )}
      </AppHeader>

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        <nav className="mb-4 flex min-w-0 items-center gap-2 text-sm text-slate-600">
          <Link href="/" className={buttonClass('secondary', 'sm')}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('Dashboard')}
          </Link>
          <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
          <span className="truncate font-medium text-slate-800">{form.title}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {t('Guests')} <StatusBadge status={form.status} />
          </h1>
          {form.status !== 'ACTIVE' && <p className="text-sm text-slate-600">{t('Publish the invitation before you send links: draft invitations don’t accept replies.')}</p>}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Metric label={t('On the list')} value={fmtNumber(guests.length, locale)} />
          <Metric label={t('People coming')} value={fmtNumber(counts.people, locale)} />
          <Metric label={t('Coming')} value={fmtNumber(counts.yes, locale)} />
          <Metric label={t('Maybe')} value={fmtNumber(counts.maybe, locale)} />
          <Metric label={t('Can’t come')} value={fmtNumber(counts.no, locale)} />
          <Metric label={t('No reply yet')} value={fmtNumber(counts.waiting, locale)} />
        </div>

        {loadError && (
          <div role="alert" className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {t('Couldn’t load the guest list: {error}', { error: t(loadError) })}
            <Button size="xs" onClick={reload} loading={busy === 'reload'}>
              {t('Try again')}
            </Button>
          </div>
        )}

        {guests.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={<Users />}
              title={t('No guests yet')}
              description={t('Add the people you’re inviting. Each guest gets a personal link, so you can see who opened it and who replied, and their name is filled in for them.')}
              action={addButtons || undefined}
            />
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-center gap-2">
              <div className="scrollbar-thin max-w-full overflow-x-auto">
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: t('All'), count: guests.length },
                  { value: 'yes', label: t('Coming'), count: counts.yes },
                  { value: 'maybe', label: t('Maybe'), count: counts.maybe },
                  { value: 'no', label: t('Can’t come'), count: counts.no },
                  { value: 'waiting', label: t('No reply'), count: counts.waiting },
                ]}
              />
              </div>
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search guests…')} aria-label={t('Search guests…')} className="input h-9 ps-9" />
              </div>
              <Button onClick={reload} loading={busy === 'reload'} aria-label={t('Refresh')} title={t('Refresh')}>
                {busy !== 'reload' && <RefreshCw className="h-4 w-4" />}
              </Button>
              <Button onClick={exportCSV} disabled={!shown.length}>
                <Download className="h-4 w-4" /> {t('Export CSV')}
              </Button>
              {canManage && (
                <>
                  <Button onClick={() => setPasting(true)}>
                    <ClipboardPaste className="h-4 w-4" /> {t('Paste a list')}
                  </Button>
                  <Button variant="primary" onClick={() => openEdit()}>
                    <UserPlus className="h-4 w-4" /> {t('Add a guest')}
                  </Button>
                </>
              )}
            </div>

            {canManage && selected.size > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm text-brand-900">
                <span className="font-medium">{t('{n} selected', { n: selected.size })}</span>
                <span className="ms-auto" />
                {channels.email || channels.whatsapp ? (
                  <>
                    {channels.email && (
                      <Button size="xs" onClick={() => send('email')} loading={busy === 'send'} disabled={form.status !== 'ACTIVE'}>
                        <Mail className="h-3.5 w-3.5" /> {t('Email their links')}
                      </Button>
                    )}
                    {channels.whatsapp && (
                      <Button size="xs" onClick={() => send('whatsapp')} loading={busy === 'send'} disabled={form.status !== 'ACTIVE'}>
                        <WhatsAppIcon className="h-3.5 w-3.5" /> {t('WhatsApp their links')}
                      </Button>
                    )}
                  </>
                ) : (
                  <span className="text-brand-900">{t('To send links from here, set up email or WhatsApp in Settings. You can always copy each link.')}</span>
                )}
                <Button size="xs" variant="ghost" onClick={() => setSelected(new Set())}>
                  {t('Clear')}
                </Button>
              </div>
            )}

            {shown.length === 0 ? (
              <p className="mt-10 text-center text-sm text-slate-600">{t('No guests match.')}</p>
            ) : (
              <div className="card mt-4 overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="border-b border-slate-200 text-start text-xs text-slate-600">
                    <tr>
                      {canManage && (
                        <th className="w-10 px-4 py-2.5">
                          <input type="checkbox" checked={allShownSelected} onChange={toggleAll} aria-label={t('Select all')} className="h-4 w-4 accent-brand-600" />
                        </th>
                      )}
                      <th className="px-3 py-2.5 text-start font-medium">{t('Guest')}</th>
                      <th className="px-3 py-2.5 text-start font-medium">{t('Contact')}</th>
                      <th className="px-3 py-2.5 text-start font-medium">{t('Reply')}</th>
                      <th className="px-3 py-2.5 text-end font-medium">{t('People')}</th>
                      <th className="px-3 py-2.5 text-start font-medium">{t('Invited')}</th>
                      <th className="w-28 px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shown.map((g) => (
                      <tr key={g.id} className={cn('align-top', selected.has(g.id) && 'bg-brand-50/50')}>
                        {canManage && (
                          <td className="px-4 py-3">
                            <input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)} aria-label={t('Select {name}', { name: g.name })} className="h-4 w-4 accent-brand-600" />
                          </td>
                        )}
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900">{g.name}</div>
                          {g.group && <div className="text-xs text-slate-600">{g.group}</div>}
                          {g.notes && <div className="mt-0.5 max-w-xs truncate text-xs text-slate-600">{g.notes}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          {g.email && <div className="truncate">{g.email}</div>}
                          {g.phone && <div className="tabular-nums">{g.phone}</div>}
                          {!g.email && !g.phone && <span className="text-slate-500">—</span>}
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', STATUS_TONE[g.status])}>{t(STATUS_LABEL[g.status])}</span>
                          {g.respondedAt && <div className="mt-1 text-xs text-slate-600">{timeAgo(g.respondedAt, t)}</div>}
                        </td>
                        <td className="px-3 py-3 text-end tabular-nums text-slate-800">
                          {g.status === RSVP_YES || g.status === RSVP_MAYBE ? g.party : '—'}
                          {g.partyMax && <div className="text-xs text-slate-600">{t('up to {n}', { n: g.partyMax })}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-700">{g.invitedAt ? timeAgo(g.invitedAt, t) : <span className="text-slate-500">{t('Not yet')}</span>}</td>
                        <td className="px-3 py-3">
                          <div className="flex justify-end gap-1">
                            <Button size="xs" onClick={() => copyLink(g)} disabled={!origin}>
                              <Copy className="h-3.5 w-3.5" /> {t('Link')}
                            </Button>
                            <Dropdown
                              trigger={
                                <button type="button" className={buttonClass('ghost', 'xs', 'px-1.5')} aria-label={t('More for {name}', { name: g.name })}>
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                              }
                              items={[
                                { label: t('Open their invitation'), icon: <ExternalLink className="h-4 w-4" />, onClick: () => window.open(linkFor(g), '_blank', 'noopener') },
                                ...(canManage
                                  ? [
                                      { label: t('Edit'), icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(g) },
                                      g.invitedAt
                                        ? { label: t('Mark as not sent'), icon: <Send className="h-4 w-4" />, onClick: () => patchGuest(g, { invited: false }, t('Marked as not sent')) }
                                        : { label: t('Mark as sent'), icon: <Check className="h-4 w-4" />, onClick: () => patchGuest(g, { invited: true }, t('Marked as sent')) },
                                      { label: t('New link (old one stops working)'), icon: <RefreshCw className="h-4 w-4" />, onClick: () => patchGuest(g, { newLink: true }, t('New link made for {name}', { name: g.name })) },
                                      { label: t('Remove'), icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => setRemoving(g) },
                                    ]
                                  : []),
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-slate-600">
              {t('{opened} of {n} opened their link. {invited} marked as sent.', { opened: counts.opened, n: guests.length, invited: counts.invited })}
            </p>
          </>
        )}
      </main>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? t('Edit guest') : t('Add a guest')}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>{t('Cancel')}</Button>
            <Button variant="primary" onClick={save} loading={busy === 'save'} disabled={!editing?.draft.name.trim()}>
              {editing?.id ? t('Save') : t('Add guest')}
            </Button>
          </>
        }
      >
        {editing && (
          <form
            className="grid gap-4 px-6 py-5 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label={t('Name')} className="sm:col-span-2">
              <input className="input" value={editing.draft.name} onChange={(e) => set('name', e.target.value)} placeholder={t('e.g. The Rahman family')} autoFocus required />
            </Field>
            <Field label={t('Email')} hint={t('Optional')}>
              <input className="input" type="email" value={editing.draft.email} onChange={(e) => set('email', e.target.value)} />
            </Field>
            <Field label={t('Phone')} hint={t('Optional')}>
              <input className="input" type="tel" value={editing.draft.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
            <Field label={t('Group')} hint={t('e.g. Family, Work')}>
              <input className="input" value={editing.draft.group} onChange={(e) => set('group', e.target.value)} />
            </Field>
            <Field label={t('People on this invitation')} hint={t('Blank uses the invitation’s limit')}>
              <input className="input" type="number" min={1} max={50} value={editing.draft.partyMax} onChange={(e) => set('partyMax', e.target.value)} />
            </Field>
            <Field label={t('Notes')} hint={t('Only you see these')} className="sm:col-span-2">
              <textarea className="input min-h-[72px] py-2" value={editing.draft.notes} onChange={(e) => set('notes', e.target.value)} />
            </Field>
            <button type="submit" hidden />
          </form>
        )}
      </Modal>

      <Modal
        open={pasting}
        onClose={() => setPasting(false)}
        title={t('Paste a guest list')}
        description={t('One guest per line: name, then email, phone, group or number of people in any order. Copy straight from a spreadsheet.')}
        footer={
          <>
            <Button onClick={() => setPasting(false)}>{t('Cancel')}</Button>
            <Button variant="primary" onClick={importList} loading={busy === 'paste'} disabled={!pasteText.trim()}>
              {t('Add guests')}
            </Button>
          </>
        }
      >
        <div className="px-6 py-5">
          <textarea
            className="input min-h-[220px] py-2 font-mono text-sm"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            aria-label={t('Guest list')}
            placeholder={'Name, email, phone, group, people\nAisha Khan, aisha@example.com, Family, 2'}
            autoFocus
          />
          <p className="mt-2 text-xs text-slate-600">{t('{n} lines', { n: pasteText.split(/\r?\n/).filter((l) => l.trim()).length })}</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={busy === 'remove'}
        title={t('Remove {name}?', { name: removing?.name ?? '' })}
        description={t('Their personal link stops working. A reply they already sent stays in the replies.')}
        confirmLabel={t('Remove')}
      />
      <AppFooter />
    </div>
  );
}

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 flex items-baseline justify-between gap-2 text-sm font-medium text-slate-800">
        {label}
        {hint && <span className="text-xs font-normal text-slate-600">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
