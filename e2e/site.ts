/** What the tests share: the published content, and a page that fails the test if the site throws. */
import { readFileSync } from 'node:fs';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { CounterDocument, KanaDocument, KanjiSentencesDocument, LexiconDocument, NavigationDocument } from '../src/content-types.ts';
import type { CollectionDocument } from '../src/types.ts';

const read = <T>(file: string) => JSON.parse(readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8')) as T;
export const collection = read<CollectionDocument>('collection.json');
export const navigation = read<NavigationDocument>('content/navigation.json');
export const kanjiSentences = read<KanjiSentencesDocument>('content/kanji-sentences.json');
export const counters = read<CounterDocument>('content/counters.json');
export const verbs = read<LexiconDocument>('content/verbs.json');
export const modifiers = read<LexiconDocument>('content/modifiers.json');
export const vocabulary = read<LexiconDocument>('content/vocabulary.json');
export const kana = read<KanaDocument>('content/kana.json');

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await use(page);
    expect(errors, 'errors of the page').toEqual([]);
  },
});
export { expect };

export const search = (page: Page) => page.locator('#search');
export const entry = (page: Page, id: string) => page.locator(`#study-results [data-entry-id="${id}"]`);

/** What each sentence of a place says: its squares, its reading, its hidden meaning, its level and its recording. */
export function sentencesIn(place: Locator) {
  return place.locator('.sentence').evaluateAll((all) => all.map((one) => ({
    squares: [...one.querySelectorAll('.paper-square')].map((square) => square.textContent).join(''),
    reading: one.querySelector('.sentence-reading')!.textContent,
    meaning: one.querySelector('.meaning-text')?.textContent ?? one.querySelector('.sentence-meaning')!.textContent,
    difficulty: one.querySelector<HTMLElement>('.sentence-difficulty')?.dataset.difficulty,
    audio: one.querySelector<HTMLElement>('.audio-button')?.dataset.audioItemId,
  })));
}
export const shown = ({ written, reading, meaning, difficulty }: { written: string; reading: string; meaning: string; difficulty?: string }, audio?: string) =>
  ({ squares: written.replaceAll(' ', ''), reading, meaning, difficulty, audio });
