/**
 * Light/dark toggle. The inline script in index.html applies the saved or system theme
 * before the first paint; keep its storage key and values in sync with this module.
 * The header has its button, and so do the full-screen views, which cover it (view-bar.ts); all of them say the same.
 * With the shared difficulty (difficulty-selector.ts), it is the only thing this site stores in the browser (see AGENTS.md).
 */
type Theme = 'light' | 'dark';

const moonIcon = '<svg class="theme-icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z"/></svg>';
const sunIcon = '<svg class="theme-icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/></svg>';

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const buttons: HTMLButtonElement[] = [];

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem('80kanjis-theme');
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return systemDark.matches ? 'dark' : 'light';
}

function paint(button: HTMLButtonElement) {
  const dark = document.documentElement.dataset.theme === 'dark';
  button.setAttribute('aria-pressed', String(dark));
  button.title = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  buttons.forEach(paint);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
}

function toggle() {
  const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  // Picking the system theme clears the override, so the page follows the system again.
  try {
    if (next === systemTheme()) localStorage.removeItem('80kanjis-theme');
    else localStorage.setItem('80kanjis-theme', next);
  } catch {
    // Blocked storage (private mode): the choice lasts until the page changes.
  }
  apply(next);
}

export function createThemeButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-button';
  button.setAttribute('aria-label', 'Modo oscuro');
  button.innerHTML = moonIcon + sunIcon;
  button.addEventListener('click', toggle);
  buttons.push(button);
  paint(button);
  return button;
}

/** Once the styles are there, which say the color of the browser's own bar. */
export function setupTheme() {
  apply(savedTheme() ?? systemTheme());
  systemDark.addEventListener('change', () => {
    if (!savedTheme()) apply(systemTheme());
  });
}
