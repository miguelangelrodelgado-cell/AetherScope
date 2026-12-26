// Minimal in-memory IndexedDB (only what src/services uses). Import it BEFORE
// the modules under test: `import { dump, seed } from './fakeIndexedDb.js'`.
const databases = new Map(); // name -> Map(store -> Map(key -> value))

const answer = (request, run) => { queueMicrotask(() => { request.result = run(); request.onsuccess?.({ target: request }); }); return request; };

function objectStore(rows) {
  return {
    get: key => answer({}, () => structuredClone(rows.get(key))),
    put: (value, key) => { const copy = structuredClone(value); return answer({}, () => { rows.set(key, copy); return key; }); },
    delete: key => answer({}, () => { rows.delete(key); }),
    clear: () => answer({}, () => { rows.clear(); }),
    count: () => answer({}, () => rows.size),
    openCursor() {
      const request = {};
      const keys = [...rows.keys()];
      const step = () => answer(request, () => {
        const key = keys.shift();
        return key === undefined ? null : { key, value: structuredClone(rows.get(key)), delete: () => rows.delete(key), continue: step };
      });
      return step();
    }
  };
}

globalThis.indexedDB = {
  open(name) {
    const request = {};
    queueMicrotask(() => {
      const isNew = !databases.has(name);
      if (isNew) databases.set(name, new Map());
      const stores = databases.get(name);
      request.result = {
        objectStoreNames: { contains: store => stores.has(store) },
        createObjectStore: store => { stores.set(store, new Map()); },
        transaction: store => ({ objectStore: () => objectStore(stores.get(store)) })
      };
      if (isNew) request.onupgradeneeded?.({ target: request });
      request.onsuccess?.({ target: request });
    });
    return request;
  }
};

/** Rows of one store, as saved. */
export const dump = (name, store) => databases.get(name)?.get(store) ?? new Map();
/** Put a row as an earlier version (or an earlier date) would have left it. */
export function seed(name, store, key, value) {
  if (!databases.has(name)) databases.set(name, new Map());
  if (!databases.get(name).has(store)) databases.get(name).set(store, new Map());
  databases.get(name).get(store).set(key, value);
}
