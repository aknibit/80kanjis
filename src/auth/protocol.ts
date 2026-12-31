import { Log, UserManager, type StateStore } from 'oidc-client-ts';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { callbackUrl, transactionLifetimeSeconds, type AuthConfig } from './config.ts';
import { AuthProblem, type Claims } from './policy.ts';
import type { AuthManager } from './runtime.ts';

export function createProtocol(config: Readonly<AuthConfig>, userStore: StateStore, stateStore: StateStore): AuthManager {
  Log.setLevel(Log.NONE);
  return new UserManager({
    authority: config.issuer, client_id: config.clientId, redirect_uri: callbackUrl(config),
    response_type: 'code', response_mode: 'query', scope: 'openid email profile',
    userStore, stateStore, loadUserInfo: false, filterProtocolClaims: false,
    automaticSilentRenew: false, monitorSession: false, staleStateAgeInSeconds: transactionLifetimeSeconds,
    requestTimeoutInSeconds: 10, disablePKCE: false,
    metadata: {
      issuer: config.issuer,
      authorization_endpoint: new URL('/oauth2/authorize', config.cognitoDomain).href,
      token_endpoint: new URL('/oauth2/token', config.cognitoDomain).href,
      revocation_endpoint: new URL('/oauth2/revoke', config.cognitoDomain).href,
      jwks_uri: config.issuer + '/.well-known/jwks.json',
    },
  });
}

export function idTokenVerifier(config: Readonly<AuthConfig>): (token: string) => Promise<Claims> {
  const keys = createRemoteJWKSet(new URL(config.issuer + '/.well-known/jwks.json'), { timeoutDuration: 10000 });
  return async (token) => {
    const { payload } = await jwtVerify(token, keys, {
      issuer: config.issuer, audience: config.clientId, algorithms: ['RS256'], clockTolerance: 60,
      requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
    });
    if (payload.token_use !== 'id' || typeof payload.iat !== 'number' || typeof payload.exp !== 'number'
      || payload.exp - payload.iat > 15 * 60 + 60) throw new AuthProblem('callback');
    return payload;
  };
}

export async function revokeRefreshToken(config: Readonly<AuthConfig>, token: string): Promise<void> {
  const response = await fetch(new URL('/oauth2/revoke', config.cognitoDomain), {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId, token, token_type_hint: 'refresh_token' }),
  });
  if (!response.ok) throw new AuthProblem('network');
}
