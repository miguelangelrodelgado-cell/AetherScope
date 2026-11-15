// Evaluation of projected change relative to a historical reference period.
//
// Pure functions: no network, no DOM. They receive annual values already
// computed by the NASA services (same conversions as the rest of the app)
// and return statistics and a classification with the criterion that
// produced it.
//
// Method (documented in docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md, §5):
//   signal  S = mean(evaluated decade) − mean(reference 1981–2010)
//   noise   N = standard deviation of the reference annual values after
//               removing their linear trend (interannual variability; the
//               trend inside the reference is not counted as noise)
//   S/N     how many "typical year-to-year swings" the change represents
// Categories follow the vocabulary of Frame et al. (2017, Nature Climate
// Change 7:407–411) and Hawkins et al. (2020, GRL 47:e2019GL086259):
// S/N > 1 "unusual", S/N > 2 "unfamiliar", S/N > 3 "unknown".
//
// One model (ACCESS-CM2) and one realization (r1i1p1f1): S/N describes this
// simulation only. It is not a test of statistical significance and says
// nothing about agreement between models.

export const REFERENCE_PERIOD = { start: 1981, end: 2010 };

/** Evaluated period: the decade that contains `year`, in the convention used
 *  across the app (1951–1960 … 2091–2100). */
export function decadeFor(year) {
  const start = Math.floor((Number(year) - 1) / 10) * 10 + 1;
  return { start, end: start + 9, label: `${start}–${start + 9}` };
}

export function yearsOf({ start, end }) {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

/**
 * Indicators and their configurable criteria. Change thresholds are in units
 * of S/N. `direction` says which change is evaluated as adverse:
 *   'increase' – only increases count towards attention/high
 *   'both'     – increases and decreases count (|S/N|)
 */
export const EVALUATION_INDICATORS = {
  tx: {
    id: 'tx',
    label: 'Temperatura máxima',
    long: 'Temperatura máxima diaria media del año',
    variable: 'tasmax',
    field: 'txm',
    unit: '°C',
    digits: 1,
    direction: 'increase',
    // Percent changes of a temperature in °C have no physical meaning
    // (0 °C is not an absence of temperature), so they are never shown.
    percent: false,
    criteria: { attention: 1, high: 2 },
    helpTopic: 'nex.txMaxMean'
  },
  pr: {
    id: 'pr',
    label: 'Precipitación anual',
    long: 'Precipitación anual total (suma de los totales diarios)',
    variable: 'pr',
    field: 'prTotal',
    unit: 'mm/año',
    digits: 0,
    direction: 'both',
    percent: true,
    // Below this reference mean a percentage exaggerates tiny absolute
    // changes (deserts), so it is not shown.
    minMeanForPercent: 100,
    criteria: { attention: 1, high: 2 },
    helpTopic: 'nex.annualPrecipitation'
  }
};

/** Data requirements shared by both indicators (configurable). */
export const DATA_REQUIREMENTS = {
  minValidDays: 350,      // a year counts only with ≥ 350 valid daily values
  minReferenceYears: 24,  // of 30 (80 %)
  minEvaluatedYears: 8,   // of 10 (80 %)
  minNoise: 1e-6          // a constant reference series cannot measure variability
};

export const CATEGORIES = {
  high: { id: 'high', label: 'Señal de riesgo elevado', short: 'Riesgo elevado' },
  attention: { id: 'attention', label: 'Señal de atención', short: 'Atención' },
  none: { id: 'none', label: 'Sin señal relevante detectada', short: 'Sin señal relevante' },
  insufficient: { id: 'insufficient', label: 'Evidencia insuficiente', short: 'Datos insuficientes' }
};
export const CATEGORY_ORDER = ['high', 'attention', 'none', 'insufficient'];

export function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
}

/** Sample standard deviation (n − 1). */
export function standardDeviation(values) {
  if (values.length < 2) return NaN;
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1));
}

/** Least-squares line through (x, y). */
export function linearFit(xs, ys) {
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  xs.forEach((x, index) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[index] - my); });
  const slope = sxx ? sxy / sxx : 0;
  return { slope, intercept: my - slope * mx };
}

/** Standard deviation of residuals around the linear trend (n − 2). */
export function detrendedStandardDeviation(xs, ys) {
  if (xs.length < 3) return NaN;
  const { slope, intercept } = linearFit(xs, ys);
  const sum = ys.reduce((total, y, index) => total + (y - (intercept + slope * xs[index])) ** 2, 0);
  return Math.sqrt(sum / (xs.length - 2));
}

/**
 * Evaluate one point.
 * @param {object} args
 * @param {Array<{year:number,value:number}>} args.reference annual values in the reference period
 * @param {Array<{year:number,value:number}>} args.evaluated annual values in the evaluated decade
 * @param {object} args.indicator an entry of EVALUATION_INDICATORS
 * @param {number} args.referenceYearsRequested
 * @param {number} args.evaluatedYearsRequested
 */
export function evaluatePoint({ reference, evaluated, indicator, referenceYearsRequested, evaluatedYearsRequested, requirements = DATA_REQUIREMENTS }) {
  const refValues = reference.map(item => item.value);
  const evalValues = evaluated.map(item => item.value);
  const result = {
    referenceYears: refValues.length,
    evaluatedYears: evalValues.length,
    referenceYearsRequested,
    evaluatedYearsRequested,
    referenceMean: mean(refValues),
    evaluatedMean: mean(evalValues),
    referenceSd: standardDeviation(refValues),
    noise: detrendedStandardDeviation(reference.map(item => item.year), refValues),
    evaluatedSd: standardDeviation(evalValues),
    referenceMin: refValues.length ? Math.min(...refValues) : NaN,
    referenceMax: refValues.length ? Math.max(...refValues) : NaN,
    delta: NaN,
    percent: null,
    snr: NaN,
    category: 'insufficient',
    reasons: [],
    opposite: false
  };

  if (refValues.length < requirements.minReferenceYears) result.reasons.push(`solo ${refValues.length} de ${referenceYearsRequested} años de referencia con datos completos (mínimo ${requirements.minReferenceYears})`);
  if (evalValues.length < requirements.minEvaluatedYears) result.reasons.push(`solo ${evalValues.length} de ${evaluatedYearsRequested} años evaluados con datos completos (mínimo ${requirements.minEvaluatedYears})`);
  if (refValues.length >= 3 && !(result.noise > requirements.minNoise)) result.reasons.push('la referencia no varía de un año a otro, así que no se puede medir su variabilidad');

  if (refValues.length && evalValues.length) {
    result.delta = result.evaluatedMean - result.referenceMean;
    if (indicator.percent && result.referenceMean >= (indicator.minMeanForPercent ?? 0) && result.referenceMean > 0) {
      result.percent = (result.delta / result.referenceMean) * 100;
    }
  }
  if (result.reasons.length) return result;

  result.snr = result.delta / result.noise;
  const strength = indicator.direction === 'both' ? Math.abs(result.snr) : result.snr;
  const { attention, high } = indicator.criteria;
  result.category = strength >= high ? 'high' : strength >= attention ? 'attention' : 'none';
  // A clear change in the direction that this criterion does not evaluate
  // (for example, cooler maxima) is reported, not hidden.
  result.opposite = indicator.direction === 'increase' && result.snr <= -attention;
  return result;
}

/** Key that identifies a sampled cell across years. */
export const cellKey = (lat, lon) => `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;

/**
 * Evaluate every sampled point.
 * @param {object} args
 * @param {Map<number, Array<object>>} args.fields year → cells of that year (from the NASA service)
 * @param {object} args.indicator
 * @param {{start:number,end:number}} args.referencePeriod
 * @param {{start:number,end:number}} args.evaluatedPeriod
 */
export function evaluateField({ fields, indicator, referencePeriod = REFERENCE_PERIOD, evaluatedPeriod, requirements = DATA_REQUIREMENTS }) {
  const refYears = yearsOf(referencePeriod);
  const evalYears = yearsOf(evaluatedPeriod);
  const points = new Map();
  const collect = (years, bucket) => years.forEach(year => {
    for (const cell of fields.get(year) ?? []) {
      const key = cellKey(cell.lat, cell.lon);
      if (!points.has(key)) points.set(key, { key, lat: cell.lat, lon: cell.lon, reference: [], evaluated: [] });
      const value = cell[indicator.field];
      if (Number.isFinite(value) && cell.days >= requirements.minValidDays) points.get(key)[bucket].push({ year, value });
    }
  });
  collect(refYears, 'reference');
  collect(evalYears, 'evaluated');
  return [...points.values()].map(point => ({
    key: point.key,
    lat: point.lat,
    lon: point.lon,
    reference: point.reference,
    evaluated: point.evaluated,
    ...evaluatePoint({
      reference: point.reference,
      evaluated: point.evaluated,
      indicator,
      referenceYearsRequested: refYears.length,
      evaluatedYearsRequested: evalYears.length,
      requirements
    })
  }));
}

/**
 * Summary of the evaluated points. The mean change is a SIMPLE mean of the
 * sampled points that have sufficient data; it is not an area average. The
 * cos(latitude)-weighted mean of the same points is given for comparison
 * (each sample stands for a 10° box whose area shrinks with latitude), but it
 * is still a mean of samples, not of the whole land surface.
 */
export function summarizeEvaluation(points) {
  const counts = Object.fromEntries(CATEGORY_ORDER.map(id => [id, 0]));
  points.forEach(point => { counts[point.category] += 1; });
  const valid = points.filter(point => point.category !== 'insufficient');
  const meanDelta = mean(valid.map(point => point.delta));
  let weightSum = 0;
  let weighted = 0;
  valid.forEach(point => { const w = Math.cos((point.lat * Math.PI) / 180); weightSum += w; weighted += w * point.delta; });
  const referenceMean = mean(valid.map(point => point.referenceMean));
  return {
    total: points.length,
    counts,
    evaluated: valid.length,
    meanDelta,
    weightedMeanDelta: weightSum ? weighted / weightSum : NaN,
    meanReference: referenceMean,
    // Change of the mean relative to the mean reference of the same points
    // (ratio of means, not a mean of percentages).
    percentOfMeans: valid.length && referenceMean > 0 ? (meanDelta / referenceMean) * 100 : null,
    latitudeRange: valid.length ? [Math.min(...valid.map(p => p.lat)), Math.max(...valid.map(p => p.lat))] : null
  };
}

/** Strongest signals first (by |S/N| for 'both', S/N for 'increase'). */
export function rankBySignal(points, indicator) {
  const strength = point => (indicator.direction === 'both' ? Math.abs(point.snr) : point.snr);
  return points.filter(point => point.category !== 'insufficient').sort((a, b) => strength(b) - strength(a));
}
