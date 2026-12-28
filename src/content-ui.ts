import type { ContentEntry, ContentExample, ContentGroup, CounterEntry, CounterExample, ExampleForm, Inflection, LexiconEntry, KanaEntry, NavigationSection, StudyDocument } from './content-types.ts';
import { difficulties, entryBlocks, filterByGroupAndDifficulty, searchContent, sectionHref, shuffled, type DifficultyFilter } from './lib/content.ts';
import type { DifficultySelector } from './difficulty-selector.ts';
import { difficultyBadge } from './difficulty-badge.ts';
import { counterSentenceAudioFile, exampleAudioFile } from './lib/audio.ts';
import { setupMasonry } from './masonry.ts';
import { setupMeaningFilter } from './meaning-ui.ts';
import { pairReadings, type SplitReading } from './lib/furigana.ts';
import { layPaper, squaredWord } from './paper.ts';
import { renderSentence } from './sentence-ui.ts';
import type { PronunciationControls } from './pronunciation-ui.ts';
import type { KanjiDetails } from './kanji-ui.ts';
import type { SearchBar } from './search-bar.ts';
import type { SearchHints } from './search-placeholder.ts';
import { lightUp, queryInUrl, type View } from './view.ts';

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string) {
  const result = document.createElement(tag);
  result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

export function japanese<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const result = node(tag, className, text);
  result.lang = 'ja';
  return result;
}

/** Opens over the whole window. */
export const expandIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></svg>';

/** Text that may wrap after each slash, so that 高校／高等学校 or contemplación/festival never splits inside a word. */
export function slashed<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const result = node(tag, className);
  for (const part of text.split(/(?<=[/／])/)) {
    if (result.firstChild) result.append(document.createElement('wbr'));
    result.append(part);
  }
  return result;
}

const formLabels: Record<ExampleForm, string> = {
  'present-affirmative': 'Presente afirmativo',
  'past-affirmative': 'Pasado afirmativo',
  'present-negative': 'Presente negativo',
  'past-negative': 'Pasado negativo',
};

/**
 * What each kind of section can find, from the longest text to the shortest: the search box shows the first that fits.
 * All start with «Busca»: the box has no magnifier to say it.
 */
export const studySearchHints: Record<StudyDocument['kind'], SearchHints> = {
  counters: ['Busca qué contar, un contador o una lectura…', 'Busca un contador o una lectura…', 'Busca qué contar…', 'Busca lecturas…'],
  lexicon: ['Busca en japonés o español: escritura, lectura o significado…', 'Busca palabra, lectura o significado…',
    'Busca palabra o significado…', 'Busca una palabra…', 'Busca palabras…'],
  kana: ['Busca un kana o su lectura en letras latinas…', 'Busca un kana: ka, shi…'],
};

/** What a study page can use besides its content. */
export interface StudyTools {
  /** The kanji dialog: the kanji of the page's sentences become blue and red buttons that open it. */
  readonly kanji?: KanjiDetails;
  /** How the reading of a word goes over its kanji. */
  readonly split: SplitReading;
  /**
   * The audio of the sentences, in the counters and the verbs: the player, shared with the kanji dialog, and the
   * folder of public/audio/ with the recordings. Those sections also hide the translations of their sentences as sand.
   */
  readonly audio?: { readonly pronunciation: PronunciationControls; readonly directory: string };
  /** Runs every time the entries on the page change. */
  readonly onDrawn: () => void;
}

/** How a page writes Japanese: with its kanji as buttons, or as plain text. */
type WriteJapanese = (written: string) => Node | string;
const plainText: WriteJapanese = (written) => written;

/** How a page shows the words and the sentences of its entries. */
interface SentenceTools {
  /** A note, in running text. */
  readonly write: WriteJapanese;
  /**
   * A sentence, with its kanji as buttons if the page has them, and its Audio, from its file in the section's folder.
   * The blocks that `marked` says are shaded.
   */
  readonly sentence: (sentence: ContentExample, audioFile?: string, marked?: (block: string) => boolean) => HTMLElement;
  /** The address of the view with everything about an entry (search-related.ts), over this section. */
  readonly everything: (id: string) => string;
  readonly split: SplitReading;
  /** A word on squared paper, with its reading, and its kanji as buttons if the page has them. */
  readonly word: (written: string, reading: string) => Node;
}

/** The example or the sentence of a form. Only the sentence has Audio. */
function renderCounterExample(example: CounterExample, kind: 'example' | 'sentence', tools: SentenceTools,
  audioFile?: string): HTMLElement {
  const cell = node('td', `counter-${kind}`);
  cell.setAttribute('role', 'cell');
  cell.append(tools.sentence(example, audioFile));
  return cell;
}

/**
 * A counter opens to its table. Its kanji are buttons in the body, not in the summary: a button inside it would be
 * a control within a control, and the symbol's kanji is in every row anyway.
 */
function renderCounter(entry: CounterEntry, tools: SentenceTools): HTMLElement {
  const { write } = tools;
  const details = node('details', 'counter-entry');
  details.dataset.entryId = entry.id;
  const summary = node('summary', 'counter-summary');
  const name = node('span', 'counter-name');
  const heading = node('span', 'counter-heading');
  heading.append(node('span', 'counter-title', entry.title), node('span', 'counter-description', entry.description));
  const symbol = node('span', 'counter-symbol');
  symbol.append(squaredWord(entry.written));
  name.append(symbol, heading);
  // The most common endings, as chips in their own column; CSS prefixes each with 〜, like the counter symbol.
  const endings = node('span', 'counter-endings');
  const endingList = japanese('span', 'counter-ending-list', '');
  for (const ending of entry.endings) endingList.append(node('span', 'counter-ending', ending));
  endings.append(node('span', 'counter-endings-label', 'Terminaciones'), endingList);
  // Its difficulty, with the dots of the kanji cards, above the number of forms.
  const meta = node('span', 'counter-meta');
  meta.append(difficultyBadge(entry.difficulty, 'counter-difficulty'), node('span', 'counter-form-count', `${entry.forms.length} formas`));
  summary.append(name, endings, meta);
  // What opens is a record, like the one of a verb, so that it is told from the rows around it: its notes and its table.
  const body = node('div', 'counter-body');
  const record = node('div', 'counter-record');
  if (entry.notes.length > 0) {
    const notes = node('div', 'counter-notes');
    for (const note of entry.notes) {
      const paragraph = node('p', 'counter-note');
      paragraph.append(write(note));
      notes.append(paragraph);
    }
    record.append(notes);
  }
  // Phones lay the table out as a grid, which can drop its semantics in some screen readers; explicit roles keep them.
  const table = node('table', 'counter-table');
  table.setAttribute('role', 'table');
  table.append(node('caption', 'visually-hidden', `${entry.title}: escritura con su lectura, ejemplos y frases`));
  const head = node('thead');
  const headers = node('tr');
  head.setAttribute('role', 'rowgroup'); headers.setAttribute('role', 'row');
  for (const label of ['Escritura y lectura', 'Ejemplo', 'Frase']) {
    const cell = node('th', '', label);
    cell.scope = 'col';
    cell.setAttribute('role', 'columnheader');
    headers.append(cell);
  }
  head.append(headers);
  const rows = node('tbody');
  rows.setAttribute('role', 'rowgroup');
  // Each row is headed by its writing, with its reading over it and, under it, the other one if it has two.
  const row = (className: string, value: number | 'question',
    item: { written: string; readings: readonly string[]; example: CounterExample; sentence: CounterExample }, special = false) => {
    const line = node('tr', className);
    line.setAttribute('role', 'row');
    const written = node('th', 'counter-written');
    const [first, ...others] = item.readings;
    written.append(tools.word(item.written, first), ...otherReadings(others));
    if (special) written.append(node('span', 'special-reading', 'Lectura especial'));
    written.scope = 'row';
    written.setAttribute('role', 'rowheader');
    // Each cell of the row is announced with its header: 一本, not the names of the buttons of its kanji.
    if (write !== plainText) written.setAttribute('aria-label', `${item.written}, ${item.readings.join(' o ')}${special ? ', lectura especial' : ''}`);
    line.append(written, renderCounterExample(item.example, 'example', tools),
      renderCounterExample(item.sentence, 'sentence', tools, counterSentenceAudioFile(entry.id, value)));
    return line;
  };
  for (const form of entry.forms) rows.append(row(form.special ? 'counter-special' : '', form.value, form, form.special));
  rows.append(row('counter-question', 'question', entry.question));
  table.append(head, rows);
  record.append(table);
  body.append(record);
  details.append(summary, body);
  return details;
}

/**
 * Whether the vocabulary cards were left as flashcards. The browser keeps it (`80kanjis-flashcards`), as it keeps the
 * theme and the difficulty; keep the key in sync with scripts/check-build.mjs and AGENTS.md.
 */
function savedFlashcards(): boolean {
  try {
    return localStorage.getItem('80kanjis-flashcards') === 'on';
  } catch {
    return false;
  }
}

function saveFlashcards(on: boolean) {
  try {
    if (on) localStorage.setItem('80kanjis-flashcards', 'on');
    else localStorage.removeItem('80kanjis-flashcards');
  } catch {
    // Blocked storage (private mode): the mode still travels in the address while the page stays open.
  }
}

/** The readings of a word that do not go over it: 十本 is じゅっぽん and also じっぽん. */
function otherReadings(readings: readonly string[]): HTMLElement[] {
  if (readings.length === 0) return [];
  const line = node('span', 'other-readings', 'También ');
  line.append(japanese('span', 'word-reading', readings.join(' · ')));
  return [line];
}

/** The writing of a lexicon entry, on squared paper, with its reading. */
function lexiconWritten(entry: LexiconEntry, tag: 'h3' | 'span', split: SplitReading): HTMLElement {
  const written = node(tag, 'lexicon-written');
  written.append(squaredWord(entry.written, { reading: entry.reading, split }));
  return written;
}

/**
 * The writing of an entry, with its reading over it and its romaji under it. A word in hiragana (あさ, でんわをかけます) is
 * its own reading, as in the examples; katakana keeps it (バス, ばす).
 */
function lexiconTerm(entry: LexiconEntry, block: 'div' | 'span', line: 'p' | 'span', heading: 'h3' | 'span', split: SplitReading): HTMLElement {
  const term = node(block, 'lexicon-term');
  term.append(lexiconWritten(entry, heading, split), ...otherReadings(pairReadings(entry.written, entry.reading).more),
    node(line, 'entry-romaji', entry.romaji));
  return term;
}

/** The meaning of an entry and its note, if it has one. */
function lexiconExplanation(entry: LexiconEntry, block: 'div' | 'span', line: 'p' | 'span'): HTMLElement {
  const explanation = node(block, 'lexicon-explanation');
  explanation.append(slashed(line, 'lexicon-meaning', entry.meaning));
  if (entry.note) explanation.append(slashed(line, 'entry-note', entry.note));
  return explanation;
}

/** The foot of a card: its group, unless the filter already names it, and its difficulty at the right. */
function cardFoot(entry: LexiconEntry, group: string | undefined): HTMLElement {
  const foot = node('span', 'lexicon-foot');
  if (group !== undefined) foot.append(node('span', 'entry-group', group));
  foot.append(difficultyBadge(entry.difficulty, 'lexicon-difficulty'));
  return foot;
}

/** The patterns of the flashcards, traditional ones of Japanese paper and cloth: src/icons/, and style.css draws them. */
const patterns = ['asanoha', 'hishi', 'kagome', 'kanoko', 'kikko', 'sakura', 'seigaiha', 'shippo', 'tatewaku', 'yagasuri'] as const;

/** A number from an id, the same on every visit, that does not follow the order of the ids (FNV-1a, its high bits). */
function dealt(id: string): number {
  let hash = 0x811c9dc5;
  for (const character of id) hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193);
  return hash >>> 16;
}

/**
 * A card as a flashcard: the front shows the word with its reading and romaji, and pressing the card turns it over
 * to the meaning and its note, under the same writing. Both faces share the card's place, so it is as tall as the
 * taller one and the masonry does not move when it turns. Only the face in view is exposed to screen readers; the
 * button that turns it covers the whole card and comes last, after the word it belongs to.
 */
function renderFlashcard(entry: LexiconEntry, group: string | undefined, split: SplitReading): HTMLElement {
  const card = node('li', 'lexicon-card lexicon-card--flash');
  card.dataset.entryId = entry.id;
  // Its pattern and the side it comes from, one of three: a word always has the same card.
  const deal = dealt(entry.id);
  card.dataset.pattern = patterns[deal % patterns.length];
  card.style.setProperty('--from', `${(deal % 3) * 50}%`);
  const face = (side: 'front' | 'back', ...content: HTMLElement[]) => {
    const result = node('div', `flashcard-face flashcard-${side}`);
    const body = node('div', 'flashcard-content');
    body.append(...content);
    result.append(body, cardFoot(entry, group));
    return result;
  };
  const writing = node('div', 'lexicon-term');
  writing.append(lexiconWritten(entry, 'h3', split));
  const front = face('front', lexiconTerm(entry, 'div', 'p', 'h3', split));
  const back = face('back', writing, lexiconExplanation(entry, 'div', 'p'));
  back.setAttribute('aria-hidden', 'true');
  const faces = node('div', 'flashcard');
  faces.append(front, back);
  const turn = node('button', 'flashcard-turn');
  turn.type = 'button';
  turn.setAttribute('aria-pressed', 'false');
  turn.append(node('span', 'visually-hidden', 'Ver significado'));
  turn.addEventListener('click', () => {
    const turned = card.classList.toggle('is-turned');
    turn.setAttribute('aria-pressed', String(turned));
    if (turned) { front.setAttribute('aria-hidden', 'true'); back.removeAttribute('aria-hidden'); }
    else { back.setAttribute('aria-hidden', 'true'); front.removeAttribute('aria-hidden'); }
  });
  card.append(faces, turn);
  return card;
}

/**
 * A lexicon entry as a row, or as a card for sections with "layout": "cards". Its group shows as a tag, unless `group`
 * is undefined: cards leave it out while a group is selected, since the filter already names it.
 */
function renderWord(entry: LexiconEntry, group: string | undefined, card: boolean, tools: SentenceTools, inflection?: Inflection): HTMLElement {
  const row = node('li', card ? 'lexicon-card' : 'lexicon-row');
  row.dataset.entryId = entry.id;
  // An entry with examples opens like a counter. A summary only admits phrasing content, so it uses spans
  // where the static row has a heading and paragraphs.
  const opens = Boolean(entry.examples?.length);
  const block = opens ? 'span' : 'div';
  const line = opens ? 'span' : 'p';
  const term = lexiconTerm(entry, block, line, opens ? 'span' : 'h3', tools.split);
  const explanation = lexiconExplanation(entry, block, line);
  // Its difficulty and its group: in the foot of a card; in a row, the dots above the tag, like those of a counter above
  // its number of forms.
  const extras = card ? cardFoot(entry, group) : node('span', 'lexicon-meta');
  if (!card) {
    extras.append(difficultyBadge(entry.difficulty, 'lexicon-difficulty'));
    if (group !== undefined) extras.append(node('span', 'entry-group', group));
  }
  if (!opens) {
    row.append(term, explanation, extras);
    return row;
  }
  row.classList.add('lexicon-row--opens');
  const details = node('details', 'lexicon-details');
  const summary = node('summary', 'lexicon-summary');
  summary.append(term, explanation, extras);
  const body = node('div', 'lexicon-body');
  // A record of the word: a cell for each example, and in the header the way to everything else about it.
  const record = node('div', 'lexicon-record');
  const header = node('div', 'lexicon-record-header');
  const everything = node('a', 'lexicon-everything');
  everything.href = tools.everything(entry.id);
  everything.dataset.word = entry.id;
  everything.setAttribute('aria-haspopup', 'dialog');
  everything.innerHTML = expandIcon;
  everything.append('Ver todo lo relacionado', japanese('span', 'visually-hidden', ` con ${entry.written}`));
  // The four forms read as a table: affirmative above negative, present to the left of past.
  const list = node('ul', entry.examples![0].form ? 'lexicon-examples lexicon-examples--forms' : 'lexicon-examples');
  list.id = `examples-${entry.id}`;
  const label = node('p', 'lexicon-examples-label', 'Ejemplos');
  label.id = `${list.id}-label`;
  list.setAttribute('aria-labelledby', label.id);
  entry.examples!.forEach((example, index) => {
    const item = node('li', 'lexicon-example');
    if (example.form) item.append(node('p', 'lexicon-example-form', formLabels[example.form]));
    const said = entryBlocks(entry.written, example, inflection);
    item.append(tools.sentence(example, exampleAudioFile(entry.id, example, index), (block) => said.has(block)));
    list.append(item);
  });
  header.append(label, everything);
  record.append(header, list);
  body.append(record);
  details.append(summary, body);
  row.append(details);
  return row;
}

function renderKana(entry: KanaEntry): HTMLElement {
  const item = node('div', 'kana-entry');
  item.dataset.entryId = entry.id;
  const letters = node('div', 'kana-letters');
  const hiragana = japanese('span', 'kana-hiragana', '');
  layPaper(hiragana, entry.hiragana);
  hiragana.setAttribute('aria-label', `Hiragana: ${entry.hiragana}`);
  const katakana = japanese('span', 'kana-katakana', '');
  layPaper(katakana, entry.katakana);
  katakana.setAttribute('aria-label', `Katakana: ${entry.katakana}`);
  letters.append(hiragana, katakana);
  item.append(letters, node('span', 'entry-romaji', entry.romaji));
  return item;
}

function renderKanaChart(entries: readonly KanaEntry[], group: ContentGroup, frame: readonly KanaEntry[]): HTMLElement {
  const section = node('section', 'kana-chart-group');
  const title = node('h2', 'kana-chart-title', group.label);
  title.id = `kana-chart-${group.id}`;
  const surface = node('div', 'kana-chart-surface');
  const table = node('table', 'kana-chart');
  table.dir = 'rtl';
  table.append(node('caption', 'visually-hidden', `${group.label}: columnas de derecha a izquierda, sonidos de arriba abajo.`));
  const columns = [...new Set(frame.map((entry) => entry.position.column))].sort((a, b) => a - b);
  const rowCount = Math.max(...frame.filter((entry) => entry.group === group.id).map((entry) => entry.position.row));
  table.style.setProperty('--kana-columns', String(columns.length));
  if (entries.some((entry) => entry.hiragana.length > 1)) table.classList.add('kana-chart--combined');
  const cells = new Map(entries.map((entry) => [`${entry.position.column}:${entry.position.row}`, entry]));
  const body = node('tbody');
  for (let row = 1; row <= rowCount; row += 1) {
    const line = node('tr');
    for (const column of columns) {
      const cell = node('td');
      const entry = cells.get(`${column}:${row}`);
      if (entry) cell.append(renderKana(entry));
      else cell.setAttribute('aria-label', 'Sin kana en esta posición');
      line.append(cell);
    }
    body.append(line);
  }
  table.append(body); surface.append(table); section.append(title, surface);
  return section;
}

function renderGuides(data: StudyDocument): HTMLElement {
  const details = node('details', 'study-guides');
  details.append(node('summary', '', 'Notas para estudiar'), node('p', 'study-description', data.description));
  for (const guide of data.guides) {
    const article = node('section', 'study-guide');
    article.append(node('h3', '', guide.title));
    for (const paragraph of guide.paragraphs) article.append(node('p', '', paragraph));
    for (const example of guide.examples ?? []) {
      article.append(renderSentence(example, { clear: true }));
    }
    details.append(article);
  }
  return details;
}

function renderSources(data: StudyDocument): HTMLElement {
  const details = node('details', 'study-sources');
  details.append(node('summary', '', 'Fuentes de esta sección'));
  const list = node('ul');
  for (const source of data.sources) {
    const item = node('li');
    if (source.url) {
      const link = node('a', '', source.label);
      link.href = source.url;
      link.target = '_blank'; link.rel = 'noopener';
      item.append(link);
    } else item.textContent = source.label;
    list.append(item);
  }
  details.append(list);
  return details;
}

/** A section of study content, which draws itself when it shows. */
export function createStudyPage(data: StudyDocument, section: NavigationSection, searchBar: SearchBar,
  difficulty: DifficultySelector, { kanji, split, audio, onDrawn }: StudyTools): View {
  const pronunciation = audio?.pronunciation;
  // The hidden meanings wear this filter; it is in the page before any.
  if (audio) setupMeaningFilter();
  // Playback errors of the sentences, announced on the page.
  const audioStatus = node('p', 'audio-status');
  audioStatus.setAttribute('role', 'status');
  audioStatus.setAttribute('aria-live', 'polite');
  const sentenceTools: SentenceTools = {
    write: kanji ? (written) => kanji.renderText(written) : plainText,
    // Where the sentences have audio, their translations are hidden too, as in the kanji dialog.
    sentence: (sentence, file, marked) => {
      const options = { marked, clear: !audio, audio: audio && file !== undefined ? audio.pronunciation.createSentenceButton(
        `${audio.directory}:${file}`, sentence.written, file, audioStatus, audio.directory) : undefined };
      return kanji ? kanji.renderLinkedSentence(sentence, options) : renderSentence(sentence, options);
    },
    everything: (id) => {
      const url = new URL(sectionHref(section, document.baseURI));
      url.searchParams.set('word', id);
      return url.href;
    },
    split,
    word: (written, reading) => (kanji ? kanji.renderWord({ written, reading }) : squaredWord(written, { reading, split })),
  };
  // The menu already says which section this is, so the search comes first: its title is only for screen readers, and
  // its description opens the study notes.
  const title = node('h1', 'visually-hidden', data.title);
  title.id = 'study-page-title';
  const collection = node('section', 'study-collection');
  collection.setAttribute('aria-labelledby', title.id);
  const cards = data.kind === 'lexicon' && section.layout === 'cards';
  if (cards) collection.classList.add('study-collection--cards');
  // Counters and lexicon sections also filter by difficulty, with the drop-down that every section shares
  // (difficulty-selector.ts). It combines with the groups: easy objects.
  const leveled = data.kind === 'counters' || data.kind === 'lexicon';
  const { input } = searchBar;
  const toolbar = node('div', 'collection-toolbar');
  const filters = node('div', 'row-filters');
  filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Filtrar por grupo');
  const count = node('span', 'study-result-count');
  count.setAttribute('role', 'status'); count.setAttribute('aria-live', 'polite'); count.setAttribute('aria-atomic', 'true');
  toolbar.append(filters, count);
  // Cards can also be flashcards, with the meaning on the back: a switch beside the filters, with the count. Like the
  // difficulty, the browser keeps the choice and the address shows it (?mode=flashcards): an address that asks for
  // flashcards wins and is kept; without it, the kept choice applies.
  let flashcards = false;
  const readFlashcards = (params: URLSearchParams) => {
    if (!cards) return false;
    if (params.get('mode') !== 'flashcards') return savedFlashcards();
    saveFlashcards(true);
    return true;
  };
  const flashSwitch = node('input');
  const flashHint = node('p', 'filter-hint flashcard-hint', 'Pulsa una ficha para darle la vuelta.');
  if (cards) {
    const toggle = node('label', 'flashcard-toggle');
    flashSwitch.type = 'checkbox';
    flashSwitch.setAttribute('role', 'switch');
    flashSwitch.setAttribute('aria-controls', 'study-results');
    flashHint.id = 'flashcard-hint';
    flashSwitch.setAttribute('aria-describedby', flashHint.id);
    toggle.append(flashSwitch, node('span', '', 'Flashcards'));
    flashSwitch.addEventListener('change', () => {
      flashcards = flashSwitch.checked;
      saveFlashcards(flashcards);
      render(); updateUrl();
    });
    const side = node('div', 'collection-toolbar-side');
    side.append(toggle, count);
    toolbar.append(side, flashHint);
  }
  const results = node(data.kind === 'lexicon' ? 'ul' : 'div', `study-results study-results--${data.kind}`);
  if (cards) results.classList.add('study-results--cards');
  // Every row keeps a column for + / − when some entry opens, so meanings and tags stay aligned.
  else if (data.kind === 'lexicon' && data.entries.some((entry) => entry.examples?.length)) results.classList.add('study-results--opens');
  results.id = 'study-results';
  if (data.kind === 'lexicon') results.setAttribute('role', 'list');
  if (data.kind === 'kana') {
    results.classList.add('kana-chart-scroll');
    results.tabIndex = 0;
    results.setAttribute('role', 'region');
    results.setAttribute('aria-labelledby', title.id);
  }
  const empty = node('div', 'empty-state');
  empty.append(node('h3', '', 'No encontramos resultados.'), node('p', '', `Prueba otra búsqueda o cambia ${leveled ? 'los filtros' : 'el grupo'}.`),
    node('p', 'empty-related', 'Arriba tienes lo que hay en el resto de la web.'));
  const reset = node('button', 'reset-button', 'Ver todo'); reset.type = 'button'; empty.append(reset);
  collection.append(toolbar);
  if (data.guides.length) collection.append(renderGuides(data));
  if (pronunciation) {
    collection.append(audioStatus);
    // Folding an entry hides the Parar button of its sentence, so it stops too. Toggle does not bubble: capture it.
    results.addEventListener('toggle', (event) => {
      const details = event.target as HTMLDetailsElement;
      if (!details.open && details.querySelector('.audio-button[aria-pressed="true"]')) pronunciation.stop();
    }, true);
  }
  collection.append(results, empty, renderSources(data));
  const page = node('div', 'study-page');
  page.append(title, collection);

  const groups = new Map(data.groups.map((group) => [group.id, group.label]));
  const inflections = new Map(data.groups.map((group) => [group.id, group.inflection]));
  // Cards under «Todo» come in a random order, shuffled once per visit so that searching, or leaving and coming back,
  // keeps it.
  // A selected group shows its entries in their thematic order.
  const randomOrder = cards ? shuffled<ContentEntry>(data.entries) : data.entries;
  const placeCards = cards ? setupMasonry(results) : undefined;
  const filterButtons = new Map<string, HTMLButtonElement>();
  let selectedGroup = 'all';
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  const filterButton = (label: string, onClick: () => void) => {
    const button = node('button', 'row-filter');
    button.type = 'button';
    button.setAttribute('aria-controls', results.id);
    button.append(node('span', '', label), node('span', 'filter-count'));
    button.addEventListener('click', () => { onClick(); render(); updateUrl(); });
    return button;
  };
  for (const group of [{ id: 'all', label: 'Todo' }, ...data.groups]) {
    const button = filterButton(group.label, () => { selectedGroup = group.id; });
    button.dataset.contentGroup = group.id;
    filters.append(button); filterButtons.set(group.id, button);
  }

  function updateUrl() {
    clearTimeout(urlTimer);
    const url = new URL(window.location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim()); else url.searchParams.delete('q');
    if (selectedGroup !== 'all') url.searchParams.set('group', selectedGroup); else url.searchParams.delete('group');
    if (flashcards) url.searchParams.set('mode', 'flashcards'); else url.searchParams.delete('mode');
    window.history.replaceState(window.history.state, '', url);
  }

  // What is on the page was drawn from, to draw it again only when it changes.
  let drawn = '';
  let counts: Partial<Record<DifficultyFilter, number>> = {};
  const wanted = () => JSON.stringify([input.value.trim(), selectedGroup, flashcards, leveled && difficulty.value]);

  function render() {
    // The Parar button of what was playing is about to go.
    pronunciation?.stop();
    audioStatus.textContent = '';
    const matching = searchContent<ContentEntry>(selectedGroup === 'all' ? randomOrder : data.entries, input.value);
    // Each button counts what it would show with the other filter: Objetos counts easy objects while Fácil is on.
    // Sin completar only exists on the kanji page: here it shows everything, and the shared drop-down falls back to Todas.
    const level: DifficultyFilter = leveled && difficulty.value !== 'unrated' ? difficulty.value : 'all';
    const { entries, groupCounts, difficultyCounts } = filterByGroupAndDifficulty(matching, selectedGroup, level);
    for (const [id, button] of filterButtons) {
      button.setAttribute('aria-pressed', String(id === selectedGroup));
      button.querySelector('.filter-count')!.textContent = String(groupCounts(id));
    }
    counts = Object.fromEntries((['all', ...difficulties] as const).map((id) => [id, difficultyCounts(id)]));
    if (leveled) difficulty.showCounts(counts);
    const fragment = document.createDocumentFragment();
    if (data.kind === 'kana') {
      for (const group of data.groups) {
        const groupEntries = (entries as readonly KanaEntry[]).filter((entry) => entry.group === group.id);
        if (groupEntries.length > 0) fragment.append(renderKanaChart(groupEntries, group, data.entries));
      }
    } else {
      // Rows always show their group; cards only under «Todo».
      const tagged = !cards || selectedGroup === 'all';
      for (const entry of entries) {
        const group = tagged ? groups.get(entry.group)! : undefined;
        fragment.append('forms' in entry ? renderCounter(entry, sentenceTools)
          : flashcards ? renderFlashcard(entry as LexiconEntry, group, split)
            : renderWord(entry as LexiconEntry, group, cards, sentenceTools, inflections.get(entry.group)));
      }
    }
    flashHint.hidden = !flashcards;
    results.classList.toggle('study-results--flash', flashcards);
    results.replaceChildren(fragment);
    empty.hidden = entries.length > 0; results.hidden = entries.length === 0;
    placeCards?.();
    const noun = data.kind === 'counters' ? 'grupos' : data.kind === 'kana' ? 'sonidos' : 'entradas';
    count.textContent = `${entries.length} de ${data.entries.length} ${noun}`;
    drawn = wanted();
    onDrawn();
  }

  /**
   * The group and the mode come from the address, and the search from the box. Opening or closing the full-screen kanji
   * only changes ?kanji=: the entries stay, with the counters left open and the focus.
   */
  function draw() {
    const params = new URL(window.location.href).searchParams;
    if (leveled) difficulty.followUrl();
    selectedGroup = groups.has(params.get('group') ?? '') ? params.get('group')! : 'all';
    flashcards = readFlashcards(params);
    flashSwitch.checked = flashcards;
    if (wanted() !== drawn) render();
    else if (leveled) difficulty.showCounts(counts);
  }
  reset.addEventListener('click', () => { selectedGroup = 'all'; if (leveled) difficulty.select('all'); searchBar.clear(); });
  const onSearch = () => { render(); clearTimeout(urlTimer); urlTimer = setTimeout(updateUrl, 200); };

  return {
    element: page,
    title: `${section.label} · 80kanjis`,
    kanji: { backLabel: section.label },
    show() {
      searchBar.connect(results.id, onSearch);
      if (leveled) difficulty.connect(render);
      draw();
      // The width may have changed while the cards were away.
      placeCards?.();
      // Typed before the content arrived, or flashcards kept in the browser: the address says so too, as it does with
      // the difficulty.
      if (flashcards || input.value.trim() !== queryInUrl()) updateUrl();
    },
    sync() {
      clearTimeout(urlTimer);
      draw();
    },
    hide() {
      clearTimeout(urlTimer);
      pronunciation?.stop();
      searchBar.disconnect();
      difficulty.disconnect();
    },
    reveal(id) {
      const entry = results.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(id)}"]`);
      if (!entry) return;
      const details = entry instanceof HTMLDetailsElement ? entry : entry.querySelector('details');
      if (details) details.open = true;
      lightUp(entry, details?.querySelector('summary') ?? entry);
    },
  };
}
