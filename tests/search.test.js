// Tests for search.js. Run with: node --test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

// search.js is a plain browser script, so load it into a small sandbox
const box = { setTimeout, clearTimeout, AbortController, console };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'search.js'), 'utf8') + '\n;Object.assign(this, { squash, splitTitle, bookKey, near, score, mergeBooks, moodsFrom, soon, sameBook });', box);
const plain = x => JSON.parse(JSON.stringify(x));

test('splitTitle pulls out the series and number', () => {
  assert.deepEqual(plain(box.splitTitle('Fourth Wing (The Empyrean, #1)')), { title: 'Fourth Wing', series: 'The Empyrean', no: '1' });
  for (const [x, y] of [["In Every Future, It's Us: Reese's Book Club", "In Every Future, It's Us"], ['State of Mind, A First Family Novel', 'State of Mind'], ['The French Illusion: A Novel', 'The French Illusion'], ['Split Second: Thirty-Two Switcheroo', 'Split Second: Thirty-Two Switcheroo'], ['The Jane Austen Book Club', 'The Jane Austen Book Club'], ['The Graphic Novel', 'The Graphic Novel'], ['A Novel', 'A Novel']]) assert.equal(box.splitTitle(x).title, y);
  assert.deepEqual(plain(box.splitTitle('Circe (Unabridged)')), { title: 'Circe', series: '', no: '' });
});
test('the same book from two catalogs gets one key', () => {
  assert.equal(box.bookKey({ title: 'Haunting Adeline', author: 'H. D. Carlton' }), box.bookKey({ title: 'Haunting Adeline', author: 'H.D. Carlton' }));
});
test('near allows small typos but not different words', () => {
  assert.ok(box.near('mass', 'maas'));
  assert.ok(!box.near('wing', 'storm'));
  assert.ok(!box.near('one', 'two'));
});
test('score puts the exact title first and pushes extras down', () => {
  const s = t => box.score({ title: t, author: 'Rebecca Yarros', series: '' }, ['fourth', 'wing'], 'fourth wing');
  assert.ok(s('Fourth Wing') > s('Fourth Wing Coloring Book'));
  assert.ok(s('Iron Flame') < 0.6);
});
test('mergeBooks fills gaps from the second catalog', () => {
  const m = plain(box.mergeBooks([[{ title: 'Circe', author: 'Madeline Miller', pages: 393, cover: '' }], [{ title: 'Circe', author: 'Madeline Miller', pages: 0, cover: 'https://x/c.jpg' }]]));
  assert.equal(m.length, 1); assert.equal(m[0].pages, 393); assert.equal(m[0].cover, 'https://x/c.jpg');
});
test('dark holiday books are not called cozy', () => {
  assert.ok(box.moodsFrom('Christmas, Humor').includes('cozy'));
  assert.ok(!box.moodsFrom('Christmas, Horror').includes('cozy'));
});
test('soon keeps only future dates', () => {
  assert.equal(box.soon('2001-01-01T08:00:00Z'), ''); assert.equal(box.soon('2999-01-01T08:00:00Z'), '2999-01-01'); assert.equal(box.soon(), '');
});
test('sameBook accepts subtitles and typos but not box sets', () => {
  const a = { title: 'The Housemaid', author: 'Freida McFadden' };
  assert.ok(box.sameBook(a, { title: 'The Housemaid: An absolutely addictive thriller', author: 'Freida McFadden' }));
  assert.ok(box.sameBook({ title: 'Haunting Adeline', author: 'H.D. Carlton' }, { title: 'Hauting Adeline', author: 'H. D. Carlton' }));
  assert.ok(!box.sameBook(a, { title: "The Housemaid's Secret", author: 'Freida McFadden' }));
  assert.ok(!box.sameBook(a, { title: 'The Housemaid', author: 'Someone Else' }));
});
