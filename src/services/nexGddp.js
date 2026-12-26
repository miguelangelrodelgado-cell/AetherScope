import { threddsFetch, isConnectivityError, ThreddsRequestError } from './threddsRequest.js';
import { savedPointSeries } from './pointSeriesCache.js';

export const THREDDS_ROOT = 'https://ds.nccs.nasa.gov/thredds';
export const DATASET_ROOT = 'AMES/NEX/GDDP-CMIP6';
const THREDDS_NCSS_BASE = `${THREDDS_ROOT}/ncss/grid/${DATASET_ROOT}`;
const THREDDS_CATALOG_BASE = `${THREDDS_ROOT}/catalog/${DATASET_ROOT}`;
export const MODEL = 'ACCESS-CM2';
const REALIZATION = 'r1i1p1f1';
const MAX_CONCURRENT_REQUESTS = 3;
const VALID_SCENARIOS = new Set(['ssp245', 'ssp585']);
export const HISTORICAL_END_YEAR = 2014;
export const DATA_START_YEAR = 1950;
export const DATA_END_YEAR = 2100;
export const VALID_SCENARIO_IDS = ['ssp245', 'ssp585'];

/** NEX tasmax is in kelvin. */
export const kelvinToCelsius = kelvin => kelvin - 273.15;
/** NEX pr is a daily mean rate in kg m-2 s-1; 1 kg m-2 of liquid water = 1 mm. */
export const precipitationRateToMmPerDay = rate => rate * 86400;
/** Plausibility filters applied before any summary (unchanged since v0.6). */
export const isValidDailyCelsius = value => Number.isFinite(value) && value > -100 && value < 80;
export const isValidDailyMm = value => Number.isFinite(value) && value >= 0 && value < 2000;
/** Experiment that holds a given year: historical up to 2014, the chosen SSP from 2015. */
export const experimentForYear = (year, scenario) => (year <= HISTORICAL_END_YEAR ? 'historical' : scenario);
// Try v2.0 first when NASA's catalog exposes it, then the public v1.x
// revisions documented by the NCCS THREDDS archive. The catalog remains
// authoritative: a suffix is never treated as proof that a file exists.
const FILE_REVISIONS = ['v2.0', 'v1.2', 'v1.1', 'v1.0', ''];

function detectCsvDelimiter(line) {
  const candidates = [',', ';', '\t'];
  return candidates
    .map(delimiter => ({
      delimiter,
      count: (line.match(new RegExp(delimiter === '\t' ? '\\t' : `\\${delimiter}`, 'g')) || []).length
    }))
    .sort((a, b) => b.count - a.count)[0].delimiter;
}

function parseCsvLine(line, delimiter = ',') {
  const cells = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

function normalizeCsvHeader(value) {
  return String(value || '')
    .replace(/^\uFEFF/, '')
    .replace(/^\s*"|"\s*$/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s*\[[^\]]*\]\s*$/g, '')
    .replace(/\s+/g, '_');
}

function isTimeHeader(value) {
  return /^(time|date|datetime|timestamp)(?:$|[_[(])/i.test(value);
}

function isVariableHeader(value, variable) {
  const escaped = variable.toLowerCase();
  return value === escaped || value.startsWith(`${escaped}_`) || value.startsWith(`${escaped}[`);
}

export function parsePointCsv(csv, variable) {
  const source = String(csv || '').replace(/^\uFEFF/, '').trim();
  if (!source) throw new Error(`NASA THREDDS devolvió una respuesta vacía para ${variable}.`);

  // A successful HTTP response can still contain an HTML/JSON error page.
  if (/^<(?:!doctype\s+html|html|\?xml)/i.test(source)) {
    throw new Error(`NASA THREDDS respondió con un documento HTML/XML en vez de datos CSV para ${variable}. Respuesta: ${source.slice(0, 180).replace(/\s+/g, ' ')}`);
  }

  const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const headerCandidates = [];

  // NCSS may prepend comment/metadata lines. Find the actual tabular header
  // instead of assuming it is the first non-comment line.
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.startsWith('#')) continue;
    const delimiter = detectCsvDelimiter(line);
    const cells = parseCsvLine(line, delimiter).map(normalizeCsvHeader);
    const timeIndex = cells.findIndex(isTimeHeader);
    const valueIndex = cells.findIndex(value => isVariableHeader(value, variable));
    if (timeIndex >= 0 && valueIndex >= 0) {
      headerCandidates.push({ index, delimiter, cells, timeIndex, valueIndex });
      break;
    }
  }

  if (!headerCandidates.length) {
    const visibleLines = lines.filter(line => !line.startsWith('#')).slice(0, 3).join(' | ');
    throw new Error(
      `El CSV de NASA THREDDS no contiene columnas reconocibles para ${variable} y tiempo. ` +
      `Primeras líneas recibidas: ${visibleLines.slice(0, 260) || '(sin contenido tabular)'}`
    );
  }

  const { index: headerIndex, delimiter, timeIndex, valueIndex } = headerCandidates[0];
  const rows = [];
  for (const line of lines.slice(headerIndex + 1)) {
    if (line.startsWith('#')) continue;
    const cells = parseCsvLine(line, delimiter);
    const dateText = String(cells[timeIndex] || '').replace(/^"|"$/g, '').trim();
    const rawText = String(cells[valueIndex] || '').replace(/^"|"$/g, '').trim();
    const raw = Number(rawText);
    if (!dateText || !Number.isFinite(Date.parse(dateText)) || !Number.isFinite(raw) || Math.abs(raw) > 1e20) continue;
    rows.push({ date: dateText.slice(0, 10), raw });
  }

  if (!rows.length) {
    throw new Error(`NASA THREDDS incluyó las columnas de ${variable} y tiempo, pero no devolvió valores diarios numéricos válidos.`);
  }
  return rows;
}

function getRevisionRank(fileName) {
  if (fileName.includes('_v2.0.nc')) return 5;
  if (fileName.includes('_v1.2.nc')) return 4;
  if (fileName.includes('_v1.1.nc')) return 3;
  if (fileName.includes('_v1.0.nc')) return 2;
  return 1;
}

export function getFileName(path) {
  const clean = String(path || '').split(/[?#]/, 1)[0].replace(/\\/g, '/');
  return clean.slice(clean.lastIndexOf('/') + 1);
}

function stripDatasetRoot(path) {
  let normalized = String(path || '').trim();
  try { normalized = decodeURIComponent(normalized); } catch { /* retain original */ }
  normalized = normalized.replaceAll('&amp;', '&');

  // Catalogs can expose an absolute URL, a full THREDDS urlPath, or a path
  // relative to the dataset root. Normalize all of them to the path expected
  // by /ncss/grid/AMES/NEX/GDDP-CMIP6/.
  const marker = `/${DATASET_ROOT}/`;
  const markerIndex = normalized.indexOf(marker);
  if (markerIndex >= 0) normalized = normalized.slice(markerIndex + marker.length);
  else if (normalized.startsWith(`${DATASET_ROOT}/`)) normalized = normalized.slice(DATASET_ROOT.length + 1);
  else if (normalized.startsWith('/')) normalized = normalized.slice(1);

  // If a catalog gives a THREDDS service URL, keep only its dataset path.
  normalized = normalized.replace(/^.*\/thredds\/(?:catalog|fileServer|ncss\/grid)\//i, '');
  // THREDDS urlPath values often start with AMES/NEX/GDDP-CMIP6 (without a leading slash).
  const rootPrefix = `${DATASET_ROOT}/`;
  if (normalized.startsWith(rootPrefix)) normalized = normalized.slice(rootPrefix.length);
  return normalized;
}

function getCandidateFileNames({ variable, scenario, realization, year }) {
  const stem = `${variable}_day_${MODEL}_${scenario}_${realization}_gn_${year}`;
  return FILE_REVISIONS.map(revision => `${stem}${revision ? `_${revision}` : ''}.nc`);
}

function extractCatalogDatasets(catalogText) {
  const datasets = [];
  const tags = catalogText.match(/<dataset\b[^>]*>/gi) || [];

  // THREDDS XML catalog: each NetCDF entry normally exposes urlPath.
  for (const tag of tags) {
    const attributes = {};
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)) {
      attributes[match[1].toLowerCase()] = match[2]
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>');
    }

    const urlPath = attributes.urlpath || '';
    const name = attributes.name || urlPath.split('/').pop() || '';
    if (urlPath || /\.nc$/i.test(name)) datasets.push({ name, urlPath });
  }

  // Some THREDDS deployments expose the file listing in catalog.html but
  // the XML catalog is unavailable to browser clients. Read its dataset links too.
  const links = catalogText.match(/href\s*=\s*["'][^"']+["']/gi) || [];
  for (const link of links) {
    const datasetMatch = link.match(/[?&]dataset=([^&"']+)/i);
    if (!datasetMatch) continue;
    let urlPath = datasetMatch[1];
    try { urlPath = decodeURIComponent(urlPath.replaceAll('&amp;', '&')); } catch { /* keep raw path */ }
    urlPath = urlPath.replaceAll('&amp;', '&');
    const name = urlPath.split('/').pop();
    if (name && /\.nc$/i.test(name)) datasets.push({ name, urlPath });
  }

  // Last-resort extraction for catalog HTML/XML variants that render the
  // NetCDF filename as text but omit a conventional dataset query link.
  const expectedStem = /(?:tasmax|pr)_day_ACCESS-CM2_[a-z0-9]+_r\d+i\d+p\d+f\d+_gn_\d{4}(?:_v(?:1\.[012]|2\.0))?\.nc/gi;
  for (const match of catalogText.matchAll(expectedStem)) {
    const name = match[0];
    if (!datasets.some(item => item.name === name)) datasets.push({ name, urlPath: '' });
  }

  const unique = new Map();
  for (const item of datasets) unique.set(item.urlPath || item.name, item);
  return [...unique.values()];
}

function extractRealizations(catalogText) {
  const matches = catalogText.match(/r\d+i\d+p\d+f\d+/gi) || [];
  return [...new Set(matches.map(value => value.toLowerCase()))];
}

async function discoverRealization({ scenario, signal, catalogCache }) {
  const key = `realization/${scenario}`;
  if (!catalogCache.has(key)) {
    const catalogBase = `${THREDDS_CATALOG_BASE}/${MODEL}/${scenario}`;
    const promise = (async () => {
      try {
        const text = await fetchCatalogText(catalogBase, signal);
        const realizations = extractRealizations(text);
        if (!realizations.length) return REALIZATION;
        // Prefer the configured realization when it is actually listed; otherwise
        // use the first realization published by NASA for this model/scenario.
        return realizations.includes(REALIZATION.toLowerCase())
          ? REALIZATION
          : realizations[0];
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        return REALIZATION;
      }
    })();
    catalogCache.set(key, promise);
  }
  return catalogCache.get(key);
}

async function fetchCatalogText(catalogBase, signal) {
  const headers = { Accept: 'application/xml,text/xml,text/html;q=0.9,*/*;q=0.8' };
  // Same two requests as before (XML, then HTML), now through threddsFetch for
  // diagnosis, retries and the shared limit. No connection: stop here.
  try {
    const xmlResponse = await threddsFetch(`${catalogBase}/catalog.xml`, { signal, headers, label: 'Catálogo THREDDS', timeoutMs: 30000 });
    const xml = await xmlResponse.text();
    if (xml.trim()) return xml;
  } catch (error) {
    if (error.name === 'AbortError' || isConnectivityError(error)) throw error;
  }
  try {
    const htmlResponse = await threddsFetch(`${catalogBase}/catalog.html`, { signal, headers, label: 'Catálogo THREDDS (HTML)', timeoutMs: 30000 });
    return htmlResponse.text();
  } catch (error) {
    if (error.name === 'AbortError' || isConnectivityError(error)) throw error;
    return '';
  }
}

async function discoverCatalogFile({ variable, scenario, realization, year, signal, catalogCache }) {
  const catalogKey = `${scenario}/${realization}/${variable}`;
  if (!catalogCache.has(catalogKey)) {
    const catalogBase = `${THREDDS_CATALOG_BASE}/${MODEL}/${scenario}/${realization}/${variable}`;
    const catalogPromise = (async () => {
      try {
        const catalogText = await fetchCatalogText(catalogBase, signal);
        return catalogText ? extractCatalogDatasets(catalogText) : [];
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        // Catalog discovery is an enhancement; direct candidates remain a fallback.
        return [];
      }
    })();

    catalogCache.set(catalogKey, catalogPromise);
  }

  let datasets;
  try {
    datasets = await catalogCache.get(catalogKey);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return null;
  }

  const yearPattern = new RegExp(`_${year}(?:_v(?:1\\.[012]|2\\.0))?\\.nc$`, 'i');
  const matches = datasets
    .filter(item => yearPattern.test(getFileName(item.name)) || yearPattern.test(getFileName(item.urlPath)))
    .sort((a, b) => getRevisionRank(getFileName(b.name || b.urlPath)) - getRevisionRank(getFileName(a.name || a.urlPath)));

  if (!matches.length) return null;

  const selected = matches[0];
  if (selected.urlPath) return stripDatasetRoot(selected.urlPath);
  return `${MODEL}/${scenario}/${realization}/${variable}/${selected.name}`;
}

function buildNcssUrl({ datasetPath, latitude, longitude, variable, year }) {
  const url = new URL(`${THREDDS_NCSS_BASE}/${datasetPath}`);
  url.search = new URLSearchParams({
    var: variable,
    point: 'true',
    latitude: String(latitude),
    longitude: String(longitude),
    time_start: `${year}-01-01T12:00:00Z`,
    time_end: `${year}-12-31T12:00:00Z`,
    timeStride: '1',
    accept: 'csv'
  }).toString();
  return url.toString();
}

/**
 * Candidate dataset paths for one variable and year, in priority order: the
 * file announced by the THREDDS catalog first, then the known revisions as a
 * fallback. Shared by the point series and the global view.
 */
export async function resolveDatasetPaths({ variable, scenario, year, signal, catalogCache = new Map() }) {
  const realization = await discoverRealization({ scenario, signal, catalogCache });
  const candidates = getCandidateFileNames({ variable, scenario, realization, year });
  const catalogPath = await discoverCatalogFile({
    variable,
    scenario,
    realization,
    year,
    signal,
    catalogCache
  });

  const candidatePaths = [];
  if (catalogPath) candidatePaths.push(catalogPath);

  for (const fileName of candidates) {
    candidatePaths.push(`${MODEL}/${scenario}/${realization}/${variable}/${fileName}`);
  }
  return { realization, paths: [...new Set(candidatePaths)] };
}

async function fetchVariable({
  latitude,
  longitude,
  variable,
  scenario,
  year,
  signal,
  catalogCache
}) {
  const { realization, paths: uniquePaths } = await resolveDatasetPaths({ variable, scenario, year, signal, catalogCache });
  const attempted = [];

  for (const datasetPath of uniquePaths) {
    if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');

    const url = buildNcssUrl({
      datasetPath,
      latitude,
      longitude,
      variable,
      year
    });

    let response;
    try {
      response = await threddsFetch(url, {
        signal,
        headers: { Accept: 'text/csv' },
        label: `NCSS ${variable} ${year}`,
        timeoutMs: 120000
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      // A 404 may mean that this revision is absent. Try the other catalog revisions.
      // Other errors are not treated as filename variants.
      if (error.kind === 'not-found') {
        attempted.push(`${datasetPath.split('/').pop()} (HTTP 404)`);
        continue;
      }
      throw error;
    }

    const csv = await response.text();
    return { rows: parsePointCsv(csv, variable), realization, datasetPath };
  }

  throw new Error(
    `NASA THREDDS no encontró ${variable} para ${MODEL}/${scenario}/${realization} en ${year}. Se probaron v2.0, v1.2, v1.1, v1.0 y el nombre sin sufijo: ${attempted.join(', ')}. El catálogo consultado fue ${THREDDS_CATALOG_BASE}/${MODEL}/${scenario}/${realization}/${variable}/catalog.xml. La revisión disponible depende de lo que publique el catálogo en el momento de la consulta.`
  );
}

// `precipitationRows` is null when precipitation was not requested.
function summarizeYear(year, temperatureRows, precipitationRows) {
  const temperaturesC = temperatureRows
    .map(row => kelvinToCelsius(row.raw))
    .filter(isValidDailyCelsius);

  // NEX pr is a daily mean precipitation rate in kg m-2 s-1.
  // For liquid-water equivalent, 1 kg m-2 = 1 mm.
  const dailyPrecipitationMm = precipitationRows
    ?.map(row => precipitationRateToMmPerDay(row.raw))
    .filter(isValidDailyMm) ?? null;

  if (!temperaturesC.length || dailyPrecipitationMm?.length === 0) {
    throw new Error(`No hay suficientes datos válidos para resumir el año ${year}.`);
  }

  return {
    year,
    meanDailyMaximum: temperaturesC.reduce((sum, value) => sum + value, 0) / temperaturesC.length,
    absoluteDailyMaximum: Math.max(...temperaturesC),
    annualPrecipitation: dailyPrecipitationMm?.reduce((sum, value) => sum + value, 0) ?? null,
    temperatureDays: temperaturesC.length,
    precipitationDays: dailyPrecipitationMm?.length ?? null
  };
}

async function runWithConcurrency(items, limit, worker, signal, onProgress) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let completed = 0;

  async function runWorker() {
    while (true) {
      if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;

      try {
        results[index] = await worker(items[index]);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        results[index] = { error };
      }
      completed += 1;
      onProgress?.(completed, items.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()));
  return results;
}

/**
 * Annual summaries of one point for up to 10 years. With
 * `withPrecipitation: false` only tasmax is requested (half the files) and
 * the precipitation fields are null. When NASA does not answer, expired
 * copies of this browser are used and `copyFrom` holds the date of the oldest
 * (null otherwise); with `allowExpired: false` they are not used.
 */
export async function getNexGddpProjection({
  latitude,
  longitude,
  scenario,
  startYear,
  endYear,
  signal,
  onProgress,
  withPrecipitation = true,
  allowExpired = true
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const firstYear = Number(startYear);
  const lastYear = Number(endYear);

  if (!Number.isFinite(lat) || lat < -60 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('NEX-GDDP-CMIP6 cubre latitudes entre 60° S y 90° N. Verifica las coordenadas seleccionadas.');
  }
  if (!VALID_SCENARIOS.has(scenario)) {
    throw new Error('Selecciona un escenario climático SSP2-4.5 o SSP5-8.5.');
  }
  if (!Number.isInteger(firstYear) || !Number.isInteger(lastYear) ||
      firstYear < DATA_START_YEAR || lastYear > DATA_END_YEAR || firstYear > lastYear || lastYear - firstYear > 9) {
    throw new Error('Selecciona un periodo válido entre 1950 y 2100, con un máximo de 10 años por consulta.');
  }

  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
  // NEX-GDDP-CMIP6 separates the historical simulation (1950–2014)
  // from future SSP experiments (2015–2100). Route each year to its
  // corresponding NASA catalog rather than treating the whole period as one SSP.
  const jobs = years.flatMap(year => {
    const yearScenario = experimentForYear(year, scenario);
    return [
      { year, scenario: yearScenario, variable: 'tasmax' },
      ...(withPrecipitation ? [{ year, scenario: yearScenario, variable: 'pr' }] : [])
    ];
  });
  const catalogCache = new Map();

  const results = await runWithConcurrency(
    jobs,
    MAX_CONCURRENT_REQUESTS,
    async job => {
      // An answer already stored in this browser is reused (same query
      // otherwise; see pointSeriesCache.js).
      const { value, cached, stale, storedAt } = await savedPointSeries(
        { latitude: lat, longitude: lng, variable: job.variable, experiment: job.scenario, year: job.year },
        sharedSignal => fetchVariable({
          latitude: lat,
          longitude: lng,
          variable: job.variable,
          scenario: job.scenario,
          year: job.year,
          signal: sharedSignal,
          catalogCache
        }),
        { signal, allowExpired }
      );
      return { ...job, ...value, fromBrowser: cached, copyFrom: stale ? storedAt : null };
    },
    signal,
    onProgress
  );

  const byYear = new Map();
  const failures = [];

  results.forEach((result, index) => {
    if (!result || result.error) {
      failures.push({
        ...jobs[index],
        connectivity: isConnectivityError(result?.error),
        message: result?.error?.message || 'No fue posible recuperar el archivo.'
      });
      return;
    }
    const current = byYear.get(result.year) || {};
    current[result.variable] = result.rows;
    byYear.set(result.year, current);
  });

  const annualRows = [];
  years.forEach(year => {
    const record = byYear.get(year);
    if (!record?.tasmax || (withPrecipitation && !record.pr)) return;
    try {
      annualRows.push({
        ...summarizeYear(year, record.tasmax, withPrecipitation ? record.pr : null),
        // Provenance only: which experiment this year was routed to.
        experiment: year <= HISTORICAL_END_YEAR ? 'historical' : scenario
      });
    } catch (error) {
      failures.push({ year, variable: 'resumen', message: error.message });
    }
  });

  if (!annualRows.length && failures.length && failures.every(failure => failure.connectivity)) {
    throw new ThreddsRequestError('unreachable', `No se pudo conectar con NASA THREDDS (ds.nccs.nasa.gov): no se descargó ningún año de ${firstYear}–${lastYear}. Esto no significa que NASA no tenga datos para este periodo. Detalle: ${failures[0].message}`);
  }
  if (!annualRows.length) {
    const firstFailure = failures[0]?.message;
    throw new Error(firstFailure
      ? `No fue posible obtener las proyecciones de NASA NEX-GDDP-CMIP6. ${firstFailure}`
      : 'NASA NEX-GDDP-CMIP6 no devolvió datos válidos para este periodo.');
  }

  const average = key => annualRows.reduce((sum, row) => sum + row[key], 0) / annualRows.length;

  // Provenance: realization and file revisions actually used, per experiment.
  const realizations = {};
  const revisions = {};
  results.forEach(result => {
    if (!result || result.error) return;
    realizations[result.scenario] = result.realization;
    const fileName = getFileName(result.datasetPath);
    const revision = fileName.match(/_(v\d+\.\d+)\.nc$/i)?.[1] || 'sin sufijo';
    revisions[result.scenario] = [...new Set([...(revisions[result.scenario] || []), revision])];
  });

  const copyDates = results.map(result => result?.copyFrom).filter(Boolean);

  return {
    model: MODEL,
    realization: results.find(result => result && !result.error)?.realization || REALIZATION,
    realizations,
    revisions,
    scenario,
    historicalEndYear: HISTORICAL_END_YEAR,
    startYear: firstYear,
    endYear: lastYear,
    requestedYears: years.length,
    filesFromBrowser: results.filter(result => result && !result.error && result.fromBrowser).length,
    copyFrom: copyDates.length ? Math.min(...copyDates) : null,
    availableYears: annualRows.length,
    failures,
    latitude: lat,
    longitude: lng,
    annualRows,
    summary: {
      meanDailyMaximum: average('meanDailyMaximum'),
      meanAnnualPrecipitation: withPrecipitation ? average('annualPrecipitation') : null,
      highestDailyMaximum: Math.max(...annualRows.map(row => row.absoluteDailyMaximum))
    }
  };
}
