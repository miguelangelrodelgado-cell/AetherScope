// Test helpers: a scripted fetch replacement. These tests exercise data
// processing with SIMULATED responses; they do not contact any real service.
export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
export function textResponse(body, status = 200) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });
}
import { configureThredds, resetThreddsBreaker } from '../src/services/threddsRequest.js';
import { configureHttp } from '../src/services/request.js';
import { clearClimateSeries } from '../src/services/climateCopies.js';
import { clearPointSeries } from '../src/services/pointSeriesCache.js';

// Fast retries and a short breaker in tests; every mock starts with a clean breaker.
configureThredds({ retryDelaysMs: [5, 10], cooldownMs: 200 });
configureHttp({ retryDelaysMs: [5, 10, 20], jitter: 0 });

export function mockFetch(handler) {
  resetThreddsBreaker();
  clearClimateSeries(); clearPointSeries(); // copies from one test must not answer another
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    calls.push(String(url));
    if (options.signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
    return handler(String(url), options);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}
