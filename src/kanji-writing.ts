/**
 * The large kanji of the window and of the full-screen view (kanji-ui.ts), and the words of the search in large
 * (search-related.ts): in squares of the paper to practise writing (genkou youshi), where they are written stroke by stroke, in its order, each time that it opens or is pressed. Each stroke is a mask over
 * its shapes of the glyph, uncovered along its line (lib/strokes.ts), so at the end it is the same kanji as in the text.
 */
import { fetchFile } from './lib/content.ts';
import { layPaper } from './paper.ts';
import { parseStrokes, strokesDirectory, strokesFile, strokeTimes, type KanjiStrokes } from './lib/strokes.ts';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
/** With a slower connection the kanji shows already written: nobody waits for an animation. */
const patience = 700;

const requests = new Map<string, Promise<KanjiStrokes>>();
export function strokesOf(character: string): Promise<KanjiStrokes> {
  let request = requests.get(character);
  if (!request) {
    request = fetchFile(`${strokesDirectory}/${strokesFile(character)}`).then((text) => parseStrokes(text, character));
    // Asked for again the next time that it opens.
    request.catch(() => requests.delete(character));
    requests.set(character, request);
  }
  return request;
}

/** Ask for the strokes of a kanji that may open next. */
export function warmStrokes(character: string | undefined): void {
  if (character && !reducedMotion.matches) strokesOf(character).catch(() => {});
}

function svg(tag: string, attributes: Readonly<Record<string, string | number>>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

let drawings = 0;
function drawing({ shapes, strokes }: KanjiStrokes, times = strokeTimes(strokes)): SVGElement {
  // The same kanji can be in the window and in the view under it.
  const id = `kanji-ink-${++drawings}`;
  const result = svg('svg', { viewBox: '0 0 1000 1000', focusable: 'false' });
  strokes.forEach((stroke, index) => {
    const mask = svg('mask', { id: `${id}-${index}`, maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: 1100, height: 1100 });
    const ink = svg('g', { class: 'ink', fill: 'none', stroke: '#fff', 'stroke-linejoin': 'round' });
    const { at, seconds } = times[index];
    const line = svg('path', { d: stroke.line, pathLength: 1, 'stroke-width': stroke.width });
    // Not as a style attribute, which the content security policy of the build forbids.
    line.style.setProperty('--at', `${at.toFixed(2)}s`);
    line.style.setProperty('--for', `${seconds.toFixed(2)}s`);
    ink.append(line);
    mask.append(ink);
    result.append(mask, svg('path', { mask: `url(#${id}-${index})`, fill: 'currentColor', d: stroke.shapes.map((shape) => shapes[shape]).join('') }));
  });
  return result;
}

/** The drawing for a square that was pressed: slowly, to follow it. */
function slowDrawing(strokes: KanjiStrokes, times = strokeTimes(strokes.strokes, true)): SVGElement {
  const result = drawing(strokes, times);
  result.classList.add('is-slow');
  return result;
}

/** What a square holds: the character as text and, over it, its drawing. `write` draws it, from the start each time. */
function fill(square: HTMLElement, character: string): (drawn: SVGElement) => void {
  const glyph = document.createElement('span');
  glyph.className = 'square-glyph';
  glyph.lang = 'ja';
  glyph.textContent = character;
  square.append(glyph);
  let last: SVGElement | undefined;
  return (drawn) => {
    square.dataset.ink = 'drawn';
    last?.remove();
    last = drawn;
    square.append(drawn);
  };
}

/** Squares wait empty for their strokes, but not for long: then they show their text. True if they were still waiting. */
function wait(squares: readonly HTMLElement[]): () => boolean {
  for (const square of squares) square.dataset.ink = 'waiting';
  const stop = () => {
    clearTimeout(timer);
    const waiting = squares.filter((square) => square.dataset.ink === 'waiting');
    for (const square of waiting) delete square.dataset.ink;
    return waiting.length > 0;
  };
  const timer = setTimeout(stop, patience);
  return stop;
}

/** A kanji in its square, which writes it again when it is pressed. With reduced motion it is only the kanji. */
export function writtenKanji(character: string): HTMLElement {
  const still = reducedMotion.matches;
  const square = document.createElement(still ? 'span' : 'button');
  square.className = 'kanji-square';
  const write = fill(square, character);
  if (still) {
    square.setAttribute('aria-hidden', 'true');
    return square;
  }
  square.setAttribute('type', 'button');
  square.setAttribute('aria-label', `Volver a escribir ${character}`);
  square.title = 'Volver a escribirlo';
  square.addEventListener('click', () => { strokesOf(character).then((strokes) => write(slowDrawing(strokes)), () => {}); });
  const stop = wait([square]);
  strokesOf(character).then((strokes) => { if (stop()) write(drawing(strokes)); }, stop);
  return square;
}

/**
 * The squares of a word, inside `word`, a button: they are written one after another when they show and when the button is
 * pressed with the keyboard. With the pointer, only the one under it. With reduced motion there is only the text, and
 * `word` is not a button. A character without strokes shows its text.
 */
export function writeWord(word: HTMLElement, squares: readonly { readonly element: HTMLElement; readonly character: string }[]): void {
  const writers = squares.map(({ element, character }) => fill(element, character));
  if (!(word instanceof HTMLButtonElement)) return;
  const writeAll = (found: readonly (KanjiStrokes | undefined)[], slowly = false) => {
    const times = strokeTimes(found.flatMap((strokes) => strokes?.strokes ?? []), slowly);
    let from = 0;
    found.forEach((strokes, index) => {
      if (!strokes) return;
      writers[index]((slowly ? slowDrawing : drawing)(strokes, times.slice(from, from + strokes.strokes.length)));
      from += strokes.strokes.length;
    });
  };
  const ask = () => Promise.all(squares.map(({ character }) => strokesOf(character).catch(() => undefined)));
  word.addEventListener('click', (event) => {
    const pressed = squares.findIndex(({ element }) => event.target instanceof Node && element.contains(event.target));
    if (pressed === -1) void ask().then((found) => writeAll(found, true));
    else strokesOf(squares[pressed].character).then((strokes) => writers[pressed](slowDrawing(strokes)), () => {});
  });
  const stop = wait(squares.map(({ element }) => element));
  void ask().then((found) => { if (stop()) writeAll(found); });
}

/**
 * A word in large that writes itself (writeWord), without its reading. `kindOf` says which kanji have a window, for their
 * colour.
 */
export function writtenWord(written: string, kindOf: (character: string) => string | undefined): HTMLElement {
  const word = document.createElement(reducedMotion.matches ? 'p' : 'button');
  word.className = 'related-star-written';
  if (word instanceof HTMLButtonElement) {
    word.type = 'button';
    word.title = 'Volver a escribirlo';
    word.setAttribute('aria-label', `Volver a escribir ${written}`);
  } else word.lang = 'ja';
  const filled: { element: HTMLElement; character: string }[] = [];
  layPaper(word, written, (character) => {
    const square = document.createElement('span');
    const kind = kindOf(character);
    if (kind) square.dataset.kind = kind;
    filled.push({ element: square, character });
    return square;
  });
  writeWord(word, filled);
  return word;
}
