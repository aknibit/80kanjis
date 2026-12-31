import { sessionLifetimeSeconds, type AuthConfig } from './config.ts';

export type Claims = Record<string, unknown>;
export interface AccountProfile { subject: string; name: string; email: string; picture?: string }
export type AuthFailure = 'unavailable' | 'storage' | 'browser' | 'expired' | 'cancelled' | 'callback' | 'network';

export class AuthProblem extends Error {
  readonly reason: AuthFailure;
  constructor(reason: AuthFailure) {
    super(reason);
    this.name = 'AuthProblem';
    this.reason = reason;
  }
}

export const authMessages: Record<AuthFailure, string> = {
  unavailable: 'El acceso con Google todavía no está disponible. Puedes seguir estudiando sin cuenta.',
  storage: 'No se pudo guardar la sesión en este navegador. Revisa sus ajustes de privacidad y vuelve a intentarlo.',
  browser: 'Para acceder a tu cuenta, utiliza una versión actualizada de tu navegador.',
  expired: 'Tu sesión ha caducado. Vuelve a acceder con Google.',
  cancelled: 'Has cancelado el acceso con Google. Puedes volver a intentarlo cuando quieras.',
  callback: 'No se pudo comprobar este acceso. Vuelve a iniciarlo desde tu cuenta.',
  network: 'No se pudo comprobar la sesión. Revisa la conexión y vuelve a intentarlo.',
};

/** Those of the address of the study (AGENTS.md): any other is lost on the way back from the account. */
const studyParameters = new Set(['section', 'q', 'group', 'difficulty', 'mode', 'kanji', 'word']);

/** Navigation is restricted to the study entry point, not just an arbitrary same-origin URL. */
export function safeReturnTo(value: unknown, config: Readonly<AuthConfig>): string {
  const base = new URL(config.siteUrl);
  if (typeof value !== 'string' || value.length > 4096) return base.href;
  try {
    const url = new URL(value, base);
    if (url.origin !== base.origin || url.username || url.password
      || (url.pathname !== base.pathname && url.pathname !== base.pathname + 'index.html')) return base.href;
    // In their own order: of `kanji` and `word`, the last one is the view on top (lib/view-address.ts).
    for (const [name, item] of url.searchParams) {
      if (studyParameters.has(name) && item && !base.searchParams.has(name)) base.searchParams.set(name, item);
    }
    return base.href;
  } catch { return base.href; }
}

export function safePicture(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port
      || !(url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com'))) return;
    url.hash = '';
    return url.href;
  } catch { return; }
}

function text(value: unknown, fallback: string, limit: number): string {
  const clean = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, limit) : '';
  return clean || fallback;
}

export function profileFromClaims(claims: Claims): AccountProfile {
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 256) throw new AuthProblem('callback');
  return { subject: claims.sub, name: text(claims.name, 'Tu cuenta', 200),
    email: text(claims.email, 'Correo no disponible', 254), picture: safePicture(claims.picture) };
}

export function checkSessionAge(claims: Claims, nowSeconds: number): void {
  if (typeof claims.auth_time !== 'number' || !Number.isFinite(claims.auth_time)
    || claims.auth_time > nowSeconds + 60) throw new AuthProblem('callback');
  if (nowSeconds >= claims.auth_time + sessionLifetimeSeconds) throw new AuthProblem('expired');
}

export function failureReason(error: unknown): AuthFailure {
  if (error instanceof AuthProblem) return error.reason;
  if (error && typeof error === 'object') {
    const code = 'error' in error ? error.error : 'code' in error ? error.code : undefined;
    if (code === 'access_denied') return 'cancelled';
    if (['invalid_grant', 'login_required', 'interaction_required', 'ERR_JWT_EXPIRED'].includes(String(code))) return 'expired';
    if (['server_error', 'temporarily_unavailable'].includes(String(code))) return 'network';
    if (['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC'].includes(String(code))) return 'network';
    if (String(code).startsWith('ERR_JWT') || String(code).startsWith('ERR_JWS')) return 'callback';
    if (error instanceof Error && (error.name === 'ErrorTimeout' || /\((?:429|5\d{2})\)/.test(error.message))) return 'network';
  }
  // Raw OAuth errors, URLs and responses must never be shown in the UI or logged.
  return error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')
    ? 'network' : 'callback';
}
