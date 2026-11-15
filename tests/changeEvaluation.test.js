import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERENCE_PERIOD, EVALUATION_INDICATORS, DATA_REQUIREMENTS, decadeFor, yearsOf, mean, standardDeviation,
  linearFit, detrendedStandardDeviation, evaluatePoint, evaluateField, summarizeEvaluation, rankBySignal, cellKey
} from '../src/science/changeEvaluation.js';

const TX = EVALUATION_INDICATORS.tx;
const PR = EVALUATION_INDICATORS.pr;
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const series = (start, values) => values.map((value, index) => ({ year: start + index, value }));
// Alternating ±1 around a level: mean = level, detrended SD close to 1.
const wiggle = (n, level, amp = 1) => Array.from({ length: n }, (_, i) => level + (i % 2 ? amp : -amp));

test('Periodos: década del año elegido y referencia 1981–2010', () => {
  assert.deepEqual(decadeFor(2050), { start: 2041, end: 2050, label: '2041–2050' });
  assert.deepEqual(decadeFor(2051), { start: 2051, end: 2060, label: '2051–2060' });
  assert.deepEqual(decadeFor(2100), { start: 2091, end: 2100, label: '2091–2100' });
  assert.equal(yearsOf(REFERENCE_PERIOD).length, 30);
});

test('Estadística básica: media, desviación típica y tendencia', () => {
  near(mean([1, 2, 3, 4]), 2.5);
  near(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7));
  const fit = linearFit([0, 1, 2, 3], [1, 3, 5, 7]);
  near(fit.slope, 2); near(fit.intercept, 1);
  // A pure trend has no variability around the trend…
  near(detrendedStandardDeviation([1, 2, 3, 4, 5], [10, 11, 12, 13, 14]), 0);
  // …while the raw SD would count the trend as noise.
  assert.ok(standardDeviation([10, 11, 12, 13, 14]) > 1.5);
});

test('Anomalía y S/N: cambio de 2,5 °C con variabilidad de ~1 °C → señal de riesgo elevado', () => {
  const r = evaluatePoint({ reference: series(1981, wiggle(30, 20)), evaluated: series(2041, wiggle(10, 22.5)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  near(r.referenceMean, 20); near(r.evaluatedMean, 22.5); near(r.delta, 2.5);
  assert.ok(Math.abs(r.noise - 1.03) < 0.01, `ruido ${r.noise}`);
  assert.ok(r.snr > 2);
  assert.equal(r.category, 'high');
  assert.equal(r.percent, null, 'sin porcentaje para temperatura en °C');
});

test('Clasificación: atención entre 1 y 2 veces la variabilidad; azul por debajo de 1', () => {
  const ref = series(1981, wiggle(30, 20));
  assert.equal(evaluatePoint({ reference: ref, evaluated: series(2041, wiggle(10, 21.4)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 }).category, 'attention');
  assert.equal(evaluatePoint({ reference: ref, evaluated: series(2041, wiggle(10, 20.5)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 }).category, 'none');
});

test('Temperatura: un enfriamiento claro no se clasifica como riesgo, pero se informa', () => {
  const r = evaluatePoint({ reference: series(1981, wiggle(30, 20)), evaluated: series(1951, wiggle(10, 18.5)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(r.category, 'none');
  assert.equal(r.opposite, true);
});

test('Precipitación: cuentan aumentos y disminuciones; porcentaje solo si la media es suficiente', () => {
  const ref = series(1981, wiggle(30, 1000, 100));
  const drier = evaluatePoint({ reference: ref, evaluated: series(2091, wiggle(10, 750, 100)), indicator: PR, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(drier.category, 'high');
  near(drier.percent, -25);
  const desert = evaluatePoint({ reference: series(1981, wiggle(30, 40, 10)), evaluated: series(2091, wiggle(10, 70, 10)), indicator: PR, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(desert.percent, null, 'sin porcentaje con referencia < 100 mm/año');
  assert.equal(desert.category, 'high');
});

test('Datos insuficientes: pocos años o referencia constante → «Evidencia insuficiente», nunca una categoría', () => {
  const few = evaluatePoint({ reference: series(1981, wiggle(20, 20)), evaluated: series(2041, wiggle(10, 25)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(few.category, 'insufficient');
  assert.match(few.reasons[0], /20 de 30 años de referencia/);
  assert.ok(Number.isNaN(few.snr));
  near(few.delta, 5, 1e-9); // the raw difference is still reported
  const dry = evaluatePoint({ reference: series(1981, Array(30).fill(0)), evaluated: series(2041, Array(10).fill(0)), indicator: PR, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(dry.category, 'insufficient');
  assert.match(dry.reasons.join(' '), /no varía/);
  const oneYear = evaluatePoint({ reference: series(1981, wiggle(30, 20)), evaluated: series(1950, [21]), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  assert.equal(oneYear.category, 'insufficient');
});

function field(years, cellsFor) {
  return new Map(years.map(year => [year, cellsFor(year)]));
}

test('Evaluación por punto: cada punto se clasifica con sus propios datos', () => {
  const years = [...yearsOf(REFERENCE_PERIOD), ...yearsOf({ start: 2041, end: 2050 })];
  const fields = field(years, year => [
    { lat: 4.875, lon: -74.875, txm: (year > 2040 ? 23 : 20) + (year % 2 ? 0.5 : -0.5), days: 365 }, // strong
    { lat: 50.125, lon: 10.125, txm: (year > 2040 ? 10.2 : 10) + (year % 2 ? 1 : -1), days: 365 },   // weak
    { lat: -30.125, lon: 140.125, txm: 25, days: year === 1990 ? 365 : 200 }                           // incomplete years
  ]);
  const points = evaluateField({ fields, indicator: TX, evaluatedPeriod: { start: 2041, end: 2050 } });
  const byLat = Object.fromEntries(points.map(p => [p.lat, p]));
  assert.equal(points.length, 3);
  assert.equal(byLat[4.875].category, 'high');
  assert.equal(byLat[50.125].category, 'none');
  assert.equal(byLat[-30.125].category, 'insufficient');
  assert.equal(byLat[-30.125].referenceYears, 1);
  assert.equal(cellKey(4.875, -74.875), '4.875,-74.875');
});

test('Años faltantes reducen los años disponibles; no se rellenan', () => {
  const ref = yearsOf(REFERENCE_PERIOD).filter(y => y < 2005); // 24 years
  const fields = field([...ref, ...yearsOf({ start: 2041, end: 2050 })], year => [{ lat: 0.125, lon: 0.125, txm: (year > 2040 ? 21 : 20) + (year % 2 ? 0.3 : -0.3), days: 365 }]);
  const [point] = evaluateField({ fields, indicator: TX, evaluatedPeriod: { start: 2041, end: 2050 } });
  assert.equal(point.referenceYears, 24);
  assert.notEqual(point.category, 'insufficient');
  const fewer = field(ref.slice(1).concat(yearsOf({ start: 2041, end: 2050 })), year => [{ lat: 0.125, lon: 0.125, txm: 20 + (year % 2), days: 365 }]);
  assert.equal(evaluateField({ fields: fewer, indicator: TX, evaluatedPeriod: { start: 2041, end: 2050 } })[0].category, 'insufficient');
  assert.equal(DATA_REQUIREMENTS.minReferenceYears, 24);
});

test('Resumen: conteos, media simple de puntos y media ponderada por latitud', () => {
  const pts = [
    { lat: 0, category: 'high', delta: 3, snr: 3, referenceMean: 20 },
    { lat: 60, category: 'attention', delta: 1, snr: 1.5, referenceMean: 10 },
    { lat: 30, category: 'none', delta: 0.2, snr: 0.3, referenceMean: 15 },
    { lat: 10, category: 'insufficient', delta: 9, snr: NaN, referenceMean: 5 }
  ];
  const s = summarizeEvaluation(pts);
  assert.deepEqual(s.counts, { high: 1, attention: 1, none: 1, insufficient: 1 });
  assert.equal(s.total, 4); assert.equal(s.evaluated, 3);
  near(s.meanDelta, 1.4); // insufficient point excluded
  const w = [1, 0.5, Math.cos(Math.PI / 6)];
  near(s.weightedMeanDelta, (3 * w[0] + 1 * w[1] + 0.2 * w[2]) / (w[0] + w[1] + w[2]));
  near(s.percentOfMeans, (1.4 / 15) * 100);
  assert.deepEqual(rankBySignal(pts, TX).map(p => p.lat), [0, 60, 30]);
});

import { explainPoint, limitationsFor, CATEGORY_TEXT } from '../src/content/evaluation/es.js';
import { getHelpEntry } from '../src/content/help/index.js';

const ctx = { reference: '1981–2010', decade: '2041–2050' };
const point = (over) => ({ ...evaluatePoint({ reference: series(1981, wiggle(30, 20)), evaluated: series(2041, wiggle(10, over)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 }) });

test('Explicación: tres pasos con los valores del punto, sin valores vacíos', () => {
  const high = explainPoint(point(22.5), TX, ctx);
  assert.match(high.change, /22,5 °C en 2041–2050, frente a 20,0 °C en 1981–2010: 2,5 °C más/);
  assert.match(high.signal, /supera el criterio de atención \(1\) y el de riesgo elevado \(2\)/);
  assert.match(high.meaning, /exposición y la vulnerabilidad/);
  for (const text of Object.values(high)) assert.ok(!/undefined|NaN/.test(text));
  assert.match(explainPoint(point(20.3), TX, ctx).meaning, /no significa ausencia de riesgo/);
  const few = evaluatePoint({ reference: series(1981, wiggle(10, 20)), evaluated: series(2041, wiggle(10, 25)), indicator: TX, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  const ins = explainPoint(few, TX, ctx);
  assert.match(ins.signal, /No se puede comparar/);
  assert.match(ins.meaning, /no se asigna ninguna clasificación/);
});

test('Limitaciones: un solo modelo, sin significancia, riesgo = amenaza; notas del periodo', () => {
  const list = limitationsFor({ decade: '2011–2020', overlapsReference: false, mixesExperiments: true });
  assert.match(list.join(' '), /Un solo modelo/);
  assert.match(list.join(' '), /significancia estadística/);
  assert.match(list.join(' '), /exposición y la vulnerabilidad/);
  assert.match(list.join(' '), /une la simulación histórica/);
  assert.equal(Object.keys(CATEGORY_TEXT).length, 4);
});

test('Ayuda de la evaluación: conceptos pedidos disponibles', () => {
  for (const topic of ['nex.ssp245', 'nex.ssp585', 'eval.anomaly', 'nex.txMaxMean', 'nex.annualPrecipitation', 'eval.naturalVariability', 'eval.referencePeriod', 'nex.projections', 'eval.risk', 'eval.classification']) {
    assert.ok(getHelpEntry(topic)?.simple, topic);
  }
  assert.match(getHelpEntry('eval.risk').science.method, /amenaza, la exposición y la vulnerabilidad/);
});
