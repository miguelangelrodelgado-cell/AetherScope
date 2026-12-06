// Ecological impact of a Simulación scenario (0.25). Pure functions: they
// translate what the simulator shows into the local change the ecological
// engine (engine.js) understands, choose the species zone, and phrase each
// result with responsible wording. No species, tolerance or threshold is
// defined here.
import { BAND_DEGREES, LAT_BANDS, bandChanges, CURRENT_WARMING, fromPreindustrial } from '../science/globalSimulation.js';
import { PRESET_REGIONS, countryById, makeRegion } from '../coverage/coverage.js';
import { ENGINE_RULES, distanceKm } from './engine.js';

/** Index of the 5° latitude band that contains `latitude`. */
export function bandIndex(latitude) {
  const lat = Math.max(-90, Math.min(89.999, latitude));
  return Math.min(LAT_BANDS.length - 1, Math.floor((lat + 90) / BAND_DEGREES));
}

/**
 * «Planeta» mode → local temperature change at the place.
 * The simulator shows a change relative to a reference (1850–1900 or today).
 * The ecological baseline is today's climate (NEX-GDDP-CMIP6 2005–2014 and
 * NASA POWER 2001–2025), so the local change is the band value of the shown
 * scenario MINUS the band value of today's level, both with the same
 * illustrative latitude pattern. Precipitation and humidity do not change in
 * this mode (the global simulator does not model them).
 */
export function localChangeFromGlobal({ shown, contrast, referenceId, latitude }) {
  const index = bandIndex(latitude);
  const now = fromPreindustrial(CURRENT_WARMING.value, referenceId);
  const scenarioBand = bandChanges(shown, contrast)[index];
  const nowBand = bandChanges(now, contrast)[index];
  // Rounded to 0.1 °C, the precision of the simulator's controls and of the
  // value shown, so the evaluation uses exactly the number the user sees.
  const dT = Math.round((scenarioBand - nowBand) * 10) / 10 || 0;
  return {
    dT, dP: 0, dRH: 0,
    mode: 'planet',
    band: LAT_BANDS[index],
    method: 'band-minus-current',
    notes: ['precipitation-not-simulated', 'humidity-not-simulated', 'latitude-pattern-illustrative']
  };
}

/**
 * «Región local» mode → local change. The simulator compares an absolute
 * temperature with the current temperature reported by Open-Meteo, and sets
 * an absolute relative humidity; the engine needs changes, so:
 *   ΔT  = simulated temperature − current temperature (Open-Meteo);
 *   ΔHR = chosen humidity − current humidity (Open-Meteo), when known and
 *         only once the user has moved the humidity control (`humidity`
 *         null otherwise: the control's starting value is not a datum).
 * The simulator's precipitation (mm/day, a momentary intensity) cannot be
 * compared with annual precipitation and is not used.
 */
export function localChangeFromRegion({ simulated, reference, humidity, referenceHumidity }) {
  if (!Number.isFinite(simulated) || !Number.isFinite(reference)) return null;
  const dT = Math.round((simulated - reference) * 10) / 10 || 0;
  const hasHumidity = Number.isFinite(humidity) && Number.isFinite(referenceHumidity);
  const dRH = hasHumidity ? Math.round(humidity - referenceHumidity) || 0 : 0;
  const notes = ['precipitation-not-comparable', 'instantaneous-reference'];
  if (!Number.isFinite(humidity)) notes.push('humidity-not-set');
  else if (!Number.isFinite(referenceHumidity)) notes.push('humidity-reference-missing');
  return { dT, dP: 0, dRH, mode: 'region', method: 'target-minus-current', notes };
}

// ---- Species zone -----------------------------------------------------------

export const ZONE_RADII_KM = [10, 25, 50];
export const DEFAULT_ZONE_KM = 10;
// A preset zone with the same radius is reused when the point is this close
// to its centre, so data already prepared in the lab is not downloaded again.
const PRESET_SNAP_KM = 2;

/**
 * Coverage of the biodiversity data at a point. A country code given by the
 * geocoder decides; otherwise the country's bounding box is used (near a
 * border the zone may include records from the neighbouring country).
 */
export function coverageAt(point, countryCode = null) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return { available: false, reason: 'no-point' };
  const colombia = countryById('CO');
  if (countryCode) {
    const country = countryById(countryCode.toUpperCase());
    if (country?.status === 'available') return { available: true, country: country.id, basis: 'geocoder' };
    return { available: false, reason: country ? 'coming-soon' : 'not-covered', country: country?.id ?? countryCode.toUpperCase() };
  }
  const { bbox } = colombia;
  const inside = point.lat >= bbox.minLat && point.lat <= bbox.maxLat && point.lon >= bbox.minLon && point.lon <= bbox.maxLon;
  return inside ? { available: true, country: 'CO', basis: 'bbox' } : { available: false, reason: 'not-covered' };
}

/** Species zone around a point: a preset zone when it matches, otherwise a radius zone. */
export function zoneForPoint(point, radiusKm = DEFAULT_ZONE_KM, country = 'CO') {
  const preset = PRESET_REGIONS.find(region => region.kind === 'radius' && region.radiusKm === radiusKm && distanceKm(region.center, point) <= PRESET_SNAP_KM);
  if (preset) return preset;
  const lat = Math.round(point.lat * 1000) / 1000;
  const lon = Math.round(point.lon * 1000) / 1000;
  return makeRegion({
    id: `sim-${lat},${lon}-${radiusKm}`,
    country,
    kind: 'radius',
    name: `${lat.toFixed(3)}°, ${lon.toFixed(3)}° (${radiusKm} km)`,
    center: { lat, lon },
    radiusKm
  });
}

// ---- Wording ----------------------------------------------------------------

/** Responsible wording of each outcome (never «dies», «disappears»…). */
export const OUTCOME_TEXT = {
  stable: { label: 'Condiciones relativamente estables', effect: 'Con la evidencia disponible, el escenario no lleva las condiciones del lugar fuera de lo documentado para la especie.' },
  moderate: { label: 'Cambio moderado en la idoneidad del hábitat', effect: 'Posible reducción de idoneidad ambiental: el escenario se aleja del intervalo donde se concentra la mayoría de los registros, sin salir del intervalo registrado.' },
  outside: { label: 'Condiciones fuera del intervalo documentado', effect: 'Posible alteración de las condiciones del hábitat: el escenario sale del intervalo climático donde se ha registrado la especie. No haber sido registrada en esas condiciones no demuestra que no pueda vivir en ellas.' },
  stress: { label: 'Posible estrés térmico', effect: 'Riesgo potencial de estrés térmico: la temperatura máxima más alta del escenario alcanza el límite térmico medido en laboratorio para la especie.' },
  incompatible: { label: 'Posible incompatibilidad con límites fisiológicos conocidos', effect: 'La temperatura máxima diaria habitual del escenario alcanza el límite térmico medido para la especie. Se compara con la temperatura del aire; la del cuerpo depende de la sombra, la humedad y el comportamiento.' },
  insufficient: { label: 'Evidencia insuficiente', effect: 'Evidencia insuficiente para determinar el impacto: no hay límite fisiológico documentado ni registros suficientes para estimar el intervalo climático de la especie.' }
};

/** Confidence labels: they describe the evidence, never the outcome. */
export const CONFIDENCE_TEXT = {
  medium: 'Media: límite medido en laboratorio en una población cercana (menos de {km} km).',
  low: 'Baja: límite medido en otra población o intervalo estimado a partir de registros.',
  insufficient: 'Sin evidencia suficiente.'
};

/**
 * Kinds of information shown next to each result, so modelled results, real
 * observations and hypotheses are never mixed up.
 */
export const INFO_KINDS = {
  observed: 'Observado',      // GBIF records; laboratory measurements
  modelled: 'Modelado',       // NASA reanalysis / bias-corrected simulation; envelopes; engine results
  hypothetical: 'Hipotético'  // the scenario chosen by the user
};

/** Evidence items of one species result, each with its kind and source. */
export function evidenceItems(species, result, profile) {
  const items = [{ kind: 'hypothetical', text: 'Escenario elegido en Simulación (no es una proyección).' }];
  const env = species.evidence?.envelope;
  if (env?.cells) items.push({ kind: 'observed', text: 'Registros de GBIF: {records} registros en {cells} celdas de rejilla.', values: { records: env.records, cells: env.cells }, source: 'GBIF.org' });
  if (result.evidenceKinds.includes('envelope')) items.push({ kind: 'modelled', text: 'Intervalo climático estimado a partir de esos registros sobre la rejilla NASA POWER (MERRA-2, 2001–2025).', source: 'NASA POWER' });
  if (profile?.upper) items.push({ kind: 'observed', text: profile.upper.usable ? 'Límite térmico superior medido en laboratorio.' : 'Dato térmico documentado que no se usa para clasificar.', source: profile.upper.reference });
  if (result.evidenceKinds.includes('physiological')) items.push({ kind: 'modelled', text: 'Temperatura del aire del lugar: NASA NEX-GDDP-CMIP6, simulación histórica corregida de sesgo (2005–2014).', source: 'NASA NEX-GDDP-CMIP6' });
  items.push({ kind: 'modelled', text: 'Resultado calculado por el motor ecológico de AetherScope con reglas documentadas.', source: 'docs/LABORATORIO-ECOLOGICO.md' });
  return items;
}

export const confidenceText = (code, t = s => s) => t(CONFIDENCE_TEXT[code] ?? CONFIDENCE_TEXT.insufficient, { km: ENGINE_RULES.measuredElsewhereKm });
