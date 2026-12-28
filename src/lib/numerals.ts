/** How a number is written in kanji and read, for the introduction of the home page (home-intro.ts). */

/** A kanji of the number, with how it is read in it. */
export type NumeralPart = readonly [kanji: string, reading: string];

const digits: readonly NumeralPart[] = [['一', 'いち'], ['二', 'に'], ['三', 'さん'], ['四', 'よん'], ['五', 'ご'],
  ['六', 'ろく'], ['七', 'なな'], ['八', 'はち'], ['九', 'きゅう']];

/**
 * 36 is 三十六, and 一 is not written before 十 or 百. It goes from 1 to 299, and is empty outside: 百 changes its sound
 * after 三 (さんびゃく), and 0 has no kanji among the 80.
 */
export function numeral(value: number): readonly NumeralPart[] {
  if (!Number.isInteger(value) || value < 1 || value > 299) return [];
  const count = (times: number, unit: NumeralPart) => (times === 0 ? [] : times === 1 ? [unit] : [digits[times - 1], unit]);
  const ones = value % 10;
  return [...count(Math.floor(value / 100), ['百', 'ひゃく']), ...count(Math.floor(value / 10) % 10, ['十', 'じゅう']),
    ...ones ? [digits[ones - 1]] : []];
}
