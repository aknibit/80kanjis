import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCollection } from './collection.ts';
import { kanjiSentencesFile, parseKanjiSentences, parseNavigation, parseStudyDocument } from './content.ts';
import { createWordGuide, type GuidedUse } from './word-guide.ts';
import type { ContentExample, CounterDocument, LexiconDocument } from '../content-types.ts';

const read = (file: string) => readFile(new URL(`../../public/${file}`, import.meta.url), 'utf8');
const navigation = parseNavigation(await read('content/navigation.json'));
const collection = parseCollection(await read('collection.json'));
const documents = await Promise.all(navigation.sections.filter(({ kind }) => kind !== 'kanji' && kind !== 'kana')
  .map(async ({ file }) => parseStudyDocument(await read(file))));
const lexicons = documents.filter((data): data is LexiconDocument => data.kind === 'lexicon');
const counters = documents.find((data): data is CounterDocument => data.kind === 'counters')!;
const guide = createWordGuide(collection, documents);

type Sentence = Pick<ContentExample, 'written' | 'reading'>;
const solid = (sentence: Sentence) => sentence.written.replace(/\s/gu, '');
/** The word at a character of a sentence: at the first `text` in it. */
const at = (sentence: Sentence, text: string) => guide.wordAt(sentence, solid(sentence).indexOf(text));
const said = (sentence: Sentence, use: GuidedUse | undefined) => use && solid(sentence).slice(use.start, use.end);
const meanings = (word: { readonly senses: readonly { readonly meaning: string }[] } | undefined) => word?.senses.map(({ meaning }) => meaning);

test('every word of the lists has a card', () => {
  const missing = [
    ...collection.vocabulary.filter(({ written, reading }) => !guide.word(written, reading)),
    ...lexicons.flatMap(({ entries }) => entries.filter(({ written, reading }) => !guide.word(written, reading))),
    ...counters.entries.flatMap(({ forms, question }) => [...forms, question].filter(({ written, readings }) => !guide.word(written, readings[0]))),
  ].map(({ written }) => written);
  assert.deepEqual(missing, []);
});

test('the forms of the examples are the ones that the content declares', () => {
  const wrong: string[] = [];
  let checked = 0;
  for (const { entries } of lexicons) {
    for (const { written, reading, examples = [] } of entries) {
      // An entry and its twin, 見ます and 見る, are the same word.
      const own = new Set([...written.split('／').flatMap((one) => guide.word(one, reading)?.entries ?? []), ...guide.word(written, reading)!.entries].map(({ id }) => id));
      for (const example of examples) {
        if (!example.form) continue;
        checked += 1;
        const found = [...solid(example)].some((_, place) => {
          const use = guide.wordAt(example, place);
          return use?.form === example.form && use.entries.some(({ id }) => own.has(id));
        });
        if (!found) wrong.push(`${example.written} (${example.form})`);
      }
    }
  }
  assert.ok(checked > 500);
  assert.deepEqual(wrong, []);
});

test('nearly every square of the kanji sentences has a word, and its characters are inside the sentence', async () => {
  const { entries } = parseKanjiSentences(await read(kanjiSentencesFile), collection.kanji.map(({ character }) => character));
  let squares = 0;
  let known = 0;
  for (const sentence of entries.flatMap(({ simple, advanced }) => [...simple, ...advanced])) {
    [...solid(sentence)].forEach((_, place) => {
      squares += 1;
      const use = guide.wordAt(sentence, place);
      if (!use) return;
      known += 1;
      assert.ok(use.start < use.end && use.end <= solid(sentence).length && use.blocks.length > 0, sentence.written);
    });
  }
  assert.ok(known / squares > .95, `${known} de ${squares}`);
});

test('a word is found from its ending, its particle and the block that goes on with it', () => {
  const karaoke = { written: 'きのうの カラオケは 楽しくなかったです。', reading: 'きのうの カラオケは たのしくなかったです。' };
  const fun = at(karaoke, 'かった');
  assert.equal(fun?.written, '楽しい');
  assert.equal(fun?.form, 'past-negative');
  assert.equal(said(karaoke, fun), '楽しくなかったです');
  assert.deepEqual(fun?.blocks, [2]);
  const particle = at(karaoke, 'は');
  assert.equal(particle?.written, 'カラオケ');
  assert.equal(said(karaoke, particle), 'カラオケ');

  const quiet = { written: 'この 町は 静かでは ありません。', reading: 'この まちは しずかでは ありません。' };
  assert.equal(at(quiet, 'ありません')?.written, '静か');
  assert.equal(said(quiet, at(quiet, '静')), '静かではありません');
  assert.deepEqual(at(quiet, '静')?.blocks, [2, 3]);
  assert.equal(guide.wordAt(quiet, 0), undefined);

  const lend = { written: 'ペンを かして ください。', reading: 'ペンを かして ください。' };
  assert.equal(at(lend, 'ください')?.form, 'request');
  assert.equal(said(lend, at(lend, 'か')), 'かしてください');
});

test('今 is not found in 今日', () => {
  const today = { written: '今日は 日よう日です。', reading: 'きょうは にちようびです。' };
  assert.equal(at(today, '今')?.written, '今日');
});

test('everything that a word means shows, without saying the same twice', () => {
  assert.deepEqual(meanings(guide.word('二つ', 'ふたつ')), ['dos cosas', 'Objetos en general']);
  assert.deepEqual(meanings(guide.word('青い', 'あおい')), ['azul (a veces verde)']);
  assert.equal(guide.word('休みます', 'やすみます')?.senses.length, 2);
  // Its two entries, each with everything about it; those of a word and its twin are one.
  assert.deepEqual(guide.word('二つ', 'ふたつ')?.entries.map(({ written }) => written), ['二つ', '〜つ']);
  assert.equal(guide.word('休みます', 'やすみます')?.entries.length, 1);
});

test('what helps to use a word: its other form, writing and reading, its kanji and its recording', () => {
  assert.deepEqual(guide.word('見ます', 'みます')?.twin, { written: '見る', reading: 'みる', form: 'dictionary' });
  assert.equal(guide.word('見る', 'みる')?.twin?.form, 'polite');
  assert.deepEqual(guide.word('まん月', 'まんげつ')?.alsoWritten, ['満月']);
  const ten = guide.word('十本', 'じゅっぽん');
  assert.deepEqual(ten?.alsoRead, ['じっぽん']);
  assert.equal(ten?.special, true);
  assert.deepEqual(ten?.kanji.map(({ definition }) => definition.character), ['十', '本']);
  assert.equal(guide.word('見ます', 'みます')?.recording, undefined);
  assert.equal(guide.word('見る', 'みる')?.recording?.written, '見る');
});
