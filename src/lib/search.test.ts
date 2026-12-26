import test from 'node:test';
import assert from 'node:assert/strict';
import { kanji } from '../../tests/collection-fixture.ts';
import { createKanjiSearch, normalizeSearch } from './search.ts';

const search = createKanjiSearch(kanji);
const characters = (query: string) => search(query).map((entry) => entry.character);

test('empty and whitespace searches return the full collection in source order', () => {
  assert.deepEqual(search(''), kanji);
  assert.deepEqual(search(' \t '), kanji);
});

test('searches kanji, vocabulary, kana, and Spanish without accents', () => {
  assert.ok(characters('水').includes('水'));
  assert.ok(characters('山みち').includes('山'));
  assert.ok(characters('やまみち').includes('山'));
  assert.ok(characters(' VOLCAN ').includes('火'));
  assert.ok(characters('arbol').includes('木'));
  assert.ok(characters('ñame').includes('山'));
  assert.ok(characters('ñame').includes('山'));
});

test('accepts katakana and half-width kana without losing voicing', () => {
  assert.deepEqual(search('カザン'), search('かざん'));
  assert.deepEqual(search('ｶｻﾞﾝ'), search('かざん'));
  assert.equal(normalizeSearch('が'), 'が');
  assert.notEqual(normalizeSearch('が'), normalizeSearch('か'));
  assert.equal(search('かさん').length, 0);
});

test('all space-separated terms must match the same kanji card', () => {
  assert.deepEqual(characters('agua corriente'), ['水']);
  assert.equal(search('agua volcán').length, 0);
});

test('romaji finds a reading from its first letters, and gives way to a word in Spanish', () => {
  assert.ok(characters('mizu').includes('水'));
  assert.ok(characters('sh').includes('手') && characters('sh').includes('水') === false);
  assert.ok(characters('koute').includes('校'));
  assert.ok(characters('tuki').includes('月') && characters('tsuki').includes('月'));
  // «mano» is a word here: only the kanji that say it, not the readings that start like it.
  assert.ok(search('mano').every((entry) => normalizeSearch([...entry.meanings, ...entry.vocabulary.map((word) => word.meaning)].join(' ')).includes('mano')));
});

test('unknown or markup-shaped text returns no results', () => {
  assert.equal(search('zzzzzzzz').length, 0);
  assert.equal(search('<script>alert(1)</script>').length, 0);
});

test('dictionary readings are searchable without confusing okurigana notation with spelling', () => {
  assert.ok(characters('ニョ').includes('女'));
  assert.deepEqual(characters('ニョ'), characters('にょ'));
  assert.ok(characters('たす').includes('足'));
  assert.ok(characters('た.す').includes('足'));
});
