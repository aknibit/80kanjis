/** What is on the page is what the files of public/ say: nothing lost, swapped or under another word. */
import { counters, collection, entry, expect, kana, kanjiSentences, modifiers, navigation, sentencesIn, shown, test, verbs, vocabulary } from './site.ts';

const sizes = { counters: counters.entries.length, verbs: verbs.entries.length, modifiers: modifiers.entries.length, vocabulary: vocabulary.entries.length, kana: kana.entries.length };

test('the home page has the 80 kanji, in order, each with its three words', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.study-row')).toHaveCount(collection.kanji.length);
  const rows = await page.locator('.study-row').evaluateAll((all) => all.map((row) => ({
    kanji: row.querySelector('.kanji-focus-trigger')!.textContent,
    words: [...row.querySelectorAll<HTMLElement>('.word-written .paper')].map((paper) => `${paper.dataset.written} ${paper.dataset.reading}`),
    meanings: [...row.querySelectorAll('.study-meaning')].map((meaning) => meaning.textContent),
  })));
  const words = new Map(collection.vocabulary.map((word) => [word.written, word]));
  expect(rows).toEqual(collection.kanji.map(({ character, vocabulary: own }) => ({
    kanji: character, words: own.map((written) => `${written} ${words.get(written)!.reading}`), meanings: own.map((written) => words.get(written)!.meaning),
  })));
});

for (const { id, label } of navigation.sections.filter(({ kind }) => kind !== 'kanji')) {
  test(`${label} opens from its address, whole and without scrolling sideways`, async ({ page }) => {
    await page.goto(`./?section=${id}`);
    await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(sizes[id as keyof typeof sizes]);
    await expect(page.locator(`[data-section="${id}"]`)).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

for (const [section, { entries }] of [['verbs', verbs], ['modifiers', modifiers]] as const) {
  test(`every entry of ${section} opens to its own sentences and recordings`, async ({ page }) => {
    await page.goto(`./?section=${section}`);
    await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(entries.length);
    // The rows fill when they open.
    await page.locator('#study-results summary').evaluateAll((all) => { for (const summary of all) (summary as HTMLElement).click(); });
    const found = await page.locator('#study-results [data-entry-id]').evaluateAll((all) => all.map((row) => [(row as HTMLElement).dataset.entryId, row.querySelector('.lexicon-meaning')!.textContent, row.querySelectorAll('.sentence').length]));
    expect(found).toEqual(entries.map(({ id, meaning, examples = [] }) => [id, meaning, examples.length]));
    expect(await sentencesIn(page.locator('#study-results'))).toEqual(entries.flatMap(({ id, examples = [] }) =>
      examples.map((example, index) => shown(example, `${section}:${id}-${example.form ?? index + 1}.mp3`))));
    // The word that a sentence is there for stands out in it.
    const unmarked = await page.locator('#study-results .sentence').evaluateAll((all) => all.filter((one) => !one.querySelector('.is-marked')).map((one) => one.querySelector('.paper-text')!.textContent));
    expect(unmarked).toEqual([]);
  });
}

test('every counter opens to its forms, with their example and their sentence', async ({ page }) => {
  await page.goto('./?section=counters');
  await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(counters.entries.length);
  await page.locator('#study-results summary').evaluateAll((all) => { for (const summary of all) (summary as HTMLElement).click(); });
  expect(await sentencesIn(page.locator('#study-results'))).toEqual(counters.entries.flatMap(({ id, forms, question }) =>
    [...forms.map((form) => ({ ...form, key: String(form.value) })), { ...question, key: 'q' }].flatMap(({ example, sentence, key }) =>
      [shown(example), shown(sentence, `counters:${id}-${key}.mp3`)])));
});

test('every kanji shows its words and its six sentences', async ({ page }) => {
  test.slow();
  await page.goto(`./?kanji=${collection.kanji[0].character}`);
  const view = page.locator('dialog[open]');
  for (const { character, meanings } of collection.kanji) {
    await expect(view).toHaveAttribute('data-kanji', character);
    await expect(view).toContainText(meanings[0]);
    const sentences = kanjiSentences.entries.find(({ kanji }) => kanji === character)!;
    await expect(view.locator('.sentence')).toHaveCount(6);
    expect(await sentencesIn(view)).toEqual((['simple', 'advanced'] as const).flatMap((group) =>
      sentences[group].map((sentence, index) => shown(sentence, `sentence:${character}:${group}:${index + 1}`))));
    const words = await view.locator('.paper:not(.paper--sentence)[data-written]').evaluateAll((all) => all.map((paper) => (paper as HTMLElement).dataset.written));
    expect(new Set(words)).toEqual(new Set(collection.vocabulary.map(({ written }) => written).filter((written) => written.includes(character))));
    if (character !== collection.kanji.at(-1)!.character) await page.keyboard.press('ArrowRight');
  }
});

test('a hidden meaning shows with the eye, and the row has its note', async ({ page }) => {
  await page.goto('./?section=verbs');
  const row = entry(page, 'verb-demasu');
  await row.locator('summary').click();
  const [meaning] = await row.locator('.sentence-meaning').all();
  await expect(meaning).toHaveAttribute('data-shown', 'false');
  await expect(meaning.locator('.meaning-text')).toHaveCSS('opacity', '0');
  await row.getByRole('button', { name: 'Significado' }).first().click();
  await expect(meaning).toHaveAttribute('data-shown', 'true');
  await expect(meaning.locator('.meaning-text')).toHaveCSS('opacity', '1');
  await expect(row.locator('.entry-note')).toContainText('salir en la televisión');
});
