// Thermal layer of NASA Projections: colours and cells for the sampled
// NEX-GDDP-CMIP6 grid. Pure functions; values come from the existing services
// and evaluation (same conversions: tasmax K − 273.15 = °C).
//
// Representation: the data are ONE 0.25° cell sampled every 10° (or 5°). A
// smooth surface interpolated between samples 1 000 km apart would invent
// spatial detail (mountains, coasts), so each sample is drawn as the box of
// the sampling grid around it (nearest-sample cells): the box shows the value
// of its sampled cell, not a box average and not a measurement.

/** Absolute temperature scales (fixed, so decades and scenarios are comparable). */
export const THERMAL_SCALES = {
  txm: { min: -25, max: 40, ticks: [-25, -10, 0, 10, 20, 30, 40] },
  txx: { min: -10, max: 50, ticks: [-10, 0, 10, 20, 30, 40, 50] }
};

// Dark blue → light blue → yellow → orange → red.
export const ABSOLUTE_STOPS = [
  [0, [29, 63, 138]],
  [0.3, [90, 169, 230]],
  [0.6, [245, 213, 71]],
  [0.8, [242, 140, 40]],
  [1, [215, 48, 31]]
];
// Diverging, centred on zero: blue (cooler) — near white (0) — red (warmer).
export const ANOMALY_STOPS = [
  [0, [44, 90, 160]],
  [0.25, [140, 190, 230]],
  [0.5, [244, 244, 240]],
  [0.75, [244, 165, 130]],
  [1, [178, 24, 43]]
];

function interpolateStops(stops, t) {
  const x = Math.max(0, Math.min(1, t));
  let k = 0;
  while (k < stops.length - 2 && x > stops[k + 1][0]) k += 1;
  const [t0, c0] = stops[k];
  const [t1, c1] = stops[k + 1];
  const f = (x - t0) / (t1 - t0 || 1);
  return c0.map((value, i) => Math.round(value + (c1[i] - value) * f));
}

/** Colour of a value on a scale { min, max } with the given stops. */
export function thermalColor(value, scale, stops = ABSOLUTE_STOPS, alpha = 0.75) {
  const [r, g, b] = interpolateStops(stops, (value - scale.min) / (scale.max - scale.min));
  return `rgba(${r},${g},${b},${alpha})`;
}

/** CSS gradient of a scale, for the legend. */
export function gradientCss(stops) {
  return `linear-gradient(90deg, ${stops.map(([t, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`).join(', ')})`;
}

/**
 * Symmetric anomaly scale: the smallest of ±1, 2, 3, 4, 6, 8, 10, 15 °C that
 * contains 98 % of the values (the rest is drawn at the end colour and the
 * legend says so). Centred on zero by construction.
 */
export function anomalyScale(values) {
  const magnitudes = values.filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
  const p98 = magnitudes.length ? magnitudes[Math.min(magnitudes.length - 1, Math.ceil(0.98 * (magnitudes.length - 1)))] : 1;
  const extent = [1, 2, 3, 4, 6, 8, 10, 15].find(step => p98 <= step) ?? 15;
  return { min: -extent, max: extent, ticks: [-extent, -extent / 2, 0, extent / 2, extent] };
}

/** Box of the sampling grid around a sample (degrees), clipped to the globe. */
export function cellPolygon(lat, lon, spacing) {
  const half = spacing / 2;
  const s = Math.max(-89.9, lat - half);
  const n = Math.min(89.9, lat + half);
  const w = Math.max(-180, lon - half);
  const e = Math.min(180, lon + half);
  return { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

/**
 * Mean of an annual metric over the reference years for every cell, with the
 * same data rule as the evaluation (a year counts with ≥ minValidDays valid
 * days; at least minYears years). Cells that do not meet it get no value.
 */
export function referenceMeanByCell(fields, metric, { minValidDays = 350, minYears = 24 } = {}) {
  const sums = new Map();
  for (const cells of fields.values()) {
    for (const cell of cells) {
      if (!(cell.days >= minValidDays) || !Number.isFinite(cell[metric])) continue;
      const key = `${cell.lat.toFixed(3)},${cell.lon.toFixed(3)}`;
      const entry = sums.get(key) ?? { sum: 0, n: 0 };
      entry.sum += cell[metric];
      entry.n += 1;
      sums.set(key, entry);
    }
  }
  const means = new Map();
  for (const [key, { sum, n }] of sums) if (n >= minYears) means.set(key, sum / n);
  return means;
}

/**
 * Coloured cells for the globe / map.
 * @param {Array<{lat:number, lon:number, value:number}>} samples
 * @param {{kind:'absolute'|'anomaly', scale:object, spacing:number}} options
 */
export function buildThermalCells(samples, { kind, scale, spacing, alpha = 0.75 }) {
  const stops = kind === 'anomaly' ? ANOMALY_STOPS : ABSOLUTE_STOPS;
  const valid = samples.filter(sample => Number.isFinite(sample.value));
  const values = valid.map(sample => sample.value);
  return {
    cells: valid.map(sample => ({
      ...sample,
      geometry: cellPolygon(sample.lat, sample.lon, spacing),
      color: thermalColor(sample.value, scale, stops, alpha)
    })),
    stats: {
      count: valid.length,
      skipped: samples.length - valid.length,
      min: values.length ? Math.min(...values) : NaN,
      max: values.length ? Math.max(...values) : NaN,
      outside: values.filter(value => value < scale.min || value > scale.max).length
    },
    stops
  };
}
