import { collectionRows, loadCollection } from './lib/collection.ts';
import { collectionDifficulties, difficultyIcon, difficultyLabels } from './lib/difficulty.ts';
import { createKanjiSearch } from './lib/search.ts';
import { createStudyCatalog } from './lib/study-catalog.ts';
import { audioSource, counterAudioDirectory, modifierAudioDirectory, verbAudioDirectory } from './lib/audio.ts';
import { setupPronunciation } from './pronunciation-ui.ts';
import { setupKanjiDetails } from './kanji-ui.ts';
import { getRowDifficulty, getRowFilterState, matchesRowDifficulty } from './lib/row-difficulty.ts';
import { setupDifficultySelector, type DifficultySelector } from './difficulty-selector.ts';
import type { CollectionDocument, Kanji, StudyItem, StudyItemId } from './types.ts';
import { loadNavigation, loadStudyDocument, resolveSection, sectionHref } from './lib/content.ts';
import { renderStudyPage } from './content-ui.ts';
import { setupThemeToggle } from './theme.ts';
import { fitPlaceholder } from './search-placeholder.ts';
import { trackInputModality } from './input-modality.ts';
import { setupAccount } from './account-ui.ts';
import { version } from '../package.json';
import './style.css';

trackInputModality();

const searchIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg>';
const arrowIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';
const closeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';
const moonIcon = '<svg class="theme-icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z"/></svg>';
const sunIcon = '<svg class="theme-icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/></svg>';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <a class="skip-link" href="#main-content">Saltar al contenido</a>
  <header class="site-header shell" id="top">
    <a class="brand" href="./" aria-label="80 kanjis, inicio">
      <span class="brand-seal" lang="ja" aria-hidden="true">八</span>
      <span>80<span class="brand-light">kanjis</span><span class="brand-dot">.</span></span>
    </a>
    <div class="header-right">
      <span class="language-pair"><span lang="ja">日本語</span><span class="language-line"></span>ESPAÑOL</span>
      <div class="header-actions">
        <button class="theme-button" id="theme-toggle" type="button" aria-label="Modo oscuro" aria-pressed="false">${moonIcon}${sunIcon}</button>
        <button class="about-button" id="open-about" type="button" aria-label="Sobre esta colección">?</button>
      </div>
    </div>
  </header>
  <nav class="section-nav shell" id="section-nav" aria-label="Secciones de estudio"></nav>
  <main class="shell" id="main-content" tabindex="-1">
    <div class="difficulty-selector" id="difficulty-selector" hidden></div>
    <div id="kanji-page">
    <section class="intro" aria-labelledby="page-title">
      <h1 id="page-title">80 kanjis.<span> 240 palabras.</span></h1>
      <p class="intro-description">Infinidad de ejemplos para aprender a tu ritmo.</p>
    </section>

    <section class="collection" id="collection" aria-label="Colección de kanji" tabindex="-1">
      <form class="search-form" role="search" autocomplete="off">
        <label class="visually-hidden" for="search">Buscar en japonés o español por kanji, lectura o significado</label>
        <div class="search-box">
          ${searchIcon}
          <input id="search" type="search" spellcheck="false" aria-controls="kanji-grid" />
          <button id="clear-search" class="clear-button" type="button" aria-label="Borrar búsqueda" hidden>${closeIcon}</button>
          <kbd id="search-shortcut" aria-hidden="true">/</kbd>
        </div>
      </form>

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
        <button class="reset-button" id="reset-search" type="button">Ver toda la colección ${arrowIcon}</button>
      </div>
      <p class="collection-end" id="collection-end"><span></span><span lang="ja">一歩ずつ</span> Paso a paso, palabra a palabra.<span></span></p>
    </section>
    </div>
    <div id="study-page" hidden><p class="collection-status" role="status">Cargando la sección…</p></div>
    <div id="account-page" hidden></div>
  </main>
  <footer class="site-footer shell"><span><strong>80kanjis.</strong> Una pequeña colección, un gran comienzo. <span class="site-version">v${version}</span></span><a href="#top">Volver arriba <span aria-hidden="true">↑</span></a></footer>

  <dialog id="about-dialog" aria-labelledby="about-title">
    <div class="dialog-header"><span class="eyebrow">SOBRE LA COLECCIÓN</span><button id="close-about" class="clear-button" type="button" aria-label="Cerrar información">${closeIcon}</button></div>
    <h2 id="about-title">Un pequeño paso cada día.</h2>
    <p>Una herramienta de consulta y estudio: kanji, contadores, kana, verbos, vocabulario, adjetivos y adverbios. Las nuevas secciones reúnen los apuntes organizados del primer curso y las tablas de referencia indicadas en cada página.</p>
    <p>80 kanji y tres ejemplos por carácter, con lecturas en hiragana y significados en español, a partir de <cite>80 kanjis x 3 palabras.pdf</cite>.</p>
    <p>Busca por carácter, palabra, lectura o significado. Puedes escribir sin tildes y usar hiragana o katakana. Las lecturas se muestran siempre junto a las palabras.</p>
    <p>La dificultad que elijas arriba a la derecha vale para todas las secciones, y este navegador la recuerda para la próxima visita.</p>
    <p>Los filtros conservan la fila entera: Difícil si cualquier entrada es difícil; Medio si hay alguna media y ninguna difícil; Fácil solo si las cuatro son fáciles. Sin completar agrupa las filas que solo tienen entradas fáciles o sin marcar y todavía no están completas.</p>
    <p>En las fichas, uno, dos o tres puntos destacados indican fácil, medio y difícil. Tres puntos atenuados indican que la dificultad está sin marcar.</p>
    <p>En el vocabulario, el kanji de la fila aparece en verde, los otros de los 80 en azul y los avanzados en rojo. Pulsa el kanji verde o cualquier punto de la primera columna de la fila, la sombreada, para verlo a pantalla completa y pasar al anterior o al siguiente de la lista, con las flechas del teclado o de la barra superior; los azules y los rojos abren una ventana con su significado y ejemplos. «Avanzado» indica que está fuera de los 80 principales. En los contadores, los verbos y los adjetivos y adverbios, los kanji también aparecen en azul o en rojo y abren su ventana, y las traducciones de las frases se ocultan como en las ventanas, para que intentes adivinarlas. Cada ventana tiene un botón para ver el kanji a pantalla completa.</p>
    <p>En el vocabulario, el interruptor Flashcards oculta el significado en el reverso de cada ficha: pulsa una para darle la vuelta. Este navegador recuerda si lo dejas activado.</p>
    <p class="dialog-note">Se conserva la escritura del documento, con las conversiones revisadas a kanji de la colección y los de apoyo 個, 色 y 庭. 時 y 前 ya aparecían en el vocabulario original y también se pueden consultar como kanji de apoyo. Los ejemplos marcados como duplicados se han completado con su lectura y significado de la misma colección.</p>
    <p class="dialog-note">Los significados de los 80 kanji se han revisado y ampliado. Sus lecturas principales se han contrastado con <a href="https://www.edrdg.org/wiki/KANJIDIC_Project.html" target="_blank" rel="noopener">KANJIDIC2, de EDRDG y Jim Breen</a> y <a href="https://www.kanjipedia.jp/" target="_blank" rel="noopener">KanjiPedia</a>. Las aportaciones derivadas de KANJIDIC2 se ofrecen bajo <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. <a href="data/CREDITS.txt" target="_blank" rel="noopener">Fuentes y criterios de revisión</a>.</p>
    <p class="dialog-note">Pronunciación: todos los audios, de las palabras y de las frases, se han generado con <a href="${audioSource.url}" target="_blank" rel="noopener">${audioSource.name}</a> y la voz <a href="${audioSource.voiceUrl}" target="_blank" rel="noopener">${audioSource.voice}</a>, bajo la licencia <a href="${audioSource.licenseUrl}" target="_blank" rel="noopener">${audioSource.license}</a>. Están pendientes de revisión por un hablante nativo. <a href="audio/CREDITS.txt" target="_blank" rel="noopener">Créditos de los audios</a>.</p>
    <div class="dialog-shortcut"><kbd>/</kbd> Buscar <kbd>Esc</kbd> Borrar la búsqueda o cerrar esta ventana</div>
  </dialog>

`;

const requestedSection = new URL(window.location.href).searchParams.get('section') || 'kanji';
const isAccountPage = new URL(window.location.href).searchParams.get('view') === 'account';
const isKanjiPage = !isAccountPage && requestedSection === 'kanji';
// The sections whose sentences have audio, with its folder in public/audio/. Their translations are sand, as in the
// kanji dialog, and their kanji open that dialog, so they also need the collection, which index.html preloads.
const sentenceAudio: ReadonlyMap<string, string> = new Map([
  ['counters', counterAudioDirectory], ['verbs', verbAudioDirectory], ['modifiers', modifierAudioDirectory],
]);
const linksKanji = !isAccountPage && (isKanjiPage || sentenceAudio.has(requestedSection));
document.querySelector<HTMLElement>('#kanji-page')!.hidden = !isKanjiPage;
document.querySelector<HTMLElement>('#study-page')!.hidden = isKanjiPage || isAccountPage;
document.querySelector<HTMLElement>('#account-page')!.hidden = !isAccountPage;
if (isAccountPage) document.title = 'Tu cuenta · 80kanjis';
setupAccount(document.querySelector<HTMLElement>('.site-header')!, document.querySelector<HTMLElement>('#account-page')!, isAccountPage);
setupThemeToggle(document.querySelector<HTMLButtonElement>('#theme-toggle')!);
const difficulty = setupDifficultySelector(document.querySelector<HTMLElement>('#difficulty-selector')!);
fitPlaceholder(document.querySelector<HTMLInputElement>('#search')!, 'Busca en japonés o español: kanji, lectura o significado…', 'Kanji, lectura o significado…');
const aboutDialog = document.querySelector<HTMLDialogElement>('#about-dialog')!;
document.querySelector('#open-about')!.addEventListener('click', () => aboutDialog.showModal());
document.querySelector('#close-about')!.addEventListener('click', () => aboutDialog.close());
aboutDialog.addEventListener('click', (event) => {
  if (event.target !== aboutDialog) return;
  const bounds = aboutDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) aboutDialog.close();
});

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function start(source: CollectionDocument, difficulty: DifficultySelector) {
  const kanji = collectionRows(source);
  const studyCatalog = createStudyCatalog(kanji);
  const input = document.querySelector<HTMLInputElement>('#search')!;
  const grid = document.querySelector<HTMLDivElement>('#kanji-grid')!;
  const count = document.querySelector<HTMLSpanElement>('#result-count')!;
  const clearButton = document.querySelector<HTMLButtonElement>('#clear-search')!;
  const shortcut = document.querySelector<HTMLElement>('#search-shortcut')!;
  const emptyState = document.querySelector<HTMLDivElement>('#empty-state')!;
  const collectionEnd = document.querySelector<HTMLParagraphElement>('#collection-end')!;
  const search = createKanjiSearch(kanji);
  const positions = new Map<string, number>(kanji.map((entry, index) => [entry.id, index + 1]));
  const difficulties = collectionDifficulties(source);
  const getDifficulty = (id: StudyItemId) => difficulties.get(id) ?? null;
  const rowRatings = new Map(studyCatalog.rows.map((row) => [row.id, getRowDifficulty(row, getDifficulty)]));
  const studyRows = new Map(studyCatalog.rows.map((row) => [row.id, row]));
  const pronunciation = setupPronunciation(document.querySelector('#audio-status')!);
  // The rows on screen, after the search and the difficulty: the full-screen view of a kanji steps through them.
  let visible: readonly Kanji[] = [];
  const rowIds = new Map(kanji.map((entry) => [entry.character, entry.id]));
  const kanjiDetails = setupKanjiDetails(source, pronunciation, {
    page: {
      onScreen: () => visible.map((entry) => entry.character),
      row: (character) => {
        const id = rowIds.get(character);
        return id === undefined ? null : grid.querySelector<HTMLElement>(`[data-study-row-id="${CSS.escape(id)}"]`);
      },
    },
  });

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
    if (item.type === 'vocabulary') identity.prepend(pronunciation.createButton(item));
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

  function render() {
    pronunciation.stop();
    document.querySelector<HTMLElement>('#audio-status')!.textContent = '';
    const candidates = search(input.value);
    // The shared difficulty drop-down counts these results; Sin completar only appears while some row is incomplete.
    const filters = getRowFilterState(candidates.map((entry) => rowRatings.get(entry.id) ?? null), difficulty.value);
    difficulty.showCounts(Object.fromEntries(filters.available.map((filter) => [filter, filters.counts[filter]])));
    const results = candidates.filter((entry) => matchesRowDifficulty(rowRatings.get(entry.id) ?? null, difficulty.value));
    visible = results;
    grid.replaceChildren(...results.map(createRow));
    count.textContent = `${results.length} de ${kanji.length} kanji`;
    clearButton.hidden = !input.value;
    shortcut.hidden = Boolean(input.value);
    emptyState.hidden = results.length > 0;
    collectionEnd.hidden = results.length === 0;
    grid.hidden = results.length === 0;
  }

  let urlTimer: ReturnType<typeof setTimeout>;
  function updateUrl() {
    const url = new URL(window.location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim());
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url);
  }
  function updateSearch() {
    render();
    clearTimeout(urlTimer);
    urlTimer = setTimeout(updateUrl, 200);
  }

  function resetSearch() {
    input.value = '';
    updateSearch();
    input.focus();
  }

  input.value = new URLSearchParams(window.location.search).get('q') ?? '';
  input.addEventListener('input', (event) => {
    if (!(event instanceof InputEvent) || !event.isComposing) updateSearch();
  });
  input.addEventListener('compositionend', updateSearch);
  input.addEventListener('blur', updateUrl);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      resetSearch();
    }
  });
  document.querySelector('form')!.addEventListener('submit', (event) => event.preventDefault());
  clearButton.addEventListener('click', resetSearch);
  document.querySelector('#reset-search')!.addEventListener('click', () => {
    difficulty.select('all');
    resetSearch();
  });
  difficulty.connect(render, 'row-filter-hint');
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.key === '/' && !event.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey && !document.querySelector('dialog[open]') && !target.closest('input, textarea, [contenteditable="true"]')) {
      event.preventDefault();
      input.focus();
    }
  });
  window.addEventListener('popstate', () => {
    clearTimeout(urlTimer);
    const query = new URLSearchParams(window.location.search).get('q') ?? '';
    const level = difficulty.value;
    difficulty.followUrl();
    // Opening or closing the full-screen kanji only changes ?kanji=: the rows stay, and with them the focus.
    if (query !== input.value.trim() || difficulty.value !== level) {
      input.value = query;
      render();
    }
    kanjiDetails.followUrl();
  });
  document.querySelector<HTMLElement>('#collection-status')!.hidden = true;
  render();
  kanjiDetails.openFromUrl();
}

async function boot() {
  // Request the collection alongside the navigation instead of after it; index.html preloads both. Without it, the
  // sections with sentence audio still show, only without links to the kanji.
  const [navigation, collection] = await Promise.all([loadNavigation(),
    isKanjiPage ? loadCollection() : linksKanji ? loadCollection().catch(() => null) : null]);
  const section = resolveSection(navigation, window.location.href);
  const menu = document.querySelector('#section-nav')!;
  const primary = element('div', 'section-nav-main');
  const support = element('div', 'section-nav-support');
  for (const item of navigation.sections) {
    const link = element('a', 'section-link', item.label);
    link.href = sectionHref(item, document.baseURI);
    if (!isAccountPage && item.id === section.id) link.setAttribute('aria-current', 'page');
    (item.placement === 'support' ? support : primary).append(link);
  }
  menu.append(primary);
  if (support.children.length > 0) menu.append(support);
  if (isAccountPage) return;
  if (section.kind === 'kanji') start(collection ?? await loadCollection(), difficulty);
  else {
    const content = await loadStudyDocument(section);
    // The sentences and the kanji dialog share one player, so only one audio plays at a time. Each Audio button gets
    // its own status, the page's or the dialog's, so the kanji page's one (hidden here) is never shown.
    const directory = sentenceAudio.get(section.id);
    const pronunciation = directory ? setupPronunciation(document.querySelector('#audio-status')!) : undefined;
    const kanjiDetails = collection && pronunciation
      ? setupKanjiDetails(collection, pronunciation, { backLabel: section.label })
      : undefined;
    document.title = `${section.label} · 80kanjis`;
    renderStudyPage(document.querySelector('#study-page')!, content, section, difficulty,
      { kanji: kanjiDetails, audio: pronunciation && directory ? { pronunciation, directory } : undefined });
    kanjiDetails?.openFromUrl();
  }
}

void boot().catch((error: unknown) => {
  if (!isKanjiPage) {
    const host = document.querySelector('#study-page')!;
    const message = element('p', 'collection-status load-error', error instanceof Error ? error.message : 'No se pudo cargar esta sección.');
    const back = element('a', 'section-link', 'Volver a Kanjis');
    back.href = sectionHref({ id: 'kanji', label: 'Kanjis', kind: 'kanji', file: 'collection.json' }, document.baseURI);
    host.replaceChildren(message, back);
    return;
  }
  const status = document.querySelector<HTMLElement>('#collection-status')!;
  status.hidden = false;
  status.textContent = 'No se pudo cargar la colección. Recarga la página para volver a intentarlo.';
  status.classList.add('load-error');
  document.querySelector<HTMLElement>('#result-count')!.textContent = 'No disponible';
  document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('.collection input, .collection button').forEach((control) => { control.disabled = true; });
});
