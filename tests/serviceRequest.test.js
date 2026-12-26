// NASA POWER and Open-Meteo through the shared request client: time limits,
// retries of transient failures only, and messages that name the service.
// SIMULATED responses; no real service is contacted.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { configureHttp, getJson } from '../src/services/request.js';
import * as biodiversityHttp from '../src/biodiversity/http.js';
import { getNasaPowerMonthly } from '../src/services/nasaPower.js';
import { getCurrentWeather } from '../src/services/weather.js';
import { getHistoricalWeather } from '../src/services/historicalWeather.js';
import { searchLocations } from '../src/services/geocoding.js';
import { translateMessage } from '../src/i18n/core.js';
import { mockFetch, jsonResponse } from './helpers.js';

const months = Array.from({ length: 12 }, (_, i) => `2024${String(i + 1).padStart(2, '0')}`);
const SERVICES = [
  {
    name: 'NASA POWER', seconds: 30, attempts: 3,
    run: signal => getNasaPowerMonthly(10, 20, 2024, 2024, signal),
    good: { properties: { parameter: { T2M: Object.fromEntries(months.map(m => [m, 20])) } } }
  },
  {
    name: 'El servicio meteorológico', seconds: 15, attempts: 3,
    run: signal => getCurrentWeather(10, 20, signal),
    good: { current_units: {}, current: { temperature_2m: 1, relative_humidity_2m: 1, apparent_temperature: 1, precipitation: 0, weather_code: 0, wind_speed_10m: 1 } }
  },
  {
    name: 'El archivo meteorológico', seconds: 15, attempts: 3,
    run: signal => getHistoricalWeather(10, 20, '2024-01-01', '2024-01-02', signal),
    good: { daily: { time: ['2024-01-01', '2024-01-02'], temperature_2m_mean: [1, 2] } }
  },
  {
    name: 'El servicio de geocodificación', seconds: 10, attempts: 2,
    run: signal => searchLocations('Prueba', signal),
    good: { results: [] }
  }
];
const hanging = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
const settle = async () => { for (let i = 0; i < 30; i += 1) await Promise.resolve(); };

test('biodiversity keeps using the same client (one set of limits per host)', () => {
  assert.equal(biodiversityHttp.getJson, getJson);
  assert.equal(biodiversityHttp.configureHttp, configureHttp);
});

for (const service of SERVICES) {
  test(`${service.name}: a transient failure is retried and the data arrives`, async () => {
    let n = 0;
    const m = mockFetch(() => { n += 1; if (n === 1) return jsonResponse({}, 503); return jsonResponse(service.good); });
    try { assert.ok(await service.run()); assert.equal(m.calls.length, 2); } finally { m.restore(); }
  });

  test(`${service.name}: stops after its attempts and keeps its own message`, async () => {
    const m = mockFetch(() => jsonResponse({}, 503));
    try {
      await assert.rejects(service.run(), { kind: 'server', status: 503, message: `${service.name} respondió con HTTP 503.` });
      assert.equal(m.calls.length, service.attempts);
    } finally { m.restore(); }
  });

  test(`${service.name}: a rejected request is not repeated`, async () => {
    const m = mockFetch(() => jsonResponse({}, 400));
    try {
      await assert.rejects(service.run(), { message: `${service.name} respondió con HTTP 400.` });
      assert.equal(m.calls.length, 1);
    } finally { m.restore(); }
  });

  test(`${service.name}: without connection the message names the service, also in English`, async () => {
    const m = mockFetch(() => { throw new TypeError('Failed to fetch'); });
    try {
      const error = await service.run().then(() => null, e => e);
      assert.equal(error.kind, 'network');
      assert.equal(error.message, `${service.name}: no se pudo establecer la conexión.`);
      assert.doesNotMatch(translateMessage(error.message, 'en'), /Original message/);
    } finally { m.restore(); }
  });

  test(`${service.name}: gives up after ${service.seconds} s without an answer, with one more try`, async () => {
    const m = mockFetch(hanging);
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      let error = null;
      service.run().catch(e => { error = e; });
      await settle();
      mock.timers.tick(service.seconds * 1000 - 1); await settle();
      assert.equal(m.calls.length, 1, 'still waiting just before the limit');
      mock.timers.tick(1); await settle();      // limit reached
      mock.timers.tick(100); await settle();    // wait before the retry
      assert.equal(m.calls.length, 2);
      mock.timers.tick(service.seconds * 1000); await settle();
      assert.equal(m.calls.length, 2);
      assert.equal(error?.message, `${service.name} no respondió en ${service.seconds} s.`);
      assert.doesNotMatch(translateMessage(error.message, 'en'), /Original message/);
    } finally { mock.timers.reset(); m.restore(); }
  });

  test(`${service.name}: cancelling during the wait stops the retries`, async () => {
    configureHttp({ retryDelaysMs: [40, 40, 40] });
    const m = mockFetch(() => jsonResponse({}, 503));
    try {
      const controller = new AbortController();
      const pending = service.run(controller.signal);
      setTimeout(() => controller.abort(), 10);
      await assert.rejects(pending, { name: 'AbortError' });
      await new Promise(resolve => setTimeout(resolve, 60));
      assert.equal(m.calls.length, 1);
    } finally { configureHttp({ retryDelaysMs: [5, 10, 20] }); m.restore(); }
  });
}

test('the explanation given by the service is kept', async () => {
  const m = mockFetch(url => jsonResponse(url.includes('power') ? { messages: ['Out of range'] } : { reason: 'Bad date', error: true }, 400));
  try {
    await assert.rejects(SERVICES[0].run(), { message: 'Out of range' });
    await assert.rejects(SERVICES[2].run(), { message: 'Bad date' });
  } finally { m.restore(); }
});

test('an answer that is not JSON is reported as such', async () => {
  const m = mockFetch(() => new Response('<html>', { status: 200 }));
  try {
    const error = await SERVICES[1].run().then(() => null, e => e);
    assert.equal(error.message, 'El servicio meteorológico devolvió una respuesta no válida.');
    assert.doesNotMatch(translateMessage(error.message, 'en'), /Original message/);
    assert.equal(m.calls.length, 1);
  } finally { m.restore(); }
});

test('biodiversity messages do not change', async () => {
  const m = mockFetch(() => jsonResponse({ message: 'x' }, 400));
  try { await assert.rejects(getJson('https://api.gbif.org/v1/x'), { name: 'SourceError', kind: 'bad-request', message: 'Solicitud rechazada (HTTP 400).' }); } finally { m.restore(); }
});

test('a download that breaks or stalls halfway is a transient failure, not invalid data', async () => {
  const partial = onStart => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"results":[')); onStart(controller); } }), { status: 200 });
  let n = 0;
  let m = mockFetch(() => { n += 1; return n === 1 ? partial(c => setTimeout(() => c.error(new TypeError('terminated')), 1)) : jsonResponse({ results: [] }); });
  try { assert.deepEqual(await searchLocations('Corte'), []); assert.equal(m.calls.length, 2); } finally { m.restore(); }

  m = mockFetch((url, { signal }) => partial(c => signal.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')))));
  try { await assert.rejects(getJson('https://example.test/stall', { timeoutMs: 20 }), { kind: 'timeout' }); assert.equal(m.calls.length, 2); } finally { m.restore(); }
});
