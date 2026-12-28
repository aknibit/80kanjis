/**
 * How a word is written, on the squared paper to practise writing (genkou youshi): a character in each square and, over
 * its kanji, how they are read (lib/furigana.ts), as in the introduction of the home page. Every word of the site goes on
 * it, except the 80 kanji of the home page and the list of results of the search. These squares are still; those of the
 * headers and of the search are written stroke by stroke (kanji-writing.ts). Style.css sizes them: --square, from the
 * room there is and from how many share the line.
 */
import { pairReadings, type ReadingPart, type SplitReading } from './lib/furigana.ts';

/** 〜 and ／ are not written: they stand between the squares. */
const between = /[／〜]/u;
/** Makes the square of a character. */
type Square = (character: string) => HTMLElement;

function span(className: string, text = ''): HTMLElement {
  const result = document.createElement('span');
  result.className = className;
  result.textContent = text;
  return result;
}

function squareOf(character: string, make: Square): HTMLElement {
  const square = make(character);
  square.classList.add('paper-square');
  return square;
}

/** The characters that are read together under their reading, in the strip over the squares, which is empty over a hiragana. */
function unitOf({ text, reading = '' }: ReadingPart, next: ReadingPart | undefined, make: Square): HTMLElement {
  const unit = span('paper-unit');
  const squares = [...text];
  const strip = span('paper-reading', reading);
  strip.setAttribute('aria-hidden', 'true');
  // How large each kana of the reading can be, in squares: it can go on over the next one, if it has nothing over it.
  if (reading) unit.style.setProperty('--fit', ((squares.length + (next && !next.reading ? .5 : 0)) / [...reading].length).toFixed(3));
  unit.append(strip, ...squares.map((character) => squareOf(character, make)));
  return unit;
}

/** A way to write a word: the line can break after it. `parts` is how it is read, if it needs it. */
interface Piece {
  readonly text: string;
  readonly parts?: readonly ReadingPart[];
}
const piecesOf = (written: string) => written.split(/(?<=[\s／])/u).map((piece) => piece.trim());

function lay(paper: HTMLElement, pieces: readonly Piece[], make: Square) {
  paper.classList.add('paper');
  const counts: number[] = [];
  const widths: number[] = [];
  for (const { text, parts } of pieces) {
    const piece = span('paper-piece');
    const [, before, word, after] = /^([／〜]*)(.*?)([／〜]*)$/u.exec(text)!;
    const marks = (characters: string) => [...characters].map((character) => span('paper-between', character));
    // おてあらい, beside トイレ, needs no strip.
    const units = parts?.some(({ reading }) => reading) ? parts : undefined;
    piece.classList.toggle('paper-piece--read', units !== undefined);
    piece.append(...marks(before),
      ...units ? units.map((part, index) => unitOf(part, units[index + 1], make)) : [...word].map((character) => squareOf(character, make)),
      ...marks(after));
    counts.push([...word].length);
    // Each mark takes about two thirds of a square.
    widths.push([...word].length + .7 * [...text].filter((character) => between.test(character)).length);
    if (paper.firstChild) paper.append(document.createElement('wbr'));
    paper.append(piece);
  }
  // For style.css: how many squares there are, how many in the longest piece, and how wide that one is, in squares, with
  // what stands between them.
  paper.style.setProperty('--all', String(counts.reduce((sum, count) => sum + count, 0)));
  paper.style.setProperty('--letters', String(Math.max(...counts)));
  paper.style.setProperty('--width', String(Math.max(...widths)));
}

/**
 * Put a word on `paper` without its reading, with the square that `square` makes for each character. The line breaks
 * between its pieces: two ways to write it, or the parts of a phrase.
 */
export function layPaper(paper: HTMLElement, written: string, square: Square = (character) => span('', character)): void {
  lay(paper, piecesOf(written).map((text) => ({ text })), square);
}

export interface SquaredWord {
  /** How it is read; a word in hiragana is its own reading, and shows none. */
  readonly reading?: string;
  readonly split?: SplitReading;
  /** The square of a kanji that opens something. */
  readonly button?: (character: string) => HTMLElement | undefined;
}

/**
 * A word in still squares, with its reading over them. A screen reader reads both whole, not letter by letter, and the
 * kanji that open something stay within its reach.
 */
export function squaredWord(written: string, { reading, split, button }: SquaredWord = {}): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const own = reading !== undefined && reading.replace(/\s/gu, '') !== written.replace(/\s/gu, '') ? reading : undefined;
  const whole = span('visually-hidden paper-text', own ? `${written}, ${own}` : written);
  const paper = document.createElement('span');
  whole.lang = paper.lang = 'ja';
  let opens = false;
  const readings = own && split ? pairReadings(written, own).readings : [];
  lay(paper, piecesOf(written).map((text, index) => ({ text, parts: readings[index] ? split!(text.replace(/[／〜]/gu, ''), readings[index]) : undefined })), (character) => {
    const pressed = button?.(character);
    if (pressed) { opens = true; return pressed; }
    const still = span('', character);
    still.setAttribute('aria-hidden', 'true');
    return still;
  });
  if (!opens) paper.setAttribute('aria-hidden', 'true');
  fragment.append(whole, paper);
  return fragment;
}
