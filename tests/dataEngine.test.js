// Regression tests of the data engine (audit of 25 December 2026). Simulated
// responses only: no real service is contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { threddsFetch } from '../src/services/threddsRequest.js';
import { cached, readCache, writeCache, TTL } from '../src/biodiversity/store.js';
import { absoluteBaseline, retryAbsolute } from '../src/ecosim/prepare.js';
import { reverseGeocode } from '../src/services/reverseGeocoding.js';
import { getNexGddpProjection } from '../src/services/nexGddp.js';
import { clearPointSeries } from '../src/services/pointSeriesCache.js';
import * as downloadJob from '../src/services/downloadJob.js';
import { mockFetch, textResponse } from './helpers.js';

const tick = ms => new Promise(resolve => setTimeout(resolve, ms));
const within = (promise, ms = 500) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('sigue pendiente')), ms); })]).finally(() => clearTimeout(timer));
};

// Answers 200 with headers at once; the body stalls, or ends after `endsAfter` ms.
// As in a browser, aborting the fetch signal also breaks the body.
function slowBody({ signal, endsAfter, onOpen, onClose } = {}) {
  onOpen?.();
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('x'));
      const timer = endsAfter === undefined ? null : setTimeout(() => { onClose?.(); controller.close(); }, endsAfter);
      signal?.addEventListener('abort', () => { clearTimeout(timer); onClose?.(); controller.error(new DOMException('aborted', 'AbortError')); }, { once: true });
    }
  }));
}
const readText = async (...args) => (await threddsFetch(...args)).text();

test('THREDDS: el tiempo límite incluye la descarga del cuerpo', async () => {
  const m = mockFetch((url, { signal }) => slowBody({ signal }));
  try {
    await assert.rejects(within(readText('https://h/thredds/dodsC/a.dods', { timeoutMs: 30 })), err => err.kind === 'timeout' && err.details.attempts === 3);
  } finally { m.restore(); }
});

test('THREDDS: cancelar corta la descarga del cuerpo', async () => {
  let closed = 0;
  const m = mockFetch((url, { signal }) => slowBody({ signal, onClose: () => { closed += 1; } }));
  try {
    const c = new AbortController();
    const pending = readText('https://h/thredds/dodsC/a.dods', { signal: c.signal, timeoutMs: 5000 });
    setTimeout(() => c.abort(), 20);
    await assert.rejects(within(pending), { name: 'AbortError' });
    assert.equal(closed, 1);
    assert.equal(m.calls.length, 1, 'una cancelación no se reintenta');
  } finally { m.restore(); }
});

test('THREDDS: el límite de 3 cuenta las descargas hasta que terminan', async () => {
  let open = 0;
  let peak = 0;
  const m = mockFetch((url, { signal }) => slowBody({ signal, endsAfter: 10, onOpen: () => { open += 1; peak = Math.max(peak, open); }, onClose: () => { open -= 1; } }));
  try {
    const texts = await Promise.all(Array.from({ length: 8 }, (_, i) => readText(`https://h/thredds/dodsC/${i}.dods`)));
    assert.deepEqual(texts, Array(8).fill('x'));
    assert.equal(peak, 3);
  } finally { m.restore(); }
});

test('THREDDS: una conexión cortada a mitad del cuerpo se reintenta', async () => {
  let n = 0;
  const m = mockFetch(() => {
    n += 1;
    return n > 1 ? textResponse('ok') : new Response(new ReadableStream({ start(controller) { controller.error(new TypeError('network error')); } }));
  });
  try { assert.equal(await readText('https://h/thredds/dodsC/a.dods'), 'ok'); assert.equal(n, 2); } finally { m.restore(); }
});

test('Caché: si quien inició la carga cancela, quien esperaba recibe el dato', async () => {
  const load = (signal, value) => () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(value), 20);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
  });
  const c = new AbortController();
  const first = cached('test:shared', 60000, load(c.signal, 'primero'));
  const others = [cached('test:shared', 60000, load(null, 'segundo')), cached('test:shared', 60000, load(null, 'tercero'))];
  await tick(5);
  c.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.deepEqual((await Promise.all(others)).map(r => r.value), ['segundo', 'segundo'], 'una sola carga nueva, compartida');
});

test('Referencia climática: una década incompleta se usa pero no se guarda', async () => {
  let failing = true;
  const m = mockFetch(url => {
    if (url.includes('catalog')) return textResponse('', 404);
    const params = new URL(url).searchParams;
    const year = Number(params.get('time_start').slice(0, 4));
    if (failing && year > 2005) return textResponse('bad', 400);
    const name = params.get('var');
    return textResponse(`time,${name}\n${year}-01-01T12:00:00Z,${name === 'pr' ? 0.0001 : 300}\n`);
  });
  const signal = new AbortController().signal;
  const key = 'ecosim:absolute:9.600,-73.700|2005-2014';
  try {
    const partial = await absoluteBaseline({ lat: 9.6, lon: -73.7 }, { signal });
    assert.equal(partial.years, 1);
    assert.equal(await readCache(key, TTL.baseline), null);

    // A partial decade stored by an earlier version is asked for again.
    await writeCache(key, partial, Date.now(), TTL.baseline);
    failing = false;
    assert.equal((await absoluteBaseline({ lat: 9.6, lon: -73.7 }, { signal })).years, 10);

    const before = m.calls.length;
    assert.equal((await absoluteBaseline({ lat: 9.6, lon: -73.7 }, { signal })).years, 10);
    assert.equal(m.calls.length, before, 'la década completa sí queda guardada');
  } finally { m.restore(); }
});

test('Nominatim: consultas simultáneas separadas al menos 1 s; una cancelada no se envía', async () => {
  const times = [];
  const m = mockFetch(() => { times.push(Date.now()); return new Response(JSON.stringify({ address: { state: 'Cesar', country: 'Colombia' } })); });
  try {
    const c = new AbortController();
    const all = [reverseGeocode(1, 1), reverseGeocode(2, 2, c.signal), reverseGeocode(3, 3), reverseGeocode(4, 4)];
    c.abort();
    await assert.rejects(all[1], { name: 'AbortError' });
    await Promise.all([all[0], all[2], all[3]]);
    assert.equal(times.length, 3);
    times.slice(1).forEach((time, i) => assert.ok(time - times[i] >= 1000, `${time - times[i]} ms`));
  } finally { m.restore(); }
});

test('Referencia climática: «Reintentar» funciona sin señal de cancelación', async () => {
  const m = mockFetch(url => {
    if (url.includes('catalog')) return textResponse('', 404);
    const params = new URL(url).searchParams;
    const name = params.get('var');
    return textResponse(`time,${name}\n${params.get('time_start').slice(0, 10)}T12:00:00Z,${name === 'pr' ? 0.0001 : 300}\n`);
  });
  try {
    const region = { id: 'test-retry', kind: 'radius', center: { lat: 5, lon: -70 }, radiusKm: 10 };
    const next = await retryAbsolute(region, { point: { lat: 5, lon: -70 }, baseline: { absolute: null }, absoluteError: 'sin conexión', species: [] });
    assert.equal(next.baseline.absolute.years, 10);
    assert.equal(next.absoluteError, null);
  } finally { m.restore(); }
});

test('Referencia climática: solo descarga la temperatura; la serie del punto sigue pidiendo ambas', async () => {
  const m = mockFetch(url => {
    if (url.includes('catalog')) return textResponse('', 404);
    const params = new URL(url).searchParams;
    const name = params.get('var');
    return textResponse(`time,${name}\n${params.get('time_start').slice(0, 10)}T12:00:00Z,${name === 'pr' ? 0.0001 : 300}\n`);
  });
  const count = name => m.calls.filter(url => url.includes(`var=${name}&`)).length;
  const signal = new AbortController().signal;
  try {
    const baseline = await absoluteBaseline({ lat: 6, lon: -71 }, { signal });
    assert.deepEqual([count('tasmax'), count('pr')], [10, 0]);
    assert.ok(Math.abs(baseline.meanDailyMax - 26.85) < 1e-9);
    assert.ok(Math.abs(baseline.highestDailyMax - 26.85) < 1e-9);
    assert.equal(baseline.years, 10);

    await clearPointSeries(); // otherwise its temperature would be reused
    m.calls.length = 0;
    const series = await getNexGddpProjection({ latitude: 6, longitude: -71, scenario: 'ssp245', startYear: 2005, endYear: 2006, signal });
    assert.deepEqual([count('tasmax'), count('pr')], [2, 2]);
    assert.ok(Math.abs(series.summary.meanAnnualPrecipitation - 8.64) < 1e-9);
    assert.equal(series.summary.meanDailyMaximum, baseline.meanDailyMax);
  } finally { m.restore(); }
});

test('Resultados parciales: al detener se muestra el último, no el del último refresco', async () => {
  const shown = [];
  const partials = downloadJob.throttleLatest(value => shown.push(value), 40);
  [6, 7, 19].forEach(partials.push);
  assert.deepEqual(shown, [6], 'los siguientes esperan al refresco');
  partials.flush();
  assert.deepEqual(shown, [6, 19]);
  partials.flush();
  await tick(60);
  assert.deepEqual(shown, [6, 19], 'nada se muestra dos veces');

  partials.push(20);
  partials.push(21);
  await tick(60);
  assert.deepEqual(shown, [6, 19, 20, 21], 'sin detener, el último llega solo');

  partials.push(22);
  partials.cancel();
  await tick(60);
  assert.deepEqual(shown, [6, 19, 20, 21], 'cancelado: no se muestra');
});
