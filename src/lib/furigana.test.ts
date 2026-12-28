import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collectionDocument } from '../../tests/collection-fixture.ts';
import type { CounterDocument, LexiconDocument } from '../content-types.ts';
import { createReadingSplitter, pairReadings } from './furigana.ts';

const split = createReadingSplitter(collectionDocument);
const shown = (written: string, reading: string, how = split) => how(written, reading)
  .map((part) => (part.reading ? `${part.text}[${part.reading}]` : part.text)).join('');
const content = async <T>(name: string) => JSON.parse(await readFile(new URL(`../../public/content/${name}.json`, import.meta.url), 'utf8')) as T;

test('each kanji has its own reading, as it sounds in the word', () => {
  assert.equal(shown('一年生', 'いちねんせい'), '一[いち]年[ねん]生[せい]');
  assert.equal(shown('食べます', 'たべます'), '食[た]べます');
  assert.equal(shown('中学校', 'ちゅうがっこう'), '中[ちゅう]学[がっ]校[こう]');
  assert.equal(shown('三本', 'さんぼん'), '三[さん]本[ぼん]');
  assert.equal(shown('入り口', 'いりぐち'), '入[い]り口[ぐち]');
  assert.equal(shown('答え合わせをします', 'こたえあわせを します'), '答[こた]え合[あ]わせをします');
});

test('kanji without known readings, and words that their kanji do not read, share the reading', () => {
  assert.equal(shown('店員', 'てんいん'), '店員[てんいん]');
  assert.equal(shown('高等学校', 'こうとうがっこう'), '高等[こうとう]学[がっ]校[こう]');
  for (const [written, reading] of [['二十日', 'はつか'], ['一人', 'ひとり'], ['上手', 'じょうず'], ['今日', 'きょう'], ['今年', 'ことし'], ['日本', 'にほん']]) {
    assert.equal(shown(written, reading), `${written}[${reading}]`);
  }
  // Before the collection arrives, or without it.
  assert.equal(shown('一年生', 'いちねんせい', createReadingSplitter()), '一年生[いちねんせい]');
  assert.equal(shown('食べます', 'たべます', createReadingSplitter()), '食[た]べます');
  // しろ and いぬ, or しろい and ぬ: with two ways to read it, over the whole word.
  assert.equal(shown('白い犬', 'しろいいぬ', createReadingSplitter()), '白い犬[しろいいぬ]');
});

test('hiragana needs no reading, and katakana has its hiragana', () => {
  assert.equal(shown('あさ', 'あさ'), 'あさ');
  assert.equal(shown('ローマ字', 'ろーまじ'), 'ロ[ろ]ーマ[ま]字[じ]');
});

test('each way to write a word has its reading', () => {
  assert.deepEqual(pairReadings('高校／高等学校', 'こうこう／こうとうがっこう'), { readings: ['こうこう', 'こうとうがっこう'], more: [] });
  assert.deepEqual(pairReadings('早い／速い', 'はやい'), { readings: ['はやい', 'はやい'], more: [] });
  assert.deepEqual(pairReadings('力', 'ちから／りょく'), { readings: ['ちから'], more: ['りょく'] });
});

test('every word of the site keeps its writing and its reading, and fits over its kanji', async () => {
  const lexicons = await Promise.all(['verbs', 'modifiers', 'vocabulary'].map((name) => content<LexiconDocument>(name)));
  const counters = await content<CounterDocument>('counters');
  const words = [...collectionDocument.vocabulary, ...lexicons.flatMap(({ entries }) => entries),
    ...counters.entries.flatMap(({ forms, question }) => [...forms, question].flatMap(({ written, readings }) => readings.map((reading) => ({ written, reading }))))];
  for (const word of words) {
    const { readings } = pairReadings(word.written, word.reading);
    word.written.split('／').forEach((written, index) => {
      const parts = split(written, readings[index]);
      assert.equal(parts.map(({ text }) => text).join(''), written);
      assert.equal(parts.map(({ text, reading }) => reading ?? text).join(''), readings[index].replace(/\s/gu, ''), written);
      // Four kana over one square is the most that style.css makes room for.
      for (const { text, reading = '' } of parts) assert.ok([...reading].length <= 4 * [...text].length, `${text}: ${reading}`);
    });
  }
});
