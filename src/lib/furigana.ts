import type { CollectionDocument } from '../types.ts';

/**
 * A piece of a word: a kanji, or several that are read together, with their reading over them; a katakana with its
 * hiragana; or a hiragana, which needs none.
 */
export interface ReadingPart {
  readonly text: string;
  readonly reading?: string;
}
/** How the reading of a word goes over its characters. */
export type SplitReading = (written: string, reading: string) => readonly ReadingPart[];

/** Read as a whole, although one of its kanji seems to have its own sound: こ is not a reading of 今. */
const whole = new Set(['今年']);

const han = /\p{Script=Han}/u;
/** No kanji starts to be read here: these follow the kana before them. */
const follows = /^[っゃゅょんー]/u;
const hiragana = (text: string) => text.replace(/[ァ-ヶ]/gu, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));

const voiced: Readonly<Record<string, string>> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ばぱ', ひ: 'びぴ', ふ: 'ぶぷ', へ: 'べぺ', ほ: 'ぼぽ',
};
const stemEnding: Readonly<Record<string, string>> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };

/** How a kanji can sound in a word, from its readings: 学 がく and がっ; 本 ほん, ぼん and ぽん; 入 い and いり (入口). */
function sounds(readings: readonly string[]): ReadonlySet<string> {
  const plain = new Set<string>();
  for (const reading of readings) {
    const [stem, ending = ''] = hiragana(reading).replace(/-/gu, '').split('.');
    plain.add(stem);
    const last = stemEnding[ending.at(-1) ?? ''];
    if (last) plain.add(stem + ending.slice(0, -1) + last);
  }
  const all = new Set(plain);
  for (const sound of plain) if (sound.length > 1 && /[うくちつ]$/u.test(sound)) all.add(`${sound.slice(0, -1)}っ`);
  for (const sound of [...all]) for (const first of voiced[sound[0]] ?? '') all.add(first + sound.slice(1));
  return all;
}

/**
 * The reading of each kanji, from the readings that the collection gives for its own: 一年生 is いち, ねん and せい. Nothing
 * is guessed: kanji without known readings share theirs when they go together (店員, てんいん), and so do all of a word that
 * is not read by its kanji (二十日, はつか).
 */
export function createReadingSplitter(source?: CollectionDocument): SplitReading {
  const known = new Map([...source?.kanji ?? [], ...source?.supportingKanji ?? []]
    .map(({ character, onyomi, kunyomi }) => [character, sounds([...onyomi, ...kunyomi])]));

  /** Every way to share a reading among the kanji of a run, each with a known sound, except those that have none. */
  function shares(run: string, reading: string): ReadingPart[][] {
    const pieces: string[] = [];
    for (const character of run) {
      const previous = pieces.at(-1);
      if (previous && !known.has(character) && !known.has([...previous][0])) pieces[pieces.length - 1] = previous + character;
      else pieces.push(character);
    }
    const found: ReadingPart[][] = [];
    const share = (index: number, from: number, parts: ReadingPart[]) => {
      if (index === pieces.length) {
        if (from === reading.length) found.push(parts);
        return;
      }
      const text = pieces[index];
      for (let to = from + 1; to <= reading.length; to += 1) {
        const sound = reading.slice(from, to);
        if (follows.test(sound) || follows.test(reading.slice(to))) continue;
        if (known.get(text)?.has(sound) ?? sound.length >= [...text].length) share(index + 1, to, [...parts, { text, reading: sound }]);
      }
    };
    share(0, 0, []);
    return found;
  }

  return (written, reading) => {
    const tokens = written.replace(/\s/gu, '').match(/\p{Script=Han}+|./gu) ?? [];
    const kana = hiragana(reading.replace(/\s/gu, ''));
    // Every way to read the kana as written, with the rest for the kanji between them.
    const readings: string[][] = [];
    const read = (index: number, from: number, sounded: string[]) => {
      if (index === tokens.length) {
        if (from === kana.length) readings.push(sounded);
        return;
      }
      const token = tokens[index];
      if (!han.test(token)) {
        if (hiragana(token) === kana[from]) read(index + 1, from + 1, [...sounded, kana[from]]);
        return;
      }
      for (let to = from + 1; to <= kana.length; to += 1) read(index + 1, to, [...sounded, kana.slice(from, to)]);
    };
    read(0, 0, []);
    const ways = readings.map((sounded) => {
      const parts = tokens.map((token, index): ReadingPart[] => {
        if (!han.test(token)) return [token === sounded[index] ? { text: token } : { text: token, reading: sounded[index] }];
        const ways = whole.has(token) ? [] : shares(token, sounded[index]);
        return ways.length === 1 ? ways[0] : [{ text: token, reading: sounded[index] }];
      });
      // The kanji that are read with a sound of their own: of two ways to read a word, the one with more.
      const sure = parts.flat().filter((part) => part.reading !== undefined && known.get(part.text)?.has(part.reading)).length;
      return { parts: parts.flat(), sure };
    });
    const most = Math.max(...ways.map((way) => way.sure));
    const best = ways.filter((way) => way.sure === most);
    return best.length === 1 ? best[0].parts : [{ text: tokens.join(''), reading: kana }];
  };
}

/**
 * The reading of each way to write a word, and those that are left: 高校／高等学校 has one for each; 早い／速い, the same for
 * both; and 力, two (ちから, りょく), of which one goes over it.
 */
export function pairReadings(written: string, reading: string): { readonly readings: readonly string[]; readonly more: readonly string[] } {
  const pieces = written.split('／');
  const readings = reading.split('／');
  return { readings: pieces.map((_, index) => readings[index] ?? readings[0]), more: readings.slice(pieces.length) };
}
