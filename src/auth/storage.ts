import type { StateStore } from 'oidc-client-ts';
import { AuthProblem } from './policy.ts';

export const authPrefix = '80kanjis.auth.';
export const sessionKey = authPrefix + 'session';
export const epochKey = authPrefix + 'epoch';
export const transactionPrefix = authPrefix + 'tx.';
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AuthStorage {
  persistent: StorageLike;
  temporary: StorageLike;
}

/** The only place authentication obtains native storage. OIDC receives our restricted adapters. */
export function browserAuthStorage(): AuthStorage {
  try { return { persistent: window.localStorage, temporary: window.sessionStorage }; }
  catch { throw new AuthProblem('storage'); }
}

function access<T>(operation: () => T): T {
  try { return operation(); } catch { throw new AuthProblem('storage'); }
}

export function readEpoch(storage: AuthStorage): string | null {
  return access(() => storage.persistent.getItem(epochKey));
}

export function invalidateSession(storage: AuthStorage, epoch: string): void {
  access(() => {
    // Keep a non-secret tombstone so an older in-flight request cannot restore a signed-out session.
    try { storage.persistent.setItem(epochKey, epoch); }
    finally { storage.persistent.removeItem(sessionKey); }
  });
  clearTransactions(storage);
}

export function clearTransactions(storage: AuthStorage): void {
  access(() => {
    const keys = Array.from({ length: storage.temporary.length }, (_, i) => storage.temporary.key(i));
    for (const key of keys) if (key?.startsWith(transactionPrefix)) storage.temporary.removeItem(key);
  });
}

export function hasStoredSession(): boolean {
  try { return Boolean(browserAuthStorage().persistent.getItem(sessionKey)); } catch { return false; }
}

export function persistentUserStore(storage: AuthStorage, userKey: string,
  expectedEpoch: () => string | null, validate: (value: string) => Promise<void>): StateStore {
  const check = (key: string) => { if (key !== userKey) throw new AuthProblem('storage'); };
  return {
    async set(key, value) {
      check(key);
      const epoch = expectedEpoch();
      if (!epoch || readEpoch(storage) !== epoch) throw new AuthProblem('expired');
      await validate(value);
      if (readEpoch(storage) !== epoch) throw new AuthProblem('expired');
      access(() => storage.persistent.setItem(sessionKey, JSON.stringify({ epoch, user: value })));
    },
    async get(key) {
      check(key);
      const raw = access(() => storage.persistent.getItem(sessionKey));
      if (!raw) return null;
      try {
        const envelope: unknown = JSON.parse(raw);
        if (envelope && typeof envelope === 'object' && 'epoch' in envelope && 'user' in envelope
          && envelope.epoch === readEpoch(storage) && typeof envelope.user === 'string') return envelope.user;
      } catch { /* Corrupt data is a signed-out session, not a reason to block public study. */ }
      return null;
    },
    async remove(key) {
      check(key);
      const previous = await this.get(key);
      access(() => storage.persistent.removeItem(sessionKey));
      return previous;
    },
    async getAllKeys() { return await this.get(userKey) ? [userKey] : []; },
  };
}

export function transactionStore(storage: AuthStorage): StateStore {
  const physical = (key: string) => {
    if (!/^[a-f0-9]{32}$/i.test(key)) throw new AuthProblem('callback');
    return transactionPrefix + key;
  };
  return {
    async set(key, value) { access(() => storage.temporary.setItem(physical(key), value)); },
    async get(key) { return access(() => storage.temporary.getItem(physical(key))); },
    async remove(key) {
      const previous = await this.get(key);
      access(() => storage.temporary.removeItem(physical(key)));
      return previous;
    },
    async getAllKeys() {
      return access(() => Array.from({ length: storage.temporary.length }, (_, i) => storage.temporary.key(i))
        .filter((key): key is string => Boolean(key?.startsWith(transactionPrefix)))
        .map((key) => key.slice(transactionPrefix.length)).filter((key) => /^[a-f0-9]{32}$/i.test(key)));
    },
  };
}
