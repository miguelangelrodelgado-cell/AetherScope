// Cache with expiry for biodiversity and ecological-lab data: memory for the
// session plus IndexedDB in this browser. Every entry records when it was
// fetched and its time-to-live (TTL), so the interface can say how old the
// data is. Nothing here invents or fills data: a miss means the source is
// asked again.
//
// 0.24:
//  - stale-while-unavailable: an expired entry is kept for a grace period;
//    when the source cannot be reached it is used again, marked `stale` with
//    its original date, instead of showing nothing;
//  - expired entries past their grace period are deleted (pruneExpired);
//  - the memory copy is capped (least recently used out);
//  - storage estimate and the browser's «persistent storage» request.

const DB_NAME = 'aetherscope-biodiversity';
const STORE = 'entries';
const SCHEMA = 1;

// Time-to-live per kind of entry (milliseconds).
const DAY = 24 * 3600 * 1000;
export const TTL = {
  regionSpecies: 7 * DAY,  // species list and counts of a region
  species: 30 * DAY,       // names, conservation, checklist data
  photo: 30 * DAY,
  occurrences: 30 * DAY,   // coordinates used for climate envelopes
  baseline: 90 * DAY,      // climate reference of a region (NASA POWER 2001–2025)
  regions: 90 * DAY        // administrative areas
};
// An expired entry stays usable offline for as long again as its TTL (at least 30 days).
const graceFor = ttl => Math.max(ttl, 30 * DAY);
const DEFAULT_TTL = 30 * DAY;
const MEMORY_LIMIT = 1500;

const memory = new Map();
let dbPromise = null;

function remember(key, entry) {
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value);
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      const idb = globalThis.indexedDB;
      if (!idb) { resolve(null); return; }
      const request = idb.open(DB_NAME, SCHEMA);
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
  const stored = await dbOp('readonly', store => store.get(key));
  if (stored) remember(key, stored);
  return stored;
}

/** Stored value still within its TTL, or null. */
export async function readCache(key, ttl, now = Date.now()) {
  const entry = await readEntry(key);
  return fresh(entry, ttl, now) ? entry : null;
}

/** Stored value even if expired (within its grace period), marked `stale`, or null. */
export async function readStale(key, ttl, now = Date.now()) {
  const entry = await readEntry(key);
  if (!usableStale(entry, ttl, now)) return null;
  return { ...entry, stale: !fresh(entry, ttl, now) };
}

export async function writeCache(key, value, now = Date.now(), ttl = DEFAULT_TTL) {
  const entry = { value, storedAt: now, ttl };
  remember(key, entry);
  await dbOp('readwrite', store => store.put(entry, key));
  return entry;
}

export async function deleteCache(key) {
  memory.delete(key);
  await dbOp('readwrite', store => store.delete(key));
}

const pending = new Map();
const CONNECTIVITY = new Set(['network', 'timeout', 'rate-limit', 'server']);

/**
 * Cached value for `key`, or the result of `load()` (stored on success).
 * Concurrent callers share one load; when the caller that started it cancels,
 * the others load the value themselves. Returns { value, storedAt, cached, stale }.
 * When `load()` fails for connectivity reasons and an expired copy exists
 * (within its grace period), that copy is returned with `stale: true`.
 */
export async function cached(key, ttl, load) {
  const entry = await readEntry(key);
  const now = Date.now();
  if (fresh(entry, ttl, now)) return { ...entry, cached: true, stale: false };
  if (pending.has(key)) {
    try {
      return await pending.get(key);
    } catch (error) {
      // Cancelled by the caller that started it. If this caller has cancelled
      // too, its own `load` rejects at once.
      if (error?.name === 'AbortError') return cached(key, ttl, load);
      throw error;
    }
  }
  const promise = (async () => {
    try {
      const value = await load();
      const written = await writeCache(key, value, Date.now(), ttl);
      return { ...written, cached: false, stale: false };
    } catch (error) {
      if (error?.name !== 'AbortError' && CONNECTIVITY.has(error?.kind) && usableStale(entry, ttl, Date.now())) {
        return { ...entry, cached: true, stale: true, staleReason: error.message };
      }
      throw error;
    }
  })().finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

/** Delete entries whose TTL and grace period are over. Returns how many were deleted. */
export async function pruneExpired(now = Date.now()) {
  const db = await openDb();
  if (!db) return 0;
  return new Promise(resolve => {
    let deleted = 0;
    try {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(deleted); return; }
        const entry = cursor.value;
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
export async function countEntries() {
  return (await dbOp('readonly', store => store.count())) ?? 0;
}

/** Browser storage estimate: { usage, quota, persisted } in bytes (null when unsupported). */
export async function storageInfo() {
  const storage = globalThis.navigator?.storage;
  const [estimate, persisted] = await Promise.all([
    storage?.estimate ? storage.estimate().catch(() => null) : null,
    storage?.persisted ? storage.persisted().catch(() => null) : null
  ]);
  return { usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, persisted: persisted ?? null, entries: await countEntries() };
}

/** Ask the browser not to evict this site's data under storage pressure. Resolves true when granted. */
export async function requestPersistentStorage() {
  const storage = globalThis.navigator?.storage;
  if (!storage?.persist) return null;
  try { return await storage.persist(); } catch { return false; }
}

/** Forget every entry (memory and this browser). */
export async function clearBiodiversityCache() {
  memory.clear();
  await dbOp('readwrite', store => store.clear());
}
