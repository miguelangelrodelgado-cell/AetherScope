import {
  THREDDS_ROOT,
  DATASET_ROOT,
  MODEL,
  DATA_START_YEAR,
  DATA_END_YEAR,
  VALID_SCENARIO_IDS,
  kelvinToCelsius,
  isValidDailyCelsius,
  precipitationRateToMmPerDay,
  isValidDailyMm,
  experimentForYear,
  resolveDatasetPaths,
  getFileName
} from './nexGddp.js';
import { decodeDods, parseDds } from './dapBinary.js';
import { readNetcdf3 } from './netcdf3.js';
import { threddsFetch, encodeConstraint, ThreddsRequestError, isConnectivityError } from './threddsRequest.js';

// Global view of NEX-GDDP-CMIP6 for one year and one variable (tasmax, or pr
// for the change evaluation). The point series keeps using
// NCSS (nexGddp.js); a world map from point requests would need thousands of
// calls, so this view reads ONE strided OPeNDAP subset of the same NASA file
// per year (same server, same files, same catalog resolution).
//
// Sampling: one 0.25° grid cell every `stride` cells (stride 40 → every 10°).
// The value shown at a sample is that cell's value, not an area average.

const DODS_BASE = `${THREDDS_ROOT}/dodsC/${DATASET_ROOT}`;
const NCSS_BASE = `${THREDDS_ROOT}/ncss/grid/${DATASET_ROOT}`;
export const GLOBAL_STRIDES = { 40: '10°', 20: '5°' };
// Centres of the first cell of the 600 × 1440 files (60° S–90° N, 0–360° E).
const GRID = { lat: -59.875, lon: 0.125, step: 0.25 };
export const HOT_DAY_THRESHOLD_C = 35; // ET-SCI / Climpact index TXge35

function dimensionSizes(dds, variable) {
  const declaration = parseDds(dds).find(item => item.name.split('.').pop() === variable);
  if (!declaration || declaration.dims.length !== 3) {
    throw new Error(`El encabezado OPeNDAP no describe ${variable} con dimensiones tiempo, latitud y longitud.`);
  }
  const [time, lat, lon] = declaration.dims.map(dim => dim.size);
  return { time, lat, lon };
}

/**
 * Annual indicators from daily maximum temperature for every sampled cell:
 *  - txm:    mean of the daily maxima (°C), as in the point series
 *  - txx:    highest daily maximum (°C), ETCCDI TXx
 *  - txge35: days with TX ≥ 35 °C, ET-SCI TXge35
 * Cells without valid days (fill values) are omitted, never filled.
 */
export function summarizeGlobalTasmax({ values, timeCount, lats, lons }) {
  const cells = [];
  const plane = lats.length * lons.length;
  for (let i = 0; i < lats.length; i += 1) {
    for (let j = 0; j < lons.length; j += 1) {
      let sum = 0;
      let max = -Infinity;
      let hot = 0;
      let days = 0;
      for (let t = 0; t < timeCount; t += 1) {
        const celsius = kelvinToCelsius(values[t * plane + i * lons.length + j]);
        if (!isValidDailyCelsius(celsius)) continue;
        sum += celsius;
        days += 1;
        if (celsius > max) max = celsius;
        if (celsius >= HOT_DAY_THRESHOLD_C) hot += 1;
      }
      if (!days) continue;
      const lonRaw = lons[j];
      cells.push({
        lat: lats[i],
        lon: lonRaw > 180 ? lonRaw - 360 : lonRaw,
        txm: sum / days,
        txx: max,
        txge35: hot,
        days
      });
    }
  }
  return cells;
}

/**
 * Annual precipitation from the daily pr rate for every sampled cell, with
 * the same conversion as the point series (kg m-2 s-1 × 86400 = mm/día):
 *  - prTotal: sum of the valid daily totals (mm/año)
 *  - days:    number of valid days (incomplete years are judged downstream)
 * Cells without valid days (fill values) are omitted, never filled.
 */
export function summarizeGlobalPr({ values, timeCount, lats, lons }) {
  const cells = [];
  const plane = lats.length * lons.length;
  for (let i = 0; i < lats.length; i += 1) {
    for (let j = 0; j < lons.length; j += 1) {
      let sum = 0;
      let days = 0;
      for (let t = 0; t < timeCount; t += 1) {
        const mm = precipitationRateToMmPerDay(values[t * plane + i * lons.length + j]);
        if (!isValidDailyMm(mm)) continue;
        sum += mm;
        days += 1;
      }
      if (!days) continue;
      const lonRaw = lons[j];
      cells.push({ lat: lats[i], lon: lonRaw > 180 ? lonRaw - 360 : lonRaw, prTotal: sum, days });
    }
  }
  return cells;
}

export const GLOBAL_VARIABLES = ['tasmax', 'pr'];

// Generous limits: THREDDS must read the 365 daily fields of the file.
const DDS_TIMEOUT_MS = 30000;
const DATA_TIMEOUT_MS = 180000;

/**
 * Whether a cell belongs to the sample that OPeNDAP reads ([stride/2:stride:last]
 * on both axes). Every year of an evaluation must use the same cells.
 */
export function isSampledCell({ lat, lon }, stride) {
  const onAxis = (value, first) => {
    const steps = ((value - first) / GRID.step - Math.floor(stride / 2)) / stride;
    return steps > -1e-3 && Math.abs(steps - Math.round(steps)) < 1e-3;
  };
  return onAxis(lat, GRID.lat) && onAxis(lon < 0 ? lon + 360 : lon, GRID.lon);
}

// Transport 1: OPeNDAP binary subset (.dds for dimensions, then .dods).
// The constraint uses [start:stride:stop]; the brackets MUST be
// percent-encoded, because Tomcat (which serves THREDDS) answers HTTP 400 to
// unencoded [ ] in a query string, and browsers do not encode them.
async function readViaOpendap({ path, stride, variable, year, signal }) {
  const base = `${DODS_BASE}/${path}`;
  const ddsResponse = await threddsFetch(`${base}.dds`, { signal, label: `OPeNDAP descripción ${variable} ${year}`, timeoutMs: DDS_TIMEOUT_MS });
  const sizes = dimensionSizes(await ddsResponse.text(), variable);
  const offset = Math.floor(stride / 2);
  const constraint = `${variable}[0:1:${sizes.time - 1}][${offset}:${stride}:${sizes.lat - 1}][${offset}:${stride}:${sizes.lon - 1}]`;
  const url = `${base}.dods?${encodeConstraint(constraint)}`;
  const dataResponse = await threddsFetch(url, { signal, label: `OPeNDAP datos ${variable} ${year}`, timeoutMs: DATA_TIMEOUT_MS });
  let decoded;
  try {
    decoded = decodeDods(await dataResponse.arrayBuffer());
  } catch (error) {
    throw new ThreddsRequestError('invalid', `OPeNDAP datos ${variable} ${year}: respuesta no válida. ${error.message}`, { url });
  }
  const { arrays } = decoded;
  const data = arrays[variable];
  if (!data || !arrays.lat || !arrays.lon) throw new ThreddsRequestError('invalid', 'La respuesta OPeNDAP no incluye la variable o sus coordenadas de latitud y longitud.', { url });
  return { values: data.values, timeCount: data.dims[0].size, lats: arrays.lat.values, lons: arrays.lon.values, url, transport: 'OPeNDAP' };
}

// Transport 2: NetCDF Subset Service (the service the point series already
// uses) returning a NetCDF-3 file of the strided grid. NCSS starts at the first
// cell inside the box, so the box starts at the first cell OPeNDAP reads.
async function readViaNcss({ path, stride, variable, year, signal }) {
  const edge = first => String(first + (Math.floor(stride / 2) - 0.5) * GRID.step);
  const params = new URLSearchParams({
    var: variable,
    north: '90',
    south: edge(GRID.lat),
    west: edge(GRID.lon),
    east: '359.99',
    horizStride: String(stride),
    time_start: `${year}-01-01T00:00:00Z`,
    time_end: `${year}-12-31T23:59:59Z`,
    timeStride: '1',
    accept: 'netcdf'
  });
  const url = `${NCSS_BASE}/${path}?${params}`;
  const response = await threddsFetch(url, { signal, label: `NCSS rejilla ${variable} ${year}`, timeoutMs: DATA_TIMEOUT_MS });
  let file;
  try {
    file = readNetcdf3(await response.arrayBuffer());
  } catch (error) {
    throw new ThreddsRequestError('invalid', `NCSS rejilla ${variable} ${year}: respuesta no válida. ${error.message}`, { url });
  }
  const data = file.read(variable);
  const lats = file.read('lat').values;
  const lons = file.read('lon').values;
  if (data.shape.length !== 3) throw new ThreddsRequestError('invalid', `NCSS devolvió ${variable} con ${data.shape.length} dimensiones; se esperaban tiempo, latitud y longitud.`, { url });
  return { values: data.values, timeCount: data.shape[0], lats, lons, url, transport: 'NCSS (NetCDF-3)' };
}

// `onPhase` (optional) only reports progress to the interface ('process' once
// the daily values have arrived); it does not change any request.
export async function getNexGddpGlobalYear({ year, scenario, stride = 40, signal, catalogCache = new Map(), transports = ['opendap', 'ncss'], variable = 'tasmax', onPhase }) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < DATA_START_YEAR || y > DATA_END_YEAR) {
    throw new Error(`NEX-GDDP-CMIP6 cubre ${DATA_START_YEAR}–${DATA_END_YEAR}. No hay datos para ${year}.`);
  }
  if (!VALID_SCENARIO_IDS.includes(scenario)) throw new Error('Selecciona un escenario SSP2-4.5 o SSP5-8.5.');
  if (!(stride in GLOBAL_STRIDES)) throw new Error('Densidad de muestreo no válida.');
  if (!GLOBAL_VARIABLES.includes(variable)) throw new Error(`Variable no disponible en la vista global: ${variable}.`);

  const experiment = experimentForYear(y, scenario);
  const { realization, paths } = await resolveDatasetPaths({ variable, scenario: experiment, year: y, signal, catalogCache });
  const attempted = [];
  const transportErrors = [];

  for (const path of paths) {
    let raw = null;
    let missing = false;
    for (const transport of transports) {
      try {
        raw = transport === 'opendap'
          ? await readViaOpendap({ path, stride, variable, year: y, signal })
          : await readViaNcss({ path, stride, variable, year: y, signal });
        break;
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        // 404 on any service: this revision of the file does not exist; try
        // the next candidate path instead of the next transport.
        if (error.kind === 'not-found') { missing = true; break; }
        // Bad request, network/CORS, timeout, server error or invalid
        // response: keep the diagnosis and try the next transport.
        transportErrors.push(error);
      }
    }
    if (missing) { attempted.push(`${getFileName(path)} (HTTP 404)`); continue; }
    if (!raw) {
      const detail = transportErrors.map(error => error.message).join(' | ');
      if (transportErrors.length && transportErrors.every(isConnectivityError)) {
        throw new ThreddsRequestError('unreachable', `No se pudo conectar con NASA THREDDS (ds.nccs.nasa.gov) para leer ${getFileName(path)}. Esto no significa que NASA no tenga datos de ${year}. ${detail}`);
      }
      throw new Error(`No fue posible leer ${getFileName(path)} desde NASA THREDDS. ${detail}`);
    }
    onPhase?.('process', 'browser');
    const cells = variable === 'pr' ? summarizeGlobalPr(raw) : summarizeGlobalTasmax(raw);
    if (!cells.length) throw new Error(`NASA THREDDS devolvió ${year} sin valores válidos de ${variable}.`);
    const revision = getFileName(path).match(/_(v\d+\.\d+)\.nc$/i)?.[1] || 'sin sufijo';
    return {
      year: y,
      scenario,
      experiment,
      model: MODEL,
      realization,
      revision,
      variable,
      stride,
      spacing: GLOBAL_STRIDES[stride],
      timeCount: raw.timeCount,
      sampledCells: raw.lats.length * raw.lons.length,
      cells,
      transport: raw.transport,
      source: raw.url
    };
  }
  throw new Error(`NASA THREDDS no encontró ${variable} para ${MODEL}/${experiment}/${realization} en ${year}. Archivos probados: ${attempted.join(', ') || 'ninguno'}.`);
}
