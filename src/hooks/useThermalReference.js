import { useEffect, useRef, useState } from 'react';
import { getAnnualField } from '../services/annualFieldCache.js';
import { isConnectivityError } from '../services/threddsRequest.js';
import { REFERENCE_PERIOD, yearsOf } from '../science/changeEvaluation.js';

const WORKERS = 3;

/**
 * The 1981–2010 tasmax annual fields needed for the thermal anomaly in
 * "Valores del año". They are the same records as the change evaluation's
 * reference (shared annual cache), so they are usually already stored.
 *   allowFetch false → stored data and precomputed datasets only
 *   allowFetch true  → missing years are downloaded from NASA THREDDS
 */
export default function useThermalReference({ stride, enabled, allowFetch }) {
  const [state, setState] = useState({ status: 'idle' });
  const catalogCache = useRef(new Map());
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!enabled) { setState({ status: 'idle' }); return undefined; }
    const controller = new AbortController();
    const { signal } = controller;
    const years = yearsOf(REFERENCE_PERIOD);
    const fields = new Map();
    (async () => {
      setState({ status: 'checking', done: 0, total: years.length });
      const pending = [];
      for (const year of years) {
        const field = await getAnnualField({ variable: 'tasmax', year, scenario: 'ssp245', stride, cacheOnly: true });
        if (signal.aborted) return;
        if (field) fields.set(year, field.cells);
        // Expired years are renewed only if the user allowed downloads.
        if (!field || (field.expired && allowFetch)) pending.push(year);
      }
      if (!pending.length) { setState({ status: 'ready', fields, total: years.length, done: years.length }); return; }
      if (!allowFetch) { setState({ status: 'needs-download', pending: pending.length, total: years.length, done: fields.size }); return; }
      let done = years.length - pending.length;
      let stop = null;
      const queue = [...pending];
      setState({ status: 'loading', done, total: years.length });
      const worker = async () => {
        while (queue.length && !stop && !signal.aborted) {
          const year = queue.shift();
          try {
            const field = await getAnnualField({ variable: 'tasmax', year, scenario: 'ssp245', stride, signal, catalogCache: catalogCache.current });
            fields.set(year, field.cells);
          } catch (error) {
            if (signal.aborted || error.name === 'AbortError') return;
            if (isConnectivityError(error)) { stop = error; return; }
            fields.delete(year);
          }
          done += 1;
          if (!signal.aborted) setState({ status: 'loading', done, total: years.length });
        }
      };
      await Promise.all(Array.from({ length: WORKERS }, worker));
      if (signal.aborted) return;
      if (stop) { setState({ status: 'error', error: stop.message, done, total: years.length }); return; }
      // Years NASA does not have are simply missing; cells below the
      // 24-year minimum get no anomaly (referenceMeanByCell).
      setState({ status: 'ready', fields, total: years.length, done: fields.size });
    })().catch(error => {
      if (!signal.aborted) setState({ status: 'error', error: error.message });
    });
    return () => { controller.abort(); catalogCache.current.clear(); };
  }, [stride, enabled, allowFetch, retry]);

  return { ...state, retry: () => setRetry(value => value + 1) };
}
