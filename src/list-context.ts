/**
 * What the arrows of a full-screen view go through, beside them in its bar: «Kanjis Fácil con «agua»», or «Resultados
 * de «fu»». Without it, «3 de 12» does not say twelve of what. The view of a kanji (kanji-ui.ts) and the one of a word
 * (search-related.ts) share it.
 */
import { difficultyIcon } from './lib/difficulty.ts';
import { rowDifficultyFilters, type RowDifficultyFilter } from './lib/row-difficulty.ts';

export interface ListContext {
  /** What the list is of: «Kanjis», «Resultados de». */
  readonly what: string;
  /** The level that filters it. */
  readonly level?: RowDifficultyFilter;
  readonly query?: string;
}

/** Whether something narrows the list down. */
export const isNarrowed = ({ level = 'all', query = '' }: ListContext) => level !== 'all' || query !== '';

/** The same in words, for the name of the arrows. */
export function contextText({ what, level = 'all', query = '' }: ListContext): string {
  return [what, level === 'all' ? '' : `de dificultad ${rowDifficultyFilters[level]}`, query && (level === 'all' && what.endsWith(' de') ? `«${query}»` : `con «${query}»`)]
    .filter(Boolean).join(' ');
}

/** Paint it in its place in the bar. */
export function paintContext(place: HTMLElement, context: ListContext): void {
  const { what, level = 'all', query = '' } = context;
  const part = (className: string, text: string) => {
    const result = document.createElement('span');
    result.className = className;
    result.textContent = text;
    return result;
  };
  place.toggleAttribute('data-narrowed', isNarrowed(context));
  place.title = contextText(context);
  place.replaceChildren(part('list-context-what', what));
  if (level !== 'all') {
    // With the dots and the tint of the drop-down that chose it.
    const chip = part('list-context-level', rowDifficultyFilters[level]);
    chip.dataset.difficulty = level;
    chip.insertAdjacentHTML('afterbegin', difficultyIcon(level === 'unrated' ? null : level));
    place.append(' ', chip);
  }
  if (query) {
    if (!what.endsWith(' de')) place.append(' ', part('list-context-with', 'con'));
    place.append(' ', part('list-context-query', `«${query}»`));
  }
}
