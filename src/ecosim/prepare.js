// Data preparation for the ecological lab (network side). It runs ONCE per
// region and stores everything; afterwards the sliders only call the pure
// engine (engine.js) on the stored data, without external requests.
//
//   1. Climate grid (static file, NASA POWER 2001–2025) → climate of the place
//      for the envelopes.
//   2. Absolute temperature of the place (NASA NEX-GDDP-CMIP6 historical,
//      bias-corrected; same service and requests as «Predicciones NASA»),
//      used only with physiological limits.
//   3. Species of the region with most records (GBIF facets), their
//      documented thermal limits (GlobTherm) and their climate envelopes
//      (GBIF record coordinates on the grid).
import { loadGrid, climateAt, computeEnvelope, gridBounds } from './envelope.js';
import { cached, deleteCache, readCache, writeCache, TTL } from '../biodiversity/store.js';
import { regionSpecies, speciesByKey, occurrencePoints } from '../biodiversity/sources/gbif.js';
import { thermalLimits } from '../biodiversity/sources/checklists.js';
import { vernacularNames } from '../biodiversity/sources/gbif.js';
import { getNexGddpProjection } from '../services/nexGddp.js';
import { searchLocations } from '../services/geocoding.js';

// Vite serves public/ at BASE_URL; outside Vite (tests, previews) use '/'.
let BASE = '/';
try { BASE = import.meta.env?.BASE_URL ?? '/'; } catch { /* not in Vite */ }
export const GRID_PATH = 'data/climate/power-neotropics-v1.json';
// Historical decade of NEX-GDDP-CMIP6 used for the absolute baseline.
export const ABSOLUTE_PERIOD = { start: 2005, end: 2014 };
export const DEFAULT_MAX_SPECIES = 120;

let gridPromise = null;
export function climateGrid() {
  if (!gridPromise) {
    gridPromise = fetch(`${BASE}${GRID_PATH}`)
      .then(response => { if (!response.ok) throw new Error(`No se pudo leer la rejilla climática (HTTP ${response.status}).`); return response.json(); })
      .then(loadGrid)
      .catch(error => { gridPromise = null; throw error; });
  }
  return gridPromise;
}

/**
 * Point used for the climate of a region: the centre of a radius region, or
 * the municipal seat of a municipality (geocoded). Departments are too large
 * for one climate value: the lab asks for a municipality or a radius.
 */
export async function regionPoint(region, { signal } = {}) {
  if (region.kind === 'radius') return { ...region.center, basis: 'centre' };
  if (region.center) return { ...region.center, basis: 'given' };
  if (region.level !== 2) return null;
  const key = `ecosim:point:${region.gadmGid}`;
  const lookUp = () => cached(key, TTL.regions, async () => {
    const [name, parent] = region.name.match(/^(.*?)\s*\((.*)\)$/)?.slice(1) ?? [region.name, null];
    const results = await searchLocations(name, signal);
    const match = results.find(r => r.countryCode === region.country && (!parent || (r.admin1 ?? '').toLowerCase() === parent.toLowerCase()));
    return match ? { lat: match.latitude, lon: match.longitude, basis: 'municipal-seat', label: match.name } : null;
  });
  let { value, cached: fromCache } = await lookUp();
  // «Not found» is never kept: the place search may know it next time.
  if (!value) {
    await deleteCache(key);
    if (fromCache) ({ value } = await lookUp()); // stored by a version up to 0.25.0-rc.1
    if (!value) await deleteCache(key);
  }
  return value;
}

/**
 * Absolute daily-maximum temperatures of the place from NEX-GDDP-CMIP6
 * (historical). A decade with missing years is returned but not kept, so the
 * next call asks NASA for the years that failed. When NASA does not answer and
 * an expired copy is used, `copyFrom` is its date.
 */
export async function absoluteBaseline(point, { signal } = {}) {
  const key = `ecosim:absolute:${point.lat.toFixed(3)},${point.lon.toFixed(3)}|${ABSOLUTE_PERIOD.start}-${ABSOLUTE_PERIOD.end}`;
  const { value, cached: fromCache, stale, storedAt } = await cached(key, TTL.baseline, async () => {
    // An expired series must not become a reference dated today.
    const result = await getNexGddpProjection({ allowExpired: false, latitude: point.lat, longitude: point.lon, scenario: 'ssp245', startYear: ABSOLUTE_PERIOD.start, endYear: ABSOLUTE_PERIOD.end, signal, withPrecipitation: false });
    return {
      meanDailyMax: result.summary.meanDailyMaximum,
      highestDailyMax: result.summary.highestDailyMaximum,
      years: result.availableYears,
      requestedYears: result.requestedYears,
      model: result.model,
      period: `${ABSOLUTE_PERIOD.start}–${ABSOLUTE_PERIOD.end}`,
      source: 'NASA NEX-GDDP-CMIP6, simulación histórica (corregida de sesgo)'
    };
  });
  if (isPartialBaseline(value)) {
    await deleteCache(key);
    // Stored by a version up to 0.25.0-rc.1.
    if (fromCache && !stale) return absoluteBaseline(point, { signal });
  }
  return stale ? { ...value, copyFrom: storedAt } : value;
}

/** Whether an absolute baseline was computed without some years of its decade. */
export const isPartialBaseline = absolute => Boolean(absolute && absolute.years < absolute.requestedYears);

/** Climate of the place: grid values (relative comparisons) + absolute temperatures (if available). */
export async function regionBaseline(region, { signal, withAbsolute = true } = {}) {
  const point = await regionPoint(region, { signal });
  if (!point) return { point: null, climate: null, absolute: null, absoluteError: null };
  const grid = await climateGrid();
  const climate = climateAt(grid, point.lat, point.lon);
  let absolute = null;
  let absoluteError = null;
  if (withAbsolute) {
    try {
      absolute = await absoluteBaseline(point, { signal });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      absoluteError = error.message;
    }
  }
  return { point, climate, absolute, absoluteError, gridMeta: { source: grid.source, period: grid.period, citation: grid.citation, caveats: grid.caveats } };
}

/** Thermal evidence of a species in the shape the engine reads (or null). */
export function thermalEvidence(thermal) {
  if (!thermal) return null;
  return {
    ctmax: thermal.ctmax ?? null,
    usable: Boolean(thermal.usable && Number.isFinite(thermal.ctmax)),
    metric: thermal.metric ?? null,
    reference: thermal.reference,
    measuredAt: thermal.measuredAt,
    reportedName: thermal.reportedName,
    note: thermal.note ?? null,
    reason: thermal.reason ?? null,
    source: thermal.upperSource ?? 'globtherm',
    lower: thermal.lower ?? null,
    optima: thermal.optima ?? []
  };
}

/** Evidence of one species: documented thermal limit + climate envelope. */
export async function speciesEvidence(key, { grid, limits, signal }) {
  const thermal = limits?.index.get(key) ?? null;
  const points = await occurrencePoints(key, gridBounds(grid), { signal });
  const envelope = computeEnvelope(points.points, grid);
  return {
    thermalLimit: thermalEvidence(thermal),
    envelope: { ...envelope, recordsInBox: points.totalInBox, fetchedAt: points.fetchedAt }
  };
}

/**
 * Species of a prepared region with the thermal traits of the files shipped
 * with THIS version (0.25): data prepared with an earlier version keeps its
 * envelopes and gains the newer documented traits without a new download.
 */
export function withCurrentTraits(species, limits) {
  if (!limits?.index || !species) return species;
  return species.map(item => {
    const thermal = limits.index.get(item.key);
    const current = thermalEvidence(thermal);
    if (!current && !item.evidence?.thermalLimit) return item;
    return { ...item, evidence: { ...item.evidence, thermalLimit: current } };
  });
}

/**
 * Prepare a region: baseline + the `maxSpecies` species with most records
 * (fauna and flora) with their evidence. `onProgress(done, total)`.
 * The result is stored, so reopening the lab needs no requests.
 */
const preparedKey = (region, maxSpecies) => `ecosim:prepared:${region.id}|${region.gadmGid ?? `${region.center?.lat},${region.center?.lon},${region.radiusKm}`}|${maxSpecies}`;

/** A municipality prepared while the place search did not find it: it has no climate yet. */
const lacksPlace = (region, stored) => region.level === 2 && !stored.point;

/** Prepared data of a region already stored in this browser, without any request (or null). */
export async function peekPrepared(region, { maxSpecies = DEFAULT_MAX_SPECIES } = {}) {
  const hit = await readCache(preparedKey(region, maxSpecies), TTL.occurrences);
  if (!hit) return null;
  const stored = { ...hit.value, preparedAt: hit.storedAt, fromCache: true };
  if (!lacksPlace(region, hit.value)) return { ...stored, complete: true };
  const count = hit.value.species.length;
  return { ...stored, complete: false, progress: { done: count, total: count } };
}

/**
 * Ask NASA again for the absolute baseline of an already prepared region
 * (when NEX-GDDP-CMIP6 did not answer the first time) and store the result.
 */
export async function retryAbsolute(region, prepared, { maxSpecies = DEFAULT_MAX_SPECIES, signal } = {}) {
  if (!prepared?.point) return prepared;
  const absolute = await absoluteBaseline(prepared.point, { signal });
  const { preparedAt, fromCache, complete, progress, failures, ...stored } = prepared;
  const next = { ...stored, baseline: { ...stored.baseline, absolute }, absoluteError: null };
  if (complete === false) {
    // Unfinished preparation: update the manifest; the species stay as they are.
    const manifest = await readCache(jobKey(region, maxSpecies), TTL.occurrences);
    if (manifest) {
      const summary = { ...manifest.value.summary, baseline: next.baseline, absoluteError: null };
      await writeCache(jobKey(region, maxSpecies), { ...manifest.value, summary }, Date.now(), TTL.occurrences);
    }
    return { ...next, complete: false, progress, failures, fromCache: false };
  }
  const entry = await writeCache(preparedKey(region, maxSpecies), next, Date.now(), TTL.occurrences);
  return { ...next, complete: true, preparedAt: entry.storedAt, fromCache: false };
}

const jobKey = (region, maxSpecies) => `ecosim:job:${preparedKey(region, maxSpecies).slice('ecosim:prepared:'.length)}`;
const speciesEntryKey = (region, maxSpecies, key) => `${jobKey(region, maxSpecies)}|sp:${key}`;

async function evidenceFor(item, { grid, limits, signal }) {
  const [taxon, names, evidence] = await Promise.all([
    speciesByKey(item.key, { signal }),
    vernacularNames(item.key, { signal }).catch(error => { if (error.name === 'AbortError') throw error; return { es: [], en: [] }; }),
    speciesEvidence(item.key, { grid, limits, signal })
  ]);
  return { id: taxon.id, key: item.key, canonicalName: taxon.canonicalName, group: taxon.group, commonNames: names, recordsInRegion: item.count, includedFor: item.includedFor ?? null, evidence };
}

const placeSummary = baseline => ({
  baseline: { ...baseline.climate, absolute: baseline.absolute, point: baseline.point },
  point: baseline.point,
  absoluteError: baseline.absoluteError,
  gridMeta: baseline.gridMeta
});

function assemble(manifest, species) {
  const sorted = [...species].sort((a, b) => b.recordsInRegion - a.recordsInRegion);
  return { ...manifest.summary, species: sorted };
}

/**
 * Partially prepared region (0.24): what an interrupted preparation left in
 * this browser, or null. { ...prepared, complete: false, progress: { done, total } }.
 */
export async function peekPartial(region, { maxSpecies = DEFAULT_MAX_SPECIES } = {}) {
  const manifest = await readCache(jobKey(region, maxSpecies), TTL.occurrences);
  if (!manifest) return null;
  const { chosen } = manifest.value;
  const entries = await Promise.all(chosen.map(item => readCache(speciesEntryKey(region, maxSpecies, item.key), TTL.occurrences)));
  const species = entries.filter(Boolean).map(entry => entry.value);
  return { ...assemble(manifest.value, species), complete: false, progress: { done: species.length, total: chosen.length }, preparedAt: manifest.storedAt, fromCache: true };
}

/**
 * Prepare a region: baseline + the `maxSpecies` species with most records
 * (fauna and flora) with their evidence. Resumable (0.24): the list of chosen
 * species is stored first and EACH species as soon as it is ready, so an
 * interrupted preparation continues where it stopped and what is ready can be
 * used meanwhile (`onPartial`). The complete result is stored as before, so
 * reopening the lab needs no requests.
 *   onProgress(done, total)       species ready / chosen
 *   onPartial(prepared)           partial result after each species (throttled by the caller)
 *   job                           optional download job (services/downloadJob.js) for real counters
 */
export async function prepareRegion(region, { maxSpecies = DEFAULT_MAX_SPECIES, signal, onProgress, onPartial, job } = {}) {
  const key = preparedKey(region, maxSpecies);
  const done = await readCache(key, TTL.occurrences);
  if (done && !lacksPlace(region, done.value)) return { ...done.value, complete: true, preparedAt: done.storedAt, fromCache: true };

  const [grid, limits] = await Promise.all([climateGrid(), thermalLimits()]);
  // 1. Manifest: chosen species and the region summary (baseline), stored once.
  let manifest = (await readCache(jobKey(region, maxSpecies), TTL.occurrences))?.value;
  if (!manifest) {
    const [baseline, list] = await Promise.all([
      regionBaseline(region, { signal }),
      regionSpecies(region, { group: 'all', signal })
    ]);
    // The species with most records, plus (0.25) every species of the zone
    // with documented thermal traits, whatever its rank: in real zones the
    // most recorded species (birds, plants) rarely have measured limits.
    const top = list.species.slice(0, maxSpecies);
    const withTraits = list.species.slice(maxSpecies).filter(item => limits?.index?.has(item.key)).map(item => ({ ...item, includedFor: 'thermal-traits' }));
    manifest = {
      chosen: [...top, ...withTraits],
      summary: {
        regionId: region.id,
        ...placeSummary(baseline),
        limitsMeta: limits.meta,
        speciesInRegion: list.species.length,
        truncated: list.truncated
      }
    };
    await writeCache(jobKey(region, maxSpecies), manifest, Date.now(), TTL.occurrences);
  } else if (lacksPlace(region, manifest.summary)) {
    // Look the place up again; the chosen species stay as they are.
    manifest = { ...manifest, summary: { ...manifest.summary, ...placeSummary(await regionBaseline(region, { signal })) } };
    await writeCache(jobKey(region, maxSpecies), manifest, Date.now(), TTL.occurrences);
  }
  const { chosen } = manifest;

  // 2. Species already prepared by an earlier, interrupted run.
  const species = [];
  const todo = [];
  const stored = await Promise.all(chosen.map(item => readCache(speciesEntryKey(region, maxSpecies, item.key), TTL.occurrences)));
  stored.forEach((entry, index) => { if (entry) species.push(entry.value); else todo.push(chosen[index]); });
  job?.request(chosen.length);
  if (species.length) { job?.receive(species.length, { cached: true }); job?.process(species.length); }
  onProgress?.(species.length, chosen.length);
  if (species.length) onPartial?.({ ...assemble(manifest, species), complete: false, progress: { done: species.length, total: chosen.length } });

  // 3. The rest, three at a time; each one stored as soon as it is ready.
  const failures = [];
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) throw new DOMException('Preparación cancelada', 'AbortError');
      const item = queue.shift();
      try {
        const entry = await evidenceFor(item, { grid, limits, signal });
        job?.receive(); job?.process();
        await writeCache(speciesEntryKey(region, maxSpecies, item.key), entry, Date.now(), TTL.occurrences);
        job?.store();
        species.push(entry);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        job?.fail(error);
        failures.push({ key: item.key, message: error.message });
      }
      onProgress?.(species.length, chosen.length);
      onPartial?.({ ...assemble(manifest, species), complete: false, progress: { done: species.length, total: chosen.length } });
    }
  };
  await Promise.all(Array.from({ length: 3 }, worker));

  // 4. Complete: stored whole, as in 0.22. With failures: the partial result,
  //    and the next run retries only the species that failed.
  if (failures.length) {
    return { ...assemble(manifest, species), complete: false, progress: { done: species.length, total: chosen.length }, failures, fromCache: false };
  }
  const value = assemble(manifest, species);
  const entry = await writeCache(key, value, Date.now(), TTL.occurrences);
  return { ...value, complete: true, preparedAt: entry.storedAt, fromCache: false };
}
