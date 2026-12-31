/**
 * What the whole site has about a search: a list of results of every section, the closest first, and, for the one
 * picked, the words and the sentences around it; with a level chosen, only what is of that level. A page only looks in itself and for the text as it is; this
 * forgives letters and slips, and goes through the Japanese, so «comer» finds 食べます and, with it, the sentences that
 * say «comí» or «como». The search bar shows it under the box (search-related.ts). Nothing here touches the page.
 */
import type { CounterDocument, CounterEntry, KanaEntry, KanjiSentencesDocument, LexiconDocument, LexiconEntry, NavigationSection, StudyDocument, StudySentence } from '../content-types.ts';
import type { CollectionDocument, Difficulty, Kanji } from '../types.ts';
import { counterSentenceAudioFile, exampleAudioFile, sentenceAudioDirectory, sentenceAudioFile, wordAudioFile } from './audio.ts';
import { collectionRows } from './collection.ts';
import { difficulties, searchContent } from './content.ts';
import { fit, type Fit } from './fuzzy.ts';
import { loosely, romajiOf, spelledHere } from './romaji.ts';
import { getRowDifficulty, matchesRowDifficulty, type RowDifficultyFilter } from './row-difficulty.ts';
import { createKanjiSearch, normalizeSearch } from './search.ts';
import { createSiteVocabulary, readSentence } from './sentence-words.ts';
import { kanjiItemId, vocabularyItemId } from './study-catalog.ts';

export type RelatedKind = 'kanji' | 'word' | 'counter' | 'kana';

export interface RelatedEntry {
  /** What its section calls it on the page: `word:水玉`, `kanji:水` or the id of the entry. */
  readonly id: string;
  readonly kind: RelatedKind;
  /** The id of its section. Support kanji have none of their own: they only open their window. */
  readonly section: string;
  /** The part of its section it is in, when the section names several: Adverbios, in «Adjetivos y adverbios». */
  readonly shelf?: string;
  readonly written: string;
  readonly reading: string;
  readonly meaning: string;
  /** Who says it or when, which tells ちち from おとうさん. */
  readonly note?: string;
  /** Kana have no level, and an entry can still be unmarked. */
  readonly difficulty: Difficulty | null;
  /** The recording of the word, in the folder of the words of the collection: only they, and the entries that are one, have it. */
  readonly recording?: string;
}

export interface RelatedSentence extends StudySentence {
  /** Its recording: the folder of public/audio/ and the file. */
  readonly directory: string;
  readonly file: string;
}

/** An entry of the list, with what makes it one: fuego by its start, ふね because it sounds fune. */
export interface RelatedResult {
  readonly entry: RelatedEntry;
  /** Where the letters typed are: in a text in Spanish, in how it sounds, in how it is written or only in its sentences. */
  readonly on: 'meaning' | 'sound' | 'written' | 'sentence';
  /** That text, from the meaning they are in: `entry.written` when they are in the writing. */
  readonly text: string;
  /** The letters typed, by their position in `text`; none when it is another form of the same word. */
  readonly marks: readonly number[];
}

/** What is around a result. */
export interface RelatedDetail {
  /** The kanji it is written with that have a window of their own, unless it is one itself. */
  readonly kanji: readonly RelatedEntry[];
  /** The words that share its kanji or its meaning, the closest first; those that start with it, if it is a kana. */
  readonly words: readonly RelatedEntry[];
  /** The sentences that use it, first the ones that also say what was searched. */
  readonly sentences: readonly RelatedSentence[];
  /** The ones that the chosen level leaves out. */
  readonly otherSentences: readonly RelatedSentence[];
  /** Whether a block of a sentence, between spaces, is what they are about. */
  marks(block: string): boolean;
}

export interface Related {
  /** What was looked for: the search, or the closest one to it that finds something (agau, agua). */
  readonly query: string;
  readonly corrected: boolean;
  /** The closest first, `resultLimit` at most. None when everything there is is of another level. */
  readonly results: readonly RelatedResult[];
  /** With a level chosen, how many results there are of each one. */
  readonly levels: ReadonlyMap<Difficulty, number>;
  /** How many matches each section shows for the same search and level. */
  readonly sections: ReadonlyMap<string, number>;
  detail(result: RelatedResult): RelatedDetail;
}

/** More than these and nobody looks: it is better to type another letter. */
export const resultLimit = 60;

/** What the index is made of. Whatever did not load is left out, and the rest still works. */
export interface RelatedSources {
  readonly collection?: CollectionDocument;
  readonly sentences?: KanjiSentencesDocument;
  readonly sections: readonly { readonly section: NavigationSection; readonly data: StudyDocument }[];
}

/** Where a link to an entry goes: its section, the search that shows it there and, if it has to change, the level. */
export interface RelatedAddress {
  readonly section: string;
  readonly query: string;
  readonly everyLevel: boolean;
}

export interface RelatedIndex {
  /** What there is about a search, only of a level if there is one, or null when there is nothing of any. */
  find(query: string, level?: Difficulty | null): Related | null;
  /** An entry by its id, of any level, with what is around it and no search: what an address asks for. */
  about(id: string, level?: Difficulty | null): { readonly entry: RelatedEntry; readonly detail: RelatedDetail } | null;
  addressOf(entry: RelatedEntry, query: string, level: RowDifficultyFilter): RelatedAddress;
}

// How well a text matches. Four and a half or more is what was asked for; three or more, about it. Under that, a fit of
// its letters (fuzzy.ts), from the start of a word to the ones that skip some. Whatever breaks a tie never takes a result
// from one of these steps to the next.
const match = {
  meaning: 6, writing: 6, plural: 5.8, kana: 5.75, sound: 5.2, reading: 5, romaji: 4.9, dictionary: 4.7, onyomi: 4.6, adjective: 4.5,
  word: 4, starts: 3.6, loose: 3.4, inflected: 3.3, contains: 3.2, gender: 3.1, spelling: 2.95, kanjiOf: 2.5,
} as const;
const exact = 4.5;
const good = 3;
const fits: Readonly<Record<Fit['kind'], number>> = { same: 2.9, start: 2, inside: 1, skipped: .05 };
const stepOf = (quality: number) => (quality >= exact ? 4 : quality >= good ? 3 : Math.floor(quality));

const han = /\p{Script=Han}/u;
const latin = /^[a-z0-9]/;
const lone = /^[一二三四五六七八九十百千万何]$/u;
// A number in figures is its kanji.
const digits = new Map([['1', '一'], ['2', '二'], ['3', '三'], ['4', '四'], ['5', '五'], ['6', '六'], ['7', '七'], ['8', '八'], ['9', '九'],
  ['10', '十'], ['100', '百'], ['1000', '千'], ['10000', '万']]);
// Words that say nothing on their own: «el perro» looks for perro.
const fillers = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'en', 'con', 'por', 'para', 'que', 'se', 'mi', 'tu', 'su', 'y', 'o']);

const compact = (text: string) => normalizeSearch(text).replace(/\s/gu, '');
/** 家／内 and とりにく／チキン are two ways to write or read a word. */
const variants = (text: string) => normalizeSearch(text).split('/').map((part) => part.replace(/\s/gu, '')).filter(Boolean);
const kanjiOf = (text: string) => [...text].filter((character) => han.test(character));

/** The spellings a Spanish word shares with its singular: libros, libro; meses, mes; lápices, lápiz. */
function numbers(word: string): string[] {
  const result = [word];
  if (word.length > 3 && word.endsWith('s')) result.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith('es')) result.push(word.slice(0, -2));
  if (word.length > 4 && word.endsWith('ces')) result.push(`${word.slice(0, -3)}z`);
  return result;
}
const sameWord = (one: string, other: string) => {
  if (one === other) return true;
  const spellings = numbers(other);
  return numbers(one).some((spelling) => spellings.includes(spelling));
};
/** rojo and roja, amigos and amiga. */
const gender = (word: string) => (/[ao]s?$/u.test(word) && word.length > 3 ? word.replace(/[ao]s?$/u, '') : null);
const sameButGender = (one: string, other: string) => gender(one) !== null && gender(one) === gender(other);

/** A Spanish text ready to compare: its meanings, without what is in brackets, and all of its words. */
interface SpanishText { readonly meanings: readonly string[]; readonly words: readonly string[] }
const wordsOf = (text: string) => text.split(/[^a-z0-9]+/u).filter(Boolean);

/** A word of a text in Spanish, normalized, and where it is. */
interface Token {
  readonly word: string;
  readonly text: string;
  readonly at: number;
  /** Where the meaning it belongs to starts: in «libro · origen», the one of origen. */
  readonly from: number;
  /** Whether it is the first word that says something there: fuego, but not the Fuji of «monte Fuji». */
  readonly leads: boolean;
}
function tokensOf(texts: readonly string[]): Token[] {
  return texts.flatMap((text) => {
    let from = -1;
    let led = false;
    let end = 0;
    const tokens: Token[] = [];
    for (const { 0: original, index: at } of text.matchAll(/[\p{L}\p{N}]+/gu)) {
      const between = text.slice(end, at);
      if (from < 0 || /[/,;·]/u.test(between)) { from = at; led = false; }
      if (between.includes('(')) led = true;
      end = at + original.length;
      const word = normalizeSearch(original);
      // Not Japanese, nor the plural of «mucho(s)».
      if (!latin.test(word) || word.length !== original.length || /^[a-z]$/u.test(word)) continue;
      const telling = !fillers.has(word);
      tokens.push({ word, text, at, from, leads: telling && !led });
      led ||= telling;
    }
    return tokens;
  });
}
function spanish(...texts: string[]): SpanishText {
  const all = texts.map(normalizeSearch);
  return {
    meanings: all.flatMap((text) => text.replace(/\([^)]*\)/gu, ' ').split(/[/,;·]/u)).map((text) => wordsOf(text).join(' ')).filter(Boolean),
    words: all.flatMap(wordsOf),
  };
}

/**
 * What the dictionary form of a verb in 〜ます can be, written or read: 食べます, 食べる; 飲みます, 飲む. Its group is not in
 * the content, so there can be one that does not exist (飲みる), which nobody looks for.
 */
function dictionaryForms(texts: readonly string[]): string[] {
  const steps = new Map([...'いうきくぎぐしすちつにぬびぶみむりる'].flatMap((kana, index, all) => (index % 2 === 0 ? [[kana, all[index + 1]] as const] : [])));
  return texts.filter((text) => text.endsWith('ます') && text.length > 2).flatMap((text) => {
    const stem = text.slice(0, -2);
    const last = stem.at(-1)!;
    const forms = [`${stem}る`];
    if (stem.endsWith('し')) forms.push(`${stem.slice(0, -1)}する`);
    if (stem === 'き') forms.push('くる');
    if (steps.has(last)) forms.push(stem.slice(0, -1) + steps.get(last)!);
    return forms;
  });
}

/** The longest piece of writing that two words have in common. */
function sharedLength(one: string, other: string): number {
  let longest = 0;
  for (let start = 0; start < one.length; start += 1) {
    while (start + longest < one.length && other.includes(one.slice(start, start + longest + 1))) longest += 1;
  }
  return longest;
}

/** A term of the search. `romaji` is how it sounds, if it is in Latin letters or in kana, and `loose`, without its lengths. */
interface Term { readonly text: string; readonly romaji: string; readonly loose: string }

function spanishMatch({ text }: Term, target: SpanishText): number {
  // On their own, an article or a letter are the beginning of something.
  if (text.length < 2 || fillers.has(text)) return 0;
  if (target.words.some((word) => sameWord(word, text) || (text.endsWith('r') && word === `${text}se`))) return match.word;
  return target.words.some((word) => sameButGender(word, text)) ? match.gender : 0;
}

/** The best place of an entry for the letters typed, whatever they fit: a meaning, its sound or its writing in kana. */
interface Place { readonly fit: Fit; readonly value: number; readonly token?: Token; readonly sound?: string }
function placeOf({ text, romaji }: Term, item: IndexedEntry): Place | null {
  let best: Place | null = null;
  const consider = (found: Fit | null, less: number, where: Pick<Place, 'token' | 'sound'>) => {
    if (!found) return;
    // A kanji is not a word because one of its readings starts so: 二, futa, goes after everything that «fu» looks for.
    const value = fits[found.kind] + Math.max(.01, found.closeness - less) * .9 - (where.sound !== undefined && item.entry.kind === 'kanji' ? .95 : 0);
    if (value > 0 && (!best || value > best.value)) best = { fit: found, value, ...where };
  };
  if (latin.test(text)) {
    for (const token of item.tokens) if (!fillers.has(token.word)) consider(fit(text, token.word), token.leads ? 0 : .3, { token });
    for (const sound of item.romaji) consider(fit(romaji, sound), 0, { sound });
  } else if (!han.test(text)) for (const sound of item.readings) consider(fit(text, sound), 0, { sound });
  return best;
}

interface IndexedEntry {
  readonly entry: RelatedEntry;
  readonly spanish: SpanishText;
  readonly tokens: readonly Token[];
  readonly written: readonly string[];
  readonly readings: readonly string[];
  readonly onyomi: readonly string[];
  /** Its readings in Latin letters, also as the content writes them (terebi o mimasu), and without their lengths. */
  readonly romaji: readonly string[];
  readonly loose: readonly string[];
  /** A verb in dictionary form, which the site teaches in 〜ます: 食べる, たべる. */
  readonly dictionary: readonly string[];
  readonly kanji: readonly string[];
  /** Its meanings change with the gender: roja finds rojo. */
  readonly adjective: boolean;
  /** Ties: the entry that is a word on its own, and the easiest. */
  readonly bonus: number;
}
/** The sentences that use an entry and, in each one, the blocks that say it. */
type Uses = ReadonlyMap<IndexedSentence, readonly string[]>;
interface IndexedSentence {
  readonly sentence: RelatedSentence;
  readonly spanish: SpanishText;
  readonly compact: string;
  readonly blocks: readonly string[];
  readonly romaji: readonly string[];
  /** The entry it is an example of. */
  readonly owner: string;
  /** The order of its owner: simple before advanced. */
  readonly order: number;
  /** One of the four forms of a verb or an adjective, which are always together. */
  readonly form: boolean;
}

/** Kana have no level, so no level leaves them out. */
const atLevel = ({ kind, difficulty }: RelatedEntry, level: Difficulty | null) => level === null || kind === 'kana' || difficulty === level;

const levels: Record<Difficulty, number> = { easy: .2, medium: .1, hard: 0 };
const ease = (difficulty: Difficulty | null) => (difficulty === null ? 0 : levels[difficulty]);

/** How well an entry answers one term. */
function entryMatch(term: Term, item: IndexedEntry): number {
  const { text, romaji, loose } = term;
  if (latin.test(text)) {
    if (item.entry.kind === 'kana') {
      if (item.romaji.includes(romaji)) return match.kana;
      // Not a syllable yet: sh is し, しゃ, しゅ and しょ.
      return /^[^aeiou]+$/u.test(romaji) && item.romaji.some((sound) => sound.startsWith(romaji)) ? match.sound : 0;
    }
    const byReading = item.romaji.includes(romaji) ? match.romaji
      : item.dictionary.some((reading) => romajiOf(reading) === romaji) ? match.dictionary - .1
        : item.onyomi.some((reading) => romajiOf(reading) === romaji) ? match.onyomi - .1
          : loose.length > 2 && item.loose.includes(loose) ? match.loose : 0;
    return Math.max(byReading, spanishMatch(term, item.spanish)) || (placeOf(term, item)?.value ?? 0);
  }
  if (item.written.includes(text)) return item.entry.kind === 'kana' ? match.kana : match.writing;
  if (item.entry.kind === 'kana') return 0;
  if (item.readings.includes(text)) return match.reading;
  if (item.dictionary.includes(text)) return match.dictionary;
  if (item.onyomi.includes(text)) return match.onyomi;
  const long = han.test(text) || text.length > 1;
  if (long && [...item.written, ...item.readings].some((value) => value.startsWith(text))) return match.starts;
  if (long && item.written.some((value) => value.includes(text))) return match.contains;
  // 食べました is not an entry, but it starts like 食べます. The site writes some kanji in kana (水よう日), so a word can have
  // all the kanji of the search but one. When there is not even that, each kanji of the search.
  if (!han.test(text)) return loose.length > 2 && item.loose.includes(loose) ? match.loose : placeOf(term, item)?.value ?? 0;
  if (item.written.some((value) => value.endsWith('ます') && value.length > 3 && text.startsWith(value.slice(0, -2)))) return match.inflected;
  // The first kanji of the search goes first.
  if (item.entry.kind === 'kanji') return text.includes(item.entry.written) ? match.kanjiOf - text.indexOf(item.entry.written) / 100 : 0;
  return item.kanji.length > 1 && item.kanji.every((character) => text.includes(character)) ? match.spelling + item.written[0].length / 100 : 0;
}

function sentenceMatch(term: Term, item: IndexedSentence): number {
  const { text, romaji } = term;
  if (latin.test(text)) return spanishMatch(term, item.spanish) || (romaji.length > 2 && item.romaji.some((block) => block.startsWith(romaji)) ? match.contains : 0);
  if (han.test(text)) return item.compact.includes(text) ? match.contains : 0;
  return text.length > 1 && item.blocks.some((block) => block.startsWith(text)) ? match.contains : 0;
}

/** All the terms have to match; the worst of them counts. */
function all<T>(terms: readonly Term[], item: T, one: (term: Term, item: T) => number): number {
  let result = Infinity;
  for (const term of terms) {
    result = Math.min(result, one(term, item));
    if (result === 0) return 0;
  }
  return result;
}

interface Found { readonly item: IndexedEntry; readonly quality: number }

/**
 * How many slips there are between what was typed and a word: a letter too many, missing, changed or swapped with the
 * next one. `whole` counts all of the word; `start`, only as far as it was typed (escul, escuela).
 */
export function slips(typed: string, word: string): { readonly whole: number; readonly start: number } {
  let before: number[] = [];
  let last = Array.from({ length: word.length + 1 }, (_, index) => index);
  for (let row = 1; row <= typed.length; row += 1) {
    const next = [row];
    for (let column = 1; column <= word.length; column += 1) {
      const changed = Number(typed[row - 1] !== word[column - 1]);
      next[column] = Math.min(last[column] + 1, next[column - 1] + 1, last[column - 1] + changed);
      if (row > 1 && column > 1 && typed[row - 1] === word[column - 2] && typed[row - 2] === word[column - 1]) {
        next[column] = Math.min(next[column], before[column - 2] + 1);
      }
    }
    before = last;
    last = next;
  }
  return { whole: last[word.length], start: Math.min(...last) };
}

export function createRelatedIndex({ collection, sentences, sections }: RelatedSources): RelatedIndex {
  const entries: IndexedEntry[] = [];
  const contexts: IndexedSentence[] = [];
  const rows: readonly Kanji[] = collection ? collectionRows(collection) : [];
  const searchRows = createKanjiSearch(rows);
  const byId = new Map<string, LexiconEntry | CounterEntry | KanaEntry>();
  // What a slip can be corrected to: the words of the site, in Spanish and as they sound, with how to write them. The
  // ones that only the sentences say count less.
  const known = new Map<string, { readonly text: string; readonly sounds: boolean; readonly rare: boolean }>();
  const learn = (text: string, sounds: boolean, rare = false) => {
    const key = sounds ? romajiOf(compact(text)) : normalizeSearch(text);
    if (key.length > 2 && latin.test(key) && !known.has(key)) known.set(key, { text, sounds, rare });
  };
  const learnSpanish = (text: string, rare = false) => { for (const word of text.split(/[^\p{L}]+/u)) learn(word.toLocaleLowerCase('es'), false, rare); };

  const add = (entry: RelatedEntry, item: Partial<Omit<IndexedEntry, 'entry'>> & Pick<IndexedEntry, 'spanish'>, bonus = 0) => {
    const readings = item.readings ?? variants(entry.reading);
    const romaji = [...new Set([...readings.map(romajiOf), ...item.romaji ?? []])];
    entries.push({ entry, tokens: entry.kind === 'kana' ? [] : tokensOf([entry.meaning]), written: variants(entry.written), onyomi: [], dictionary: [], kanji: [...new Set(kanjiOf(entry.written))],
      adjective: false, bonus: bonus + ease(entry.difficulty), ...item, readings, romaji, loose: romaji.map(loosely) });
    if (entry.kind === 'kana') return;
    learnSpanish(entry.meaning);
    for (const reading of readings) learn(reading, true);
  };
  // The sentences of each entry, from the words that the reader finds in them: 今日は is not a sentence of 今.
  const uses = new Map<string, Map<IndexedSentence, readonly string[]>>();
  const link = (id: string, item: IndexedSentence, blocks: readonly string[]) => {
    const own = uses.get(id) ?? new Map<IndexedSentence, readonly string[]>();
    uses.set(id, own.set(item, [...own.get(item) ?? [], ...blocks]));
  };
  const contents = sections.map(({ data }) => data);
  const vocabulary = createSiteVocabulary(collection, contents.filter((data): data is LexiconDocument => data.kind === 'lexicon'),
    contents.find((data): data is CounterDocument => data.kind === 'counters'));
  // Many entries share a sentence: it shows once.
  const seen = new Set<string>();
  const addSentence = (example: StudySentence, directory: string, file: string, owner: string, order: number) => {
    if (seen.has(example.written)) return;
    seen.add(example.written);
    const written = normalizeSearch(example.written).split(/\s+/u);
    const blocks = normalizeSearch(example.reading).split(/\s+/u);
    const item: IndexedSentence = { sentence: { written: example.written, reading: example.reading, meaning: example.meaning, difficulty: example.difficulty, directory, file },
      spanish: spanish(example.meaning), compact: written.join(''),
      blocks, romaji: blocks.map(romajiOf), owner, order, form: example.form !== undefined };
    contexts.push(item);
    // An example of an entry is one of its sentences, also when it writes it in another way.
    link(owner, item, []);
    for (const word of readSentence(example, vocabulary).words) {
      for (const id of [...word.owners, ...word.parts]) link(id, item, word.blocks.map((block) => written[block]));
    }
    for (const block of written) for (const character of new Set(kanjiOf(block))) link(kanjiItemId(character), item, [block]);
  };

  if (collection) {
    const addKanji = (character: string, meanings: readonly string[], kunyomi: readonly string[], onyomi: readonly string[],
      difficulty: Difficulty | null, main: boolean) => {
      // The reading of a kanji that is a word on its own, 水, has no ending in kana, as the one of 見る has.
      const alone = kunyomi.filter((reading) => !reading.includes('.'));
      add({ id: kanjiItemId(character), kind: 'kanji', section: 'kanji', written: character,
        reading: [...kunyomi.map((reading) => reading.replace('.', '')), ...onyomi].slice(0, 3).join(' · '),
        meaning: meanings.join(' · '), difficulty },
      { spanish: spanish(...meanings), readings: alone.map(compact), onyomi: [...onyomi, ...kunyomi.filter((reading) => reading.includes('.')).map((reading) => reading.replace('.', ''))].map(compact) },
      alone.length > 0 ? main ? .4 : .05 : -.3);
    };
    for (const entry of collection.kanji) addKanji(entry.character, entry.meanings, entry.kunyomi, entry.onyomi, entry.difficulty, true);
    for (const entry of collection.supportingKanji ?? []) addKanji(entry.character, entry.meanings, entry.kunyomi, entry.onyomi, null, false);
    for (const word of collection.vocabulary) {
      add({ id: vocabularyItemId(word.written), kind: 'word', section: 'kanji', written: word.written, reading: word.reading,
        meaning: word.meaning, difficulty: word.difficulty, recording: wordAudioFile(word.written) }, { spanish: spanish(word.meaning) });
    }
  }
  const collected = new Map((collection?.vocabulary ?? []).map((word) => [vocabularyItemId(word.written), word]));
  // The entries that are a word of the collection, and those words: 元気, げん気. They share their sentences.
  const twins = new Map<string, string>();
  for (const { section, data } of sections) {
    const { audio } = section;
    // «Adjetivos y adverbios» is two things, and each group says which one it is.
    const parts = section.label.split(' y ');
    const shelves = new Map(parts.length < 2 ? [] : data.groups.map(({ id, label }) => [id, parts.map((part) => part[0].toUpperCase() + part.slice(1))
      .find((part) => label.startsWith(part))] as const));
    const inflected = new Set(data.groups.filter(({ inflection }) => inflection !== undefined && inflection !== 'verb').map(({ id }) => id));
    for (const entry of data.entries) {
      byId.set(entry.id, entry);
      if ('hiragana' in entry) {
        add({ id: entry.id, kind: 'kana', section: section.id, written: entry.hiragana, reading: entry.katakana, meaning: entry.romaji,
          difficulty: null }, { spanish: spanish(), romaji: [entry.romaji] });
      } else if ('forms' in entry) {
        add({ id: entry.id, kind: 'counter', section: section.id, written: entry.written, reading: entry.endings.join(' · '),
          meaning: entry.title, difficulty: entry.difficulty },
        { spanish: { meanings: spanish(entry.title).meanings, words: spanish(entry.title, entry.description).words },
          // What it counts is in the description: «gato» is in «perros, gatos, peces…».
          tokens: tokensOf([entry.title, entry.description]), readings: [], written: [...variants(entry.written), ...variants(entry.written.replace(/^〜/u, ''))] }, -.3);
        if (audio === undefined) continue;
        for (const form of entry.forms) addSentence(form.sentence, audio, counterSentenceAudioFile(entry.id, form.value), entry.id, 1);
        addSentence(entry.question.sentence, audio, counterSentenceAudioFile(entry.id, 'question'), entry.id, 1);
      } else {
        const shelf = shelves.get(entry.group);
        const twin = entry.sameAs && collected.get(entry.sameAs);
        if (twin) {
          twins.set(entry.id, entry.sameAs!);
          twins.set(entry.sameAs!, entry.id);
        }
        add({ id: entry.id, kind: 'word', section: section.id, ...(shelf ? { shelf } : {}), written: entry.written, reading: entry.reading, meaning: entry.meaning,
          ...(entry.note ? { note: entry.note } : {}), difficulty: entry.difficulty,
          // 休む does not sound like 休みます.
          ...(twin?.reading === entry.reading ? { recording: wordAudioFile(twin.written) } : {}) }, { spanish: spanish(entry.meaning), romaji: variants(entry.romaji), adjective: inflected.has(entry.group),
          dictionary: dictionaryForms([...variants(entry.written), ...variants(entry.reading)]) }, .05);
        if (audio !== undefined) (entry.examples ?? []).forEach((example, index) => addSentence(example, audio, exampleAudioFile(entry.id, example, index), entry.id, 0));
      }
    }
  }
  for (const entry of sentences?.entries ?? []) {
    for (const group of ['simple', 'advanced'] as const) {
      entry[group].forEach((example, index) => addSentence(example, sentenceAudioDirectory, sentenceAudioFile(entry.kanji, group, index),
        kanjiItemId(entry.kanji), group === 'simple' ? 0 : 1));
    }
  }

  for (const { sentence } of contexts) learnSpanish(sentence.meaning, true);
  const indexed = new Map(entries.map((item) => [item.entry, item]));

  function parse(query: string): Term[] {
    const words = normalizeSearch(query).split(/\s+/u).filter(Boolean);
    const telling = words.filter((word) => !fillers.has(word));
    return (telling.length > 0 ? telling : words).map((word) => digits.get(word) ?? word)
      .map((text) => {
        const romaji = han.test(text) ? '' : spelledHere(romajiOf(text));
        return { text, romaji, loose: loosely(romaji) };
      });
  }

  /** The whole search as one of the meanings, or as the word itself, beats the same words anywhere. */
  function quality(terms: readonly Term[], item: IndexedEntry): number {
    const phrase = terms.map(({ text }) => text);
    const joined = phrase.join('');
    if (latin.test(phrase[0])) {
      const says = (same: (one: string, other: string) => boolean) => joined.length > 1 && item.spanish.meanings.some((meaning) => {
        const words = meaning.split(' ').filter((word, _index, whole) => whole.length === 1 || !fillers.has(word));
        return words.length === phrase.length && words.every((word, index) => same(word, phrase[index]));
      });
      if (says((one, other) => one === other)) return match.meaning;
      if (says(sameWord)) return match.plural;
      if (item.adjective && terms.length === 1 && item.spanish.meanings.some((meaning) => sameButGender(meaning, joined))) return match.adjective;
      if (terms.length > 1 && item.romaji.includes(joined)) return match.romaji;
    } else if (terms.length > 1 && item.written.includes(joined)) return match.writing;
    return all(terms, item, entryMatch);
  }

  /** 月よう日 is closer to 火よう日 than to 日本: more of its writing in a row, and kanji that few other words have. */
  const rarity = new Map<string, number>();
  for (const { entry, kanji } of entries) if (entry.kind === 'word') for (const character of kanji) rarity.set(character, (rarity.get(character) ?? 0) + 1);
  function closeness(star: IndexedEntry, item: IndexedEntry): number {
    const shared = item.kanji.filter((character) => star.kanji.includes(character));
    if (item.entry.kind !== 'word' || shared.length === 0) return 0;
    const longest = Math.max(...item.written.flatMap((written) => star.written.map((other) => sharedLength(written, other))));
    return 2 + Math.min(1, shared.reduce((sum, character) => sum + 1 / rarity.get(character)!, 0)) + longest / 4;
  }

  /** Among the results of one step: the closest, the easiest and the ones that are a word on their own. */
  const strength = ({ item, quality: value }: Found) => value + item.bonus;
  function rank(terms: readonly Term[]): Found[] {
    let syllables = 0;
    const found = entries.flatMap((item) => {
      let value = quality(terms, item);
      // Letters of several words here and there are not a result.
      if (terms.length > 1 && value < fits.start) value = 0;
      // The sounds that a consonant can still be go first, but not so many that nothing else shows.
      if (value === match.sound && ++syllables > 5) value = fits.start + .4;
      return value > 0 ? [{ item, quality: value }] : [];
    });
    // A kanji goes after the word that has it, if both are what was asked for: 大きい before 大.
    const asked = found.filter(({ item, quality: value }) => value >= exact && item.entry.kind === 'word');
    const part = ({ item: { entry }, quality: value }: Found) => value >= exact && entry.kind === 'kanji'
      && asked.some(({ item }) => item.entry.written !== entry.written && item.kanji.includes(entry.written));
    const order = new Map(found.map((one) => [one, strength(one) - Number(part(one)) * .6]));
    return found.sort((a, b) => stepOf(b.quality) - stepOf(a.quality) || order.get(b)! - order.get(a)!
      || a.item.entry.written.length - b.item.entry.written.length);
  }

  /** The same word in two sections, which shows once; with two levels, each one is a result. */
  const sameAs = (one: RelatedEntry, other: RelatedEntry) => (one.written === other.written && (one.kind !== other.kind || one.reading === other.reading))
    || (twins.get(one.id) === other.id && one.difficulty === other.difficulty);

  /** The entries whose sentences say it most, when no entry does: «hoja» is in the ones of 〜枚. */
  function speakers(terms: readonly Term[], level: Difficulty | null): Found[] {
    const owners = new Map<string, number>();
    for (const item of contexts) if ((level === null || item.sentence.difficulty === level) && all(terms, item, sentenceMatch) >= good) owners.set(item.owner, (owners.get(item.owner) ?? 0) + 1);
    // The sentences of a kanji are about anything; the ones of a counter, about what it counts.
    const telling = entries.filter(({ entry }) => owners.has(entry.id) && entry.kind !== 'kanji');
    return (telling.length > 0 ? telling : entries.filter(({ entry }) => owners.has(entry.id))).map((item) => ({ item, quality: match.contains }))
      .sort((a, b) => owners.get(b.item.entry.id)! - owners.get(a.item.entry.id)! || strength(b) - strength(a));
  }

  /** The word of the site that a term is most likely a slip of, if it is close enough: escula, escuela; gakkuo, gakkou. */
  function closest({ text, romaji }: Term): string | null {
    const kana = !latin.test(text);
    const typed = kana ? romaji : text;
    // Three letters are close to too many words.
    if (typed.length < 4 || !latin.test(typed)) return null;
    const allowed = typed.length < 7 ? 1 : 2;
    let choice: { text: string; cost: number } | null = null;
    for (const [word, { text: written, sounds, rare }] of known) {
      if ((kana && !sounds) || word.length < typed.length - allowed) continue;
      const { whole, start } = slips(typed, word);
      if (Math.min(whole, start) > allowed) continue;
      // People rarely miss the first letter; what is still to be typed counts a little, and so do rare words.
      const cost = Math.min(whole, start + .3 + (word.length - typed.length) / 50) + Number(word[0] !== typed[0]) * .6 + Number(rare) * .2;
      if (cost <= allowed + .5 && (!choice || cost < choice.cost)) choice = { cost, text: sounds && !kana ? word : written };
    }
    return choice?.text ?? null;
  }
  /** The search with the words that find nothing in a row corrected, or null when there is nothing to correct them to. */
  function correct(terms: readonly Term[]): string | null {
    let changed = false;
    const words = terms.map((term) => {
      if (rank([term]).some(({ quality: value }) => value >= fits.inside) || contexts.some((item) => sentenceMatch(term, item) > 0)) return term.text;
      const word = closest(term);
      changed ||= word !== null;
      return word ?? term.text;
    });
    return changed ? words.join(' ') : null;
  }

  /** Why an entry is a result: the text that the letters typed are in, and which ones they are. */
  function explain(item: IndexedEntry, terms: readonly Term[], typed: readonly Term[]): RelatedResult {
    const { entry, tokens, readings } = item;
    const plain: RelatedResult = { entry, on: 'meaning', text: entry.meaning, marks: [] };
    const [first] = terms;
    if (!latin.test(first.text)) {
      // What is typed in Japanese is in the writing, or in the reading when it is written another way.
      const written = normalizeSearch(entry.written);
      const at = written.length === entry.written.length ? written.indexOf(first.text) : -1;
      if (at >= 0) return { entry, on: 'written', text: entry.written, marks: Array.from(first.text, (_, index) => at + index) };
      const place = placeOf(first, item);
      return place?.sound && readings.includes(place.sound) ? { entry, on: 'sound', text: place.sound, marks: place.fit.at } : plain;
    }
    // A slip that was corrected still shows the letters that were right.
    const places = terms.map((term, index) => {
      const found = placeOf(typed[index] ?? term, item);
      const other = found && found.value >= fits.inside ? found : placeOf(term, item) ?? found;
      return other ?? sameBeginning(term, tokens);
    });
    const inMeaning = places.filter((place) => place?.token);
    const lead = inMeaning.length > 0 ? inMeaning[0]! : places.find((place) => place?.sound);
    if (!lead) return plain;
    if (lead.sound !== undefined) return { entry, on: 'sound', text: lead.sound, marks: lead.fit.at };
    const { text, from } = lead.token!;
    const marks = inMeaning.filter((place) => place!.token!.text === text && place!.token!.at >= from)
      .flatMap((place) => place!.fit.at.map((at) => place!.token!.at - from + at));
    return { entry, on: 'meaning', text: text.slice(from), marks: [...new Set(marks)].sort((a, b) => a - b) };
  }
  /** libros and libro, roja and rojo: what they share. */
  function sameBeginning({ text }: Term, tokens: readonly Token[]): Place | null {
    const token = tokens.find(({ word }) => sameWord(word, text) || sameButGender(word, text));
    if (!token) return null;
    let shared = 0;
    while (shared < text.length && text[shared] === token.word[shared]) shared += 1;
    return { token, value: 0, fit: { kind: 'start', at: Array.from({ length: shared }, (_, index) => index), closeness: 0 } };
  }

  /**
   * The sentences of an entry. A word that none uses has the ones of the words that contain it and sound like it: 年上, としうえ,
   * for 年, とし, but not 一年生, いちねんせい. Only with kanji: しま is in します and says nothing about it.
   */
  function usesOf(star: IndexedEntry): Uses {
    const own = new Map(uses.get(star.entry.id));
    for (const [item, blocks] of uses.get(twins.get(star.entry.id) ?? '') ?? []) own.set(item, [...own.get(item) ?? [], ...blocks]);
    if (own.size > 0 || star.entry.kind !== 'word' || star.kanji.length === 0) return own;
    const inside = (parts: readonly string[], all: readonly string[]) => parts.some((part) => all.some((text) => text.includes(part)));
    return new Map(entries.filter((item) => item !== star && item.entry.kind === 'word' && inside(star.written, item.written) && inside(star.readings, item.readings))
      .flatMap(({ entry }) => [...uses.get(entry.id) ?? []]));
  }

  /** Up to three sentences of each word, the simplest first: the first of every word, then the second… */
  function samplesOf(words: readonly RelatedEntry[], level: Difficulty | null) {
    const own = words.map((entry) => usesOf(indexed.get(entry)!));
    const used = new Set<IndexedSentence>();
    const turns: IndexedSentence[][] = [[], [], []];
    for (const sentencesOfWord of own) {
      const simple = [...sentencesOfWord.keys()].filter((item) => !used.has(item) && (level === null || item.sentence.difficulty === level))
        .sort((a, b) => a.order - b.order || a.compact.length - b.compact.length);
      simple.slice(0, turns.length).forEach((item, turn) => {
        used.add(item);
        turns[turn].push(item);
      });
    }
    return { uses: own, sentences: turns.flat() };
  }

  function wordsAround(star: IndexedEntry, level: Difficulty | null): RelatedEntry[] {
    const kana = star.entry.kind === 'kana';
    const related = entries.flatMap((item) => {
      const { entry } = item;
      if (item === star || entry.kind === 'kanji' || entry.kind === 'kana' || !atLevel(entry, level) || sameAs(entry, star.entry)) return [];
      const score = kana ? Number(entry.kind === 'word' && item.readings.some((reading) => reading.startsWith(star.written[0])))
        // Another way to say it: いえ and 家.
        : closeness(star, item) + (item.spanish.meanings.some((meaning) => star.spanish.meanings.includes(meaning)) ? 3 : 0);
      return score > 0 ? [{ entry, score: score + item.bonus }] : [];
    }).sort((a, b) => b.score - a.score || a.entry.written.length - b.entry.written.length);
    const words: RelatedEntry[] = [];
    // The same word can be in two sections: once is enough.
    for (const { entry } of related) if (!words.some((word) => sameAs(word, entry))) words.push(entry);
    return words;
  }

  /** The sentences that use an entry and, if the search has more words, the entries of the others: «beber agua». */
  function sentencesOf(star: IndexedEntry, others: readonly IndexedEntry[], terms: readonly Term[]) {
    const own = [star, ...others].map(usesOf);
    // A kanji inside a longer word (日本) says less about it than one on its own (本).
    const compound = star.entry.kind === 'kanji' ? new RegExp(`(?<!\\p{Script=Han})${star.entry.written}(?!\\p{Script=Han})`, 'u') : null;
    const score = (item: IndexedSentence) => 3 * own.filter((items) => items.has(item)).length - Number(compound !== null && !compound.test(item.sentence.written)) * 1.5
      + (all(terms, item, sentenceMatch) >= good ? 3 : 0) + (item.owner === star.entry.id ? .5 : 0);
    const found = [...own[0].keys()].map((item) => ({ item, score: score(item) }))
      .sort((a, b) => b.score - a.score || a.item.order - b.item.order || a.item.compact.length - b.item.compact.length).map(({ item }) => item);
    return { uses: own, sentences: found };
  }

  /** What is around an entry, for a search or for none; `first` when it is the first result of one. */
  function surroundings(star: IndexedEntry, level: Difficulty | null, terms: readonly Term[], others: readonly IndexedEntry[], first: boolean): RelatedDetail {
    const words = wordsAround(star, level);
    let { uses: own, sentences: spoken } = star.entry.kind === 'kana' ? samplesOf(words.slice(0, 16), level) : sentencesOf(star, others.filter((item) => item !== star), terms);
    // Nothing uses it, but it was asked for: the sentences that say it in Spanish.
    if (spoken.length === 0 && first) spoken = contexts.filter((item) => all(terms, item, sentenceMatch) >= good);
    // The four forms of a verb or an adjective say nothing by halves: its own ones stay, whatever their level.
    const stays = ({ sentence, owner, form }: IndexedSentence) => level === null || sentence.difficulty === level || (form && owner === star.entry.id);
    const said = new Set(own.flatMap((items) => [...items.values()].flat()));
    return {
      kanji: star.entry.kind === 'kanji' ? [] : star.kanji.flatMap((character) => entries.filter(({ entry }) => entry.kind === 'kanji' && entry.written === character)).map(({ entry }) => entry),
      words,
      sentences: spoken.filter(stays).map(({ sentence }) => sentence),
      otherSentences: spoken.filter((item) => !stays(item)).map(({ sentence }) => sentence),
      marks: (block) => {
        const text = normalizeSearch(block);
        return said.has(text) || terms.some((term) => !latin.test(term.text) && term.text.length > 1 && text.includes(term.text));
      },
    };
  }
  function about(id: string, level: Difficulty | null = null) {
    const star = entries.find(({ entry }) => entry.id === id);
    return star ? { entry: star.entry, detail: surroundings(star, level, [], [], false) } : null;
  }

  function find(search: string, level: Difficulty | null = null): Related | null {
    let query = search.trim();
    const typed = parse(query);
    if (typed.length === 0) return null;
    let terms = typed;
    let found = rank(terms);
    const clear = () => found.some(({ quality: value }) => value >= fits.start);
    const closer = clear() ? null : correct(terms);
    if (closer !== null) {
      query = closer;
      terms = parse(query);
      found = rank(terms);
    }
    // «beber agua» is no entry, but each of its words is, and there are sentences with both. A number leads only alone.
    const apart = clear() || terms.length < 2 ? [] : terms.map((term) => rank([term])).filter((group) => group.length > 0);
    const leading = (groups: readonly (readonly Found[])[]) => [...groups]
      .sort(([a], [b]) => Number(lone.test(a.item.entry.written)) - Number(lone.test(b.item.entry.written)) || strength(b) - strength(a));
    const others = leading(apart).map(([first]) => first.item);
    const speaking = new Set<IndexedEntry>();
    /** The entries of a level that are a result, or those of all of them. */
    function pickedAt(only: Difficulty | null): IndexedEntry[] {
      const groups = leading(apart.map((group) => group.filter(({ item }) => atLevel(item.entry, only))
        .filter(({ quality: value }, index) => (index === 0 && (only === null || value >= good)) || (index < 4 && value >= exact)))
        .filter((group) => group.length > 0));
      const said = clear() || apart.length > 0 ? [] : speakers(terms, only);
      if (only === level) for (const { item } of said) speaking.add(item);
      const picked: IndexedEntry[] = [];
      for (const { item } of [...groups.map(([first]) => first), ...groups.flatMap((group) => group.slice(1)), ...said, ...found]) {
        if (picked.length === resultLimit) break;
        if (atLevel(item.entry, only) && !picked.some((other) => other === item || sameAs(other.entry, item.entry))) picked.push(item);
      }
      return picked;
    }
    const picked = pickedAt(level);
    if (picked.length === 0 && (level === null || pickedAt(null).length === 0)) return null;
    const results = picked.map((item): RelatedResult => (speaking.has(item) ? { entry: item.entry, on: 'sentence', text: item.entry.meaning, marks: [] }
      : explain(item, terms, closer === null ? terms : typed)));
    const levels = new Map(level === null ? [] : difficulties
      .map((one) => [one, (one === level ? picked : pickedAt(one)).filter(({ entry }) => entry.difficulty === one).length] as const));

    const counts = new Map<string, number>();
    // One Latin letter is in almost everything: it only says something in Kana.
    const letter = terms.length === 1 && terms[0].text.length === 1 && latin.test(terms[0].text);
    if (collection && !letter) counts.set('kanji', searchRows(query).filter((row) => matchesRowDifficulty(rowLevel(row), level ?? 'all')).length);
    for (const { section, data } of sections) {
      if (!letter || data.kind === 'kana') {
        counts.set(section.id, searchContent<StudyDocument['entries'][number]>(data.entries, query)
          .filter((entry) => level === null || !('difficulty' in entry) || entry.difficulty === level).length);
      }
    }

    const details = new Map<string, RelatedDetail>();
    function detail({ entry }: RelatedResult): RelatedDetail {
      const done = details.get(entry.id);
      if (done) return done;
      const star = picked.find((item) => item.entry === entry)!;
      const result = surroundings(star, level, terms, others, star === picked[0]);
      details.set(entry.id, result);
      return result;
    }
    return { query, corrected: closer !== null, results, levels, sections: counts, detail };
  }

  const ratings = new Map<string, Difficulty | null>(entries.filter(({ entry }) => entry.section === 'kanji').map(({ entry }) => [entry.id, entry.difficulty]));
  const rowLevel = (row: Kanji) => getRowDifficulty({ id: row.id,
    itemIds: [kanjiItemId(row.character), ...row.vocabulary.map((word) => vocabularyItemId(word.written))] as never }, (id) => ratings.get(id) ?? null);

  function addressOf(entry: RelatedEntry, query: string, level: RowDifficultyFilter): RelatedAddress {
    // Its section may not find it with the same words: from «agua» to 水よう日, only its writing does.
    const writing = entry.written.split('／')[0];
    if (entry.section === 'kanji') {
      const holds = (row: Kanji) => (entry.kind === 'kanji' ? row.character === entry.written : row.vocabulary.some((word) => word.written === entry.written));
      const found = searchRows(query).filter(holds);
      const holding = found.length > 0 ? found : rows.filter(holds);
      return { section: entry.section, query: found.length > 0 ? query.trim() : writing,
        everyLevel: !holding.some((row) => matchesRowDifficulty(rowLevel(row), level)) };
    }
    const content = byId.get(entry.id)!;
    return { section: entry.section, query: searchContent([content], query).length > 0 ? query.trim() : writing,
      // Sin completar only exists on the kanji page: the other sections already show everything.
      everyLevel: level !== 'all' && level !== 'unrated' && entry.kind !== 'kana' && entry.difficulty !== level };
  }
  return { find, about, addressOf };
}
