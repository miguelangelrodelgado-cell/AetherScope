// Polite JSON client shared by the open data services: GBIF and iNaturalist
// (getJson, through src/biodiversity/http.js), NASA POWER and Open-Meteo
// (getServiceJson, with messages that name the service).
//  - a concurrency limit per host (GBIF answers HTTP 429 to bursts), with two
//    priorities: 'high' (what the user is reading: names, categories, lists)
//    and 'low' (photos, background preparation). Low-priority requests may
//    use only part of the slots, so a slow photo never blocks a name;
//  - a timeout per kind of request: 'light' (20 s) and 'heavy' (45 s, region
//    facets and record pages, measured at 4–40 s on real connections), or the
//    limit the caller asks for;
//  - retries with growing waits and jitter on 429 / 5xx / network errors,
//    honouring Retry-After; a timeout is retried at most once (a request that
//    timed out once usually times out again);
//  - identical requests in flight are shared, and the shared fetch is
//    cancelled only when EVERY caller has cancelled (before 0.24 the first
//    caller's cancellation also failed the others);
//  - counters for diagnostics and tests (requests, shared, retries, failures).
// No keys are used or needed.

export class SourceError extends Error {
  constructor(kind, message, { status = null, url = null, payload = null } = {}) {
    super(message);
    this.name = 'SourceError';
    this.kind = kind; // 'rate-limit' | 'server' | 'network' | 'timeout' | 'not-found' | 'bad-request' | 'invalid'
    this.status = status;
    this.url = url;
    this.payload = payload; // body of the error answer, only when asked for
  }
}

const HOST_LIMITS = { 'api.gbif.org': 4, 'api.inaturalist.org': 2, default: 3 };
// Share of the slots that low-priority requests may hold at once.
const LOW_LIMITS = { 'api.gbif.org': 2, 'api.inaturalist.org': 1, default: 2 };
const settings = {
  retryDelaysMs: [1500, 4000, 9000],
  timeoutMs: { light: 20000, heavy: 45000 },
  maxTimeoutRetries: 1,
  jitter: 0.2
};
/** Tests and tuning only. */
export function configureHttp(overrides) {
  const { timeoutMs, ...rest } = overrides;
  Object.assign(settings, rest);
  if (typeof timeoutMs === 'number') settings.timeoutMs = { light: timeoutMs, heavy: timeoutMs };
  else if (timeoutMs) settings.timeoutMs = { ...settings.timeoutMs, ...timeoutMs };
}

const stats = { requests: 0, shared: 0, retries: 0, failures: 0, succeeded: 0, byHost: {} };
/** Copy of the request counters (diagnostics and tests). */
export function httpStats() { return JSON.parse(JSON.stringify(stats)); }
export function resetHttpStats() { Object.assign(stats, { requests: 0, shared: 0, retries: 0, failures: 0, succeeded: 0, byHost: {} }); }
const count = (host, field) => { stats[field] += 1; const h = (stats.byHost[host] ??= { requests: 0, shared: 0, retries: 0, failures: 0, succeeded: 0 }); h[field] += 1; };

const slots = new Map(); // host -> { active, activeLow, high: [], low: [] }

function hostOf(url) {
  try { return new URL(url).host; } catch { return 'default'; }
}
const slotOf = host => {
  if (!slots.has(host)) slots.set(host, { active: 0, activeLow: 0, high: [], low: [] });
  return slots.get(host);
};
const abortError = () => new DOMException('Solicitud cancelada', 'AbortError');

function canStart(host, priority) {
  const s = slotOf(host);
  const limit = HOST_LIMITS[host] ?? HOST_LIMITS.default;
  if (s.active >= limit) return false;
  if (priority === 'low') return s.activeLow < (LOW_LIMITS[host] ?? LOW_LIMITS.default) && s.high.length === 0;
  return true;
}

function take(host, priority) {
  const s = slotOf(host);
  s.active += 1;
  if (priority === 'low') s.activeLow += 1;
}

function acquire(host, priority, signal) {
  if (signal?.aborted) return Promise.reject(abortError());
  if (canStart(host, priority)) { take(host, priority); return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const entry = { resolve, reject, priority };
    const queue = slotOf(host)[priority === 'low' ? 'low' : 'high'];
    queue.push(entry);
    signal?.addEventListener('abort', () => {
      const index = queue.indexOf(entry);
      if (index >= 0) { queue.splice(index, 1); reject(abortError()); }
    }, { once: true });
  });
}

function release(host, priority) {
  const s = slotOf(host);
  s.active = Math.max(0, s.active - 1);
  if (priority === 'low') s.activeLow = Math.max(0, s.activeLow - 1);
  // Waiting high-priority requests first, then low ones within their share.
  while (s.high.length && canStart(host, 'high')) { const next = s.high.shift(); take(host, 'high'); next.resolve(); }
  while (s.low.length && canStart(host, 'low')) { const next = s.low.shift(); take(host, 'low'); next.resolve(); }
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(abortError()); return; }
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(abortError()); }, { once: true });
});

async function attempt(url, signal, timeoutMs, errorBody) {
  // Cancelled while waiting for a slot: no request at all.
  if (signal?.aborted) throw abortError();
  const controller = new AbortController();
  const relay = () => controller.abort();
  signal?.addEventListener('abort', relay, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    // The explanation some services send with an error (null when it is not JSON).
    const payload = errorBody && !response.ok ? await response.json().catch(() => null) : null;
    if (controller.signal.aborted) throw abortError();
    if (response.status === 429) {
      const error = new SourceError('rate-limit', 'El servicio pidió esperar antes de más consultas (HTTP 429).', { status: 429, url });
      const seconds = Number(response.headers.get('retry-after'));
      error.retryAfterMs = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) * 1000 : 0;
      error.payload = payload;
      throw error;
    }
    if (response.status === 404) throw new SourceError('not-found', 'No encontrado (HTTP 404).', { status: 404, url, payload });
    if (response.status >= 500) throw new SourceError('server', `Error del servicio (HTTP ${response.status}).`, { status: response.status, url, payload });
    if (!response.ok) throw new SourceError('bad-request', `Solicitud rechazada (HTTP ${response.status}).`, { status: response.status, url, payload });
    try {
      return await response.json();
    } catch (error) {
      // Cut, cancelled or out of time while the body was arriving: not invalid data.
      if (!(error instanceof SyntaxError)) throw error;
      throw new SourceError('invalid', 'Respuesta no válida (no es JSON).', { url });
    }
  } catch (error) {
    if (error instanceof SourceError) throw error;
    if (signal?.aborted) throw abortError();
    if (controller.signal.aborted) throw new SourceError('timeout', `Sin respuesta en ${Math.round(timeoutMs / 1000)} s.`, { url });
    throw new SourceError('network', 'No se pudo conectar con el servicio.', { url });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}

const RETRYABLE = new Set(['rate-limit', 'server', 'network', 'timeout']);
const withJitter = ms => Math.round(ms * (1 + (Math.random() * 2 - 1) * settings.jitter));

async function run(url, signal, { priority, weight, timeoutMs: ownTimeoutMs, retries, errorBody }) {
  const host = hostOf(url);
  const timeoutMs = ownTimeoutMs ?? settings.timeoutMs[weight] ?? settings.timeoutMs.light;
  const maxRetries = Math.min(retries ?? Infinity, settings.retryDelaysMs.length);
  count(host, 'requests');
  await acquire(host, priority, signal);
  let timeouts = 0;
  try {
    for (let index = 0; ; index += 1) {
      try {
        const value = await attempt(url, signal, timeoutMs, errorBody);
        count(host, 'succeeded');
        return value;
      } catch (error) {
        if (error.kind === 'timeout') timeouts += 1;
        const exhausted = index >= maxRetries || (error.kind === 'timeout' && timeouts > settings.maxTimeoutRetries);
        if (error.name === 'AbortError' || !RETRYABLE.has(error.kind) || exhausted) {
          if (error.name !== 'AbortError') count(host, 'failures');
          throw error;
        }
        count(host, 'retries');
        const base = settings.retryDelaysMs[index] * (error.kind === 'rate-limit' ? 2 : 1);
        await sleep(Math.max(withJitter(base), error.retryAfterMs ?? 0), signal);
      }
    }
  } finally {
    release(host, priority);
  }
}

// Shared requests: one fetch per URL, cancelled when all its callers cancelled.
const inflight = new Map(); // url -> { promise, controller, subscribers }

/**
 * GET a JSON document. Options: `signal`, `priority` ('high' | 'low'),
 * `weight` ('light' | 'heavy'), or an explicit `timeoutMs`; `retries` to allow
 * fewer than usual; `errorBody` to keep the body of an error answer in
 * `error.payload`. Identical concurrent requests share one fetch.
 */
export function getJson(url, { signal, priority = 'high', weight = 'light', timeoutMs, retries, errorBody = false } = {}) {
  if (signal?.aborted) return Promise.reject(abortError());
  let shared = inflight.get(url);
  if (shared) count(hostOf(url), 'shared');
  else {
    const controller = new AbortController();
    shared = { controller, subscribers: 0, promise: null };
    shared.promise = run(url, controller.signal, { priority, weight, timeoutMs, retries, errorBody }).finally(() => { if (inflight.get(url) === shared) inflight.delete(url); });
    shared.promise.catch(() => {}); // handled by each subscriber
    inflight.set(url, shared);
  }
  shared.subscribers += 1;
  let settled = false;
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      if (settled) return;
      settled = true;
      shared.subscribers -= 1;
      if (shared.subscribers <= 0) { shared.controller.abort(); if (inflight.get(url) === shared) inflight.delete(url); }
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    shared.promise.then(
      value => { if (settled) return; settled = true; shared.subscribers -= 1; signal?.removeEventListener('abort', onAbort); resolve(value); },
      error => { if (settled) return; settled = true; shared.subscribers -= 1; signal?.removeEventListener('abort', onAbort); reject(error); }
    );
  });
}

/**
 * getJson for a service whose errors are shown to the user as they are:
 * the message names the `service`, or is the explanation the service itself
 * gave (`explain(payload)`). `timeoutMs` is the limit of each attempt.
 */
export async function getServiceJson(url, { service, explain, signal, timeoutMs, retries = 2 }) {
  try {
    return await getJson(url, { signal, timeoutMs, retries, errorBody: Boolean(explain) });
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    const message = error.kind === 'timeout' ? `${service} no respondió en ${Math.round(timeoutMs / 1000)} s.`
      : error.kind === 'network' ? `${service}: no se pudo establecer la conexión.`
        : error.kind === 'invalid' ? `${service} devolvió una respuesta no válida.`
          : (error.payload && explain?.(error.payload)) || `${service} respondió con HTTP ${error.status}.`;
    // A new error: the original may be shared with other callers.
    throw new SourceError(error.kind, message, error);
  }
}

/** Query string with repeated keys for arrays (GBIF style: taxonKey=1&taxonKey=2). */
export function queryString(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach(item => search.append(key, String(item)));
    else search.append(key, String(value));
  }
  return search.toString();
}
