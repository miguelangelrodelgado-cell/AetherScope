import { useEffect, useRef, useState } from 'react';
import { getAnnualField } from '../services/annualFieldCache.js';
import { isConnectivityError, resetThreddsBreaker } from '../services/threddsRequest.js';

/**
 * Global NEX field (tasmax) for the committed year. Results come from the
 * shared annual cache (services/annualFieldCache.js), so a year already read
 * by the change evaluation is not requested again; one request runs at a
 * time and a newer year cancels the previous one.
 */
export default function useGlobalProjection({ year, scenario, stride, enabled = true }) {
  const catalogCache = useRef(new Map());
  const [state, setState] = useState({ data: null, loading: false, error: '', connectivity: false, year: null });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!year || !enabled) return undefined;
    const controller = new AbortController();
    const args = { variable: 'tasmax', year, scenario, stride };
    // Never show another year's field while this one loads.
    setState({ data: null, loading: true, error: '', connectivity: false, year });
    getAnnualField({ ...args, signal: controller.signal, catalogCache: catalogCache.current })
      .then(data => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: '', connectivity: false, year });
      })
      .catch(error => {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setState({ data: null, loading: false, error: error.message || 'No fue posible consultar NASA THREDDS.', connectivity: isConnectivityError(error), year });
      });
    return () => {
      controller.abort();
      // A cancelled request leaves rejected catalog promises in the shared
      // cache; drop them so the next request starts clean.
      catalogCache.current.clear();
    };
  }, [year, scenario, stride, retry, enabled]);

  // An explicit retry tests the connection again at once.
  return { ...state, retry: () => { resetThreddsBreaker(); setRetry(value => value + 1); } };
}
