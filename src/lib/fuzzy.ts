/**
 * How well what someone types fits a word, and with which of its letters, as code editors do: «fu» is fuego from the
 * start, saifu inside and flauta by skipping letters. Both come normalized (normalizeSearch).
 */
export type FitKind = 'same' | 'start' | 'inside' | 'skipped';

export interface Fit {
  readonly kind: FitKind;
  /** The letters of the word that were typed, by position. */
  readonly at: readonly number[];
  /** Up to 1, to order the ones of the same kind: how much of the word is typed, less what was skipped. */
  readonly closeness: number;
}

const run = (from: number, length: number) => Array.from({ length }, (_, index) => from + index);

/**
 * The letters in order, with the first one in its place and few in between: two, or three from six letters on. More
 * than that and almost any word has them. The ones that keep more letters together win.
 */
function skipping(typed: string, word: string): Fit | null {
  const allowed = typed.length > 5 ? 3 : 2;
  if (typed.length < 2 || typed[0] !== word[0] || word.length <= typed.length) return null;
  let best: { at: number[]; gaps: number; pieces: number } | null = null;
  const follow = (letter: number, at: number[], gaps: number, pieces: number) => {
    if (letter === typed.length) {
      if (!best || pieces < best.pieces || (pieces === best.pieces && gaps < best.gaps)) best = { at, gaps, pieces };
      return;
    }
    const next = at.at(-1)! + 1;
    for (let place = next; place < word.length && gaps + place - next <= allowed; place += 1) {
      if (word[place] === typed[letter]) follow(letter + 1, [...at, place], gaps + place - next, pieces + Number(place > next));
    }
  };
  follow(1, [0], 0, 1);
  // The callback assigns it, which the compiler does not follow.
  const found = best as { at: number[]; gaps: number; pieces: number } | null;
  return found && { kind: 'skipped', at: found.at, closeness: Math.max(0, typed.length / word.length - (found.gaps + found.pieces - 1) * .1) };
}

export function fit(typed: string, word: string): Fit | null {
  if (!typed || !word) return null;
  const closeness = typed.length / word.length;
  if (word === typed) return { kind: 'same', at: run(0, typed.length), closeness: 1 };
  if (word.startsWith(typed)) return { kind: 'start', at: run(0, typed.length), closeness };
  // One letter is inside of every word.
  const inside = typed.length > 1 ? word.indexOf(typed) : -1;
  if (inside > 0) return { kind: 'inside', at: run(inside, typed.length), closeness };
  return skipping(typed, word);
}
