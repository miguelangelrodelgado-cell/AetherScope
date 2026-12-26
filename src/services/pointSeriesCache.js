// Persistent cache of the NEX-GDDP-CMIP6 point series (0.24).
//
// «Proyecciones climáticas» and the ecological lab read, for one point, one
// NCSS point subset per variable and year (10 years × 2 variables = 20
// requests; the lab reads temperature only, 10). Before 0.24 nothing was kept: every visit to the same place
// downloaded them again. This cache stores each answer as received (daily
// values already converted by parsePointCsv, plus realization and dataset
// path for provenance). It does not change any request: on a miss the same
// NCSS query is made. The published v2.0 files are static, hence the long
// time-to-live; nothing is filled in or interpolated.

const DB_NAME = 'aetherscope-nex-points';
const STORE = 'series';
const SCHEMA = 'v1';
export const POINT_SERIES_TTL = 90 * 24 * 3600 * 1000;
const memory = new Map();
let dbPromise = null;

export const pointSeriesKey = ({ latitude, longitude, variable, experiment, year }) =>
  `${SCHEMA}|${variable}|${experiment}|${year}|${Number(latitude).toFixed(4)}|${Number(longitude).toFixed(4)}`;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      const idb = globalThis.indexedDB;
      if (!idb) { resolve(null); return; }
      const request = idb.open(DB_NAME, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function op(mode, run) {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Stored answer for one point/variable/experiment/year, or null. */
export async function readPointSeries(args, now = Date.now()) {
  // Without IndexedDB (private modes, tests) nothing is kept, not even in memory.
  if (!globalThis.indexedDB) return null;
  const key = pointSeriesKey(args);
  const entry = memory.get(key) ?? await op('readonly', store => store.get(key));
  if (!entry || !Array.isArray(entry.rows) || !entry.rows.length || now - entry.storedAt > POINT_SERIES_TTL) return null;
  memory.set(key, entry);
  return entry;
}

/** Store one answer as received (only when it has values). */
export async function writePointSeries(args, { rows, realization, datasetPath }, now = Date.now()) {
  if (!globalThis.indexedDB || !Array.isArray(rows) || !rows.length) return;
  const key = pointSeriesKey(args);
  const entry = { rows, realization, datasetPath, storedAt: now };
  memory.set(key, entry);
  await op('readwrite', store => store.put(entry, key));
}

/** Number of stored point series. */
export async function countPointSeries() {
  return (await op('readonly', store => store.count())) ?? 0;
}

/** Forget every stored point series. */
export async function clearPointSeries() {
  memory.clear();
  await op('readwrite', store => store.clear());
}
