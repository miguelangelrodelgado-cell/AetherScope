import { useCallback, useState } from 'react';
import { readSessionValue, writeSessionValue } from './sessionStore.js';

/** useState whose value is remembered under `key` for the rest of the page session (sessionStore.js). */
export default function useSessionState(key, initial) {
  const [value, setValue] = useState(() => readSessionValue(key, initial));
  const update = useCallback(next => {
    setValue(previous => {
      const resolved = typeof next === 'function' ? next(previous) : next;
      writeSessionValue(key, resolved);
      return resolved;
    });
  }, [key]);
  return [value, update];
}
