// Real progress of a download task (0.24). Counts items — species, records,
// pages — as they move through the pipeline; it never estimates a percentage.
//
//   requested  items the task asked for (from the network or this browser)
//   received   answers received (from the network or from storage)
//   fromCache  of those received, how many came from this browser's storage
//   processed  answers turned into usable data (parsed, validated, assembled)
//   stored     results written to this browser's storage
//   failed     items that ended in an error
//   pending    requested items still without an answer (requested − received − failed)
//
// `subscribe(fn)` notifies at most every `throttleMs` (default 120 ms) so a
// fast cache replay does not re-render the interface hundreds of times.

export function createDownloadJob({ label = '', throttleMs = 120 } = {}) {
  const counters = { requested: 0, received: 0, fromCache: 0, processed: 0, stored: 0, failed: 0 };
  const errors = [];
  const listeners = new Set();
  let state = 'running'; // running | done | cancelled | error
  let timer = null;
  const startedAt = Date.now();
  let finishedAt = null;

  const snapshot = () => ({
    label, state, startedAt, finishedAt,
    ...counters,
    pending: Math.max(0, counters.requested - counters.received - counters.failed),
    errors: errors.slice(-5)
  });
  const emit = () => { timer = null; const s = snapshot(); listeners.forEach(fn => fn(s)); };
  const notify = (immediate = false) => {
    if (immediate || throttleMs <= 0) { if (timer) clearTimeout(timer); emit(); return; }
    if (!timer) timer = setTimeout(emit, throttleMs);
  };
  const add = (field, n = 1) => { counters[field] += n; notify(); };

  return {
    request: (n = 1) => add('requested', n),
    receive: (n = 1, { cached = false } = {}) => { counters.received += n; if (cached) counters.fromCache += n; notify(); },
    process: (n = 1) => add('processed', n),
    store: (n = 1) => add('stored', n),
    fail: (error, n = 1) => { counters.failed += n; if (error) errors.push(String(error?.message ?? error)); notify(); },
    finish: (final = 'done') => { if (state === 'running') { state = final; finishedAt = Date.now(); } notify(true); },
    snapshot,
    subscribe: fn => { listeners.add(fn); fn(snapshot()); return () => listeners.delete(fn); },
    get state() { return state; }
  };
}

/**
 * Shows the newest of a fast series of values, at most every `ms`.
 * `flush()` shows the one still waiting at once; `cancel()` drops it.
 */
export function throttleLatest(show, ms) {
  let last = 0;
  let timer = null;
  let waiting = false;
  let latest;
  const cancel = () => { clearTimeout(timer); waiting = false; };
  const flush = () => {
    if (!waiting) return;
    cancel();
    last = Date.now();
    show(latest);
  };
  const push = value => {
    cancel();
    latest = value;
    waiting = true;
    const rest = ms - (Date.now() - last);
    if (rest <= 0) flush(); else timer = setTimeout(flush, rest);
  };
  return { push, flush, cancel };
}

/**
 * Run `worker(item)` over `items` with at most `concurrency` at a time,
 * stopping when `signal` aborts. Results keep the order of `items`; a failed
 * item is `{ error }`. `onSettled(item, result, index)` runs as each finishes.
 */
export async function runPool(items, worker, { concurrency = 3, signal, onSettled } = {}) {
  const results = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      if (signal?.aborted) return;
      const index = next++;
      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        results[index] = { error };
      }
      onSettled?.(items[index], results[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, lane));
  if (signal?.aborted) throw new DOMException('Tarea cancelada', 'AbortError');
  return results;
}
