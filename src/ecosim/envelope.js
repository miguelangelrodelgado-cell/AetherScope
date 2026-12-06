// Climate grid and climate envelopes (pure functions, no network).
//
// The grid is NASA POWER's climatology on its native MERRA-2 grid (0.5° in
// latitude × 0.625° in longitude), period 2001–2025, for the Neotropics
// (public/data/climate/power-neotropics-v1.json). For each cell it holds:
//   tmaxMean  mean of the daily maxima of the hottest month (°C, T2M_MAX_AVG)
//   tmaxAbs   highest daily maximum of the period (°C, T2M_MAX)
//   prAnnual  mean annual precipitation (mm, PRECTOTCORR)
//   prDriest  precipitation of the driest month (mm)
//   rhMean    mean annual relative humidity at 2 m (%, RH2M)
//
// A species' «climate envelope» is the range of those values over the grid
// cells where it has records. It describes where the species HAS BEEN
// RECORDED (realised niche, limited by sampling and by the grid extent),
// not the limits it can tolerate.

export const GRID_VARIABLES = ['tmaxMean', 'tmaxAbs', 'prAnnual', 'prDriest', 'rhMean'];

/** Validate and index a grid document. */
export function loadGrid(doc) {
  const { lat, lon, scale, variables } = doc ?? {};
  if (!lat || !lon || !variables) throw new Error('Rejilla climática no válida.');
  const cells = lat.n * lon.n;
  for (const name of GRID_VARIABLES) {
    if (!Array.isArray(variables[name]) || variables[name].length !== cells) throw new Error(`Rejilla climática incompleta: ${name}.`);
  }
  return { ...doc, cells };
}

/** Index of the grid cell containing (lat, lon), or -1 outside the grid. */
export function cellIndex(grid, latitude, longitude) {
  const i = Math.round((latitude - grid.lat.start) / grid.lat.step);
  const j = Math.round((longitude - grid.lon.start) / grid.lon.step);
  if (i < 0 || j < 0 || i >= grid.lat.n || j >= grid.lon.n) return -1;
  return i * grid.lon.n + j;
}

/** Climate of one cell in physical units, or null outside the grid / missing. */
export function cellClimate(grid, index) {
  if (index < 0 || index >= grid.cells) return null;
  const out = {};
  for (const name of GRID_VARIABLES) {
    const raw = grid.variables[name][index];
    if (raw === null || raw === undefined) return null;
    out[name] = raw / (grid.scale?.[name] ?? 1);
  }
  return out;
}

export const climateAt = (grid, latitude, longitude) => cellClimate(grid, cellIndex(grid, latitude, longitude));

/** Linear-interpolated quantile of a sorted array (q in [0, 1]). */
export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], p05: quantile(sorted, 0.05), p50: quantile(sorted, 0.5), p95: quantile(sorted, 0.95), max: sorted[sorted.length - 1] };
}

/**
 * Envelope of a species from record coordinates [[lat, lon], …].
 * Each grid cell counts once, however many records it has, so heavily
 * sampled places do not dominate. Records outside the grid are counted but
 * not used.
 */
export function computeEnvelope(points, grid) {
  const seen = new Set();
  let outside = 0;
  for (const [latitude, longitude] of points) {
    const index = cellIndex(grid, latitude, longitude);
    if (index < 0) { outside += 1; continue; }
    seen.add(index);
  }
  const climates = [...seen].map(index => cellClimate(grid, index)).filter(Boolean);
  const envelope = { records: points.length, outsideGrid: outside, cells: climates.length };
  if (!climates.length) return envelope;
  for (const name of GRID_VARIABLES) envelope[name] = stats(climates.map(c => c[name]));
  return envelope;
}

/** Bounding box of the grid (for record queries). */
export function gridBounds(grid) {
  return {
    minLat: grid.lat.start - grid.lat.step / 2,
    maxLat: grid.lat.start + grid.lat.step * (grid.lat.n - 0.5),
    minLon: grid.lon.start - grid.lon.step / 2,
    maxLon: grid.lon.start + grid.lon.step * (grid.lon.n - 0.5)
  };
}
