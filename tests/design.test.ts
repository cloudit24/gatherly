import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrastRatio, PRESETS, resolveDesign, sanitizeDesign } from '../lib/design.ts';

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
