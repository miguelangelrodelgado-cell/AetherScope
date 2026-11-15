import test from 'node:test';
import assert from 'node:assert/strict';
import { getNexGddpGlobalYear, summarizeGlobalPr } from '../src/services/nexGddpGlobal.js';
import { getAnnualField, peekAnnualField, clearAnnualFieldCache, estimateAnnualBytes, annualFieldKey } from '../src/services/annualFieldCache.js';
import { mockFetch, textResponse } from './helpers.js';
import { resetDatasetSession } from '../src/services/nexDatasets.js';

function buildDods({ variable, time, lats, lons, valueAt }) {
  const dds = `Dataset {\n    Grid {\n      ARRAY:\n        Float32 ${variable}[time = ${time}][lat = ${lats.length}][lon = ${lons.length}];\n      MAPS:\n        Float64 time[time = ${time}];\n        Float64 lat[lat = ${lats.length}];\n        Float64 lon[lon = ${lons.length}];\n    } ${variable};\n} test.nc;\n`;
  const n = time * lats.length * lons.length;
  const size = 8 + n * 4 + (8 + time * 8) + (8 + lats.length * 8) + (8 + lons.length * 8);
  const buf = new ArrayBuffer(size); const v = new DataView(buf); let o = 0;
  const header = c => { v.setUint32(o, c); v.setUint32(o + 4, c); o += 8; };
  header(n);
  for (let t = 0; t < time; t++) for (let i = 0; i < lats.length; i++) for (let j = 0; j < lons.length; j++) { v.setFloat32(o, valueAt(t, i, j)); o += 4; }
  header(time); for (let t = 0; t < time; t++) { v.setFloat64(o, t); o += 8; }
  header(lats.length); lats.forEach(x => { v.setFloat64(o, x); o += 8; });
  header(lons.length); lons.forEach(x => { v.setFloat64(o, x); o += 8; });
  const head = new TextEncoder().encode(dds + '\nData:\n');
  const out = new Uint8Array(head.length + size); out.set(head); out.set(new Uint8Array(buf), head.length);
  return { dds, body: out.buffer };
}

function nasaMock(variable, valueAt, time = 3) {
  const { dds, body } = buildDods({ variable, time, lats: [0], lons: [10], valueAt });
  return mockFetch(async url => {
    if (url.includes('/catalog/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
    if (url.endsWith('.dds')) return textResponse(dds.replace('lat = 1', 'lat = 600').replace('lon = 1', 'lon = 1440'));
    if (url.includes('.dods?')) return new Response(body);
    return textResponse('?', 500);
  });
}

test('Precipitación global: misma conversión que la serie (×86400) y suma anual; relleno omitido', () => {
  // 3 días: 1, 2 y 0 mm/día en la celda 0; la celda 1 solo tiene relleno.
  const rates = [1, 2, 0].map(mm => mm / 86400);
  const values = new Float64Array(6);
  rates.forEach((r, t) => { values[t * 2] = r; values[t * 2 + 1] = 1e20; });
  const cells = summarizeGlobalPr({ values, timeCount: 3, lats: [5], lons: [350, 20] });
  assert.equal(cells.length, 1);
  assert.ok(Math.abs(cells[0].prTotal - 3) < 1e-9);
  assert.equal(cells[0].days, 3);
  assert.equal(cells[0].lon, -10);
});

test('Precipitación global: consulta pr con el mismo patrón OPeNDAP codificado; tasmax sigue igual', async () => {
  const m = nasaMock('pr', () => 5 / 86400);
  try {
    const f = await getNexGddpGlobalYear({ variable: 'pr', year: 2050, scenario: 'ssp245', signal: new AbortController().signal });
    const raw = m.calls.find(c => c.includes('.dods?'));
    assert.ok(raw.includes('/ssp245/r1i1p1f1/pr/'), raw);
    assert.equal(raw.slice(raw.indexOf('?') + 1), 'pr%5B0:1:2%5D%5B20:40:599%5D%5B20:40:1439%5D');
    assert.equal(f.variable, 'pr');
    assert.ok(Math.abs(f.cells[0].prTotal - 15) < 1e-3);
    await assert.rejects(getNexGddpGlobalYear({ variable: 'tas', year: 2050, scenario: 'ssp245' }), /Variable no disponible/);
  } finally { m.restore(); }
});

test.beforeEach(() => resetDatasetSession());

test('Caché anual: la segunda petición del mismo año no vuelve a NASA; el modo solo-caché no consulta', async () => {
  await clearAnnualFieldCache();
  const m = nasaMock('tasmax', () => 300);
  try {
    assert.equal(await getAnnualField({ variable: 'tasmax', year: 2030, scenario: 'ssp585', stride: 40, cacheOnly: true }), null);
    assert.equal(m.calls.filter(url => url.includes('ds.nccs.nasa.gov')).length, 0, 'solo-caché no consulta NASA THREDDS');
    const first = await getAnnualField({ variable: 'tasmax', year: 2030, scenario: 'ssp585', stride: 40 });
    const callsAfterFirst = m.calls.length;
    const second = await getAnnualField({ variable: 'tasmax', year: 2030, scenario: 'ssp585', stride: 40 });
    assert.equal(second, first);
    assert.equal(m.calls.length, callsAfterFirst, 'sin solicitudes nuevas');
    assert.ok(await peekAnnualField({ variable: 'tasmax', year: 2030, scenario: 'ssp585', stride: 40 }));
  } finally { m.restore(); }
});

test('Caché anual: años históricos se comparten entre escenarios; los SSP no', () => {
  assert.equal(annualFieldKey({ variable: 'pr', year: 1990, scenario: 'ssp245', stride: 40 }), annualFieldKey({ variable: 'pr', year: 1990, scenario: 'ssp585', stride: 40 }));
  assert.notEqual(annualFieldKey({ variable: 'pr', year: 2050, scenario: 'ssp245', stride: 40 }), annualFieldKey({ variable: 'pr', year: 2050, scenario: 'ssp585', stride: 40 }));
});

test('Caché anual: un fallo no se guarda y el siguiente intento vuelve a consultar', async () => {
  await clearAnnualFieldCache();
  const m = mockFetch(async () => textResponse('FileNotFound', 404));
  try {
    await assert.rejects(getAnnualField({ variable: 'pr', year: 2060, scenario: 'ssp245', stride: 40 }));
    assert.equal(await peekAnnualField({ variable: 'pr', year: 2060, scenario: 'ssp245', stride: 40 }), null);
  } finally { m.restore(); }
});

test('Tamaño estimado de descarga por año: 10° ≈ 0,79 MB, 5° ≈ 3,2 MB', () => {
  assert.equal(estimateAnnualBytes(40), 365 * 15 * 36 * 4);
  assert.equal(estimateAnnualBytes(20), 365 * 30 * 72 * 4);
});
