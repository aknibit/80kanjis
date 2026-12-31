/** The recordings play. That they say what is written is for scripts/listen-audio.py, which listens to them. */
import { readdirSync } from 'node:fs';
import { entry, expect, test } from './site.ts';

test('a sentence plays, another one stops it, and folding its row stops it too', async ({ page }) => {
  const played: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('.mp3')) played.push(new URL(request.url()).pathname.split('/audio/')[1]); });
  await page.goto('./?section=verbs');
  const row = entry(page, 'verb-demasu');
  await row.locator('summary').click();
  const buttons = row.locator('.audio-button');
  await buttons.nth(0).click();
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => played).toContain('verbs/verb-demasu-present-affirmative.mp3');
  await buttons.nth(1).click();
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await row.locator('summary').click();
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'false');
  expect(await page.locator('.audio-status').allTextContents()).not.toContain('No se pudo reproducir');
});

test('a recording plays to its end, and its button goes back to the start', async ({ page }) => {
  await page.goto('./');
  const button = page.locator('.study-row').first().locator('.audio-button').first();
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toHaveAttribute('aria-pressed', 'false', { timeout: 8000 });
  await expect(page.locator('#audio-status')).toHaveText('');
});

test('every recording can be decoded, is not silent and lasts what a sentence lasts', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The files are the same in every browser.');
  test.slow();
  const files = ['words', 'sentences', 'counters', 'verbs', 'modifiers'].flatMap((directory) =>
    readdirSync(new URL(`../public/audio/${directory}/`, import.meta.url)).filter((file) => file.endsWith('.mp3')).map((file) => `audio/${directory}/${file}`));
  await page.goto('./');
  const wrong = await page.evaluate(async (all) => {
    const context = new OfflineAudioContext(1, 1, 24000);
    const problems: string[] = [];
    const next = all.values();
    await Promise.all(Array.from({ length: 12 }, async () => {
      for (const file of next) {
        try {
          const sound = await context.decodeAudioData(await (await fetch(new URL(file, document.baseURI))).arrayBuffer());
          const loudest = sound.getChannelData(0).reduce((most, value) => Math.max(most, Math.abs(value)), 0);
          if (sound.duration < .4 || sound.duration > 9 || loudest < .3) problems.push(`${file}: ${sound.duration.toFixed(1)} s, ${loudest.toFixed(2)}`);
        } catch (error) { problems.push(`${file}: ${error}`); }
      }
    }));
    return problems;
  }, files);
  expect(files.length).toBeGreaterThan(1600);
  expect(wrong).toEqual([]);
});
