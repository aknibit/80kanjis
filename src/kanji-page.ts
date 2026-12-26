/**
 * The kanji page, where the site opens: the 80 kanji with their words, under a short introduction. The introduction comes
 * after the search, which so stays where it is in every section, and folds away while there is something to find.
 */
import { collectionRows } from './lib/collection.ts';
import { collectionDifficulties, difficultyIcon, difficultyLabels } from './lib/difficulty.ts';
import { createKanjiSearch } from './lib/search.ts';
import { createStudyCatalog } from './lib/study-catalog.ts';
import { getRowDifficulty, getRowFilterState, matchesRowDifficulty, type RowDifficultyFilter } from './lib/row-difficulty.ts';
import type { DifficultySelector } from './difficulty-selector.ts';
import type { KanjiDetails, KanjiPage } from './kanji-ui.ts';
import type { PronunciationControls } from './pronunciation-ui.ts';
import type { SearchBar } from './search-bar.ts';
import type { SearchHints } from './search-placeholder.ts';
import type { CollectionDocument, Kanji, StudyItem, StudyItemId } from './types.ts';
import { lightUp, queryInUrl, type View } from './view.ts';

const arrowIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';

export const kanjiSearchLabel = 'Buscar en japonés o español por kanji, lectura o significado';
export const kanjiSearchHints: SearchHints = ['Busca en japonés o español: kanji, lectura o significado…',
  'Busca kanji, lectura o significado…', 'Busca kanji o significado…', 'Busca kanji o palabra…', 'Busca un kanji…'];

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** With a search, the results come right under the box. The introduction stays there for screen readers. */
function foldIntro(page: HTMLElement, query: string) {
  page.classList.toggle('is-searching', query.trim() !== '');
}

/** The page before its collection arrives: the introduction and an empty list. */
export function kanjiPageShell(): HTMLElement {
  const page = element('div', 'kanji-page');
  page.innerHTML = `
    <div class="intro-fold"><section class="intro" aria-labelledby="page-title">
      <h1 id="page-title">80 kanjis.<span> 240 palabras.</span></h1>
      <p class="intro-description">Infinidad de ejemplos para aprender a tu ritmo. <span>Cada kanji trae sus lecturas, tres palabras y seis frases con audio.</span></p>
    </section></div>
    <section class="collection" id="collection" aria-label="Colección de kanji" tabindex="-1">
      <div class="collection-toolbar collection-toolbar--count">
        <span id="result-count" role="status" aria-live="polite" aria-atomic="true">80 de 80 kanji</span>
        <p id="row-filter-hint" class="filter-hint">La dificultad más alta de la fila decide. Fácil requiere las cuatro entradas en fácil.</p>
      </div>
      <p id="collection-status" class="collection-status" role="status" aria-live="polite">Cargando la colección…</p>
      <p id="audio-status" class="audio-status" role="status" aria-live="polite"></p>
      <div id="kanji-grid" class="kanji-grid"></div>
      <div id="empty-state" class="empty-state" hidden>
        <span class="empty-character" lang="ja" aria-hidden="true">空</span>
        <h3>No encontramos resultados.</h3>
        <p>Prueba otra búsqueda o cambia el filtro de dificultad.</p>
        <p class="empty-related">Arriba tienes lo que hay en el resto de la web.</p>
        <button class="reset-button" id="reset-search" type="button">Ver toda la colección ${arrowIcon}</button>
      </div>
      <p class="collection-end" id="collection-end"><span></span><span lang="ja">一歩ずつ</span> Paso a paso, palabra a palabra.<span></span></p>
    </section>`;
  foldIntro(page, queryInUrl());
  return page;
}

/** The collection did not load: say so in its place. Coming back to the page tries again. */
export function showKanjiPageError(page: HTMLElement) {
  const status = page.querySelector<HTMLElement>('#collection-status')!;
  status.hidden = false;
  status.textContent = 'No se pudo cargar la colección. Recarga la página para volver a intentarlo.';
  status.classList.add('load-error');
  page.querySelector<HTMLElement>('#result-count')!.textContent = 'No disponible';
}

/**
 * The kanji page, once its collection is here. `page` is what `kanjiPageShell` put on the page to wait for it, and
 * `onDrawn` runs every time the rows change.
 */
export function createKanjiPage(page: HTMLElement, source: CollectionDocument, searchBar: SearchBar, difficulty: DifficultySelector,
  pronunciation: PronunciationControls, kanjiDetails: KanjiDetails, title: string, onDrawn: () => void): View {
  const find = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector)!;
  const kanji = collectionRows(source);
  const studyCatalog = createStudyCatalog(kanji);
  const { input } = searchBar;
  const grid = find('#kanji-grid');
  const count = find('#result-count');
  const emptyState = find('#empty-state');
  const collectionEnd = find('#collection-end');
  const audioStatus = find('#audio-status');
  const search = createKanjiSearch(kanji);
  const positions = new Map<string, number>(kanji.map((entry, index) => [entry.id, index + 1]));
  const difficulties = collectionDifficulties(source);
  const getDifficulty = (id: StudyItemId) => difficulties.get(id) ?? null;
  const rowRatings = new Map(studyCatalog.rows.map((row) => [row.id, getRowDifficulty(row, getDifficulty)]));
  const studyRows = new Map(studyCatalog.rows.map((row) => [row.id, row]));
  // The rows on screen, after the search and the difficulty: the full-screen view of a kanji steps through them.
  let visible: readonly Kanji[] = [];
  const rowIds = new Map(kanji.map((entry) => [entry.character, entry.id]));
  const rows: KanjiPage = {
    onScreen: () => visible.map((entry) => entry.character),
    context: () => ({ what: input.value.trim() || difficulty.value !== 'all' ? 'Kanjis' : `Los ${kanji.length} kanji`, level: difficulty.value, query: input.value.trim() }),
    row: (character) => {
      const id = rowIds.get(character);
      return id === undefined ? null : grid.querySelector<HTMLElement>(`[data-study-row-id="${CSS.escape(id)}"]`);
    },
  };

  function createStudyBlock(item: StudyItem, entry: Kanji, blockIndex: number): HTMLElement {
    const block = element('article', `study-block study-block--${item.type}`);
    block.dataset.studyItemId = item.id;
    block.dataset.studyItemType = item.type;
    // A repeated vocabulary item shares its data ID but needs a unique DOM heading ID.
    const headingId = `${entry.id}-item-${blockIndex}`;
    block.setAttribute('aria-labelledby', headingId);

    const meta = element('div', 'study-meta');
    const identity = element('div', 'study-identity');
    // The kanji's Info button already reads «Info kanji 01», so only words carry a type label.
    if (item.type === 'kanji') identity.append(kanjiDetails.createInfoButton(item.character, positions.get(entry.id)!));
    else identity.append(element('span', 'study-type', 'Vocabulario'));
    meta.append(identity);

    const content = element('div', 'study-content');
    if (item.type === 'kanji') {
      // Not a button of its own: the Info button covers the whole column, the large kanji included.
      const character = element('h3', 'kanji-character', item.character);
      character.id = headingId;
      character.lang = 'ja';
      const meanings = element('ul', 'kanji-meanings');
      meanings.setAttribute('aria-label', `Significados de ${item.character}`);
      meanings.append(...item.meanings.map((meaning) => element('li', 'meaning-chip', meaning)));
      content.append(character, meanings);
    } else {
      const japanese = element('div', 'word-japanese');
      japanese.lang = 'ja';
      const written = element('h3', 'word-written');
      written.id = headingId;
      written.append(kanjiDetails.renderWord(item.written, entry.character));
      const reading = element('span', 'word-reading', item.reading);
      japanese.append(written, reading);
      content.append(japanese, element('p', 'study-meaning', item.meanings.join(' · ')));
    }
    const controls = element('div', 'study-controls');
    const value = getDifficulty(item.id);
    const label = value === null ? 'Sin marcar' : difficultyLabels[value];
    const badge = element('span', 'difficulty-badge');
    badge.innerHTML = difficultyIcon(value);
    badge.dataset.difficulty = value ?? '';
    badge.title = label;
    badge.setAttribute('role', 'img');
    badge.setAttribute('aria-label', `Dificultad de ${item.type === 'kanji' ? item.character : item.written}: ${label}`);
    controls.append(badge);
    if (item.type === 'vocabulary') identity.prepend(pronunciation.createButton(item, audioStatus));
    meta.append(controls);
    block.append(meta, content);
    return block;
  }

  function createRow(entry: Kanji): HTMLElement {
    const row = element('section', 'study-row');
    row.dataset.studyRowId = entry.id;
    row.setAttribute('aria-label', `Kanji ${entry.character} y tres ejemplos de vocabulario`);
    const source = studyRows.get(entry.id)!;
    source.itemIds.forEach((id, index) => {
      row.append(createStudyBlock(studyCatalog.byId.get(id)!, entry, index));
    });
    return row;
  }

  // What the rows on the page were drawn from, to draw them again only when it changes.
  let drawn = '';
  let counts: Partial<Record<RowDifficultyFilter, number>> = {};
  const wanted = () => JSON.stringify([input.value.trim(), difficulty.value]);

  function render() {
    pronunciation.stop();
    audioStatus.textContent = '';
    const candidates = search(input.value);
    // The shared difficulty drop-down counts these results; Sin completar only appears while some row is incomplete.
    const filters = getRowFilterState(candidates.map((entry) => rowRatings.get(entry.id) ?? null), difficulty.value);
    counts = Object.fromEntries(filters.available.map((filter) => [filter, filters.counts[filter]]));
    difficulty.showCounts(counts);
    const results = candidates.filter((entry) => matchesRowDifficulty(rowRatings.get(entry.id) ?? null, difficulty.value));
    visible = results;
    grid.replaceChildren(...results.map(createRow));
    count.textContent = `${results.length} de ${kanji.length} kanji`;
    emptyState.hidden = results.length > 0;
    collectionEnd.hidden = results.length === 0;
    grid.hidden = results.length === 0;
    foldIntro(page, input.value);
    drawn = wanted();
    onDrawn();
  }

  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  function updateUrl() {
    const url = new URL(window.location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim());
    else url.searchParams.delete('q');
    window.history.replaceState(window.history.state, '', url);
  }
  function updateSearch() {
    render();
    clearTimeout(urlTimer);
    urlTimer = setTimeout(updateUrl, 200);
  }
  /** Opening or closing the full-screen kanji only changes ?kanji=: the rows stay, and with them the focus. */
  function draw() {
    difficulty.followUrl();
    if (wanted() === drawn) difficulty.showCounts(counts);
    else render();
  }

  find('#reset-search').addEventListener('click', () => {
    difficulty.select('all');
    searchBar.clear();
  });
  find('#collection-status').hidden = true;

  return {
    element: page,
    title,
    kanji: { page: rows },
    show() {
      searchBar.connect(grid.id, updateSearch);
      difficulty.connect(render, 'row-filter-hint');
      draw();
      // Typed before the collection arrived.
      if (input.value.trim() !== queryInUrl()) updateUrl();
    },
    sync() {
      clearTimeout(urlTimer);
      draw();
    },
    hide() {
      clearTimeout(urlTimer);
      pronunciation.stop();
      searchBar.disconnect();
      difficulty.disconnect();
    },
    otherLevels() {
      const { easy, medium, hard } = counts;
      return difficulty.value === 'all' ? {} : { easy, medium, hard, [difficulty.value]: 0 };
    },
    reveal(id) {
      const item = grid.querySelector<HTMLElement>(`[data-study-item-id="${CSS.escape(id)}"]`);
      if (item) lightUp(item);
    },
  };
}
