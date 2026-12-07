import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrastRatio, PRESETS, resolveDesign, sanitizeDesign, withTemplateLook } from '../lib/design.ts';

test('every preset passes WCAG AA for ink and accent on paper', () => {
  for (const p of PRESETS) {
    assert.ok(contrastRatio(p.ink, p.paper) >= 4.5, `${p.id} ink ${contrastRatio(p.ink, p.paper).toFixed(2)}`);
    assert.ok(contrastRatio(p.accent, p.paper) >= 4.5, `${p.id} accent ${contrastRatio(p.accent, p.paper).toFixed(2)}`);
  }
});

test('resolveDesign fills from the preset for the event kind', () => {
  assert.equal(resolveDesign(undefined, 'wedding').preset, 'garden');
  assert.equal(resolveDesign({ preset: 'memo', ink: 'red' }).ink, '#15171C');
});

test('sanitizeDesign rejects unknown presets and bad colours', () => {
  assert.equal(sanitizeDesign({ preset: 'neon' }, () => ''), undefined);
  const d = sanitizeDesign({ preset: 'deco', paper: '#abcdef', ink: 'url(x)', imageUrl: 'javascript:1' }, () => '')!;
  assert.equal(d.paper, '#ABCDEF');
  assert.equal(d.ink, undefined);
  assert.equal(d.imageUrl, undefined);
});

test('readableOn darkens a light accent until it reads on the reply card', async () => {
  const { readableOn, SHEET_COLOR } = await import('../lib/design.ts');
  for (const p of PRESETS) assert.ok(contrastRatio(readableOn(p.accent, SHEET_COLOR), SHEET_COLOR) >= 4.5, p.id);
});

test('card title and message styles are cleaned', () => {
  const d = sanitizeDesign({ preset: PRESETS[0].id, titleStyle: { size: 'xl', bold: true, color: 'red' }, messageStyle: { size: 'giant', italic: 1 } }, () => '')!;
  assert.deepEqual(d.titleStyle, { size: 'xl', bold: true });
  assert.equal(d.messageStyle, undefined);
});

test('card shape is kept when known and defaults to fit', () => {
  assert.equal(sanitizeDesign({ preset: PRESETS[0].id, shape: 'portrait' }, () => '')!.shape, 'portrait');
  assert.equal(sanitizeDesign({ preset: PRESETS[0].id, shape: 'oval' }, () => '')!.shape, undefined);
  assert.equal(resolveDesign({ preset: PRESETS[0].id }).shape, 'auto');
});

test('changing template swaps the look and keeps words, questions, event and photo', () => {
  const page = { rows: [] };
  const mine = {
    fields: [{ id: 'f1', type: 'text', label: 'Your name', required: true }],
    event: { kind: 'wedding', start: '2027-01-01T17:00' },
    settings: { submitLabel: 'Reply', page: { rows: [{ id: 'old' }] }, design: { preset: 'garden', ink: '#000000', imageUrl: '/api/uploads/a.jpg', eyebrow: 'Together' } },
  } as never;
  const tpl = { fields: [], settings: { page, design: { preset: 'midnight' } } } as never;
  const out = withTemplateLook(mine, tpl) as any;
  assert.deepEqual(out.fields, (mine as any).fields);
  assert.deepEqual(out.event, (mine as any).event);
  assert.equal(out.settings.submitLabel, 'Reply');
  assert.equal(out.settings.page, page);
  assert.deepEqual(out.settings.design, { preset: 'midnight', imageUrl: '/api/uploads/a.jpg', eyebrow: 'Together' });
});

test('opening and effect are kept when known and default to none', () => {
  for (const effect of ['lasers', 'fireworks', 'confetti', 'shimmer', 'dots', 'lines']) assert.equal(sanitizeDesign({ preset: PRESETS[0].id, effect }, () => '')!.effect, effect);
  const d = sanitizeDesign({ preset: PRESETS[0].id, opening: 'envelope', effect: 'lasers' }, () => '')!;
  assert.equal(d.opening, 'envelope');
  assert.equal(d.effect, 'lasers');
  const bad = sanitizeDesign({ preset: PRESETS[0].id, opening: 'explode', effect: 'smoke' }, () => '')!;
  assert.equal(bad.opening, undefined);
  assert.equal(bad.effect, undefined);
  const r = resolveDesign({ preset: PRESETS[0].id });
  assert.equal(r.opening, 'none');
  assert.equal(r.effect, 'none');
});

test('page background: colour and photo are kept, bad values dropped, card tint by default', () => {
  const safe = (u: unknown) => (typeof u === 'string' && u.startsWith('/api/uploads/') ? u : '');
  const d = sanitizeDesign({ preset: PRESETS[0].id, background: 'photo', backgroundUrl: '/api/uploads/a.jpg', backgroundDim: 'strong', backgroundColour: '#12ab34' }, safe)!;
  assert.equal(d.background, 'photo');
  assert.equal(d.backgroundUrl, '/api/uploads/a.jpg');
  assert.equal(d.backgroundDim, 'strong');
  assert.equal(d.backgroundColour, '#12AB34');
  const bad = sanitizeDesign({ preset: PRESETS[0].id, background: 'video', backgroundUrl: 'https://evil.test/x.jpg', backgroundDim: 'max', backgroundColour: 'red' }, safe)!;
  assert.equal(bad.background, undefined);
  assert.equal(bad.backgroundUrl, undefined);
  assert.equal(bad.backgroundDim, undefined);
  assert.equal(bad.backgroundColour, undefined);
  const r = resolveDesign({ preset: PRESETS[0].id });
  assert.equal(r.background, 'card');
  assert.equal(r.backgroundDim, 'light');
});

test('changing template keeps the host background', () => {
  const target = { fields: [], settings: { design: { preset: PRESETS[0].id, background: 'colour', backgroundColour: '#112233' } } } as never;
  const template = { fields: [], settings: { design: { preset: PRESETS[1].id } } } as never;
  const out = withTemplateLook(target, template) as unknown as { settings: { design: Record<string, unknown> } };
  assert.equal(out.settings.design.preset, PRESETS[1].id);
  assert.equal(out.settings.design.background, 'colour');
  assert.equal(out.settings.design.backgroundColour, '#112233');
});

test('the new openings are kept; unknown ones fall back to none', () => {
  for (const opening of ['curtains', 'doors', 'unfold', 'flip', 'pop']) assert.equal(sanitizeDesign({ preset: PRESETS[0].id, opening }, () => '')!.opening, opening);
  assert.equal(resolveDesign({ preset: PRESETS[0].id, opening: 'spin' as never }).opening, 'none');
});
