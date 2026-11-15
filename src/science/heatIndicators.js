// Heat indicators used by "Predicciones NASA" and their EXPLORATORY levels.
//
// Indicator definitions follow published climate-index standards:
//   TXge35 – number of days per year with TX ≥ 35 °C (WMO ET-SCI / Climpact)
//   TXx    – highest daily maximum temperature of the year (ETCCDI)
//   TXm    – mean of the daily maximum temperatures (ET-SCI / Climpact)
//
// The LEVELS below are AetherScope's own exploratory classification for
// visual triage of model projections. They are not an official warning
// system, are not health or civil-protection thresholds, and must not be
// presented as such. They are applied to a single model (ACCESS-CM2).

export const INDICATORS = {
  txge35: {
    id: 'txge35',
    label: 'Días con máxima ≥ 35 °C',
    short: 'TXge35',
    unit: 'días/año',
    digits: 0,
    standard: 'WMO ET-SCI / Climpact (TXge35)',
    description: 'Número de días del año en que la temperatura máxima diaria alcanza o supera 35 °C.',
    levels: [
      { id: 'moderado', label: 'Moderado', min: 30 },
      { id: 'alto', label: 'Alto', min: 60 },
      { id: 'critico', label: 'Crítico', min: 120 }
    ],
    scale: { min: 0, max: 200 }
  },
  txx: {
    id: 'txx',
    label: 'Máxima diaria más alta del año',
    short: 'TXx',
    unit: '°C',
    digits: 1,
    standard: 'ETCCDI (TXx)',
    description: 'Temperatura máxima diaria más alta del año en la celda.',
    levels: [
      { id: 'moderado', label: 'Moderado', min: 38 },
      { id: 'alto', label: 'Alto', min: 42 },
      { id: 'critico', label: 'Crítico', min: 46 }
    ],
    scale: { min: 0, max: 50 }
  },
  txm: {
    id: 'txm',
    label: 'Media de las máximas diarias',
    short: 'TXm',
    unit: '°C',
    digits: 1,
    standard: 'WMO ET-SCI / Climpact (TXm)',
    description: 'Promedio anual de la temperatura máxima diaria.',
    levels: [],
    scale: { min: -20, max: 40 }
  }
};

export const LEVEL_ORDER = ['moderado', 'alto', 'critico'];

/** Highest exploratory level reached by a value, or null. */
export function classify(indicatorId, value) {
  const indicator = INDICATORS[indicatorId];
  if (!indicator || !Number.isFinite(value)) return null;
  let reached = null;
  for (const level of indicator.levels) if (value >= level.min) reached = level;
  return reached;
}

/** Text of the thresholds, for legends and documentation. */
export function describeLevels(indicatorId) {
  const indicator = INDICATORS[indicatorId];
  return indicator.levels.map((level, index) => {
    const next = indicator.levels[index + 1];
    return `${level.label}: ${next ? `${level.min}–${next.min - (indicator.digits ? 0.1 : 1)}` : `≥ ${level.min}`} ${indicator.unit}`;
  }).join('; ');
}

/** Sequential colour ramp for the indicator value (dark → amber → red). */
const STOPS = [
  [0, [40, 70, 120]],
  [0.25, [60, 160, 150]],
  [0.5, [240, 200, 70]],
  [0.75, [245, 120, 40]],
  [1, [200, 30, 40]]
];
export function colorFor(indicatorId, value, alpha = 0.9) {
  const { min, max } = INDICATORS[indicatorId].scale;
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  let k = 0;
  while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k += 1;
  const [t0, c0] = STOPS[k];
  const [t1, c1] = STOPS[k + 1];
  const f = (t - t0) / (t1 - t0 || 1);
  const c = c0.map((value0, index) => Math.round(value0 + (c1[index] - value0) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}
export const LEVEL_COLORS = { moderado: '#f2b134', alto: '#ff7a3d', critico: '#ff3b3b' };
