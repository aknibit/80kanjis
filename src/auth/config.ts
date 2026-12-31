import publicConfig from './public-config.json' with { type: 'json' };

/** Public deployment metadata only. Never import the backend's environment catalog here. */
export interface AuthConfig {
  enabled: boolean;
  siteUrl: string;
  issuer: string;
  cognitoDomain: string;
  clientId: string;
}

export function localAuthConfig(config: Readonly<AuthConfig>, enabled = false): Readonly<AuthConfig> {
  return Object.freeze({ ...config, enabled, siteUrl: 'https://127.0.0.1:5173/' });
}

// Development opt-in never enables the production build or changes public identity metadata.
export const authConfig: Readonly<AuthConfig> = import.meta.env?.DEV === true
  ? localAuthConfig(publicConfig, import.meta.env.LOCAL_LOGIN_ENABLED === true)
  : Object.freeze(publicConfig);

export const sessionLifetimeSeconds = 7 * 24 * 60 * 60;
export const transactionLifetimeSeconds = 10 * 60;

export function validateConfig(config: Readonly<AuthConfig>): void {
  const site = new URL(config.siteUrl);
  const issuer = new URL(config.issuer);
  const domain = new URL(config.cognitoDomain);
  if (site.protocol !== 'https:' || !site.pathname.endsWith('/') || site.search || site.hash
    || issuer.protocol !== 'https:' || domain.protocol !== 'https:'
    || [site, issuer, domain].some((url) => url.username || url.password)
    || !/^[a-z0-9]+$/i.test(config.clientId)
    || issuer.search || issuer.hash || domain.search || domain.hash || domain.pathname !== '/') {
    throw new Error('Invalid public authentication configuration.');
  }
}

export function callbackUrl(config: Readonly<AuthConfig>): string {
  return new URL('auth-callback.html', config.siteUrl).href;
}

export function accountUrl(config: Readonly<AuthConfig>, returnTo?: string): string {
  const url = new URL(config.siteUrl);
  url.searchParams.set('view', 'account');
  if (returnTo) url.searchParams.set('returnTo', returnTo);
  return url.href;
}

export function logoutUrl(config: Readonly<AuthConfig>): string {
  const url = new URL('/logout', config.cognitoDomain);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('logout_uri', config.siteUrl);
  return url.href;
}
