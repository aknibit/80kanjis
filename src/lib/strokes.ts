/**
 * How a character is written: public/strokes/ has a file for each one that a square can show, kanji or kana, which
 * scripts/build-strokes.py makes from the glyph of Noto Serif JP and the stroke order of KanjiVG. A file is about 1 KB,
 * and is only asked for when its square shows.
 */
export interface Stroke {
  /** The line that uncovers it, in the direction in which it is written, and how wide it has to be. */
  readonly line: string;
  readonly width: number;
  readonly length: number;
  /** The shapes of the glyph that it writes. Two strokes can share one: each uncovers its part. */
  readonly shapes: readonly number[];
}

export interface KanjiStrokes {
  readonly kanji: string;
  /** SVG paths, in a view box of 1000 × 1000. */
  readonly shapes: readonly string[];
  /** In writing order. */
  readonly strokes: readonly Stroke[];
}

export const strokesDirectory = 'strokes';
export const strokesFile = (character: string) => `${character.codePointAt(0)!.toString(16)}.json`;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isPath = (value: unknown): value is string => typeof value === 'string' && /^M[-\d MLCQZ]+$/.test(value);
const isSize = (value: unknown): value is number => typeof value === 'number' && value > 0 && value < 10_000;

export function parseStrokes(input: string, character: string): KanjiStrokes {
  const data: unknown = JSON.parse(input);
  const valid = isObject(data) && data.kanji === character
    && Array.isArray(data.shapes) && data.shapes.length > 0 && data.shapes.every(isPath)
    && Array.isArray(data.strokes) && data.strokes.length > 0 && data.strokes.every((stroke: unknown) => isObject(stroke)
      && isPath(stroke.line) && isSize(stroke.width) && isSize(stroke.length)
      && Array.isArray(stroke.shapes) && stroke.shapes.length > 0 && stroke.shapes.every((shape) => (data.shapes as unknown[])[shape as number] !== undefined));
  if (!valid) throw new Error(`Los trazos de ${character} no son válidos.`);
  return data as unknown as KanjiStrokes;
}

/**
 * When each stroke starts and how long it takes, in seconds, for a character or for a whole word: a longer one takes
 * longer, and the pen lifts in between. `slowly` is for when someone asks to see it again, to follow the order and the
 * direction of the strokes, however many there are.
 */
export function strokeTimes(strokes: readonly Stroke[], slowly = false): { readonly at: number; readonly seconds: number }[] {
  const lift = slowly ? .25 : .06;
  const own = strokes.map(({ length }) => (slowly ? .2 + length / 1500 : .08 + length / 3400));
  const total = own.reduce((sum, seconds) => sum + seconds + lift, 0);
  // With many strokes it goes faster: nobody waits more than about three seconds, unless they asked for it.
  const pace = slowly ? 1 : Math.min(1, 3 / total);
  let at = .2;
  return own.map((seconds) => {
    const time = { at, seconds: seconds * pace };
    at += (seconds + lift) * pace;
    return time;
  });
}
