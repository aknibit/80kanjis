import type { KanjiDetailsPage } from './kanji-ui.ts';
import type { Difficulty } from './types.ts';

/** How many more results a view would show for the search at each level that the difficulty leaves out. */
export type OtherLevels = Partial<Record<Difficulty, number>>;

/**
 * A section as main.ts shows it. The header, the menu, the search bar, the audio player and the kanji dialog are there
 * once for the whole visit; a view is what changes under the search bar when the section does. It is built once and kept,
 * so going back to a section finds it as it was: the counters left open, the order of the cards, the scroll.
 */
export interface View {
  /** What goes under the search bar. */
  readonly element: HTMLElement;
  /** The title of the document while it shows. */
  readonly title: string;
  /** What the kanji dialogs, which main.ts opens and closes, need from it. */
  readonly kanji: KanjiDetailsPage;
  /**
   * It is on the page: take over the search bar and the difficulty, and draw what the address and the box say. When the
   * site opens on it, the box may already have something typed.
   */
  show(): void;
  /** The address or the box changed under it (back and forward): draw again only if that changes what it shows. */
  sync(): void;
  /** It is about to leave the page: let go of all of that, with no timer left that could touch the next address. */
  hide(): void;
  otherLevels(): OtherLevels;
  /** Go to one of its entries, which a link asked for: open it and light it up for a moment. */
  reveal(id: string): void;
}

/** Scroll to an entry, with the focus, and light it up for a moment (style.css). */
export function lightUp(entry: HTMLElement, focus: HTMLElement = entry): void {
  if (focus === entry && !entry.hasAttribute('tabindex')) entry.tabIndex = -1;
  focus.focus({ preventScroll: true });
  // A counter opens to a table taller than the window: from its start, then.
  entry.scrollIntoView({ block: entry.offsetHeight > window.innerHeight * .6 ? 'start' : 'center', behavior: 'instant' });
  entry.classList.remove('is-found');
  // Read the layout, so that the light starts again when it is asked for twice.
  void entry.offsetWidth;
  entry.classList.add('is-found');
  window.setTimeout(() => entry.classList.remove('is-found'), 2200);
}

/** The search in the address, which main.ts puts in the box. */
export const queryInUrl = () => new URLSearchParams(window.location.search).get('q') ?? '';
