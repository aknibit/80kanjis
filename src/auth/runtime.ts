import type { StateStore, SigninRedirectArgs } from 'oidc-client-ts';
import { accountUrl, callbackUrl, logoutUrl, transactionLifetimeSeconds, validateConfig, type AuthConfig } from './config.ts';
import { AuthProblem, checkSessionAge, failureReason, profileFromClaims, safeReturnTo,
  type AccountProfile, type AuthFailure, type Claims } from './policy.ts';
import { browserAuthStorage, clearTransactions, epochKey, invalidateSession, persistentUserStore,
  readEpoch, sessionKey, transactionStore, type AuthStorage } from './storage.ts';
import { createProtocol, idTokenVerifier, revokeRefreshToken } from './protocol.ts';

export interface AuthUser {
  id_token?: string;
  refresh_token?: string;
  expires_at?: number;
  profile: Claims;
  state?: unknown;
}
export interface AuthManager {
  getUser(): Promise<AuthUser | null>;
  signinRedirect(args: SigninRedirectArgs): Promise<void>;
  signinRedirectCallback(url: string): Promise<AuthUser>;
  signinSilent(): Promise<AuthUser | null>;
  clearStaleState(): Promise<void>;
}
export interface AuthState {
  status: 'checking' | 'anonymous' | 'working' | 'authenticated' | 'error';
  profile?: AccountProfile;
  reason?: AuthFailure;
}
type Lock = <T>(operation: () => Promise<T>) => Promise<T>;
export interface AuthDependencies {
  storage: AuthStorage;
  lock: Lock;
  now: () => number;
  random: () => string;
  navigate: (url: string) => void;
  verify: (token: string) => Promise<Claims>;
  revoke: (token: string) => Promise<void>;
  manager: (userStore: StateStore, stateStore: StateStore) => AuthManager;
}

/** Tokens stay behind this service; views receive only the minimal, verified profile. */
export class AuthRuntime {
  private readonly config: Readonly<AuthConfig>;
  private readonly deps: AuthDependencies;
  private readonly manager: AuthManager;
  private readonly transactions: StateStore;
  private epoch: string | null;
  private current: AuthState = { status: 'checking' };
  private listeners = new Set<(state: AuthState) => void>();
  private pendingRestore?: Promise<void>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private disposed = false;
  private closing = false;
  private writing = false;
  private cleanup?: () => void;

  constructor(config: Readonly<AuthConfig>, deps: AuthDependencies) {
    validateConfig(config);
    this.config = config;
    this.deps = deps;
    this.epoch = readEpoch(deps.storage);
    this.transactions = transactionStore(deps.storage);
    const users = persistentUserStore(deps.storage, 'user:' + config.issuer + ':' + config.clientId,
      () => this.epoch, async (value) => {
        if (!this.writing || this.closing || this.disposed) throw new AuthProblem('expired');
        const data = JSON.parse(value) as { id_token?: unknown };
        if (typeof data.id_token !== 'string') throw new AuthProblem('callback');
        checkSessionAge(await deps.verify(data.id_token), deps.now());
      });
    this.manager = deps.manager(users, this.transactions);
  }

  get state(): AuthState { return this.current; }
  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => this.listeners.delete(listener);
  }
  private emit(state: AuthState): void {
    if (this.disposed) return;
    this.current = state;
    for (const listener of this.listeners) listener(state);
  }
  private clearTimer(): void { clearTimeout(this.refreshTimer); this.refreshTimer = undefined; }
  private invalidate(): void {
    this.clearTimer();
    this.epoch = this.deps.random();
    invalidateSession(this.deps.storage, this.epoch);
  }
  private async accept(user: AuthUser): Promise<void> {
    if (!user.id_token) throw new AuthProblem('callback');
    const claims = await this.deps.verify(user.id_token);
    checkSessionAge(claims, this.deps.now());
    if (this.epoch !== readEpoch(this.deps.storage) || this.closing) throw new AuthProblem('expired');
    this.emit({ status: 'authenticated', profile: profileFromClaims(claims) });
    this.clearTimer();
    const expires = Math.min(Number(claims.exp), Number(claims.auth_time) + 7 * 86400);
    if (Number.isFinite(expires)) {
      this.refreshTimer = setTimeout(() => { void this.restore(); }, Math.max(1000, (expires - this.deps.now() - 60) * 1000));
    }
  }

  restore(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.pendingRestore) return this.pendingRestore;
    this.pendingRestore = this.deps.lock(async () => {
      try {
        if (!this.config.enabled) { this.emit({ status: 'anonymous', reason: 'unavailable' }); return; }
        this.epoch = readEpoch(this.deps.storage);
        await this.manager.clearStaleState();
        let user = await this.manager.getUser();
        if (!user) { this.clearTimer(); this.emit({ status: 'anonymous' }); return; }
        checkSessionAge(user.profile, this.deps.now());
        if (!user.expires_at || user.expires_at - this.deps.now() <= 60) {
          if (!user.refresh_token) throw new AuthProblem('expired');
          // With a refresh token signinSilent uses the token endpoint, never a hidden iframe.
          this.writing = true;
          try { user = await this.manager.signinSilent(); }
          finally { this.writing = false; }
          if (!user) throw new AuthProblem('expired');
        }
        await this.accept(user);
      } catch (error) {
        const reason = failureReason(error);
        this.clearTimer();
        if (reason === 'expired' || reason === 'callback') this.invalidate();
        this.emit({ status: 'error', reason });
      }
    }).catch((error: unknown) => { this.emit({ status: 'error', reason: failureReason(error) }); })
      .finally(() => { this.pendingRestore = undefined; });
    return this.pendingRestore;
  }

  async signIn(returnTo: string): Promise<void> {
    try {
      if (!this.config.enabled) throw new AuthProblem('unavailable');
      await this.deps.lock(async () => {
        this.invalidate();
        this.emit({ status: 'working' });
        await this.manager.signinRedirect({
          nonce: this.deps.random() + this.deps.random(),
          state: { epoch: this.epoch, returnTo: safeReturnTo(returnTo, this.config) },
          extraQueryParams: { identity_provider: 'Google', prompt: 'select_account' },
        });
      });
    } catch (error) { this.emit({ status: 'error', reason: failureReason(error) }); }
  }

  async complete(originalUrl: string): Promise<string> {
    if (!this.config.enabled) throw new AuthProblem('unavailable');
    return this.deps.lock(async () => {
      try {
        const url = new URL(originalUrl);
        const expected = new URL(callbackUrl(this.config));
        if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.hash
          || url.searchParams.getAll('state').length !== 1
          || (url.searchParams.getAll('code').length !== 1 && !url.searchParams.has('error'))
          || url.searchParams.has('access_token') || url.searchParams.has('id_token')) throw new AuthProblem('callback');
        const state = url.searchParams.get('state')!;
        const raw = await this.transactions.get(state);
        if (!raw) throw new AuthProblem('callback');
        const saved = JSON.parse(raw) as { created?: number; nonce?: string; data?: { epoch?: string } };
        if (!saved.created || saved.created > this.deps.now() + 60
          || this.deps.now() - saved.created >= transactionLifetimeSeconds
          || !saved.nonce || saved.nonce.length < 32 || saved.data?.epoch !== readEpoch(this.deps.storage)) {
          await this.transactions.remove(state);
          throw new AuthProblem('callback');
        }
        this.epoch = saved.data.epoch;
        this.writing = true;
        let user: AuthUser;
        try { user = await this.manager.signinRedirectCallback(originalUrl); }
        finally { this.writing = false; }
        await this.accept(user);
        clearTransactions(this.deps.storage);
        const stateData = user.state as { returnTo?: unknown } | undefined;
        return accountUrl(this.config, safeReturnTo(stateData?.returnTo, this.config));
      } catch (error) {
        clearTransactions(this.deps.storage);
        throw new AuthProblem(failureReason(error));
      }
    });
  }

  async signOut(): Promise<void> {
    this.clearTimer();
    this.emit({ status: 'working' });
    try {
      await this.deps.lock(async () => {
        this.closing = true;
        let refresh: string | undefined;
        try { refresh = (await this.manager.getUser())?.refresh_token; } catch { /* Still clear a corrupt session. */ }
        this.invalidate();
        this.emit({ status: 'anonymous' });
        try { if (refresh) await this.deps.revoke(refresh); }
        catch { /* Logout still clears local credentials and the Cognito cookie when offline/revocation fails. */ }
        finally {
          this.invalidate();
        }
      });
    } catch (error) {
      try { this.invalidate(); } catch { /* Storage might have been disabled since sign-in. */ }
      this.emit({ status: 'error', reason: failureReason(error) });
    } finally {
      this.closing = false;
      this.deps.navigate(logoutUrl(this.config));
    }
  }

  storageChanged(key: string | null): void {
    if (this.disposed) return;
    if (key !== null && key !== sessionKey && key !== epochKey) return;
    this.clearTimer();
    try {
      if (this.epoch !== readEpoch(this.deps.storage)) {
        clearTransactions(this.deps.storage);
        this.emit({ status: 'anonymous' });
      }
      if (!this.closing) void this.restore();
    } catch (error) { this.emit({ status: 'error', reason: failureReason(error) }); }
  }
  onDispose(cleanup: () => void): void { this.cleanup = cleanup; }
  dispose(): void { this.disposed = true; this.clearTimer(); this.listeners.clear(); this.cleanup?.(); }
}

export function createBrowserAuth(config: Readonly<AuthConfig>): AuthRuntime {
  const storage = browserAuthStorage();
  const runtime = new AuthRuntime(config, {
    storage,
    lock: async (operation) => {
      if (!navigator.locks) throw new AuthProblem('browser');
      return navigator.locks.request('80kanjis.auth.session', operation);
    },
    now: () => Math.floor(Date.now() / 1000),
    random: () => crypto.randomUUID(),
    navigate: (url) => window.location.assign(url),
    verify: idTokenVerifier(config),
    revoke: (token) => revokeRefreshToken(config, token),
    manager: (users, states) => createProtocol(config, users, states),
  });
  const changed = (event: StorageEvent) => {
    if (event.storageArea === storage.persistent) runtime.storageChanged(event.key);
  };
  const shown = () => { void runtime.restore(); };
  const visible = () => { if (!document.hidden) void runtime.restore(); };
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', shown);
  document.addEventListener('visibilitychange', visible);
  runtime.onDispose(() => {
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', shown);
    document.removeEventListener('visibilitychange', visible);
  });
  return runtime;
}
