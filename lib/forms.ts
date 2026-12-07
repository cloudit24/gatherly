import type { Form, Submission } from '@prisma/client';
import { publicEvent, sanitizeEvent } from './calendar';
import { sanitizeDesign } from './design';
import { sanitizePage } from './page-layout';
import { DEFAULT_SETTINGS } from './fields';
import { isFormLayout } from './form-layout';
import { isAccent } from './theme';
import type { Answers, FormBranding, FormDTO, FormLayout, FormSchema, FormStatus, SubmissionDTO } from './types';
import { safeImageUrl } from './uploads';
import { safeJson } from './utils';

export function parseSchema(raw: string): FormSchema {
  const parsed = safeJson<Partial<FormSchema>>(raw, {});
  return {
    fields: Array.isArray(parsed.fields) ? parsed.fields : [],
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    translations: parsed.translations && typeof parsed.translations === 'object' ? parsed.translations : undefined,
    event: parsed.event && typeof parsed.event === 'object' ? parsed.event : undefined,
  };
}

export function toFormDTO(form: Form): FormDTO {
  return {
    id: form.id,
    title: form.title,
    description: form.description,
    category: form.category,
    tags: safeJson<string[]>(form.tags, []),
    status: (form.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT') as FormStatus,
    schema: parseSchema(form.schema),
    slug: form.slug,
    port: form.port,
    customDomain: form.customDomain,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

export function toSubmissionDTO(s: Submission): SubmissionDTO {
  return {
    id: s.id,
    data: safeJson<Answers>(s.data, {}),
    score: s.score,
    maxScore: s.maxScore,
    language: s.language,
    guestId: s.guestId,
    createdAt: s.createdAt.toISOString(),
  };
}

export function normalizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const t of input) {
    if (typeof t !== 'string') continue;
    const tag = t.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 32);
    if (tag) seen.add(tag);
  }
  return [...seen].slice(0, 12);
}

/** Strips anything unexpected from per-form branding before it is stored. */
export function sanitizeBranding(b: unknown): FormBranding | undefined {
  if (!b || typeof b !== 'object') return undefined;
  const v = b as Record<string, unknown>;
  const out: FormBranding = {
    logoUrl: safeImageUrl(v.logoUrl) || undefined,
    coverUrl: safeImageUrl(v.coverUrl) || undefined,
    logoAlign: v.logoAlign === 'center' ? 'center' : 'left',
    logoPlacement: v.logoPlacement === 'inline' ? 'inline' : 'above',
    logoSize: v.logoSize === 'sm' || v.logoSize === 'lg' ? v.logoSize : 'md',
    hideTitle: v.hideTitle === true,
    accent: isAccent(v.accent) ? v.accent : undefined,
  };
  const customized = out.logoUrl || out.coverUrl || out.accent || out.hideTitle || out.logoAlign === 'center';
  return customized ? out : undefined;
}

/** Form look: only the known layouts are stored; classic (the default) is stored as nothing. */
export function sanitizeLayout(v: unknown): FormLayout | undefined {
  return isFormLayout(v) && v !== 'classic' ? v : undefined;
}

/** The schema as respondents may see it: who gets alerted and confirmation settings stay on the server. */
export function publicSchema(schema: FormSchema): FormSchema {
  const { alerts: _a, alertWhen: _w, alertDelivery: _d, confirm: _c, ...settings } = schema.settings;
  // A meeting link kept private until the guest replies "Attending" never reaches the page.
  return { ...schema, settings, event: publicEvent(schema.event) };
}

/** Minimal structural check for schemas coming from the client. */
export function isValidSchema(s: unknown): s is FormSchema {
  if (!s || typeof s !== 'object') return false;
  const schema = s as FormSchema;
  return (
    Array.isArray(schema.fields) &&
    schema.fields.every((f) => f && typeof f.id === 'string' && typeof f.type === 'string' && typeof f.label === 'string') &&
    typeof schema.settings === 'object'
  );
}

/** Cleans the invitation parts of a schema from the client: event details, card design and RSVP field settings. */
export function sanitizeInvitation(schema: FormSchema): FormSchema {
  const event = sanitizeEvent(schema.event);
  const design = sanitizeDesign(schema.settings?.design, safeImageUrl);
  const page = event ? sanitizePage(schema.settings?.page, safeImageUrl) : undefined;
  const ids = new Set(schema.fields.map((f) => f.id));
  const fields = schema.fields.map((f) => {
    // A condition may only point at another existing question.
    const cond = f.showWhen && typeof f.showWhen === 'object' && ids.has(f.showWhen.fieldId) && f.showWhen.fieldId !== f.id && Array.isArray(f.showWhen.values)
      ? { fieldId: f.showWhen.fieldId, values: f.showWhen.values.filter((v) => typeof v === 'string').slice(0, 20) }
      : undefined;
    const prefill = f.prefill === 'name' || f.prefill === 'email' || f.prefill === 'phone' ? f.prefill : undefined;
    return { ...f, showWhen: cond?.values.length ? cond : undefined, prefill };
  });
  return { ...schema, fields, event, settings: { ...schema.settings, design, page } };
}
