import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchNews, isStale, readNewsCache, writeNewsCache } from './newsClient.js';

/**
 * State of the news section. Stored news appear immediately; the server is
 * asked only when there is no copy, the copy is older than 30 minutes, or
 * the user presses «Actualizar».
 */
export default function useNews() {
  const [state, setState] = useState(() => {
    const cached = readNewsCache();
    return cached
      ? { status: 'ready', data: cached.data, savedAt: cached.savedAt, from: 'cache', error: null, refreshing: false }
      : { status: 'loading', data: null, savedAt: null, from: null, error: null, refreshing: false };
  });
  const controller = useRef(null);

  const load = useCallback(async ({ force = false } = {}) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState(prev => ({ ...prev, status: prev.data ? 'ready' : 'error', error: 'offline', refreshing: false }));
      return;
    }
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState(prev => ({ ...prev, status: prev.data ? 'ready' : 'loading', refreshing: true, error: null }));
    try {
      const { data, ok } = await fetchNews({ force, signal: current.signal });
      if (current.signal.aborted) return;
      if (ok && data.items.length) {
        const now = Date.now();
        writeNewsCache(data, { now });
        setState({ status: 'ready', data, savedAt: now, from: 'network', error: null, refreshing: false });
      } else {
        // Every source failed (or none returned recent items): keep what was stored.
        setState(prev => ({ ...prev, status: prev.data ? 'ready' : ok ? 'empty' : 'error', error: ok ? null : 'sources', failed: data, refreshing: false }));
      }
    } catch (error) {
      if (current.signal.aborted || error.name === 'AbortError') return;
      setState(prev => ({ ...prev, status: prev.data ? 'ready' : 'error', error: 'network', detail: error.message, refreshing: false }));
    }
  }, []);

  useEffect(() => {
    if (isStale(readNewsCache())) load();
    return () => controller.current?.abort();
  }, [load]);

  return { ...state, refresh: () => load({ force: true }) };
}
