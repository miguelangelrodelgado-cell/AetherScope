// HYPOTHETICAL global temperature simulator (Simulación → «Planeta»).
//
// The user chooses a global-mean temperature change; this module spreads it
// over latitude bands with a simplified, illustrative pattern and describes
// what assessed science says about that warming level. It is NOT a climate
// model, NOT a projection and does not read or change any NASA data.
//
// Real figures used (with their source, shown in the interface):
//  - current long-term warming ≈ 1.4 °C above 1850–1900 (WMO State of the
//    Global Climate 2024: best estimates 1.34–1.41 °C);
//  - frequency of extremes at 1, 1.5, 2 and 4 °C of global warming
//    (IPCC AR6 WGI, Summary for Policymakers, Figure SPM.6);
//  - Arctic sea ice statements (IPCC AR6 WGI SPM B.2.5);
//  - qualitative pattern: land and high northern latitudes warm more than
//    the global mean, the Arctic two to four times as much (IPCC AR6 WGI).

export const CURRENT_WARMING = { value: 1.4, range: [1.34, 1.41], year: 2025, source: 'OMM, State of the Global Climate 2024' };

export const REFERENCES = {
  preindustrial: { id: 'preindustrial', label: '1850–1900 (preindustrial)', offset: 0 },
  current: { id: 'current', label: 'Nivel actual (≈ 1,4 °C sobre 1850–1900)', offset: CURRENT_WARMING.value }
};

export const GLOBAL_LIMITS = { min: -2, max: 6, step: 0.1 };
export const HORIZONS = [2050, 2075, 2100];

/** Example settings for experimenting (warming above 1850–1900). Not forecasts. */
export const PRESETS = [
  { id: 'stable', label: 'Escenario estable', level: CURRENT_WARMING.value, description: 'La temperatura global se mantiene en el nivel actual.' },
  { id: 'moderate', label: 'Calentamiento moderado', level: 2, description: 'Unos 2 °C sobre la época preindustrial, el límite superior del Acuerdo de París.' },
  { id: 'high', label: 'Calentamiento elevado', level: 3, description: 'Unos 3 °C sobre la época preindustrial.' },
  { id: 'extreme', label: 'Calentamiento extremo', level: 4.5, description: 'Unos 4,5 °C sobre la época preindustrial.' }
];

export const clampGlobal = value => Math.max(GLOBAL_LIMITS.min, Math.min(GLOBAL_LIMITS.max, Math.round(value * 10) / 10));
/** Change relative to the chosen reference → change relative to 1850–1900. */
export const toPreindustrial = (delta, referenceId) => delta + (REFERENCES[referenceId]?.offset ?? 0);
export const fromPreindustrial = (level, referenceId) => level - (REFERENCES[referenceId]?.offset ?? 0);

/**
 * Illustrative linear path between today's level (2025) and the chosen value
 * at the horizon year. Returns the change relative to the chosen reference.
 */
export function deltaAtYear({ target, referenceId, year, horizon }) {
  const now = fromPreindustrial(CURRENT_WARMING.value, referenceId);
  const span = horizon - CURRENT_WARMING.year;
  const f = span > 0 ? Math.max(0, Math.min(1, (year - CURRENT_WARMING.year) / span)) : 1;
  return now + (target - now) * f;
}

// ---- Regional (zonal) pattern ----------------------------------------------
// Relative warming by latitude (anchor latitude → factor). A simplified
// illustration of the assessed qualitative pattern, normalised below so that
// its area-weighted global mean is exactly 1. Longitude, land/ocean contrast,
// circulation and every regional detail are left out on purpose.
const PATTERN_ANCHORS = [
  [-90, 1.0], [-70, 0.95], [-55, 0.7], [-35, 0.85], [-15, 0.95], [0, 0.95],
  [15, 1.0], [35, 1.2], [50, 1.45], [62, 1.9], [72, 2.5], [90, 2.6]
];

function rawFactor(lat) {
  let k = 0;
  while (k < PATTERN_ANCHORS.length - 2 && lat > PATTERN_ANCHORS[k + 1][0]) k += 1;
  const [x0, y0] = PATTERN_ANCHORS[k];
  const [x1, y1] = PATTERN_ANCHORS[k + 1];
  return y0 + ((y1 - y0) * (lat - x0)) / (x1 - x0);
}

export const BAND_DEGREES = 5;
/** Latitude bands of BAND_DEGREES covering the whole globe, south to north. */
export const LAT_BANDS = Array.from({ length: 180 / BAND_DEGREES }, (_, i) => {
  const south = -90 + i * BAND_DEGREES;
  return { south, north: south + BAND_DEGREES, center: south + BAND_DEGREES / 2 };
});

const bandWeight = band => Math.sin((band.north * Math.PI) / 180) - Math.sin((band.south * Math.PI) / 180); // area share
const RAW = LAT_BANDS.map(band => rawFactor(band.center));
const NORM = RAW.reduce((sum, value, i) => sum + value * bandWeight(LAT_BANDS[i]), 0) / LAT_BANDS.reduce((sum, band) => sum + bandWeight(band), 0);
/** Normalised pattern factor of each band (area-weighted mean = 1). */
export const BAND_FACTORS = RAW.map(value => value / NORM);

/** Area-weighted mean of band values (to check the global mean). */
export function areaMean(values) {
  const weights = LAT_BANDS.map(bandWeight);
  return values.reduce((sum, value, i) => sum + value * weights[i], 0) / weights.reduce((a, b) => a + b, 0);
}

/**
 * Hypothetical change of each band: delta × (1 + contrast × (factor − 1)).
 * contrast 0 → the same value everywhere; 1 → full illustrative pattern.
 * Whatever the contrast, the area-weighted mean equals delta.
 */
export function bandChanges(delta, contrast = 1) {
  const c = Math.max(0, Math.min(1, contrast));
  return BAND_FACTORS.map(factor => delta * (1 + c * (factor - 1)));
}

/** GeoJSON box of a band (the poles are clipped like the thermal cells). */
export function bandGeometry(band) {
  const s = Math.max(-89.9, band.south);
  const n = Math.min(89.9, band.north);
  return { type: 'Polygon', coordinates: [[[-180, s], [180, s], [180, n], [-180, n], [-180, s]]] };
}
// Built once: the globe reuses its geometry and only recolours it.
export const BAND_GEOMETRIES = LAT_BANDS.map(bandGeometry);

/** Fixed, zero-centred colour scale of the hypothetical change (°C). */
// ±6 °C keeps typical scenarios (1–5 °C) clearly distinguishable; larger
// values (Arctic in strong scenarios) take the end colour, as the legend says.
export const SIM_SCALE = { min: -6, max: 6, ticks: [-6, -3, 0, 3, 6] };

// ---- What assessed science says at a warming level -------------------------
// IPCC AR6 WGI SPM Figure SPM.6: how many times more often an event that
// happened once in 10 years in 1850–1900 happens, over global land.
export const AR6_EXTREMES = [
  { level: 1, heat: 2.8, heatPlus: 1.2, rain: 1.3, drought: 1.7 },
  { level: 1.5, heat: 4.1, heatPlus: 1.9, rain: 1.5, drought: 2.0 },
  { level: 2, heat: 5.6, heatPlus: 2.6, rain: 1.7, drought: 2.4 },
  { level: 4, heat: 9.4, heatPlus: 5.1, rain: 2.7, drought: 4.1 }
];

/**
 * Assessed rows that bracket a warming level (above 1850–1900):
 * { exact } when it matches an assessed level (±0.05 °C), { below, above }
 * when it lies between two, { beyond } above 4 °C, { under } below 1 °C.
 */
export function extremesFor(level) {
  const exact = AR6_EXTREMES.find(row => Math.abs(row.level - level) <= 0.05);
  if (exact) return { exact };
  if (level < AR6_EXTREMES[0].level) return { under: AR6_EXTREMES[0] };
  if (level > AR6_EXTREMES[AR6_EXTREMES.length - 1].level) return { beyond: AR6_EXTREMES[AR6_EXTREMES.length - 1] };
  const above = AR6_EXTREMES.find(row => row.level > level);
  const below = [...AR6_EXTREMES].reverse().find(row => row.level < level);
  return { below, above };
}

/** Short assessed statement for a warming level, or null (IPCC AR6 WGI SPM B.2.5). */
export function seaIceNote(level) {
  if (level >= 2) return 'Con 2 a 3 °C de calentamiento sostenido, el océano Ártico quedaría prácticamente sin hielo marino en septiembre la mayoría de los años (confianza media); con más calentamiento, IPCC prevé que esa situación sea más frecuente.';
  if (level >= 1.5) return 'Entre 1,5 y 2 °C de calentamiento sostenido, el océano Ártico quedaría prácticamente sin hielo marino en septiembre algunos años (confianza media).';
  return null;
}

/** Category of a preset-like level for the description shown with the slider. */
export function describeLevel(level) {
  if (level < 0) return 'Más frío que la época preindustrial: fuera de lo que evalúa este simulador; la representación es solo ilustrativa.';
  if (level < 1) return 'Por debajo del calentamiento ya observado (≈ 1,4 °C).';
  if (level < 1.6) return 'Cerca del nivel actual de calentamiento a largo plazo.';
  if (level < 2.5) return 'Calentamiento moderado: en torno a los límites del Acuerdo de París (1,5–2 °C).';
  if (level < 3.5) return 'Calentamiento elevado.';
  return 'Calentamiento extremo.';
}
