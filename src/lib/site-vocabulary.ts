/** What npm run check:content asks of the sentences, from the words that each one uses (sentence-words.ts). */
import type { ContentExample, CounterDocument, CounterSentence, KanjiSentencesDocument, LexiconDocument, StudyDocument } from '../content-types.ts';
import type { CollectionDocument, Difficulty } from '../types.ts';
import { readSentence, type SiteVocabulary, type UsedWord, type WordUse } from './sentence-words.ts';

const rank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/**
 * The words of a sentence harder than `difficulty`, the level of what it illustrates: an easy entry, kanji or counter
 * only uses easy words, a medium one easy and medium words, and a hard one any word. The words of `owners` (the entry
 * itself) do not count, nor those `exempt` lets through.
 */
export function harderWords(sentence: Pick<ContentExample, 'written' | 'reading'>, difficulty: Difficulty | null | undefined,
  owners: readonly string[], vocabulary: SiteVocabulary, exempt: (written: string) => boolean = () => false): string[] {
  if (!difficulty) return [];
  return readSentence(sentence, vocabulary).words
    .filter((word) => word.difficulty && rank[word.difficulty] > rank[difficulty] && !word.owners.some((owner) => owners.includes(owner))
      && !exempt(word.written))
    .map((word) => word.written);
}

/**
 * Problems with the other contexts of the site: the examples of the lexicon entries and guides, and the example and
 * sentence of every counter form and question. Like the kanji sentences, they only write a kanji as part of a word of
 * the site, with its reading.
 */
export function exampleProblems(lexicons: readonly LexiconDocument[], counters: CounterDocument, vocabulary: SiteVocabulary): string[] {
  const problems: string[] = [];
  const check = (place: string, sample: Pick<ContentExample, 'written' | 'reading'>) => {
    for (const problem of readSentence(sample, vocabulary).problems) problems.push(`${place} · ${sample.written}: ${problem}`);
  };
  for (const document of lexicons) {
    for (const guide of document.guides) for (const sample of guide.examples ?? []) check(`${document.title} · ${guide.title}`, sample);
    for (const entry of document.entries) for (const sample of entry.examples ?? []) check(`${document.title} · ${entry.written}`, sample);
  }
  for (const entry of counters.entries) {
    for (const item of [...entry.forms, entry.question]) {
      check(`${counters.title} · ${item.written}`, item.example);
      check(`${counters.title} · ${item.written}`, item.sentence);
    }
  }
  return problems;
}

const levelLabels: Record<Difficulty, string> = { easy: 'fácil', medium: 'media', hard: 'difícil' };

/**
 * Contexts that use words harder than what they illustrate: the examples of an easy entry, the sentences of an easy
 * kanji and the example and sentence of each form of an easy counter only use easy words; medium ones, easy and
 * medium words; hard ones, any word. The guides illustrate no entry and are left out.
 */
export function levelProblems(collection: CollectionDocument, lexicons: readonly LexiconDocument[], counters: CounterDocument,
  sentences: KanjiSentencesDocument, vocabulary: SiteVocabulary): string[] {
  const problems: string[] = [];
  const check = (place: string, sample: Pick<ContentExample, 'written' | 'reading'>, difficulty: Difficulty | null, owners: string[],
    exempt?: (written: string) => boolean) => {
    const harder = harderWords(sample, difficulty, owners, vocabulary, exempt);
    if (harder.length > 0) problems.push(`${place} (${levelLabels[difficulty!]}) · ${sample.written}: ${[...new Set(harder)].join(', ')}`);
  };
  for (const document of lexicons) {
    for (const entry of document.entries) {
      for (const sample of entry.examples ?? []) check(`${document.title} · ${entry.written}`, sample, entry.difficulty, [entry.id]);
    }
  }
  for (const entry of counters.entries) {
    for (const item of [...entry.forms, entry.question]) {
      for (const sample of [item.example, item.sentence]) check(`${counters.title} · ${item.written}`, sample, entry.difficulty, [entry.id]);
    }
  }
  // The word that writes the kanji may be of any level: 川, 虫, 田, 雨 and 口 are easy, but no word with them is.
  const kanji = new Map(collection.kanji.map((entry) => [entry.character, entry.difficulty]));
  for (const entry of sentences.entries) {
    for (const sentence of [...entry.simple, ...entry.advanced]) {
      check(`Frases de ${entry.kanji}`, sentence, kanji.get(entry.kanji) ?? null, [], (written) => written.includes(entry.kanji));
    }
  }
  return problems;
}

// この, その and あの say nothing on their own, and ではありません is written in two blocks only so that it fits.
const pointers = /^(?:この|その|あの)$/u;
const longSentence = 5;

/**
 * How hard a sentence is, from its words: `hardest`, the level of the hardest one, the entry included, which it cannot
 * go below; and `suggested`, one level more when it asks for more at once. An easy one is medium from five blocks on, and
 * a medium one is hard with four medium words, or with three from five blocks on. A person has the last word: a word in
 * kana that the site does not teach does not count here.
 */
export function sentenceDifficulty(sentence: Pick<ContentExample, 'written' | 'reading'>, vocabulary: SiteVocabulary): {
  readonly hardest: Difficulty; readonly suggested: Difficulty } {
  // An expression and its verb are one word: 音を たてます.
  const words: UsedWord[] = [];
  for (const word of readSentence(sentence, vocabulary).words) {
    if (!words.some(({ owners }) => owners.some((owner) => word.owners.includes(owner)))) words.push(word);
  }
  const count = (difficulty: Difficulty) => words.filter((word) => word.difficulty === difficulty).length;
  const blocks = sentence.written.replace(/では ありません/gu, 'ではありません').split(/\s+/u).filter((block) => !pointers.test(block));
  const long = blocks.length >= longSentence;
  if (count('hard') > 0) return { hardest: 'hard', suggested: 'hard' };
  if (count('medium') > 0) return { hardest: 'medium', suggested: count('medium') + Number(long) >= 4 ? 'hard' : 'medium' };
  return { hardest: 'easy', suggested: long ? 'medium' : 'easy' };
}

/** Every sentence with a level: those of the entries, the counter forms and the kanji. */
function leveledSentences(lexicons: readonly LexiconDocument[], counters: CounterDocument, sentences: KanjiSentencesDocument): CounterSentence[] {
  return [
    ...lexicons.flatMap((document) => document.entries.flatMap((entry) => entry.examples ?? [])),
    ...counters.entries.flatMap((entry) => [...entry.forms, entry.question].map((item) => item.sentence)),
    ...sentences.entries.flatMap((entry) => [...entry.simple, ...entry.advanced]),
  ];
}

/**
 * The levels of the sentences: how many there are of each; `problems`, the ones easier than one of their words; and
 * `adjusted`, the ones that someone set apart from what their words suggest, to look at again when a word changes.
 */
export function sentenceLevels(lexicons: readonly LexiconDocument[], counters: CounterDocument, sentences: KanjiSentencesDocument, vocabulary: SiteVocabulary) {
  const counts: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  const problems: string[] = [];
  const adjusted: string[] = [];
  for (const sentence of leveledSentences(lexicons, counters, sentences)) {
    const { hardest, suggested } = sentenceDifficulty(sentence, vocabulary);
    counts[sentence.difficulty] += 1;
    if (rank[sentence.difficulty] < rank[hardest]) problems.push(`${sentence.written} es ${sentence.difficulty}, pero le corresponde ${suggested}.`);
    else if (sentence.difficulty !== suggested) adjusted.push(`${sentence.written} (${sentence.difficulty}; por sus palabras, ${suggested})`);
  }
  return { counts, problems, adjusted };
}

/**
 * The entries that are a word of the collection say so (`sameAs`). `problems` are the ones that do not, or that say it of
 * another word; `apart`, the pairs with two levels, which the search shows as two results.
 */
export function wordLinks(collection: CollectionDocument, lexicons: readonly LexiconDocument[]): { readonly problems: string[]; readonly apart: string[] } {
  const problems: string[] = [];
  const apart: string[] = [];
  const words = new Map(collection.vocabulary.map((word) => [`word:${word.written}`, word]));
  const linked = new Set<string>();
  for (const { groups, entries } of lexicons) {
    const verbs = new Set(groups.filter(({ inflection }) => inflection === 'verb').map(({ id }) => id));
    for (const { id, group, written, reading, difficulty, sameAs } of entries) {
      if (sameAs === undefined) {
        if (words.has(`word:${written}`)) problems.push(`${id} es la palabra ${written} de los kanji: enlázala con sameAs.`);
        continue;
      }
      const word = words.get(sameAs);
      // The collection keeps verbs in dictionary form: 見る, みる, is 見ます, みます, and 休む, やすむ, is 休みます, やすみます.
      const stem = reading.replace(/ます$/u, '');
      const same = word && (word.reading === reading
        || (verbs.has(group) && word.inflection === 'verb' && [stem, stem.slice(0, -1)].includes(word.reading.slice(0, -1))));
      if (!same) problems.push(`${id} enlaza ${sameAs}, que no es la misma palabra o no existe.`);
      else if (linked.has(sameAs)) problems.push(`Dos entradas enlazan ${sameAs}.`);
      else if (word.difficulty !== difficulty) apart.push(`${written} (${difficulty}) y ${word.written} (${word.difficulty})`);
      linked.add(sameAs);
    }
  }
  return { problems, apart };
}

const useLabels: Record<WordUse, string> = { adjective: 'adjetivo', adverb: 'adverbio', counter: 'contador' };

/**
 * Problems with the kanji sentences before publishing: one entry per kanji of the collection, in its order; no sentence
 * repeated; every kanji read as part of a word of the site; and the four advanced sentences of each kanji use an
 * adjective, an adverb or a counter each, with all three among them.
 */
export function kanjiSentenceProblems(document: KanjiSentencesDocument, collection: CollectionDocument, vocabulary: SiteVocabulary): string[] {
  const problems: string[] = [];
  if (document.entries.map((entry) => entry.kanji).join() !== collection.kanji.map((entry) => entry.character).join()) {
    problems.push('Las frases deben cubrir todos los kanji de la colección, en su mismo orden.');
  }
  const seen = new Set<string>();
  for (const entry of document.entries) {
    for (const sentence of [...entry.simple, ...entry.advanced]) {
      const key = sentence.written.replace(/\s/gu, '');
      if (seen.has(key)) problems.push(`${entry.kanji} · ${sentence.written}: la frase está repetida.`);
      seen.add(key);
      for (const problem of readSentence(sentence, vocabulary).problems) problems.push(`${entry.kanji} · ${sentence.written}: ${problem}`);
    }
    const uses = entry.advanced.map((sentence) => readSentence(sentence, vocabulary).uses);
    uses.forEach((found, index) => {
      if (found.size === 0) problems.push(`${entry.kanji} · ${entry.advanced[index].written}: no usa ningún adjetivo, adverbio ni contador.`);
    });
    for (const use of Object.keys(useLabels) as WordUse[]) {
      if (!uses.some((found) => found.has(use))) problems.push(`${entry.kanji}: ninguna frase avanzada usa un ${useLabels[use]}.`);
    }
  }
  return problems;
}

/**
 * Every character that can be written stroke by stroke in its square (search-related.ts, kanji-ui.ts): the kanji that
 * open and how each word, counter and kana is written. scripts/build-strokes.py collects the same ones: change both
 * together.
 */
export function squareCharacters(collection: CollectionDocument, documents: readonly StudyDocument[]): string[] {
  const texts = [
    ...[...collection.kanji, ...collection.supportingKanji ?? []].map(({ character }) => character),
    ...collection.vocabulary.map(({ written }) => written),
    ...documents.flatMap((data): string[] => (data.kind === 'kana'
      ? data.entries.flatMap(({ hiragana, katakana }) => [hiragana, katakana]) : data.entries.map(({ written }) => written))),
  ];
  return [...new Set(texts.flatMap((text) => [...text]))].filter((character) => !/[\s／〜]/u.test(character)).sort();
}
