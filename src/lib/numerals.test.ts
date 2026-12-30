import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseCollection } from './validate.ts';
import { collectionRows } from './collection.ts';
import { collectionDifficulties } from './difficulty.ts';
import { numeral } from './numerals.ts';
import { getRowDifficulty, matchesRowDifficulty } from './row-difficulty.ts';
import { createStudyCatalog } from './study-catalog.ts';

const source = parseCollection(await readFile('public/collection.json', 'utf8'));
const written = (value: number) => numeral(value).map(([kanji]) => kanji).join('');
const read = (value: number) => numeral(value).map(([, reading]) => reading).join(' ');

test('a number is written and read as in Japanese', () => {
  assert.deepEqual([1, 10, 15, 20, 45, 80, 100, 108, 111, 240, 299].map(written),
    ['一', '十', '十五', '二十', '四十五', '八十', '百', '百八', '百十一', '二百四十', '二百九十九']);
  assert.equal(read(47), 'よん じゅう なな');
  assert.equal(read(240), 'に ひゃく よん じゅう');
});

test('there is no number where its sound changes, nor for zero', () => {
  for (const value of [-1, 0, 1.5, 300, Number.NaN]) assert.deepEqual(numeral(value), []);
});

test('every kanji of a number is one of the 80, and has that reading there', () => {
  const hiragana = (text: string) => text.replace(/[ァ-ヶ]/gu, (kana) => String.fromCodePoint(kana.codePointAt(0)! - 0x60));
  for (let value = 1; value < 300; value += 1) {
    for (const [kanji, reading] of numeral(value)) {
      const entry = source.kanji.find(({ character }) => character === kanji);
      assert.ok(entry, `${kanji} is not in the collection.`);
      assert.ok([...entry.onyomi.map(hiragana), ...entry.kunyomi].includes(reading), `${kanji} does not have ${reading}.`);
    }
  }
});

test('the kanji of each level, and their words, have a number', () => {
  const difficulties = collectionDifficulties(source);
  const levels = createStudyCatalog(collectionRows(source)).rows.map((row) => getRowDifficulty(row, (id) => difficulties.get(id) ?? null));
  for (const filter of ['all', 'easy', 'medium', 'hard'] as const) {
    const kanji = levels.filter((level) => matchesRowDifficulty(level, filter)).length;
    assert.ok(numeral(kanji).length > 0 && numeral(kanji * 3).length > 0, `${filter}: ${kanji}`);
  }
});
