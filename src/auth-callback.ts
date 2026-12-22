import { authConfig } from './auth/config.ts';
import { authMessages, failureReason } from './auth/policy.ts';
import './style.css';

// Remove the one-time authorization response before loading the protocol code or making further requests.
const originalUrl = window.location.href;
window.history.replaceState(null, '', window.location.pathname);
try {
  const theme = localStorage.getItem('80kanjis-theme');
  document.documentElement.dataset.theme = theme === 'light' || theme === 'dark'
    ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
} catch { document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }

async function complete() {
  const { createBrowserAuth } = await import('./auth/runtime.ts');
  const auth = createBrowserAuth(authConfig);
  try { window.location.replace(await auth.complete(originalUrl)); }
  finally { auth.dispose(); }
}
void complete().catch((error: unknown) => {
  document.querySelector<HTMLElement>('#callback-status')!.textContent = authMessages[failureReason(error)];
});
