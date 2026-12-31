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
for (const file of await readdir('public/strokes')) {
  assert.deepEqual(await readFile(`dist/strokes/${file}`), await readFile(`public/strokes/${file}`),
    `Missing or changed kanji strokes: ${file}`);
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
// The development server has no policy, so nothing shows there: the browser drops these styles only once it is built.
assert.doesNotMatch(script, /\sstyle=|["'`]style["'`]|[{,]style:/, 'The CSP drops inline styles: use element.style.setProperty() instead of a style attribute.');
assert.ok(!(html.match(/<link rel="modulepreload"[^>]+runtime-/g)?.length), 'The public page must not preload authentication code.');
// Auth has one audited storage adapter. Preference code retains its exact four permitted keys.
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
// What the search finds in the rest of the site comes when the box takes the focus, not when the site opens (AGENTS.md).
const entryScript = html.match(/<script\b[^>]*\bsrc="\.\/assets\/(index-[^"]+\.js)"/)[1];
assert.ok(script.includes('related-sheet') && !(await readFile(`dist/assets/${entryScript}`, 'utf8')).includes('related-sheet'),
  'The sheet of the search must stay in a file of its own.');
// So does the card of a word, for whoever ticks «Mostrar ayudas».
assert.ok(script.includes('word-card-senses') && !(await readFile(`dist/assets/${entryScript}`, 'utf8')).includes('word-card-senses'),
  'The card of a word must stay in a file of its own.');
// Nor does what the home page has no use for: the other sections and the rules of the content, which npm run check:content
// already applied to the same files.
assert.ok(script.includes('counter-table') && !(await readFile(`dist/assets/${entryScript}`, 'utf8')).includes('counter-table'),
  'The sections must stay in a file of their own.');
assert.ok(!script.includes('Hay campos de contenido desconocidos'), 'The validation of the content must stay out of the bundle.');
assert.doesNotMatch(html, /(?:src|href)="\/(?:src|assets)\//,
  'Production HTML must use compiled, relative assets for GitHub project Pages.');
for (const file of ['content/navigation.json', 'collection.json']) {
  assert.ok(html.includes(`<link rel="preload" href="./${file}" as="fetch" crossorigin`),
    `${file} must be requested by the HTML, not after the app bundle runs.`);
}
const assets = await readdir('dist/assets');
const css = (await Promise.all(assets.filter((file) => file.endsWith('.css')).map((file) => readFile(`dist/assets/${file}`, 'utf8')))).join('\n');
assert.doesNotMatch(css, /@import|fonts\.googleapis|fonts\.gstatic/, 'Fonts must be self-hosted, without third-party CSS.');
// index.html paints the page's colour before the stylesheet arrives, so that opening the site never flashes white.
const pageColors = [...css.matchAll(/--page:\s*(#[0-9a-f]{3,8})/g)].map((match) => match[1]);
assert.equal(pageColors.length, 2, 'Expected the light and dark --page colors.');
const earlyStyle = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
for (const color of pageColors) assert.ok(earlyStyle.includes(`background: ${color}`), `The inline style of index.html must use --page: ${color}.`);
const fonts = [...css.matchAll(/url\(\.\/([^)]+\.woff2)\)/g)].map((match) => match[1]);
assert.equal(fonts.length, 3, 'Expected DM Sans, Noto Sans JP and Noto Serif JP.');
for (const font of fonts) assert.ok(assets.includes(font), `Missing font: ${font}`);
const preloadedFont = html.match(/<link rel="preload" href="\.\/assets\/([^"]+\.woff2)" as="font" type="font\/woff2" crossorigin/)?.[1];
assert.ok(preloadedFont && fonts.includes(preloadedFont), 'The preloaded font must be the file the stylesheet uses.');
console.log('Static build verified: canonical content and audio, visible readings, read-only difficulties, restricted preferences and auth storage, public auth configuration, CSP, preloads, and self-hosted fonts.');
