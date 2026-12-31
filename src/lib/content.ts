import type { ContentEntry, ContentExample, CounterExample, ExampleForm, Inflection, NavigationDocument, NavigationSection } from '../content-types.ts';
import type { Difficulty } from '../types.ts';
import { romajiOf } from './romaji.ts';
import { normalizeSearch } from './search.ts';

/** The order of the course, which the examples follow: affirmative present and past, then negative present and past. */
export const exampleForms: readonly ExampleForm[] = ['present-affirmative', 'past-affirmative', 'present-negative', 'past-negative'];
/** Their names. */
export const formLabels: Record<ExampleForm, string> = {
  'present-affirmative': 'Presente afirmativo',
  'past-affirmative': 'Pasado afirmativo',
  'present-negative': 'Presente negativo',
  'past-negative': 'Pasado negativo',
};

export const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * The polite form as the course teaches it: たのしいです, たのしくないです, たのしかったです, たのしくなかったです,
 * べんりです, べんりではありません, べんりでした, べんりではありませんでした, and 起きます, 起きました, 起きません,
 * 起きませんでした. いい conjugates from よい: よくないです.
 */
export function politeForm(word: string, inflection: Inflection, form: ExampleForm): string {
  if (inflection === 'verb') {
    return word.replace(/ます$/u, '') + { 'present-affirmative': 'ます', 'past-affirmative': 'ました', 'present-negative': 'ません',
      'past-negative': 'ませんでした' }[form];
  }
  if (inflection === 'na-adjective') {
    return word + { 'present-affirmative': 'です', 'present-negative': 'ではありません', 'past-affirmative': 'でした',
      'past-negative': 'ではありませんでした' }[form];
  }
  if (form === 'present-affirmative') return `${word}です`;
  const stem = word.replace(/いい$/u, 'よい').slice(0, -1);
  return stem + { 'present-negative': 'くないです', 'past-affirmative': 'かったです', 'past-negative': 'くなかったです' }[form];
}

/**
 * The blocks of an example that say its entry, to make them stand out: the form that closes it (静かでは ありません,
 * 写真を 撮りました) or, for an entry that does not conjugate, the word itself (とても).
 */
export function entryBlocks(written: string, { written: sentence, form }: Pick<ContentExample, 'written' | 'form'>, inflection?: Inflection): ReadonlySet<string> {
  const words = written.replace(/\s/gu, '').split('／');
  const blocks = sentence.split(/\s+/u);
  if (!inflection || !form) return new Set(blocks.filter((block) => words.some((word) => block.startsWith(word))));
  const solid = blocks.join('').replace(/\p{P}+$/u, '');
  let left = Math.max(0, ...words.map((word) => politeForm(word, inflection, form)).filter((ending) => solid.endsWith(ending)).map((ending) => ending.length));
  const found = new Set<string>();
  for (const block of blocks.reverse()) {
    if (left <= 0) break;
    found.add(block);
    left -= block.replace(/\p{P}+$/u, '').length;
  }
  return found;
}

export function resolveSection(navigation: NavigationDocument, url: string): NavigationSection {
  const id = new URL(url).searchParams.get('section') || 'kanji';
  const section = navigation.sections.find((item) => item.id === id);
  if (!section) throw new Error('Esta sección no existe.');
  return section;
}

/** Query-based pages work on a CDN subdirectory without server rewrite rules. */
export function sectionHref(section: NavigationSection, base: string): string {
  const url = new URL(base);
  url.search = ''; url.hash = '';
  if (section.id !== 'kanji') url.searchParams.set('section', section.id);
  return url.href;
}

// Normalizing takes most of a search, and the search bar looks in every section on each key: each entry does it once.
const searchable = new WeakMap<ContentEntry, string>();
function searchableText(entry: ContentEntry): string {
  const known = searchable.get(entry);
  if (known !== undefined) return known;
  const example = (item: CounterExample) => [item.written, item.reading, item.meaning];
  const parts = 'forms' in entry
    ? [entry.written, entry.title, entry.description, ...entry.notes, entry.question.written, ...entry.question.readings,
      ...example(entry.question.example), ...example(entry.question.sentence),
      // The other sections say how each word is read in Latin letters; here it comes from the readings: ippon, sanbon.
      ...[...entry.endings, ...entry.question.readings, ...entry.forms.flatMap((form) => form.readings)].map((reading) => romajiOf(normalizeSearch(reading))),
      ...entry.forms.flatMap((form) => [String(form.value), form.written, ...form.readings, ...example(form.example), ...example(form.sentence)])]
    : 'hiragana' in entry ? [entry.hiragana, entry.katakana, entry.romaji]
      : [entry.written, entry.reading, entry.romaji, entry.meaning, entry.note ?? ''];
  const text = normalizeSearch(parts.join(' '));
  searchable.set(entry, text);
  return text;
}

export function searchContent<T extends ContentEntry>(entries: readonly T[], query: string, group = 'all'): readonly T[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (group !== 'all' && entry.group !== group) return false;
    const text = searchableText(entry);
    return terms.every((term) => text.includes(term));
  });
}

export type DifficultyFilter = Difficulty | 'all';

/**
 * Group and difficulty filter together (easy objects). Each filter counts what the other one lets through, so its
 * numbers say how many entries a click would show; `entries` are the ones that pass both.
 */
export function filterByGroupAndDifficulty<T extends ContentEntry>(entries: readonly T[], group: string, difficulty: DifficultyFilter) {
  const level = (entry: T) => ('difficulty' in entry ? entry.difficulty : undefined);
  const inGroup = entries.filter((entry) => group === 'all' || entry.group === group);
  const atLevel = entries.filter((entry) => difficulty === 'all' || level(entry) === difficulty);
  const groupCounts = new Map<string, number>([['all', atLevel.length]]);
  for (const entry of atLevel) groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
  const difficultyCounts = new Map<DifficultyFilter, number>([['all', inGroup.length], ...difficulties.map((item): [Difficulty, number] => [item, 0])]);
  for (const entry of inGroup) {
    const value = level(entry);
    if (value) difficultyCounts.set(value, difficultyCounts.get(value)! + 1);
  }
  return {
    entries: inGroup.filter((entry) => difficulty === 'all' || level(entry) === difficulty),
    groupCounts: (id: string) => groupCounts.get(id) ?? 0,
    difficultyCounts: (id: DifficultyFilter) => difficultyCounts.get(id) ?? 0,
  };
}

/** A shuffled copy (Fisher-Yates); the original order stays untouched. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
