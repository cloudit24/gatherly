import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuestsView } from '@/components/guests/guests-view';
import { canEditForm, canViewForm, requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { toFormDTO } from '@/lib/forms';
import { listGuests } from '@/lib/guests';
import { getServerT } from '@/lib/i18n/server';
import { getSettings } from '@/lib/settings';
import { waStatus } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const form = await prisma.form.findUnique({ where: { id: params.id }, select: { title: true } });
  const t = await getServerT();
  return { title: form ? t('Guests · {title}', { title: form.title }) : t('Not found') };
}

export default async function GuestsPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  if (!canViewForm(user, params.id)) notFound();
  const row = await prisma.form.findUnique({ where: { id: params.id } });
  if (!row) notFound();
  const form = toFormDTO(row);
  const settings = await getSettings();
  return (
    <GuestsView
      form={form}
      initial={await listGuests(row.id, form.schema.fields)}
      canManage={canEditForm(user, row.id)}
      channels={{
        email: settings.smtp.enabled && !!settings.smtp.host,
        whatsapp: settings.whatsapp.enabled && waStatus().status === 'on',
      }}
    />
  );
}
