import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateSpecies, evaluateAll, scenarioAt, stateChanges, summarize, ENGINE_RULES } from '../src/ecosim/engine.js';
import { computeEnvelope, loadGrid, cellIndex, climateAt, quantile, gridBounds } from '../src/ecosim/envelope.js';

// Synthetic, clearly invented numbers: these tests check the RULES of the
// engine, not any species.
const baseline = { tmaxMean: 34, tmaxAbs: 38, prAnnual: 1000, prDriest: 10, rhMean: 70, absolute: { meanDailyMax: 33, highestDailyMax: 38, source: 'test' } };
const envelope = {
  records: 40, cells: 12,
  tmaxMean: { min: 28, p05: 29, p50: 32, p95: 35, max: 36 },
  tmaxAbs: { min: 31, p05: 32, p50: 35, p95: 38, max: 39 },
  prAnnual: { min: 700, p05: 750, p50: 1100, p95: 1800, max: 2000 },
  prDriest: { min: 2, p05: 3, p50: 15, p95: 40, max: 60 },
  rhMean: { min: 60, p05: 62, p50: 72, p95: 80, max: 84 }
};
const change = (dT = 0, dP = 0, dRH = 0) => ({ year: 2050, fraction: 1, dT, dP, dRH });

test('Escenario: trayectoria lineal entre el año inicial y el horizonte', () => {
  const s = { dT: 2, dP: -10, dRH: -4, startYear: 2025, horizon: 2075 };
  assert.deepEqual(scenarioAt(s, 2025), { year: 2025, fraction: 0, dT: 0, dP: 0, dRH: 0 });
  const mid = scenarioAt(s, 2050);
  assert.equal(mid.fraction, 0.5);
  assert.equal(mid.dT, 1);
  assert.equal(scenarioAt(s, 2100).fraction, 1, 'después del horizonte se mantiene el valor final');
});

test('Límite fisiológico: estable, estrés y riesgo elevado según CTmax y el clima absoluto', () => {
  const evidence = { thermalLimit: { ctmax: 40, usable: true } };
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(0) }).variables.temperature.state, 'stable');
  // Máxima más alta 38 + 2 = 40 ≥ 40 → estrés; media 33 + 2 = 35 < 40.
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(2) }).variables.temperature.state, 'stress');
  // Media 33 + 7 = 40 → riesgo elevado.
  const high = evaluateSpecies({ evidence, baseline, change: change(7) });
  assert.equal(high.variables.temperature.state, 'high');
  assert.equal(high.state, 'high');
  assert.ok(high.uncertainty.includes('air-vs-body-temperature'));
  assert.deepEqual(high.drivers, ['temperature']);
});

test('Límite fisiológico sin clima absoluto: no se usa (se indica la falta)', () => {
  const evidence = { thermalLimit: { ctmax: 40, usable: true } };
  const { absolute, ...noAbsolute } = baseline;
  const r = evaluateSpecies({ evidence, baseline: noAbsolute, change: change(7) });
  assert.equal(r.state, 'insufficient');
  assert.ok(r.uncertainty.includes('no-absolute-baseline'));
});

test('Límite no utilizable (p. ej. homónimo o tejido vegetal): se ignora', () => {
  const r = evaluateSpecies({ evidence: { thermalLimit: { ctmax: 20, usable: false } }, baseline, change: change(5) });
  assert.equal(r.state, 'insufficient');
});

test('Envolvente: salir del rango registrado produce estrés, nunca riesgo elevado', () => {
  const evidence = { envelope };
  assert.equal(evaluateSpecies({ evidence, baseline, change: change(0) }).state, 'stable');
  const hot = evaluateSpecies({ evidence, baseline, change: change(5) }); // 34 + 5 = 39 > 36
  assert.equal(hot.variables.temperature.state, 'stress');
  assert.equal(hot.variables.temperature.outside, 'above');
  assert.equal(hot.state, 'stress');
  const huge = evaluateSpecies({ evidence, baseline, change: change(6, -60, -20) });
  assert.notEqual(huge.state, 'high');
  assert.ok(huge.uncertainty.includes('envelope-is-not-tolerance'));
});

test('Envolvente: precipitación y humedad fuera del rango, por encima o por debajo', () => {
  const evidence = { envelope };
  const dry = evaluateSpecies({ evidence, baseline, change: change(0, -40) }); // 1000 × 0,6 = 600 < 700
  assert.equal(dry.variables.precipitation.state, 'stress');
  assert.equal(dry.variables.precipitation.outside, 'below');
  assert.deepEqual(dry.drivers, ['precipitation']);
  const wet = evaluateSpecies({ evidence, baseline, change: change(0, 50) }); // 1500 ≤ 2000
  assert.equal(wet.variables.precipitation.state, 'stable');
  const humid = evaluateSpecies({ evidence, baseline, change: change(0, 0, 15) }); // 85 > 84
  assert.equal(humid.variables.humidity.state, 'stress');
});

test('Envolvente con pocos registros o celdas: evidencia insuficiente', () => {
  const thin = { ...envelope, cells: ENGINE_RULES.minEnvelopeCells - 1 };
  const r = evaluateSpecies({ evidence: { envelope: thin }, baseline, change: change(5) });
  assert.equal(r.state, 'insufficient');
  assert.ok(r.uncertainty.includes('few-records'));
});

test('Si el lugar ya está fuera de la envolvente, esa comparación no es informativa', () => {
  const outsideBaseline = { ...baseline, tmaxMean: 40 };
  const r = evaluateSpecies({ evidence: { envelope }, baseline: outsideBaseline, change: change(1) });
  assert.equal(r.variables.temperature.state, 'insufficient');
  assert.match(r.variables.temperature.reason, /fuera de la envolvente/);
});

test('Sin evidencia: evidencia insuficiente; sin clima de referencia: también', () => {
  assert.equal(evaluateSpecies({ evidence: {}, baseline, change: change(3) }).state, 'insufficient');
  assert.equal(evaluateSpecies({ evidence: { envelope }, baseline: null, change: change(3) }).state, 'insufficient');
});

test('La categoría de amenaza no interviene en el estado', () => {
  const a = evaluateSpecies({ evidence: { envelope }, baseline, change: change(1) });
  const b = evaluateSpecies({ evidence: { envelope, conservation: [{ category: 'CR' }] }, baseline, change: change(1) });
  assert.deepEqual(a, b);
});

test('Alertas de simulación: cambios de estado con la variable responsable', () => {
  const items = [{ id: 'a', evidence: { envelope } }, { id: 'b', evidence: {} }];
  const before = evaluateAll(items, baseline, change(0));
  const after = evaluateAll(items, baseline, change(0, -40));
  const alerts = stateChanges(before, after, change(0, -40));
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].speciesId, 'a');
  assert.equal(alerts[0].from, 'stable');
  assert.equal(alerts[0].to, 'stress');
  assert.ok(alerts[0].worsened);
  assert.deepEqual(alerts[0].variables, ['precipitation']);
  assert.deepEqual(summarize(after), { stable: 0, stress: 1, high: 0, insufficient: 1 });
  // Volver al escenario inicial genera la alerta inversa (mejora).
  const back = stateChanges(after, before, change(0));
  assert.equal(back[0].worsened, false);
});

test('Envolvente: cada celda cuenta una vez; cuantiles y registros fuera de la rejilla', () => {
  const grid = loadGrid({
    lat: { start: 0, step: 1, n: 3 }, lon: { start: 0, step: 1, n: 3 },
    scale: { tmaxMean: 10, tmaxAbs: 10, prAnnual: 1, prDriest: 1, rhMean: 10 },
    variables: {
      tmaxMean: [300, 310, 320, 330, 340, 350, 360, 370, 380],
      tmaxAbs: [330, 340, 350, 360, 370, 380, 390, 400, 410],
      prAnnual: [900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700],
      prDriest: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      rhMean: [600, 610, 620, 630, 640, 650, 660, 670, 680]
    }
  });
  assert.equal(cellIndex(grid, 1.2, 1.9), 1 * 3 + 2);
  assert.equal(cellIndex(grid, 5, 5), -1);
  assert.equal(climateAt(grid, 0, 0).tmaxMean, 30);
  const env = computeEnvelope([[0, 0], [0.1, 0.1], [2, 2], [10, 10]], grid);
  assert.equal(env.records, 4);
  assert.equal(env.cells, 2, 'dos registros en la misma celda cuentan una vez');
  assert.equal(env.outsideGrid, 1);
  assert.deepEqual([env.tmaxMean.min, env.tmaxMean.max], [30, 38]);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.deepEqual(gridBounds(grid), { minLat: -0.5, maxLat: 2.5, minLon: -0.5, maxLon: 2.5 });
});

test('Rejilla NASA POWER publicada: completa, con metadatos y valores físicos plausibles', () => {
  const doc = JSON.parse(readFileSync(new URL('../public/data/climate/power-neotropics-v1.json', import.meta.url)));
  const grid = loadGrid(doc);
  assert.equal(grid.cells, 111 * 121);
  assert.match(doc.source, /POWER/);
  assert.equal(doc.period, '2001–2025');
  const loma = climateAt(grid, 9.619, -73.597);
  assert.ok(loma.prAnnual > 200 && loma.prAnnual < 4000);
  assert.ok(loma.rhMean > 30 && loma.rhMean <= 100);
  assert.ok(loma.tmaxAbs >= loma.tmaxMean, 'la máxima absoluta no es menor que la media de máximas');
});

test('an unchanged scenario never leaves the envelope, even when the place sits in the tolerance margin', () => {
  const envelope = { cells: 20, records: 50, tmaxMean: { min: 28, max: 33 }, prAnnual: { min: 800, max: 2000 }, rhMean: { min: 60, max: 80 } };
  const baseline = { tmaxMean: 33.3, prAnnual: 790, rhMean: 80.4 };
  const unchanged = evaluateSpecies({ evidence: { envelope }, baseline, change: { dT: 0, dP: 0, dRH: 0 } });
  assert.equal(unchanged.state, 'stable');
  // 0.25: changes smaller than the tolerance never cross a bound.
  const slightly = evaluateSpecies({ evidence: { envelope }, baseline, change: { dT: 0.5, dP: 0, dRH: 0 } });
  assert.equal(slightly.state, 'stable');
  const warmer = evaluateSpecies({ evidence: { envelope }, baseline, change: { dT: 0.6, dP: 0, dRH: 0 } });
  assert.equal(warmer.variables.temperature.state, 'stress');
  assert.equal(warmer.state, 'stress');
});

test('a thermal limit measured far from the place is flagged as such', () => {
  const thermalLimit = { ctmax: 41.8, usable: true, measuredAt: { lat: 9.0, lon: -79.5 } };
  const absolute = { meanDailyMax: 33, highestDailyMax: 37 };
  const far = evaluateSpecies({ evidence: { thermalLimit }, baseline: { tmaxMean: 34, prAnnual: 1200, rhMean: 70, absolute, point: { lat: 9.6, lon: -73.6 } }, change: { dT: 0, dP: 0, dRH: 0 } });
  assert.ok(far.uncertainty.includes('measured-elsewhere'));
  const near = evaluateSpecies({ evidence: { thermalLimit }, baseline: { tmaxMean: 34, prAnnual: 1200, rhMean: 70, absolute, point: { lat: 9.1, lon: -79.4 } }, change: { dT: 0, dP: 0, dRH: 0 } });
  assert.ok(!near.uncertainty.includes('measured-elsewhere'));
});
