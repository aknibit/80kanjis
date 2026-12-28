/**
 * What the site knows of a word that is written on a page, for its card (word-card.ts): everything that it can mean, the
 * form that a sentence puts it in and its kanji. It reads the sentence as the search and npm run check:content do
 * (sentence-words.ts), so that 今 is not found in 今日. Nothing here touches the page.
 */
import type { ContentExample, CounterDocument, ExampleForm, Inflection, LexiconDocument, StudyDocument } from '../content-types.ts';
import type { CollectionDocument, Difficulty, Vocabulary } from '../types.ts';
import { exampleForms, politeForm } from './content.ts';
import { createKanjiReferences, type KanjiReference } from './kanji-reference.ts';
import { createSiteVocabulary, hiragana, pairs, readSentence, type UsedWord } from './sentence-words.ts';
import { vocabularyItemId } from './study-catalog.ts';

export type WordKind = 'verb' | 'i-adjective' | 'na-adjective' | 'adverb' | 'counter' | 'number';
/** The four polite forms of the course and the other endings that the sentences use. */
export type WordForm = ExampleForm | 'invitation' | 'proposal' | 'request' | 'ongoing';

/** What an entry says of the word. */
export interface WordSense {
  /** The id of the entry, which opens everything about it (`?word=`). */
  readonly id: string;
  /** As the entry writes it: テニスをします for します, 〜つ for 二つ. */
  readonly written: string;
  readonly meaning: string;
  /** Who says it or when; what a counter counts. */
  readonly note?: string;
  readonly difficulty: Difficulty | null;
  readonly kind?: WordKind;
}

export interface GuidedWord {
  /** As the site teaches it, 楽しい for 楽しくなかったです, and how that reads. */
  readonly written: string;
  readonly reading: string;
  /** All of them, without repeating what two entries say the same. */
  readonly senses: readonly WordSense[];
  /** The entries that they come from, one of each word: 見ます is also 見る. */
  readonly entries: readonly Pick<WordSense, 'id' | 'written'>[];
  /** The words that it is made of: 写真, in 写真を撮ります. */
  readonly parts: readonly WordSense[];
  /** A verb in dictionary form, 見る for 見ます, or the other way round. */
  readonly twin?: { readonly written: string; readonly reading: string; readonly form: 'dictionary' | 'polite' };
  /** Other ways to write it, 満月 for まん月, and, for a counter, to read it: じっぽん for じゅっぽん. */
  readonly alsoWritten: readonly string[];
  readonly alsoRead: readonly string[];
  /** A counter form that does not read as the others do. */
  readonly special: boolean;
  /** Those with a window of their own, in the order in which they are written. */
  readonly kanji: readonly KanjiReference[];
  /** The word of the collection that sounds like it, which has a recording. */
  readonly recording?: Vocabulary;
}

export interface GuidedUse extends GuidedWord {
  readonly form?: WordForm;
  /** Its characters in the sentence without spaces, its ending included, from `start` to before `end`. */
  readonly start: number;
  readonly end: number;
  /** Its blocks, by their place between spaces. */
  readonly blocks: readonly number[];
}

export interface WordGuide {
  /** A word of a list, as its entry writes and reads it. */
  word(written: string, reading: string): GuidedWord | undefined;
  /** The word that a character of a sentence is part of, or goes with: 町 for the は of 町は. The spaces do not count. */
  wordAt(sentence: Pick<ContentExample, 'written' | 'reading'>, character: number): GuidedUse | undefined;
}

/** An entry of any section, as the guide needs it. */
interface Entry extends WordSense {
  readonly reading: string;
  readonly sameAs?: string;
}

const punctuation = /\p{P}+$/u;
const inflections: Readonly<Record<NonNullable<UsedWord['inflection']>, Inflection>> = { verb: 'verb', i: 'i-adjective', na: 'na-adjective' };

/** The meanings that a text gives, to compare two: «día libre/festivo» says the same as «día libre o festivo». */
const gist = (meaning: string) => new Set(meaning.toLocaleLowerCase('es').replace(/\([^)]*\)/gu, '').split(/[/;,·]| o /u).map((part) => part.trim()).filter(Boolean));

/** Without the ones that another already says, whose note stays: «temprano», beside «temprano/rápido». */
function distinct(senses: readonly WordSense[]): WordSense[] {
  const kept: WordSense[] = [];
  for (const sense of senses) {
    const own = gist(sense.meaning);
    const same = kept.findIndex((other) => {
      const said = gist(other.meaning);
      const [few, many] = own.size < said.size ? [own, said] : [said, own];
      return (other.kind === 'counter') === (sense.kind === 'counter') && [...few].every((part) => many.has(part));
    });
    if (same === -1) {
      kept.push(sense);
      continue;
    }
    const other = kept[same];
    // The entry stays the first one, which is the closest; of the two texts, the one that says more.
    const more = own.size > gist(other.meaning).size || (own.size === gist(other.meaning).size && sense.meaning.includes('('));
    kept[same] = { ...other, meaning: more ? sense.meaning : other.meaning, note: other.note ?? sense.note, kind: other.kind ?? sense.kind };
  }
  return kept;
}

export function createWordGuide(collection: CollectionDocument, documents: readonly StudyDocument[]): WordGuide {
  const lexicons = documents.filter((data): data is LexiconDocument => data.kind === 'lexicon');
  const counters = documents.find((data): data is CounterDocument => data.kind === 'counters');
  const vocabulary = createSiteVocabulary(collection, lexicons, counters);
  const references = createKanjiReferences(collection);
  const collected = new Map(collection.vocabulary.map((word) => [vocabularyItemId(word.written) as string, word]));

  const entries = new Map<string, Entry>();
  /** The ids of the entries of each way to write and read a word. */
  const written = new Map<string, string[]>();
  const keyOf = (text: string, reading: string) => `${text.replace(/\s/gu, '')}:${hiragana(reading).replace(/\s/gu, '')}`;
  const index = (id: string, text: string, reading: string) => {
    const key = keyOf(text, reading);
    const known = written.get(key);
    if (!known) written.set(key, [id]);
    else if (!known.includes(id)) known.push(id);
  };
  // The entries that are one word, 見ます and 見る, by the id of each.
  const twins = new Map<string, string>();

  for (const word of collection.vocabulary) {
    const id = vocabularyItemId(word.written);
    entries.set(id, { id, written: word.written, reading: word.reading, meaning: word.meaning, difficulty: word.difficulty, kind: word.inflection });
    index(id, word.written, word.reading);
  }
  for (const { groups, entries: own } of lexicons) {
    const kinds = new Map(groups.map((group) => [group.id, group.inflection ?? group.use]));
    for (const { id, written: text, reading, meaning, note, difficulty, group, sameAs } of own) {
      entries.set(id, { id, written: text, reading, meaning, note, difficulty, kind: kinds.get(group), sameAs });
      index(id, text, reading);
      for (const [one, sound] of pairs(text, reading)) index(id, one, sound);
      if (sameAs) {
        twins.set(id, sameAs);
        twins.set(sameAs, id);
      }
    }
  }
  for (const { id, type, written: text, title, description, difficulty, endings, forms, question } of counters?.entries ?? []) {
    entries.set(id, { id, written: text, reading: endings.join('／'), meaning: title, note: description, difficulty, kind: type });
    for (const form of [...forms, question]) for (const reading of form.readings) index(id, form.written, reading);
  }
  const counterForm = (id: string, text: string, reading: string) => {
    const counter = counters?.entries.find((entry) => entry.id === id);
    return counter && [...counter.forms, { ...counter.question, special: false }]
      .find((form) => form.written === text && form.readings.some((own) => hiragana(own) === hiragana(reading)));
  };

  function guided(text: string, reading: string, ids: readonly string[], partIds: readonly string[] = []): GuidedWord | undefined {
    // Its other entry may not be written the same way, so the search by the writing does not find it.
    const found = [...new Set(ids.flatMap((id) => [id, ...twins.has(id) ? [twins.get(id)!] : []]))].flatMap((id) => entries.get(id) ?? []);
    if (found.length === 0) return undefined;
    // First what it means here, an expression of the sentence (テニスをします); last, how to count with it.
    const place = ({ kind, written: own }: Entry) => (kind === 'counter' || kind === 'number' ? 2 : own.length > text.length && own.endsWith(text) ? 0 : 1);
    const ordered = [...found].sort((a, b) => place(a) - place(b));
    const others = ordered.filter((entry) => twins.has(entry.id) && keyOf(entry.written, entry.reading) !== keyOf(text, reading));
    const same = (entry: Entry) => hiragana(entry.reading) === hiragana(reading);
    const verb = others.find((entry) => entry.kind === 'verb' && !same(entry));
    const forms = found.flatMap(({ id }) => counterForm(id, text, reading) ?? []);
    const recording = found.map(({ id }) => collected.get(id)).find((word) => word && hiragana(word.reading) === hiragana(reading));
    return {
      written: text, reading,
      senses: distinct(ordered.map(({ id, written: own, meaning, note, difficulty, kind }) => ({ id, written: own, meaning, note, difficulty, kind }))),
      entries: ordered.filter(({ id }, place) => !ordered.slice(0, place).some((before) => twins.get(before.id) === id)).map(({ id, written: own }) => ({ id, written: own })),
      parts: partIds.filter((id) => !ids.includes(id)).flatMap((id) => entries.get(id) ?? []),
      twin: verb && { written: verb.written, reading: verb.reading, form: verb.written.endsWith('ます') ? 'polite' : 'dictionary' },
      alsoWritten: [...new Set(others.filter(same).map((entry) => entry.written))].filter((own) => own !== text),
      alsoRead: [...new Set(forms.flatMap(({ readings }) => readings))].filter((own) => own !== reading),
      special: forms.some(({ special }) => special),
      kanji: [...new Set(text)].flatMap((character) => references.get(character) ?? []),
      recording,
    };
  }

  return {
    word(text, reading) {
      const ids = written.get(keyOf(text, reading));
      return ids && guided(text, reading, ids);
    },
    wordAt(sentence, character) {
      const { words } = readSentence(sentence, vocabulary);
      const blocks = sentence.written.trim().split(/\s+/u);
      const solid = blocks.join('');
      const starts = blocks.map((_, place) => blocks.slice(0, place).join('').length);
      const places = blocks.flatMap((block, place) => Array.from(block, () => place));
      const blockOf = (at: number) => places[at];
      const uses = words.filter(({ owners }) => owners.length > 0).sort((a, b) => a.start - b.start).map((word) => {
        const { form, end } = endingOf(word, solid, blocks, starts, blockOf(word.end - 1));
        const next = Math.min(...words.filter(({ start }) => start >= word.end).map(({ start }) => start), solid.length);
        const last = Math.max(word.end, Math.min(end, next));
        return { word, form, end: last, blocks: [...new Set([...word.blocks, ...places.slice(word.start, last)])] };
      });
      const block = blockOf(character);
      // A particle goes with the word before it, and what comes before a word, with it.
      const use = uses.find(({ word, end }) => word.start <= character && character < end)
        ?? uses.filter(({ word }) => word.start <= character && blockOf(word.end - 1) === block).at(-1)
        ?? uses.find(({ word }) => blockOf(word.start) === block);
      if (!use) return undefined;
      const { word } = use;
      const found = guided(word.written, word.reading, word.owners, word.parts);
      return found && { ...found, form: use.form, start: word.start, end: use.end, blocks: use.blocks };
    },
  };
}

/** The form of a word in its sentence, and where its ending ends: 楽しくなかったです, 静かでは ありません, 貸して ください. */
function endingOf({ written, inflection, start, end }: UsedWord, solid: string, blocks: readonly string[], starts: readonly number[],
  block: number): { readonly form?: WordForm; readonly end: number } {
  if (!inflection) return { end };
  const own = starts[block] + blocks[block].replace(punctuation, '').length;
  if (inflection !== 'verb') {
    // The longest: べんりではありません is also the start of べんりではありませんでした.
    const [found] = exampleForms.map((form) => ({ form, end: start + politeForm(written, inflections[inflection], form).length }))
      .filter((option) => solid.startsWith(politeForm(written, inflections[inflection], option.form), start)).sort((a, b) => b.end - a.end);
    return found ?? { end: inflection === 'i' ? own : end };
  }
  // 〜て ください and 〜て います are two blocks.
  const helper = /[てで]$/u.test(blocks[block]) ? /^(?:ください|い(?:ます|ました|ません(?:でした)?))/u.exec(blocks[block + 1] ?? '')?.[0] : undefined;
  const whole = helper ? starts[block + 1] + helper.length : own;
  if (helper === 'ください') return { form: 'request', end: whole };
  if (helper && !written.endsWith('ています')) return { form: 'ongoing', end: whole };
  const [ending] = /ませんでした|ませんか|ません|ました|ましょう|ます/u.exec(solid.slice(start, whole)) ?? [];
  const forms: Readonly<Record<string, WordForm>> = { ませんでした: 'past-negative', ませんか: 'invitation', ません: 'present-negative', ました: 'past-affirmative',
    ましょう: 'proposal', ます: 'present-affirmative' };
  return { form: ending === undefined ? undefined : forms[ending], end: whole };
}
