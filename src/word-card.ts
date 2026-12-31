/**
 * The card of a word: what the site knows of it (lib/word-guide.ts), beside its squares, when the pointer rests on them or
 * the keyboard reaches one that opens. It has everything that the word can mean, the form that the sentence puts it in,
 * its kanji, each with the way to its window, and the way to everything about it. A finger does not rest on anything:
 * there, pressing a word shows the same in a window, where it is written stroke by stroke. A kanji with a window of its own
 * still opens it (kanji-ui.ts). All of it is for whoever ticks «Mostrar ayudas» (difficulty-selector.ts): this file and
 * its data come then, or when a square first needs them, which main.ts watches.
 */
import { expandIcon, japanese, node, slashed } from './dom.ts';
import { formLabels } from './lib/content.ts';
import { difficultyBadge } from './difficulty-badge.ts';
import { lastPointer } from './input-modality.ts';
import type { KanjiDetails } from './kanji-ui.ts';
import { writtenWord } from './kanji-writing.ts';
import type { KanjiReference } from './lib/kanji-reference.ts';
import { vocabularyItemId } from './lib/study-catalog.ts';
import { withView } from './lib/view-address.ts';
import type { GuidedUse, GuidedWord, WordForm, WordGuide, WordKind, WordSense } from './lib/word-guide.ts';
import { layPaper, pressable, squaredWord } from './paper.ts';
import type { PronunciationControls } from './pronunciation-ui.ts';

export interface WordCardTools {
  readonly guide: WordGuide;
  readonly kanji: KanjiDetails;
  readonly pronunciation: PronunciationControls;
}

export interface WordCard {
  /** Watch the squares, or leave them as they were without it. */
  use(on: boolean): void;
  /** What main.ts saw before this was here: the square that the pointer or the keyboard is on, or the one pressed. */
  start(place: Element, event: string): void;
  /** Close it, card or window: something else opens over the page. */
  dismiss(): void;
}

/** The pointer rests this long before the card shows, in milliseconds, so that crossing a sentence shows nothing. */
const rest = 450;
/** From the card to its word, and to the edge of the window, in pixels. */
const gap = 7;
const edge = 10;

const kindLabels: Readonly<Record<WordKind, string>> = { verb: 'Verbo', 'i-adjective': 'Adjetivo い', 'na-adjective': 'Adjetivo な', adverb: 'Adverbio',
  counter: 'Contador', number: 'Número' };
const wordForms: Readonly<Record<WordForm, string>> = { ...formLabels, invitation: 'Invitación, 〜ませんか', proposal: 'Propuesta, 〜ましょう',
  request: 'Petición, 〜て ください', ongoing: 'Acción en curso o estado, 〜て います' };
const chevron = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7"/></svg>';

/** A word on the page: its squares and, in a sentence, the blocks of its reading. Without `word`, only its block is known. */
interface Found {
  readonly place: Element;
  readonly word?: GuidedWord | GuidedUse;
  readonly squares: readonly Element[];
  readonly readings: readonly Element[];
}

/** Text in Spanish with some Japanese in it, each in its own font. */
function mixed(className: string, text: string): HTMLElement {
  const line = node('div', className);
  for (const part of text.split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー〜／]+)/u)) {
    line.append(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(part) ? japanese('span', 'word-card-japanese', part) : part);
  }
  return line;
}

export function setupWordCard({ guide, kanji, pronunciation }: WordCardTools): WordCard {
  const card = node('div', 'word-card');
  // On top of everything, windows included, and the browser closes it with Escape or with a press anywhere else.
  card.popover = 'auto';
  const canShow = 'showPopover' in card;
  const dialog = node('dialog', 'kanji-dialog word-dialog');
  dialog.setAttribute('aria-labelledby', 'word-dialog-title');
  const header = node('div', 'dialog-header');
  const close = node('button', 'clear-button kanji-dialog-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Cerrar información de la palabra');
  header.append(node('span', 'eyebrow', 'PALABRA'), close);
  const body = node('div', 'word-dialog-body');
  dialog.append(header, body);
  document.body.append(dialog);

  /** The word whose squares are lit, and the one that the card shows. */
  let lit: Found | undefined;
  let shown: Found | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The gap from the word to its card, which the pointer crosses to reach it without leaving either. */
  let bridge: DOMRect | undefined;

  /** The Parar button of what plays here is about to go. */
  function hush(place: HTMLElement) {
    if (place.querySelector('.audio-button[aria-pressed="true"]')) pronunciation.stop();
  }

  /** The word under a point of the page, if it is on paper. */
  function find(target: EventTarget | null): Found | undefined {
    const paper = target instanceof Element ? target.closest<HTMLElement>('.paper[data-reading]') : null;
    // The word that heads a verb or an adjective has its reading and its meaning beside it, and opens to the rest.
    if (!paper || !(target instanceof Element) || paper.closest('.word-card, summary')) return undefined;
    const { written = '', reading = '' } = paper.dataset;
    if (!paper.classList.contains('paper--sentence')) {
      const word = guide.word(written, reading);
      return word && { place: paper, word, squares: [], readings: [] };
    }
    const square = target.closest('.paper-square');
    if (!square) return undefined;
    const all = [...paper.querySelectorAll('.paper-square')];
    const word = guide.wordAt({ written, reading }, all.indexOf(square));
    const read = blocksOf(paper.closest('.sentence-body')?.querySelector<HTMLElement>('.sentence-reading'));
    if (word) return { place: square, word, squares: all.slice(word.start, word.end), readings: word.blocks.map((block) => read[block]) };
    // この, a particle on its own: what it reads, and nothing else.
    const block = square.closest('.paper-piece')!;
    return { place: square, squares: [...block.children], readings: [read[[...block.parentElement!.children].indexOf(block)]] };
  }

  /** The reading of a sentence, in blocks that can be lit. It is only parted when someone points at it. */
  function blocksOf(line: HTMLElement | null | undefined): readonly Element[] {
    if (!line) return [];
    if (line.children.length === 0) {
      line.replaceChildren(...line.textContent!.split(' ').flatMap((block, index) => [index > 0 ? ' ' : '', node('span', '', block)]));
    }
    return [...line.children];
  }

  function light(found: Found | undefined) {
    if (found === lit) return;
    for (const part of [...lit?.squares ?? [], ...lit?.readings ?? []]) part?.classList.remove('is-told');
    lit = found;
    for (const part of [...found?.squares ?? [], ...found?.readings ?? []]) part?.classList.add('is-told');
  }
  const sameWord = (one: Found | undefined, other: Found | undefined) => one !== undefined && other !== undefined
    && one.place.closest('.paper') === other.place.closest('.paper') && one.squares[0] === other.squares[0];

  /** What an entry says: how it writes the word, if it is not as here, what it means and its level. */
  function senseOf({ written, meaning, note, difficulty }: WordSense, own: string, noted: boolean): HTMLElement {
    const item = node('li', 'word-card-sense');
    const line = node('div', 'word-card-meaning');
    if (written !== own) line.append(japanese('span', 'word-card-from', written), ' ');
    line.append(slashed('span', '', meaning));
    if (difficulty) line.append(' ', difficultyBadge(difficulty, 'word-card-level'));
    item.append(line);
    if (note && noted) item.append(mixed('word-card-note', note));
    return item;
  }

  /** A kanji with a window, and the way to it, unless it is the one that is open. */
  function kanjiOf({ definition, kind }: KanjiReference, open: string | undefined): HTMLElement {
    const { character, meanings, onyomi, kunyomi } = definition;
    const item = node('li', '');
    const row = node(character === open ? 'div' : 'button', 'word-card-kanji');
    row.dataset.kind = kind;
    const glyph = japanese('span', 'word-card-glyph', '');
    layPaper(glyph, character);
    const text = node('span', 'word-card-kanji-text');
    text.append(node('span', 'word-card-kanji-meanings', meanings.join(' · ')));
    const readings = node('span', 'word-card-readings');
    for (const [label, values] of [['On', onyomi], ['Kun', kunyomi]] as const) {
      if (values.length === 0) continue;
      const line = node('span', 'word-card-reading', `${label} `);
      values.slice(0, 3).forEach((value, index) => {
        const [stem, ending] = value.split('.');
        const read = japanese('span', 'word-card-japanese', `${index > 0 ? '・' : ''}${stem}`);
        if (ending) read.append(node('span', 'word-card-ending', ending));
        line.append(read);
      });
      readings.append(line);
    }
    text.append(readings);
    row.append(glyph, text);
    if (row instanceof HTMLButtonElement) {
      row.type = 'button';
      row.insertAdjacentHTML('beforeend', chevron);
      row.setAttribute('aria-label', `${character}: ${meanings.join(', ')}. Ver información`);
      row.setAttribute('aria-haspopup', 'dialog');
      row.setAttribute('aria-controls', 'kanji-dialog');
      row.addEventListener('click', () => {
        const from = (shown?.place instanceof HTMLElement ? shown.place : undefined) ?? row;
        // Its window can be under this one: closed first, it opens on top.
        dismiss();
        kanji.open(character, from);
      });
    }
    item.append(row);
    return item;
  }

  /** Everything under the word, the same in the card and in the window. `open` is the kanji whose window it is in. */
  function contentOf(word: GuidedWord | GuidedUse, open: string | undefined): HTMLElement[] {
    const { written, senses, parts, twin, alsoWritten, alsoRead, special, kanji: made, entries } = word;
    const result: HTMLElement[] = [];
    const facts = [...new Set(senses.flatMap(({ kind }) => (kind ? kindLabels[kind] : [])))];
    if (special) facts.push('Lectura especial');
    if ('form' in word && word.form) facts.push(wordForms[word.form]);
    if (facts.length > 0) result.push(mixed('word-card-facts', facts.join(' · ')));
    const meanings = node('ul', 'word-card-senses');
    meanings.setAttribute('role', 'list');
    // What a counter counts is only needed when nothing else says what the word means.
    meanings.append(...senses.map((sense) => senseOf(sense, written, sense.kind !== 'counter' || senses.length === 1)),
      ...parts.map((part) => senseOf(part, written, false)));
    result.push(meanings);
    const also = [
      twin && `${twin.form === 'dictionary' ? 'En el diccionario' : 'Forma cortés'}: ${twin.written}, ${twin.reading}`,
      alsoWritten.length > 0 && `También se escribe ${alsoWritten.join(' o ')}`,
      alsoRead.length > 0 && `También se lee ${alsoRead.join(' o ')}`,
    ];
    for (const text of also) if (text) result.push(mixed('word-card-note', text));
    if (made.length > 0) {
      const list = node('ul', 'word-card-parts');
      list.setAttribute('role', 'list');
      list.setAttribute('aria-label', made.length === 1 ? 'Su kanji' : 'Sus kanji');
      list.append(...made.map((reference) => kanjiOf(reference, open)));
      result.push(list);
    }
    // main.ts opens them (`data-word`). The word whose view is already open has nothing else to show.
    const current = new URL(window.location.href);
    const links = entries.filter(({ id }) => id !== current.searchParams.get('word'));
    if (links.length > 0) {
      const foot = node('div', 'word-card-foot');
      for (const { id, written: own } of links) {
        const link = node('a', 'lexicon-everything');
        link.href = withView(current, 'word', id).href;
        link.dataset.word = id;
        link.setAttribute('aria-haspopup', 'dialog');
        link.innerHTML = expandIcon;
        if (links.length === 1) link.append('Ver todo lo relacionado', japanese('span', 'visually-hidden', ` con ${own}`));
        else link.append(mixed('', `Todo sobre ${own}`));
        foot.append(link);
      }
      result.push(foot);
    }
    return result;
  }

  function audioOf({ recording }: GuidedWord, status: HTMLElement): HTMLElement[] {
    return recording ? [pronunciation.createButton({ id: vocabularyItemId(recording.written), written: recording.written }, status)] : [];
  }
  function statusLine(): HTMLElement {
    const status = node('div', 'audio-status');
    status.setAttribute('role', 'status');
    return status;
  }

  /** Over the word, so that its reading and what follows stay in sight; if it does not fit, under it or else at a side. */
  function put(found: Found) {
    const { place } = found;
    // The word can go on in the next line: the part that the pointer is on.
    const line = place.getBoundingClientRect();
    const same = found.squares.map((square) => square.getBoundingClientRect()).filter(({ top }) => Math.abs(top - line.top) < 2);
    const left = Math.min(line.left, ...same.map((bounds) => bounds.left));
    const right = Math.max(line.right, ...same.map((bounds) => bounds.right));
    card.style.maxHeight = '';
    const { offsetWidth: width, offsetHeight: height } = card;
    const above = line.top - gap - edge;
    const below = window.innerHeight - line.bottom - gap - edge;
    const room = document.documentElement.clientWidth - width - edge;
    const move = (x: number, y: number) => {
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
    };
    if (height > above && height > below && height <= window.innerHeight - 2 * edge && (right + gap <= room || left - gap - width >= edge)) {
      const after = right + gap <= room;
      move(after ? right + gap : left - gap - width, Math.max(edge, Math.min(line.top - gap, window.innerHeight - height - edge)));
      bridge = new DOMRect(after ? right : left - gap, line.top, gap, line.height);
      return;
    }
    const over = height <= above || (height > below && above > below);
    card.style.maxHeight = `${Math.max(120, over ? above : below)}px`;
    const start = Math.max(edge, Math.min((left + right - width) / 2, room));
    move(start, over ? Math.max(edge, line.top - gap - height) : line.bottom + gap);
    bridge = new DOMRect(start, over ? line.top - gap : line.bottom, width, gap);
  }

  function show(found: Found) {
    const { word, place } = found;
    if (!word || !canShow || !place.isConnected) return;
    hide();
    // A modal window leaves inert whatever is outside of it.
    const host = place.closest('dialog') ?? document.body;
    if (card.parentElement !== host) host.append(card);
    const status = statusLine();
    const head = node('div', 'word-card-head');
    const written = node('div', 'word-card-written');
    written.append(squaredWord(word.written, { reading: word.reading, split: kanji.split }));
    head.append(written, ...audioOf(word, status));
    card.replaceChildren(head, status, ...contentOf(word, host.dataset.kanji));
    card.showPopover();
    card.scrollTop = 0;
    put(found);
    shown = found;
    light(found);
  }
  function hide() {
    clearTimeout(timer);
    if (shown) {
      hush(card);
      shown = undefined;
      if (canShow && card.matches(':popover-open')) card.hidePopover();
    }
    light(undefined);
  }
  // Escape, or a window that opens, closes it without asking.
  card.addEventListener('toggle', (event) => { if ((event as ToggleEvent).newState === 'closed' && shown && !card.matches(':popover-open')) hide(); });

  /** The window, for a finger: the word in large, which writes itself, and the same under it. */
  function open(found: Found) {
    const { word, place } = found;
    if (!word) return;
    hide();
    pronunciation.stop();
    const status = statusLine();
    const title = node('h2', 'visually-hidden', `${word.written}: ${word.senses[0].meaning}`);
    title.id = 'word-dialog-title';
    const line = node('div', 'word-dialog-reading');
    if (word.reading !== word.written) line.append(japanese('span', 'word-reading', word.reading));
    line.append(...audioOf(word, status));
    body.replaceChildren(title, writtenWord(word.written, kanji.kindOf), line, status, ...contentOf(word, place.closest('dialog')?.dataset.kanji));
    shown = found;
    light(found);
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  }
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    hush(dialog);
    shown = undefined;
    light(undefined);
  });

  function dismiss() {
    hide();
    if (dialog.open) dialog.close();
  }

  /** What the pointer or the keyboard is on now: the card of another word leaves at once, and the new one waits. */
  function follow(found: Found | undefined) {
    if (sameWord(found, shown) || sameWord(found, lit)) return;
    hide();
    light(found);
    if (found?.word) timer = setTimeout(() => show(found), rest);
  }

  // The tooltip of a kanji that opens would be over the card: it goes while the pointer is on its square.
  let titled: { readonly square: HTMLElement; readonly title: string } | undefined;
  function quiet(target: EventTarget | null) {
    const square = target instanceof Element ? target.closest<HTMLElement>('.paper[data-reading] button.paper-square') : null;
    if (square === (titled?.square ?? null)) return;
    if (titled) titled.square.title = titled.title;
    titled = square?.title ? { square, title: square.title } : undefined;
    titled?.square.removeAttribute('title');
  }

  const inCard = (event: Event) => event.target instanceof Node && card.contains(event.target);
  const crossing = ({ clientX, clientY }: PointerEvent) => shown !== undefined && bridge !== undefined
    && clientX >= bridge.left && clientX <= bridge.right && clientY >= bridge.top - 1 && clientY <= bridge.bottom + 1;
  // The pointer has to move: when the page scrolls or a window opens under it, nobody pointed at anything.
  let over: EventTarget | null = null;
  function point(event: PointerEvent) {
    if (event.pointerType === 'touch' || dialog.open || (event.target === over && !shown)) return;
    over = event.target;
    if (event.buttons !== 0 || inCard(event) || crossing(event)) return;
    quiet(event.target);
    follow(find(event.target));
  }
  function leave() {
    over = null;
    quiet(null);
    if (!dialog.open) hide();
  }
  const byKeyboard = () => document.documentElement.dataset.input === 'keyboard';

  /** A finger on a word that does nothing else: the kanji with a window, the links and the rows that open keep their own. */
  function press(target: EventTarget | null) {
    if (lastPointer() !== 'touch' || !(target instanceof Element) || target.closest(pressable)) return;
    const found = find(target);
    if (found) open(found);
  }

  let watching: AbortController | undefined;
  function watch(signal: AbortSignal) {
    const passive = { passive: true, signal };
    const capture = { capture: true, passive: true, signal };
    const elsewhere = (event: Event) => { if (!inCard(event) && !dialog.open) hide(); };
    document.addEventListener('pointermove', point, passive);
    document.documentElement.addEventListener('pointerleave', leave, passive);
    document.addEventListener('pointerdown', elsewhere, capture);
    document.addEventListener('scroll', elsewhere, capture);
    document.addEventListener('click', (event) => press(event.target), passive);
    // The keyboard only reaches the kanji that open.
    document.addEventListener('focusin', (event) => { if (byKeyboard() && !inCard(event) && !dialog.open) follow(find(event.target)); }, passive);
    document.addEventListener('focusout', (event) => { if (byKeyboard()) elsewhere(event); }, passive);
    window.addEventListener('popstate', dismiss, { signal });
  }

  return {
    use(on) {
      if (on === (watching !== undefined)) return;
      watching?.abort();
      watching = on ? new AbortController() : undefined;
      // For style.css: on a touch screen, whether a word can be pressed.
      document.documentElement.toggleAttribute('data-help', on);
      if (watching) watch(watching.signal);
      else {
        leave();
        dismiss();
      }
    },
    start(place, event) {
      if (!watching) return;
      if (event === 'click') press(place);
      else if (event === 'focusin' ? byKeyboard() && document.activeElement === place : place.matches(':hover')) {
        if (event !== 'focusin') quiet(place);
        follow(find(place));
      }
    },
    dismiss,
  };
}
