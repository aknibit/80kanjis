import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs support /80kanjis/ on GitHub Pages and other CDN subdirectories.
  base: './',
  // Every browser with the CSS that the site uses has modulepreload.
  build: { modulePreload: { polyfill: false } },
});
