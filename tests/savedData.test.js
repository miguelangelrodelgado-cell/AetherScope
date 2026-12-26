// Rules shared by everything this browser keeps: expiry, expired copy when the
// source fails, clean-up and shared downloads. SIMULATED responses only.
import { dump, seed } from './fakeIndexedDb.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserStore } from '../src/services/browserStore.js';
import { annualFieldKey, clearAnnualFieldCache, getAnnualField } from '../src/services/annualFieldCache.js';
import { clearPointSeries, pointSeriesKey } from '../src/services/pointSeriesCache.js';
import { getNexGddpProjection } from '../src/services/nexGddp.js';
import { absoluteBaseline } from '../src/ecosim/prepare.js';
import { cleanUpSavedData, SAVED_DATA } from '../src/services/savedData.js';
import { NEWS_KEEP_MS, readNewsCache, writeNewsCache } from '../src/news/newsClient.js';
import { resetDatasetSession } from '../src/services/nexDatasets.js';
import { mockFetch, textResponse } from './helpers.js';

const DAY = 24 * 3600 * 1000;
const ago = days => Date.now() - days * DAY;
const settle = () => new Promise(resolve => setTimeout(resolve, 20));
const failure = kind => Object.assign(new Error(kind), { kind });
const abortable = signal => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')), { once: true }));

// ---- Shared store ----------------------------------------------------------

test('shared download: when the caller that started it cancels, the others keep the same download', async () => {
  const store = createBrowserStore({ dbName: 'share-1' });
  const a = new AbortController();
  const b = new AbortController();
  let loads = 0;
  let finish;
  const load = signal => { loads += 1; return Promise.race([new Promise(resolve => { finish = resolve; }), abortable(signal)]); };
  const first = store.cached('k', DAY, load, { signal: a.signal });
  const second = store.cached('k', DAY, load, { signal: b.signal });
  await settle();
  a.abort();
  await assert.rejects(first, { name: 'AbortError' });
  finish('value');
  assert.equal((await second).value, 'value');
  assert.equal(loads, 1);
});

test('shared download: it is cancelled when every caller has cancelled, and each one stops at once', async () => {
  const store = createBrowserStore({ dbName: 'share-2' });
  const a = new AbortController();
  const b = new AbortController();
  let cancelled = false;
  const load = signal => { signal.addEventListener('abort', () => { cancelled = true; }); return abortable(signal); };
  const first = store.cached('k', DAY, load, { signal: a.signal });
  const second = store.cached('k', DAY, load, { signal: b.signal });
  await settle();
  b.abort();
  await assert.rejects(second, { name: 'AbortError' });
  assert.equal(cancelled, false, 'the first caller still wants it');
  a.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.equal(cancelled, true);
  assert.equal((await store.cached('k', DAY, async () => 'new')).value, 'new');
});

test('expired copy: used when the source fails, unless the caller asks for the error', async () => {
  const store = createBrowserStore({ dbName: 'stale' });
  await store.writeCache('k', 'old', ago(40), 30 * DAY);
  const fail = async () => { throw failure('timeout'); };
  assert.equal((await store.cached('k', 30 * DAY, fail)).stale, true);
  await assert.rejects(store.cached('k', 30 * DAY, fail, { allowStale: false }), /timeout/);
  await assert.rejects(store.cached('k', 30 * DAY, async () => { throw failure('not-found'); }), /not-found/);
});

// ---- NASA point series -----------------------------------------------------

const POINT = { latitude: 10, longitude: 20 };
const pointArgs = { ...POINT, variable: 'tasmax', experiment: 'historical', year: 2000 };
const csv = 'time,station,latitude[unit="degrees_north"],longitude[unit="degrees_east"],tasmax[unit="K"]\n2000-01-01T12:00:00Z,a,10,20,300\n2000-01-02T12:00:00Z,a,10,20,302\n';
const rowsOf = kelvin => [{ time: '2000-01-01T12:00:00Z', raw: kelvin }];
const oldPoint = days => seed('aetherscope-nex-points', 'series', pointSeriesKey(pointArgs), { rows: rowsOf(310), realization: 'r1i1p1f1', datasetPath: 'x_v2.0.nc', storedAt: ago(days) });
const nasaPoint = () => mockFetch(async url => {
  if (url.includes('/catalog')) return textResponse('<catalog><dataset name="r1i1p1f1"/></catalog>');
  return textResponse(csv);
});
const decade = (extra = {}) => getNexGddpProjection({ ...POINT, scenario: 'ssp245', startYear: 2000, endYear: 2000, withPrecipitation: false, ...extra });

test('point series: copies stored by earlier versions are still used', async () => {
  const m = nasaPoint();
  try {
    await clearPointSeries();
    oldPoint(10);
    const result = await decade();
    assert.equal(m.calls.length, 0);
    assert.equal(result.filesFromBrowser, 1);
    assert.equal(result.copyFrom, null);
    assert.ok(Math.abs(result.summary.highestDailyMaximum - 36.85) < 0.01);
  } finally { m.restore(); }
});

test('point series: two consumers at the same time share the download', async () => {
  const m = nasaPoint();
  try {
    await clearPointSeries();
    await Promise.all([decade(), decade()]);
    assert.equal(m.calls.filter(url => url.includes('/ncss/')).length, 1);
  } finally { m.restore(); }
});

test('point series: an expired copy is used, with its date, when NASA does not answer', async () => {
  const m = mockFetch(async () => { throw new TypeError('network'); });
  try {
    await clearPointSeries();
    oldPoint(100);
    const result = await decade();
    assert.equal(result.availableYears, 1);
    assert.ok(Math.abs(result.copyFrom - ago(100)) < 60000);
    await assert.rejects(decade({ allowExpired: false }), /No se pudo conectar/);
  } finally { m.restore(); }
});

test('lab: an expired point series is not stored as a new climate reference', async () => {
  const m = mockFetch(async () => { throw new TypeError('network'); });
  try {
    await clearPointSeries();
    for (let year = 2005; year <= 2014; year += 1) {
      seed('aetherscope-nex-points', 'series', pointSeriesKey({ ...pointArgs, year }), { rows: rowsOf(300), realization: 'r', datasetPath: 'x.nc', storedAt: ago(100) });
    }
    await assert.rejects(absoluteBaseline({ lat: 10, lon: 20 }), /No se pudo conectar/);
  } finally { m.restore(); }
});

// ---- NASA annual maps ------------------------------------------------------

const YEAR = { variable: 'tasmax', year: 2030, scenario: 'ssp585', stride: 40 };
function annualRecord(txm) {
  const cells = [];
  for (let i = 0; i < 15; i += 1) for (let j = 0; j < 36; j += 1) {
    const lon = 5.125 + j * 10;
    cells.push({ lat: -54.875 + i * 10, lon: lon > 180 ? lon - 360 : lon, txge35: 0, txx: txm + 1, txm, days: 365 });
  }
  return { variable: 'tasmax', year: 2030, scenario: 'ssp585', experiment: 'ssp585', stride: 40, days: 365, cells, sampledCells: cells.length, origin: { kind: 'thredds', via: 'browser', fetchedAt: new Date().toISOString() } };
}
async function seedAnnual(days, record = annualRecord(20)) {
  await clearAnnualFieldCache();
  resetDatasetSession();
  seed('geoclimate', 'nex-annual-fields', annualFieldKey(YEAR), { ...record, storedAt: new Date(ago(days)).toISOString() });
}
const nasaCalls = m => m.calls.filter(url => url.includes('ds.nccs.nasa.gov')).length;

test('annual map: a copy of less than 180 days is used without asking NASA', async () => {
  await seedAnnual(170);
  const m = mockFetch(async () => textResponse('?', 404));
  try {
    const field = await getAnnualField(YEAR);
    assert.equal(field.loadedFrom, 'browser');
    assert.ok(!field.expired && !field.stale);
    assert.equal(nasaCalls(m), 0);
  } finally { m.restore(); }
});

test('annual map: after 180 days NASA is asked again; if it does not answer the copy stays, marked', async () => {
  await seedAnnual(200);
  const m = mockFetch(async () => { throw new TypeError('network'); });
  try {
    const quiet = await getAnnualField({ ...YEAR, cacheOnly: true });
    assert.equal(quiet.expired, true, 'stored data only: usable, marked');
    assert.equal(nasaCalls(m), 0);
    const field = await getAnnualField(YEAR);
    assert.ok(nasaCalls(m) > 0);
    assert.equal(field.stale, true);
    assert.equal(field.cells[0].txm, 20);
    assert.ok(Math.abs(field.storedAt - ago(200)) < 60000);
    assert.equal(dump('geoclimate', 'nex-annual-fields').size, 1, 'the copy is not deleted');
  } finally { m.restore(); }
});

test('annual map: a file that NASA no longer has is not hidden by the old copy', async () => {
  await seedAnnual(200);
  const m = mockFetch(async () => textResponse('FileNotFound', 404));
  try { await assert.rejects(getAnnualField(YEAR)); } finally { m.restore(); }
});

// ---- Clean-up and panel ----------------------------------------------------

test('clean-up: every store deletes what is past its grace period and keeps the rest', async () => {
  const store = globalThis.localStorage;
  const items = new Map();
  globalThis.localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
  try {
    await clearPointSeries();
    await seedAnnual(359);
    seed('geoclimate', 'nex-annual-fields', 'very-old', { ...annualRecord(20), storedAt: new Date(ago(361)).toISOString() });
    oldPoint(179);
    seed('aetherscope-nex-points', 'series', 'very-old', { rows: rowsOf(300), storedAt: ago(181) });
    seed('aetherscope-climate', 'entries', 'very-old', { value: 1, storedAt: ago(61), ttl: 30 * DAY });
    seed('aetherscope-biodiversity', 'entries', 'very-old', { value: 1, storedAt: ago(61), ttl: 30 * DAY });
    writeNewsCache({ version: 1, items: [] }, { now: Date.now() - NEWS_KEEP_MS - 1 });
    assert.equal(await cleanUpSavedData(), 5);
    assert.deepEqual([...dump('geoclimate', 'nex-annual-fields').keys()], [annualFieldKey(YEAR)]);
    assert.deepEqual([...dump('aetherscope-nex-points', 'series').keys()], [pointSeriesKey(pointArgs)]);
    assert.equal(dump('aetherscope-biodiversity', 'entries').has('very-old'), false);
    assert.equal(readNewsCache(), null);
  } finally { globalThis.localStorage = store; }
});

test('saved data: each group counts and deletes only its own data', async () => {
  await clearPointSeries();
  await seedAnnual(1);
  oldPoint(1);
  const counts = async () => Object.fromEntries(await Promise.all(SAVED_DATA.map(async group => [group.id, await group.count()])));
  const before = await counts();
  assert.deepEqual(Object.keys(before), ['climate', 'points', 'annual', 'biodiversity', 'news']);
  assert.equal(before.points, 1);
  assert.equal(before.annual, 1);
  await SAVED_DATA.find(group => group.id === 'points').clear();
  assert.deepEqual(await counts(), { ...before, points: 0 });
});
