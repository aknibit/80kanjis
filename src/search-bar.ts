/**
 * The search bar at the top of every page: the box and, at its right and just as tall, the shared difficulty drop-down
 * (difficulty-selector.ts). There is one for the whole visit (main.ts): each section says what it searches and listens
 * to it while it shows. «/» focuses the box, Escape clears it, and nothing reacts while a Japanese input method is
 * still composing.
 */
import { fitPlaceholder, type SearchHints } from './search-placeholder.ts';

/**
 * 見, «ver, mirar», one of the 80, marks the search instead of a magnifier. It is the glyph of Noto Serif JP 500, drawn
 * at 28 px (style.css): the weight and size of the 八 of the header's seal, so both look written alike. The mask holds a wide line over
 * each of its seven strokes, in writing order, and style.css draws them one after another (`--at`, `--for`); without the
 * animation, the whole kanji shows.
 */
const searchKanji = `<svg viewBox="0 0 1000 1000" aria-hidden="true">
  <mask id="search-ink" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
    <g class="search-ink" fill="none" stroke="#fff">
      <path pathLength="1" stroke-width="92" d="M250 40V690" style="--at:.05s;--for:.15s"/>
      <path pathLength="1" stroke-width="134" d="M250 110H772V680" style="--at:.2s;--for:.24s"/>
      <path pathLength="1" stroke-width="44" d="M240 270H765" style="--at:.44s;--for:.11s"/>
      <path pathLength="1" stroke-width="44" d="M240 434H765" style="--at:.55s;--for:.11s"/>
      <path pathLength="1" stroke-width="30" d="M240 600H765" style="--at:.66s;--for:.12s"/>
      <path pathLength="1" stroke-width="170" d="M402 575C396 760 300 885 5 965" style="--at:.8s;--for:.2s"/>
      <path pathLength="1" stroke-width="170" d="M591 565V840C591 895 615 912 680 912H850C915 912 930 850 925 685" style="--at:1s;--for:.32s"/>
    </g>
  </mask>
  <path mask="url(#search-ink)" fill="currentColor" d="M252 586H757V614H252ZM252 420H757V448H252ZM252 256H757V284H252ZM716 96H706L748 48L838 117Q833 124 822 129Q811 135 796 138V640Q796 644 784 650Q773 655 757 661Q742 667 728 667H716ZM211 96V58L296 96H768V124H290V649Q290 653 281 660Q271 667 256 671Q241 676 224 676H211ZM553 586H632Q632 594 632 602Q632 611 632 617V845Q632 856 639 859Q645 863 671 863H768Q800 863 824 863Q848 863 859 862Q868 861 872 858Q877 855 880 848Q887 834 896 796Q904 758 914 712H927L929 853Q948 859 954 866Q960 874 960 886Q960 903 945 914Q929 925 888 930Q846 935 765 935H657Q613 935 591 929Q569 923 561 906Q553 890 553 861ZM363 599H452Q440 706 395 777Q350 847 265 889Q180 932 46 955L42 940Q154 907 221 862Q288 817 321 753Q354 689 363 599Z"/>
</svg>`;
export const closeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';

/** What the bar says and offers in a section. */
export interface SearchSetup {
  /** What it searches, for screen readers. */
  readonly label: string;
  /** What it can find, from the longest text to the shortest: the first one that fits is shown. */
  readonly hints: SearchHints;
  /** Whether the section also filters by difficulty. */
  readonly leveled: boolean;
}

export interface SearchBar {
  readonly element: HTMLElement;
  readonly input: HTMLInputElement;
  /** Under the box, inside the same panel: what the rest of the site has about the search (search-related.ts). */
  readonly related: HTMLElement;
  /** Set it up for a section, also after `disable`. */
  use(setup: SearchSetup): void;
  /**
   * Call `onSearch` every time the text changes: typing, finishing a composition or clearing it. `controls` is the id
   * of the results it filters.
   */
  connect(controls: string, onSearch: () => void): void;
  disconnect(): void;
  /** Empty the box and return to it, as its × does. */
  clear(): void;
  /** There is nothing to search: its section could not load. */
  disable(): void;
}

export function createSearchBar(difficulty: HTMLElement): SearchBar {
  const element = document.createElement('div');
  element.className = 'search-bar';
  // The icon belongs to the label, so pressing it also focuses the box. The × and the «/» hint take turns in CSS,
  // depending on whether the box is empty.
  element.innerHTML = `
    <form class="search-form" role="search" autocomplete="off">
      <div class="search-box">
        <label class="search-icon" title="見: ver, mirar">${searchKanji}<span class="visually-hidden"></span></label>
        <input type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" />
        <button class="clear-button" type="button" aria-label="Borrar búsqueda">${closeIcon}</button>
        <kbd aria-hidden="true">/</kbd>
      </div>
    </form>`;
  const form = element.querySelector('form')!;
  const input = element.querySelector('input')!;
  const iconLabel = element.querySelector('label')!;
  input.id = 'search';
  iconLabel.htmlFor = input.id;
  const showHints = fitPlaceholder(input);
  const related = document.createElement('div');
  related.className = 'search-related';
  related.id = 'search-related';
  related.inert = true;
  element.append(difficulty, related);
  const disable = (disabled: boolean) => {
    element.querySelectorAll<HTMLInputElement | HTMLButtonElement>('.search-form :is(input, button), .difficulty-selector button')
      .forEach((control) => { control.disabled = disabled; });
  };

  let listener: (() => void) | undefined;
  function clear() {
    input.value = '';
    listener?.();
    input.focus();
  }
  form.addEventListener('submit', (event) => event.preventDefault());
  element.querySelector('.clear-button')!.addEventListener('click', clear);
  input.addEventListener('input', (event) => {
    if (!(event instanceof InputEvent) || !event.isComposing) listener?.();
  });
  input.addEventListener('compositionend', () => listener?.());
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    clear();
  });
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.key === '/' && !event.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey
      && !document.querySelector('dialog[open]') && !target.closest('input, textarea, [contenteditable="true"]')) {
      event.preventDefault();
      input.focus();
    }
  });

  return {
    element,
    input,
    related,
    clear,
    use({ label, hints, leveled }) {
      disable(false);
      iconLabel.querySelector('span')!.textContent = label;
      // Before the hints: the box is wider without the drop-down.
      difficulty.hidden = !leveled;
      showHints(hints);
    },
    connect(controls, onSearch) {
      input.setAttribute('aria-controls', `${controls} related-results`);
      listener = onSearch;
    },
    disconnect() { listener = undefined; },
    disable: () => disable(true),
  };
}
