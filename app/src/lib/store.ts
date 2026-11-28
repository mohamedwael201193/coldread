// Secrets live only in memory and in this IndexedDB vault (plan §8.1
// hard constraint 4) — never localStorage, never a URL, never a log.
// Values are AES-256-GCM encrypted under a non-extractable WebCrypto wrap
// key stored in the same database (browsers can store CryptoKey objects).
// In environments where that fails (e.g. node tests with fake-indexeddb),
// the vault falls back to an in-memory Map that still encrypts with an
// in-memory key — same interface, same "no plaintext at rest" property
// for the test run, and the fallback is visible via `vaultBackend()`.
const DB_NAME = 'coldread-vault';
const DB_VERSION = 1;

type Backend = 'indexeddb' | 'memory';
let backend: Backend = 'indexeddb';
const memory = new Map<string, Uint8Array>();

let wrapKeyPromise: Promise<CryptoKey> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kv');
      req.result.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbTx(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      }),
  );
}

async function wrapKey(): Promise<CryptoKey> {
  if (!wrapKeyPromise) {
    wrapKeyPromise = (async () => {
      try {
        const existing = (await idbTx('meta', 'readonly', (s) => s.get('wrap'))) as CryptoKey | undefined;
        if (existing) return existing;
        const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await idbTx('meta', 'readwrite', (s) => s.put(key, 'wrap'));
        return key;
      } catch {
        backend = 'memory';
        return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      }
    })();
  }
  return wrapKeyPromise;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function encryptValue(plain: string): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await wrapKey(), enc.encode(plain)),
  );
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}

async function decryptValue(raw: Uint8Array): Promise<string> {
  const iv = raw.slice(0, 12);
  const ct = raw.slice(12);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await wrapKey(), ct);
  return dec.decode(pt);
}

export const vaultBackend = () => backend;

export async function vaultSet(key: string, value: string): Promise<void> {
  const bytes = await encryptValue(value);
  if (backend === 'memory') {
    memory.set(key, bytes);
    return;
  }
  try {
    await idbTx('kv', 'readwrite', (s) => s.put(bytes, key));
  } catch {
    backend = 'memory';
    memory.set(key, bytes);
  }
}

export async function vaultGet(key: string): Promise<string | null> {
  let raw: Uint8Array | undefined;
  if (backend === 'memory') {
    raw = memory.get(key);
  } else {
    try {
      raw = (await idbTx('kv', 'readonly', (s) => s.get(key))) as Uint8Array | undefined;
    } catch {
      backend = 'memory';
      raw = memory.get(key);
    }
  }
  if (!raw) return null;
  return decryptValue(raw);
}

export async function vaultDel(key: string): Promise<void> {
  if (backend === 'memory') {
    memory.delete(key);
    return;
  }
  try {
    await idbTx('kv', 'readwrite', (s) => s.delete(key));
  } catch {
    backend = 'memory';
    memory.delete(key);
  }
}

/** Crypto-shred: delete every local secret for one application. */
export async function vaultWipePrefix(prefix: string): Promise<void> {
  if (backend === 'memory') {
    for (const k of [...memory.keys()]) if (k.startsWith(prefix)) memory.delete(k);
    return;
  }
  const db = await openDb();
  const keys = await new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction('kv', 'readonly');
    const req = tx.objectStore('kv').getAllKeys();
    req.onsuccess = () => resolve((req.result as string[]).filter((k) => k.startsWith(prefix)));
    req.onerror = () => reject(req.error);
  });
  db.close();
  for (const k of keys) await vaultDel(k);
}
