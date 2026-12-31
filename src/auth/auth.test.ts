import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { OidcClient, type StateStore, type SigninRedirectArgs } from 'oidc-client-ts';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { authConfig, localAuthConfig, callbackUrl, logoutUrl, validateConfig, sessionLifetimeSeconds } from './config.ts';
import { AuthProblem, checkSessionAge, failureReason, profileFromClaims, safePicture, safeReturnTo, type Claims } from './policy.ts';
import { epochKey, sessionKey, transactionPrefix, persistentUserStore, transactionStore, type StorageLike } from './storage.ts';
import { AuthRuntime, type AuthManager, type AuthUser } from './runtime.ts';
import { idTokenVerifier } from './protocol.ts';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
const config = { ...authConfig, enabled: true };
const now = 1_800_000_000;
const claims: Claims = { sub: 'person-a', auth_time: now - 60, iat: now, exp: now + 900,
  name: 'Persona de prueba', email: 'person@example.test', token_use: 'id' };
const userKey = 'user:' + config.issuer + ':' + config.clientId;

function serialLock() {
  let tail = Promise.resolve();
  return <T>(operation: () => Promise<T>): Promise<T> => {
    const result = tail.then(operation);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
}
function fixture(t: TestContext, shared?: { persistent: MemoryStorage; lock: ReturnType<typeof serialLock> }) {
  const persistent = shared?.persistent ?? new MemoryStorage();
  const temporary = new MemoryStorage();
  if (!persistent.getItem(epochKey)) persistent.setItem(epochKey, 'generation-1');
  const storage = { persistent, temporary };
  const lock = shared?.lock ?? serialLock();
  const tokens = new Map([['valid', { ...claims }], ['fresh', { ...claims, exp: now + 900 }]]);
  let users: StateStore;
  let states: StateStore;
  let counter = 0;
  let redirect: SigninRedirectArgs | undefined;
  let navigated = '';
  const revoked: string[] = [];
  let revocation: () => Promise<void> = async () => {};
  let renewCount = 0;
  let renew: () => Promise<void> = async () => {};
  const manager: AuthManager = {
    async getUser() { const value = await users.get(userKey); return value ? JSON.parse(value) as AuthUser : null; },
    async clearStaleState() {},
    async signinRedirect(args) {
      redirect = args;
      await states.set('a'.repeat(32), JSON.stringify({ created: now, nonce: args.nonce, data: args.state }));
    },
    async signinRedirectCallback(url) {
      const stateId = new URL(url).searchParams.get('state')!;
      const raw = await states.remove(stateId);
      if (!raw) throw new AuthProblem('callback');
      const saved = JSON.parse(raw);
      const user = { id_token: 'valid', refresh_token: 'refresh-1', expires_at: now + 900,
        profile: { ...claims }, state: saved.data };
      await users.set(userKey, JSON.stringify(user));
      return user;
    },
    async signinSilent() {
      renewCount++;
      await renew();
      const user = { id_token: 'fresh', refresh_token: 'refresh-2', expires_at: now + 900, profile: { ...claims } };
      await users.set(userKey, JSON.stringify(user));
      return user;
    },
  };
  const auth = new AuthRuntime(config, {
    storage, lock, now: () => now, random: () => ('generation-' + (++counter + 1)).padEnd(36, '0'),
    navigate: (url) => { navigated = url; },
    verify: async (token) => { const result = tokens.get(token); if (!result) throw new AuthProblem('callback'); return result; },
    revoke: async (token) => { revoked.push(token); await revocation(); }, manager: (u, s) => { users = u; states = s; return manager; },
  });
  t.after(() => auth.dispose());
  const seed = (changes: Partial<AuthUser> = {}) => {
    const user = { id_token: 'valid', refresh_token: 'refresh-1', expires_at: now + 900, profile: { ...claims }, ...changes };
    persistent.setItem(sessionKey, JSON.stringify({ epoch: persistent.getItem(epochKey), user: JSON.stringify(user) }));
  };
  return { auth, persistent, temporary, lock, seed, tokens, revoked,
    setRenew: (fn: () => Promise<void>) => { renew = fn; },
    setRevocation: (fn: () => Promise<void>) => { revocation = fn; },
    get users() { return users; }, get redirect() { return redirect; },
    get navigated() { return navigated; }, get renewCount() { return renewCount; } };
}

test('public configuration has only public identifiers and production callback/logout stay inside Pages', () => {
  assert.deepEqual(Object.keys(authConfig).sort(), ['enabled', 'siteUrl', 'issuer', 'cognitoDomain', 'clientId'].sort());
  validateConfig(authConfig);
  assert.equal(callbackUrl(config), 'https://aknibit.github.io/80kanjis/auth-callback.html');
  const logout = new URL(logoutUrl(config));
  assert.equal(logout.searchParams.get('logout_uri'), config.siteUrl);
  assert.equal(logout.searchParams.get('client_id'), config.clientId);
  assert.throws(() => validateConfig({ ...config, cognitoDomain: 'https://user:password@example.test' }));
});

test('return navigation keeps every parameter of the study, and which view is on top', () => {
  const study = config.siteUrl + '?section=verbs&q=comer&group=g1&difficulty=easy&mode=flashcards';
  for (const views of ['&kanji=%E6%B0%B4&word=verb-tabemasu', '&word=verb-tabemasu&kanji=%E6%B0%B4']) {
    assert.equal(new URL(safeReturnTo(study + views, config)).search, new URL(study + views).search);
  }
});

test('return navigation rejects external, sibling project and callback URLs and strips OAuth parameters', () => {
  for (const candidate of ['https://evil.test/', '//evil.test/', '/another-project/', '/80kanjis/../another-project/',
    '/80kanjis/auth-callback.html', '/80kanjis/%2e%2e/another-project/', 'javascript:alert(1)']) {
    assert.equal(safeReturnTo(candidate, config), config.siteUrl);
  }
  assert.equal(safeReturnTo('/80kanjis/?section=vocabulary&difficulty=hard&code=private&state=private&view=account', config),
    config.siteUrl + '?section=vocabulary&difficulty=hard');
});

test('local HTTPS login has its own callback, logout and return context without enabling production', () => {
  const before = { ...authConfig };
  const local = localAuthConfig(authConfig, true);
  validateConfig(local);
  assert.equal(callbackUrl(local), 'https://127.0.0.1:5173/auth-callback.html');
  assert.equal(new URL(logoutUrl(local)).searchParams.get('logout_uri'), 'https://127.0.0.1:5173/');
  assert.equal(safeReturnTo('/?section=verbs&difficulty=easy', local), local.siteUrl + '?section=verbs&difficulty=easy');
  assert.equal(safeReturnTo(config.siteUrl, local), local.siteUrl);
  assert.equal(safeReturnTo('https://localhost:5173/', local), local.siteUrl);
  assert.equal(localAuthConfig(authConfig).enabled, false);
  assert.equal(local.enabled, true);
  assert.deepEqual(authConfig, before);
  assert.throws(() => validateConfig({ ...local, siteUrl: 'http://127.0.0.1:5173/' }));
});

test('profile has safe fallbacks and avatars allow only HTTPS Google image hosts', () => {
  assert.deepEqual(profileFromClaims({ sub: 'a' }), { subject: 'a', name: 'Tu cuenta', email: 'Correo no disponible', picture: undefined });
  assert.equal(profileFromClaims({ sub: 'a', name: '\u0000' }).name, 'Tu cuenta');
  for (const url of ['javascript:alert(1)', 'http://lh3.googleusercontent.com/a', 'https://googleusercontent.com.evil.test/a',
    'https://user:password@lh3.googleusercontent.com/a', 'https://lh3.googleusercontent.com:999/a', 'data:image/svg+xml,test']) {
    assert.equal(safePicture(url), undefined);
  }
  assert.equal(safePicture('https://lh3.googleusercontent.com/a#ignored'), 'https://lh3.googleusercontent.com/a');
  assert.throws(() => profileFromClaims({ sub: '' }));
});

test('session has an absolute seven-day boundary and cannot use a future authentication time', () => {
  checkSessionAge({ auth_time: now - sessionLifetimeSeconds + 1 }, now);
  assert.throws(() => checkSessionAge({ auth_time: now - sessionLifetimeSeconds }, now), /expired/);
  assert.throws(() => checkSessionAge({ auth_time: now + 61 }, now), /callback/);
  assert.throws(() => checkSessionAge({}, now), /callback/);
});

test('OIDC storage adapters cannot write arbitrary keys or erase study preferences', async () => {
  const storage = { persistent: new MemoryStorage(), temporary: new MemoryStorage() };
  storage.persistent.setItem('80kanjis-theme', 'dark');
  storage.persistent.setItem(epochKey, 'current');
  const users = persistentUserStore(storage, userKey, () => 'current', async () => {});
  const states = transactionStore(storage);
  await users.set(userKey, 'fixture');
  await assert.rejects(users.set('another-key', 'fixture'));
  await assert.rejects(states.set('../outside', 'fixture'));
  await states.set('b'.repeat(32), 'transaction');
  assert.deepEqual(await states.getAllKeys(), ['b'.repeat(32)]);
  await users.remove(userKey);
  assert.equal(storage.persistent.getItem('80kanjis-theme'), 'dark');
  assert.ok([...storage.temporary.data.keys()].every((key) => key.startsWith(transactionPrefix)));
});

test('opening a new browser session restores a persisted identity without a password', async (t) => {
  const a = fixture(t); a.seed();
  await a.auth.restore();
  assert.equal(a.auth.state.status, 'authenticated');
  const b = fixture(t, a);
  await b.auth.restore();
  assert.equal(b.auth.state.profile?.subject, claims.sub);
  assert.equal(b.renewCount, 0);
});

test('seven-day expiry clears credentials without trying to extend the window', async (t) => {
  const a = fixture(t); a.seed({ profile: { ...claims, auth_time: now - sessionLifetimeSeconds } });
  await a.auth.restore();
  assert.equal(a.auth.state.reason, 'expired');
  assert.equal(a.persistent.getItem(sessionKey), null);
  assert.equal(a.renewCount, 0);
});

test('concurrent tabs re-read the rotated session inside the shared lock and refresh only once', async (t) => {
  const a = fixture(t); a.seed({ expires_at: now - 1 });
  const b = fixture(t, a);
  await Promise.all([a.auth.restore(), a.auth.restore(), b.auth.restore()]);
  assert.equal(a.renewCount + b.renewCount, 1);
  assert.equal(a.auth.state.status, 'authenticated');
  assert.equal(b.auth.state.status, 'authenticated');
});

test('transient network failure preserves the renewable session; revocation discards it', async (t) => {
  const a = fixture(t); a.seed({ expires_at: now - 1 });
  a.setRenew(async () => { throw new TypeError('private provider response'); });
  await a.auth.restore();
  assert.equal(a.auth.state.reason, 'network');
  assert.ok(a.persistent.getItem(sessionKey));
  a.setRenew(async () => { throw { error: 'invalid_grant', error_description: 'private' }; });
  await a.auth.restore();
  assert.equal(a.auth.state.reason, 'expired');
  assert.equal(a.persistent.getItem(sessionKey), null);
});

test('sign-out serializes behind refresh, revokes the newest token and rejects stale writes', async (t) => {
  const a = fixture(t); a.seed({ expires_at: now - 1 });
  let release: () => void = () => {};
  let started: () => void = () => {};
  const signal = new Promise<void>((resolve) => { started = resolve; });
  a.setRenew(() => new Promise<void>((resolve) => { release = resolve; started(); }));
  const restoring = a.auth.restore();
  await signal;
  const closing = a.auth.signOut();
  release();
  await Promise.all([restoring, closing]);
  assert.equal(a.persistent.getItem(sessionKey), null);
  assert.deepEqual(a.revoked, ['refresh-2']);
  assert.equal(new URL(a.navigated).pathname, '/logout');
  const b = fixture(t, a); b.auth.storageChanged(epochKey);
  await b.auth.restore();
  assert.equal(b.auth.state.status, 'anonymous');
  // An old request still holds the old generation even if the network response arrives late.
  await assert.rejects(a.users.set(userKey, JSON.stringify({ id_token: 'valid' })), /expired/);
});

test('valid callback is consumed once and returns to a safe account view', async (t) => {
  const a = fixture(t);
  await a.auth.signIn(config.siteUrl + '?section=verbs&difficulty=easy');
  assert.equal(a.redirect?.extraQueryParams?.identity_provider, 'Google');
  assert.ok(a.redirect?.nonce && a.redirect.nonce.length >= 32);
  const url = callbackUrl(config) + '?code=single-use&state=' + 'a'.repeat(32);
  const result = new URL(await a.auth.complete(url));
  assert.equal(result.searchParams.get('view'), 'account');
  assert.equal(result.searchParams.get('returnTo'), config.siteUrl + '?section=verbs&difficulty=easy');
  assert.equal(a.temporary.length, 0);
  await assert.rejects(a.auth.complete(url));
});

test('failed remote revocation still clears local credentials and goes through Cognito logout', async (t) => {
  const a = fixture(t); a.seed();
  a.setRevocation(async () => { throw new TypeError('offline'); });
  await a.auth.signOut();
  assert.equal(a.persistent.getItem(sessionKey), null);
  assert.equal(new URL(a.navigated).pathname, '/logout');
  const b = fixture(t); b.seed();
  b.persistent.setItem = () => { throw new Error('quota'); };
  await b.auth.signOut();
  assert.equal(b.persistent.getItem(sessionKey), null);
  assert.equal(new URL(b.navigated).pathname, '/logout');
});

test('callbacks reject absent, duplicate, stale and signed-out state before exchanging a code', async (t) => {
  for (const suffix of ['?code=one', '?code=one&state=' + 'b'.repeat(32), '?code=one&state=a&state=b',
    '?code=one&state=' + 'a'.repeat(32) + '&access_token=forbidden', '?code=one&state=' + 'a'.repeat(32) + '#fragment']) {
    const a = fixture(t);
    await assert.rejects(a.auth.complete(callbackUrl(config) + suffix));
    assert.equal(a.persistent.getItem(sessionKey), null);
  }
  const a = fixture(t);
  a.temporary.setItem(transactionPrefix + 'a'.repeat(32), JSON.stringify({
    created: now - 601, nonce: 'n'.repeat(64), data: { epoch: 'generation-1' },
  }));
  await assert.rejects(a.auth.complete(callbackUrl(config) + '?code=one&state=' + 'a'.repeat(32)));
});

test('storage denial is reported without exposing provider details', async () => {
  const bad = new MemoryStorage(); bad.getItem = () => { throw new Error('blocked'); };
  await assert.rejects(transactionStore({ persistent: bad, temporary: bad }).get('a'.repeat(32)));
  assert.equal(failureReason({ error: 'access_denied', error_description: 'private' }), 'cancelled');
  assert.equal(failureReason({ error: 'temporarily_unavailable' }), 'network');
  assert.equal(failureReason({ code: 'ERR_JWKS_TIMEOUT' }), 'network');
  assert.equal(failureReason(Object.assign(new Error('private'), { name: 'ErrorTimeout' })), 'network');
  assert.equal(failureReason(new Error('Bad Gateway (502): private')), 'network');
});

test('storage becoming unavailable and disposing a page cannot restart background work', async (t) => {
  const a = fixture(t);
  a.persistent.getItem = () => { throw new Error('private storage failure'); };
  assert.doesNotThrow(() => a.auth.storageChanged(epochKey));
  assert.equal(a.auth.state.reason, 'storage');
  a.auth.dispose();
  await a.auth.restore();
  a.auth.storageChanged(null);
  assert.equal(a.renewCount, 0);
});

test('real OIDC code flow generates PKCE, rejects mismatched nonce and consumes state once', async (t) => {
  const raw = new MemoryStorage();
  const states = transactionStore({ persistent: new MemoryStorage(), temporary: raw });
  const client = new OidcClient({
    authority: config.issuer, client_id: config.clientId, redirect_uri: callbackUrl(config),
    response_type: 'code', scope: 'openid email profile', stateStore: states, loadUserInfo: false,
    metadata: { issuer: config.issuer, authorization_endpoint: config.cognitoDomain + '/oauth2/authorize',
      token_endpoint: config.cognitoDomain + '/oauth2/token' },
  });
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let nonce = 'n'.repeat(64);
  let verifier = '';
  globalThis.fetch = async (_url, init) => {
    const data = new URLSearchParams(String(init?.body));
    assert.equal(data.has('client_secret'), false);
    assert.equal(data.get('grant_type'), 'authorization_code');
    verifier = data.get('code_verifier')!;
    const jwt = ['eyJhbGciOiJSUzI1NiJ9', Buffer.from(JSON.stringify({ sub: 'a', nonce })).toString('base64url'), 'fixture'].join('.');
    return new Response(JSON.stringify({ token_type: 'Bearer', access_token: 'fixture', id_token: jwt, expires_in: 900 }),
      { headers: { 'Content-Type': 'application/json' } });
  };
  const request = await client.createSigninRequest({ nonce, request_type: 'si:r' });
  const address = new URL(request.url);
  assert.equal(address.searchParams.get('code_challenge_method'), 'S256');
  const responseUrl = callbackUrl(config) + '?code=fixture&state=' + request.state.id;
  await client.processSigninResponse(responseUrl);
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  assert.equal(digest, address.searchParams.get('code_challenge'));
  await assert.rejects(client.processSigninResponse(responseUrl));
  const second = await client.createSigninRequest({ nonce, request_type: 'si:r' });
  nonce = 'different';
  await assert.rejects(client.processSigninResponse(callbackUrl(config) + '?code=fixture&state=' + second.state.id), /nonce/);
  const cancelled = await client.createSigninRequest({ nonce, request_type: 'si:r' });
  await assert.rejects(client.processSigninResponse(callbackUrl(config) + '?error=access_denied&state=' + cancelled.state.id),
    (error: unknown) => failureReason(error) === 'cancelled');
  assert.equal(await states.get(cancelled.state.id), null);
});

test('real ID token verification checks signature, issuer, audience, use and lifetime', async (t) => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'fixture', alg: 'RS256', use: 'sig' };
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url) => {
    assert.equal(String(url), config.issuer + '/.well-known/jwks.json');
    return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Content-Type': 'application/json' } });
  };
  const verify = idTokenVerifier(config);
  const epoch = Math.floor(Date.now() / 1000);
  const sign = (override: Claims = {}) => new SignJWT({
    sub: 'fixture', iss: config.issuer, aud: config.clientId, auth_time: epoch, token_use: 'id',
    iat: epoch, exp: epoch + 900, ...override,
  }).setProtectedHeader({ alg: 'RS256', kid: 'fixture' }).sign(privateKey);
  assert.equal((await verify(await sign())).sub, 'fixture');
  await assert.rejects(verify(await sign({ aud: 'wrong-client' })));
  await assert.rejects(verify(await sign({ iss: 'https://wrong.test' })));
  await assert.rejects(verify(await sign({ token_use: 'access' })));
  await assert.rejects(verify(await sign({ exp: epoch + 3600 })));
  const parts = (await sign()).split('.');
  parts[1] = Buffer.from(JSON.stringify({ ...claims, sub: 'forged' })).toString('base64url');
  await assert.rejects(verify(parts.join('.')));
});
