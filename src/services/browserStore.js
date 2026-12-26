import { createSharedLoads } from './sharedLoads.js';

// Store with expiry in this browser: memory for the session plus IndexedDB.
// Used by every kind of saved data (see savedData.js), each with its own database. Every entry records when it was fetched and its time-to-live.
// Nothing here invents or fills data: a miss means the source is asked again.

const SCHEMA = 1;
export const DAY = 24 * 3600 * 1000;
const DEFAULT_TTL = 30 * DAY;
// An expired entry stays usable offline for as long again as its TTL (at least 30 days).
const graceFor = ttl => Math.max(ttl, 30 * DAY);
// Failures of the connection or the service: an old copy may be used. A
// rejection or a «not found» is an answer and is never hidden by a copy.
const CONNECTIVITY = new Set(['network', 'timeout', 'unreachable', 'rate-limit', 'server']);
export const isUnavailable = error => CONNECTIVITY.has(error?.kind);

/**
 * `upgrade(row)` reads rows that an earlier version stored in another shape
 * (without `value`) and returns { value, storedAt, ttl }.
 */
export function createBrowserStore({ dbName, storeName: STORE = 'entries', memoryLimit = 1500, upgrade }) {
  const memory = new Map();
  const share = createSharedLoads();
  const asEntry = row => (row && upgrade && !('value' in row) ? upgrade(row) : row);
  let dbPromise = null;

  function remember(key, entry) {
    memory.delete(key);
    memory.set(key, entry);
    if (memory.size > memoryLimit) memory.delete(memory.keys().next().value);
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      try {
        const idb = globalThis.indexedDB;
        if (!idb) { resolve(null); return; }
        const request = idb.open(dbName, SCHEMA);
        request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function dbOp(mode, op) {
    const db = await openDb();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const request = op(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  const fresh = (entry, ttl, now) => entry && Number.isFinite(entry.storedAt) && now - entry.storedAt < ttl;
  const usableStale = (entry, ttl, now) => entry && Number.isFinite(entry.storedAt) && now - entry.storedAt < ttl + graceFor(ttl);

  async function readEntry(key) {
    const inMemory = memory.get(key);
    if (inMemory) { remember(key, inMemory); return inMemory; }
    const stored = asEntry(await dbOp('readonly', store => store.get(key)));
    if (stored) remember(key, stored);
    return stored;
  }

  /** Stored value still within its TTL, or null. */
  async function readCache(key, ttl, now = Date.now()) {
    const entry = await readEntry(key);
    return fresh(entry, ttl, now) ? entry : null;
  }

  /** Stored value even if expired (within its grace period), marked `stale`, or null. */
  async function readStale(key, ttl, now = Date.now()) {
    const entry = await readEntry(key);
    if (!usableStale(entry, ttl, now)) return null;
    return { ...entry, stale: !fresh(entry, ttl, now) };
  }

  async function writeCache(key, value, now = Date.now(), ttl = DEFAULT_TTL) {
    const entry = { value, storedAt: now, ttl };
    remember(key, entry);
    await dbOp('readwrite', store => store.put(entry, key));
    return entry;
  }

  async function deleteCache(key) {
    memory.delete(key);
    await dbOp('readwrite', store => store.delete(key));
  }

  /**
   * Cached value for `key`, or the result of `load(signal)` (stored on success).
   * Concurrent callers share one load, cancelled only when all of them cancel.
   * Returns { value, storedAt, cached, stale }.
   * When the load fails for connectivity reasons and an expired copy exists
   * (within its grace period), that copy is returned with `stale: true`,
   * unless `allowStale` is false.
   */
  async function cached(key, ttl, load, { signal, allowStale = true } = {}) {
    const entry = await readEntry(key);
    if (fresh(entry, ttl, Date.now())) return { ...entry, cached: true, stale: false };
    try {
      const written = await share(key, async sharedSignal => writeCache(key, await load(sharedSignal), Date.now(), ttl), { signal });
      return { ...written, cached: false, stale: false };
    } catch (error) {
      if (allowStale && isUnavailable(error) && usableStale(entry, ttl, Date.now())) {
        return { ...entry, cached: true, stale: true, staleReason: error.message };
      }
      throw error;
    }
  }

  /** Delete entries whose TTL and grace period are over. Returns how many were deleted. */
  async function pruneExpired(now = Date.now()) {
    const db = await openDb();
    if (!db) return 0;
    return new Promise(resolve => {
      let deleted = 0;
      try {
        const request = db.transaction(STORE, 'readwrite').objectStore(STORE).openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve(deleted); return; }
          const entry = asEntry(cursor.value);
          const ttl = entry?.ttl ?? DEFAULT_TTL;
          if (!entry || !Number.isFinite(entry.storedAt) || now - entry.storedAt > ttl + graceFor(ttl)) {
            cursor.delete();
            memory.delete(cursor.key);
            deleted += 1;
          }
          cursor.continue();
        };
        request.onerror = () => resolve(deleted);
      } catch {
        resolve(deleted);
      }
    });
  }

  /** Number of stored entries in this browser. */
  async function countEntries() {
    return (await dbOp('readonly', store => store.count())) ?? 0;
  }

  /** Forget every entry (memory and this browser). */
  async function clear() {
    memory.clear();
    await dbOp('readwrite', store => store.clear());
  }

  return { readCache, readStale, writeCache, deleteCache, cached, pruneExpired, countEntries, clear };
}
