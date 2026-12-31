/**
 * How the recordings say the words, from what the engine was going to say (`kana` in generation.json: ' after the mora
 * where the pitch falls, / between accent phrases). A word in kana can come out cut in two or with the accent of another
 * one, and its letters are still right, so the reading check of scripts/generate-audio.py does not see it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collectionDocument } from '../../tests/collection-fixture.ts';
import { createSiteVocabulary, readSentence } from './sentence-words.ts';
import { parseNavigation, parseStudyDocument } from './validate.ts';
import type { CounterDocument, LexiconDocument } from '../content-types.ts';

const read = (file: string) => readFile(new URL(`../../public/${file}`, import.meta.url), 'utf8');
const { sections } = parseNavigation(await read('content/navigation.json'));
const documents = await Promise.all(sections.filter(({ kind }) => kind !== 'kanji').map(async ({ file }) => parseStudyDocument(await read(file))));
const vocabulary = createSiteVocabulary(collectionDocument, documents.filter((data): data is LexiconDocument => data.kind === 'lexicon'),
  documents.find((data): data is CounterDocument => data.kind === 'counters'));
interface Recording { readonly written: string; readonly reading: string; readonly kana: string }
const recordings = (await Promise.all(['sentences', ...sections.flatMap(({ audio }) => audio ?? [])]
  .map(async (directory) => (JSON.parse(await read(`audio/${directory}/generation.json`)) as { entries: Recording[] }).entries))).flat();

/** How many moras a text in kana has: きょ is one, and ー, っ and ん are one each. */
const moras = (kana: string) => kana.match(/[ぁ-ゖァ-ヶー][ゃゅょぁぃぅぇぉャュョァィゥェォ]?/gu)?.length ?? 0;

/** The accent phrases of a recording: where each starts and the mora after which its pitch falls, counting from the first one. */
function phrasesOf({ kana }: Recording) {
  let start = 0;
  return kana.split('/').map((phrase) => {
    const [before] = phrase.split("'");
    const own = { start, fall: start + moras(before), end: start + moras(phrase) };
    start = own.end;
    return own;
  });
}
/** Where each block of a recording starts and ends, in moras. */
function blocksOf({ reading }: Recording) {
  let start = 0;
  return reading.split(' ').map((block) => ({ block, start, end: start += moras(block) }));
}

test('no word is cut in two', () => {
  const cut: string[] = [];
  for (const recording of recordings) {
    const starts = new Set(phrasesOf(recording).map(({ start }) => start));
    for (const { block, start, end } of blocksOf(recording)) {
      for (let place = start + 1; place < end; place += 1) {
        if (!starts.has(place)) continue;
        // Between the words of a phrase, 男の / 人 and 白い / 犬, and between the figures of a number, 二十 / 一日.
        let before = '';
        for (const character of block) { if (moras(before + character) > place - start) break; before += character; }
        if (!/(?:の|と|い|じゅう)$/u.test(before)) cut.push(`${recording.written}: ${recording.kana}`);
      }
    }
  }
  assert.deepEqual(cut, []);
});

test('a word has the same accent in every sentence', () => {
  const accents = new Map<string, Map<number, string>>();
  for (const recording of recordings) {
    const phrases = phrasesOf(recording);
    const places = blocksOf(recording);
    const starts = recording.written.split(' ').reduce<number[]>((all, block, index, blocks) => [...all, index ? all[index - 1] + blocks[index - 1].length : 0], []);
    for (const { written, reading, inflection, start, owners } of readSentence(recording, vocabulary).words) {
      const index = starts.indexOf(start);
      const place = places[index];
      // Verbs and adjectives change it with their form. Inside a phrase, a word can lose it to the one before.
      if (inflection || owners.length === 0 || !place || !place.block.startsWith(reading)) continue;
      const phrase = phrases.find((one) => one.start === place.start);
      const length = moras(reading);
      // 子どもたち and 千円さつ are other words, with their own accent.
      if (/^(?:たち|さつ)/u.test(place.block.slice(reading.length))) continue;
      // On its own, a fall after the last mora cannot be told from none.
      if (!phrase || place.end - place.start === length) continue;
      const fall = phrase.fall === phrase.end || phrase.fall > place.start + length ? 0 : phrase.fall - place.start;
      const known = accents.get(written) ?? new Map<number, string>();
      accents.set(written, known.set(fall, known.get(fall) ?? recording.written));
    }
  }
  assert.ok(accents.size > 200);
  const mixed = [...accents].filter(([written, falls]) => falls.size > 1).map(([written, falls]) => `${written}: ${[...falls].map(([fall, sentence]) => `[${fall}] ${sentence}`).join(' ')}`);
  assert.deepEqual(mixed, []);
});
