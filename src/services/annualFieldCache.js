import { getNexGddpGlobalYear } from './nexGddpGlobal.js';
import { experimentForYear } from './nexGddp.js';
import { getStaticYear, datasetEntry } from './nexDatasets.js';

// Shared cache of the ANNUAL SUMMARIES that the global NEX-GDDP-CMIP6 view
// computes from NASA files (one record per variable, experiment, year and
// sampling). It does not change any request: on a miss it calls
// getNexGddpGlobalYear exactly as before. It only avoids asking NASA twice
// for the same file:
//   - in memory for the session (shared by "Valores del año" and the change
//     evaluation, so a year downloaded by one is reused by the other);
//   - in IndexedDB on this browser, because the published v2.0 files are
//     static and the 1981–2010 reference is the same for every scenario.
// Only derived values from NASA are stored (cell coordinates, annual
// summaries, days with data, provenance). Nothing is ever filled in.
//
// Order of sources for one year (0.13):
//   1. memory (this session)
//   2. this browser (IndexedDB) — unless a newer precomputed dataset exists
//   3. precomputed static dataset (services/nexDatasets.js), if published
//   4. NASA THREDDS (unless `cacheOnly`)
// Every result carries `origin` (where the values were computed: 'static'
// dataset or live 'thredds', with its date) and `loadedFrom` (where this
// session got it: 'memory' of an earlier step, 'browser', 'static', 'thredds').

const DB_NAME = 'geoclimate';
const STORE = 'nex-annual-fields';
const SCHEMA = 'v1';
const memory = new Map();
const inflight = new Map();
let dbPromise = null;

export const annualFieldKey = ({ variable, year, scenario, stride }) =>
  `${SCHEMA}|${variable}|${experimentForYear(year, scenario)}|${year}|${stride}`;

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

async function dbGet(key) {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function dbPut(key, value) {
  const db = await openDb();
  if (!db) return;
  try { db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key); } catch { /* storage full or unavailable: memory still works */ }
}

function remember(key, result, loadedFrom) {
  const record = { ...result, loadedFrom };
  memory.set(key, record);
  return record;
}

/** Value from memory or this browser's storage, without any network. */
export async function peekAnnualField(args) {
  const key = annualFieldKey(args);
  if (memory.has(key)) return memory.get(key);
  const stored = await dbGet(key);
  return stored ? remember(key, stored, 'browser') : null;
}

// A stored copy of a precomputed dataset is replaced when the published
// dataset version (or NASA file revision) changed.
async function isOutdated(record, args) {
  if (record.origin?.kind !== 'static') return false;
  const entry = await datasetEntry({ ...args, experiment: experimentForYear(args.year, args.scenario) });
  return Boolean(entry && entry.datasetVersion !== record.origin.datasetVersion);
}

/**
 * Annual summary for one variable/year. `cacheOnly` never contacts NASA
 * THREDDS (stored data and precomputed datasets only) and resolves null when
 * the year is not available that way.
 */
export async function getAnnualField({ variable, year, scenario, stride, signal, catalogCache, cacheOnly = false, useStatic = true }) {
  const key = annualFieldKey({ variable, year, scenario, stride });
  const cached = await peekAnnualField({ variable, year, scenario, stride });
  if (cached && !(useStatic && await isOutdated(cached, { variable, year, scenario, stride }))) return cached;
  if (useStatic) {
    const fromStatic = await getStaticYear({ variable, experiment: experimentForYear(year, scenario), year, stride });
    if (fromStatic) {
      dbPut(key, { ...fromStatic, storedAt: new Date().toISOString() });
      return remember(key, fromStatic, 'static');
    }
  }
  if (cached) return cached; // outdated copy, but no newer dataset could be read
  if (cacheOnly) return null;
  if (inflight.has(key)) {
    try {
      return await inflight.get(key);
    } catch (error) {
      // The request was started by a caller that has since cancelled it;
      // this caller still wants the year, so it asks again.
      if (error.name === 'AbortError' && !signal?.aborted) return getAnnualField({ variable, year, scenario, stride, signal, catalogCache });
      throw error;
    }
  }
  const promise = getNexGddpGlobalYear({ variable, year, scenario, stride, signal, catalogCache })
    .then(result => {
      const fetchedAt = new Date().toISOString();
      const record = { ...result, origin: { kind: 'thredds', fetchedAt } };
      dbPut(key, { ...record, storedAt: fetchedAt });
      return remember(key, record, 'thredds');
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/** Forget everything stored by this cache (memory and this browser). */
export async function clearAnnualFieldCache() {
  memory.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise(resolve => {
    try {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Approximate download size of one strided annual file (float32 values). */
export function estimateAnnualBytes(stride) {
  const offset = Math.floor(stride / 2);
  const lat = Math.floor((600 - 1 - offset) / stride) + 1;
  const lon = Math.floor((1440 - 1 - offset) / stride) + 1;
  return 365 * lat * lon * 4;
}
