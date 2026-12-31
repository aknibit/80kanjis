/** The ways through the site: searching, going from one thing to another and back, and what the browser keeps. */
import { entry, expect, search, test, verbs, vocabulary } from './site.ts';

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);
const results = '.related-results [role=option]';

test('the search goes through the Japanese, and «Ver en…» opens the entry in its section', async ({ page }) => {
  await page.goto('./?section=vocabulary');
  await search(page).fill('comer');
  await page.locator(results).filter({ hasText: '食べます' }).first().click();
  const sentences = page.locator('.related-sheet .sentence');
  await expect(sentences.first()).toBeVisible();
  for (const written of await page.locator('.related-sheet .paper--sentence').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.written!))) expect(written).toContain('食べ');
  await page.getByRole('link', { name: 'Ver en Verbos' }).click();
  await expect(page).toHaveURL(/section=verbs/);
  await expect(entry(page, 'verb-tabemasu').locator('.sentence')).toHaveCount(4);
  await expect(entry(page, 'verb-tabemasu')).toBeInViewport();
});

test('the sentences of a word are its own, also when they write it in kana', async ({ page }) => {
  await page.goto('./?word=vocab-uchi');
  const view = page.locator('dialog.related-view[open]');
  await expect(view.locator('.paper--sentence[data-written^="うち"]').first()).toBeVisible();
  // Socks are not shoes, though one kanji is the same.
  await page.goto('./?word=vocab-kutsu');
  await expect(view.locator('.sentence').first()).toBeVisible();
  await expect(view.locator('.paper--sentence[data-written*="くつした"]')).toHaveCount(0);
});

test('a search in the address works in every section, kana included', async ({ page }) => {
  await page.goto('./?section=kana&q=agua');
  await expect(page.locator(results).first()).toContainText('水');
});

test('a slip is corrected, and what the site does not have is not made up', async ({ page }) => {
  await page.goto('./?section=vocabulary');
  await search(page).fill('terremotp');
  await expect(page.locator(results).first()).toContainText('じしん');
  await search(page).fill('xyzxyz');
  await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(0);
  // The sheet folds away; what it had stays in it, out of sight.
  await expect(page.locator(results).first()).not.toBeInViewport();
  await expect(page.locator('#study-results').locator('xpath=..').getByText('No encontramos resultados.')).toBeVisible();
});

test('everything about a word opens from its entry, and Back closes it', async ({ page }) => {
  await page.goto('./?section=verbs');
  const row = entry(page, 'verb-renshuu-shimasu');
  await row.locator('summary').click();
  await row.getByRole('link', { name: /Ver todo lo relacionado/ }).click();
  const view = page.locator('dialog.related-view[open]');
  await expect(view).toBeVisible();
  expect(params(page.url())).toMatchObject({ section: 'verbs', word: 'verb-renshuu-shimasu' });
  await expect(view.locator('.sentence')).toHaveCount(4);
  await page.goBack();
  await expect(view).toHaveCount(0);
  await expect(row.locator('.sentence').first()).toBeVisible();
});

test('the arrows go from one kanji to the next, and Escape goes back to the page', async ({ page }) => {
  await page.goto('./');
  await page.locator('.study-row').nth(3).locator('.kanji-focus-trigger').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  const { kanji } = params(page.url());
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => params(page.url()).kanji).not.toBe(kanji);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(params(page.url())).toEqual({});
});

test('a kanji of a sentence opens its window', async ({ page }) => {
  await page.goto('./?section=verbs');
  const row = entry(page, 'verb-demasu');
  await row.locator('summary').click();
  await row.locator('.sentence button.paper-square', { hasText: '学' }).first().click();
  await expect(page.locator('dialog[open]')).toHaveAttribute('data-kanji', '学');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('the level filters every section, and the browser keeps it', async ({ page }) => {
  await page.goto('./?section=verbs&difficulty=easy');
  const easy = verbs.entries.filter(({ difficulty }) => difficulty === 'easy').length;
  await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(easy);
  await page.goto('./?section=vocabulary&group=topic-5');
  await expect(page.locator('#study-results [data-entry-id]')).toHaveCount(vocabulary.entries.filter(({ group, difficulty }) => group === 'topic-5' && difficulty === 'easy').length);
});

test('the sections keep what was left in them, and Back and Forward go through them', async ({ page }) => {
  await page.goto('./?section=verbs');
  await entry(page, 'verb-okimasu').locator('summary').click();
  await page.locator('[data-section="counters"]').click();
  await expect(page.locator('.counter-entry').first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/section=verbs/);
  await expect(entry(page, 'verb-okimasu').locator('.sentence')).toHaveCount(4);
  await page.goForward();
  await expect(page.locator('.counter-entry').first()).toBeVisible();
});

test('a flashcard turns over to its meaning', async ({ page }) => {
  await page.goto('./?section=vocabulary&mode=flashcards');
  const card = entry(page, 'vocab-kurowassan');
  await expect(card.locator('.flashcard-front')).toBeVisible();
  await expect(card.locator('.flashcard-back')).toBeHidden();
  await card.getByRole('button', { name: 'Ver significado' }).click();
  await expect(card.locator('.flashcard-back')).toBeVisible();
  await expect(card.locator('.flashcard-back')).toContainText('croissant');
});

test('the vocabulary cards never overlap, at any width', async ({ page, isMobile }) => {
  await page.goto('./?section=vocabulary');
  for (const width of isMobile ? [320, 375, 430] : [1280, 760]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.locator('.lexicon-card').evaluateAll((all) => {
      const bottoms = new Map<number, number>();
      let overlaps = 0;
      for (const { left, right, top, bottom } of all.map((card) => card.getBoundingClientRect())) {
        const column = Math.round(left);
        if (top < (bottoms.get(column) ?? -Infinity) - 1 || right > document.documentElement.clientWidth + 1) overlaps += 1;
        bottoms.set(column, bottom);
      }
      return overlaps;
    })).toBe(0);
  }
});

test('with the help on, a word says what it means where it is', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('80kanjis-help', 'on'));
  await page.goto('./?section=verbs');
  const row = entry(page, 'verb-tsuzukemasu');
  await row.locator('summary').click();
  // さ in テニスを: a word in kana, that opens nothing else.
  const square = row.locator('.sentence').nth(1).locator('.paper-square', { hasText: 'ニ' });
  await square.scrollIntoViewIfNeeded();
  if (isMobile) await square.tap();
  else await square.hover();
  await expect(page.locator(isMobile ? '.word-dialog[open]' : '.word-card')).toContainText('tenis');
});

test('the theme changes and stays', async ({ page }) => {
  await page.goto('./');
  const root = page.locator('html');
  const before = await root.getAttribute('data-theme');
  await page.locator('.header-actions button').first().click();
  await expect(root).not.toHaveAttribute('data-theme', before!);
  const after = await root.getAttribute('data-theme');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', after!);
});
