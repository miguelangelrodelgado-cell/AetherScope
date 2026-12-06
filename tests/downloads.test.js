import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getJson, configureHttp, httpStats, resetHttpStats } from '../src/biodiversity/http.js';
import { cached, writeCache, readStale } from '../src/biodiversity/store.js';
import { createDownloadJob, runPool } from '../src/services/downloadJob.js';
import { configureThredds } from '../src/services/threddsRequest.js';

const json = body => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const tick = ms => new Promise(resolve => setTimeout(resolve, ms));
configureHttp({ retryDelaysMs: [5, 10, 20], jitter: 0 });

test('download job: real counters, pending = requested − received − failed', async () => {
  const job = createDownloadJob({ throttleMs: 0 });
  const seen = [];
  job.subscribe(s => seen.push(s));
  job.request(5);
  job.receive(2, { cached: true });
  job.receive(1);
  job.process(3);
  job.store(1);
  job.fail(new Error('HTTP 500'));
  const s = job.snapshot();
  assert.deepEqual([s.requested, s.received, s.fromCache, s.processed, s.stored, s.failed, s.pending], [5, 3, 2, 3, 1, 1, 1]);
  assert.equal(s.errors[0], 'HTTP 500');
  job.finish();
  assert.equal(job.snapshot().state, 'done');
  assert.ok(seen.length > 3, 'subscribers are notified');
});

test('runPool keeps order, isolates failures and respects the concurrency limit', async () => {
  let active = 0;
  let peak = 0;
  const results = await runPool([1, 2, 3, 4, 5, 6], async n => {
    active += 1; peak = Math.max(peak, active);
    await tick(5);
    active -= 1;
    if (n === 4) throw new Error('fallo');
    return n * 10;
  }, { concurrency: 2 });
  assert.equal(peak, 2);
  assert.deepEqual(results.map(r => r.error ? 'error' : r), [10, 20, 30, 'error', 50, 60]);
});

test('runPool stops on cancellation', async () => {
  const controller = new AbortController();
  const done = [];
  const promise = runPool([1, 2, 3, 4, 5], async n => { await tick(10); done.push(n); if (n === 2) controller.abort(); }, { concurrency: 1, signal: controller.signal });
  await assert.rejects(promise, { name: 'AbortError' });
  assert.ok(done.length <= 3);
});

test('identical requests share one fetch; one caller cancelling does not fail the others', async () => {
  resetHttpStats();
  let calls = 0;
  globalThis.fetch = async (url, { signal } = {}) => {
    calls += 1;
    await new Promise((resolve, reject) => { const timer = setTimeout(resolve, 30); signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')); }); });
    return json({ ok: url });
  };
  const a = new AbortController();
  const first = getJson('https://api.gbif.org/v1/species/1', { signal: a.signal });
  const second = getJson('https://api.gbif.org/v1/species/1');
  a.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.deepEqual(await second, { ok: 'https://api.gbif.org/v1/species/1' });
  assert.equal(calls, 1, 'one network request for both callers');
  assert.equal(httpStats().shared, 1);
});

test('the shared fetch is cancelled when every caller cancelled', async () => {
  let aborted = false;
  let called = 0;
  globalThis.fetch = async (url, { signal } = {}) => { called += 1; return new Promise((resolve, reject) => {
    signal?.addEventListener('abort', () => { aborted = true; reject(new DOMException('aborted', 'AbortError')); });
  }); };
  const a = new AbortController();
  const b = new AbortController();
  const one = getJson('https://api.gbif.org/v1/species/2', { signal: a.signal });
  const two = getJson('https://api.gbif.org/v1/species/2', { signal: b.signal });
  a.abort(); b.abort();
  await assert.rejects(one, { name: 'AbortError' });
  await assert.rejects(two, { name: 'AbortError' });
  await tick(5);
  // Either the fetch never started (cancelled while queued) or it was aborted: never left hanging.
  assert.ok(called === 0 || aborted, `called ${called}, aborted ${aborted}`);
  // Started case: cancel after the fetch is under way.
  const c = new AbortController();
  const three = getJson('https://api.gbif.org/v1/species/4', { signal: c.signal });
  await tick(5);
  c.abort();
  await assert.rejects(three, { name: 'AbortError' });
  await tick(5);
  assert.equal(aborted, true);
});

test('low-priority requests never take all the slots of a host', async () => {
  const started = [];
  const release = [];
  globalThis.fetch = async url => { started.push(url); await new Promise(resolve => release.push(resolve)); return json({}); };
  const low = [1, 2, 3, 4].map(n => getJson(`https://api.gbif.org/v1/occurrence/search?photo=${n}`, { priority: 'low' }));
  await tick(5);
  assert.equal(started.length, 2, 'GBIF: at most 2 low-priority requests at once');
  const high = getJson('https://api.gbif.org/v1/species/3');
  await tick(5);
  assert.ok(started.some(u => u.endsWith('/species/3')), 'a name request starts while photos wait');
  release.splice(0).forEach(r => r());
  await tick(5);
  release.splice(0).forEach(r => r());
  await tick(5);
  release.splice(0).forEach(r => r());
  await Promise.all([...low, high]);
});

test('a timeout is retried once, not three times', async () => {
  configureHttp({ timeoutMs: { light: 20, heavy: 20 } });
  let calls = 0;
  globalThis.fetch = async (url, { signal } = {}) => { calls += 1; return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))); };
  await assert.rejects(getJson('https://api.gbif.org/v1/slow'), { kind: 'timeout' });
  assert.equal(calls, 2);
  configureHttp({ timeoutMs: { light: 20000, heavy: 45000 } });
});

test('an expired entry is used, marked stale, when the source cannot be reached', async () => {
  const day = 24 * 3600 * 1000;
  await writeCache('test:stale', { names: ['Zorro perruno'] }, Date.now() - 40 * day, 30 * day);
  const result = await cached('test:stale', 30 * day, async () => { const e = new Error('sin red'); e.kind = 'network'; throw e; });
  assert.equal(result.stale, true);
  assert.deepEqual(result.value, { names: ['Zorro perruno'] });
  // A real «not found» is not hidden behind an old copy.
  await assert.rejects(cached('test:stale', 30 * day, async () => { const e = new Error('404'); e.kind = 'not-found'; throw e; }), { kind: 'not-found' });
  // Past the grace period the copy is no longer offered.
  await writeCache('test:old', 1, Date.now() - 100 * day, 30 * day);
  assert.equal(await readStale('test:old', 30 * day), null);
});

// ---- Ecological lab: interrupted preparation resumes without repeating work ----
const ROOT = new URL('../public/', import.meta.url);
const SPECIES = Array.from({ length: 8 }, (_, i) => ({ key: 7000 + i, count: 100 - i }));
function labFetch(requests, { abortAfter = null, controller = null } = {}) {
  let speciesDone = 0;
  return async (url, { signal } = {}) => {
    const href = String(url);
    if (href.startsWith('/data/')) return new Response(readFileSync(new URL(href.slice(1), ROOT)), { status: 200 });
    if (href.includes('ds.nccs.nasa.gov')) throw new TypeError('Failed to fetch');
    requests.push(href);
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const u = new URL(href);
    if (u.pathname.endsWith('/occurrence/search') && u.searchParams.get('facet') === 'speciesKey') {
      return json({ count: 900, facets: [{ field: 'SPECIES_KEY', counts: SPECIES.map(s => ({ name: String(s.key), count: s.count })) }] });
    }
    if (u.pathname.endsWith('/occurrence/search') && u.searchParams.get('hasCoordinate') === 'true') {
      const k = Number(u.searchParams.get('taxonKey'));
      const results = Array.from({ length: 40 }, (_, i) => ({ decimalLatitude: 9 + Math.sin(i + k) * 3, decimalLongitude: -74 + Math.cos(i * 2 + k) * 4 }));
      return json({ count: 40, endOfRecords: true, results });
    }
    const m = u.pathname.match(/\/species\/(\d+)(\/vernacularNames)?$/);
    if (m && m[2]) return json({ results: [{ language: 'spa', vernacularName: `Especie ${m[1]}` }] });
    if (m) {
      speciesDone += 1;
      if (abortAfter && speciesDone === abortAfter) controller.abort();
      return json({ key: Number(m[1]), canonicalName: `Testus ${m[1]}`, scientificName: `Testus ${m[1]}`, rank: 'SPECIES', taxonomicStatus: 'ACCEPTED', kingdomKey: 1, classKey: 212 });
    }
    return json({});
  };
}

test('lab preparation: interrupted, shows partial results, resumes only the missing species', async () => {
  configureThredds({ retryDelaysMs: [], cooldownMs: 0 });
  const { prepareRegion, peekPartial, peekPrepared } = await import('../src/ecosim/prepare.js');
  const region = { id: 'test-radius', kind: 'radius', country: 'CO', center: { lat: 9.62, lon: -73.6 }, radiusKm: 10, name: 'Prueba', ecosystems: [] };

  // First run: cancelled while preparing.
  const first = [];
  const controller = new AbortController();
  globalThis.fetch = labFetch(first, { abortAfter: 4, controller });
  const partials = [];
  await assert.rejects(prepareRegion(region, { maxSpecies: 8, signal: controller.signal, onPartial: p => partials.push(p.progress.done) }), { name: 'AbortError' });
  const partial = await peekPartial(region, { maxSpecies: 8 });
  assert.ok(partial, 'what was prepared survives the interruption');
  assert.equal(partial.complete, false);
  assert.ok(partial.progress.done >= 1 && partial.progress.done < 8, `partial: ${partial.progress.done} of 8`);
  assert.equal(await peekPrepared(region, { maxSpecies: 8 }), null, 'not marked complete');
  const doneBefore = new Set(partial.species.map(s => s.key));

  // Second run: resumes.
  const second = [];
  globalThis.fetch = labFetch(second);
  const job = createDownloadJob({ throttleMs: 0 });
  const result = await prepareRegion(region, { maxSpecies: 8, job });
  assert.equal(result.complete, true);
  assert.equal(result.species.length, 8);
  assert.ok(!second.some(u => u.includes('facet=speciesKey')), 'the species list is not asked again');
  for (const key of doneBefore) assert.ok(!second.some(u => u.endsWith(`/species/${key}`)), `species ${key} is not prepared twice`);
  const s = job.snapshot();
  assert.equal(s.requested, 8);
  assert.equal(s.fromCache, doneBefore.size);
  assert.equal(s.stored, 8 - doneBefore.size);
  assert.equal(s.pending, 0);
  assert.ok(result.absoluteError, 'NASA unreachable is reported, not invented');

  // Third visit: complete result from this browser, no request at all.
  const third = [];
  globalThis.fetch = labFetch(third);
  const again = await prepareRegion(region, { maxSpecies: 8 });
  assert.equal(again.fromCache, true);
  assert.equal(third.length, 0);
});

test('lab / impact preparation: species of the zone with documented thermal traits are included beyond the top N', async () => {
  const { prepareRegion } = await import('../src/ecosim/prepare.js');
  const region = { id: 'test-traits', kind: 'radius', country: 'CO', center: { lat: 9.62, lon: -73.6 }, radiusKm: 10, name: 'Prueba', ecosystems: [] };
  const requests = [];
  const base = labFetch(requests);
  // Rhinella marina (GlobTherm) ranked far below the top 3.
  globalThis.fetch = async (url, options) => {
    const u = String(url);
    if (u.includes('facet=speciesKey')) return json({ count: 900, facets: [{ field: 'SPECIES_KEY', counts: [...SPECIES.slice(0, 5).map(s => ({ name: String(s.key), count: s.count })), { name: '5216933', count: 1 }] }] });
    return base(url, options);
  };
  const result = await prepareRegion(region, { maxSpecies: 3 });
  assert.equal(result.species.length, 4, 'top 3 + the species with thermal traits');
  const toad = result.species.find(s => s.key === 5216933);
  assert.equal(toad.includedFor, 'thermal-traits');
  assert.equal(toad.evidence.thermalLimit.ctmax, 41.8);
  assert.ok(!result.species.some(s => s.key === SPECIES[3].key), 'other species beyond the top N are not added');
});
