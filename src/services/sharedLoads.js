// One download for everyone who wants the same thing at the same time. The
// download is cancelled only when EVERY caller has cancelled; a caller that
// cancels stops waiting at once and does not affect the others.
const abortError = () => new DOMException('Solicitud cancelada', 'AbortError');

/** Returns `share(key, start, { signal, onJoin })`; `start(signal)` does the download. */
export function createSharedLoads() {
  const inflight = new Map(); // key -> { promise, controller, subscribers }

  return function share(key, start, { signal, onJoin } = {}) {
    if (signal?.aborted) return Promise.reject(abortError());
    let shared = inflight.get(key);
    const joined = Boolean(shared);
    if (joined) onJoin?.();
    else {
      const controller = new AbortController();
      shared = { controller, subscribers: 0, promise: null };
      shared.promise = start(controller.signal).finally(() => { if (inflight.get(key) === shared) inflight.delete(key); });
      shared.promise.catch(() => {}); // handled by each subscriber
      inflight.set(key, shared);
    }
    shared.subscribers += 1;
    return new Promise((resolve, reject) => {
      let settled = false;
      const leave = () => { settled = true; shared.subscribers -= 1; signal?.removeEventListener('abort', onAbort); };
      const onAbort = () => {
        if (settled) return;
        leave();
        if (shared.subscribers <= 0) { shared.controller.abort(); if (inflight.get(key) === shared) inflight.delete(key); }
        reject(abortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      shared.promise.then(
        value => { if (!settled) { leave(); resolve(value); } },
        error => {
          if (settled) return;
          leave();
          // Something the first caller had cancelled stopped the download, but
          // this caller still wants it: start again.
          if (joined && error?.name === 'AbortError') resolve(share(key, start, { signal, onJoin }));
          else reject(error);
        }
      );
    });
  };
}
