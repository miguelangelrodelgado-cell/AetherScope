// Rules of the HYPOTHETICAL simulation lab. They map user-entered values to
// visual effects on the globe. They are not a physical or climate model: no
// heat transfer, no atmosphere, no feedbacks. Their only purpose is to make a
// chosen value visible. Every rule is listed here so the UI can show it.

export const SIM_LIMITS = {
  temperature: { min: -60, max: 60, step: 0.5, unit: '°C' },
  humidity: { min: 0, max: 100, step: 1, unit: '%' },
  precipitation: { min: 0, max: 100, step: 1, unit: 'mm/día' },
  radiusKm: { min: 100, max: 2000, step: 50, unit: 'km' }
};

export const TEMPERATURE_BANDS = [
  { id: 'congelamiento', label: 'Congelamiento intenso', max: -20, color: [230, 245, 255], description: 'Tonos blancos y azul hielo; capa de hielo opaca.' },
  { id: 'helada', label: 'Helada', max: 0, color: [120, 190, 255], description: 'Tonos fríos; escarcha translúcida.' },
  { id: 'templado', label: 'Templado', max: 30, color: [70, 200, 150], description: 'Sin efecto especial.' },
  { id: 'calor', label: 'Calor', max: 40, color: [255, 160, 50], description: 'Tonos anaranjados.' },
  { id: 'calor-extremo', label: 'Calor extremo', max: 50, color: [235, 60, 40], description: 'Rojo y ondas de calor.' },
  { id: 'calor-hipotetico-letal', label: 'Calor extremo hipotético', max: Infinity, color: [90, 10, 10], description: 'Rojo muy oscuro y ondas intensas.' }
];

export function bandFor(temperature) {
  return TEMPERATURE_BANDS.find(band => temperature <= band.max) ?? TEMPERATURE_BANDS[TEMPERATURE_BANDS.length - 1];
}

const lerp = (a, b, t) => a + (b - a) * t;

/** Continuous colour: interpolates between band colours by temperature. */
export function regionColor(temperature, alpha = 0.75) {
  const anchors = [[-40, [230, 245, 255]], [-10, [120, 190, 255]], [15, [70, 200, 150]], [32, [255, 160, 50]], [45, [235, 60, 40]], [60, [90, 10, 10]]];
  const t = Math.max(-40, Math.min(60, temperature));
  let k = 0;
  while (k < anchors.length - 2 && t > anchors[k + 1][0]) k += 1;
  const [x0, c0] = anchors[k];
  const [x1, c1] = anchors[k + 1];
  const f = (t - x0) / (x1 - x0);
  const c = c0.map((v, i) => Math.round(lerp(v, c1[i], f)));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

/**
 * Visual effects for a temperature and the other inputs.
 * frost (0–1): opacity of the ice layer, grows below 0 °C, full at −30 °C.
 * heat (0–1): strength of the heat rings, starts at 35 °C, full at 55 °C.
 * rain (0–1): strength of the rain rings, proportional to mm/día up to 50.
 * haze (0–1): humid heat haze, when T ≥ 30 °C and humidity ≥ 60 %.
 */
export function effectsFor({ temperature, humidity = 50, precipitation = 0 }) {
  const frost = temperature < 0 ? Math.min(1, -temperature / 30) : 0;
  const heat = temperature > 35 ? Math.min(1, (temperature - 35) / 20) : 0;
  const rain = temperature > 0 ? Math.min(1, precipitation / 50) : 0;
  const snow = temperature <= 0 ? Math.min(1, precipitation / 50) : 0;
  const haze = temperature >= 30 && humidity >= 60 ? Math.min(1, ((temperature - 30) / 20) * ((humidity - 60) / 40) + 0.2) : 0;
  return { frost, heat, rain, snow, haze, band: bandFor(temperature), color: regionColor(temperature) };
}

/** Geodesic circle as a GeoJSON polygon (for the region drawn on the globe). */
export function circlePolygon(lat, lng, radiusKm, steps = 64) {
  const R = 6371;
  const d = radiusKm / R;
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lng * Math.PI) / 180;
  const ring = [];
  for (let i = 0; i <= steps; i += 1) {
    const θ = (i / steps) * 2 * Math.PI;
    const φ2 = Math.asin(Math.sin(φ1) * Math.cos(d) + Math.cos(φ1) * Math.sin(d) * Math.cos(θ));
    const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(d) * Math.cos(φ1), Math.cos(d) - Math.sin(φ1) * Math.sin(φ2));
    ring.push([((λ2 * 180) / Math.PI + 540) % 360 - 180, (φ2 * 180) / Math.PI]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

/** Ramp used by "Iniciar": °C per second toward the target value. */
export const RAMP_DEGREES_PER_SECOND = 6;
export function stepToward(current, target, seconds) {
  const delta = target - current;
  const step = Math.sign(delta) * Math.min(Math.abs(delta), RAMP_DEGREES_PER_SECOND * seconds);
  return current + step;
}
