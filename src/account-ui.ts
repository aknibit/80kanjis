import { authConfig, type AuthConfig } from './auth/config.ts';
import { authMessages, safePicture, safeReturnTo, type AuthFailure } from './auth/policy.ts';
import { hasStoredSession } from './auth/storage.ts';
import type { AuthRuntime, AuthState } from './auth/runtime.ts';

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export interface AccountActions {
  signIn: () => void;
  signOut: () => void;
  retry: () => void;
  back: string;
  available: boolean;
}

export function renderAccountPage(host: HTMLElement, state: AuthState, actions: AccountActions): void {
  const intro = node('section', 'intro account-intro');
  const title = node('h1', '', 'Tu cuenta');
  title.id = 'account-title';
  intro.setAttribute('aria-labelledby', title.id);
  intro.append(title, node('p', 'intro-description', 'Un espacio para tu identidad. El estudio sigue abierto para todos.'));
  const card = node('section', 'account-card');
  card.setAttribute('aria-label', 'Acceso y perfil');
  const status = node('p', 'account-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  if (state.reason) status.textContent = authMessages[state.reason];
  if (state.status === 'checking' || state.status === 'working') {
    status.textContent = state.status === 'checking' ? 'Comprobando la sesión…' : 'Un momento…';
    card.setAttribute('aria-busy', 'true');
    card.append(status);
  } else if (state.status === 'authenticated' && state.profile) {
    const profile = state.profile;
    const identity = node('div', 'account-identity');
    const avatar = node('div', 'account-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();
    avatar.textContent = initials || 'G';
    const pictureUrl = safePicture(profile.picture);
    if (pictureUrl) {
      const picture = node('img', 'account-picture');
      picture.alt = '';
      picture.referrerPolicy = 'no-referrer';
      picture.width = 64;
      picture.height = 64;
      picture.addEventListener('error', () => { picture.remove(); }, { once: true });
      picture.src = pictureUrl;
      avatar.append(picture);
    }
    const details = node('div', 'account-details');
    details.append(node('h2', '', profile.name), node('p', 'account-email', profile.email),
      node('p', 'account-provider', 'Cuenta de Google'));
    identity.append(avatar, details);
    const logout = node('button', 'account-button account-button--secondary', 'Cerrar sesión');
    logout.type = 'button';
    logout.addEventListener('click', actions.signOut);
    card.append(identity, node('p', 'account-note',
      'Al salir cerrarás la sesión de 80kanjis. Tu cuenta de Google seguirá abierta.'), logout, status);
  } else {
    const tabs = node('div', 'account-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Acceso a tu cuenta');
    const buttons: HTMLButtonElement[] = [];
    const panels: HTMLElement[] = [];
    const select = (index: number, focus = false) => {
      buttons.forEach((button, position) => {
        button.setAttribute('aria-selected', String(position === index));
        button.tabIndex = position === index ? 0 : -1;
        panels[position].hidden = position !== index;
      });
      if (focus) buttons[index].focus();
    };
    for (const [index, label] of ['Iniciar sesión', 'Crear cuenta'].entries()) {
      const button = node('button', 'account-tab', label);
      button.type = 'button';
      button.id = 'account-tab-' + index;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'account-panel-' + index);
      button.addEventListener('click', () => select(index));
      button.addEventListener('keydown', (event) => {
        let next: number | undefined;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') next = 1 - index;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = 1;
        if (next !== undefined) { event.preventDefault(); select(next, true); }
      });
      buttons.push(button);
      tabs.append(button);
      const panel = node('div', 'account-panel');
      panel.id = 'account-panel-' + index;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      panel.append(node('h2', '', index === 0 ? 'Vuelve cuando quieras.' : 'Un pequeño paso para empezar.'),
        node('p', '', index === 0 ? 'Accede con la misma cuenta de Google que utilizaste al registrarte.'
          : 'Tu primer acceso con Google creará tu cuenta de 80kanjis. No necesitas una contraseña nueva.'));
      const google = node('button', 'account-button', 'Continuar con Google');
      google.type = 'button';
      google.disabled = !actions.available;
      google.addEventListener('click', actions.signIn);
      panel.append(google);
      panels.push(panel);
    }
    select(0);
    card.append(tabs, ...panels, status);
    if (state.status === 'error' && state.reason === 'network') {
      const retry = node('button', 'account-button account-button--secondary', 'Volver a comprobar');
      retry.type = 'button';
      retry.addEventListener('click', actions.retry);
      card.append(retry);
    }
    card.append(node('p', 'account-note',
      'Usamos tu nombre, correo y foto de Google para mostrar tu perfil. La sesión se recuerda en este navegador hasta siete días.'));
  }
  const back = node('a', 'account-back', 'Volver al estudio');
  back.href = actions.back;
  host.replaceChildren(intro, card, back);
}

export function setupAccount(header: HTMLElement, host: HTMLElement, isAccountPage: boolean): void {
  // Preview and development navigation stay on their own static origin. OAuth still targets the registered production URL.
  const displayConfig: AuthConfig = { ...authConfig, siteUrl: new URL('.', document.baseURI).href };
  const params = new URL(window.location.href).searchParams;
  const back = safeReturnTo(isAccountPage ? params.get('returnTo') : window.location.href, displayConfig);
  const address = new URL(displayConfig.siteUrl);
  address.searchParams.set('view', 'account');
  address.searchParams.set('returnTo', back);
  const area = node('div', 'account-nav');
  const link = node('a', 'account-link', 'Acceder');
  link.href = address.href;
  // Search and filters change history without reloading the shell. Capture their latest URL when following the link.
  const rememberStudy = () => {
    if (isAccountPage) return;
    address.searchParams.set('returnTo', safeReturnTo(window.location.href, displayConfig));
    link.href = address.href;
  };
  for (const event of ['pointerdown', 'focus', 'click', 'auxclick', 'contextmenu']) link.addEventListener(event, rememberStudy);
  area.append(link);
  header.querySelector('.header-right')!.prepend(area);
  const available = authConfig.enabled && displayConfig.siteUrl === authConfig.siteUrl;
  let runtime: Promise<AuthRuntime> | undefined;
  let lastView = '';
  const update = (state: AuthState) => {
    link.textContent = state.status === 'authenticated' ? 'Mi cuenta' : 'Acceder';
    link.setAttribute('aria-label', state.status === 'authenticated' ? 'Abrir mi cuenta' : 'Acceder o crear una cuenta');
    if (!isAccountPage) return;
    const signature = JSON.stringify(state);
    if (lastView === signature) return;
    lastView = signature;
    renderAccountPage(host, state, {
      available, back,
      signIn: () => { void getRuntime().then((auth) => auth.signIn(safeReturnTo(params.get('returnTo'), authConfig))).catch(showError); },
      signOut: () => { void getRuntime().then((auth) => auth.signOut()).catch(showError); },
      retry: () => { void getRuntime().then((auth) => auth.restore()).catch(showError); },
    });
  };
  const showError = (error: unknown) => {
    // Error details from a provider must not reach the DOM or console.
    const reason: AuthFailure = error && typeof error === 'object' && 'reason' in error
      && typeof error.reason === 'string' && error.reason in authMessages ? error.reason as AuthFailure : 'network';
    update({ status: 'error', reason });
  };
  const getRuntime = () => {
    runtime ??= import('./auth/runtime.ts').then(({ createBrowserAuth }) => {
      const auth = createBrowserAuth(authConfig);
      auth.subscribe(update);
      return auth;
    });
    return runtime;
  };
  update({ status: 'anonymous', reason: available ? undefined : 'unavailable' });
  if (available && (isAccountPage || hasStoredSession())) {
    update({ status: 'checking' });
    void getRuntime().then((auth) => auth.restore()).catch(showError);
  }
}
