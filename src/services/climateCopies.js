import { createBrowserStore, DAY } from './browserStore.js';
import { clearPointSeries, countPointSeries } from './pointSeriesCache.js';

// Copies of the NASA POWER and Open-Meteo answers in this browser. The
// requests do not change; a copy is what the service returned, with its date.
//  - series (NASA POWER, daily history): 30 days, or 1 day when the copy was
//    taken while the last three months of the period could still be corrected;
//  - current weather: 15 minutes, in memory only;
//  - when the service fails, the expired copy is returned marked `stale`.
// The keys hold the coordinates consulted (4 decimals): clearClimateData()
// deletes them, together with the NASA projections of a point.

const FINAL_AFTER = 92 * DAY;
const FINAL_TTL = 30 * DAY;
const PROVISIONAL_TTL = DAY;
const CURRENT_TTL = 15 * 60 * 1000;
const CURRENT_LIMIT = 50;

const store = createBrowserStore({ dbName: 'aetherscope-climate', memoryLimit: 100 });
const current = new Map();
let pruned = false;

const placeKey = (latitude, longitude) => `${Number(latitude).toFixed(4)}|${Number(longitude).toFixed(4)}`;
const throwIfCancelled = signal => { if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError'); };

/**
 * Series of `source` for a place and period (`start`, `end`: YYYY-MM-DD), from
 * this browser or from `load()`. Adds `copy`: { storedAt, fromBrowser, stale }.
 */
export async function savedSeries({ source, latitude, longitude, start, end, signal }, load) {
  throwIfCancelled(signal);
  const key = `${source}:v1|${placeKey(latitude, longitude)}|${start}|${end}`;
  const previous = await store.readStale(key, FINAL_TTL);
  // What matters is whether the data were final when they were downloaded.
  const takenAt = previous?.storedAt ?? Date.now();
  const ttl = takenAt - Date.parse(end) >= FINAL_AFTER ? FINAL_TTL : PROVISIONAL_TTL;
  const { value, storedAt, cached, stale } = await store.cached(key, ttl, load);
  if (!pruned) { pruned = true; store.pruneExpired(); }
  return { ...value, copy: { storedAt, fromBrowser: cached, stale } };
}

/** Current conditions of a place, reused for 15 minutes. */
export async function recentConditions({ latitude, longitude, signal }, load) {
  throwIfCancelled(signal);
  const key = placeKey(latitude, longitude);
  const entry = current.get(key);
  if (entry && Date.now() - entry.storedAt < CURRENT_TTL) return entry.value;
  const value = await load();
  current.delete(key);
  current.set(key, { value, storedAt: Date.now() });
  if (current.size > CURRENT_LIMIT) current.delete(current.keys().next().value);
  return value;
}

/** Number of climate series of places kept in this browser. */
export async function countClimateData() {
  const [series, points] = await Promise.all([store.countEntries(), countPointSeries()]);
  return series + points;
}

/** Forget the climate series of every place consulted, and their coordinates. */
export async function clearClimateData() {
  current.clear();
  await Promise.all([store.clear(), clearPointSeries()]);
}
