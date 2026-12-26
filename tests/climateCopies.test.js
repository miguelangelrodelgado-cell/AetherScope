// Saved copies of NASA POWER and Open-Meteo, and the two cache faults of the
// ecological lab. SIMULATED responses; no real service is contacted.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { cached, readCache, writeCache, TTL } from '../src/biodiversity/store.js';
import { absoluteBaseline, peekPrepared, prepareRegion, regionPoint, retryAbsolute } from '../src/ecosim/prepare.js';
import { getNasaPowerMonthly } from '../src/services/nasaPower.js';
import { getCurrentWeather } from '../src/services/weather.js';
import { getHistoricalWeather } from '../src/services/historicalWeather.js';
import { clearClimateSeries } from '../src/services/climateCopies.js';
import { makeRegion } from '../src/coverage/coverage.js';
import { mockFetch, jsonResponse } from './helpers.js';

const DAY = 24 * 3600 * 1000;
const power = year => ({ properties: { parameter: { T2M: { [`${year}01`]: 20, [`${year}02`]: 21 } } } });
const archive = { daily: { time: ['2020-01-01', '2020-01-02'], temperature_2m_mean: [1, 2] } };
const current = { current_units: {}, current: { temperature_2m: 1, relative_humidity_2m: 1, apparent_temperature: 1, precipitation: 0, weather_code: 0, wind_speed_10m: 1 } };
const at = async (date, run) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(date) });
  try { return await run(); } finally { mock.timers.reset(); }
};

test('NASA POWER: a repeated query uses the saved copy and says when it was downloaded', async () => {
  const m = mockFetch(() => jsonResponse(power(2020)));
  try {
    const first = await getNasaPowerMonthly(10, 20, 2020, 2020);
    const again = await getNasaPowerMonthly(10, 20, 2020, 2020);
    assert.equal(m.calls.length, 1);
    assert.equal(first.copy.fromBrowser, false);
    assert.equal(again.copy.fromBrowser, true);
    assert.equal(again.copy.stale, false);
    assert.equal(again.copy.storedAt, first.copy.storedAt);
    assert.deepEqual(again.rows, first.rows);
    await getNasaPowerMonthly(10, 20, 2019, 2020);
    await getNasaPowerMonthly(10.01, 20, 2020, 2020);
    assert.equal(m.calls.length, 3, 'other years or another place are other queries');
  } finally { m.restore(); }
});

test('saved copies last 30 days for old periods and 1 day while the period can still be corrected', async () => {
  const m = mockFetch(() => jsonResponse(archive));
  const old = () => getHistoricalWeather(10, 20, '2020-01-01', '2020-01-02');
  const recent = () => getHistoricalWeather(10, 20, '2026-05-01', '2026-06-01');
  try {
    await at('2026-06-10', old); await at('2026-07-09', old);
    assert.equal(m.calls.length, 1, '29 days later: the copy');
    await at('2026-07-11', old);
    assert.equal(m.calls.length, 2, '31 days later: downloaded again');

    await at('2026-06-10T00:00:00Z', recent); await at('2026-06-10T20:00:00Z', recent);
    assert.equal(m.calls.length, 3);
    await at('2026-06-11T01:00:00Z', recent);
    assert.equal(m.calls.length, 4, 'recent period: only one day');

    // A copy taken while the data were provisional does not become a 30-day one.
    await at('2026-08-28', recent);
    assert.equal(m.calls.length, 5);
    await at('2026-09-05', recent);
    assert.equal(m.calls.length, 6);
    await at('2026-09-25', recent);
    assert.equal(m.calls.length, 6, 'downloaded once final: 30 days');
  } finally { m.restore(); }
});

test('when the source fails the expired copy is shown, marked and with its date', async () => {
  let status = 200;
  const m = mockFetch(() => jsonResponse(power(2020), status));
  const run = () => getNasaPowerMonthly(11, 21, 2020, 2020);
  try {
    await at('2026-01-01', run);
    status = 503;
    const stale = await at('2026-02-15', run);
    assert.equal(stale.copy.stale, true);
    assert.equal(stale.copy.storedAt, Date.parse('2026-01-01'));
    assert.equal(stale.rows.length, 2);
    // A rejection is an answer, not a lost connection: never hidden by the copy.
    status = 422;
    await assert.rejects(at('2026-02-15', run), { kind: 'bad-request' });
    // Too old to be shown.
    status = 503;
    await assert.rejects(at('2026-04-01', run), /HTTP 503/);
    // Without a copy the error is shown.
    await assert.rejects(getNasaPowerMonthly(12, 21, 2020, 2020), /HTTP 503/);
  } finally { m.restore(); }
});

test('an answer without data is not saved', async () => {
  let body = { properties: { parameter: {} } };
  const m = mockFetch(() => jsonResponse(body));
  try {
    await assert.rejects(getNasaPowerMonthly(13, 21, 2020, 2020));
    body = power(2020);
    assert.equal((await getNasaPowerMonthly(13, 21, 2020, 2020)).rows.length, 2);
  } finally { m.restore(); }
});

test('current weather is reused for 15 minutes only', async () => {
  const m = mockFetch(() => jsonResponse(current));
  const run = () => getCurrentWeather(10, 20);
  try {
    await at('2026-06-10T10:00:00Z', run); await at('2026-06-10T10:14:00Z', run);
    assert.equal(m.calls.length, 1);
    await at('2026-06-10T10:16:00Z', run);
    assert.equal(m.calls.length, 2);
  } finally { m.restore(); }
});

test('a cancelled query rejects even when there is a copy', async () => {
  const m = mockFetch(url => jsonResponse(url.includes('forecast') ? current : power(2020)));
  try {
    await getCurrentWeather(10, 20); await getNasaPowerMonthly(10, 20, 2020, 2020);
    const signal = AbortSignal.abort();
    await assert.rejects(getCurrentWeather(10, 20, signal), { name: 'AbortError' });
    await assert.rejects(getNasaPowerMonthly(10, 20, 2020, 2020, signal), { name: 'AbortError' });
  } finally { m.restore(); }
});

test('deleting the climate data forgets every copy and leaves biodiversity alone', async () => {
  const m = mockFetch(url => jsonResponse(url.includes('forecast') ? current : url.includes('archive') ? archive : power(2020)));
  const all = async () => { await getCurrentWeather(10, 20); await getNasaPowerMonthly(10, 20, 2020, 2020); await getHistoricalWeather(10, 20, '2020-01-01', '2020-01-02'); };
  try {
    await writeCache('test:keep', 1);
    await all(); await all();
    assert.equal(m.calls.length, 3);
    await clearClimateSeries();
    await all();
    assert.equal(m.calls.length, 6);
    assert.equal((await readCache('test:keep', DAY)).value, 1);
  } finally { m.restore(); }
});

// ---- Ecological lab ---------------------------------------------------------

const municipality = gadmGid => makeRegion({ id: `gadm-${gadmGid}`, kind: 'admin', level: 2, gadmGid, country: 'CO', name: 'La Prueba (Cesar)' });
const place = { results: [{ name: 'La Prueba', country_code: 'CO', admin1: 'Cesar', latitude: 9.6, longitude: -73.6 }] };

test('lab: a municipality that was not found is looked up again', async () => {
  let found = false;
  const m = mockFetch(() => jsonResponse(found ? place : { results: [] }));
  try {
    const region = municipality('COL.99.1_2');
    assert.equal(await regionPoint(region), null);
    found = true;
    assert.equal((await regionPoint(region)).lat, 9.6);
    await regionPoint(region);
    assert.equal(m.calls.length, 2, 'once found it is kept');

    // «Not found» stored by an earlier version.
    const older = municipality('COL.99.2_2');
    await writeCache(`ecosim:point:${older.gadmGid}`, null, Date.now(), TTL.regions);
    assert.equal((await regionPoint(older)).lat, 9.6);
  } finally { m.restore(); }
});

test('lab: data prepared without the place recover its climate without preparing the species again', async () => {
  let found = false;
  const m = mockFetch(async url => {
    if (url.includes('geocoding')) return jsonResponse(found ? place : { results: [] });
    if (url.includes('data/')) { const { readFile } = await import('node:fs/promises'); return new Response(await readFile(`public/${url.slice(url.indexOf('data/'))}`)); }
    if (url.includes('thredds')) throw new TypeError('Failed to fetch');
    if (url.includes('facet=')) return jsonResponse({ count: 9, facets: [{ field: 'SPECIES_KEY', counts: [{ name: '101', count: 9 }] }] });
    if (url.includes('/occurrence/search')) return jsonResponse({ count: 0, endOfRecords: true, results: [] });
    if (url.includes('/vernacularNames')) return jsonResponse({ results: [] });
    if (url.includes('/species/')) return jsonResponse({ key: 101, canonicalName: 'Testus uno', scientificName: 'Testus uno', rank: 'SPECIES', taxonomicStatus: 'ACCEPTED', kingdomKey: 1, classKey: 212 });
    return jsonResponse({});
  });
  try {
    const region = municipality('COL.99.3_2');
    const first = await prepareRegion(region, { maxSpecies: 1 });
    assert.equal(first.point, null);
    const reopened = await peekPrepared(region, { maxSpecies: 1 });
    assert.equal(reopened.complete, false, 'offered to continue, not final');
    assert.equal(reopened.species.length, 1);

    found = true;
    m.calls.length = 0;
    const next = await prepareRegion(region, { maxSpecies: 1 });
    assert.equal(next.point.lat, 9.6);
    assert.ok(Number.isFinite(next.baseline.tmaxMean));
    assert.equal(next.complete, true);
    assert.ok(!m.calls.some(url => url.includes('gbif')), 'the species are not requested again');
    assert.equal((await peekPrepared(region, { maxSpecies: 1 })).complete, true);
  } finally { m.restore(); }
});

test('lab: without NASA the expired reference is used, with its date', async () => {
  const m = mockFetch(() => { throw new TypeError('Failed to fetch'); });
  const key = 'ecosim:absolute:7.000,-72.000|2005-2014';
  const stored = { meanDailyMax: 30, highestDailyMax: 38, years: 10, requestedYears: 10, period: '2005–2014' };
  const storedAt = Date.now() - 95 * DAY;
  try {
    await writeCache(key, stored, storedAt, TTL.baseline);
    const value = await absoluteBaseline({ lat: 7, lon: -72 });
    assert.equal(value.meanDailyMax, 30);
    assert.equal(value.copyFrom, storedAt);
    const region = { id: 'test-stale', kind: 'radius', center: { lat: 7, lon: -72 }, radiusKm: 10 };
    const next = await retryAbsolute(region, { point: { lat: 7, lon: -72 }, baseline: { absolute: value }, species: [] });
    assert.equal(next.baseline.absolute.copyFrom, storedAt);
  } finally { m.restore(); }
});

test('an unreachable service also allows the expired copy', async () => {
  await writeCache('test:unreachable', 'copy', Date.now() - 40 * DAY, TTL.species);
  const result = await cached('test:unreachable', TTL.species, async () => { throw Object.assign(new Error('x'), { kind: 'unreachable' }); });
  assert.equal(result.stale, true);
});
