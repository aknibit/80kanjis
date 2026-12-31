import { defineConfig, devices } from '@playwright/test';

/** The built site, as it is published: under a subdirectory. Safari counts as much as Chrome, on a phone too.
 * It runs on your computer, before a pull request, and not on GitHub, where it would download the browsers each time. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173/80kanjis/', trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort --base /80kanjis/', url: 'http://127.0.0.1:4173/80kanjis/' },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
    { name: 'safari', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
});
