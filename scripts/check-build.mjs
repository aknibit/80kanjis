import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { checkStorageSources } from './check-storage.mjs';
import { contentSecurityPolicy } from './security-policy.mjs';

const files = (await readdir('dist/assets')).filter((file) => file.endsWith('.js'));
assert.ok(files.length > 0, 'Run npm run build first.');
const script = (await Promise.all(files.map((file) => readFile(`dist/assets/${file}`, 'utf8')))).join('\n');

for (const removed of ['showOpenFilePicker', 'createWritable',
  'difficulties-dialog', 'open-difficulties', 'import-file', 'createElement("select")',
  'show-readings', '__EDITABLE_DIFFICULTIES__']) {
  assert.ok(!script.includes(removed), `Removed capability is still bundled: ${removed}`);
}
assert.ok(script.includes('difficulty-badge'), 'Difficulty badges must remain visible.');
assert.ok(script.includes('word-reading'), 'Vocabulary readings must remain visible.');
assert.ok(!script.includes('una cosa'), 'Study content must load from JSON, not a bundled duplicate.');
assert.equal(await readFile('dist/collection.json', 'utf8'), await readFile('public/collection.json', 'utf8'));
assert.ok(!(await readdir('dist')).includes('difficulties.json'));
// Recursive: the sentence audio is in public/audio/sentences/.
const audioFiles = (await readdir('public/audio', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile()).map((entry) => `${entry.parentPath}/${entry.name}`.slice('public/audio/'.length));
for (const file of audioFiles) {
  assert.deepEqual(await readFile(`dist/audio/${file}`), await readFile(`public/audio/${file}`),
    `Missing or changed audio asset: ${file}`);
}
for (const file of await readdir('public/data')) {
  assert.deepEqual(await readFile(`dist/data/${file}`), await readFile(`public/data/${file}`),
    `Missing or changed dictionary credit/license: ${file}`);
}
for (const file of await readdir('public/content')) {
  assert.deepEqual(await readFile(`dist/content/${file}`), await readFile(`public/content/${file}`),
    `Missing or changed canonical section content: ${file}`);
}
const html = await readFile('dist/index.html', 'utf8');
const publicAuth = JSON.parse(await readFile('src/auth/public-config.json', 'utf8'));
assert.deepEqual(Object.keys(publicAuth).sort(), ['clientId', 'cognitoDomain', 'enabled', 'issuer', 'siteUrl'].sort(),
  'Only the reviewed public authentication fields may be bundled.');
for (const name of ['index.html', 'auth-callback.html']) {
  const page = await readFile('dist/' + name, 'utf8');
  const policy = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?>/)?.[1];
  assert.equal(policy, contentSecurityPolicy(page, publicAuth), name + ' must enforce the exact production CSP, including inline hashes.');
  assert.ok(page.includes('<meta name="referrer" content="no-referrer"'), name + ' must prevent OAuth response referrers.');
  assert.doesNotMatch(page, /unsafe-inline|unsafe-eval|style="/, name + ' must not allow inline handlers or unsafe styles.');
}
assert.ok(!(html.match(/<link rel="modulepreload"[^>]+runtime-/g)?.length), 'The public page must not preload authentication code.');
// Auth has one audited storage adapter. Preference code retains its exact three permitted keys.
await checkStorageSources();
assert.doesNotMatch(script, /indexedDB|document\.cookie/, 'The bundle must not use IndexedDB or application cookies.');
assert.doesNotMatch(script, /GOOGLE_CLIENT_SECRET|FCM_SERVICE_ACCOUNT_JSON|\/admin\/workspaces|AKIA[A-Z0-9]{16}|BEGIN (?:RSA )?PRIVATE KEY/,
  'Backend settings, credentials and control-plane access must never enter the frontend.');
assert.doesNotMatch(script, /127\.0\.0\.1:5173|LOCAL_LOGIN_ENABLED|\.local-https/,
  'Local login overrides and TLS material must not enter the production build.');
assert.ok(!(await readdir('dist', { recursive: true })).some((path) => /(?:\.pem|\.key|\.crt)$|\.local-https/.test(path)),
  'Development certificates and private keys must stay outside dist.');
assert.doesNotMatch(html, /sessionStorage|indexedDB|document\.cookie/, 'The inline theme script must not gain additional storage.');
assert.match(html, /<script>[\s\S]*localStorage\.getItem\('80kanjis-theme'\)[\s\S]*<\/script>[\s\S]*<script type="module"/,
  'index.html must apply the theme in an inline script before the app bundle.');
assert.match(html, /<script\b[^>]*\bsrc="\.\/assets\/index-[^"]+\.js"/);
assert.doesNotMatch(html, /(?:src|href)="\/(?:src|assets)\//,
  'Production HTML must use compiled, relative assets for GitHub project Pages.');
for (const file of ['content/navigation.json', 'collection.json']) {
  assert.ok(html.includes(`<link rel="preload" href="./${file}" as="fetch" crossorigin`),
    `${file} must be requested by the HTML, not after the app bundle runs.`);
}
const assets = await readdir('dist/assets');
const css = (await Promise.all(assets.filter((file) => file.endsWith('.css')).map((file) => readFile(`dist/assets/${file}`, 'utf8')))).join('\n');
assert.doesNotMatch(css, /@import|fonts\.googleapis|fonts\.gstatic/, 'Fonts must be self-hosted, without third-party CSS.');
const fonts = [...css.matchAll(/url\(\.\/([^)]+\.woff2)\)/g)].map((match) => match[1]);
assert.equal(fonts.length, 3, 'Expected DM Sans, Noto Sans JP and Noto Serif JP.');
for (const font of fonts) assert.ok(assets.includes(font), `Missing font: ${font}`);
const preloadedFont = html.match(/<link rel="preload" href="\.\/assets\/([^"]+\.woff2)" as="font" type="font\/woff2" crossorigin/)?.[1];
assert.ok(preloadedFont && fonts.includes(preloadedFont), 'The preloaded font must be the file the stylesheet uses.');
console.log('Static build verified: canonical content and audio, read-only difficulties, restricted preferences and auth storage, public auth configuration, CSP, preloads, and self-hosted fonts.');
