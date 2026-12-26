/**
 * The frame of the site: the header, the menu, the search bar, the audio player and the kanji dialog exist once and stay
 * for the whole visit. Going to another section only changes the view under the search bar (view.ts), without loading
 * the page again, so nothing goes blank in between.
 */
import { loadCollection } from './lib/collection.ts';
import { audioSource, counterAudioDirectory, modifierAudioDirectory, verbAudioDirectory } from './lib/audio.ts';
import { loadKanjiSentences, loadNavigation, loadStudyDocument, resolveSection, sectionHref } from './lib/content.ts';
import { kanjiParameter } from './lib/kanji-sequence.ts';
import type { NavigationDocument, NavigationSection, StudyDocument } from './content-types.ts';
import type { CollectionDocument } from './types.ts';
import { createKanjiPage, kanjiPageShell, kanjiSearchHints, kanjiSearchLabel, showKanjiPageError } from './kanji-page.ts';
import { createStudyPage, studySearchHints } from './content-ui.ts';
import { setupDifficultySelector } from './difficulty-selector.ts';
import { setupKanjiDetails, type KanjiDetails } from './kanji-ui.ts';
import { setupPronunciation } from './pronunciation-ui.ts';
import { closeIcon, createSearchBar, type SearchSetup } from './search-bar.ts';
import { setupThemeToggle } from './theme.ts';
import { trackInputModality } from './input-modality.ts';
import type { RelatedSheet } from './search-related.ts';
import { queryInUrl, type View } from './view.ts';
import { version } from '../package.json';
import './style.css';

trackInputModality();

const moonIcon = '<svg class="theme-icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z"/></svg>';
const sunIcon = '<svg class="theme-icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/></svg>';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <a class="skip-link" href="#main-content">Saltar al contenido</a>
  <header class="site-header shell" id="top">
    <a class="brand" href="./">
      <span class="brand-seal" lang="ja" aria-hidden="true">八</span>
      <span>80<span class="brand-light">kanjis</span><span class="brand-dot">.</span></span>
      <span class="visually-hidden">Inicio</span>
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
    <div id="view"></div>
    <p id="view-announcement" class="visually-hidden" role="status"></p>
  </main>
  <footer class="site-footer shell"><span><strong>80kanjis.</strong> Una pequeña colección, un gran comienzo. <span class="site-version">v${version}</span></span><a href="#top">Volver arriba <span aria-hidden="true">↑</span></a></footer>

  <dialog id="about-dialog" aria-labelledby="about-title">
    <div class="dialog-header"><span class="eyebrow">SOBRE LA COLECCIÓN</span><button id="close-about" class="clear-button" type="button" aria-label="Cerrar información">${closeIcon}</button></div>
    <h2 id="about-title">Un pequeño paso cada día.</h2>
    <p>Una herramienta de consulta y estudio: kanji, contadores, kana, verbos, vocabulario, adjetivos y adverbios. Las nuevas secciones reúnen los apuntes organizados del primer curso y las tablas de referencia indicadas en cada página.</p>
    <p>80 kanji y tres ejemplos por carácter, con lecturas en hiragana y significados en español, a partir de <cite>80 kanjis x 3 palabras.pdf</cite>.</p>
    <p>Busca por carácter, palabra, lectura o significado. Puedes escribir sin tildes y usar hiragana o katakana. Las lecturas se muestran siempre junto a las palabras.</p>
    <p>La búsqueda filtra la página en la que estás. Debajo de la caja aparece, además, lo que hay en toda la web y en todos los niveles: una lista con lo más parecido y, al lado, el resultado elegido en grande, con palabras y frases que lo usan. Recórrela con las flechas del teclado o pulsando; «Ver en…» o Intro te llevan a él, y «Ver todo» abre todas sus frases y palabras a pantalla completa. Perdona letras que falten y erratas, y puedes escribir en letras latinas (mizu, o solo mi) o un verbo en español (comer): encuentra las frases aunque digan «comí». La búsqueda se mantiene al cambiar de sección.</p>
    <p>La dificultad que elijas junto al buscador vale para todas las secciones, y este navegador la recuerda para la próxima visita.</p>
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

setupThemeToggle(document.querySelector<HTMLButtonElement>('#theme-toggle')!);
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

// The sections whose sentences have audio, with its folder in public/audio/. Their translations are sand, as in the
// kanji dialog, and their kanji open that dialog, so they also need the collection, which index.html preloads.
const sentenceAudio: ReadonlyMap<string, string> = new Map([
  ['counters', counterAudioDirectory], ['verbs', verbAudioDirectory], ['modifiers', modifierAudioDirectory],
]);
const home: NavigationSection = { id: 'kanji', label: 'Kanjis', kind: 'kanji', file: 'collection.json' };
const requestedSection = new URL(window.location.href).searchParams.get('section') || 'kanji';
const homeTitle = document.title;
const host = document.querySelector<HTMLElement>('#view')!;
const menu = document.querySelector<HTMLElement>('#section-nav')!;
const announcement = document.querySelector<HTMLElement>('#view-announcement')!;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const kanjiPage = kanjiPageShell();
const difficulty = setupDifficultySelector();
const searchBar = createSearchBar(difficulty.element);
// The sentences, the rows and the kanji dialog share one player, so only one audio plays at a time. Each Audio button
// gets the status of its own page or dialog.
const pronunciation = setupPronunciation(kanjiPage.querySelector('#audio-status')!);

// The bar and the introduction are there before any data: what is typed meanwhile, or comes in the address, waits in the
// box. Other sections name what they search as soon as the navigation arrives.
searchBar.use(requestedSection === 'kanji' ? searchSetup(home) : { label: 'Buscar', hints: ['Busca…'], leveled: requestedSection !== 'kana' });
searchBar.input.value = queryInUrl();
host.before(searchBar.element);
host.append(requestedSection === 'kanji' ? kanjiPage : element('p', 'collection-status', 'Cargando la sección…'));

function searchSetup({ kind, label }: NavigationSection): SearchSetup {
  return kind === 'kanji' ? { label: kanjiSearchLabel, hints: kanjiSearchHints, leveled: true }
    : { label: `Buscar en ${label}`, hints: studySearchHints[kind], leveled: kind !== 'kana' };
}

/** Ask once and keep the answer for the visit; a failed request is made again the next time. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let request: Promise<T> | undefined;
  return () => request ??= load().catch((error: unknown) => { request = undefined; throw error; });
}

const collection = once(loadCollection);
const kanjiSentences = once(async () => loadKanjiSentences((await collection()).kanji.map((entry) => entry.character)));
const documents = new Map<string, () => Promise<StudyDocument>>();
function studyDocument(section: NavigationSection): Promise<StudyDocument> {
  if (!documents.has(section.id)) documents.set(section.id, once(() => loadStudyDocument(section)));
  return documents.get(section.id)!();
}

/** What a section needs from the network. Without the collection, sentences still show, only without links to the kanji. */
async function dataOf(section: NavigationSection): Promise<{ content?: StudyDocument; source: CollectionDocument | null }> {
  if (section.kind === 'kanji') return { source: await collection() };
  const [content, source] = await Promise.all([studyDocument(section),
    sentenceAudio.has(section.id) ? collection().catch(() => null) : null]);
  return { content, source };
}

let kanjiDetails: KanjiDetails | undefined;
/** The kanji dialogs, there from the first time that something needs them. */
function detailsOf(source: CollectionDocument): KanjiDetails {
  if (!kanjiDetails) {
    kanjiDetails = setupKanjiDetails(source, kanjiSentences, pronunciation);
    if (showing) kanjiDetails.use(showing.kanji);
  }
  return kanjiDetails;
}

/** The full-screen kanji of the address, which can be in any section; `first` when the site opens on it. */
function followKanji(first = false) {
  const view = showing;
  const follow = (details: KanjiDetails) => (first ? details.openFromUrl() : details.followUrl());
  if (kanjiDetails) follow(kanjiDetails);
  else if (new URL(window.location.href).searchParams.has(kanjiParameter)) {
    collection().then((source) => { if (showing === view) follow(detailsOf(source)); }, () => {});
  }
}

/**
 * What the rest of the site has about the search, under the box (search-related.ts). Its code and its data, every
 * section and the kanji sentences, are asked for when the box takes the focus, or once the page shows if the address
 * already searches; not when the site opens.
 */
let relatedSheet: RelatedSheet | undefined;
let relatedRequest: Promise<void> | undefined;
async function loadRelated({ sections }: NavigationDocument) {
  // A section that does not load is left out, and asked for again the next time.
  let missing = false;
  const optional = <T>(request: Promise<T>) => request.catch(() => { missing = true; return undefined; });
  const [{ setupRelated }, { createRelatedIndex }, source, sentences, ...contents] = await Promise.all([
    import('./search-related.ts'), import('./lib/related.ts'), optional(collection()), optional(kanjiSentences()),
    ...sections.filter((section) => section.kind !== 'kanji').map(async (section) => {
      const data = await optional(studyDocument(section));
      return data && { section, data, audio: sentenceAudio.get(section.id) };
    }),
  ]);
  if (source) detailsOf(source);
  relatedSheet ??= setupRelated({ host: searchBar.related, input: searchBar.input, sections, difficulty, pronunciation, kanji: () => kanjiDetails });
  relatedSheet.use(createRelatedIndex({ collection: source, sentences, sections: contents.filter((content) => content !== undefined) }));
  updateRelated();
  // The address can ask for everything about a word (?word=), which had to wait for all of this.
  relatedSheet.follow(false);
  if (missing) relatedRequest = undefined;
}
function wantRelated() {
  if (navigation) relatedRequest ??= loadRelated(navigation).catch(() => { relatedRequest = undefined; });
}
// What failed is asked for again on the next focus, not on every key.
searchBar.input.addEventListener('focus', wantRelated);
let askedForQuery = false;
const asksForWord = () => new URL(window.location.href).searchParams.has('word');
/** The view with everything about a word, which goes with the address in any section, as the one of a kanji. */
function followWord(pushed = true) {
  // Its arrows go through the results of the search, which may have changed with the address.
  if (relatedSheet && asksForWord()) updateRelated();
  relatedSheet?.follow(pushed);
}

let relatedTimer: ReturnType<typeof setTimeout> | undefined;
function updateRelated() {
  clearTimeout(relatedTimer);
  if (showing) relatedSheet?.update(searchBar.input.value, current?.section, showing.otherLevels());
}
/** The page has drawn something else. The sheet waits for a pause in the typing, except to fold away. */
function drawn() {
  carrySearch();
  if (!askedForQuery && (searchBar.input.value.trim() || asksForWord())) {
    askedForQuery = true;
    wantRelated();
  }
  clearTimeout(relatedTimer);
  relatedTimer = setTimeout(updateRelated, searchBar.input.value.trim() ? 120 : 0);
}

const views = new Map<string, View>();

async function viewOf(section: NavigationSection): Promise<View> {
  const { content, source } = await dataOf(section);
  const known = views.get(section.id);
  if (known) return known;
  const details = source ? detailsOf(source) : undefined;
  const directory = sentenceAudio.get(section.id);
  const view = content
    ? createStudyPage(content, section, searchBar, difficulty,
      { kanji: directory ? details : undefined, audio: directory ? { pronunciation, directory } : undefined, onDrawn: drawn })
    : createKanjiPage(kanjiPage, source!, searchBar, difficulty, pronunciation, details!, homeTitle, drawn);
  // Without its links to the kanji, a section is built again next time, in case the collection arrives.
  if (!directory || details) views.set(section.id, view);
  return view;
}

/** A section that did not load. It is not kept: going to it again asks for its data again. */
function errorView(section: NavigationSection | undefined, error: unknown): View {
  const nothing = () => {};
  const page = section?.kind === 'kanji' ? kanjiPage : element('div', 'study-page');
  if (section?.kind === 'kanji') showKanjiPageError(kanjiPage);
  else {
    const back = element('a', 'section-link', 'Volver a Kanjis');
    back.href = sectionHref(home, document.baseURI);
    page.append(element('p', 'collection-status load-error', error instanceof Error ? error.message : 'No se pudo cargar esta sección.'), back);
  }
  return { element: page, title: section?.kind === 'kanji' || !section ? homeTitle : `${section.label} · 80kanjis`,
    kanji: { backLabel: section?.label }, show: () => searchBar.disable(), sync: nothing, hide: nothing,
    otherLevels: () => ({}), reveal: nothing };
}

let navigation: NavigationDocument | undefined;
/** The section on the page, or about to be. `failed` when what shows is its error. */
let current: { readonly section?: NavigationSection; readonly view: View; readonly failed: boolean } | undefined;
/** The view that has the search bar, if any: none while the next one loads after going back or forward. */
let showing: View | undefined;
// Each visit's own number: only the last section asked for is shown.
let visit = 0;
// Where each section was left, for going back to it.
const scrolls = new Map<string, number>();

function buildMenu({ sections }: NavigationDocument) {
  const primary = element('div', 'section-nav-main');
  const support = element('div', 'section-nav-support');
  for (const section of sections) {
    const link = element('a', 'section-link', section.label);
    link.href = sectionHref(section, document.baseURI);
    link.dataset.section = section.id;
    (section.placement === 'support' ? support : primary).append(link);
  }
  menu.append(primary);
  if (support.children.length > 0) menu.append(support);
}

/** The menu keeps the search from one section to the next, also in a new tab. Only the brand starts over. */
function carrySearch() {
  for (const link of menu.querySelectorAll<HTMLAnchorElement>('[data-section]')) link.href = searching(new URL(link.href)).href;
}
/** An address with what the box says now. */
function searching(address: URL): URL {
  const url = new URL(address);
  const query = searchBar.input.value.trim();
  if (query) url.searchParams.set('q', query);
  else url.searchParams.delete('q');
  return url;
}

function markMenu(section: NavigationSection | undefined) {
  for (const link of menu.querySelectorAll<HTMLElement>('[data-section]')) {
    if (link.dataset.section === section?.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/** Fade from one section to the next. The header, the menu and the search bar are the same in both, so they stay still. */
function crossFade(change: () => void) {
  if (reducedMotion.matches || typeof document.startViewTransition !== 'function') change();
  // Another section asked for during the fade skips it, which is not an error.
  else document.startViewTransition(change).ready.catch(() => {});
}

function take(view: View, first = false) {
  if (showing !== view) letGo();
  showing = view;
  // Before it draws: the kanji of a row open one way or another depending on the page.
  kanjiDetails?.use(view.kanji);
  view.show();
  followKanji(first);
  followWord(!first);
  drawn();
}

function letGo() {
  if (!showing) return;
  showing.hide();
  kanjiDetails?.dismiss();
  relatedSheet?.dismiss();
  showing = undefined;
}

/** Stop using the section on the page, which stays in view until the next one is ready. */
function leave() {
  if (showing && current?.section) scrolls.set(current.section.id, window.scrollY);
  letGo();
}

/** The section on the page again, whatever was loading: its address changed, or it was about to leave. */
function stay({ section, view }: NonNullable<typeof current>) {
  visit += 1;
  markMenu(section);
  host.removeAttribute('data-loading');
  if (showing !== view) {
    take(view);
    return;
  }
  view.sync();
  followKanji();
  followWord();
  drawn();
}

/**
 * Show a section: when the site opens (`first`), from a link (`address`, a new entry in the history) or going back and
 * forward in it. The one on the page stays until the new one is ready. `reveal` is the entry that the link is about, and
 * `carry` keeps the search in the box, which can change until the section is ready.
 */
async function go(section: NavigationSection | undefined,
  { first = false, address, reveal, carry = false }: { first?: boolean; address?: URL; reveal?: string; carry?: boolean } = {}) {
  const attempt = ++visit;
  markMenu(section);
  host.toggleAttribute('data-loading', !first);
  let view: View;
  let failed = false;
  try {
    if (!section) throw new Error('Esta sección no existe.');
    view = await viewOf(section);
  } catch (error) {
    view = errorView(section, error);
    failed = true;
  }
  if (attempt !== visit) return;
  host.removeAttribute('data-loading');
  if (!first) {
    // The scroll goes to the top, or back to where the section was, instead of where the browser would put the old one.
    // A reload still restores its own (see pagehide).
    window.history.scrollRestoration = 'manual';
    leave();
    if (address) window.history.pushState(null, '', carry ? searching(address) : address);
  }
  current = { section, view, failed };
  const change = () => {
    if (host.firstElementChild !== view.element) host.replaceChildren(view.element);
    document.title = view.title;
    if (section) searchBar.use(searchSetup(section));
    if (!first) searchBar.input.value = queryInUrl();
    take(view, first);
    if (first) return;
    window.scrollTo({ top: address || !section ? 0 : scrolls.get(section.id) ?? 0, behavior: 'instant' });
    if (reveal) view.reveal(reveal);
    announcement.textContent = section?.label ?? '';
  };
  if (first) change();
  else crossFade(change);
}

/** The address of another view of this page, if that is what a link opens. */
function viewAddress(link: HTMLAnchorElement): URL | null {
  const url = new URL(link.href);
  return url.origin === window.location.origin && url.pathname === new URL(document.baseURI).pathname && !url.hash
    && !link.target && !link.hasAttribute('download') ? url : null;
}

const sectionAt = (url: string) => {
  try { return navigation && resolveSection(navigation, url); } catch { return undefined; }
};

// Any link to a section changes the view: the menu, the brand and the error's way back. With a modifier key, or before
// the navigation arrives, it is a link like any other.
document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  const address = link && viewAddress(link);
  const section = address ? sectionAt(address.href) : undefined;
  if (!link || !address || !section) return;
  const { reveal } = link.dataset;
  event.preventDefault();
  if (section.id !== current?.section?.id || current.failed) {
    void go(section, { address, reveal, carry: menu.contains(link) });
    return;
  }
  // The section already on the page, from its start: without its group, and with the search of the link, if it has one.
  const here = new URL(window.location.href);
  if (sectionAt(here.href) !== section || address.searchParams.get('q') !== here.searchParams.get('q') || address.searchParams.has('difficulty')
    || ['group', 'kanji', 'word'].some((name) => here.searchParams.has(name))) {
    window.history.pushState(null, '', address);
  }
  searchBar.input.value = queryInUrl();
  // A link of the view of a word: it goes to the entry, not back to the button that opened it.
  relatedSheet?.dismiss();
  document.title = current.view.title;
  stay(current);
  if (reveal) current.view.reveal(reveal);
  else window.scrollTo({ top: 0 });
});

// Pointing at a section, or reaching it with the keyboard, asks for its data, which is usually there by the click.
const warm = (event: Event) => {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  const section = link ? sectionAt(link.href) : undefined;
  if (section) void dataOf(section).catch(() => {});
};
for (const type of ['pointerover', 'pointerdown', 'focusin']) menu.addEventListener(type, warm, { passive: true });

window.addEventListener('popstate', () => {
  if (!navigation) return;
  const section = sectionAt(window.location.href);
  if (current && !current.failed && section && section.id === current.section?.id) {
    searchBar.input.value = queryInUrl();
    stay(current);
    return;
  }
  // The address is already the next section's: the one on the page must not write to it while the other loads.
  leave();
  void go(section);
});
// A reload finds the scroll where it was, as in any page.
window.addEventListener('pagehide', () => { window.history.scrollRestoration = 'auto'; });

async function boot() {
  // Request the collection alongside the navigation instead of after it; index.html preloads both.
  if (requestedSection === 'kanji' || sentenceAudio.has(requestedSection)) void collection().catch(() => {});
  try {
    navigation = await loadNavigation();
  } catch (error) {
    current = { view: errorView(requestedSection === 'kanji' ? home : undefined, error), failed: true };
    host.replaceChildren(current.view.element);
    take(current.view);
    return;
  }
  buildMenu(navigation);
  const section = sectionAt(window.location.href);
  if (section) searchBar.use(searchSetup(section));
  await go(section, { first: true });
}

void boot();
