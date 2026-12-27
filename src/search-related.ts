/**
 * What the whole site has about the search, on a sheet that unfolds under the box, inside its panel: a list of results,
 * the closest first, and beside it the one picked, in large, with its words and its sentences (lib/related.ts). The list
 * goes a page at a time, with the arrows of the keyboard from the box, a click or a tap; nothing leaves the page until
 * «Ver en…» or Enter. «Ver todo» shows everything about the one picked, over the whole window, as the view of a kanji does.
 * It comes in a file of its own, which main.ts asks for with its data when the box takes the focus.
 */
import type { NavigationSection } from './content-types.ts';
import { japanese, meaningLine, node, slashed } from './content-ui.ts';
import type { DifficultySelector } from './difficulty-selector.ts';
import type { KanjiDetails } from './kanji-ui.ts';
import { canWrite, writeWord } from './kanji-writing.ts';
import { sectionHref } from './lib/content.ts';
import { difficultyIcon, difficultyLabels } from './lib/difficulty.ts';
import type { Related, RelatedDetail, RelatedEntry, RelatedIndex, RelatedResult, RelatedSentence } from './lib/related.ts';
import { contextText, paintContext } from './list-context.ts';
import { setupMeaningFilter } from './meaning-ui.ts';
import type { PronunciationControls } from './pronunciation-ui.ts';
import type { Difficulty } from './types.ts';
import type { OtherLevels } from './view.ts';

/** What the sheet uses of the page around it. */
export interface RelatedTools {
  /** Its place in the search bar. */
  readonly host: HTMLElement;
  readonly input: HTMLInputElement;
  readonly sections: readonly NavigationSection[];
  readonly difficulty: DifficultySelector;
  readonly pronunciation: PronunciationControls;
  /** The kanji window; without the collection there is none, and the kanji are plain text. */
  readonly kanji: () => KanjiDetails | undefined;
}

export interface RelatedSheet {
  /** Look in this index from now on: the first one, or a more complete one if something did not load. */
  use(index: RelatedIndex): void;
  /** Show what there is about the search, or fold away when there is nothing. */
  update(query: string, section: NavigationSection | undefined, otherLevels: OtherLevels): void;
  /**
   * Open, change or close the view with everything as the address says (`?word=`). `pushed` unless the site opens on it:
   * then closing it goes back in the history.
   */
  follow(pushed: boolean): void;
  /** Close it without touching the address, because its section leaves the page. */
  dismiss(): void;
}

const chevron = (path: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
const previousIcon = chevron('m15 5-7 7 7 7');
const nextIcon = chevron('m9 5 7 7-7 7');
/** The results of a page. On phones they are a strip to swipe, not a column, and so are the words. */
const listSize = 8;
const stripSize = 12;
const backIcon = chevron('M19 12H5m6-6-6 6 6 6');
const expandIcon = chevron('M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5');
/** The search parameter of the view with everything: the id of its entry. */
const wordParameter = 'word';
const addressWord = () => new URL(window.location.href).searchParams.get(wordParameter);
function wordAddress(id: string | null): URL {
  const url = new URL(window.location.href);
  if (id === null) url.searchParams.delete(wordParameter);
  else url.searchParams.set(wordParameter, id);
  return url;
}
const levelNames = Object.entries(difficultyLabels) as [Difficulty, string][];

function levelDots(difficulty: Difficulty | null): HTMLElement | null {
  if (difficulty === null) return null;
  const badge = node('span', 'difficulty-badge related-level');
  badge.innerHTML = difficultyIcon(difficulty);
  badge.dataset.difficulty = difficulty;
  badge.title = `Dificultad: ${difficultyLabels[difficulty]}`;
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', badge.title);
  return badge;
}

export function setupRelated({ host, input, sections, difficulty, pronunciation, kanji }: RelatedTools): RelatedSheet {
  setupMeaningFilter();
  const labels = new Map(sections.map((section) => [section.id, section.label]));
  const wide = window.matchMedia('(min-width: 1101px)');
  // The list and the detail do not fit side by side (style.css).
  const phone = window.matchMedia('(max-width: 720px)');

  const fold = node('div', 'related-fold');
  const sheet = node('div', 'related-sheet');
  // Over the rest, only when the search was corrected.
  const correction = node('p', 'related-correction');
  const list = node('div', 'related-list');
  const results = node('ul', 'related-results');
  results.id = 'related-results';
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', 'Resultados en toda la web');
  const detail = node('div', 'related-detail');
  const star = node('div', 'related-star');
  const around = node('div', 'related-around');
  const words = node('section', 'related-group related-group--words');
  const sentences = node('section', 'related-group related-group--sentences');
  const foot = node('div', 'related-foot');
  const announcement = node('p', 'visually-hidden');
  announcement.setAttribute('role', 'status');
  // Playback errors, as in every place with audio.
  const audioStatus = node('p', 'audio-status');
  audioStatus.setAttribute('role', 'status');
  around.append(words, sentences);
  detail.append(star, around);
  sheet.append(correction, list, detail, foot);
  fold.append(sheet);
  host.append(fold, announcement);
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'Tu búsqueda en toda la web');

  let index: RelatedIndex | undefined;
  let last: Parameters<RelatedSheet['update']> | undefined;
  /** The search in the box, and the one that the sheet shows, which can be a correction of it. */
  let typed = '';
  let query = '';
  /** The result in the detail, by its place in the list, and whether it was picked: then Enter goes to it. */
  let chosen = 0;
  let picked = false;
  let shown: Related | null = null;
  let detailed: RelatedDetail | undefined;
  // What each part was drawn from: while someone types, only what changes moves.
  const drawn = { correction: '', results: '', star: '', words: '', sentences: '', foot: '' };
  let announceTimer: ReturnType<typeof setTimeout> | undefined;

  function changed(part: keyof typeof drawn, value: unknown): boolean {
    const text = JSON.stringify(value);
    if (drawn[part] === text) return false;
    drawn[part] = text;
    return true;
  }
  /** The Parar button of what plays here is about to go. */
  function hush(place: HTMLElement) {
    if (place.querySelector('.audio-button[aria-pressed="true"]')) pronunciation.stop();
  }

  /** A link to the entry in its section, which main.ts opens in place, or a button when it has a window. */
  function way(entry: RelatedEntry, className: string): HTMLElement {
    const details = kanji();
    if (entry.kind === 'kanji' && details) {
      const button = node('button', className);
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', 'kanji-dialog');
      button.addEventListener('click', () => details.open(entry.written, button));
      return button;
    }
    const address = index!.addressOf(entry, query, difficulty.value);
    const link = node('a', className);
    link.href = sectionAddress(address.section, address.query, address.everyLevel);
    link.dataset.reveal = entry.id;
    return link;
  }

  function sectionAddress(id: string, search: string, everyLevel: boolean): string {
    const url = new URL(sectionHref(sections.find((section) => section.id === id)!, document.baseURI));
    url.searchParams.set('q', search);
    if (everyLevel) url.searchParams.set('difficulty', 'all');
    return url.href;
  }

  /**
   * How it is written, a character in each square, as on the paper to practise writing (genkou youshi), where it is written
   * stroke by stroke (kanji-writing.ts). The kanji with a window keep their colour; «Ver todo» has the way to it.
   */
  function squares(entry: RelatedEntry): HTMLElement {
    const details = kanji();
    const written = canWrite() ? node('button', 'related-star-written') : japanese('p', 'related-star-written', '');
    if (written instanceof HTMLButtonElement) {
      written.type = 'button';
      written.title = 'Volver a escribirlo';
      written.setAttribute('aria-label', `Volver a escribir ${entry.written}`);
    }
    const filled: { element: HTMLElement; character: string }[] = [];
    // Two ways to write it, or a phrase, in as many pieces: the line only breaks between them.
    const pieces = (entry.kind === 'kana' ? `${entry.written} ${entry.reading}` : entry.written).split(/(?<=[\s／])/u);
    const inSquares = (text: string) => [...text].filter((character) => !/[\s／〜]/u.test(character)).length;
    for (const text of pieces) {
      const piece = node('span', 'related-piece');
      for (const character of text.trim()) {
        // 〜 and ／ are not written: they stand between.
        if (/[／〜]/u.test(character)) { piece.append(node('span', 'related-between', character)); continue; }
        const square = node('span', 'related-square');
        const kind = entry.kind === 'kanji' ? undefined : details?.kindOf(character);
        if (kind) square.dataset.kind = kind;
        filled.push({ element: square, character });
        piece.append(square);
      }
      if (written.firstChild) written.append(document.createElement('wbr'));
      written.append(piece);
    }
    // How many share the line, and the longest piece where it has to break: style.css sizes the squares with them.
    written.style.setProperty('--all', String(pieces.reduce((sum, piece) => sum + inSquares(piece), 0)));
    written.style.setProperty('--letters', String(Math.max(...pieces.map(inSquares))));
    writeWord(written, filled);
    return written;
  }

  /** The entry in large: its writing, how it reads, what it means, its level and the way to it. */
  function starOf(entry: RelatedEntry, status: HTMLElement): HTMLElement[] {
    const explanation = node('div', 'related-star-text');
    // How it sounds goes with its reading, and with both, its level; a word in kana has them beside its meaning.
    const line = node('div', 'related-star-line');
    const meaning = slashed('p', 'related-star-meaning', entry.meaning);
    const read = entry.kind !== 'kana' && entry.reading !== entry.written;
    if (read) {
      const reading = slashed('p', 'word-reading', entry.reading);
      reading.lang = 'ja';
      line.append(reading);
    } else line.append(meaning);
    if (entry.spoken) line.append(pronunciation.createButton({ id: entry.id as `word:${string}`, written: entry.written }, status));
    const level = levelDots(entry.difficulty);
    if (level) line.append(level);
    explanation.append(line);
    if (read) explanation.append(meaning);
    // The card cuts them to the lines it has; the view of the word shows them whole.
    if (entry.note) explanation.append(slashed('p', 'related-star-note', entry.note));
    const actions = node('div', 'related-star-actions');
    const go = way(entry, 'related-go');
    go.append(entry.kind === 'kanji' && kanji() ? 'Ver kanji' : `Ver en ${entry.shelf ?? labels.get(entry.section)}`, japanese('span', 'visually-hidden', `: ${entry.written}`));
    actions.append(go);
    return [squares(entry), explanation, actions];
  }
  /** A word of five or more needs the whole line where there is little room. A kana also shows its katakana, twice as long. */
  function layStar(place: HTMLElement, entry: RelatedEntry, status: HTMLElement) {
    place.dataset.size = [...entry.written].length > (entry.kind === 'kana' ? 2 : 4) ? 'long' : 'short';
    place.dataset.kind = entry.kind;
    place.replaceChildren(...starOf(entry, status));
  }

  function drawCorrection(corrected: boolean) {
    correction.hidden = !corrected;
    if (!corrected) return;
    const button = node('button', 'related-correction-button', query);
    button.type = 'button';
    button.addEventListener('click', () => {
      // The page searches it too, as if it had been typed.
      input.value = query;
      input.dispatchEvent(new Event('input'));
      input.focus({ preventScroll: true });
    });
    correction.replaceChildren(`No hay nada con «${typed}». ¿Buscabas `, button, '?');
  }

  /** A text with the letters that were typed standing out. */
  function lettered(text: string, marks: readonly number[]): DocumentFragment {
    const fragment = document.createDocumentFragment();
    let from = 0;
    for (let index = 0; index < marks.length;) {
      const start = marks[index];
      let end = start;
      while (index < marks.length && marks[index] === end) { end += 1; index += 1; }
      fragment.append(text.slice(from, start), node('b', 'related-hit', text.slice(start, end)));
      from = end;
    }
    fragment.append(text.slice(from));
    return fragment;
  }

  /** A row of the list: how it is written and, beside it, why it is there: «fuego», or «fune · barco» if it sounds so. */
  function drawResult({ entry, on, text, marks }: RelatedResult, place: number): HTMLElement {
    const option = node('li', 'related-result');
    option.id = `related-result-${place}`;
    option.setAttribute('role', 'option');
    // Whole, for screen readers: not the letters apart.
    option.setAttribute('aria-label', [...new Set([entry.written, entry.reading, entry.meaning])].join(', '));
    option.title = entry.meaning;
    // Of two long ways to write it, the first one: the other is in the detail.
    const short = entry.written.length > 7 && on !== 'written' ? entry.written.replace(/／.+/u, '／…') : entry.written;
    const name = entry.kind === 'kana' ? `${entry.written} ${entry.reading}` : short;
    const written = japanese('span', 'related-result-written', '');
    written.style.setProperty('--letters', String([...name].length));
    written.append(on === 'written' && entry.kind !== 'kana' ? lettered(text, marks) : name);
    const reason = node('span', 'related-result-text');
    if (on === 'written') reason.append(entry.meaning);
    else if (on === 'sentence') reason.append(`En sus frases · ${entry.meaning}`);
    else {
      const letters = node('span', '');
      if (on === 'sound' && !/[a-z]/u.test(text)) letters.lang = 'ja';
      // Far into a long meaning, from the word with the letters, or they would be cut off.
      const from = marks.length > 0 && marks[0] > (wide.matches ? 12 : 6) ? text.lastIndexOf(' ', marks[0]) + 1 : 0;
      if (from > 0) letters.append('…');
      letters.append(lettered(text.slice(from), marks.map((at) => at - from)));
      reason.append(letters);
      if (on === 'sound' && entry.kind !== 'kana') reason.append(` · ${entry.meaning}`);
    }
    option.append(written, reason);
    const level = levelDots(entry.difficulty);
    if (level) option.append(level);
    // The focus stays in the box, to go on typing or with the arrows.
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => pick(place));
    return option;
  }

  /**
   * The arrows that go through a long list a page at a time, in the same place, with where they are: «1–9 de 32».
   * `sizeOf` says how many fit now, and `show` draws them, from the place of the first.
   */
  function pages<T>(name: string, sizeOf: () => number, show: (items: readonly T[], from: number) => void, onTurn?: (from: number) => void) {
    let all: readonly T[] = [];
    let first = 0;
    const place = node('span', 'related-place');
    const step = (label: string, icon: string, by: 1 | -1) => {
      const button = node('button', 'related-step');
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.innerHTML = icon;
      button.addEventListener('click', () => {
        if (!turn(by)) return;
        if (onTurn) onTurn(first);
        else announcement.textContent = `${name} ${place.textContent}`;
      });
      return button;
    };
    /** Whether there was another page that way. An arrow at the end stays focusable, so the focus is not lost there. */
    function turn(by: 1 | -1): boolean {
      const next = first + by * sizeOf();
      if (next < 0 || next >= all.length) return false;
      first = next;
      draw();
      return true;
    }
    const previous = step(`${name} anteriores`, previousIcon, -1);
    const next = step(`Más ${name.toLowerCase()}`, nextIcon, 1);
    const pager = node('div', 'related-pager');
    pager.append(place, previous, next);
    function draw() {
      const size = sizeOf();
      first = Math.floor(first / size) * size;
      const page = all.slice(first, first + size);
      pager.hidden = all.length <= size;
      place.textContent = `${page.length > 1 ? `${first + 1}–${first + page.length}` : first + 1} de ${all.length}`;
      previous.setAttribute('aria-disabled', String(first === 0));
      next.setAttribute('aria-disabled', String(first + size >= all.length));
      show(page, first);
    }
    return {
      pager,
      draw,
      turn,
      start(items: readonly T[]) {
        all = items;
        first = 0;
        draw();
      },
      /** The page that has this one. */
      reach(index: number) {
        const size = sizeOf();
        if (index >= first && index < first + size) return;
        first = Math.floor(index / size) * size;
        draw();
      },
    };
  }
  /** The title of a group and, at its right, its arrows. */
  function headed(title: HTMLElement, pager: HTMLElement): HTMLElement {
    const heading = node('div', 'related-heading');
    heading.append(title, pager);
    return heading;
  }

  const resultPages = pages<RelatedResult>('Resultados', () => (phone.matches ? stripSize : listSize), (page, from) => {
    results.replaceChildren(...page.map((result, index) => drawResult(result, from + index)));
    results.scrollLeft = 0;
    showPicked();
  }, (from) => pick(from));
  list.append(results, resultPages.pager);

  /** The row of the result in the detail; the focus stays in the box, which says which one it is. */
  function showPicked() {
    for (const option of results.children) option.setAttribute('aria-selected', String(option.id === `related-result-${chosen}`));
    const option = results.querySelector<HTMLElement>('[aria-selected="true"]');
    if (picked && option) input.setAttribute('aria-activedescendant', option.id);
    else input.removeAttribute('aria-activedescendant');
    // Only the strip of a phone, sideways: the page stays where it is.
    if (picked && option && phone.matches) results.scrollTo({ left: option.offsetLeft - (results.clientWidth - option.offsetWidth) / 2 });
  }
  function pick(place: number) {
    chosen = place;
    picked = true;
    resultPages.reach(place);
    showPicked();
    drawDetail();
  }

  const wordsTitle = node('h2', 'related-title');
  wordsTitle.id = 'related-words-title';
  const wordList = node('ul', 'related-words');
  wordList.setAttribute('role', 'list');
  wordList.setAttribute('aria-labelledby', wordsTitle.id);
  // How many columns there are depends on the width of the sheet: style.css decides, and says so in this property.
  const columns = () => Number(getComputedStyle(wordList).getPropertyValue('--related-columns')) || 2;
  let drawnColumns = 0;
  function wordsPerPage(): number {
    if (phone.matches) return stripSize;
    drawnColumns = columns();
    // Without sentences, their room is for more words.
    return drawnColumns * (detailed?.sentences.length ? 1 : 3);
  }
  const wordPages = pages<RelatedEntry>('Palabras', wordsPerPage, (page) => {
    wordList.replaceChildren(...page.map(drawWord));
    wordList.scrollLeft = 0;
    // The whole meaning on hover, only where it is cut: over the others it would hide the word.
    for (const meaning of wordList.querySelectorAll<HTMLElement>('.related-word-meaning')) {
      if (meaning.scrollWidth > meaning.clientWidth) meaning.title = meaning.textContent ?? '';
    }
  });
  words.append(headed(wordsTitle, wordPages.pager), wordList);

  function drawWord(entry: RelatedEntry): HTMLElement {
    const item = node('li', 'related-word');
    const link = way(entry, 'related-word-link');
    const heading = node('span', 'related-word-heading');
    const written = japanese('span', 'related-word-written', entry.written);
    written.style.setProperty('--letters', String([...entry.written].length));
    heading.append(written);
    const level = levelDots(entry.difficulty);
    if (level) heading.append(level);
    link.append(heading);
    if (entry.reading !== entry.written) {
      const reading = slashed('span', 'related-word-reading', entry.reading);
      reading.lang = 'ja';
      link.append(reading);
    }
    link.append(slashed('span', 'related-word-meaning', entry.meaning));
    item.append(link);
    return item;
  }

  function drawSentence(sentence: RelatedSentence, status: HTMLElement, marks = detailed!.marks): HTMLElement {
    const details = kanji();
    const item = node('li', 'related-sentence');
    const written = japanese('p', 'lexicon-example-written', '');
    sentence.written.split(' ').forEach((block, position) => {
      if (position > 0) written.append(' ');
      const piece = node('span', 'kanji-sentence-block');
      const text = (part: string) => (details ? details.renderLinked(part) : part);
      if (marks(block)) {
        const word = block.replace(/\p{P}+$/u, '');
        const mark = node('span', 'related-mark');
        mark.append(text(word));
        piece.append(mark, block.slice(word.length));
      } else piece.append(text(block));
      written.append(piece);
    });
    item.append(written);
    if (sentence.reading !== sentence.written) item.append(japanese('p', 'lexicon-example-reading', sentence.reading));
    item.append(meaningLine(node('p', 'lexicon-example-meaning', sentence.meaning),
      pronunciation.createSentenceButton(`related:${sentence.directory}:${sentence.file}`, sentence.written, sentence.file, status, sentence.directory)));
    return item;
  }

  const sentenceList = node('ul', 'related-sentences');
  sentenceList.setAttribute('role', 'list');
  const sentencesTitle = node('h2', 'related-title', 'Frases');
  sentencesTitle.id = 'related-sentences-title';
  sentenceList.setAttribute('aria-labelledby', sentencesTitle.id);
  // As with the columns of the words, style.css says how many there is room for.
  const lines = () => Number(getComputedStyle(sentenceList).getPropertyValue('--related-lines')) || 1;
  let drawnLines = 0;
  const sentencePages = pages<RelatedSentence>('Frases', () => { drawnLines = lines(); return drawnLines; }, (page) => {
    hush(sentences);
    audioStatus.textContent = '';
    sentenceList.replaceChildren(...page.map((sentence) => drawSentence(sentence, audioStatus)));
  });
  sentences.append(headed(sentencesTitle, sentencePages.pager), audioStatus, sentenceList);

  /**
   * Everything about the result picked, over the whole window, as the view of a kanji (kanji-ui.ts), with its look and its
   * manners: at the left the word, its kanji and its words; at the right, all of its sentences. Its arrows step through
   * the results, and the card behind follows them. It travels in the address, so the browser's Back closes it. The window
   * of a kanji opens over it.
   */
  function setupEverything() {
    const view = node('dialog', 'related-view');
    view.setAttribute('aria-labelledby', 'related-view-title');
    const bar = node('div', 'kanji-focus-bar');
    const barContent = node('div', 'kanji-focus-bar-content shell');
    const back = node('button', 'kanji-focus-back');
    back.type = 'button';
    back.setAttribute('aria-keyshortcuts', 'Escape');
    back.innerHTML = backIcon;
    const backLabel = node('span', '', 'Volver');
    backLabel.append(node('span', 'kanji-focus-back-more', ' a la búsqueda'));
    back.append(backLabel);
    const steps = node('nav', 'kanji-focus-nav');
    const arrow = (direction: 'previous' | 'next') => {
      const button = node('button', 'kanji-focus-step');
      button.type = 'button';
      button.setAttribute('aria-keyshortcuts', direction === 'previous' ? 'ArrowLeft' : 'ArrowRight');
      button.addEventListener('click', () => step(direction === 'previous' ? -1 : 1));
      return button;
    };
    const before = arrow('previous');
    const after = arrow('next');
    const position = node('span', 'kanji-focus-position');
    steps.append(before, position, after);
    const context = node('p', 'list-context');
    barContent.append(back, context, steps);
    bar.append(barContent);
    const title = node('h2', 'visually-hidden');
    title.id = 'related-view-title';
    // Stepping keeps the focus on the arrow, so the new word is announced here.
    const news = node('p', 'visually-hidden');
    news.setAttribute('role', 'status');
    const body = node('div', 'related-view-body shell');
    const intro = node('div', 'related-view-intro');
    // Measured as the card is, so that the star lays itself out the same way.
    const frame = node('div', 'related-view-top');
    const top = node('div', 'related-star');
    frame.append(top);
    const parts = node('section', 'related-parts');
    const allWords = node('section', 'related-view-words');
    intro.append(frame, parts, allWords);
    const said = node('section', 'related-view-sentences');
    body.append(intro, said);
    view.append(bar, title, news, body);
    document.body.append(view);

    let entryId = '';
    let opener: HTMLElement | null = null;
    // Whether its address is an entry of the history that this page added: closing it goes back to the search.
    let added = false;
    let leaving = false;
    let pageTitle = document.title;

    const heading = (text: string, count: number) => {
      const result = node('h3', 'related-view-heading', text);
      result.append(node('span', 'filter-count', String(count)));
      return result;
    };
    const listOf = (className: string, items: readonly HTMLElement[]) => {
      const list = node('ul', className);
      list.setAttribute('role', 'list');
      list.append(...items);
      return list;
    };

    function paintStep(button: HTMLButtonElement, icon: string, name: string, result: RelatedResult | undefined) {
      button.innerHTML = icon;
      const label = result ? `Resultado ${name}: ${result.entry.written}, ${result.entry.meaning}` : `No hay resultado ${name}`;
      // A long word would push the bar.
      if (result && [...result.entry.written].length < 5) {
        const glyph = japanese('span', 'kanji-focus-step-kanji', result.entry.written);
        if (name === 'anterior') button.append(glyph); else button.prepend(glyph);
      }
      button.setAttribute('aria-disabled', String(!result));
      button.setAttribute('aria-label', label);
      button.title = label;
    }

    function show(entry: RelatedEntry, { kanji: made, words: related, sentences: used, marks }: RelatedDetail) {
      hush(view);
      // The arrows of the keyboard only work with the focus in the view, which may be on something of the last word.
      const focused = body.contains(document.activeElement);
      entryId = entry.id;
      title.textContent = `Todo sobre ${entry.written}`;
      const status = node('p', 'audio-status');
      status.setAttribute('role', 'status');
      layStar(top, entry, status);
      parts.hidden = made.length === 0;
      parts.replaceChildren(heading(made.length === 1 ? 'Su kanji' : 'Sus kanji', made.length), listOf('related-parts-list', made.map((part) => {
        const item = node('li', '');
        const button = way(part, 'related-chip');
        button.append(japanese('span', 'related-part', part.written), part.meaning);
        item.append(button);
        return item;
      })));
      allWords.hidden = related.length === 0;
      allWords.replaceChildren(heading(entry.kind === 'kana' ? 'Palabras que empiezan así' : 'Palabras relacionadas', related.length), listOf('related-words', related.map(drawWord)));
      said.replaceChildren(heading('Frases', used.length), status, used.length > 0
        ? listOf('related-all-sentences', used.map((sentence) => drawSentence(sentence, status, marks)))
        : node('p', 'related-view-empty', 'Todavía no hay frases que la usen.'));
      // The arrows go through the results of the search, if it is one of them.
      const place = shown?.results.findIndex((result) => result.entry.id === entry.id) ?? -1;
      steps.hidden = place < 0 || shown!.results.length < 2;
      // The search it comes from, also when it is its only result.
      context.hidden = place < 0;
      if (place >= 0) {
        const from = { what: shown!.results.length === 1 ? 'Resultado de' : 'Resultados de', query };
        paintContext(context, from);
        steps.setAttribute('aria-label', contextText(from));
      }
      if (!steps.hidden) {
        position.textContent = `${place + 1} de ${shown!.results.length}`;
        paintStep(before, previousIcon, 'anterior', shown!.results[place - 1]);
        paintStep(after, nextIcon, 'siguiente', shown!.results[place + 1]);
      }
      document.title = `${entry.written} · 80kanjis`;
      view.scrollTop = 0;
      if (focused) back.focus({ preventScroll: true });
      settle();
    }
    /** Beside many sentences, the word stays in sight; when it is taller than the window, from its end. */
    function settle() {
      intro.style.setProperty('--stay', `${Math.min(bar.offsetHeight + 28, view.clientHeight - intro.offsetHeight - 24)}px`);
    }
    new ResizeObserver(settle).observe(intro);
    window.addEventListener('resize', settle);

    function present(entry: RelatedEntry, detail: RelatedDetail) {
      const was = document.title;
      if (!view.open) {
        pageTitle = was;
        hush(sheet);
        view.showModal();
      }
      show(entry, detail);
      back.focus({ preventScroll: true });
    }
    function step(by: 1 | -1) {
      const place = shown?.results.findIndex((result) => result.entry.id === entryId) ?? -1;
      const next = place < 0 ? undefined : shown!.results[place + by];
      if (!next) return;
      // The card and the list behind go along: closing the view finds the last one seen.
      pick(place + by);
      show(next.entry, detailed!);
      history.replaceState(history.state, '', wordAddress(next.entry.id));
      news.textContent = `${next.entry.written}, ${next.entry.meaning}. ${position.textContent}.`;
    }

    back.addEventListener('click', () => view.close());
    view.addEventListener('keydown', (event) => {
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (by === 0 || steps.hidden || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      step(by);
    });
    view.addEventListener('close', () => {
      hush(view);
      said.replaceChildren();
      news.textContent = '';
      if (leaving) {
        leaving = added = false;
        opener = null;
        return;
      }
      document.title = pageTitle;
      if (addressWord() !== null) {
        if (added) history.back();
        else history.replaceState(history.state, '', wordAddress(null));
      }
      added = false;
      // The card may show another word by now, with another button.
      (opener?.isConnected ? opener : star.querySelector<HTMLElement>('.related-more'))?.focus({ preventScroll: true });
      opener = null;
    });

    return {
      open() {
        if (!shown || !detailed) return;
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const { entry } = shown.results[chosen];
        present(entry, detailed);
        history.pushState(history.state, '', wordAddress(entry.id));
        added = true;
      },
      follow(pushed: boolean) {
        const id = addressWord();
        if (id === null) {
          if (view.open) view.close();
          return;
        }
        if (!index || (view.open && id === entryId)) return;
        const place = shown?.results.findIndex((result) => result.entry.id === id) ?? -1;
        if (place >= 0) pick(place);
        const found = place >= 0 ? { entry: shown!.results[place].entry, detail: detailed! } : index.about(id, difficulty.value);
        if (!found) {
          history.replaceState(history.state, '', wordAddress(null));
          if (view.open) view.close();
          return;
        }
        present(found.entry, found.detail);
        added = pushed;
      },
      dismiss() {
        if (!view.open) return;
        leaving = true;
        view.close();
      },
    };
  }

  const everything = setupEverything();

  function drawFoot(section: NavigationSection | undefined, otherLevels: OtherLevels) {
    const groups: HTMLElement[] = [];
    const group = (label: string, chips: readonly HTMLElement[]) => {
      if (chips.length === 0) return;
      const list = node('div', 'related-chips');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', label);
      const name = node('span', 'related-chips-label', label);
      name.setAttribute('aria-hidden', 'true');
      list.append(name, ...chips);
      groups.push(list);
    };
    group('Aquí, con otra dificultad', levelNames.filter(([level]) => otherLevels[level]).map(([level, label]) => {
      const chip = node('button', 'related-chip');
      chip.type = 'button';
      chip.dataset.difficulty = level;
      chip.innerHTML = difficultyIcon(level);
      chip.append(label, node('span', 'filter-count', String(otherLevels[level])));
      chip.addEventListener('click', () => {
        difficulty.select(level);
        // This button is gone; the drop-down shows what it did.
        difficulty.element.querySelector('button')!.focus({ preventScroll: true });
      });
      return chip;
    }));
    group('También en', sections.filter(({ id }) => id !== section?.id && shown?.sections.get(id)).map(({ id, label, kind }) => {
      const chip = node('a', 'related-chip', label);
      // The count is of every level, so the link shows them all.
      chip.href = sectionAddress(id, query, kind !== 'kana' && difficulty.value !== 'all');
      chip.append(node('span', 'filter-count', String(shown!.sections.get(id))));
      return chip;
    }));
    foot.replaceChildren(...groups);
    foot.hidden = groups.length === 0;
  }

  function announce() {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      if (!shown) { announcement.textContent = ''; return; }
      const [{ entry }] = shown.results;
      const total = shown.results.length;
      announcement.textContent = `${shown.corrected ? `No hay nada con «${typed}»; esto es de «${query}». ` : ''}En toda la web: ${total} ${total === 1 ? 'resultado' : 'resultados'}. El primero, ${entry.written}, ${entry.meaning}.`;
    }, 900);
  }

  /** What is beside the list: the result picked, in large, with its words and its sentences. */
  function drawDetail() {
    if (!shown) return;
    const result = shown.results[chosen];
    const { entry } = result;
    detailed = shown.detail(result);
    // The addresses depend on the search and on the level, also when the entries stay the same.
    const level = difficulty.value;
    if (changed('star', [entry, query, level, Boolean(kanji())])) {
      hush(star);
      layStar(star, entry, audioStatus);
      // It covers the whole star, as the Info button of a kanji does its column.
      const more = node('button', 'related-more');
      more.type = 'button';
      more.innerHTML = expandIcon;
      more.append('Ver todo', japanese('span', 'visually-hidden', ` sobre ${entry.written}`));
      more.setAttribute('aria-haspopup', 'dialog');
      // It covers the text, which may be cut: this shows it whole.
      more.title = [entry.meaning, entry.note].filter(Boolean).join('. ');
      more.addEventListener('click', () => everything.open());
      star.querySelector('.related-star-actions')!.prepend(more);
    }
    if (changed('words', [detailed.words, query, level])) {
      words.hidden = detailed.words.length === 0;
      // Phones only have room for the first word of the title.
      wordsTitle.replaceChildren('Palabras', node('span', 'related-title-more', entry.kind === 'kana' ? ' que empiezan así' : ' relacionadas'));
      wordPages.start(detailed.words);
    }
    if (changed('sentences', [entry.id, detailed.sentences, query, Boolean(kanji())])) {
      sentences.hidden = detailed.sentences.length === 0;
      sentencePages.start(detailed.sentences);
    }
    around.hidden = words.hidden && sentences.hidden;
  }

  function update(...state: Parameters<RelatedSheet['update']>) {
    last = state;
    const [text, section, otherLevels] = state;
    if (!index) return;
    const before = typed;
    typed = text.trim();
    shown = typed ? index.find(typed, difficulty.value) : null;
    query = shown?.query ?? typed;
    const open = shown !== null;
    host.classList.toggle('is-open', open);
    host.inert = !open;
    input.setAttribute('aria-expanded', String(open));
    if (typed !== before) announce();
    if (!shown) {
      hush(host);
      input.removeAttribute('aria-activedescendant');
      return;
    }
    const level = difficulty.value;
    const hadFocus = host.contains(document.activeElement);
    if (changed('correction', [typed, query])) drawCorrection(shown.corrected);
    // Another search, or another order: from the first again.
    if (changed('results', shown.results)) {
      chosen = 0;
      picked = false;
      resultPages.start(shown.results);
    }
    drawDetail();
    if (changed('foot', [section?.id, otherLevels, [...shown.sections], query, level])) drawFoot(section, otherLevels);
    // The page changed because of a link or a button of the sheet, which is not there any more.
    if (hadFocus && document.activeElement === document.body) input.focus({ preventScroll: true });
  }

  // From the box, without leaving it (WAI-ARIA combobox): the arrows go through the list, Re Pág and Av Pág turn its
  // page and Enter goes to the one picked. Before picking one it does nothing: on a phone it is the «Buscar» key.
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-haspopup', 'listbox');
  input.setAttribute('aria-expanded', 'false');
  input.addEventListener('keydown', (event) => {
    if (!shown || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const total = shown.results.length;
    const size = phone.matches ? stripSize : listSize;
    const next = { ArrowDown: chosen + 1, ArrowUp: chosen - 1, PageDown: (Math.floor(chosen / size) + 1) * size, PageUp: (Math.floor(chosen / size) - 1) * size }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      if (next >= 0 && next < total) pick(next);
      else picked ||= event.key === 'ArrowUp' || event.key === 'ArrowDown';
      showPicked();
    } else if (event.key === 'Enter' && picked) {
      event.preventDefault();
      star.querySelector<HTMLElement>('.related-go')!.click();
    }
  });

  // Another width: as many as fit now, from the same place.
  wide.addEventListener('change', () => { if (shown) resultPages.draw(); });
  phone.addEventListener('change', () => { if (shown) { resultPages.draw(); wordPages.draw(); } });
  new ResizeObserver(() => {
    if (!shown) return;
    if (!phone.matches && columns() !== drawnColumns) wordPages.draw();
    if (lines() !== drawnLines) sentencePages.draw();
  }).observe(around);
  // Escape goes back to the box, where it clears the search.
  host.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    input.focus();
  });

  return {
    update,
    follow: (pushed) => everything.follow(pushed),
    dismiss: () => everything.dismiss(),
    use(next) {
      index = next;
      for (const part of Object.keys(drawn) as (keyof typeof drawn)[]) drawn[part] = '';
      if (last) update(...last);
    },
  };
}
