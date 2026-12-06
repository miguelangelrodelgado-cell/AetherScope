import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateSpecies, evaluateAll, summarizeOutcomes, outcomeChanges, OUTCOMES, LEGACY_STATE, ENGINE_RULES } from '../src/ecosim/engine.js';
import { localChangeFromGlobal, localChangeFromRegion, coverageAt, zoneForPoint, bandIndex, OUTCOME_TEXT, evidenceItems } from '../src/ecosim/impact.js';
import { EFFECT_DIMENSIONS, effectDimensions } from '../src/ecosim/effects.js';
import { mergeThermalTraits, thermalProfile } from '../src/biodiversity/thermalTraits.js';
import { withCurrentTraits, thermalEvidence } from '../src/ecosim/prepare.js';
import { CURRENT_WARMING, bandChanges } from '../src/science/globalSimulation.js';

// Synthetic, clearly invented numbers: these tests check the RULES, not any species.
const baseline = { tmaxMean: 32, tmaxAbs: 38, prAnnual: 1000, prDriest: 10, rhMean: 70, absolute: { meanDailyMax: 31, highestDailyMax: 36 }, point: { lat: 9.6, lon: -73.6 } };
const envelope = {
  records: 60, cells: 20,
  tmaxMean: { min: 26, p05: 28, p50: 31, p95: 34, max: 36 },
  prAnnual: { min: 600, p05: 700, p50: 1100, p95: 1800, max: 2200 },
  rhMean: { min: 55, p05: 60, p50: 72, p95: 82, max: 88 }
};
const change = (dT = 0, dP = 0, dRH = 0) => ({ dT, dP, dRH });
const glob = JSON.parse(readFileSync(new URL('../public/data/biodiversity/globtherm-colombia-v1.json', import.meta.url)));
const tpc = JSON.parse(readFileSync(new URL('../public/data/biodiversity/tpc-buckley2022-colombia-v1.json', import.meta.url)));

test('Seis resultados: estable, cambio moderado y fuera del intervalo con la envolvente', () => {
  const evidence = { envelope };
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(0) }).outcome, 'stable');
  // 32 + 1 = 33 ≤ p95 34 → estable.
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(1) }).outcome, 'stable');
  // 32 + 3 = 35: fuera del 90 % central (p95 34) pero dentro del máximo 36 → moderado.
  const moderate = evaluateSpecies({ evidence, baseline, change: change(3) });
  assert.equal(moderate.outcome, 'moderate');
  assert.equal(moderate.variables.temperature.tail, 'above');
  assert.equal(moderate.state, 'stable', 'compatibilidad: el estado de 0.24 no cambia');
  // 32 + 5 = 37 > 36 → fuera del intervalo documentado.
  const outside = evaluateSpecies({ evidence, baseline, change: change(5) });
  assert.equal(outside.outcome, 'outside');
  assert.equal(outside.state, 'stress');
  // Enfriamiento: 32 − 5 = 27 < p05 28 → moderado (por debajo); −7 → fuera.
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(-5) }).variables.temperature.tail, 'below');
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(-7) }).outcome, 'outside');
});

test('Seis resultados: estrés y posible incompatibilidad solo con límite fisiológico medido', () => {
  const evidence = { thermalLimit: { ctmax: 40, usable: true } };
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(0) }).outcome, 'stable');
  // Máxima más alta 36 + 4 = 40 → posible estrés; media 31 + 4 = 35.
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(4) }).outcome, 'stress');
  // Media 31 + 9 = 40 → posible incompatibilidad.
  const r = evaluateSpecies({ evidence, baseline, change: change(9) });
  assert.equal(r.outcome, 'incompatible');
  assert.equal(r.state, 'high');
  assert.deepEqual(r.variables.temperature.safetyMargin, { toHighest: 4, toMeanMax: 9 });
  // La envolvente sola nunca produce estrés ni incompatibilidad, ni con +20 °C.
  const huge = evaluateSpecies({ evidence: { envelope }, baseline, change: change(20, -50, -20) });
  assert.equal(huge.outcome, 'outside');
});

test('Incrementos pequeños (±0,5 °C) no generan avisos automáticos', () => {
  // Lugar justo en el borde del 90 % central y del máximo registrado.
  const edge = { ...baseline, tmaxMean: 34 };
  const env = { ...envelope, tmaxMean: { min: 26, p05: 28, p50: 31, p95: 34, max: 34.2 } };
  for (const dT of [-0.5, -0.2, 0, 0.2, 0.5]) {
    assert.equal(evaluateSpecies({ evidence: { envelope: env }, baseline: edge, change: change(dT) }).outcome, 'stable', `ΔT ${dT}`);
  }
  // A partir de la tolerancia sí cruza el umbral.
  assert.equal(evaluateSpecies({ evidence: { envelope: env }, baseline: edge, change: change(0.6) }).outcome, 'outside');
  assert.equal(ENGINE_RULES.baselineTolerance, 0.5);
});

test('Escenario extremo (+10 °C): se marca y se evalúa especie por especie', () => {
  const items = [
    { id: 'limite', evidence: { thermalLimit: { ctmax: 50, usable: true } } },        // 31 + 10 = 41, 36 + 10 = 46 < 50
    { id: 'limite-bajo', evidence: { thermalLimit: { ctmax: 40, usable: true } } },   // 41 ≥ 40
    { id: 'envolvente', evidence: { envelope } },
    { id: 'sin-datos', evidence: {} }
  ];
  const results = evaluateAll(items, baseline, change(10));
  for (const r of Object.values(results)) {
    assert.equal(r.extreme, true);
    assert.ok(r.uncertainty.includes('extreme-scenario'));
  }
  assert.equal(results.limite.outcome, 'stable', 'un escenario extremo no produce un aviso automático para todas');
  assert.equal(results['limite-bajo'].outcome, 'incompatible');
  assert.equal(results.envolvente.outcome, 'outside');
  assert.equal(results['sin-datos'].outcome, 'insufficient');
  assert.equal(evaluateSpecies({ evidence: {}, baseline, change: change(6) }).extreme, false);
  assert.deepEqual(Object.keys(summarizeOutcomes(results)).sort(), [...OUTCOMES].sort());
});

test('Enfriamiento con límite fisiológico: el CTmax no se usa y el límite inferior no se compara', () => {
  const evidence = { thermalLimit: { ctmax: 40, usable: true, lower: { value: 12, usable: true } }, envelope };
  const r = evaluateSpecies({ evidence, baseline, change: change(-3) });
  assert.equal(r.variables.temperature.physiologicalOutcome, 'insufficient');
  assert.ok(r.uncertainty.includes('cold-limit-not-compared'));
  // El resultado sale de la envolvente (32 − 3 = 29, dentro del 90 % central).
  assert.equal(r.outcome, 'stable');
});

test('La temperatura habitual del lugar nunca se usa como límite de supervivencia', () => {
  // Si la máxima diaria habitual YA alcanza el CTmax y la especie vive allí, la comparación no es informativa.
  const hot = { ...baseline, absolute: { meanDailyMax: 41, highestDailyMax: 44 } };
  const r = evaluateSpecies({ evidence: { thermalLimit: { ctmax: 40, usable: true } }, baseline: hot, change: change(0) });
  assert.equal(r.outcome, 'insufficient');
  // Si solo la máxima más alta lo alcanza hoy, un escenario sin cambio no genera un aviso.
  const warm = { ...baseline, absolute: { meanDailyMax: 33, highestDailyMax: 40.5 } };
  const same = evaluateSpecies({ evidence: { thermalLimit: { ctmax: 40, usable: true } }, baseline: warm, change: change(0) });
  assert.equal(same.outcome, 'stable');
  assert.ok(same.uncertainty.includes('already-at-baseline'));
  assert.equal(evaluateSpecies({ evidence: { thermalLimit: { ctmax: 40, usable: true } }, baseline: warm, change: change(7) }).outcome, 'incompatible');
});

test('Confianza: media solo con un límite medido cerca; baja con límites lejanos o envolventes', () => {
  const near = evaluateSpecies({ evidence: { thermalLimit: { ctmax: 40, usable: true, measuredAt: { lat: 9.5, lon: -73.5 } } }, baseline, change: change(1) });
  assert.equal(near.confidence, 'medium');
  const far = evaluateSpecies({ evidence: { thermalLimit: { ctmax: 40, usable: true, measuredAt: { lat: -33.9, lon: 18.9 } } }, baseline, change: change(1) });
  assert.equal(far.confidence, 'low');
  assert.equal(evaluateSpecies({ evidence: { envelope }, baseline, change: change(1) }).confidence, 'low');
  assert.equal(evaluateSpecies({ evidence: {}, baseline, change: change(1) }).confidence, 'insufficient');
});

test('Alertas por resultado y compatibilidad con los 4 estados', () => {
  const items = [{ id: 'a', evidence: { envelope } }];
  const before = evaluateAll(items, baseline, change(0));
  const after = evaluateAll(items, baseline, change(3));
  const alerts = outcomeChanges(before, after, change(3));
  assert.equal(alerts.length, 1);
  assert.deepEqual([alerts[0].from, alerts[0].to, alerts[0].worsened], ['stable', 'moderate', true]);
  for (const outcome of OUTCOMES) assert.ok(['stable', 'stress', 'high', 'insufficient'].includes(LEGACY_STATE[outcome]));
});

test('Cambio local desde «Planeta»: banda del escenario menos banda del nivel actual', () => {
  // Nivel actual respecto a 1850–1900 → cambio local 0.
  assert.equal(localChangeFromGlobal({ shown: CURRENT_WARMING.value, contrast: 1, referenceId: 'preindustrial', latitude: 9.6 }).dT, 0);
  assert.equal(localChangeFromGlobal({ shown: 0, contrast: 1, referenceId: 'current', latitude: 9.6 }).dT, 0);
  const lat = 9.6;
  const r = localChangeFromGlobal({ shown: 3, contrast: 1, referenceId: 'preindustrial', latitude: lat });
  const i = bandIndex(lat);
  const expected = Math.round((bandChanges(3, 1)[i] - bandChanges(CURRENT_WARMING.value, 1)[i]) * 10) / 10;
  assert.equal(r.dT, expected);
  assert.ok(r.dT > 0 && r.dT < 3 - CURRENT_WARMING.value + 0.01, 'en los trópicos el patrón ilustrativo calienta algo menos que la media');
  assert.equal(r.dP, 0);
  assert.equal(r.dRH, 0);
  assert.ok(r.notes.includes('precipitation-not-simulated'));
  // Contraste 0: el cambio local es el global menos el actual.
  assert.equal(localChangeFromGlobal({ shown: 3, contrast: 0, referenceId: 'preindustrial', latitude: 70 }).dT, Math.round((3 - CURRENT_WARMING.value) * 10) / 10);
  assert.equal(bandIndex(-90), 0);
  assert.equal(bandIndex(90), 35);
});

test('Cambio local desde «Región local»: temperatura simulada menos actual; la lluvia no se usa', () => {
  const r = localChangeFromRegion({ simulated: 38, reference: 30, humidity: 50, referenceHumidity: 75 });
  assert.deepEqual([r.dT, r.dP, r.dRH], [8, 0, -25]);
  assert.ok(r.notes.includes('precipitation-not-comparable'));
  assert.equal(localChangeFromRegion({ simulated: 38, reference: null, humidity: 50 }), null);
  const noHumidity = localChangeFromRegion({ simulated: 30, reference: 30, humidity: 50, referenceHumidity: null });
  assert.equal(noHumidity.dRH, 0);
  assert.ok(noHumidity.notes.includes('humidity-reference-missing'));
  // The control's starting value is not applied until the user moves it.
  const untouched = localChangeFromRegion({ simulated: 30, reference: 30, humidity: null, referenceHumidity: 75 });
  assert.equal(untouched.dRH, 0);
  assert.ok(untouched.notes.includes('humidity-not-set'));
});

test('Zona de especies: solo Colombia; reutiliza la zona preparada de La Loma', () => {
  assert.equal(coverageAt({ lat: 9.62, lon: -73.6 }).available, true);
  assert.equal(coverageAt({ lat: 40.4, lon: -3.7 }).available, false);
  assert.equal(coverageAt({ lat: -0.2, lon: -78.5 }, 'EC').reason, 'coming-soon');
  assert.equal(coverageAt({ lat: 4.6, lon: -74.1 }, 'co').available, true);
  assert.equal(zoneForPoint({ lat: 9.6195, lon: -73.5970 }, 10).id, 'co-la-loma');
  const zone = zoneForPoint({ lat: 4.711, lon: -74.072 }, 25);
  assert.equal(zone.kind, 'radius');
  assert.equal(zone.radiusKm, 25);
  assert.equal(zone.country, 'CO');
});

test('Redacción responsable: ningún texto afirma muerte, desaparición o sufrimiento', () => {
  const forbidden = /\b(morir[áa]|muere|mueren|desaparecer[áa]n?|extingui|sufrir[áa]|dejar[áa] de reproducirse)/i;
  for (const [outcome, text] of Object.entries(OUTCOME_TEXT)) {
    assert.doesNotMatch(`${text.label} ${text.effect}`, forbidden, outcome);
  }
  assert.match(OUTCOME_TEXT.insufficient.effect, /Evidencia insuficiente para determinar el impacto/);
  assert.match(OUTCOME_TEXT.moderate.effect, /Posible reducción de idoneidad ambiental/);
  assert.match(OUTCOME_TEXT.outside.effect, /Posible alteración de las condiciones del hábitat/);
  assert.match(OUTCOME_TEXT.stress.effect, /Riesgo potencial de estrés térmico/);
});

test('Cada dato del panel lleva su tipo: observado, modelado o hipotético', () => {
  const item = { evidence: { envelope, thermalLimit: { ctmax: 40, usable: true } } };
  const result = evaluateSpecies({ evidence: item.evidence, baseline, change: change(2) });
  const items = evidenceItems(item, result, thermalProfile({ ctmax: 40, usable: true, reference: 'x' }, baseline.absolute));
  assert.deepEqual([...new Set(items.map(e => e.kind))].sort(), ['hypothetical', 'modelled', 'observed']);
});

test('Efectos futuros: registrados, ninguno con modelo ni valor', () => {
  assert.deepEqual(EFFECT_DIMENSIONS.map(d => d.id), ['reproduction', 'activity', 'food', 'water', 'distribution', 'interactions']);
  for (const d of effectDimensions()) { assert.equal(d.status, 'no-model'); assert.equal(d.value, null); }
});

test('Datos térmicos publicados: fuentes CC0, valores copiados y sin tolerancias inventadas', () => {
  for (const doc of [glob, tpc]) {
    assert.equal(doc.license, 'CC0 1.0');
    assert.match(doc.citation, /\d{4}/);
    assert.match(doc.extractedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
  // GlobTherm: límite inferior solo como ctmin medido es utilizable; LT50 no.
  const toad = glob.entries.find(e => e.acceptedName === 'Rhinella marina');
  assert.equal(toad.lower.metric, 'LT50');
  assert.equal(toad.lower.usable, false);
  assert.equal(glob.entries.find(e => e.acceptedName === 'Anolis lemurinus').lower.value, 12.9);
  // Curvas: cada población tiene fuente y método; los insectos se marcan como extrapolados.
  for (const entry of tpc.entries) {
    assert.ok(entry.gbifKey > 0 && entry.recordsInColombia > 0);
    for (const p of entry.populations) {
      assert.ok(p.source);
      assert.equal(p.limitsMethod, p.taxa === 'lizards' ? 'ramping' : 'curve-extrapolation');
    }
  }
});

test('Fusión de datos térmicos: GlobTherm manda; las curvas añaden óptimo y límites solo si son medidos', () => {
  const index = mergeThermalTraits(glob, tpc);
  const anolis = index.get(8186516);
  assert.equal(anolis.ctmax, 37.3);
  assert.equal(anolis.upperSource, 'globtherm');
  assert.equal(anolis.optima[0].value, 33.5);
  assert.equal(anolis.optima[0].bodyTemperature, true);
  assert.deepEqual(anolis.sources, ['globtherm', 'tpc']);
  // Holcosus festivus: solo en las curvas (lagarto, rampa) → límite utilizable.
  const ameiva = index.get(7836710);
  assert.equal(ameiva.usable, true);
  assert.equal(ameiva.ctmax, 43.7);
  assert.equal(ameiva.lower.usable, true);
  // Broca del café: CTmax extrapolado → no se usa para clasificar.
  const broca = index.get(7766801);
  assert.equal(broca.usable, false);
  assert.equal(broca.metric, 'ctmax-extrapolated');
  assert.equal(broca.optima[0].performance, 'population-growth-rate');
  // Sin archivo de curvas: como en 0.24.
  assert.equal(mergeThermalTraits(glob, null).get(8186516).optima.length, 0);
  // Perfil: margen de seguridad solo con límite medido y temperatura absoluta.
  assert.deepEqual(thermalProfile(ameiva, { meanDailyMax: 33, highestDailyMax: 38.7 }).safetyMargin, { toHighest: 43.7 - 38.7, toMeanMax: 43.7 - 33 });
  assert.equal(thermalProfile(broca, { meanDailyMax: 33, highestDailyMax: 38 }).safetyMargin, null);
  assert.deepEqual(thermalProfile(null).missing, ['upper', 'lower', 'optimum']);
});

test('Datos preparados con 0.24 reciben los datos térmicos de esta versión sin descargar de nuevo', () => {
  const index = mergeThermalTraits(glob, tpc);
  const stored = [{ id: 'h', key: 7836710, evidence: { thermalLimit: null, envelope } }, { id: 'x', key: 1, evidence: { thermalLimit: null, envelope } }];
  const updated = withCurrentTraits(stored, { index });
  assert.equal(updated[0].evidence.thermalLimit.ctmax, 43.7);
  assert.equal(updated[0].evidence.envelope, envelope, 'la envolvente guardada se conserva');
  assert.equal(updated[1], stored[1]);
  assert.equal(thermalEvidence(null), null);
});

test('Explicaciones: toda combinación de resultado y evidencia se puede describir sin errores', async () => {
  const { explainVariable } = await import('../src/components/ecosim/labels.js');
  const t = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const num = { f: String, s: String };
  const evidences = [{}, { envelope }, { thermalLimit: { ctmax: 40, usable: true } }, { thermalLimit: { ctmax: 40, usable: true }, envelope }];
  for (const evidence of evidences) for (const dT of [-12, -3, 0, 0.5, 3, 9, 15]) {
    const r = evaluateSpecies({ evidence, baseline, change: change(dT, -30, 10) });
    for (const v of Object.values(r.variables)) assert.equal(typeof explainVariable(v, t, num), 'string');
  }
});
