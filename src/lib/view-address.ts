/**
 * The full-screen views in the address, from the bottom up: `?word=…&kanji=…` is a kanji opened from a word, and
 * `?kanji=…&word=…`, a word opened from a kanji. Each has one parameter, so each is there once at most.
 */
export type ViewName = 'kanji' | 'word';

export function viewsIn(address: URL): ViewName[] {
  return [...new Set(address.searchParams.keys())].filter((name) => name === 'kanji' || name === 'word');
}

/** The view that this one was opened from, which is where it goes back to; without one, it is the page. */
export function viewUnder(address: URL, name: ViewName): ViewName | undefined {
  const views = viewsIn(address);
  return views[views.indexOf(name) - 1];
}

/** The same address with this view over the other, or without it. */
export function withView(address: URL, name: ViewName, id: string | null): URL {
  const next = new URL(address);
  next.searchParams.delete(name);
  if (id !== null) next.searchParams.append(name, id);
  return next;
}
