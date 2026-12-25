import test from 'node:test';
import assert from 'node:assert/strict';
import { readNetcdf3 } from '../src/services/netcdf3.js';
import { getNexGddpGlobalYear } from '../src/services/nexGddpGlobal.js';
import { mockFetch, textResponse } from './helpers.js';

// Writes a NetCDF-3 classic file: dims time (unlimited), lat, lon;
// vars lat(lat) double, lon(lon) double, tasmax(time,lat,lon) float (record).
export function buildNetcdf3({ time, lats, lons, valueAt }) {
  const parts = []; const push = (n, w) => { const b = new DataView(new ArrayBuffer(w)); if (w === 4) b.setInt32(0, n); parts.push(new Uint8Array(b.buffer)); };
  const str = s => { const e = new TextEncoder().encode(s); push(e.length, 4); const padded = new Uint8Array(Math.ceil(e.length / 4) * 4); padded.set(e); parts.push(padded); };
  const header = () => {
    parts.length = 0;
    parts.push(new Uint8Array([67, 68, 70, 1])); push(time, 4);
    push(10, 4); push(3, 4); str('time'); push(0, 4); str('lat'); push(lats.length, 4); str('lon'); push(lons.length, 4);
    push(0, 4); push(0, 4); // no global attributes
    push(11, 4); push(3, 4);
    const v = (name, dimIds, type, vsize, begin, attrs = []) => { str(name); push(dimIds.length, 4); dimIds.forEach(d => push(d, 4));
      if (attrs.length) { push(12, 4); push(attrs.length, 4); attrs.forEach(([k, val]) => { str(k); push(5, 4); push(1, 4); const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, val); parts.push(new Uint8Array(b.buffer)); }); } else { push(0, 4); push(0, 4); }
      push(type, 4); push(vsize, 4); push(begin, 4); };
    return v;
  };
  // first pass to measure header length
  let v = header(); v('lat', [1], 6, lats.length * 8, 0); v('lon', [2], 6, lons.length * 8, 0); v('tasmax', [0, 1, 2], 5, lats.length * lons.length * 4, 0, [['_FillValue', 1e20]]);
  const headerLen = parts.reduce((s, p) => s + p.length, 0);
  const latBegin = headerLen, lonBegin = latBegin + lats.length * 8, recBegin = lonBegin + lons.length * 8;
  v = header(); v('lat', [1], 6, lats.length * 8, latBegin); v('lon', [2], 6, lons.length * 8, lonBegin); v('tasmax', [0, 1, 2], 5, lats.length * lons.length * 4, recBegin, [['_FillValue', 1e20]]);
  const head = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; parts.forEach(p => { head.set(p, o); o += p.length; });
  const data = new DataView(new ArrayBuffer(lats.length * 8 + lons.length * 8 + time * lats.length * lons.length * 4)); let d = 0;
  lats.forEach(x => { data.setFloat64(d, x); d += 8; }); lons.forEach(x => { data.setFloat64(d, x); d += 8; });
  for (let t = 0; t < time; t++) for (let i = 0; i < lats.length; i++) for (let j = 0; j < lons.length; j++) { data.setFloat32(d, valueAt(t, i, j)); d += 4; }
  const out = new Uint8Array(head.length + data.byteLength); out.set(head); out.set(new Uint8Array(data.buffer), head.length); return out.buffer;
}

test('NetCDF-3: lee dimensiones, variables de registro y coordenadas', () => {
  const buf = buildNetcdf3({ time: 3, lats: [-10, 0, 10], lons: [0.125, 180.125], valueAt: (t, i, j) => 270 + t + 10 * i + 100 * j });
  const nc = readNetcdf3(buf);
  assert.equal(nc.numrecs, 3);
  assert.deepEqual(nc.dims.map(d => d.name), ['time', 'lat', 'lon']);
  const tas = nc.read('tasmax');
  assert.deepEqual(tas.shape, [3, 3, 2]);
  assert.equal(tas.values[0], 270);
  assert.equal(tas.values[1], 370);
  assert.equal(tas.values[6], 271, 'segundo registro');
  assert.deepEqual([...nc.read('lat').values], [-10, 0, 10]);
  assert.equal(Math.round(tas.attrs._FillValue / 1e19), 10);
});

test('NetCDF-3: rechaza contenido que no es NetCDF', () => {
  assert.throws(() => readNetcdf3(new TextEncoder().encode('<html>Error</html>').buffer), /no es un archivo NetCDF-3/);
});

test('Global: si OPeNDAP falla por red, usa NCSS (NetCDF-3) y lo declara', async () => {
  const nc = buildNetcdf3({ time: 2, lats: [5], lons: [10], valueAt: () => 300.15 });
  const m = mockFetch(async (url) => {
    if (url.includes('/catalog/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
    if (url.includes('/dodsC/')) throw new TypeError('Failed to fetch');
    if (url.includes('/ncss/grid/')) return new Response(nc);
    return textResponse('?', 500);
  });
  try {
    const d = await getNexGddpGlobalYear({ year: 2060, scenario: 'ssp245', signal: new AbortController().signal });
    assert.equal(d.transport, 'NCSS (NetCDF-3)');
    assert.ok(Math.abs(d.cells[0].txm - 27) < 1e-4);
    const ncss = new URL(m.calls.find(c => c.includes('/ncss/grid/')));
    assert.equal(ncss.searchParams.get('horizStride'), '40');
    assert.equal(ncss.searchParams.get('accept'), 'netcdf');
    assert.equal(ncss.searchParams.get('var'), 'tasmax');
  } finally { m.restore(); }
});

// NCSS starts sampling at the first cell inside the requested box (checked
// against NASA): without a box it starts at the first cell of the file.
test('Global: NCSS lee las mismas celdas que OPeNDAP (10° y 5°)', async () => {
  const from = (first, count, box) => Array.from({ length: count }, (_, i) => first + 0.25 * i).filter(x => x >= Number(box ?? -999));
  for (const stride of [40, 20]) {
    const m = mockFetch(async url => {
      if (url.includes('/catalog/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
      const query = new URL(url).searchParams;
      const every = (_, i) => i % Number(query.get('horizStride')) === 0;
      const lats = from(-59.875, 600, query.get('south')).filter(every);
      const lons = from(0.125, 1440, query.get('west')).filter(every);
      return new Response(buildNetcdf3({ time: 1, lats, lons, valueAt: () => 300 }));
    });
    try {
      const { cells } = await getNexGddpGlobalYear({ year: 2060, scenario: 'ssp245', stride, transports: ['ncss'] });
      // OPeNDAP reads [stride/2 : stride : last] on both axes.
      const opendap = [];
      for (let i = stride / 2; i < 600; i += stride) for (let j = stride / 2; j < 1440; j += stride) {
        const lon = 0.125 + 0.25 * j;
        opendap.push(`${-59.875 + 0.25 * i},${lon > 180 ? lon - 360 : lon}`);
      }
      assert.deepEqual(cells.map(c => `${c.lat},${c.lon}`), opendap);
    } finally { m.restore(); }
  }
});

test('Global: si ambos transportes fallan, error con ambos motivos y sin datos', async () => {
  const m = mockFetch(async (url) => {
    if (url.includes('/catalog/')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
    if (url.includes('/dodsC/')) throw new TypeError('Failed to fetch');
    return textResponse('busy', 503);
  });
  try {
    await assert.rejects(getNexGddpGlobalYear({ year: 2060, scenario: 'ssp245', signal: new AbortController().signal }), err => !err.connectivity && /OPeNDAP descripción tasmax 2060: no se pudo establecer la conexión.*\| NCSS rejilla tasmax 2060: error del servidor \(HTTP 503\)/.test(err.message));
  } finally { m.restore(); }
});

test('Global: si ningún transporte conecta, el error es de conectividad y no de falta de datos', async () => {
  const m = mockFetch(async (url) => {
    if (url.includes('/catalog/')) throw new TypeError('Failed to fetch');
    throw new TypeError('Failed to fetch');
  });
  try {
    await assert.rejects(getNexGddpGlobalYear({ year: 2050, scenario: 'ssp245', signal: new AbortController().signal }),
      err => err.connectivity === true && /No se pudo conectar con NASA THREDDS/.test(err.message) && /no significa que NASA no tenga datos de 2050/.test(err.message));
  } finally { m.restore(); }
});
