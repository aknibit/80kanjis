/**
 * The frame of the site: the header, the menu, the search bar, the audio player and the kanji dialog exist once and stay
 * for the whole visit. Going to another section only changes the view under the search bar (view.ts), without loading
 * the page again, so nothing goes blank in between.
 */
import { resolveSection, sectionHref } from './lib/content.ts';
import { loadCollection, loadKanjiSentences, loadNavigation, loadStudyDocument } from './lib/load.ts';
import { createReadingSplitter } from './lib/furigana.ts';
import type { NavigationDocument, NavigationSection, StudyDocument } from './content-types.ts';
import type { CollectionDocument } from './types.ts';
import { createAboutDialog } from './about-dialog.ts';
import { createKanjiPage, kanjiPageShell, kanjiSearchHints, kanjiSearchLabel, showKanjiPageError } from './kanji-page.ts';
import { node } from './dom.ts';
import { setupDifficultySelector } from './difficulty-selector.ts';
import { setupKanjiDetails, type KanjiDetails } from './kanji-ui.ts';
import { setupPronunciation } from './pronunciation-ui.ts';
import { createHomeIntro } from './home-intro.ts';
import { pressable } from './paper.ts';
import { createSearchBar, type SearchSetup } from './search-bar.ts';
import { studySearchHints } from './search-placeholder.ts';
import { createThemeButton, setupTheme } from './theme.ts';
import { lastPointer, trackInputModality } from './input-modality.ts';
import { setupAccount } from './account-ui.ts';
import type { RelatedSheet } from './search-related.ts';
import type { WordCard } from './word-card.ts';
import { queryInUrl, type View } from './view.ts';
import { dismissViews, followViews, followWindow, stackOver } from './view-stack.ts';
import { version } from '../package.json';
import './style.css';

trackInputModality();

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
        <button class="about-button" id="open-about" type="button" aria-label="Ayuda" aria-haspopup="dialog">?</button>
      </div>
    </div>
  </header>
  <nav class="section-nav shell" id="section-nav" aria-label="Secciones de estudio"></nav>
  <main class="shell" id="main-content" tabindex="-1">
    <div id="view"></div>
    <p id="view-announcement" class="visually-hidden" role="status"></p>
  </main>
  <footer class="site-footer shell"><span><strong>80kanjis.</strong> Una pequeña colección, un gran comienzo. <span class="site-version">v${version}</span></span><a href="#top">Volver arriba <span aria-hidden="true">↑</span></a></footer>
`;

setupTheme();
document.querySelector('.header-actions')!.prepend(createThemeButton());
document.querySelector('#app')!.append(createAboutDialog(document.querySelector('#open-about')!));

const home: NavigationSection = { id: 'kanji', label: 'Kanjis', kind: 'kanji', file: 'collection.json' };
const requestedSection = new URL(window.location.href).searchParams.get('section') || 'kanji';
// The account is a page of its own (?view=account), not a section: links to it and from it load the page again.
const isAccount = (url: URL) => url.searchParams.get('view') === 'account';
const isAccountPage = isAccount(new URL(window.location.href));
const homeTitle = document.title;
const host = document.querySelector<HTMLElement>('#view')!;
const menu = document.querySelector<HTMLElement>('#section-nav')!;
const announcement = document.querySelector<HTMLElement>('#view-announcement')!;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const kanjiPage = kanjiPageShell();
const difficulty = setupDifficultySelector((on) => {
  if (on) wantWordCard();
  void wordCard?.then((card) => card.use(on), () => {});
});
const intro = createHomeIntro(difficulty.value !== 'all');
const searchBar = createSearchBar(difficulty.element, intro.element);
// The sentences, the rows and the kanji dialog share one player, so only one audio plays at a time. Each Audio button
// gets the status of its own page or dialog.
const pronunciation = setupPronunciation(kanjiPage.querySelector('#audio-status')!);

// The bar and the introduction are there before any data: what is typed meanwhile, or comes in the address, waits in the
// box. Other sections name what they search as soon as the navigation arrives.
const anySection: SearchSetup = { label: 'Buscar', hints: ['Busca…'], leveled: requestedSection !== 'kana' };
searchBar.use(requestedSection === 'kanji' ? searchSetup(home) : anySection);
searchBar.input.value = queryInUrl();
const accountPage = node('div', 'account-page');
accountPage.id = 'account-page';
if (isAccountPage) {
  document.title = 'Tu cuenta · 80kanjis';
  host.append(accountPage);
} else {
  host.before(searchBar.element);
  host.append(requestedSection === 'kanji' ? kanjiPage : node('p', 'collection-status', 'Cargando la sección…'));
}
setupAccount(document.querySelector<HTMLElement>('.site-header')!, accountPage, isAccountPage);

function searchSetup({ kind, label }: NavigationSection): SearchSetup {
  return kind === 'kanji' ? { label: kanjiSearchLabel, hints: kanjiSearchHints, leveled: true, intro: true }
    : { label: `Buscar en ${label}`, hints: studySearchHints[kind], leveled: kind !== 'kana' };
}

/** Ask once and keep the answer for the visit; a failed request is made again the next time. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let request: Promise<T> | undefined;
  return () => request ??= load().catch((error: unknown) => { request = undefined; throw error; });
}

const collection = once(loadCollection);
const kanjiSentences = once(loadKanjiSentences);
const documents = new Map<string, () => Promise<StudyDocument>>();
function studyDocument(section: NavigationSection): Promise<StudyDocument> {
  if (!documents.has(section.id)) documents.set(section.id, once(() => loadStudyDocument(section)));
  return documents.get(section.id)!();
}

/**
 * What a section needs from the network, with the code that draws all but the home page. Without the collection, which says
 * how each kanji is read, the words still show, with their reading over all their kanji, and the sentences without links
 * to them.
 */
async function dataOf(section: NavigationSection): Promise<{ source: CollectionDocument | null;
  study?: { readonly content: StudyDocument; readonly createStudyPage: typeof import('./content-ui.ts').createStudyPage } }> {
  if (section.kind === 'kanji') return { source: await collection() };
  const [content, source, { createStudyPage }] = await Promise.all([studyDocument(section),
    section.kind === 'kana' ? null : collection().catch(() => null), import('./content-ui.ts')]);
  return { source, study: { content, createStudyPage } };
}

let kanjiDetails: KanjiDetails | undefined;
/** The kanji dialogs, there from the first time that something needs them. */
function detailsOf(source: CollectionDocument): KanjiDetails {
  if (!kanjiDetails) {
    kanjiDetails = setupKanjiDetails(source, kanjiSentences, () => difficulty.level, pronunciation);
    if (showing) kanjiDetails.use(showing.kanji);
  }
  return kanjiDetails;
}

const addressHas = (name: string) => new URL(window.location.href).searchParams.has(name);
// After a search, the page and the sheet show what it found.
stackOver({ title: () => showing?.title ?? document.title,
  place: () => (searchBar.input.value.trim() ? 'la búsqueda' : current?.section?.label ?? '') });
/** The full-screen views of the address (view-stack.ts), which can be in any section, or as many as have what they need. */
function follow() {
  const view = showing;
  if (!view) return;
  // The arrows of the one of a word go through the results of the search, which may have changed with the address.
  if (relatedSheet && addressHas('word')) updateRelated();
  followViews();
  if (!kanjiDetails && addressHas('kanji')) {
    collection().then((source) => {
      if (showing !== view) return;
      detailsOf(source);
      followViews();
    }, () => {});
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
      return data && { section, data };
    }),
  ]);
  if (source) detailsOf(source);
  relatedSheet ??= setupRelated({ host: searchBar.related, input: searchBar.input, sections, difficulty, pronunciation, kanji: () => kanjiDetails });
  relatedSheet.use(createRelatedIndex({ collection: source, sentences, sections: contents.filter((content) => content !== undefined) }));
  updateRelated();
  // The address can ask for everything about a word (?word=), which had to wait for all of this.
  follow();
  if (missing) relatedRequest = undefined;
}
function wantRelated() {
  if (navigation) relatedRequest ??= loadRelated(navigation).catch(() => { relatedRequest = undefined; updateRelated(); });
}
// What failed is asked for again on the next focus, not on every key.
searchBar.input.addEventListener('focus', wantRelated);
let askedForQuery = false;
/** The view with everything about a word, from a link of an entry or from its card. */
async function openWord(id: string, link: HTMLElement) {
  const view = showing;
  link.setAttribute('aria-busy', 'true');
  wantRelated();
  await relatedRequest;
  link.removeAttribute('aria-busy');
  if (showing !== view) return;
  // The first time it needs the network: without it, the link says so and can be pressed again.
  link.toggleAttribute('data-failed', !relatedSheet);
  announcement.textContent = relatedSheet ? '' : 'No se pudo cargar. Vuelve a intentarlo.';
  if (!relatedSheet) return;
  // The card or the window that has the link does not stay (word-card.ts).
  link.closest<HTMLElement>('.word-card')?.hidePopover();
  link.closest<HTMLDialogElement>('.word-dialog')?.close();
  updateRelated();
  relatedSheet.open(id, link);
}

/**
 * The card of a word (word-card.ts), beside its squares, for whoever ticks «Mostrar ayudas». Its code and its data, every
 * section with words, are asked for then or, if the browser kept it, the first time that the pointer stops on a square,
 * the keyboard reaches one or a finger presses it; from then on it does the watching.
 */
let wordCard: Promise<WordCard> | undefined;
async function loadWordCard({ sections }: NavigationDocument): Promise<WordCard> {
  const [{ setupWordCard }, { createWordGuide }, source, ...contents] = await Promise.all([
    import('./word-card.ts'), import('./lib/word-guide.ts'), collection(),
    ...sections.filter(({ kind }) => kind !== 'kanji' && kind !== 'kana').map(studyDocument),
  ]);
  const card = setupWordCard({ guide: createWordGuide(source, contents), kanji: detailsOf(source), pronunciation });
  untilCard.abort();
  // It may have been cleared meanwhile.
  card.use(difficulty.help);
  return card;
}
function wantWordCard(): Promise<WordCard> | undefined {
  if (navigation && !wordCard) {
    wordCard = loadWordCard(navigation);
    // Asked for again the next time.
    wordCard.catch(() => { wordCard = undefined; });
  }
  return wordCard;
}
const untilCard = new AbortController();
let resting: ReturnType<typeof setTimeout> | undefined;
function watchSquares(event: Event) {
  clearTimeout(resting);
  const place = event.target;
  const touch = (event.type === 'pointerover' ? (event as PointerEvent).pointerType : lastPointer()) === 'touch';
  if (!difficulty.help || !(place instanceof Element) || !place.closest('.paper[data-reading]') || (event.type === 'click') !== touch
    || (touch && place.closest(pressable))) return;
  resting = setTimeout(() => { wantWordCard()?.then((card) => card.start(place, event.type), () => {}); }, touch ? 0 : 120);
}
for (const type of ['pointerover', 'focusin', 'click']) document.addEventListener(type, watchSquares, { passive: true, signal: untilCard.signal });

let relatedTimer: ReturnType<typeof setTimeout> | undefined;
function updateRelated() {
  clearTimeout(relatedTimer);
  if (!showing) return;
  const query = searchBar.input.value;
  relatedSheet?.update(query, current?.section);
  // The introduction of the home page keeps its room until the results are there to take it, or will not come.
  searchBar.foldIntro(query.trim() !== '' && (relatedSheet !== undefined || !relatedRequest));
}
/** The page has drawn something else. The sheet waits for a pause in the typing, except to fold away. */
function drawn() {
  carrySearch();
  if (!askedForQuery && (searchBar.input.value.trim() || addressHas('word'))) {
    askedForQuery = true;
    wantRelated();
  }
  clearTimeout(relatedTimer);
  relatedTimer = setTimeout(updateRelated, searchBar.input.value.trim() ? 120 : 0);
}

const views = new Map<string, View>();

async function viewOf(section: NavigationSection): Promise<View> {
  const { source, study } = await dataOf(section);
  const known = views.get(section.id);
  if (known) return known;
  const details = source ? detailsOf(source) : undefined;
  // In a section whose sentences have audio, the translations are sand, as in the kanji dialog, and the kanji open that
  // dialog, so it also needs the collection, which index.html preloads.
  const directory = section.audio;
  const view = study
    ? study.createStudyPage(study.content, section, searchBar, difficulty,
      { kanji: directory ? details : undefined, split: details?.split ?? createReadingSplitter(), audio: directory ? { pronunciation, directory } : undefined, onDrawn: drawn })
    : createKanjiPage(kanjiPage, source!, searchBar, intro, difficulty, pronunciation, details!, homeTitle, drawn);
  // Without the collection, a section is built again next time, in case it arrives.
  if (section.kind === 'kana' || details) views.set(section.id, view);
  return view;
}

/** A section that did not load. It is not kept: going to it again asks for its data again. */
function errorView(section: NavigationSection | undefined, error: unknown): View {
  const nothing = () => {};
  const page = section?.kind === 'kanji' ? kanjiPage : node('div', 'study-page');
  if (section?.kind === 'kanji') {
    showKanjiPageError(kanjiPage);
    intro.show();
  }
  else {
    const back = node('a', 'section-link', 'Volver a Kanjis');
    back.href = sectionHref(home, document.baseURI);
    page.append(node('p', 'collection-status load-error', error instanceof Error ? error.message : 'No se pudo cargar esta sección.'), back);
  }
  return { element: page, title: section?.kind === 'kanji' || !section ? homeTitle : `${section.label} · 80kanjis`,
    show: () => searchBar.disable(), sync: nothing, hide: nothing, reveal: nothing };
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
  const primary = node('div', 'section-nav-main');
  const support = node('div', 'section-nav-support');
  for (const section of sections) {
    const link = node('a', 'section-link', section.label);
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
  follow();
  if (!first) followWindow();
  drawn();
}

function letGo() {
  if (!showing) return;
  showing.hide();
  kanjiDetails?.dismiss();
  dismissViews();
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
  follow();
  followWindow();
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
    searchBar.use(section ? searchSetup(section) : anySection);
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
  return url.origin === window.location.origin && url.pathname === new URL(document.baseURI).pathname && !url.hash && !isAccount(url)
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
  const { reveal, word } = link.dataset;
  event.preventDefault();
  if (word) {
    void openWord(word, link);
    return;
  }
  if (section.id !== current?.section?.id || current.failed) {
    void go(section, { address, reveal, carry: menu.contains(link) });
    return;
  }
  // The section already on the page, from its start: without its group, and with the search of the link, if it has one.
  const here = new URL(window.location.href);
  if (sectionAt(here.href) !== section || address.searchParams.get('q') !== here.searchParams.get('q') || address.searchParams.has('difficulty')
    || ['group', 'kanji', 'word'].some((name) => here.searchParams.has(name))) {
    // Going back to this one stays in the section: the browser knows where it was, unless a view turned that off (view-stack.ts).
    window.history.scrollRestoration = 'auto';
    window.history.pushState(null, '', address);
  }
  searchBar.input.value = queryInUrl();
  // A link of the view of a word: it goes to the entry, not back to the button that opened it.
  dismissViews();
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
for (const type of ['pointerover', 'pointerdown', 'focusin']) {
  menu.addEventListener(type, warm, { passive: true });
  // The same with everything about an entry, also from a window.
  document.addEventListener(type, (event) => { if (event.target instanceof Element && event.target.closest('a[data-word]')) wantRelated(); }, { passive: true });
}

window.addEventListener('popstate', () => {
  if (!navigation) {
    follow();
    return;
  }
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
  if (isAccountPage) {
    // Only the menu, whose links are like any other: `navigation` stays empty, and with it everything of the sections.
    await loadNavigation().then(buildMenu, () => {});
    return;
  }
  // Request the collection alongside the navigation instead of after it; index.html preloads both.
  if (requestedSection !== 'kana') void collection().catch(() => {});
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
