import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: { browserName: 'chromium', channel: 'chrome', baseURL: 'http://127.0.0.1:4173/80kanjis/', ignoreHTTPSErrors: true },
  webServer: [
    { command: 'npm run preview -- --port 4173 --strictPort --base /80kanjis/', url: 'http://127.0.0.1:4173/80kanjis/', reuseExistingServer: false },
    { command: 'npm run dev', url: 'https://127.0.0.1:5173', ignoreHTTPSErrors: true,
      env: { LOCAL_LOGIN_ENABLED: 'true' }, reuseExistingServer: false },
  ],
});
