import { NEWS_SOURCES } from './sources.js';
import { NEWS_LIMITS, mergeItems, normalizeFeed } from './normalize.js';

export const NEWS_FORMAT_VERSION = 1;
const TIMEOUT_MS = 7000;
const MAX_BYTES = 4 * 1024 * 1024;
const USER_AGENT = 'AetherScope/0.20 (environmental news reader)';

async function fetchText(url, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_BYTES) throw new Error('respuesta demasiado grande');
    if (!/<(rss|feed|response|rdf:RDF)[\s>]/i.test(text)) throw new Error('la respuesta no es un canal XML');
    return text;
  } catch (error) {
    throw new Error(error.name === 'AbortError' ? `sin respuesta en ${timeoutMs / 1000} s` : error.message);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads every source in parallel; a source that fails does not stop the
 * others. Returns the merged items and the state of each source.
 */
export async function aggregateNews({ fetchImpl = globalThis.fetch, sources = NEWS_SOURCES, now = Date.now(), timeoutMs = TIMEOUT_MS, limits = NEWS_LIMITS } = {}) {
  const results = await Promise.allSettled(sources.map(async source => {
    const xml = await fetchText(source.url, fetchImpl, timeoutMs);
    return normalizeFeed(xml, source, { now, limits });
  }));
  const fetchedAt = new Date(now).toISOString();
  const states = sources.map((source, index) => {
    const result = results[index];
    const base = { id: source.id, name: source.name, kind: source.kind, lang: source.lang, homepage: source.homepage, feed: source.url, fetchedAt };
    return result.status === 'fulfilled'
      ? { ...base, status: 'ok', count: result.value.items.length, stats: result.value.stats }
      : { ...base, status: 'error', count: 0, error: String(result.reason?.message || result.reason) };
  });
  const items = mergeItems(results.filter(result => result.status === 'fulfilled').map(result => result.value.items), limits);
  return { version: NEWS_FORMAT_VERSION, generatedAt: fetchedAt, maxAgeDays: limits.maxAgeDays, sources: states, items };
}
