import { createBrowserStore, DAY } from '../services/browserStore.js';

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

// Time-to-live per kind of entry (milliseconds).
export const TTL = {
  regionSpecies: 7 * DAY,  // species list and counts of a region
  species: 30 * DAY,       // names, conservation, checklist data
  photo: 30 * DAY,
  occurrences: 30 * DAY,   // coordinates used for climate envelopes
  baseline: 90 * DAY,      // climate reference of a region (NASA POWER 2001–2025)
  regions: 90 * DAY        // administrative areas
};
const store = createBrowserStore({ dbName: 'aetherscope-biodiversity' });
export const { readCache, readStale, writeCache, deleteCache, cached, pruneExpired, countEntries } = store;
/** Forget every entry (memory and this browser). */
export const clearBiodiversityCache = store.clear;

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
