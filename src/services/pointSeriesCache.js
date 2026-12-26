import { createBrowserStore, DAY } from './browserStore.js';

// Persistent cache of the NEX-GDDP-CMIP6 point series (0.24).
//
// «Proyecciones climáticas» and the ecological lab read, for one point, one
// NCSS point subset per variable and year (10 years × 2 variables = 20
// requests; the lab reads temperature only, 10). This cache stores each answer
// as received (daily values already converted by parsePointCsv, plus
// realization and dataset path for provenance). It does not change any
// request: on a miss the same NCSS query is made. The published v2.0 files are
// static, hence the long time-to-live; nothing is filled in or interpolated.

const SCHEMA = 'v1';
export const POINT_SERIES_TTL = 90 * DAY;
const store = createBrowserStore({
  dbName: 'aetherscope-nex-points',
  storeName: 'series',
  memoryLimit: 200,
  // Rows stored before the common store: the answer itself plus its date.
  upgrade: ({ storedAt, ...value }) => ({ value, storedAt, ttl: POINT_SERIES_TTL })
});

export const pointSeriesKey = ({ latitude, longitude, variable, experiment, year }) =>
  `${SCHEMA}|${variable}|${experiment}|${year}|${Number(latitude).toFixed(4)}|${Number(longitude).toFixed(4)}`;

/**
 * Answer for one point/variable/experiment/year: { value, storedAt, cached,
 * stale }, from this browser or from `load(signal)`. An expired answer is used
 * when NASA cannot be reached, unless `allowExpired` is false.
 */
export const savedPointSeries = (args, load, { signal, allowExpired = true } = {}) =>
  store.cached(pointSeriesKey(args), POINT_SERIES_TTL, load, { signal, allowStale: allowExpired });

export const countPointSeries = store.countEntries;
export const prunePointSeries = store.pruneExpired;
/** Forget every stored point series, and its coordinates. */
export const clearPointSeries = store.clear;
