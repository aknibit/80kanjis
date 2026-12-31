import test from 'node:test';
import assert from 'node:assert/strict';
import { viewsIn, viewUnder, withView } from './view-address.ts';

const at = (search: string) => new URL(`https://example.org/80kanjis/${search}`);

test('the address has the views in the order they were opened', () => {
  assert.deepEqual(viewsIn(at('?section=verbs&q=agua')), []);
  assert.deepEqual(viewsIn(at('?word=verb-nomimasu&q=agua&kanji=水')), ['word', 'kanji']);
  assert.deepEqual(viewsIn(at('?kanji=水&word=verb-nomimasu')), ['kanji', 'word']);
  assert.deepEqual(viewsIn(at('?kanji=水&kanji=火')), ['kanji']);
});

test('a view goes back to the one it was opened from, or to the page', () => {
  assert.equal(viewUnder(at('?word=verb-nomimasu&kanji=水'), 'kanji'), 'word');
  assert.equal(viewUnder(at('?word=verb-nomimasu&kanji=水'), 'word'), undefined);
  assert.equal(viewUnder(at('?kanji=水'), 'kanji'), undefined);
});

test('opening a view puts it over the other, and closing it leaves the rest', () => {
  const page = at('?section=verbs&q=agua');
  const word = withView(page, 'word', 'verb-nomimasu');
  const kanji = withView(word, 'kanji', '水');
  assert.deepEqual(viewsIn(kanji), ['word', 'kanji']);
  // From that kanji to another word: the first one makes way for it.
  const other = withView(kanji, 'word', 'word:水曜日');
  assert.deepEqual(viewsIn(other), ['kanji', 'word']);
  assert.equal(other.searchParams.get('word'), 'word:水曜日');
  // The next kanji of the list stays where the last one was.
  assert.deepEqual(viewsIn(withView(kanji, 'kanji', '火')), ['word', 'kanji']);
  assert.equal(withView(withView(other, 'word', null), 'kanji', null).href, page.href);
});
