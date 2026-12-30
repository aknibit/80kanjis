/**
 * The full-screen views, the one of a kanji (kanji-ui.ts) and the one of a word (search-related.ts), one over the other
 * as they were opened. The address has them in that order (lib/view-address.ts), and opening one adds an entry to the
 * history, so what is under a view is always where its button, Escape and the browser's Back go, and what «Volver a…»
 * says. Only the arrows of a view change what it shows without adding anything. The tile of the bar goes back through all
 * of them at once, to the page. There is one dialog of each: from a word
 * to a kanji and from there to another word, the first dialog comes to the front with the other word, and going back
 * finds the kanji over the first word again. From a kanji to another, the same dialog shows both, and the entries of the
 * history remember what the address cannot: which one it was, and how far down.
 *
 * The window of a kanji is not in the address, but a view can be opened from it and goes back to it: the entries of the
 * history remember which kanji it had.
 */
import { viewsIn, viewUnder, withView, type ViewName } from './lib/view-address.ts';
import type { ViewBar } from './view-bar.ts';

/** What is kept with an entry of the history. Without it, the site opened there or a link went there. */
interface EntryState {
  /** A view added it, and going back closes that view. How many there are, this one included, back to where the first opened. */
  readonly depth?: number;
  /** The first view and what it showed when another opened over it, for the tile, which goes past it. */
  readonly first?: FirstView;
  /** What it was opened from, when it is not in the address: the kanji of a window, or what the same view showed. */
  readonly from?: string;
  /** The kanji of the window that was open here when a view opened over it. */
  readonly window?: string;
  /** Where the view that was on top here had scrolled to when another opened. */
  readonly scroll?: number;
}

type FirstView = readonly [name: ViewName, id: string];

export interface StackedView {
  readonly dialog: HTMLDialogElement;
  readonly bar: ViewBar;
  /** How to draw what has this id, once the dialog is open; nothing if there is no such thing. */
  find(id: string): (() => void) | undefined;
  /** What it shows, for the title of the page and for the way back to it: 水, 食べます. */
  name(): string;
  /** Closed over the page: give the focus back, to what opened it or somewhere better. `id`, if it showed others since. */
  returnFocus(opener: HTMLElement | null, id?: string): void;
  /** Closed: stop what plays. */
  closed(): void;
}

/** The window of a kanji. */
export interface StackedWindow {
  readonly dialog: HTMLDialogElement;
  /** Open it on this kanji, or close it. */
  follow(character: string | undefined): void;
}

/** What the views open over: its title, and how to say it after «Volver a». */
interface Page {
  title(): string;
  place(): string;
}

interface Layer extends StackedView {
  /** What it shows, while it is open. */
  id?: string;
  opener: HTMLElement | null;
}

const layers = new Map<ViewName, Layer>();
let kanjiWindow: StackedWindow | undefined;
let page: Page = { title: () => document.title, place: () => '' };
const here = () => new URL(window.location.href);
const entry = () => (history.state ?? {}) as EntryState;

export function stackOver(next: Page): void { page = next; }
export function stackWindow(next: StackedWindow): void { kanjiWindow = next; }

/** The dialogs of this file in the order that the browser has them. */
let order: readonly HTMLDialogElement[] = [];
export const inFront = () => order.filter((dialog) => dialog.open).at(-1);
/** Open a dialog, or bring it over the rest: the browser puts each one over those that were open before it. */
export function toFront(dialog: HTMLDialogElement): void {
  if (inFront() === dialog) return;
  const { scrollTop } = dialog;
  // Its «close» event comes later, when it is open again.
  if (dialog.open) dialog.close();
  dialog.showModal();
  dialog.scrollTop = scrollTop;
  order = [...order.filter((other) => other !== dialog), dialog];
}

/** Of two ways to write it, the first one. */
const nameOf = (layer: Layer) => layer.name().replace(/／.+/u, '');

let goingBack = false;
/** The view goes when the entry before arrives (`followViews`): closed now, the page would show for a moment. */
function goBack(steps = 1): void {
  if (goingBack) return;
  goingBack = true;
  history.go(-steps);
}

/** The first view, while the tile goes to the page. */
let toPage: FirstView | undefined;
function firstView(): FirstView {
  const [name] = viewsIn(here());
  return entry().first ?? [name, here().searchParams.get(name)!];
}
function goToPage(): void {
  if (goingBack) return;
  toPage = firstView();
  const { depth } = entry();
  if (depth) goBack(depth);
  else followViews();
}

function present(layer: Layer, id: string): boolean {
  const draw = layer.find(id);
  if (!draw) return false;
  layer.id = id;
  if (!layer.dialog.open) toFront(layer.dialog);
  draw();
  return true;
}

/** The last view of the address over the rest, with the title of the page and where it goes back to. */
function settle(): void {
  // The code of the last one can still be on its way.
  const name = viewsIn(here()).filter((view) => layers.get(view)?.dialog.open).at(-1);
  if (!name) {
    document.title = page.title();
    return;
  }
  const layer = layers.get(name)!;
  toFront(layer.dialog);
  document.title = `${layer.name()} · 80kanjis`;
  const { back, paintBack, paintHome } = layer.bar;
  const { from } = entry();
  const under = viewUnder(here(), name);
  if (from) paintBack(from, true);
  // Until the one under it arrives, only «Volver».
  else if (under) paintBack(layers.get(under)?.id === undefined ? '' : nameOf(layers.get(under)!), true);
  else paintBack(page.place());
  paintHome(page.place());
  if (!layer.dialog.contains(document.activeElement)) back.focus({ preventScroll: true });
}

/** Open, change or close the views as the address says. */
export function followViews(): void {
  goingBack = false;
  const first = toPage;
  toPage = undefined;
  // The first one can be from a link, in the address of the page. No window of a kanji opens there either.
  if (first) history.replaceState(null, '', viewsIn(here()).reduce((address, name) => withView(address, name, null), here()));
  const covering = inFront() === kanjiWindow?.dialog;
  for (const name of viewsIn(here())) {
    const layer = layers.get(name);
    const id = here().searchParams.get(name)!;
    if (!layer || (layer.id === id && layer.dialog.open)) continue;
    if (!present(layer, id)) {
      history.replaceState(history.state, '', withView(here(), name, null));
      continue;
    }
    const { scroll } = entry();
    // Its sentences are drawn a moment later, before the next frame.
    if (scroll && viewsIn(here()).at(-1) === name) requestAnimationFrame(() => { layer.dialog.scrollTop = scroll; });
  }
  const left = [...layers].filter(([name, { id }]) => id !== undefined && !here().searchParams.has(name)).map(([, layer]) => layer);
  for (const layer of left) {
    layer.id = undefined;
    layer.dialog.close();
  }
  settle();
  for (const layer of left) {
    // From the tile, only the first one, as when going back through all of them.
    if (viewsIn(here()).length === 0 && (!first || layer === layers.get(first[0]))) layer.returnFocus(layer.opener, first?.[1]);
    layer.opener = null;
    layer.closed();
  }
  // A view that took long to load does not cover the window opened meanwhile.
  if (covering && kanjiWindow!.dialog.open) toFront(kanjiWindow!.dialog);
}
/** After going back or forward: the window of a kanji that this entry was left with, or none. */
export function followWindow(): void { kanjiWindow?.follow(entry().window); }
/** Closed by hand, going back to this entry does not open it again. */
export function forgetWindow(): void {
  if (entry().window) history.replaceState({ ...entry(), window: undefined }, '');
}

/** Close the views without touching the address, because their section leaves the page. */
export function dismissViews(): void {
  for (const layer of layers.values()) {
    if (layer.id === undefined) continue;
    layer.id = undefined;
    layer.opener = null;
    layer.dialog.close();
    layer.closed();
  }
}

export function stackView(name: ViewName, view: StackedView) {
  const layer: Layer = { ...view, opener: null };
  layers.set(name, layer);
  const { dialog, bar: { back, home } } = view;
  back.addEventListener('click', () => (entry().depth ? goBack() : dialog.close()));
  home.addEventListener('click', goToPage);
  // Escape. The browser does not always let it wait.
  dialog.addEventListener('cancel', (event) => {
    if (!entry().depth) return;
    event.preventDefault();
    goBack();
  });
  dialog.addEventListener('close', () => {
    // Brought to the front, or closed because the address had changed.
    if (dialog.open || layer.id === undefined) return;
    if (entry().depth) {
      goBack();
      return;
    }
    history.replaceState(history.state, '', withView(here(), name, null));
    followViews();
  });

  return {
    /** With its arrows, from one thing to another: it still goes back to where it was opened from. */
    move(id: string): boolean {
      if (!present(layer, id)) return false;
      history.replaceState(history.state, '', withView(here(), name, id));
      settle();
      return true;
    },
    /** Open it over whatever there is, also over itself. `opener` gets the focus back once nothing is left over the page. */
    open(id: string, opener: HTMLElement | null): void {
      const window = kanjiWindow && inFront() === kanjiWindow.dialog ? kanjiWindow.dialog.dataset.kanji : undefined;
      const last = viewsIn(here()).at(-1);
      const itself = !window && last === name && dialog.open;
      if (!itself || layer.id !== id) {
        const from = window ?? (itself ? nameOf(layer) : undefined);
        const scroll = last && layers.get(last)?.dialog.scrollTop;
        const { depth = 0 } = entry();
        const first = last && firstView();
        const closed = layer.id === undefined;
        if (!present(layer, id)) return;
        if (closed) layer.opener = opener;
        if (last || window) history.replaceState({ ...entry(), window, scroll } satisfies EntryState, '');
        // The page does not move under the views, and closing them can take it to the row of the last kanji, where the
        // browser would not leave it. A reload still restores its own (see pagehide in main.ts).
        history.scrollRestoration = 'manual';
        history.pushState({ depth: depth + 1, first, from } satisfies EntryState, '', withView(here(), name, id));
        settle();
      }
      back.focus({ preventScroll: true });
    },
  };
}
