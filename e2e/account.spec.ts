import { test, expect, type Page } from '@playwright/test';

async function observe(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    (window as any).policyViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as any).policyViolations.push(event.violatedDirective);
    });
  });
  return async () => {
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => (window as any).policyViolations)).toEqual([]);
  };
}

test('HTTPS development keeps OAuth on the local origin and never serves the TLS key', async ({ page }) => {
  await page.goto('https://127.0.0.1:5173/?view=account');
  const configuration = await page.evaluate(async () => {
    const { authConfig, callbackUrl, logoutUrl } = await import('/src/auth/config.ts');
    return { enabled: authConfig.enabled, siteUrl: authConfig.siteUrl,
      callback: callbackUrl(authConfig), logout: new URL(logoutUrl(authConfig)).searchParams.get('logout_uri'),
      secure: window.isSecureContext, locks: typeof navigator.locks?.request };
  });
  expect(configuration).toEqual({ enabled: true, siteUrl: 'https://127.0.0.1:5173/',
    callback: 'https://127.0.0.1:5173/auth-callback.html', logout: 'https://127.0.0.1:5173/', secure: true, locks: 'function' });
  const response = await page.request.get('https://127.0.0.1:5173/.local-https/key.pem');
  expect(response.status()).toBe(403);
  expect(await response.text()).not.toContain('PRIVATE KEY');
  await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeEnabled();
  // Stop before Cognito: exercise the browser's real PKCE request without contacting Google.
  let authorization: Record<string, string | boolean | null> | undefined;
  await page.route('https://*.amazoncognito.com/oauth2/authorize?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    authorization = { redirect: params.get('redirect_uri'), response: params.get('response_type'),
      provider: params.get('identity_provider'), scope: params.get('scope'), method: params.get('code_challenge_method'),
      hasChallenge: /^[A-Za-z0-9_-]{43}$/.test(params.get('code_challenge') ?? '') };
    await route.fulfill({ contentType: 'text/html', body: '<p>Local OAuth request intercepted</p>' });
  });
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect.poll(() => authorization).toEqual({ redirect: 'https://127.0.0.1:5173/auth-callback.html',
    response: 'code', provider: 'Google', scope: 'openid email profile', method: 'S256', hasChallenge: true });
});

test('public study stays anonymous, preserves preferences and returns from account to the same context', async ({ page }) => {
  const clean = await observe(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./?section=vocabulary&difficulty=easy&mode=flashcards');
  await expect(page.locator('.flashcard-turn').first()).toBeVisible();
  await page.locator('.flashcard-turn').first().click();
  await expect(page.locator('.flashcard-turn').first()).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#search').fill('clase');
  await page.getByRole('link', { name: 'Acceder o crear una cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Iniciar sesión' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Crear cuenta' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Crear cuenta' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('Tu primer acceso con Google creará tu cuenta');
  await page.getByRole('link', { name: 'Volver al estudio', exact: true }).click();
  await expect(page.locator('#search')).toHaveValue('clase');
  await expect(page.locator('.flashcard-turn').first()).toBeVisible();
  await expect(page.locator('.difficulty-selector [role="combobox"]')).toContainText('Fácil');
  await page.reload();
  await expect(page.locator('.flashcard-turn').first()).toHaveAttribute('aria-pressed', 'false');
  expect(new URL(page.url()).searchParams.get('mode')).toBe('flashcards');
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['80kanjis-difficulty', '80kanjis-flashcards']);
  expect(requests.some((url) => /runtime-[^/]+\.js|cognito|googleusercontent/.test(url))).toBe(false);
  await clean();
});

test('CSP allows the theme, kanji meaning effect, search and keyboard navigation', async ({ page }) => {
  const clean = await observe(page);
  await page.goto('./');
  await expect(page.locator('.study-row')).toHaveCount(80);
  await page.getByRole('button', { name: 'Modo oscuro', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.kanji-detail-trigger').first().click();
  await expect(page.locator('.kanji-focus')).toBeVisible();
  await page.getByRole('button', { name: 'Significado', exact: true }).first().click();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Volver a Kanjis' }).click();
  await page.locator('#search').fill('agua');
  await expect(page.locator('#result-count')).not.toHaveText('80 de 80 kanji');
  await page.locator('#search').press('Enter');
  await expect(page.locator('#search')).toHaveValue('agua');
  await clean();
});

/** How long the slowest stroke under an element takes to write, in ms, also once it is written: 0 when the policy blocked
 * its times. */
const writing = (page: Page, selector: string) => page.locator(selector).first().evaluate((node) =>
  Math.max(0, ...[...node.querySelectorAll('.ink path')].map((line) => parseFloat(getComputedStyle(line).animationDuration) * 1000)));
/** Pressed, it is written again, and slowly. */
async function writesAgain(page: Page, selector: string) {
  const before = await writing(page, selector);
  expect(before).toBeGreaterThan(50);
  await page.locator(selector).first().click();
  await expect.poll(() => writing(page, selector)).toBeGreaterThan(before);
}

test('CSP allows the first paint, the search panel and everything that writes itself', async ({ page, isMobile }) => {
  const clean = await observe(page);
  const images: string[] = [];
  page.on('response', (response) => { if (response.ok() && response.url().endsWith('.svg')) images.push(response.url()); });
  await page.goto('./');
  // The style of index.html, which paints the page before the stylesheet arrives.
  expect(await page.evaluate(() => [...document.styleSheets].some((sheet) => !sheet.href && sheet.cssRules.length === 2))).toBe(true);
  await expect.poll(() => images.filter((url) => /seigaiha|wood-grain/.test(url)).length).toBe(2);
  // Phones have no introduction.
  if (!isMobile) await writesAgain(page, '.intro-square:has(svg)');
  await page.goto('./?kanji=水');
  await expect(page.locator('.kanji-focus .kanji-square mask')).toHaveCount(4);
  expect(await writing(page, '.kanji-focus .kanji-square')).toBeGreaterThan(50);
  await page.goto('./?q=comer');
  const square = '.related-detail .related-star-written .paper-square';
  await expect(page.locator(square + ' svg')).toHaveCount(4);
  await writesAgain(page, square + ':has(svg) >> nth=1');
  await clean();
});

test('sections change without loading the page again, and the account is a page of its own', async ({ page }) => {
  const clean = await observe(page);
  await page.goto('./');
  await expect(page.locator('.study-row')).toHaveCount(80);
  await page.evaluate(() => { (window as any).sameVisit = true; });
  const sameVisit = () => page.evaluate(() => Boolean((window as any).sameVisit));
  await page.locator('#section-nav').getByRole('link', { name: 'Verbos' }).click();
  await expect(page).toHaveTitle('Verbos · 80kanjis');
  await page.locator('#search').fill('comer');
  await page.locator('.related-more').click();
  await expect(page.locator('.related-view')).toBeVisible();
  const study = new URL(page.url());
  expect(study.searchParams.get('word')).toBeTruthy();
  expect(await sameVisit()).toBe(true);
  await page.goto('./?view=account&returnTo=' + encodeURIComponent(study.href));
  await expect(page).toHaveTitle('Tu cuenta · 80kanjis');
  await expect(page.locator('#search, .intro')).toHaveCount(0);
  await expect(page.locator('#section-nav [aria-current]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Volver al estudio', exact: true }).click();
  await expect(page.locator('.related-view')).toBeVisible();
  expect(new URL(page.url()).search).toBe(study.search);
  await page.getByRole('button', { name: 'Volver a la búsqueda' }).click();
  await page.getByRole('link', { name: 'Acceder o crear una cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
  await page.locator('#section-nav').getByRole('link', { name: 'Kanjis' }).click();
  await expect(page.locator('.study-row')).toHaveCount(80);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
  await clean();
});

test.describe('touch layouts', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const width of [320, 375, 390, 430, 768, 1000]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(width + 'px ' + colorScheme + ' has accessible account controls without overflow', async ({ page }, info) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme });
        await page.goto('./?view=account');
        await expect(page.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const layout = await page.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
          return { width: innerWidth, scroll: document.documentElement.scrollWidth,
            brand: box('.brand'), actions: box('.header-actions'), account: box('.account-link'),
            tabs: [...document.querySelectorAll('.account-tab')].map((node) => node.getBoundingClientRect().height) };
        });
        expect(layout.scroll).toBeLessThanOrEqual(layout.width);
        expect(layout.brand.right).toBeLessThanOrEqual(layout.actions.left);
        expect(layout.account.height).toBeGreaterThanOrEqual(44);
        expect(layout.tabs.every((height) => height >= 44)).toBe(true);
        if (width <= 600) expect(layout.account.top).toBeGreaterThanOrEqual(layout.brand.bottom);
        await page.getByRole('tab', { name: 'Crear cuenta' }).tap();
        await expect(page.getByRole('tabpanel')).toContainText('creará tu cuenta');
        await page.screenshot({ path: info.outputPath('account.png') });
      });
    }
  }
});

test('callback removes OAuth data from the address and never displays provider error details', async ({ page }) => {
  const clean = await observe(page);
  await page.goto('./auth-callback.html?code=private-code&state=invalid&error_description=private-details#private-token');
  await expect(page.locator('#callback-status')).toContainText(/todavía no está disponible|No se pudo comprobar/);
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('body')).not.toContainText('private-');
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]);
  await clean();
});

test('public study still works when browser storage is denied', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, {
      get() { throw new DOMException('Denied', 'SecurityError'); },
    });
  });
  await page.goto('./');
  await expect(page.locator('.study-row')).toHaveCount(80);
  await page.getByRole('link', { name: 'Acceder o crear una cuenta' }).click();
  await expect(page.getByRole('link', { name: 'Volver al estudio', exact: true })).toBeVisible();
});

test('profile renders untrusted values as text, has image fallback and exposes logout to assistive technology', async ({ page }) => {
  // Exercise the real DOM renderer through Vite's source modules; there is no production test hook.
  await page.goto('https://127.0.0.1:5173/?view=account');
  // Let the enabled development runtime finish its initial anonymous render first.
  await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeEnabled();
  await page.evaluate(async () => {
    const { renderAccountPage } = await import('/src/account-ui.ts');
    renderAccountPage(document.querySelector('#account-page')!, {
      status: 'authenticated', profile: { subject: 'fixture', name: '<img src=x onerror=alert(1)>',
        email: 'person@example.test', picture: 'javascript:alert(1)' },
    }, { signIn() {}, signOut() { document.title = 'Signed out'; }, retry() {}, back: './', available: true });
  });
  await expect(page.locator('.account-details h2')).toHaveText('<img src=x onerror=alert(1)>');
  await expect(page.locator('.account-picture, .account-details img')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2 })).toHaveAccessibleName('<img src=x onerror=alert(1)>');
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Signed out');
  await page.route('https://lh3.googleusercontent.com/**', (route) => route.abort());
  await page.evaluate(async () => {
    const { renderAccountPage } = await import('/src/account-ui.ts');
    renderAccountPage(document.querySelector('#account-page')!, {
      status: 'authenticated', profile: { subject: 'fixture', name: 'Ana García',
        email: 'Correo no disponible', picture: 'https://lh3.googleusercontent.com/missing' },
    }, { signIn() {}, signOut() {}, retry() {}, back: './', available: true });
  });
  await expect(page.locator('.account-picture')).toHaveCount(0);
  await expect(page.locator('.account-avatar')).toHaveText('AG');
  await expect(page.locator('.account-email')).toHaveText('Correo no disponible');
});
