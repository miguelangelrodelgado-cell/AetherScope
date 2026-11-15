// View settings that must survive leaving a section and coming back (the
// sections unmount when the user switches module). Kept in memory for the
// page session only: nothing is written to the browser's storage, and a
// reload starts from the defaults again.
const store = new Map();

export function readSessionValue(key, initial) {
  return store.has(key) ? store.get(key) : (typeof initial === 'function' ? initial() : initial);
}

export function writeSessionValue(key, value) {
  store.set(key, value);
}

export function clearSessionValues(prefix = '') {
  for (const key of [...store.keys()]) if (key.startsWith(prefix)) store.delete(key);
}
