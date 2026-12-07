import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allBlocks, pageFor, safeLink, sanitizePage, starterPage, STARTERS } from '../lib/page-layout.ts';

const vet = (u: unknown) => (typeof u === 'string' && u.startsWith('/api/uploads/') ? u : '');
const replies = (p: { rows: { columns: { blocks: { type: string }[] }[] }[] }) => p.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks)).filter((b) => b.type === 'reply').length;

test('every starter survives the sanitizer unchanged and has one card and one reply form', () => {
  for (const s of STARTERS) {
    const page = starterPage(s.id);
    assert.deepEqual(sanitizePage(page, vet), page, s.id);
    assert.equal(allBlocks(page).filter((b) => b.type === 'card').length, 1, s.id);
    assert.equal(replies(page), 1, s.id);
    for (const r of page.rows) assert.ok(r.columns.reduce((a, c) => a + c.span, 0) <= 12, `${s.id} ${r.id}`);
  }
});

test('starterPage returns a fresh copy each time', () => {
  const a = starterPage('hero');
  a.rows[0].width = 'narrow';
  assert.equal(starterPage('hero').rows[0].width, 'full');
});

test('an invitation saved before layouts existed gets the classic stack', () => {
  const p = pageFor({ settings: {} as never });
  assert.equal(p.rows.length, 1);
  assert.deepEqual(
    allBlocks(p).map((b) => b.type),
    ['card', 'details', 'reply'],
  );
});

test('sanitizePage adds a missing reply form and drops extra ones and extra cards', () => {
  const none = sanitizePage({ rows: [{ id: 'r1', columns: [{ id: 'c1', span: 12, blocks: [{ id: 'a', type: 'card' }] }] }] }, vet)!;
  assert.equal(replies(none), 1);
  const many = sanitizePage(
    { rows: [{ id: 'r1', columns: [{ id: 'c1', span: 12, blocks: [{ type: 'reply' }, { type: 'reply' }, { type: 'card' }, { type: 'card' }, { type: 'script' }] }] }] },
    vet,
  )!;
  assert.deepEqual(
    allBlocks(many).map((b) => b.type),
    ['reply', 'card'],
  );
});

test('sanitizePage drops unsafe links and pictures, cuts text and fits spans into 12', () => {
  const p = sanitizePage(
    {
      rows: [
        {
          id: 'r1',
          width: 'giant',
          background: 'image',
          imageUrl: 'javascript:alert(1)',
          columns: [
            { span: 8, blocks: [{ type: 'button', label: 'Go', url: 'javascript:alert(1)' }, { type: 'image', url: 'https://x.test/a.jpg' }] },
            { span: 8, blocks: [{ type: 'text', text: 'x'.repeat(5000) }, { type: 'button', label: 'Mail', url: 'mailto:host@example.com' }] },
          ],
        },
      ],
    },
    vet,
  )!;
  const row = p.rows[0];
  assert.equal(row.width, 'standard');
  assert.equal(row.background, 'none', 'an image band without a safe picture falls back to none');
  assert.deepEqual(
    row.columns.map((c) => c.span),
    [6, 6],
  );
  const [btn, img] = row.columns[0].blocks as Array<{ url: string }>;
  assert.equal(btn.url, '');
  assert.equal(img.url, '');
  const [text, mail] = row.columns[1].blocks as Array<{ text?: string; url?: string }>;
  assert.equal(text.text!.length, 2000);
  assert.equal(mail.url, 'mailto:host@example.com');
});

test('sanitizePage gives duplicate or odd ids new unique ones', () => {
  const p = sanitizePage({ rows: [{ id: 'same', columns: [{ id: 'same', span: 12, blocks: [{ id: 'same', type: 'divider' }, { id: '<b>', type: 'spacer' }] }] }] }, vet)!;
  const ids = [p.rows[0].id, p.rows[0].columns[0].id, ...allBlocks(p).map((b) => b.id)];
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^[A-Za-z0-9_-]+$/.test(id)));
});

test('safeLink keeps web, email and phone links only', () => {
  assert.equal(safeLink('https://example.com/map'), 'https://example.com/map');
  assert.equal(safeLink('tel:+971500000000'), 'tel:+971500000000');
  assert.equal(safeLink('data:text/html,x'), '');
  assert.equal(safeLink('https://example.com/a b'), '');
});

test('sanitizePage rejects anything that is not a page', () => {
  assert.equal(sanitizePage(null, vet), undefined);
  assert.equal(sanitizePage({ rows: 'x' }, vet), undefined);
});

test('headings and text keep size and emphasis; anything else is dropped', () => {
  const page = sanitizePage(
    {
      rows: [
        {
          id: 'r1',
          columns: [
            {
              id: 'c1',
              span: 12,
              blocks: [
                { id: 'h', type: 'heading', text: 'Hi', size: 'xl', bold: true, italic: 'yes', underline: true, align: 'center' },
                { id: 'x', type: 'text', text: 'Body', size: 'huge', italic: true },
                { id: 'q', type: 'reply' },
              ],
            },
          ],
        },
      ],
    },
    vet,
  )!;
  const [h, x] = allBlocks(page);
  assert.deepEqual(h, { id: 'h', type: 'heading', text: 'Hi', size: 'xl', bold: true, underline: true, align: 'center' });
  assert.deepEqual(x, { id: 'x', type: 'text', text: 'Body', size: 'm', italic: true, align: 'start' });
});

test('invitations ignore the form looks that rearrange the page', async () => {
  const { formLayoutOf } = await import('../lib/form-layout.ts');
  assert.equal(formLayoutOf({ event: {}, settings: { layout: 'split' } }), 'classic');
  assert.equal(formLayoutOf({ event: {}, settings: { layout: 'minimal' } }), 'classic');
  assert.equal(formLayoutOf({ event: {}, settings: { layout: 'steps' } }), 'steps');
  assert.equal(formLayoutOf({ settings: { layout: 'split' } }), 'split');
});
