// Precomputed, versioned NEX-GDDP-CMIP6 annual datasets ("conjuntos
// precalculados") served as static files (public/data/nex/v1/…).
//
// What is stored: exactly the annual summaries that the global view computes
// from NASA files with getNexGddpGlobalYear (same requests, same conversions,
// same code): per sampled cell and year, txm/txx/txge35/days for tasmax and
// prTotal/days for pr, plus the provenance of every year (NASA file revision,
// transport, request URL) and the generation date. Nothing is estimated.
//
// Files are generated OUTSIDE the browser with scripts/build-nex-datasets.mjs
// (a machine that can reach NASA THREDDS) and committed/deployed. The app
// reads them before contacting THREDDS. If a file or year is missing the app
// falls back to NASA THREDDS as before.
//
// One file per variable / experiment / decade / sampling, so the app only
// downloads what the current selection needs (a few kB each).

import { decadeFor, yearsOf } from '../science/changeEvaluation.js';

export const DATASET_FORMAT = 'geoclimate-nex-annual';
export const MANIFEST_FORMAT = 'geoclimate-nex-manifest';
export const DATASET_SCHEMA = 1;
export const DATASET_ROOT = 'data/nex/v1';

// Stored precision: far below the model's own precision and below anything
// displayed (°C to 1 decimal, mm to 0 decimals), so results do not change.
const FIELDS = {
  tasmax: [['txm', 4], ['txx', 4], ['txge35', 0], ['days', 0]],
  pr: [['prTotal', 3], ['days', 0]]
};
export const fieldsFor = variable => FIELDS[variable].map(([name]) => name);

export function datasetPath({ variable, experiment, year, stride }) {
  const { start, end } = decadeFor(year);
  return `${variable}/${experiment}/s${stride}/${start}-${end}.json`;
}

const round = (value, digits) => (Number.isFinite(value) ? Number(value.toFixed(digits)) : null);
const cellId = (lat, lon) => `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;

/**
 * Build one dataset file from per-year results of getNexGddpGlobalYear.
 * @param {object} args
 * @param {Map<number, object>} args.results year → service result
 * @param {Map<number, string>} [args.missing] year → reason the year is not available
 */
export function encodeDataset({ variable, experiment, stride, decade, results, missing = new Map(), datasetVersion, generatedAt, generator }) {
  const fields = FIELDS[variable];
  const cells = new Map();
  for (const result of results.values()) {
    for (const cell of result.cells) {
      const id = cellId(cell.lat, cell.lon);
      if (!cells.has(id)) cells.set(id, [round(cell.lat, 3), round(cell.lon, 3)]);
    }
  }
  const grid = [...cells.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const index = new Map(grid.map(([id], i) => [id, i]));
  const years = {};
  for (const [year, result] of [...results.entries()].sort((a, b) => a[0] - b[0])) {
    const values = new Array(grid.length).fill(null);
    for (const cell of result.cells) values[index.get(cellId(cell.lat, cell.lon))] = fields.map(([name, digits]) => round(cell[name], digits));
    years[year] = {
      revision: result.revision,
      transport: result.transport,
      source: result.source,
      timeCount: result.timeCount,
      sampledCells: result.sampledCells,
      realization: result.realization,
      values
    };
  }
  const first = results.values().next().value;
  return {
    format: DATASET_FORMAT,
    schema: DATASET_SCHEMA,
    datasetVersion,
    generatedAt,
    generator,
    source: {
      provider: 'NASA NEX-GDDP-CMIP6',
      server: 'https://ds.nccs.nasa.gov/thredds',
      model: first?.model,
      realization: first?.realization
    },
    variable,
    experiment,
    stride,
    spacing: first?.spacing,
    decade: { start: decade.start, end: decade.end },
    fields: fields.map(([name]) => name),
    grid: grid.map(([, latLon]) => latLon),
    years,
    missingYears: Object.fromEntries([...missing.entries()].map(([year, reason]) => [year, reason]))
  };
}

/** One year of a dataset file, in the same shape as getNexGddpGlobalYear. */
export function decodeDatasetYear(file, year) {
  if (file?.format !== DATASET_FORMAT || file.schema !== DATASET_SCHEMA) throw new Error('Formato de conjunto precalculado no reconocido.');
  const record = file.years?.[year];
  if (!record) return null;
  const cells = [];
  record.values.forEach((values, i) => {
    if (!values) return;
    const [lat, lon] = file.grid[i];
    const cell = { lat, lon };
    file.fields.forEach((name, k) => { cell[name] = values[k]; });
    cells.push(cell);
  });
  return {
    year: Number(year),
    experiment: file.experiment,
    model: file.source.model,
    realization: record.realization ?? file.source.realization,
    revision: record.revision,
    variable: file.variable,
    stride: file.stride,
    spacing: file.spacing,
    timeCount: record.timeCount,
    sampledCells: record.sampledCells,
    cells,
    transport: record.transport,
    source: record.source,
    origin: { kind: 'static', datasetVersion: file.datasetVersion, generatedAt: file.generatedAt }
  };
}

/**
 * Fetch every year of one decade file with `fetchYear(year)` (in the
 * generator, getNexGddpGlobalYear). Years that NASA does not have are listed
 * as missing; connectivity errors abort, so a file is never written with
 * holes caused by a bad connection.
 */
export async function buildDataset({ variable, experiment, stride, decade, fetchYear, isConnectivityError, datasetVersion, generatedAt, generator, onYear }) {
  const results = new Map();
  const missing = new Map();
  const years = yearsOf(decade).filter(year => (experiment === 'historical' ? year >= 1950 && year <= 2014 : year >= 2015 && year <= 2100));
  for (const year of years) {
    try {
      results.set(year, await fetchYear(year));
      onYear?.(year, 'ok');
    } catch (error) {
      if (isConnectivityError?.(error)) throw error;
      missing.set(year, error.message);
      onYear?.(year, error.message);
    }
  }
  if (!results.size) return null;
  return encodeDataset({ variable, experiment, stride, decade, results, missing, datasetVersion, generatedAt, generator });
}

// ---------------------------------------------------------------- reading

const MANIFEST_TIMEOUT_MS = 6000;
const FILE_TIMEOUT_MS = 20000;
const MANIFEST_STORAGE_KEY = 'geoclimate:nex-manifest';
let manifestPromise = null;
const filePromises = new Map();

function baseUrl() {
  // Vite serves public/ at BASE_URL; outside Vite (tests, previews) use '/'.
  let base = '/';
  try { base = import.meta.env?.BASE_URL ?? '/'; } catch { /* not in Vite */ }
  const origin = globalThis.location?.href ?? 'http://localhost/';
  return new URL(base, origin).href;
}

async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-cache' });
    if (!response.ok) return null;
    const text = await response.text();
    // A host that rewrites unknown paths to index.html must not be read as data.
    if (!text.trim().startsWith('{')) return null;
    return JSON.parse(text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Manifest of available datasets, or null. Falls back to the last one seen. */
export function loadManifest() {
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    const fresh = await fetchJson(new URL(`${DATASET_ROOT}/manifest.json`, baseUrl()).href, MANIFEST_TIMEOUT_MS);
    if (fresh?.format === MANIFEST_FORMAT) {
      try { globalThis.localStorage?.setItem(MANIFEST_STORAGE_KEY, JSON.stringify(fresh)); } catch { /* storage unavailable */ }
      return { ...fresh, offline: false };
    }
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(MANIFEST_STORAGE_KEY) || 'null');
      if (saved?.format === MANIFEST_FORMAT) return { ...saved, offline: true };
    } catch { /* storage unavailable */ }
    return null;
  })();
  return manifestPromise;
}

/** Manifest entry for a selection, or null. */
export async function datasetEntry(args) {
  const manifest = await loadManifest();
  const path = datasetPath(args);
  const entry = manifest?.files?.[path];
  // Each file keeps its own dataset version (a run may rebuild only some files).
  return entry && entry.years?.includes(Number(args.year)) ? { ...entry, path, datasetVersion: entry.datasetVersion ?? manifest.datasetVersion } : null;
}

/** One year from the precomputed datasets, or null when not available. */
export async function getStaticYear({ variable, experiment, year, stride }) {
  const entry = await datasetEntry({ variable, experiment, year, stride });
  if (!entry) return null;
  const url = new URL(`${DATASET_ROOT}/${entry.path}`, baseUrl()).href;
  if (!filePromises.has(url)) {
    const promise = fetchJson(url, FILE_TIMEOUT_MS).then(file => {
      if (!file) filePromises.delete(url); // allow a later retry
      return file;
    });
    filePromises.set(url, promise);
  }
  const file = await filePromises.get(url);
  if (!file) return null;
  try {
    return decodeDatasetYear(file, year);
  } catch {
    return null;
  }
}

/** Test helper: forget the manifest and files read in this session. */
export function resetDatasetSession() {
  manifestPromise = null;
  filePromises.clear();
}
