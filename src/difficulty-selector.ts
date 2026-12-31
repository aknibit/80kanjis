/**
 * The difficulty filter shared by every section: one drop-down (drop-down.ts) at the right of the search box, as tall as it
 * (search-bar.ts), instead of a row per section, with each option in the tint of its level.
 * The choice is kept in the browser (`80kanjis-difficulty`) and in the address (`?difficulty=`). An address that names
 * a level wins and is kept too, so a shared link opens at its level and the next section follows it. It lives in the
 * search bar for the whole visit: each section with difficulties connects to it while it shows, reports its counts and
 * redraws when the choice changes; Kana hides it.
 * Under its options, «Mostrar ayudas» turns on the card of the words (word-card.ts). It is off until someone wants it, and
 * the browser keeps it (`80kanjis-help`); like the theme, it is not in the address.
 * Keep the storage keys in sync with scripts/check-build.mjs and AGENTS.md.
 */
import { createDropDown } from './drop-down.ts';
import { difficultyIcon } from './lib/difficulty.ts';
import { initialRowDifficultyFilter, parseRowDifficultyFilter, rowDifficultyFilters, type RowDifficultyFilter } from './lib/row-difficulty.ts';
import type { Difficulty } from './types.ts';

type DifficultyChoice = RowDifficultyFilter;

export interface DifficultySelector {
  /** The drop-down, for the search bar. */
  readonly element: HTMLElement;
  /** The current choice. */
  readonly value: DifficultyChoice;
  /** The level that filters what shows: none with Todas or Sin completar, nor where there is no drop-down to see it (Kana). */
  readonly level: Difficulty | null;
  /** Whether the words explain themselves when someone points at them. */
  readonly help: boolean;
  /** Follow the choice from a section while it shows; `describedBy` is the id of an optional hint. */
  connect(onChange: () => void, describedBy?: string): void;
  disconnect(): void;
  /**
   * What each choice would show on this page. A choice without a count is hidden; if it was selected, Todas takes its
   * place without calling `onChange`, since the page is already drawing: read `value` after this call.
   */
  showCounts(counts: Partial<Record<DifficultyChoice, number>>): void;
  /** Select a choice, as picking it would (the empty state's «Ver todo»). */
  select(choice: DifficultyChoice): void;
  /**
   * Follow the address, when a section shows or after going back or forward, without calling `onChange`. An address
   * without a level gets the current one.
   */
  followUrl(): void;
}

function savedChoice(): string | null {
  try {
    return localStorage.getItem('80kanjis-difficulty');
  } catch {
    return null;
  }
}

function saveChoice(choice: DifficultyChoice) {
  try {
    if (choice === 'all') localStorage.removeItem('80kanjis-difficulty');
    else localStorage.setItem('80kanjis-difficulty', choice);
  } catch {
    // Blocked storage (private mode): the choice still travels in the address while the page stays open.
  }
}

const urlChoice = () => new URL(window.location.href).searchParams.get('difficulty');
// The dots of each level, as on the cards: Todas shows one of each colour (in CSS), and Sin completar the faded ones of
// an unmarked entry.
const icon = (choice: DifficultyChoice) => difficultyIcon(choice === 'all' ? 'hard' : choice === 'unrated' ? null : choice);

function savedHelp(): boolean {
  try {
    return localStorage.getItem('80kanjis-help') === 'on';
  } catch {
    return false;
  }
}

function saveHelp(on: boolean) {
  try {
    if (on) localStorage.setItem('80kanjis-help', 'on');
    else localStorage.removeItem('80kanjis-help');
  } catch {
    // Blocked storage (private mode): it lasts as long as the page stays open.
  }
}

/** «Mostrar ayudas», a box to tick. */
function createHelpToggle(onHelp: (on: boolean) => void) {
  const label = document.createElement('label');
  label.className = 'help-toggle';
  label.title = 'Explica cada palabra al dejar el puntero sobre ella o, en una pantalla táctil, al pulsarla';
  const box = document.createElement('input');
  box.type = 'checkbox';
  // Firefox would tick it again on a reload, whatever the browser keeps.
  box.autocomplete = 'off';
  box.checked = savedHelp();
  box.addEventListener('change', () => {
    saveHelp(box.checked);
    onHelp(box.checked);
  });
  label.append(box, 'Mostrar ayudas');
  return { element: label, control: box };
}

/** `onHelp` runs when someone ticks «Mostrar ayudas» or clears it. */
export function setupDifficultySelector(onHelp: (on: boolean) => void): DifficultySelector {
  let value = initialRowDifficultyFilter(urlChoice(), savedChoice());
  // An address with a level becomes the choice for the next sections too.
  if (urlChoice() === value) saveChoice(value);
  let listener: (() => void) | undefined;
  const help = createHelpToggle(onHelp);
  const menu = createDropDown<DifficultyChoice>({ name: 'difficulty', label: 'Dificultad', choices: rowDifficultyFilters, value, icon, onPick: (choice) => select(choice), foot: help });
  // Only the kanji page can have it, and says so with its counts.
  menu.element.querySelector<HTMLElement>('[data-choice="unrated"]')!.hidden = true;

  function writeUrl() {
    const url = new URL(window.location.href);
    if (value !== 'all') url.searchParams.set('difficulty', value); else url.searchParams.delete('difficulty');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }
  // `quiet` when the page is already drawing and reads the new value itself.
  function select(choice: DifficultyChoice, quiet = false) {
    if (choice === value) return;
    value = choice;
    saveChoice(value);
    menu.show(value);
    writeUrl();
    if (!quiet) listener?.();
  }

  return {
    element: menu.element,
    get value() { return value; },
    get level() { return listener === undefined || value === 'all' || value === 'unrated' ? null : value; },
    get help() { return help.control.checked; },
    connect(onChange, describedBy) {
      listener = onChange;
      if (describedBy) menu.trigger.setAttribute('aria-describedby', describedBy);
      else menu.trigger.removeAttribute('aria-describedby');
    },
    disconnect() {
      listener = undefined;
      menu.close();
    },
    showCounts(counts) {
      menu.showCounts(counts);
      if (counts[value] === undefined) select('all', true);
    },
    select: (choice) => select(choice),
    followUrl() {
      const choice = parseRowDifficultyFilter(urlChoice());
      if (choice === urlChoice()) select(choice, true);
      else writeUrl();
    },
  };
}
