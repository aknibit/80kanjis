/**
 * The bar of the full-screen views, the one of a kanji (kanji-ui.ts) and the one of a word (search-related.ts): the tile
 * of the header, which goes straight to the page, the way back, what its arrows go through, the arrows and the theme. On
 * phones there is only room for the way back and the arrows, and where it goes back to is only written if it fits (style.css).
 */
import { createThemeButton } from './theme.ts';

const backIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';

export interface ViewBar {
  readonly element: HTMLElement;
  /** The tile: to the page, from however many views. */
  readonly home: HTMLButtonElement;
  /** To what is under the view. */
  readonly back: HTMLButtonElement;
  /** Where list-context.ts paints what the arrows go through. */
  readonly context: HTMLElement;
  /** «Volver a…», with where it goes: a place of the site or, in Japanese, the kanji or the word under the view (view-stack.ts). */
  paintBack(place: string, japanese?: boolean): void;
  /** The name of the page, for the tile. */
  paintHome(place: string): void;
}

/** `steps` are the arrows, which each view paints. */
export function createViewBar(steps: HTMLElement): ViewBar {
  const element = document.createElement('div');
  element.className = 'kanji-focus-bar';
  const content = document.createElement('div');
  content.className = 'kanji-focus-bar-content shell';
  const ways = document.createElement('div');
  ways.className = 'kanji-focus-ways';
  const home = document.createElement('button');
  home.type = 'button';
  home.className = 'kanji-focus-home';
  home.innerHTML = '<span class="brand-seal" lang="ja" aria-hidden="true">八</span>';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'kanji-focus-back';
  // When the dialog opens, the focus is for this one, not for the tile before it.
  back.autofocus = true;
  back.setAttribute('aria-keyshortcuts', 'Escape');
  back.innerHTML = `${backIcon}<span>Volver</span>`;
  const label = back.lastElementChild!;
  ways.append(home, back);
  const context = document.createElement('p');
  context.className = 'list-context';
  content.append(ways, context, steps, createThemeButton());
  element.append(content);
  return {
    element, home, back, context,
    paintBack(place, japanese = false) {
      // When only «Volver» shows, the rest is still read out.
      const more = document.createElement('span');
      more.className = 'kanji-focus-back-more';
      // Three squares take as much as six letters: what fits beside the arrows of a phone.
      more.toggleAttribute('data-long', place.length > (japanese ? 3 : 6));
      const name = document.createElement('span');
      name.textContent = place;
      if (japanese) {
        name.className = 'kanji-focus-back-name';
        name.lang = 'ja';
      }
      if (place) more.append(' a ', name);
      label.replaceChildren('Volver', more);
    },
    paintHome(place) {
      home.title = `Ir directo a ${place || 'la página'}`;
      home.setAttribute('aria-label', home.title);
    },
  };
}
