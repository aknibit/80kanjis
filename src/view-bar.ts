/**
 * The bar of the full-screen views, the one of a kanji (kanji-ui.ts) and the one of a word (search-related.ts): the way
 * back, with the tile of the header before it, what its arrows go through, the arrows and the theme. On phones there is
 * only room for the way back and the arrows (style.css).
 */
import { createThemeButton } from './theme.ts';

const backIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';

export interface ViewBar {
  readonly element: HTMLElement;
  /** One button: its tile goes back too. */
  readonly back: HTMLButtonElement;
  /** Where list-context.ts paints what the arrows go through. */
  readonly context: HTMLElement;
}

/** `label` is what the back button says, and `steps` are the arrows, which each view paints. */
export function createViewBar(label: HTMLElement, steps: HTMLElement): ViewBar {
  const element = document.createElement('div');
  element.className = 'kanji-focus-bar';
  const content = document.createElement('div');
  content.className = 'kanji-focus-bar-content shell';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'kanji-focus-back';
  back.setAttribute('aria-keyshortcuts', 'Escape');
  back.innerHTML = `<span class="brand-seal" lang="ja" aria-hidden="true">八</span><span class="kanji-focus-back-label">${backIcon}</span>`;
  back.lastElementChild!.append(label);
  const context = document.createElement('p');
  context.className = 'list-context';
  content.append(back, context, steps, createThemeButton());
  element.append(content);
  return { element, back, context };
}
