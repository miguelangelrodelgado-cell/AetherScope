import { getNexGddpGlobalYear } from './nexGddpGlobal.js';
import { experimentForYear, HISTORICAL_END_YEAR } from './nexGddp.js';
import { getStaticYear, datasetEntry } from './nexDatasets.js';
import { annualFieldProblem, assertAnnualField } from './annualFieldValidation.js';
import { ThreddsRequestError } from './threddsRequest.js';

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
//   4. NASA THREDDS (unless `cacheOnly`):
//      a. through this site's server, GET /api/nex-annual (0.22): the server
//         runs the same getNexGddpGlobalYear against NASA and returns only the
//         annual summary, cached by the CDN for every visitor;
//      b. directly from this browser, as before, when the server route is
//         not available (static hosting, `vite preview`) or fails.
// Every record is validated (annualFieldValidation.js) before it is used or
// stored: incomplete or corrupt years are discarded and requested again.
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

async function dbDelete(key) {
  const db = await openDb();
  if (!db) return;
  try { db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key); } catch { /* unavailable: nothing to delete */ }
}

// ---- Server route (/api/nex-annual) ----------------------------------------
// 'unknown' until the first answer; 'unavailable' when the site has no such
// route (static hosting, `vite preview`): then the browser reads NASA itself.
// OFF by default in 0.22: the route has unit tests but has not yet been
// checked end to end against NASA from a Vercel deployment. Until then the
// browser reads NASA exactly as in 0.21. Enable it with the build variable
// VITE_NEX_SERVER_ROUTE=on (see docs/PRODUCCION-VERCEL.md).
let routeEnabled = false;
try { routeEnabled = import.meta.env?.VITE_NEX_SERVER_ROUTE === 'on'; } catch { /* not in Vite */ }
let serverRoute = routeEnabled ? 'unknown' : 'unavailable';
const SERVER_TIMEOUT_MS = 58000;
export function resetAnnualServerRoute(state = 'unknown') { serverRoute = state; }

/**
 * One year through the server. Resolves the record, or null when the browser
 * should read NASA directly (no route, network error, NASA did not answer the
 * server). Rejects only when NASA has no such file (HTTP 404 from NASA).
 */
async function fetchViaServer({ variable, year, scenario, stride, signal }) {
  if (serverRoute === 'unavailable' || typeof fetch !== 'function') return null;
  // Historical years are the same file for both scenarios: one CDN entry.
  const params = new URLSearchParams({ variable, year: String(year), scenario: year <= HISTORICAL_END_YEAR ? 'ssp245' : scenario, stride: String(stride) });
  const controller = new AbortController();
  const relay = () => controller.abort();
  signal?.addEventListener('abort', relay, { once: true });
  const timer = setTimeout(() => controller.abort(), SERVER_TIMEOUT_MS);
  let response;
  let body;
  try {
    response = await fetch(`/api/nex-annual?${params}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    body = /json/.test(response.headers.get('content-type') || '') ? await response.json() : null;
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
    return null; // network error or server timeout: try NASA from the browser
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
  if (!body || body.schema !== 1) { serverRoute = 'unavailable'; return null; }
  serverRoute = 'available';
  if (response.ok && body.record) {
    const record = assertAnnualField({ ...body.record, scenario, experiment: experimentForYear(year, scenario) }, { variable, year, scenario, stride });
    return { ...record, origin: { kind: 'thredds', via: 'server', fetchedAt: body.fetchedAt || new Date().toISOString() } };
  }
  if (body.kind === 'not-found') throw new ThreddsRequestError('not-found', body.error);
  return null; // NASA did not answer the server or answered badly: try from the browser
}

/** One year from NASA: through the server first, then directly. */
async function fetchFromNasa({ variable, year, scenario, stride, signal, catalogCache, onPhase }) {
  onPhase?.('download', 'server');
  const viaServer = await fetchViaServer({ variable, year, scenario, stride, signal });
  if (viaServer) return viaServer;
  onPhase?.('download', 'browser');
  const result = await getNexGddpGlobalYear({ variable, year, scenario, stride, signal, catalogCache, onPhase });
  onPhase?.('validate', 'browser');
  assertAnnualField(result, { variable, year, scenario, stride });
  return { ...result, origin: { kind: 'thredds', via: 'browser', fetchedAt: new Date().toISOString() } };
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
  if (!stored) return null;
  // A damaged or truncated copy in this browser is deleted and downloaded again.
  if (annualFieldProblem(stored, { variable: args.variable, year: args.year, stride: args.stride })) { dbDelete(key); return null; }
  return remember(key, stored, 'browser');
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
export async function getAnnualField({ variable, year, scenario, stride, signal, catalogCache, cacheOnly = false, useStatic = true, onPhase }) {
  const key = annualFieldKey({ variable, year, scenario, stride });
  const cached = await peekAnnualField({ variable, year, scenario, stride });
  if (cached && !(useStatic && await isOutdated(cached, { variable, year, scenario, stride }))) return cached;
  if (useStatic) {
    const fromStatic = await getStaticYear({ variable, experiment: experimentForYear(year, scenario), year, stride });
    if (fromStatic && !annualFieldProblem(fromStatic, { variable, year, stride })) {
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
      if (error.name === 'AbortError' && !signal?.aborted) return getAnnualField({ variable, year, scenario, stride, signal, catalogCache, onPhase });
      throw error;
    }
  }
  const promise = fetchFromNasa({ variable, year, scenario, stride, signal, catalogCache, onPhase })
    .then(record => {
      dbPut(key, { ...record, storedAt: new Date().toISOString() });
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
