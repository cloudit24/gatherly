'use client';

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowLeftRight, ArrowUp, Copy, GripVertical, LayoutTemplate, Monitor, Plus, Shuffle, Smartphone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useT } from '@/components/i18n';
import { ImageUpload } from '@/components/image-upload';
import { designVars } from '@/components/invitation/invitation-card';
import { BLOCK_LABELS, InvitationPageRenderer } from '@/components/invitation/page-renderer';
import { Button, ConfirmDialog, Modal } from '@/components/ui';
import { INVITATION_TEMPLATES, type InvitationTemplateId } from '@/lib/invitation-templates';
import { resolveDesign } from '@/lib/design';
import {
  allBlocks,
  BLOCK_TYPES,
  COLUMN_SPLITS,
  DETAIL_PARTS,
  LIMITS,
  newBlock,
  newRow,
  pageFor,
  ROW_BACKGROUNDS,
  ROW_WIDTHS,
  safeLink,
  starterPage,
  STARTERS,
  type Block,
  type BlockType,
  type Column,
  type DetailPart,
  type PageLayout,
  type Row,
  type StarterId,
} from '@/lib/page-layout';
import type { FormSchema } from '@/lib/types';
import { cn, uid } from '@/lib/utils';
import { PillRow, Section } from './inspector';
import { TextStyleControls } from './text-style-controls';

const WIDTH_LABELS = { narrow: 'Narrow', standard: 'Standard', wide: 'Wide', full: 'Full' } as const;
const BG_LABELS = { none: 'None', paper: 'Paper', sheet: 'White', accent: 'Accent', image: 'Picture' } as const;
const SIZE_LABELS = { s: 'Small', m: 'Medium', l: 'Large' } as const;
const PART_LABELS: Record<DetailPart, string> = { when: 'When', where: 'Where', online: 'Join online', host: 'Host', dress: 'Dress code', agenda: 'Programme' };

interface Props {
  formId: string;
  title: string;
  description?: string;
  schema: FormSchema;
  locale: string;
  onChange: (page: PageLayout) => void;
  /** Gives the invitation another template's card design and layout (words, questions and replies stay). */
  onApplyTemplate: (id: InvitationTemplateId) => void;
}

/**
 * The invitation's page, designed like a Bootstrap grid: pick a starter, then add rows with 1 to 4
 * columns, fill the columns with blocks and set each row's width, background and spacing. The page on
 * the right is the real guest page; click a row or block there (or in the list) to edit it.
 */
export function PageDesigner({ formId, title, description, schema, locale, onChange, onApplyTemplate }: Props) {
  const t = useT();
  const page = pageFor(schema);
  const [selected, setSelected] = useState<string | null>(null);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [starter, setStarter] = useState<StarterId | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const event = schema.event!;
  const accent = resolveDesign(schema.settings.design, event.kind).accent;

  const set = (rows: Row[]) => onChange({ rows });
  const mapRows = (fn: (r: Row) => Row) => set(page.rows.map(fn));
  const mapBlocks = (fn: (b: Block) => Block) => mapRows((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, blocks: c.blocks.map(fn) })) }));

  const selRow = page.rows.find((r) => r.id === selected);
  const selBlock = allBlocks(page).find((b) => b.id === selected);
  const has = (type: BlockType) => allBlocks(page).some((b) => b.type === type);

  /* --------------------------------- rows --------------------------------- */

  const addRow = (spans: number[]) => {
    if (page.rows.length >= LIMITS.rows) return;
    const r = newRow(spans, uid('r'));
    set([...page.rows, r]);
    setSelected(r.id);
  };
  const patchRow = (id: string, patch: Partial<Row>) => mapRows((r) => (r.id === id ? { ...r, ...patch } : r));
  const moveRow = (id: string, dir: -1 | 1) => {
    const i = page.rows.findIndex((r) => r.id === id);
    const j = i + dir;
    if (i >= 0 && j >= 0 && j < page.rows.length) set(arrayMove(page.rows, i, j));
  };
  const duplicateRow = (row: Row) => {
    // The card and the reply form appear once per page, so the copy leaves them out.
    const copy: Row = {
      ...structuredClone(row),
      id: uid('r'),
      columns: row.columns.map((c) => ({ ...c, id: uid('c'), blocks: c.blocks.filter((b) => b.type !== 'card' && b.type !== 'reply').map((b) => ({ ...b, id: uid('b') })) })),
    };
    const i = page.rows.findIndex((r) => r.id === row.id);
    set([...page.rows.slice(0, i + 1), copy, ...page.rows.slice(i + 1)]);
    setSelected(copy.id);
  };
  const removeRow = (row: Row) => {
    set(page.rows.filter((r) => r.id !== row.id));
    setSelected(null);
  };
  /** A new column split; blocks of columns that go away move into the last remaining column. */
  const splitRow = (row: Row, spans: number[]) => {
    const columns: Column[] = spans.map((span, i) => ({ ...(row.columns[i] ?? { id: uid('c'), blocks: [] }), span }));
    const extra = row.columns.slice(spans.length).flatMap((c) => c.blocks);
    columns[columns.length - 1] = { ...columns[columns.length - 1], blocks: [...columns[columns.length - 1].blocks, ...extra] };
    patchRow(row.id, { columns });
  };
  const patchColumn = (row: Row, colId: string, patch: Partial<Column>) => patchRow(row.id, { columns: row.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)) });

  /* -------------------------------- blocks -------------------------------- */

  const addBlock = (row: Row, colId: string, type: BlockType) => {
    const b = newBlock(type, uid('b'));
    patchColumn(row, colId, { blocks: [...(row.columns.find((c) => c.id === colId)?.blocks ?? []), b] });
    setSelected(b.id);
  };
  const patchBlock = (id: string, patch: Partial<Block>) => mapBlocks((b) => (b.id === id ? ({ ...b, ...patch } as Block) : b));
  const removeBlock = (id: string) => {
    mapRows((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, blocks: c.blocks.filter((b) => b.id !== id) })) }));
    setSelected(null);
  };
  const moveBlock = (id: string, dir: -1 | 1) =>
    mapRows((r) => ({
      ...r,
      columns: r.columns.map((c) => {
        const i = c.blocks.findIndex((b) => b.id === id);
        const j = i + dir;
        return i < 0 || j < 0 || j >= c.blocks.length ? c : { ...c, blocks: arrayMove(c.blocks, i, j) };
      }),
    }));
  /** Moves a block to the end of another column, in any row. */
  const moveBlockTo = (id: string, colId: string) => {
    const block = allBlocks(page).find((b) => b.id === id);
    if (!block) return;
    set(page.rows.map((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, blocks: c.id === colId ? [...c.blocks.filter((b) => b.id !== id), block] : c.blocks.filter((b) => b.id !== id) })) })));
  };
  const columnOf = (id: string) => page.rows.flatMap((r) => r.columns).find((c) => c.blocks.some((b) => b.id === id));

  /* ------------------------------ drag & drop ------------------------------ */

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const i = page.rows.findIndex((r) => r.id === active.id);
    const j = page.rows.findIndex((r) => r.id === over.id);
    if (i >= 0 && j >= 0) set(arrayMove(page.rows, i, j));
  };

  const rowName = (r: Row) => t('Row {n}', { n: page.rows.indexOf(r) + 1 });
  const splitName = (r: Row) => r.columns.map((c) => c.span).join(' + ');

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <aside className="scrollbar-thin min-h-0 overflow-y-auto border-slate-200 bg-white lg:w-[22rem] lg:shrink-0 lg:border-e">
        <div className="space-y-6 p-4">
          <Button variant="secondary" size="sm" className="w-full" onClick={() => setTemplatesOpen(true)}>
            <Shuffle className="h-4 w-4" aria-hidden /> {t('Change template')}
          </Button>

          <section aria-labelledby="pd-starters">
            <h2 id="pd-starters" className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <LayoutTemplate className="h-4 w-4 text-brand-600" aria-hidden /> {t('Start from a layout')}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStarter(s.id)}
                  className="rounded-lg p-2 text-start ring-1 ring-slate-200 transition-shadow duration-150 hover:ring-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  <Thumb page={starterPage(s.id)} accent={accent} />
                  <div className="mt-1.5 text-xs font-semibold text-slate-900">{t(s.name)}</div>
                  <div className="text-[11px] leading-snug text-slate-500">{t(s.note)}</div>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="pd-rows">
            <h2 id="pd-rows" className="mb-2 text-sm font-semibold text-slate-900">
              {t('Rows')}
            </h2>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={page.rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
                <ul className="space-y-1.5">
                  {page.rows.map((r) => (
                    <RowItem key={r.id} row={r} name={rowName(r)} split={splitName(r)} selected={selected === r.id || r.columns.some((c) => c.blocks.some((b) => b.id === selected))} onSelect={() => setSelected(r.id)} />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
            <div className="mt-3">
              <div className="mb-1.5 text-xs text-slate-500">{t('Add a row')}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {COLUMN_SPLITS.map((spans) => (
                  <button
                    key={spans.join('-')}
                    type="button"
                    onClick={() => addRow(spans)}
                    disabled={page.rows.length >= LIMITS.rows}
                    aria-label={t('Add a row with columns {split}', { split: spans.join(' + ') })}
                    className="flex h-9 items-center gap-0.5 rounded-md bg-slate-50 p-1.5 ring-1 ring-slate-200 hover:ring-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-50"
                  >
                    {spans.map((s, i) => (
                      <span key={i} className="h-full rounded-sm bg-slate-300" style={{ flex: s }} />
                    ))}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {selRow && (
            <RowInspector
              row={selRow}
              name={rowName(selRow)}
              holdsReply={selRow.columns.some((c) => c.blocks.some((b) => b.type === 'reply'))}
              first={page.rows[0].id === selRow.id}
              last={page.rows[page.rows.length - 1].id === selRow.id}
              onPatch={(p) => patchRow(selRow.id, p)}
              onSplit={(spans) => splitRow(selRow, spans)}
              onColumn={(colId, p) => patchColumn(selRow, colId, p)}
              onAddBlock={(colId, type) => addBlock(selRow, colId, type)}
              canAdd={(type) => !((type === 'card' || type === 'reply') && has(type))}
              onSelectBlock={setSelected}
              onMove={(dir) => moveRow(selRow.id, dir)}
              onDuplicate={() => duplicateRow(selRow)}
              onRemove={() => removeRow(selRow)}
            />
          )}

          {selBlock && (
            <BlockInspector
              key={selBlock.id}
              block={selBlock}
              columns={page.rows.flatMap((r) => r.columns.map((c, i) => ({ id: c.id, label: `${rowName(r)}, ${t('column {n}', { n: i + 1 })}` })))}
              columnId={columnOf(selBlock.id)?.id ?? ''}
              onPatch={(p) => patchBlock(selBlock.id, p)}
              onMove={(dir) => moveBlock(selBlock.id, dir)}
              onMoveTo={(colId) => moveBlockTo(selBlock.id, colId)}
              onRemove={() => removeBlock(selBlock.id)}
            />
          )}

          {!selRow && !selBlock && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{t('Click a row or a block on the page to change it.')}</p>}
        </div>
      </aside>

      <main className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100" onClick={() => setSelected(null)}>
        <div className="sticky top-0 z-10 flex justify-center py-3">
          <div className="inline-flex rounded-lg bg-white p-0.5 shadow-card ring-1 ring-slate-200">
            {(
              [
                ['desktop', Monitor, 'Desktop preview'],
                ['mobile', Smartphone, 'Mobile preview'],
              ] as const
            ).map(([d, Icon, label]) => (
              <button
                key={d}
                type="button"
                onClick={(e) => (e.stopPropagation(), setDevice(d))}
                className={cn('rounded-md px-3 py-1.5 transition', device === d ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800')}
                aria-label={t(label)}
                aria-pressed={device === d}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
        <div className={cn('mx-auto pb-16', device === 'mobile' ? 'max-w-[390px]' : 'max-w-none')}>
          <div className={cn('inv-page', device === 'mobile' && 'overflow-hidden rounded-2xl ring-1 ring-slate-300')} style={designVars(schema.settings.design, event)}>
            <InvitationPageRenderer
              formId={formId}
              title={title}
              description={description}
              design={schema.settings.design}
              schema={schema}
              page={page}
              mode="preview"
              locale={locale}
              entry={{ uid: formId, title, description, event }}
              icsHref={`/api/forms/${formId}/ics`}
              editing={{ selected, onSelect: setSelected }}
            />
          </div>
        </div>
      </main>

      <TemplateDialog
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onApply={(id) => {
          onApplyTemplate(id);
          setTemplatesOpen(false);
          setSelected(null);
        }}
      />

      <ConfirmDialog
        open={!!starter}
        onClose={() => setStarter(null)}
        onConfirm={() => {
          if (starter) onChange(starterPage(starter));
          setStarter(null);
          setSelected(null);
        }}
        title={t('Use this layout?')}
        description={t('Your rows and blocks are replaced. The card design, event details and questions stay as they are.')}
        confirmLabel={t('Use this layout')}
      />
    </div>
  );
}

/* ----------------------------- change template ----------------------------- */

function TemplateDialog({ open, onClose, onApply }: { open: boolean; onClose: () => void; onApply: (id: InvitationTemplateId) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<InvitationTemplateId | null>(null);
  // Built once per opening: each template's own card colours and page layout, drawn as a thumbnail.
  const looks = useMemo(() => (open ? INVITATION_TEMPLATES.map((tpl) => ({ tpl, schema: tpl.build() })) : []), [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t('Change template')}
      description={t('Swaps the card design and page layout. Your wording, questions, event details, guests and replies stay.')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button variant="primary" disabled={!picked} onClick={() => picked && onApply(picked)}>
            {t('Use this template')}
          </Button>
        </>
      }
    >
      <div className="space-y-5 p-6" role="radiogroup" aria-label={t('Templates')}>
        {[...new Set(looks.map(({ tpl }) => tpl.category))].map((category) => (
          <section key={category} aria-label={t(category)}>
            <h3 className="mb-2 text-xs font-semibold text-slate-600">{t(category)}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {looks
                .filter(({ tpl }) => tpl.category === category)
                .map(({ tpl, schema }) => {
                  const d = resolveDesign(schema.settings.design, schema.event?.kind);
                  const on = picked === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPicked(tpl.id)}
                      className={cn('rounded-lg p-2 text-start transition-shadow duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600', on ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400')}
                    >
                      <Thumb page={pageFor(schema)} accent={d.accent} paper={d.paper} />
                      <div className="mt-1.5 text-xs font-semibold text-slate-900">{t(tpl.name)}</div>
                      <div className="text-[11px] leading-snug text-slate-500">{t(tpl.tagline)}</div>
                    </button>
                  );
                })}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------- the row list ------------------------------- */

function RowItem({ row, name, split, selected, onSelect }: { row: Row; name: string; split: string; selected: boolean; onSelect: () => void }) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id });
  const blocks = row.columns.flatMap((c) => c.blocks).map((b) => t(BLOCK_LABELS[b.type]));
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn('flex items-stretch rounded-lg bg-white ring-1', selected ? 'ring-2 ring-brand-600' : 'ring-slate-200', isDragging && 'z-10 opacity-60')}>
      <button type="button" {...attributes} {...listeners} aria-label={t('Drag to reorder {name}', { name })} className="flex w-7 shrink-0 cursor-grab items-center justify-center text-slate-400 hover:text-slate-700">
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 px-2 py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
        <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-slate-900">
          {name} <span className="font-normal tabular-nums text-slate-500">{split}</span>
        </span>
        <span className="block truncate text-[11px] text-slate-500">{blocks.length ? blocks.join(', ') : t('Empty')}</span>
      </button>
    </li>
  );
}

/** A small drawing of a layout for the starter picker. */
function Thumb({ page, accent, paper }: { page: PageLayout; accent: string; paper?: string }) {
  return (
    <div className="flex h-20 flex-col gap-0.5 overflow-hidden rounded bg-slate-100 p-1" style={paper ? { background: paper } : undefined} aria-hidden>
      {page.rows.map((r) => (
        <div
          key={r.id}
          className={cn('flex min-h-0 flex-1 gap-0.5 rounded-sm p-0.5', r.width === 'narrow' ? 'mx-auto w-1/2' : r.width === 'standard' ? 'mx-auto w-3/4' : 'w-full', r.background === 'paper' && 'bg-amber-50')}
          style={r.background === 'accent' ? { background: accent } : undefined}
        >
          {r.columns.map((c) => (
            <div key={c.id} className="flex min-w-0 flex-col gap-0.5" style={{ flex: c.span }}>
              {c.blocks.map((b) => (
                <span key={b.id} className={cn('block min-h-[3px] flex-1 rounded-[2px]', b.type === 'card' ? 'bg-white shadow-sm' : b.type === 'reply' ? 'bg-slate-400' : 'bg-slate-300')} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------- inspectors -------------------------------- */

function IconButton({ label, onClick, disabled, children, danger }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn('rounded-md p-1.5 ring-1 ring-slate-200 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-40', danger ? 'text-red-600' : 'text-slate-600')}
    >
      {children}
    </button>
  );
}

function RowInspector({
  row,
  name,
  holdsReply,
  first,
  last,
  onPatch,
  onSplit,
  onColumn,
  onAddBlock,
  canAdd,
  onSelectBlock,
  onMove,
  onDuplicate,
  onRemove,
}: {
  row: Row;
  name: string;
  holdsReply: boolean;
  first: boolean;
  last: boolean;
  onPatch: (p: Partial<Row>) => void;
  onSplit: (spans: number[]) => void;
  onColumn: (colId: string, p: Partial<Column>) => void;
  onAddBlock: (colId: string, type: BlockType) => void;
  canAdd: (type: BlockType) => boolean;
  onSelectBlock: (id: string) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const t = useT();
  const total = row.columns.reduce((a, c) => a + c.span, 0);
  return (
    <section className="space-y-4 border-t border-slate-200 pt-4" aria-label={name}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{name}</h3>
        <div className="flex gap-1">
          <IconButton label={t('Move up')} onClick={() => onMove(-1)} disabled={first}>
            <ArrowUp className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label={t('Move down')} onClick={() => onMove(1)} disabled={last}>
            <ArrowDown className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label={t('Duplicate row')} onClick={onDuplicate}>
            <Copy className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label={t('Remove row')} onClick={onRemove} disabled={holdsReply} danger>
            <Trash2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      {holdsReply && <p className="text-[11px] text-slate-500">{t('This row holds the reply form. Move the reply form to another row to remove it.')}</p>}

      <div>
        <div className="mb-1.5 text-xs text-slate-500">{t('Column widths')}</div>
        <div className="grid grid-cols-6 gap-1">
          {COLUMN_SPLITS.map((spans) => {
            const on = spans.join() === row.columns.map((c) => c.span).join();
            return (
              <button
                key={spans.join('-')}
                type="button"
                onClick={() => onSplit(spans)}
                aria-label={t('Columns {split}', { split: spans.join(' + ') })}
                aria-pressed={on}
                className={cn('flex h-7 items-center gap-0.5 rounded-md p-1 ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600', on ? 'bg-slate-900 ring-slate-900' : 'bg-slate-50 ring-slate-200 hover:ring-slate-400')}
              >
                {spans.map((s, i) => (
                  <span key={i} className={cn('h-full rounded-sm', on ? 'bg-white' : 'bg-slate-300')} style={{ flex: s }} />
                ))}
              </button>
            );
          })}
        </div>
        {row.columns.length > 1 && (
          <button
            type="button"
            onClick={() => onPatch({ columns: [...row.columns].reverse() })}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden /> {t('Swap columns')}
          </button>
        )}
      </div>


      <PillRow label={t('Width')} value={row.width} onChange={(width) => onPatch({ width })} options={ROW_WIDTHS.map((w) => ({ value: w, label: t(WIDTH_LABELS[w]) }))} />
      <PillRow label={t('Background')} value={row.background} onChange={(background) => onPatch({ background })} options={ROW_BACKGROUNDS.map((b) => ({ value: b, label: t(BG_LABELS[b]) }))} />
      {row.background === 'image' && <ImageUpload label={t('Picture behind the row')} variant="cover" value={row.imageUrl} onChange={(imageUrl) => onPatch({ imageUrl })} />}
      <PillRow label={t('Space above and below')} value={row.padding} onChange={(padding) => onPatch({ padding })} options={(['s', 'm', 'l'] as const).map((s) => ({ value: s, label: t(SIZE_LABELS[s]) }))} />
      <PillRow
        label={t('Line up columns')}
        value={row.valign}
        onChange={(valign) => onPatch({ valign })}
        options={[
          { value: 'start', label: t('Top') },
          { value: 'center', label: t('Middle') },
        ]}
      />

      {row.columns.map((c, i) => (
        <div key={c.id} className="space-y-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">{t('Column {n}', { n: i + 1 })}</span>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              {t('Width')}
              <select className="input !h-8 !w-auto !py-0 text-xs" value={c.span} onChange={(e) => onColumn(c.id, { span: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, k) => k + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}/12
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={!!c.sticky} onChange={(e) => onColumn(c.id, { sticky: e.target.checked || undefined })} />
            {t('Stay in view while the page scrolls')}
          </label>
          {!!c.blocks.length && (
            <ul className="space-y-1">
              {c.blocks.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => onSelectBlock(b.id)} className="w-full rounded-md bg-white px-2 py-1.5 text-start text-xs text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                    {t(BLOCK_LABELS[b.type])}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <select
              className="input !h-8 !py-0 text-xs"
              value=""
              aria-label={t('Add a block to column {n}', { n: i + 1 })}
              disabled={c.blocks.length >= LIMITS.blocks}
              onChange={(e) => e.target.value && onAddBlock(c.id, e.target.value as BlockType)}
            >
              <option value="">{t('Add a block…')}</option>
              {BLOCK_TYPES.filter(canAdd).map((type) => (
                <option key={type} value={type}>
                  {t(BLOCK_LABELS[type])}
                </option>
              ))}
            </select>
          </label>
        </div>
      ))}
      {total > 12 && <p className="text-[11px] text-amber-800">{t('The columns add up to more than 12, so they share the row equally.')}</p>}
    </section>
  );
}

function BlockInspector({
  block,
  columns,
  columnId,
  onPatch,
  onMove,
  onMoveTo,
  onRemove,
}: {
  block: Block;
  columns: { id: string; label: string }[];
  columnId: string;
  onPatch: (p: Partial<Block>) => void;
  onMove: (dir: -1 | 1) => void;
  onMoveTo: (colId: string) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const align = (b: Block & { align: 'start' | 'center' }) => (
    <PillRow
      label={t('Alignment')}
      value={b.align}
      onChange={(a) => onPatch({ align: a } as Partial<Block>)}
      options={[
        { value: 'start', label: t('Left') },
        { value: 'center', label: t('Centred') },
      ]}
    />
  );
  const size = (b: Block & { size: 's' | 'm' | 'l' }, label: string) => (
    <PillRow label={label} value={b.size} onChange={(s) => onPatch({ size: s } as Partial<Block>)} options={(['s', 'm', 'l'] as const).map((s) => ({ value: s, label: t(SIZE_LABELS[s]) }))} />
  );
  const [linkError, setLinkError] = useState(false);

  return (
    <section className="space-y-4 border-t border-slate-200 pt-4" aria-label={t(BLOCK_LABELS[block.type])}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{t(BLOCK_LABELS[block.type])}</h3>
        <div className="flex gap-1">
          <IconButton label={t('Move up')} onClick={() => onMove(-1)}>
            <ArrowUp className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label={t('Move down')} onClick={() => onMove(1)}>
            <ArrowDown className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label={t('Remove block')} onClick={onRemove} disabled={block.type === 'reply'} danger>
            <Trash2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      <Section label={t('Column')}>
        <select className="input" aria-label={t('Column')} value={columnId} onChange={(e) => onMoveTo(e.target.value)}>
          {columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Section>

      {block.type === 'card' && <p className="text-xs text-slate-600">{t('The card’s words come from the title and description; its look is set under Card design in Build.')}</p>}
      {block.type === 'reply' && <p className="text-xs text-slate-600">{t('The reply form holds your questions. Every page has exactly one.')}</p>}

      {block.type === 'details' && (
        <fieldset>
          <legend className="mb-1.5 text-xs text-slate-500">{t('Show')}</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {DETAIL_PARTS.map((p) => {
              const parts = block.parts ?? DETAIL_PARTS;
              return (
                <label key={p} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={parts.includes(p)}
                    onChange={(e) => {
                      const next = e.target.checked ? DETAIL_PARTS.filter((x) => x === p || parts.includes(x)) : parts.filter((x) => x !== p);
                      onPatch({ parts: next.length === DETAIL_PARTS.length ? undefined : next } as Partial<Block>);
                    }}
                  />
                  {t(PART_LABELS[p])}
                </label>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">{t('With everything ticked it shows as one Details card with its heading.')}</p>
        </fieldset>
      )}

      {block.type === 'heading' && (
        <>
          <Section label={t('Heading')}>
            <input className="input" aria-label={t('Heading')} value={block.text} maxLength={LIMITS.heading} onChange={(e) => onPatch({ text: e.target.value } as Partial<Block>)} />
          </Section>
          <TextStyleControls label={t('Size')} value={block} onChange={(patch) => onPatch(patch as Partial<Block>)} />
          {align(block)}
        </>
      )}

      {block.type === 'text' && (
        <>
          <Section label={t('Text')} hint={t('Plain text; line breaks are kept')}>
            <textarea className="input min-h-[120px]" aria-label={t('Text')} value={block.text} maxLength={LIMITS.text} onChange={(e) => onPatch({ text: e.target.value } as Partial<Block>)} />
          </Section>
          <TextStyleControls label={t('Size')} value={block} onChange={(patch) => onPatch(patch as Partial<Block>)} />
          {align(block)}
        </>
      )}

      {block.type === 'image' && (
        <>
          <ImageUpload label={t('Picture')} variant="cover" value={block.url || undefined} onChange={(url) => onPatch({ url } as Partial<Block>)} />
          <Section label={t('Description for screen readers')} hint={t('Leave empty if it is only decoration')}>
            <input className="input" aria-label={t('Description for screen readers')} value={block.alt} maxLength={LIMITS.alt} onChange={(e) => onPatch({ alt: e.target.value } as Partial<Block>)} />
          </Section>
          <PillRow
            label={t('Shape')}
            value={block.shape}
            onChange={(shape) => onPatch({ shape } as Partial<Block>)}
            options={[
              { value: 'wide', label: t('Wide') },
              { value: 'square', label: t('Square') },
              { value: 'tall', label: t('Tall') },
              { value: 'natural', label: t('As uploaded') },
            ]}
          />
        </>
      )}

      {block.type === 'button' && (
        <>
          <Section label={t('Words on the button')}>
            <input className="input" aria-label={t('Words on the button')} value={block.label} maxLength={LIMITS.label} onChange={(e) => onPatch({ label: e.target.value } as Partial<Block>)} />
          </Section>
          <Section label={t('Link')} hint={t('https://, mailto: or tel:')}>
            <input
              className="input"
              aria-label={t('Link')}
              value={block.url}
              inputMode="url"
              aria-invalid={linkError}
              onChange={(e) => {
                setLinkError(!!e.target.value && !safeLink(e.target.value));
                onPatch({ url: e.target.value.trim() } as Partial<Block>);
              }}
            />
            {linkError && <p className="mt-1 text-[11px] text-red-700">{t('Use a link that starts with https://, mailto: or tel:')}</p>}
          </Section>
          <PillRow
            label={t('Style')}
            value={block.style}
            onChange={(style) => onPatch({ style } as Partial<Block>)}
            options={[
              { value: 'primary', label: t('Filled') },
              { value: 'outline', label: t('Outline') },
            ]}
          />
          {align(block)}
        </>
      )}

      {block.type === 'spacer' && size(block, t('Height'))}
    </section>
  );
}
