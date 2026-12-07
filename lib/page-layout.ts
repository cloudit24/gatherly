/**
 * The invitation page as a grid, like Bootstrap: rows of up to four columns on a 12-column grid, each
 * column a stack of blocks (the card, the details, the reply form, headings, text, pictures, buttons).
 * Stored in schema.settings.page; an invitation without one gets the classic stack, so older
 * invitations look exactly as before. Hosts never write HTML: text is plain, links and pictures are
 * vetted, colours come from the card design.
 */
import { sanitizeTextStyle, TEXT_SIZES, type TextSize, type TextStyle } from './text-style.ts';
import type { EventKind, FormSchema } from './types';

export type RowWidth = 'narrow' | 'standard' | 'wide' | 'full';
export type RowBackground = 'none' | 'paper' | 'accent' | 'sheet' | 'image';
export type Size = 's' | 'm' | 'l';
export type TextAlign = 'start' | 'center';
export type DetailPart = 'when' | 'where' | 'online' | 'host' | 'dress' | 'agenda';
export type BlockType = 'card' | 'details' | 'reply' | 'heading' | 'text' | 'image' | 'button' | 'divider' | 'spacer';

interface BlockBase {
  id: string;
}
export type Block =
  | (BlockBase & { type: 'card' })
  | (BlockBase & { type: 'details'; parts?: DetailPart[] })
  | (BlockBase & { type: 'reply' })
  | (BlockBase & Omit<TextStyle, 'size'> & { type: 'heading'; text: string; size: TextSize; align: TextAlign })
  | (BlockBase & Omit<TextStyle, 'size'> & { type: 'text'; text: string; size: TextSize; align: TextAlign })
  | (BlockBase & { type: 'image'; url: string; alt: string; shape: 'wide' | 'square' | 'tall' | 'natural' })
  | (BlockBase & { type: 'button'; label: string; url: string; style: 'primary' | 'outline'; align: TextAlign })
  | (BlockBase & { type: 'divider' })
  | (BlockBase & { type: 'spacer'; size: Size });

export interface Column {
  id: string;
  /** Share of the 12-column grid on wide screens; every column is full width on phones. */
  span: number;
  /** Stays in view while the rest of the row scrolls (wide screens only). */
  sticky?: boolean;
  blocks: Block[];
}

export interface Row {
  id: string;
  width: RowWidth;
  background: RowBackground;
  /** Picture behind the row when background is 'image' (/api/uploads/… or https). */
  imageUrl?: string;
  padding: Size;
  /** Lines the columns up at the top or the middle. */
  valign: 'start' | 'center';
  columns: Column[];
}

export interface PageLayout {
  rows: Row[];
}

export const ROW_WIDTHS: RowWidth[] = ['narrow', 'standard', 'wide', 'full'];
export const ROW_BACKGROUNDS: RowBackground[] = ['none', 'paper', 'sheet', 'accent', 'image'];
export const SIZES: Size[] = ['s', 'm', 'l'];
export const DETAIL_PARTS: DetailPart[] = ['when', 'where', 'online', 'host', 'dress', 'agenda'];
export const BLOCK_TYPES: BlockType[] = ['card', 'details', 'reply', 'heading', 'text', 'image', 'button', 'divider', 'spacer'];
/** Column splits offered when adding a row (spans out of 12). */
export const COLUMN_SPLITS: number[][] = [[12], [6, 6], [4, 8], [8, 4], [4, 4, 4], [3, 3, 3, 3]];

export const LIMITS = { rows: 30, columns: 4, blocks: 20, heading: 200, text: 2000, label: 60, alt: 200 } as const;

/* --------------------------------- building --------------------------------- */

let seq = 0;
/** A short id; the builder passes lib/utils uid() instead where it has one. */
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export function newBlock(type: BlockType, id = newId('b')): Block {
  switch (type) {
    case 'heading':
      return { id, type, text: '', size: 'm', align: 'start' };
    case 'text':
      return { id, type, text: '', size: 'm', align: 'start' };
    case 'image':
      return { id, type, url: '', alt: '', shape: 'wide' };
    case 'button':
      return { id, type, label: '', url: '', style: 'primary', align: 'start' };
    case 'spacer':
      return { id, type, size: 'm' };
    case 'details':
      return { id, type };
    default:
      return { id, type } as Block;
  }
}

export function newRow(spans: number[], id = newId('r')): Row {
  return { id, width: 'standard', background: 'none', padding: 'm', valign: 'start', columns: spans.map((span, i) => ({ id: `${id}c${i}`, span, blocks: [] })) };
}

/* --------------------------------- starters --------------------------------- */

export type StarterId = 'classic' | 'side' | 'hero' | 'split' | 'magazine' | 'letter';

export interface StarterDef {
  id: StarterId;
  name: string;
  note: string;
}

export const STARTERS: StarterDef[] = [
  { id: 'classic', name: 'Classic', note: 'Card, details and reply in one column' },
  { id: 'side', name: 'Side by side', note: 'The card beside the details and reply' },
  { id: 'hero', name: 'Hero banner', note: 'The card on a full-width band, then two columns' },
  { id: 'split', name: 'Split screen', note: 'The card stays on the left while the page scrolls' },
  { id: 'magazine', name: 'Magazine', note: 'A banner, three columns of details, then the reply' },
  { id: 'letter', name: 'Letter', note: 'A narrow page with room for your own note' },
];

const row = (id: string, p: Partial<Row>, columns: Array<[number, Block[], boolean?]>): Row => ({
  id,
  width: 'standard',
  background: 'none',
  padding: 'm',
  valign: 'start',
  ...p,
  columns: columns.map(([span, blocks, sticky], i) => ({ id: `${id}c${i}`, span, blocks, ...(sticky ? { sticky } : {}) })),
});
const card: Block = { id: 'card', type: 'card' };
const details: Block = { id: 'details', type: 'details' };
const reply: Block = { id: 'reply', type: 'reply' };

/** A fresh copy of a starter layout (the builder edits it in place of the old page). */
export function starterPage(id: StarterId): PageLayout {
  return structuredClone(buildStarter(id));
}

function buildStarter(id: StarterId): PageLayout {
  switch (id) {
    case 'side':
      return { rows: [row('r1', { width: 'wide', padding: 'l' }, [[6, [card], true], [6, [details, reply]]])] };
    case 'hero':
      return {
        rows: [
          row('r1', { width: 'full', background: 'accent', padding: 'l', valign: 'center' }, [[12, [card]]]),
          row('r2', { width: 'wide' }, [[6, [details]], [6, [reply]]]),
        ],
      };
    case 'split':
      return { rows: [row('r1', { width: 'full', background: 'paper', padding: 'l' }, [[6, [card], true], [6, [details, reply]]])] };
    case 'magazine':
      return {
        rows: [
          row('r1', { width: 'full', background: 'accent', padding: 'l', valign: 'center' }, [[12, [card]]]),
          row('r2', { width: 'wide' }, [
            [4, [{ id: 'd1', type: 'details', parts: ['when'] }]],
            [4, [{ id: 'd2', type: 'details', parts: ['where', 'online'] }]],
            [4, [{ id: 'd3', type: 'details', parts: ['host', 'dress', 'agenda'] }]],
          ]),
          row('r3', { width: 'standard' }, [[12, [reply]]]),
        ],
      };
    case 'letter':
      return {
        rows: [
          row('r1', { width: 'narrow', background: 'paper', padding: 'l' }, [
            [12, [card, { id: 'note', type: 'text', text: '', size: 'l', align: 'start' }, { id: 'rule', type: 'divider' }, details, reply]],
          ]),
        ],
      };
    case 'classic':
    default:
      return { rows: [row('r1', { width: 'narrow' }, [[12, [card, details, reply]]])] };
  }
}

/** The starter each kind of event begins with, so templates differ in layout as well as colour. */
export const STARTER_FOR_KIND: Record<EventKind, StarterId> = {
  wedding: 'hero',
  birthday: 'magazine',
  party: 'side',
  meeting: 'split',
  conference: 'magazine',
  other: 'classic',
};

/** The page to draw: the saved one, or the classic stack for invitations made before layouts existed. */
export function pageFor(schema: Pick<FormSchema, 'settings'>): PageLayout {
  return schema.settings.page?.rows?.length ? schema.settings.page : starterPage('classic');
}

/** Every block in page order. */
export const allBlocks = (p: PageLayout) => p.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks));

/* -------------------------------- sanitising -------------------------------- */

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
/** Links a guest may follow: web pages, email and phone. Everything else (javascript:, data:) is dropped. */
export function safeLink(v: unknown): string {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (s.length > 1000 || /[\s"'<>]/.test(s)) return '';
  return /^(https?:\/\/|mailto:|tel:)/i.test(s) ? s : '';
}

/**
 * Cleans a page from the builder. Unknown values fall back to defaults, text is cut to length, links and
 * pictures are vetted (`safeImage` is lib/uploads safeImageUrl), column spans are fitted into 12, and the
 * page keeps exactly one reply form: extra ones are dropped and a missing one is added at the end.
 */
export function sanitizePage(v: unknown, safeImage: (u: unknown) => string): PageLayout | undefined {
  if (!v || typeof v !== 'object' || !Array.isArray((v as PageLayout).rows)) return undefined;
  const seen = new Set<string>();
  const id = (raw: unknown, p: string) => {
    let s = typeof raw === 'string' && ID_RE.test(raw) ? raw : `${p}${seen.size}`;
    while (seen.has(s)) s = `${s}x`;
    seen.add(s);
    return s;
  };
  let replies = 0;
  let cards = 0;

  const block = (b: unknown): Block | null => {
    if (!b || typeof b !== 'object') return null;
    const o = b as Record<string, unknown>;
    const bid = id(o.id, 'b');
    switch (o.type) {
      case 'card':
        // One card per page: it carries the page's only top-level heading.
        return cards++ ? null : { id: bid, type: 'card' };
      case 'reply':
        return replies++ ? null : { id: bid, type: 'reply' };
      case 'details': {
        const parts = Array.isArray(o.parts) ? DETAIL_PARTS.filter((p) => (o.parts as unknown[]).includes(p)) : undefined;
        return parts?.length ? { id: bid, type: 'details', parts } : { id: bid, type: 'details' };
      }
      case 'heading':
      case 'text':
        return { id: bid, type: o.type, text: str(o.text, o.type === 'heading' ? LIMITS.heading : LIMITS.text), ...sanitizeTextStyle(o), size: pick(o.size, TEXT_SIZES, 'm'), align: pick(o.align, ['start', 'center'] as const, 'start') };
      case 'image':
        return { id: bid, type: 'image', url: safeImage(o.url), alt: str(o.alt, LIMITS.alt), shape: pick(o.shape, ['wide', 'square', 'tall', 'natural'] as const, 'wide') };
      case 'button':
        return { id: bid, type: 'button', label: str(o.label, LIMITS.label), url: safeLink(o.url), style: pick(o.style, ['primary', 'outline'] as const, 'primary'), align: pick(o.align, ['start', 'center'] as const, 'start') };
      case 'divider':
        return { id: bid, type: 'divider' };
      case 'spacer':
        return { id: bid, type: 'spacer', size: pick(o.size, SIZES, 'm') };
      default:
        return null;
    }
  };

  const rows: Row[] = [];
  for (const r of (v as { rows: unknown[] }).rows.slice(0, LIMITS.rows)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const cols = Array.isArray(o.columns) ? o.columns.slice(0, LIMITS.columns) : [];
    if (!cols.length) continue;
    let spans = cols.map((c) => {
      const n = Math.round(Number((c as Column)?.span));
      return Number.isFinite(n) ? Math.min(12, Math.max(1, n)) : 12;
    });
    // Columns that don't fit on one 12-column line share it equally instead.
    if (spans.reduce((a, b) => a + b, 0) > 12) spans = spans.map(() => Math.floor(12 / spans.length));
    const rid = id(o.id, 'r');
    const background = pick(o.background, ROW_BACKGROUNDS, 'none');
    const imageUrl = background === 'image' ? safeImage(o.imageUrl) : '';
    rows.push({
      id: rid,
      width: pick(o.width, ROW_WIDTHS, 'standard'),
      background: background === 'image' && !imageUrl ? 'none' : background,
      ...(imageUrl ? { imageUrl } : {}),
      padding: pick(o.padding, SIZES, 'm'),
      valign: pick(o.valign, ['start', 'center'] as const, 'start'),
      columns: cols.map((c, i) => {
        const co = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
        const blocks = (Array.isArray(co.blocks) ? co.blocks.slice(0, LIMITS.blocks) : []).map(block).filter((b): b is Block => !!b);
        return { id: id(co.id, `${rid}c`), span: spans[i], ...(co.sticky === true ? { sticky: true } : {}), blocks };
      }),
    });
  }
  if (!replies) rows.push({ id: id('reply-row', 'r'), width: 'standard', background: 'none', padding: 'm', valign: 'start', columns: [{ id: id('reply-col', 'c'), span: 12, blocks: [{ id: id('reply', 'b'), type: 'reply' }] }] });
  return { rows };
}
