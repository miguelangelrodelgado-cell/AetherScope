// Browser side of «Noticias ambientales»: one request to /api/news, kept in
// the browser so the section opens at once, works offline with what was
// stored, and does not ask the server again on every visit.

const STORAGE_KEY = 'geoclimate:news:v1';
export const NEWS_TTL_MS = 30 * 60 * 1000;     // older copies are refreshed in the background
export const NEWS_KEEP_MS = 30 * 24 * 3600 * 1000; // older than this it is no longer news: deleted
const REFRESH_BUCKET_MS = 10 * 60 * 1000;       // «Actualizar»: at most one fresh read per 10 min

function storageOf(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function readNewsCache(storage) {
  try {
    const raw = storageOf(storage)?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    return cached?.data?.version === 1 && Array.isArray(cached.data.items) ? cached : null;
  } catch {
    return null;
  }
}

export function writeNewsCache(data, { storage, now = Date.now() } = {}) {
  try { storageOf(storage)?.setItem(STORAGE_KEY, JSON.stringify({ savedAt: now, data })); } catch { /* full or private mode: not stored */ }
}

/** Number of news items stored in this browser. */
export const countNews = storage => readNewsCache(storage)?.data.items.length ?? 0;

/** Forget the stored news. */
export function clearNews(storage) {
  try { storageOf(storage)?.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
}

/** Delete the stored news once they are too old. Returns how many copies were deleted (0 or 1). */
export function pruneNews(now = Date.now(), storage) {
  const cached = readNewsCache(storage);
  if (!cached || now - cached.savedAt <= NEWS_KEEP_MS) return 0;
  clearNews(storage);
  return 1;
}

export const isStale = (cached, now = Date.now()) => !cached || now - cached.savedAt > NEWS_TTL_MS;

/**
 * Reads /api/news. `force` asks for a copy no older than ~10 minutes (the
 * URL changes every 10 minutes, so the CDN cannot answer with an older one).
 */
export async function fetchNews({ force = false, fetchImpl = globalThis.fetch, now = Date.now(), signal } = {}) {
  const url = force ? `/api/news?fresh=${Math.floor(now / REFRESH_BUCKET_MS)}` : '/api/news';
  const response = await fetchImpl(url, { signal, headers: { Accept: 'application/json' } });
  let data = null;
  try { data = await response.json(); } catch { /* not JSON */ }
  if (!data || data.version !== 1 || !Array.isArray(data.items)) {
    throw new Error(response.ok ? 'Respuesta de noticias no válida.' : `El servicio de noticias respondió con HTTP ${response.status}.`);
  }
  // 502 with per-source errors: every source failed; keep the details.
  return { data, ok: response.ok };
}
