'use client';

import { textStyleAttrs } from '@/lib/text-style';
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { useT } from '@/components/i18n';
import { pageFor, type Block, type PageLayout, type Row } from '@/lib/page-layout';
import type { EventDetails, InvitationDesign } from '@/lib/types';
import { hasDetails } from './event-details';
import { InvitationCard } from './invitation-card';
import { DetailsBlock, InvitationProvider, ReplyBlock, type InvitationContext } from './invitation-view';

/** Builder hooks: rows and blocks become selectable, and empty blocks show what they are waiting for. */
export interface PageEditing {
  selected: string | null;
  onSelect: (id: string) => void;
}

interface Props extends InvitationContext {
  description?: string;
  design?: InvitationDesign;
  /** Defaults to the schema's saved page (or the classic stack). */
  page?: PageLayout;
  editing?: PageEditing;
}

/**
 * The invitation page: rows of up to four columns on a 12-column grid (columns stack on phones), each
 * column a stack of blocks. The guest page, the builder canvas and Preview all draw it, so they match.
 */
export function InvitationPageRenderer({ description, design, page, editing, ...ctx }: Props) {
  const layout = page ?? pageFor(ctx.schema);
  return (
    <InvitationProvider {...ctx}>
      <div className="inv-rows">
        {layout.rows.map((row) => (
          <PageRow key={row.id} row={row} editing={editing} card={{ title: ctx.title, description, design, locale: ctx.locale, event: ctx.schema.event }} />
        ))}
      </div>
    </InvitationProvider>
  );
}

type CardProps = { title: string; description?: string; design?: InvitationDesign; locale: string; event?: EventDetails };

/**
 * Click and Enter/Space select a block in the builder; on the guest page there is nothing to select.
 * Rows (`asButton` false) take a click on their background only: they hold the blocks' buttons, and
 * keyboard users pick rows from the list in the panel instead.
 */
function selectable(id: string, editing: PageEditing | undefined, label: string, asButton = true) {
  if (!editing) return {};
  if (!asButton) {
    return {
      'data-selected': editing.selected === id || undefined,
      'data-editable': true,
      'aria-label': label,
      onClick: (e: MouseEvent) => {
        e.stopPropagation();
        editing.onSelect(id);
      },
    } as const;
  }
  const pick = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation();
    editing.onSelect(id);
  };
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': editing.selected === id,
    'data-selected': editing.selected === id || undefined,
    'data-editable': true,
    onClick: pick,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        pick(e);
      }
    },
  } as const;
}

/** False for a block that would draw nothing for guests (an empty text, details the event doesn't have). */
function shows(b: Block, event?: EventDetails): boolean {
  switch (b.type) {
    case 'details':
      return !!event && hasDetails(event, b.parts);
    case 'reply':
      return !!event;
    case 'heading':
    case 'text':
      return !!b.text.trim();
    case 'image':
      return !!b.url;
    case 'button':
      return !!b.url && !!b.label.trim();
    default:
      return true;
  }
}

/**
 * For guests, columns with nothing to show are left out and the rest widen to fill the row (keeping
 * their proportions), so a three-column row whose event has no dress code or programme doesn't keep a hole.
 */
function visibleColumns(row: Row, event: EventDetails | undefined, editing: boolean) {
  if (editing) return row.columns;
  const cols = row.columns.map((c) => ({ ...c, blocks: c.blocks.filter((b) => shows(b, event)) })).filter((c) => c.blocks.length);
  if (cols.length === row.columns.length) return cols;
  const used = cols.reduce((a, c) => a + c.span, 0);
  const full = row.columns.reduce((a, c) => a + c.span, 0);
  let left = full;
  return cols.map((c, i) => {
    const span = i === cols.length - 1 ? left : Math.max(1, Math.round((c.span * full) / used));
    left -= span;
    return { ...c, span };
  });
}

function PageRow({ row, editing, card }: { row: Row; editing?: PageEditing; card: CardProps }) {
  const t = useT();
  const columns = visibleColumns(row, card.event, !!editing);
  if (!columns.length) return null;
  const style = row.background === 'image' && row.imageUrl ? ({ '--inv-row-image': `url("${row.imageUrl}")` } as CSSProperties) : undefined;
  return (
    <section
      className="inv-row"
      data-width={row.width}
      data-bg={row.background}
      data-pad={row.padding}
      data-valign={row.valign}
      style={style}
      {...selectable(row.id, editing, t('Row'), false)}
    >
      <div className="inv-row__grid">
        {columns.map((col) => (
          <div key={col.id} className="inv-col" data-sticky={col.sticky || undefined} style={{ '--span': col.span } as CSSProperties}>
            {col.blocks.map((b) => (
              <PageBlock key={b.id} block={b} editing={editing} card={card} />
            ))}
            {editing && !col.blocks.length && <p className="inv-empty">{t('Empty column')}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

function PageBlock({ block, editing, card }: { block: Block; editing?: PageEditing; card: CardProps }) {
  const t = useT();
  const body = blockBody(block, card, !!editing, t);
  if (!body) return null;
  return (
    <div className="inv-block" data-type={block.type} {...selectable(block.id, editing, t(BLOCK_LABELS[block.type]))}>
      {/* In the builder a block is one thing to pick: the form and links inside it can't take focus or clicks. */}
      {editing ? <div {...({ inert: '' } as object)}>{body}</div> : body}
    </div>
  );
}

export const BLOCK_LABELS: Record<Block['type'], string> = {
  card: 'Invitation card',
  details: 'Details',
  reply: 'Reply form',
  heading: 'Heading',
  text: 'Text',
  image: 'Picture',
  button: 'Button',
  divider: 'Divider',
  spacer: 'Space',
};

function blockBody(b: Block, card: CardProps, editing: boolean, t: (s: string) => string) {
  const hasEvent = !!card.event;
  // An empty block draws nothing for guests; in the builder it says what it is waiting for.
  const waiting = (what: string) => (editing ? <p className="inv-empty">{t(what)}</p> : null);
  switch (b.type) {
    case 'card':
      return <InvitationCard title={card.title} description={card.description} event={card.event} design={card.design} locale={card.locale} />;
    case 'details':
      return hasEvent ? <DetailsBlock parts={b.parts} /> : null;
    case 'reply':
      return hasEvent ? <ReplyBlock /> : null;
    case 'heading':
      if (!b.text.trim()) return waiting('Heading: write it in the panel');
      return (
        <h2 className="inv-heading" {...textStyleAttrs(b)} data-align={b.align}>
          {b.text}
        </h2>
      );
    case 'text':
      if (!b.text.trim()) return waiting('Text: write it in the panel');
      return (
        <p className="inv-text" {...textStyleAttrs(b)} data-align={b.align}>
          {b.text}
        </p>
      );
    case 'image':
      if (!b.url) return waiting('Picture: upload one in the panel');
      return (
        <figure className="inv-figure" data-shape={b.shape}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.url} alt={b.alt} loading="lazy" />
        </figure>
      );
    case 'button':
      if (!b.url || !b.label.trim()) return waiting('Button: add its words and link in the panel');
      return (
        <div className="inv-actions" data-align={b.align}>
          <a className={b.style === 'primary' ? 'inv-btn inv-btn--primary' : 'inv-btn'} href={b.url} target={b.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
            {b.label}
          </a>
        </div>
      );
    case 'divider':
      return <hr className="inv-divider" />;
    case 'spacer':
      return <div className="inv-spacer" data-size={b.size} aria-hidden />;
  }
}
