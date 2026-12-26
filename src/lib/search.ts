import type { Kanji } from '../types.ts';
import { romajiOf, spelledHere } from './romaji.ts';

/** Ignore Latin accents and kana width/script, but preserve Japanese voicing. */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60))
    .trim();
}

/**
 * Every term, anywhere in the texts of a kanji and its words. In Latin letters it can also be the beginning of a reading,
 * mizu or only mi, unless it is a word in Spanish: «hora» is not the ほら of a shell.
 */
export function createKanjiSearch(collection: readonly Kanji[]) {
  const index = collection.map((entry) => ({
    entry,
    romaji: [...entry.onyomi, ...entry.kunyomi.map((reading) => reading.replace('.', '')), ...entry.vocabulary.map((word) => word.reading)]
      .map((reading) => romajiOf(normalizeSearch(reading))),
    spanish: new Set(normalizeSearch([...entry.meanings, ...entry.vocabulary.map((word) => word.meaning)].join(' ')).split(/[^a-z]+/u)),
    text: normalizeSearch([
      entry.character,
      ...entry.meanings,
      ...entry.onyomi,
      ...entry.kunyomi.flatMap((reading) => [reading, reading.replace('.', '')]),
      ...entry.vocabulary.flatMap((word) => [word.written, word.reading, word.meaning]),
    ].join(' ')),
  }));

  return (query: string): readonly Kanji[] => {
    const terms = normalizeSearch(query).split(/\s+/).filter(Boolean).map((text) => ({ text,
      romaji: /^[a-z]+$/u.test(text) && !index.some(({ spanish }) => spanish.has(text)) ? spelledHere(text) : null }));
    return index
      .filter(({ text, romaji }) => terms.every((term) => text.includes(term.text)
        || (term.romaji !== null && romaji.some((reading) => reading.startsWith(term.romaji!)))))
      .map(({ entry }) => entry);
  };
}
