import test from 'node:test';
import assert from 'node:assert/strict';
import { getNexGddpProjection, parsePointCsv } from '../src/services/nexGddp.js';
import { mockFetch, textResponse } from './helpers.js';

// Simulated THREDDS: catalogs list r1i1p1f1 and v2.0 files (the structure seen
// in the real catalog on 2026-11-14); NCSS returns a constant daily series so
// the expected annual summary can be computed by hand.
const KELVIN = 300.15;           // 27.00 °C
const PR = 1 / 86400;            // exactly 1 mm/día
function simulatedThredds({ missing = () => false, days = 365 } = {}) {
  return (url) => {
    const u = new URL(url);
    if (u.pathname.includes('/catalog/')) {
      const parts = u.pathname.split('/');
      const variable = parts[parts.length - 2];
      if (!['tasmax', 'pr'].includes(variable)) return textResponse('<catalog><dataset name="r1i1p1f1" urlPath="x/r1i1p1f1"/></catalog>');
      const [, scenario] = u.pathname.match(/ACCESS-CM2\/([a-z0-9]+)\//);
      const files = Array.from({ length: 151 }, (_, i) => 1950 + i)
        .map(y => `<dataset name="${variable}_day_ACCESS-CM2_${scenario}_r1i1p1f1_gn_${y}_v2.0.nc" urlPath="AMES/NEX/GDDP-CMIP6/ACCESS-CM2/${scenario}/r1i1p1f1/${variable}/${variable}_day_ACCESS-CM2_${scenario}_r1i1p1f1_gn_${y}_v2.0.nc"/>`).join('');
      return textResponse(`<catalog>${files}</catalog>`);
    }
    if (u.pathname.includes('/ncss/grid/')) {
      const variable = u.searchParams.get('var');
      const year = Number(u.searchParams.get('time_start').slice(0, 4));
      if (missing(variable, year, u.pathname)) return textResponse('not found', 404);
      const value = variable === 'tasmax' ? KELVIN : PR;
      const lines = Array.from({ length: days }, (_, d) => {
        const date = new Date(Date.UTC(year, 0, 1 + d)).toISOString().slice(0, 10);
        return `${date}T12:00:00Z,${u.searchParams.get('latitude')},${u.searchParams.get('longitude')},${value}`;
      });
      return textResponse(`time,latitude[unit="degrees_north"],longitude[unit="degrees_east"],${variable}[unit="${variable === 'pr' ? 'kg m-2 s-1' : 'K'}"]\n${lines.join('\n')}`);
    }
    return textResponse('?', 500);
  };
}

const base = { latitude: 4.6, longitude: -74.1, scenario: 'ssp245' };
const ncssCalls = calls => calls.filter(c => c.includes('/ncss/grid/')).map(c => new URL(c));

test('NEX: década histórica 2001–2010 usa solo el experimento historical', async () => {
  const m = mockFetch(simulatedThredds());
  try {
    const d = await getNexGddpProjection({ ...base, startYear: 2001, endYear: 2010, signal: new AbortController().signal });
    const paths = ncssCalls(m.calls).map(u => u.pathname);
    assert.equal(paths.length, 20);
    assert.ok(paths.every(p => p.includes('/historical/')));
    assert.ok(d.annualRows.every(r => r.experiment === 'historical'));
  } finally { m.restore(); }
});

test('NEX: década de transición 2011–2020 combina historical (≤2014) y SSP (≥2015)', async () => {
  const m = mockFetch(simulatedThredds());
  try {
    const d = await getNexGddpProjection({ ...base, startYear: 2011, endYear: 2020, signal: new AbortController().signal });
    for (const u of ncssCalls(m.calls)) {
      const year = Number(u.searchParams.get('time_start').slice(0, 4));
      assert.ok(u.pathname.includes(year <= 2014 ? '/historical/' : '/ssp245/'), `${year} → ${u.pathname}`);
      assert.ok(u.pathname.endsWith(`_${year}_v2.0.nc`));
    }
    assert.deepEqual(d.annualRows.map(r => r.experiment), [...Array(4).fill('historical'), ...Array(6).fill('ssp245')]);
    assert.deepEqual(d.revisions, { historical: ['v2.0'], ssp245: ['v2.0'] });
  } finally { m.restore(); }
});

test('NEX: décadas futuras 2041–2050 y 2091–2100, cambio a SSP5-8.5', async () => {
  for (const [startYear, endYear, scenario] of [[2041, 2050, 'ssp245'], [2091, 2100, 'ssp245'], [2041, 2050, 'ssp585']]) {
    const m = mockFetch(simulatedThredds());
    try {
      const d = await getNexGddpProjection({ ...base, scenario, startYear, endYear, signal: new AbortController().signal });
      assert.equal(d.availableYears, 10);
      assert.ok(ncssCalls(m.calls).every(u => u.pathname.includes(`/${scenario}/`)));
      assert.equal(d.annualRows.at(-1).year, endYear);
    } finally { m.restore(); }
  }
});

test('NEX: parámetros NCSS (punto, csv, timeStride, año completo)', async () => {
  const m = mockFetch(simulatedThredds());
  try {
    await getNexGddpProjection({ ...base, startYear: 2050, endYear: 2050, signal: new AbortController().signal });
    const u = ncssCalls(m.calls)[0];
    assert.equal(u.origin, 'https://ds.nccs.nasa.gov');
    assert.ok(u.pathname.startsWith('/thredds/ncss/grid/AMES/NEX/GDDP-CMIP6/ACCESS-CM2/'));
    assert.equal(u.searchParams.get('point'), 'true');
    assert.equal(u.searchParams.get('accept'), 'csv');
    assert.equal(u.searchParams.get('timeStride'), '1');
    assert.equal(u.searchParams.get('time_start'), '2050-01-01T12:00:00Z');
    assert.equal(u.searchParams.get('time_end'), '2050-12-31T12:00:00Z');
  } finally { m.restore(); }
});

test('NEX: conversión K→°C y kg m⁻² s⁻¹→mm/día con suma anual', async () => {
  const m = mockFetch(simulatedThredds());
  try {
    const d = await getNexGddpProjection({ ...base, startYear: 2060, endYear: 2060, signal: new AbortController().signal });
    const row = d.annualRows[0];
    assert.ok(Math.abs(row.meanDailyMaximum - 27) < 1e-9, 'promedio de máximas = 300.15 K − 273.15');
    assert.ok(Math.abs(row.absoluteDailyMaximum - 27) < 1e-9);
    assert.ok(Math.abs(row.annualPrecipitation - 365) < 1e-6, '1 mm/día × 365 días = 365 mm/año (suma, no promedio)');
    assert.equal(row.temperatureDays, 365);
  } finally { m.restore(); }
});

test('NEX: un año sin archivo no se inventa; se informa como fallo parcial', async () => {
  const m = mockFetch(simulatedThredds({ missing: (v, y) => v === 'pr' && y === 2045 }));
  try {
    const d = await getNexGddpProjection({ ...base, startYear: 2041, endYear: 2050, signal: new AbortController().signal });
    assert.equal(d.availableYears, 9);
    assert.ok(!d.annualRows.some(r => r.year === 2045));
    assert.ok(d.failures.some(f => f.year === 2045 && f.variable === 'pr' && /no encontró pr/.test(f.message)));
  } finally { m.restore(); }
});

test('NEX: HTTP distinto de 404 no prueba otras revisiones y se reporta', async () => {
  const m = mockFetch((url) => url.includes('/ncss/grid/') ? textResponse('Service unavailable', 503) : simulatedThredds()(url));
  try {
    await assert.rejects(
      getNexGddpProjection({ ...base, startYear: 2050, endYear: 2050, signal: new AbortController().signal }),
      /HTTP 503/
    );
    // 503 is transient: the SAME file is retried (3 attempts in total), but no
    // other revision is tried, because 503 does not mean "file not found".
    const tasmaxCalls = ncssCalls(m.calls).filter(u => u.searchParams.get('var') === 'tasmax');
    assert.equal(tasmaxCalls.length, 3);
    assert.equal(new Set(tasmaxCalls.map(u => u.pathname)).size, 1);
  } finally { m.restore(); }
});

test('NEX: años anteriores a 1950 se rechazan (sin datos fabricados)', async () => {
  const m = mockFetch(simulatedThredds());
  try {
    await assert.rejects(getNexGddpProjection({ ...base, startYear: 1940, endYear: 1949, signal: new AbortController().signal }), /1950/);
    await assert.rejects(getNexGddpProjection({ ...base, startYear: 2001, endYear: 2011, signal: new AbortController().signal }), /10 años/);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('NEX: latitudes al sur de 60° S se rechazan', async () => {
  await assert.rejects(getNexGddpProjection({ ...base, latitude: -65, startYear: 2050, endYear: 2050, signal: new AbortController().signal }), /60° S/);
});

test('NEX: cancelación detiene la consulta con AbortError', async () => {
  const c = new AbortController();
  let n = 0;
  const m = mockFetch((url) => { if (++n === 3) c.abort(); return simulatedThredds()(url); });
  try {
    await assert.rejects(getNexGddpProjection({ ...base, startYear: 2041, endYear: 2050, signal: c.signal }), { name: 'AbortError' });
    assert.ok(m.calls.length < 10);
  } finally { m.restore(); }
});

test('NEX: concurrencia máxima de 3 solicitudes simultáneas', async () => {
  let active = 0, peak = 0;
  const sim = simulatedThredds();
  const m = mockFetch(async (url) => {
    active += 1; peak = Math.max(peak, active);
    await new Promise(r => setTimeout(r, 2));
    active -= 1;
    return sim(url);
  });
  try {
    await getNexGddpProjection({ ...base, startYear: 2041, endYear: 2050, signal: new AbortController().signal });
    assert.ok(peak <= 3, `pico ${peak}`);
  } finally { m.restore(); }
});

test('NEX: parsePointCsv ignora metadatos, valores de relleno y detecta columnas', () => {
  const csv = '# comentario\ntime,station,tasmax[unit="K"]\n2050-01-01T12:00:00Z,x,300\n2050-01-02T12:00:00Z,x,9.96921e+36\n2050-01-03T12:00:00Z,x,301';
  const rows = parsePointCsv(csv, 'tasmax');
  assert.deepEqual(rows, [{ date: '2050-01-01', raw: 300 }, { date: '2050-01-03', raw: 301 }]);
  assert.throws(() => parsePointCsv('<!doctype html><html>error</html>', 'pr'), /HTML/);
});

test('NEX: sin conexión con THREDDS, error de conectividad (no «sin datos») y sin ráfaga de solicitudes', async () => {
  const m = mockFetch(() => { throw new TypeError('Failed to fetch'); });
  try {
    await assert.rejects(
      getNexGddpProjection({ ...base, startYear: 2041, endYear: 2050, signal: new AbortController().signal }),
      err => err.connectivity === true && /No se pudo conectar con NASA THREDDS/.test(err.message) && /no significa que NASA no tenga datos/.test(err.message)
    );
    // Without the breaker, 20 files × 6 candidate paths × 3 attempts would be sent.
    assert.ok(m.calls.length <= 15, `solicitudes enviadas: ${m.calls.length}`);
  } finally { m.restore(); }
});
