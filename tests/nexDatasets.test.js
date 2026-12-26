import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeDataset, decodeDatasetYear, buildDataset, datasetPath, getStaticYear, resetDatasetSession, DATASET_ROOT } from '../src/services/nexDatasets.js';
import { getAnnualField, clearAnnualFieldCache } from '../src/services/annualFieldCache.js';
import { mockFetch, textResponse, jsonResponse } from './helpers.js';

const result = (year, cells, extra = {}) => ({
  year, experiment: 'historical', model: 'ACCESS-CM2', realization: 'r1i1p1f1', revision: 'v2.0', variable: 'tasmax', stride: 40, spacing: '10°',
  timeCount: 365, sampledCells: 540, cells, transport: 'OPeNDAP', source: `https://ds.nccs.nasa.gov/thredds/dodsC/x_${year}_v2.0.nc.dods?...`, ...extra
});
const cellsFor = year => [
  { lat: 4.875, lon: -74.875, txm: 20.123456789 + (year - 1981) * 0.01, txx: 31.98765, txge35: 0, days: 365 },
  { lat: 50.125, lon: 10.125, txm: 9.87654321, txx: 33.1, txge35: 2, days: 365 }
];

test('Conjuntos: ruta por variable, experimento, muestreo y década', () => {
  assert.equal(datasetPath({ variable: 'tasmax', experiment: 'historical', year: 1990, stride: 40 }), 'tasmax/historical/s40/1981-1990.json');
  assert.equal(datasetPath({ variable: 'pr', experiment: 'ssp585', year: 2050, stride: 40 }), 'pr/ssp585/s40/2041-2050.json');
});

test('Conjuntos: codificar y decodificar conserva celdas, valores y procedencia', () => {
  const results = new Map([1981, 1982].map(year => [year, result(year, cellsFor(year))]));
  const file = encodeDataset({ variable: 'tasmax', experiment: 'historical', stride: 40, decade: { start: 1981, end: 1990 }, results, missing: new Map([[1983, 'HTTP 404']]), datasetVersion: '2026-11-14', generatedAt: '2026-11-14T20:00:00Z', generator: 'test' });
  const year = decodeDatasetYear(JSON.parse(JSON.stringify(file)), 1982);
  assert.equal(year.cells.length, 2);
  const bogota = year.cells.find(c => c.lat === 4.875);
  assert.ok(Math.abs(bogota.txm - (20.123456789 + 0.01)) < 1e-4, 'precisión 1e-4 °C');
  assert.equal(bogota.days, 365);
  assert.equal(year.revision, 'v2.0');
  assert.match(year.source, /_1982_v2.0/);
  assert.deepEqual(year.origin, { kind: 'static', datasetVersion: '2026-11-14', generatedAt: '2026-11-14T20:00:00Z' });
  assert.equal(decodeDatasetYear(file, 1983), null, 'un año que NASA no tiene no se inventa');
  assert.equal(file.missingYears[1983], 'HTTP 404');
  assert.throws(() => decodeDatasetYear({ format: 'otro' }, 1981), /Formato/);
});

test('Generador: años de NASA faltantes se listan; un fallo de conexión detiene el archivo', async () => {
  const fetchYear = async year => { if (year === 1985) throw new Error('HTTP 404'); return result(year, cellsFor(year)); };
  const file = await buildDataset({ variable: 'tasmax', experiment: 'historical', stride: 40, decade: { start: 1981, end: 1990 }, fetchYear, isConnectivityError: () => false, datasetVersion: 'v', generatedAt: 't', generator: 'g' });
  assert.equal(Object.keys(file.years).length, 9);
  assert.match(file.missingYears[1985], /404/);
  const offline = async () => { const e = new Error('sin conexión'); e.kind = 'unreachable'; throw e; };
  await assert.rejects(buildDataset({ variable: 'tasmax', experiment: 'historical', stride: 40, decade: { start: 1981, end: 1990 }, fetchYear: offline, isConnectivityError: e => e.kind === 'unreachable' }), /sin conexión/);
  // 2011–2020: the historical file holds 2011–2014, the scenario file 2015–2020.
  const years = [];
  await buildDataset({ variable: 'tasmax', experiment: 'ssp245', stride: 40, decade: { start: 2011, end: 2020 }, fetchYear: async y => { years.push(y); return result(y, cellsFor(y)); }, isConnectivityError: () => false });
  assert.deepEqual(years, [2015, 2016, 2017, 2018, 2019, 2020]);
});

function staticServer(file, manifestExtra = {}) {
  const manifest = { format: 'geoclimate-nex-manifest', schema: 1, datasetVersion: file.datasetVersion, files: { 'tasmax/historical/s40/1981-1990.json': { years: Object.keys(file.years).map(Number), datasetVersion: file.datasetVersion } }, ...manifestExtra };
  return mockFetch(async url => {
    if (url.endsWith(`${DATASET_ROOT}/manifest.json`)) return jsonResponse(manifest);
    if (url.endsWith(`${DATASET_ROOT}/tasmax/historical/s40/1981-1990.json`)) return jsonResponse(file);
    return textResponse('NASA no disponible', 503);
  });
}

test('Caché: usa el conjunto precalculado antes que NASA THREDDS y lo marca como tal', async () => {
  resetDatasetSession(); await clearAnnualFieldCache();
  const file = encodeDataset({ variable: 'tasmax', experiment: 'historical', stride: 40, decade: { start: 1981, end: 1990 }, results: new Map([[1981, result(1981, cellsFor(1981))]]), datasetVersion: '2026-11-14', generatedAt: '2026-11-14T20:00:00Z', generator: 'test' });
  const m = staticServer(file);
  try {
    const field = await getAnnualField({ variable: 'tasmax', year: 1981, scenario: 'ssp245', stride: 40, cacheOnly: true });
    assert.equal(field.loadedFrom, 'static');
    assert.equal(field.origin.kind, 'static');
    assert.equal(field.cells.length, 2);
    assert.equal(m.calls.filter(u => u.includes('ds.nccs.nasa.gov')).length, 0, 'sin solicitudes a NASA');
    // A year not in the dataset is not invented: cache-only gives null.
    assert.equal(await getAnnualField({ variable: 'tasmax', year: 1982, scenario: 'ssp245', stride: 40, cacheOnly: true }), null);
  } finally { m.restore(); }
});

test('Caché: una página HTML (reescritura del hosting) o un manifiesto vacío no se leen como datos', async () => {
  resetDatasetSession(); await clearAnnualFieldCache();
  const m = mockFetch(async () => new Response('<!doctype html><html></html>', { status: 200 }));
  try {
    assert.equal(await getStaticYear({ variable: 'tasmax', experiment: 'historical', year: 1981, stride: 40 }), null);
  } finally { m.restore(); }
  resetDatasetSession();
  const empty = mockFetch(async () => jsonResponse({ format: 'geoclimate-nex-manifest', schema: 1, datasetVersion: null, files: {} }));
  try {
    assert.equal(await getStaticYear({ variable: 'tasmax', experiment: 'historical', year: 1981, stride: 40 }), null);
  } finally { empty.restore(); }
});

test('Caché: sin conexión se usa el manifiesto guardado y los datos guardados; nunca valores nuevos inventados', async () => {
  resetDatasetSession(); await clearAnnualFieldCache();
  const offline = mockFetch(async () => { throw new TypeError('Failed to fetch'); });
  try {
    assert.equal(await getAnnualField({ variable: 'tasmax', year: 1981, scenario: 'ssp245', stride: 40, cacheOnly: true }), null);
    await assert.rejects(getAnnualField({ variable: 'tasmax', year: 1981, scenario: 'ssp245', stride: 40 }), /conectar|NASA|fetch/i);
  } finally { offline.restore(); }
});

test('vercel.json: el manifiesto se revalida siempre (en Vercel gana la última regla que coincide)', () => {
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const cacheFor = path => headers
    .filter(rule => new RegExp(`^${rule.source}$`).test(path))
    .flatMap(rule => rule.headers)
    .filter(header => header.key === 'Cache-Control')
    .at(-1)?.value;
  assert.match(cacheFor('/data/nex/v1/manifest.json'), /max-age=0, must-revalidate/);
  assert.match(cacheFor('/data/nex/v1/tasmax/historical/s40/1981-1990.json'), /max-age=3600/);
});
