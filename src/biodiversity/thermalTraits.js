// Documented thermal traits of species (pure: no network).
//
// Two static, versioned subsets (public/data/biodiversity), both CC0:
//  - GlobTherm (Bennett et al. 2018): upper limits measured in the laboratory
//    (CTmax and, since 0.25, the lower limit of the same rows);
//  - thermal performance curves compiled by Buckley, Huey & Kingsolver (2022):
//    CTmin, Topt and CTmax per population. For lizards the limits come from
//    temperature ramping experiments and Topt is the BODY temperature of
//    maximum sprint speed; for insects Topt is the temperature of maximum
//    population growth rate and the limits were EXTRAPOLATED from the fitted
//    curve, so they are shown but never used as physiological limits.
//
// The merged entry keeps the legacy fields of a GlobTherm entry (ctmax,
// usable, reference, measuredAt, note, reason) because the ecological engine
// and the species sheet read them, and adds `lower`, `optima`, `sources`.
// Nothing here is estimated by AetherScope: every number is copied from its
// source, with the source next to it.

export const TRAIT_SOURCES = {
  globtherm: { id: 'globtherm', label: 'GlobTherm (Bennett et al. 2018)', license: 'CC0 1.0', url: 'https://doi.org/10.1038/sdata.2018.22' },
  tpc: { id: 'tpc', label: 'Buckley, Huey y Kingsolver (2022)', license: 'CC0 1.0', url: 'https://doi.org/10.5061/dryad.vhhmgqnwq' }
};

const isNumber = Number.isFinite;

export const TRAIT_REASONS = {
  extrapolatedLower: 'CTmin estimado extrapolando la curva de rendimiento, no medido.',
  extrapolatedUpper: 'CTmax estimado extrapolando la curva de rendimiento poblacional, no medido; no se usa para clasificar.'
};

function fromPopulation(population, entry) {
  const lizard = population.limitsMethod === 'ramping';
  return {
    lizard,
    reference: `${population.source}, vía ${TRAIT_SOURCES.tpc.label}`,
    measuredAt: population.measuredAt ?? null
  };
}

/** Lower limit of a GlobTherm row (schema 2), in the merged shape. */
function globthermLower(row) {
  const lower = row.lower;
  if (!lower || !isNumber(lower.value)) return null;
  return {
    value: lower.value,
    metric: lower.metric,
    usable: Boolean(lower.usable && lower.metric === 'ctmin'),
    reason: lower.reason ?? null,
    reference: lower.reference,
    measuredAt: lower.measuredAt ?? null,
    n: lower.n ?? null,
    source: 'globtherm'
  };
}

/** Optimum temperatures documented for a TPC entry. */
function optimaOf(tpcEntry) {
  return (tpcEntry?.populations ?? [])
    .filter(p => isNumber(p.topt))
    .map(p => ({
      value: p.topt,
      performance: p.performance,          // 'sprint-speed' | 'population-growth-rate'
      bodyTemperature: p.performance === 'sprint-speed',
      ...fromPopulation(p, tpcEntry),
      source: 'tpc'
    }));
}

/**
 * Merge both documents into Map(gbifKey → entry).
 * GlobTherm keeps priority for the upper limit (it is the primary compilation
 * of measured tolerances); the curves add the optimum and, when GlobTherm has
 * none, a lower limit or (lizards only) an upper limit.
 */
export function mergeThermalTraits(globthermDoc, tpcDoc) {
  const index = new Map();
  for (const row of globthermDoc?.entries ?? []) {
    index.set(row.gbifKey, { ...row, upperSource: 'globtherm', lower: globthermLower(row), optima: [], sources: ['globtherm'] });
  }
  for (const entry of tpcDoc?.entries ?? []) {
    const populations = entry.populations ?? [];
    const first = populations.find(p => isNumber(p.ctmax)) ?? null;
    const firstLower = populations.find(p => isNumber(p.ctmin)) ?? null;
    const existing = index.get(entry.gbifKey);
    const optima = optimaOf(entry);
    const lowerFromTpc = firstLower ? {
      value: firstLower.ctmin,
      metric: firstLower.limitsMethod === 'ramping' ? 'ctmin' : 'ctmin-extrapolated',
      usable: firstLower.limitsMethod === 'ramping',
      reason: firstLower.limitsMethod === 'ramping' ? null : TRAIT_REASONS.extrapolatedLower,
      ...fromPopulation(firstLower, entry),
      n: null,
      source: 'tpc'
    } : null;
    if (existing) {
      existing.optima = optima;
      existing.lower = existing.lower ?? lowerFromTpc;
      existing.tpc = populations;
      existing.sources = [...new Set([...existing.sources, 'tpc'])];
      continue;
    }
    const lizard = first?.limitsMethod === 'ramping';
    index.set(entry.gbifKey, {
      gbifKey: entry.gbifKey,
      acceptedName: entry.acceptedName,
      reportedName: entry.reportedName,
      class: lizard ? 'Squamata' : (first?.taxa === 'insects' ? 'Insecta' : null),
      ctmax: first?.ctmax ?? null,
      metric: lizard ? 'ctmax' : 'ctmax-extrapolated',
      n: null,
      reference: first ? fromPopulation(first, entry).reference : null,
      measuredAt: first?.measuredAt ?? null,
      usable: Boolean(lizard && isNumber(first?.ctmax)),
      reason: first && !lizard ? TRAIT_REASONS.extrapolatedUpper : null,
      note: entry.reportedName !== entry.acceptedName ? `Publicado como ${entry.reportedName}; nombre aceptado actual: ${entry.acceptedName}.` : null,
      upperSource: first ? 'tpc' : null,
      lower: lowerFromTpc,
      optima,
      tpc: populations,
      sources: ['tpc']
    });
  }
  return index;
}

/**
 * Thermal summary of one species for the interface and the impact panel:
 * which traits are documented, which are usable by the engine and which are
 * missing. `habitat` (optional) is the absolute baseline of the place.
 */
export function thermalProfile(entry, habitat = null) {
  if (!entry) return { documented: false, upper: null, lower: null, optima: [], safetyMargin: null, missing: ['upper', 'lower', 'optimum'] };
  const upper = isNumber(entry.ctmax) ? {
    value: entry.ctmax, metric: entry.metric, usable: Boolean(entry.usable), reason: entry.reason ?? null,
    reference: entry.reference, measuredAt: entry.measuredAt ?? null, n: entry.n ?? null, source: entry.upperSource ?? 'globtherm'
  } : null;
  const lower = entry.lower ?? null;
  const optima = entry.optima ?? [];
  // Thermal safety margin (CTmax − habitat temperature): only with a usable,
  // measured upper limit and a bias-corrected absolute baseline.
  const safetyMargin = upper?.usable && habitat && isNumber(habitat.highestDailyMax) && isNumber(habitat.meanDailyMax)
    ? { toHighest: upper.value - habitat.highestDailyMax, toMeanMax: upper.value - habitat.meanDailyMax }
    : null;
  const missing = [];
  if (!upper) missing.push('upper');
  if (!lower) missing.push('lower');
  if (!optima.length) missing.push('optimum');
  return { documented: true, upper, lower, optima, safetyMargin, missing };
}
