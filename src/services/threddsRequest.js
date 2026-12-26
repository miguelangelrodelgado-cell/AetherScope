// Access layer for NASA THREDDS (ds.nccs.nasa.gov). It never changes a
// request; it adds what the browser does not give us:
//  - a diagnosis of each failure (400, 404, 413, 5xx, network, timeout,
//    invalid response) instead of a bare "Failed to fetch";
//  - limited retries with progressive waits, only for transient failures;
//  - one shared limit of simultaneous requests for the whole app;
//  - a circuit breaker: when the server cannot be reached, stop sending
//    requests for a while instead of firing dozens of them into the void.

export class ThreddsRequestError extends Error {
  constructor(kind, message, details = {}) {
    super(message);
    this.name = 'ThreddsRequestError';
    // network | timeout | unreachable | bad-request | not-found | too-large | server | http | invalid
    this.kind = kind;
    this.details = details; // { url, status, elapsedSeconds, attempts, bodySnippet }
  }
  get connectivity() { return ['network', 'timeout', 'unreachable'].includes(this.kind); }
}

export const isConnectivityError = error => error instanceof ThreddsRequestError && error.connectivity;

const settings = {
  maxConcurrent: 3,
  retryDelaysMs: [2000, 6000], // 2 retries: after 2 s and after 6 s
  cooldownMs: 90000            // breaker stays open 90 s after the server is found unreachable
};
/** For tests and tuning only. */
export function configureThredds(overrides) { Object.assign(settings, overrides); }

// One breaker per THREDDS service (catalog, dodsC, ncss, fileServer): a
// failure that looks like a network error can come from one service only
// (for example a CORS block), so it must not silence the others.
const breakers = new Map();
export function serviceOf(url) {
  return String(url).match(/\/thredds\/([^/]+)\//)?.[1] ?? 'thredds';
}
export function threddsAvailability(service = 'thredds') {
  const breaker = breakers.get(service);
  return breaker && breaker.openUntil > Date.now()
    ? { reachable: false, retryAt: new Date(breaker.openUntil), reason: breaker.reason }
    : { reachable: true };
}
export function resetThreddsBreaker() { breakers.clear(); }

// Shared concurrency limit.
let active = 0;
const queue = [];
function acquire(signal) {
  if (active < settings.maxConcurrent) { active += 1; return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const entry = { resolve, reject };
    queue.push(entry);
    signal?.addEventListener('abort', () => {
      const index = queue.indexOf(entry);
      if (index >= 0) { queue.splice(index, 1); reject(new DOMException('Solicitud cancelada', 'AbortError')); }
    }, { once: true });
  });
}
function release() {
  const next = queue.shift();
  if (next) next.resolve(); else active = Math.max(0, active - 1);
}

const KIND_TEXT = {
  'bad-request': 'solicitud rechazada por mal construida (HTTP 400)',
  'not-found': 'archivo no encontrado (HTTP 404)',
  'too-large': 'solicitud demasiado grande (HTTP 413)',
  server: 'error del servidor',
  http: 'respuesta HTTP inesperada'
};

/** Percent-encodes the characters Tomcat rejects in query strings ([ ] { } | etc.). */
export function encodeConstraint(constraint) {
  return String(constraint).replace(/[[\]{}|\\^`<> ]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

function shortUrl(url) {
  const text = String(url);
  return text.length > 160 ? `${text.slice(0, 110)}…${text.slice(-45)}` : text;
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Solicitud cancelada', 'AbortError')); }, { once: true });
  });
}

async function attempt(url, { signal, label, timeoutMs, headers }) {
  // Cancelled while waiting for a slot (0.24): do not start the download. The
  // listener below would never fire for a signal that is already aborted.
  if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
  const started = Date.now();
  const elapsed = () => Math.round((Date.now() - started) / 100) / 10;
  const timeout = timeoutMs ? new AbortController() : null;
  const timer = timeout ? setTimeout(() => timeout.abort(), timeoutMs) : null;
  const relay = () => timeout?.abort();
  signal?.addEventListener('abort', relay, { once: true });
  let response;
  let body;
  try {
    response = await fetch(url, { signal: timeout ? timeout.signal : signal, headers });
    // fetch() resolves with the headers. The body is read here so that the time
    // limit, the cancellation, the retries and the shared limit cover it too.
    body = response.ok ? await response.arrayBuffer() : await response.text().catch(() => '');
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
    if (timeout?.signal.aborted) {
      throw new ThreddsRequestError('timeout', `${label}: sin respuesta en ${Math.round(timeoutMs / 1000)} s.`, { url, elapsedSeconds: elapsed() });
    }
    if (error.name === 'AbortError') throw error;
    // The browser hides the cause. In the console, ERR_CONNECTION_TIMED_OUT or
    // ERR_CONNECTION_REFUSED mean no connection; "blocked by CORS policy" means CORS.
    throw new ThreddsRequestError('network', `${label}: no se pudo establecer la conexión con NASA THREDDS (${elapsed()} s).`, { url, elapsedSeconds: elapsed() });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
  if (response.ok) return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  const bodySnippet = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
  const status = response.status;
  const kind = status === 400 ? 'bad-request' : status === 404 ? 'not-found' : status === 413 ? 'too-large' : status >= 500 ? 'server' : 'http';
  throw new ThreddsRequestError(
    kind,
    `${label}: ${KIND_TEXT[kind]}${kind === 'server' || kind === 'http' ? ` (HTTP ${status})` : ''}.${bodySnippet ? ` Respuesta: ${bodySnippet}` : ''}`,
    { url, status, elapsedSeconds: elapsed(), bodySnippet }
  );
}

const isTransient = error => ['network', 'timeout', 'server'].includes(error.kind) || error.details?.status === 429;

/**
 * fetch() for THREDDS with diagnosis, limited retries, a shared concurrency
 * limit and a circuit breaker. `label` names the request in messages. The
 * response is returned once its body has been received completely.
 */
export async function threddsFetch(url, { signal, label = 'NASA THREDDS', timeoutMs = 0, headers } = {}) {
  const service = serviceOf(url);
  const availability = threddsAvailability(service);
  if (!availability.reachable) {
    const time = availability.retryAt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    throw new ThreddsRequestError('unreachable',
      `${label}: no se envió la solicitud porque NASA THREDDS no respondió hace un momento (${availability.reason}). Se volverá a intentar a partir de las ${time}. Esto no significa que NASA no tenga datos.`,
      { url, attempts: 0 });
  }
  let lastError = null;
  let made = 0;
  const attempts = settings.retryDelaysMs.length + 1;
  for (let index = 0; index < attempts; index += 1) {
    if (index > 0) await wait(settings.retryDelaysMs[index - 1], signal);
    await acquire(signal);
    made += 1;
    try {
      const response = await attempt(url, { signal, label, timeoutMs, headers });
      breakers.delete(service);
      return response;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      lastError = error;
      if (!isTransient(error)) break;
      // Do not keep retrying a request another one has already found unreachable.
      if (!threddsAvailability(service).reachable) break;
    } finally {
      release();
    }
  }
  lastError.details.attempts = made;
  if (lastError.connectivity) {
    breakers.set(service, {
      openUntil: Date.now() + settings.cooldownMs,
      reason: lastError.kind === 'timeout' ? 'tiempo de espera agotado' : 'conexión no establecida'
    });
    lastError.message = `${lastError.message} Intentos: ${made}. Esto no significa que NASA no tenga datos. URL: ${shortUrl(url)}`;
  } else {
    lastError.message = `${lastError.message} URL: ${shortUrl(url)}`;
  }
  throw lastError;
}
