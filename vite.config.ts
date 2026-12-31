import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { authConfig } from './src/auth/config.ts';
import { secureHtml } from './scripts/security-policy.mjs';
import { ensureLocalHttps } from './scripts/local-https.mjs';

export default defineConfig(async ({ command, mode, isPreview }) => {
  const development = command === 'serve' && !isPreview;
  // The preview too: Safari applies upgrade-insecure-requests also to 127.0.0.1, and over HTTP the build would not load.
  const https = command === 'serve' ? await ensureLocalHttps() : undefined;
  const localLogin = development && loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'LOCAL_LOGIN_').LOCAL_LOGIN_ENABLED === 'true';
  return {
    define: { 'import.meta.env.LOCAL_LOGIN_ENABLED': JSON.stringify(localLogin) },
    server: development ? {
      host: '127.0.0.1', port: 5173, strictPort: true,
      https,
      fs: { deny: ['**/.env', '**/.env.*', '**/*.{crt,pem,key}', '**/.git/**', '**/.local-https/**'] },
    } : undefined,
    preview: { https },
    // Relative URLs support /80kanjis/ on GitHub Pages and other CDN subdirectories.
    base: './',
    build: {
      // Every browser with the CSS that the site uses has modulepreload.
      modulePreload: { polyfill: false },
      // Never as data: URLs, which the content security policy does not allow.
      assetsInlineLimit: 0,
      rollupOptions: {
        input: {
          index: fileURLToPath(new URL('./index.html', import.meta.url)),
          'auth-callback': fileURLToPath(new URL('./auth-callback.html', import.meta.url)),
        },
      },
    },
    plugins: [{
      name: 'static-auth-security-policy',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) { return secureHtml(html, authConfig); },
      },
    }],
  };
});
