// Ecological simulation engine of AetherScope (pure: no network, no
// interface, no country or region hard-coded). Shared by the ecological lab
// and by the «Impacto ecológico» panel of Simulación (0.25).
//
// Question it answers: under a HYPOTHETICAL change of temperature,
// precipitation and humidity at a place, would the conditions there move
// beyond what the available evidence says about a species?
//
// Evidence, in order of strength (docs/LABORATORIO-ECOLOGICO.md):
//  1. Physiological limit measured in the laboratory (critical thermal
//     maximum, CTmax; GlobTherm, or ramping experiments compiled by Buckley
//     et al. 2022 for lizards). Used only for terrestrial ectothermic animals,
//     compared with AIR temperature at the place taken from NASA
//     NEX-GDDP-CMIP6 (historical simulation, bias-corrected; baseline.absolute):
//       – 'incompatible' the mean daily maximum of the year reaches CTmax;
//       – 'stress'       only the highest daily maximum of the period reaches it;
//       – 'stable'       neither reaches it.
//     The reanalysis grid used for envelopes is NOT used here: its absolute
//     maxima are biased in some regions (docs/LABORATORIO-ECOLOGICO.md).
//     The habitual temperature of a place is never used as a limit.
//  2. Climate envelope from the species' records (an ESTIMATE of where it
//     has been recorded, not of what it tolerates):
//       – 'stable'   the scenario stays inside the central 90 % (p05–p95);
//       – 'moderate' it leaves p05–p95 but stays within the recorded range;
//       – 'outside'  it leaves the recorded range.
//     Leaving the envelope can never produce 'stress' or 'incompatible': not
//     having been recorded in a climate does not prove the species cannot
//     live in it.
//  3. Neither → 'insufficient'.
// A threat category (IUCN or national) never changes the result: it is shown
// as conservation context only.
//
// Every number used as a threshold comes from the evidence itself (CTmax,
// recorded percentiles and extremes) or from the data-quality rules below,
// which are about the amount and resolution of the data and are configurable.

/** Outcomes, from least to most severe ('insufficient' is apart). */
export const OUTCOMES = ['stable', 'moderate', 'outside', 'stress', 'incompatible', 'insufficient'];
const RANK = { insufficient: -1, stable: 0, moderate: 1, outside: 2, stress: 3, incompatible: 4 };
/** Four states of 0.22–0.24, kept for compatibility (alerts, stored data, tests). */
export const STATES = ['stable', 'stress', 'high', 'insufficient'];
export const LEGACY_STATE = { stable: 'stable', moderate: 'stable', outside: 'stress', stress: 'stress', incompatible: 'high', insufficient: 'insufficient' };
const STATE_RANK = { insufficient: -1, stable: 0, stress: 1, high: 2 };

export const ENGINE_RULES = {
  minEnvelopeCells: 5,      // distinct grid cells with records
  minEnvelopeRecords: 10,   // records used for the envelope
  // °C / mm-fraction / % margin when testing that the place lies inside the
  // envelope. Since 0.25 it is also the smallest change that can move the
  // place across an envelope bound: smaller changes are within the
  // uncertainty of the grid and never produce a warning.
  baselineTolerance: 0.5,
  measuredElsewhereKm: 250, // a thermal limit measured farther than this from the place is flagged
  // Changes larger than the range explored by the global simulator and the
  // lab (−2…+6 °C) are flagged as extreme: evaluated per species as usual,
  // but marked as outside the range of the integrated scenarios.
  extremeDeltaT: 6
};

/** Great-circle distance in km between two { lat, lon } points. */
export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const SCENARIO_LIMITS = {
  dT: { min: -2, max: 6, step: 0.1 },        // °C
  dP: { min: -50, max: 50, step: 1 },        // % of annual precipitation
  dRH: { min: -20, max: 20, step: 1 },       // percentage points
  horizons: [2030, 2040, 2050, 2070, 2100]
};

/**
 * Change applied in `year` for a scenario that reaches its full values at
 * `horizon`, growing linearly from `startYear` (an illustrative path, not a
 * projection).
 */
export function scenarioAt(scenario, year = scenario.horizon) {
  const span = scenario.horizon - scenario.startYear;
  const fraction = span > 0 ? Math.min(1, Math.max(0, (year - scenario.startYear) / span)) : 1;
  return {
    year,
    fraction,
    // `|| 0` avoids a negative zero at the start year.
    dT: (scenario.dT ?? 0) * fraction || 0,
    dP: (scenario.dP ?? 0) * fraction || 0,
    dRH: (scenario.dRH ?? 0) * fraction || 0
  };
}

const worstOutcome = outcomes => outcomes.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'insufficient');

function withState(result) {
  return { ...result, state: LEGACY_STATE[result.outcome] };
}

function physiologicalTemperature(limit, absolute, dT) {
  // Cooling: the upper limit says nothing, and no lower limit can be compared
  // (the integrated absolute baseline has daily maxima only).
  if (dT < 0) {
    return withState({
      outcome: 'insufficient', basis: 'physiological', threshold: limit.ctmax,
      reason: 'escenario de enfriamiento: el límite superior (CTmax) no aplica y el clima de referencia integrado no tiene temperaturas mínimas diarias para comparar con un límite inferior',
      cooling: true
    });
  }
  const level = d => (absolute.meanDailyMax + d >= limit.ctmax ? 'incompatible' : absolute.highestDailyMax + d >= limit.ctmax ? 'stress' : 'stable');
  const atBaseline = level(0);
  const typical = absolute.meanDailyMax + dT;
  const extreme = absolute.highestDailyMax + dT;
  const base = {
    basis: 'physiological',
    exposure: { meanDailyMax: typical, highestDailyMax: extreme },
    threshold: limit.ctmax,
    marginTypical: limit.ctmax - typical,
    marginExtreme: limit.ctmax - extreme,
    // Thermal safety margin with today's climate (CTmax − habitat temperature).
    safetyMargin: { toHighest: limit.ctmax - absolute.highestDailyMax, toMeanMax: limit.ctmax - absolute.meanDailyMax }
  };
  // The species lives here although the usual daily maximum already reaches
  // its measured limit: body temperature is buffered (shade, behaviour…), so
  // the comparison with air temperature is not informative.
  if (atBaseline === 'incompatible') {
    return withState({ ...base, outcome: 'insufficient', reason: 'la máxima diaria habitual del clima actual ya alcanza el límite medido: la comparación con la temperatura del aire no es informativa en este lugar', alreadyAtBaseline: true });
  }
  // The hottest day of today's climate already reaches the limit and the
  // species lives here: that comparison does not describe a change, so only
  // the usual daily maximum can move the result.
  if (atBaseline === 'stress') {
    return withState({ ...base, outcome: typical >= limit.ctmax ? 'incompatible' : 'stable', alreadyAtBaseline: true });
  }
  return withState({ ...base, outcome: level(dT), alreadyAtBaseline: false });
}

/** Is the place itself inside the envelope? If not, the envelope says nothing useful there. */
function insideAtBaseline(value, range, tolerance) {
  return value >= range.min - tolerance && value <= range.max + tolerance;
}

function envelopeVariable({ name, baselineValue, projected, range, tolerance, unit }) {
  if (!range || !Number.isFinite(baselineValue)) return withState({ outcome: 'insufficient', basis: null, reason: 'sin envolvente para esta variable' });
  if (!insideAtBaseline(baselineValue, range, tolerance)) {
    return withState({ outcome: 'insufficient', basis: 'envelope', reason: 'el clima actual del lugar ya queda fuera de la envolvente registrada; la comparación no es informativa', baselineValue, range, unit });
  }
  // Every bound includes the place itself plus the tolerance, so an unchanged
  // scenario is always 'stable' and changes smaller than the tolerance never
  // cross a bound.
  const upper = Math.max(range.max, baselineValue + tolerance);
  const lower = Math.min(range.min, baselineValue - tolerance);
  const outside = projected > upper ? 'above' : projected < lower ? 'below' : null;
  const hasCore = Number.isFinite(range.p05) && Number.isFinite(range.p95);
  const coreUpper = hasCore ? Math.max(range.p95, baselineValue + tolerance) : null;
  const coreLower = hasCore ? Math.min(range.p05, baselineValue - tolerance) : null;
  const tail = !outside && hasCore ? (projected > coreUpper ? 'above' : projected < coreLower ? 'below' : null) : null;
  return withState({
    outcome: outside ? 'outside' : tail ? 'moderate' : 'stable',
    basis: 'envelope',
    variable: name,
    baselineValue,
    projected,
    range,
    outside,
    tail,
    unit
  });
}

/**
 * Evaluate one species.
 *   evidence  { thermalLimit?: { ctmax, usable, measuredAt? }, envelope?: computeEnvelope() result }
 *   baseline  climate of the place (envelope.js cellClimate shape + absolute + point)
 *   change    scenarioAt() result (or any { dT, dP, dRH })
 * Returns { outcome, state, variables: { temperature, precipitation, humidity },
 *           drivers, evidenceKinds, uncertainty, confidence, extreme }.
 */
export function evaluateSpecies({ evidence = {}, baseline, change }, rules = ENGINE_RULES) {
  const variables = {};
  const evidenceKinds = [];
  const uncertainty = new Set(['hypothetical-scenario']);
  const extreme = Math.abs(change?.dT ?? 0) > rules.extremeDeltaT;
  if (extreme) uncertainty.add('extreme-scenario');
  if (!baseline) {
    return { outcome: 'insufficient', state: 'insufficient', variables: {}, drivers: [], evidenceKinds, uncertainty: [...uncertainty, 'no-baseline'], confidence: 'insufficient', extreme, reason: 'sin clima de referencia del lugar' };
  }

  const limitAvailable = evidence.thermalLimit?.usable && Number.isFinite(evidence.thermalLimit.ctmax);
  const absolute = baseline.absolute && Number.isFinite(baseline.absolute.meanDailyMax) && Number.isFinite(baseline.absolute.highestDailyMax) ? baseline.absolute : null;
  const limit = limitAvailable && absolute ? evidence.thermalLimit : null;
  if (limitAvailable && !absolute) uncertainty.add('no-absolute-baseline');
  const env = evidence.envelope;
  const envelopeOk = env && env.cells >= rules.minEnvelopeCells && env.records >= rules.minEnvelopeRecords;
  if (env && !envelopeOk) uncertainty.add('few-records');
  let measuredElsewhere = false;

  // Temperature: the physiological limit and the envelope are different
  // questions; both are evaluated when available and the result is the more
  // severe of the two (the envelope alone can never exceed 'outside').
  const envTemperature = envelopeOk ? envelopeVariable({
    name: 'temperature', baselineValue: baseline.tmaxMean, projected: baseline.tmaxMean + change.dT,
    range: env.tmaxMean, tolerance: rules.baselineTolerance, unit: '°C'
  }) : null;
  if (limit) {
    const physiological = physiologicalTemperature(limit, absolute, change.dT);
    evidenceKinds.push('physiological');
    uncertainty.add('air-vs-body-temperature');
    if (physiological.alreadyAtBaseline) uncertainty.add('already-at-baseline');
    if (physiological.cooling) uncertainty.add('cold-limit-not-compared');
    // Tolerance can differ between populations: flag a limit measured far away.
    const at = limit.measuredAt;
    const place = baseline.point;
    if (at && place && [at.lat, at.lon, place.lat, place.lon].every(Number.isFinite) && distanceKm(at, place) > rules.measuredElsewhereKm) {
      uncertainty.add('measured-elsewhere');
      measuredElsewhere = true;
    }
    const outcome = worstOutcome([physiological.outcome, envTemperature?.outcome ?? 'insufficient']);
    variables.temperature = withState({ ...physiological, outcome, physiologicalOutcome: physiological.outcome, envelope: envTemperature });
  } else if (envTemperature) {
    variables.temperature = envTemperature;
  } else {
    variables.temperature = withState({ outcome: 'insufficient', basis: null, reason: 'sin límite fisiológico documentado ni registros suficientes' });
  }
  if (!limit && change.dT < 0 && evidence.thermalLimit?.lower?.usable) uncertainty.add('cold-limit-not-compared');

  if (envelopeOk) {
    evidenceKinds.push('envelope');
    uncertainty.add('envelope-is-not-tolerance');
    uncertainty.add('sampling-bias');
    uncertainty.add('grid-resolution');
    variables.precipitation = envelopeVariable({
      name: 'precipitation', baselineValue: baseline.prAnnual, projected: baseline.prAnnual * (1 + change.dP / 100),
      range: env.prAnnual, tolerance: Math.max(1, baseline.prAnnual * 0.02), unit: 'mm'
    });
    variables.humidity = envelopeVariable({
      name: 'humidity', baselineValue: baseline.rhMean, projected: Math.min(100, Math.max(0, baseline.rhMean + change.dRH)),
      range: env.rhMean, tolerance: rules.baselineTolerance, unit: '%'
    });
  } else {
    variables.precipitation = withState({ outcome: 'insufficient', basis: null, reason: 'registros insuficientes para una envolvente' });
    variables.humidity = withState({ outcome: 'insufficient', basis: null, reason: 'registros insuficientes para una envolvente' });
  }
  uncertainty.add('reanalysis-climate');

  // Envelope evidence alone can never go beyond 'outside'.
  for (const value of Object.values(variables)) {
    if (value.basis === 'envelope' && RANK[value.outcome] > RANK.outside) Object.assign(value, withState({ outcome: 'outside' }));
  }

  const outcome = worstOutcome(Object.values(variables).map(v => v.outcome));
  const drivers = outcome === 'insufficient' || outcome === 'stable'
    ? []
    : Object.entries(variables).filter(([, v]) => v.outcome === outcome).map(([name]) => name);
  // Confidence describes the evidence, not the result: 'medium' only with a
  // limit measured near the place; 'low' with a limit measured elsewhere or
  // an envelope; never 'high' (no integrated source measures the response of
  // the species in the field).
  const usedPhysiological = Boolean(limit) && variables.temperature.physiologicalOutcome !== 'insufficient';
  const confidence = outcome === 'insufficient' ? 'insufficient' : usedPhysiological && !measuredElsewhere ? 'medium' : 'low';
  return { outcome, state: LEGACY_STATE[outcome], variables, drivers, evidenceKinds, uncertainty: [...uncertainty], confidence, extreme };
}

/** Evaluate many species: { [speciesId]: result }. */
export function evaluateAll(items, baseline, change, rules = ENGINE_RULES) {
  const out = {};
  for (const item of items) out[item.id] = evaluateSpecies({ evidence: item.evidence, baseline, change }, rules);
  return out;
}

/** Counts per legacy state (0.22–0.24). */
export function summarize(results) {
  const counts = { stable: 0, stress: 0, high: 0, insufficient: 0 };
  for (const result of Object.values(results)) counts[result.state] += 1;
  return counts;
}

/** Counts per outcome (0.25). */
export function summarizeOutcomes(results) {
  const counts = Object.fromEntries(OUTCOMES.map(o => [o, 0]));
  for (const result of Object.values(results)) counts[result.outcome] += 1;
  return counts;
}

function changes(previous, current, change, key, rank) {
  const alerts = [];
  for (const [id, now] of Object.entries(current)) {
    const before = previous?.[id];
    if (!before || before[key] === now[key]) continue;
    const variables = Object.entries(now.variables)
      .filter(([name, v]) => v[key] !== before.variables?.[name]?.[key])
      .map(([name]) => name);
    alerts.push({
      speciesId: id,
      from: before[key],
      to: now[key],
      worsened: rank[now[key]] > rank[before[key]],
      variables,
      evidenceKinds: now.evidenceKinds,
      uncertainty: now.uncertainty,
      change: { year: change?.year, dT: change?.dT, dP: change?.dP, dRH: change?.dRH }
    });
  }
  return alerts.sort((a, b) => Number(b.worsened) - Number(a.worsened));
}

/**
 * Simulation alerts: species whose state changed between two evaluations.
 * They are results of the simulation, never real environmental warnings.
 */
export const stateChanges = (previous, current, change) => changes(previous, current, change, 'state', STATE_RANK);
/** Same, by outcome (0.25). */
export const outcomeChanges = (previous, current, change) => changes(previous, current, change, 'outcome', RANK);
