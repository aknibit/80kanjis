import type { StudyDocument } from './content-types.ts';

/** The hints of a search box, from the longest text to the shortest. */
export type SearchHints = readonly [string, ...string[]];

/**
 * Shows the longest search hint that fits the input; the last one, the shortest, when none does.
 * Measured with the input's own font, so it adapts to any width without fixed breakpoints.
 * Returns what changes the hints, when the section does.
 */
export function fitPlaceholder(input: HTMLInputElement): (hints: SearchHints) => void {
  const context = document.createElement('canvas').getContext('2d');
  let hints: SearchHints = ['Busca…'];
  const update = () => {
    if (!context || input.clientWidth === 0) return;
    const style = getComputedStyle(input);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    input.placeholder = hints.find((hint) => context.measureText(hint).width <= input.clientWidth) ?? hints.at(-1)!;
  };
  new ResizeObserver(update).observe(input);
  // DM Sans may load after the first measurement and change the text width.
  void document.fonts.ready.then(update);
  return (next) => {
    hints = next;
    input.placeholder = hints[0];
    update();
  };
}

/**
 * What each kind of section can find, from the longest text to the shortest: the search box shows the first that fits.
 * All start with «Busca»: the box has no magnifier to say it.
 */
export const studySearchHints: Record<StudyDocument['kind'], SearchHints> = {
  counters: ['Busca qué contar, un contador o una lectura…', 'Busca un contador o una lectura…', 'Busca qué contar…', 'Busca lecturas…'],
  lexicon: ['Busca en japonés o español: escritura, lectura o significado…', 'Busca palabra, lectura o significado…',
    'Busca palabra o significado…', 'Busca una palabra…', 'Busca palabras…'],
  kana: ['Busca un kana o su lectura en letras latinas…', 'Busca un kana: ka, shi…'],
};
