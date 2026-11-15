import test from 'node:test';
import assert from 'node:assert/strict';
import { threddsFetch, encodeConstraint, resetThreddsBreaker, threddsAvailability } from '../src/services/threddsRequest.js';
import { mockFetch, textResponse } from './helpers.js';

test('Diagnóstico: codificación de restricciones para Tomcat', () => {
  assert.equal(encodeConstraint('tasmax[0:1:364][20:40:599]'), 'tasmax%5B0:1:364%5D%5B20:40:599%5D');
  assert.equal(encodeConstraint('a{b}|c'), 'a%7Bb%7D%7Cc');
});

test('Diagnóstico: distingue 400, 404, 413, 5xx y red', async () => {
  const cases = [[400, 'bad-request', /mal construida/], [404, 'not-found', /no encontrado/], [413, 'too-large', /demasiado grande/], [503, 'server', /HTTP 503/]];
  for (const [status, kind, pattern] of cases) {
    const m = mockFetch(() => textResponse('<html><body><h1>HTTP Status ' + status + '</h1>Invalid character found in the request target</body></html>', status));
    try {
      await assert.rejects(threddsFetch('https://x/thredds/dodsC/a.nc.dods?b', { label: 'Prueba' }), err => err.kind === kind && pattern.test(err.message) && err.details.status === status && /Invalid character/.test(err.message));
    } finally { m.restore(); }
  }
  const m = mockFetch(() => { throw new TypeError('Failed to fetch'); });
  try {
    await assert.rejects(threddsFetch('https://x/y', { label: 'Prueba' }), err => err.kind === 'network' && /no se pudo establecer la conexión/.test(err.message) && /no significa que NASA no tenga datos/.test(err.message) && /URL: https:\/\/x\/y/.test(err.message));
  } finally { m.restore(); }
});

test('Diagnóstico: tiempo de espera y cancelación del usuario', async () => {
  const slow = mockFetch((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))));
  try {
    await assert.rejects(threddsFetch('https://x/slow', { timeoutMs: 30 }), err => err.kind === 'timeout' && err.details.attempts === 3);
    resetThreddsBreaker();
    const c = new AbortController();
    const p = threddsFetch('https://x/slow', { signal: c.signal, timeoutMs: 5000 });
    c.abort();
    await assert.rejects(p, { name: 'AbortError' });
  } finally { slow.restore(); }
});

test('Reintentos: 400 y 404 no se reintentan; red y 5xx sí (3 intentos)', async () => {
  for (const [status, expected] of [[400, 1], [404, 1], [503, 3]]) {
    const m = mockFetch(() => textResponse('x', status));
    try { await assert.rejects(threddsFetch('https://h/thredds/dodsC/f.nc.dds')); assert.equal(m.calls.length, expected, `HTTP ${status}`); } finally { m.restore(); }
  }
  const m = mockFetch(() => { throw new TypeError('Failed to fetch'); });
  try { await assert.rejects(threddsFetch('https://h/thredds/dodsC/f.nc.dds')); assert.equal(m.calls.length, 3); } finally { m.restore(); }
});

test('Reintentos: una falla transitoria seguida de éxito devuelve la respuesta', async () => {
  let n = 0;
  const m = mockFetch(() => (++n < 2 ? textResponse('busy', 503) : textResponse('ok')));
  try { const r = await threddsFetch('https://h/thredds/ncss/grid/f.nc?x=1'); assert.equal(await r.text(), 'ok'); assert.equal(m.calls.length, 2); } finally { m.restore(); }
});

test('Cortacircuitos: sin conexión, el servicio deja de recibir solicitudes; otros servicios siguen', async () => {
  const m = mockFetch((url) => { if (url.includes('/dodsC/')) throw new TypeError('Failed to fetch'); return textResponse('ok'); });
  try {
    await assert.rejects(threddsFetch('https://h/thredds/dodsC/a.nc.dds'), { kind: 'network' });
    assert.equal(threddsAvailability('dodsC').reachable, false);
    const before = m.calls.length;
    await assert.rejects(threddsFetch('https://h/thredds/dodsC/b.nc.dds'), err => err.kind === 'unreachable' && /no se envió la solicitud/.test(err.message));
    assert.equal(m.calls.length, before, 'ninguna solicitud nueva mientras está abierto');
    const ok = await threddsFetch('https://h/thredds/ncss/grid/a.nc?x=1');
    assert.equal(ok.status, 200, 'NCSS no queda bloqueado por la caída de OPeNDAP');
    await new Promise(r => setTimeout(r, 220));
    assert.equal(threddsAvailability('dodsC').reachable, true, 'se reabre tras el periodo de espera');
  } finally { m.restore(); }
});

test('Límite compartido: nunca más de 3 solicitudes simultáneas a THREDDS', async () => {
  let activeNow = 0, peak = 0;
  const m = mockFetch(async () => { activeNow++; peak = Math.max(peak, activeNow); await new Promise(r => setTimeout(r, 5)); activeNow--; return textResponse('ok'); });
  try {
    await Promise.all(Array.from({ length: 10 }, (_, i) => threddsFetch(`https://h/thredds/ncss/grid/f${i}.nc?x=1`)));
    assert.ok(peak <= 3, `pico ${peak}`);
  } finally { m.restore(); }
});
