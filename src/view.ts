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
  /**
   * It is on the page: take over the search bar, the difficulty and the kanji dialog, and draw what the address and the
   * box say. `first` when the page opens on it, which may already have something typed in the box.
   */
  show(first: boolean): void;
  /** The address or the box changed under it (back and forward): draw again only if that changes what it shows. */
  sync(): void;
  /** It is about to leave the page: let go of all of that, with no timer left that could touch the next address. */
  hide(): void;
}

/** The search in the address, which main.ts puts in the box. */
export const queryInUrl = () => new URLSearchParams(window.location.search).get('q') ?? '';
