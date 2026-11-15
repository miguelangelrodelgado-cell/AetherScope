import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeDods, parseDds } from '../src/services/dapBinary.js';
import { getNexGddpGlobalYear, summarizeGlobalTasmax } from '../src/services/nexGddpGlobal.js';
import { classify, describeLevels } from '../src/science/heatIndicators.js';
import { mockFetch, textResponse } from './helpers.js';

// Builds a DAP2 .dods payload exactly as THREDDS lays it out for a Grid:
// DDS text, "Data:\n", then each array as XDR (count, count, big-endian values).
function buildDods({ time, lats, lons, valueAt }) {
  const dds = `Dataset {\n    Grid {\n      ARRAY:\n        Float32 tasmax[time = ${time}][lat = ${lats.length}][lon = ${lons.length}];\n      MAPS:\n        Float64 time[time = ${time}];\n        Float64 lat[lat = ${lats.length}];\n        Float64 lon[lon = ${lons.length}];\n    } tasmax;\n} test.nc;\n`;
  const n = time * lats.length * lons.length;
  const size = 8 + n * 4 + (8 + time * 8) + (8 + lats.length * 8) + (8 + lons.length * 8);
  const buf = new ArrayBuffer(size); const v = new DataView(buf); let o = 0;
  const header = (count) => { v.setUint32(o, count); v.setUint32(o + 4, count); o += 8; };
  header(n);
  for (let t = 0; t < time; t++) for (let i = 0; i < lats.length; i++) for (let j = 0; j < lons.length; j++) { v.setFloat32(o, valueAt(t, i, j)); o += 4; }
  header(time); for (let t = 0; t < time; t++) { v.setFloat64(o, t); o += 8; }
  header(lats.length); lats.forEach(x => { v.setFloat64(o, x); o += 8; });
  header(lons.length); lons.forEach(x => { v.setFloat64(o, x); o += 8; });
  const head = new TextEncoder().encode(dds + '\nData:\n');
  const out = new Uint8Array(head.length + size); out.set(head); out.set(new Uint8Array(buf), head.length);
  return { dds, body: out.buffer };
}

test('OPeNDAP: lector DDS reconoce Grid con mapas en orden', () => {
  const { dds } = buildDods({ time: 2, lats: [0, 10], lons: [0], valueAt: () => 300 });
  assert.deepEqual(parseDds(dds).map(d => `${d.type} ${d.name} ${d.dims.map(x => x.size).join('x')}`), ['Float32 tasmax 2x2x1', 'Float64 time 2', 'Float64 lat 2', 'Float64 lon 1']);
});

test('OPeNDAP: decodifica valores XDR big-endian y coordenadas', () => {
  const { body } = buildDods({ time: 3, lats: [-10, 20], lons: [0.125, 190], valueAt: (t, i, j) => 270 + t + 10 * i + 100 * j });
  const { arrays } = decodeDods(body);
  assert.equal(arrays.tasmax.values.length, 12);
  assert.equal(arrays.tasmax.values[0], 270);
  assert.equal(arrays.tasmax.values[1], 370);
  assert.deepEqual([...arrays.lat.values], [-10, 20]);
  assert.deepEqual([...arrays.lon.values], [0.125, 190]);
});

test('OPeNDAP: respuesta sin bloque de datos produce error legible', () => {
  assert.throws(() => decodeDods(new TextEncoder().encode('Error { code = 404; message = "not found"; };').buffer), /no contiene datos binarios/);
});

test('Global: indicadores por celda (TXm, TXx, TXge35) y relleno omitido', () => {
  // 4 días: 30, 35, 36, 20 °C en la celda 0; celda 1 solo relleno 1e20.
  const days = [30, 35, 36, 20].map(c => c + 273.15);
  const values = new Float64Array(8);
  days.forEach((k, t) => { values[t * 2] = k; values[t * 2 + 1] = 1e20; });
  const cells = summarizeGlobalTasmax({ values, timeCount: 4, lats: [5], lons: [200, 10] });
  assert.equal(cells.length, 1, 'la celda sin datos no se rellena');
  const c = cells[0];
  assert.ok(Math.abs(c.txm - 30.25) < 1e-4);
  assert.ok(Math.abs(c.txx - 36) < 1e-4);
  assert.equal(c.txge35, 2, '35 °C cuenta (≥ 35)');
  assert.equal(c.lon, -160, 'longitud 0–360 convertida a −180–180');
});

test('Global: elige historical ≤ 2014 y SSP ≥ 2015, usa .dds y luego .dods con salto', async () => {
  const { dds, body } = buildDods({ time: 2, lats: [0], lons: [10], valueAt: () => 310.15 });
  const m = mockFetch(async (url) => {
    if (url.includes('/catalog/')) {
      const sc = url.match(/ACCESS-CM2\/([a-z0-9]+)/)[1];
      if (!url.includes('/tasmax/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
      return textResponse(`<catalog><dataset name="tasmax_day_ACCESS-CM2_${sc}_r1i1p1f1_gn_2014_v2.0.nc" urlPath="AMES/NEX/GDDP-CMIP6/ACCESS-CM2/${sc}/r1i1p1f1/tasmax/tasmax_day_ACCESS-CM2_${sc}_r1i1p1f1_gn_2014_v2.0.nc"/><dataset name="tasmax_day_ACCESS-CM2_${sc}_r1i1p1f1_gn_2050_v2.0.nc" urlPath="AMES/NEX/GDDP-CMIP6/ACCESS-CM2/${sc}/r1i1p1f1/tasmax/tasmax_day_ACCESS-CM2_${sc}_r1i1p1f1_gn_2050_v2.0.nc"/></catalog>`);
    }
    if (url.endsWith('.dds')) return textResponse(dds.replace('time = 2', 'time = 2').replace('lat = 1', 'lat = 600').replace('lon = 1', 'lon = 1440'));
    if (url.includes('.dods?')) return new Response(body);
    return textResponse('?', 500);
  });
  try {
    const h = await getNexGddpGlobalYear({ year: 2014, scenario: 'ssp585', signal: new AbortController().signal });
    assert.equal(h.experiment, 'historical');
    const f = await getNexGddpGlobalYear({ year: 2050, scenario: 'ssp585', signal: new AbortController().signal });
    assert.equal(f.experiment, 'ssp585');
    assert.equal(f.revision, 'v2.0');
    const dods = m.calls.filter(c => c.includes('.dods?'));
    assert.ok(dods[0].includes('/dodsC/AMES/NEX/GDDP-CMIP6/ACCESS-CM2/historical/'));
    assert.ok(decodeURIComponent(dods[1]).endsWith('tasmax[0:1:1][20:40:599][20:40:1439]'));
    assert.ok(Math.abs(f.cells[0].txm - 37) < 1e-4);
  } finally { m.restore(); }
});

test('Global: años sin cobertura se rechazan sin consultar', async () => {
  const m = mockFetch(() => { throw new Error('no'); });
  try {
    await assert.rejects(getNexGddpGlobalYear({ year: 1949, scenario: 'ssp245' }), /No hay datos para 1949/);
    await assert.rejects(getNexGddpGlobalYear({ year: 2101, scenario: 'ssp245' }), /No hay datos/);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('Niveles exploratorios: umbrales explícitos y límites inclusivos', () => {
  assert.equal(classify('txge35', 29), null);
  assert.equal(classify('txge35', 30).id, 'moderado');
  assert.equal(classify('txge35', 60).id, 'alto');
  assert.equal(classify('txge35', 120).id, 'critico');
  assert.equal(classify('txx', 45.9).id, 'alto');
  assert.equal(classify('txm', 40), null, 'TXm no genera alertas');
  assert.match(describeLevels('txge35'), /Moderado: 30–59 días\/año; Alto: 60–119 días\/año; Crítico: ≥ 120 días\/año/);
});

test('Global: la restricción OPeNDAP viaja con corchetes codificados (%5B %5D)', async () => {
  const { dds, body } = buildDods({ time: 1, lats: [0], lons: [10], valueAt: () => 300 });
  const m = mockFetch(async (url) => {
    if (url.includes('/catalog/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
    if (url.endsWith('.dds')) return textResponse(dds.replace('lat = 1', 'lat = 600').replace('lon = 1', 'lon = 1440'));
    if (url.includes('.dods?')) return new Response(body);
    return textResponse('?', 500);
  });
  try {
    await getNexGddpGlobalYear({ year: 2050, scenario: 'ssp245', signal: new AbortController().signal });
    const raw = m.calls.find(c => c.includes('.dods?'));
    const query = raw.slice(raw.indexOf('?') + 1);
    assert.ok(!/[[\]]/.test(query), `sin corchetes literales: ${query}`);
    assert.equal(query, 'tasmax%5B0:1:0%5D%5B20:40:599%5D%5B20:40:1439%5D');
  } finally { m.restore(); }
});
