import { useEffect, useRef, useState } from 'react';
import { getAnnualField } from '../services/annualFieldCache.js';
import { DATA_START_YEAR, DATA_END_YEAR } from '../services/nexGddp.js';
import { isConnectivityError, resetThreddsBreaker } from '../services/threddsRequest.js';
import {
  EVALUATION_INDICATORS, REFERENCE_PERIOD, DATA_REQUIREMENTS, decadeFor, yearsOf, evaluateField, summarizeEvaluation
} from '../science/changeEvaluation.js';

const WORKERS = 3; // never more than the shared THREDDS limit
const results = new Map(); // evaluated results for the session

/**
 * Change evaluation for one indicator, scenario and decade on the sampled
 * global grid. Reads annual summaries through the shared cache:
 *   mode 'cache-only' – uses only what is already stored; never contacts NASA
 *   mode 'fetch'      – downloads the missing years (reference first)
 *   mode 'off'        – does nothing
 * A connectivity failure stops the remaining downloads (no hammering of an
 * unreachable server); years already read stay cached for the retry.
 */
// Where the annual values of an evaluation came from, for the interface.
// Groups are exclusive: precomputed dataset, downloaded now from NASA, or
// downloaded from NASA earlier and kept in this browser.
export function summarizeOrigins(records) {
  const dates = values => {
    const sorted = values.filter(Boolean).sort();
    return sorted.length ? { first: sorted[0], last: sorted[sorted.length - 1] } : null;
  };
  const fromStatic = records.filter(r => r.origin?.kind === 'static');
  const live = records.filter(r => r.origin?.kind === 'thredds');
  const now = live.filter(r => r.loadedFrom === 'thredds');
  const earlier = live.filter(r => r.loadedFrom !== 'thredds');
  return {
    total: records.length,
    staticCount: fromStatic.length,
    staticVersions: [...new Set(fromStatic.map(r => r.origin.datasetVersion))],
    staticGenerated: dates(fromStatic.map(r => r.origin.generatedAt)),
    staticFromBrowser: fromStatic.filter(r => r.loadedFrom === 'browser').length,
    threddsNow: now.length,
    // Of those, read from NASA by this site's server (/api/nex-annual).
    threddsViaServer: now.filter(r => r.origin?.via === 'server').length,
    threddsEarlier: earlier.length,
    threddsEarlierDates: dates(earlier.map(r => r.origin.fetchedAt)),
    // Records stored by versions before 0.13 have no origin field.
    unknown: records.length - fromStatic.length - live.length
  };
}

export default function useChangeEvaluation({ indicatorId, scenario, year, stride, mode = 'cache-only' }) {
  const indicator = EVALUATION_INDICATORS[indicatorId];
  const decade = decadeFor(year);
  const key = `${indicatorId}|${scenario}|${decade.label}|${stride}`;
  const catalogCache = useRef(new Map());
  const [retry, setRetry] = useState(0);
  const [partial, setPartial] = useState(null); // key evaluated with stored years only
  const [state, setState] = useState({ status: 'idle', key: null });
  // The offline choice applies to the selection it was made for only.
  useEffect(() => { if (partial && partial !== key) setPartial(null); }, [key, partial]);

  useEffect(() => {
    if (mode === 'off') return undefined;
    if (results.has(key)) { setState(results.get(key)); return undefined; }
    if (decade.end < DATA_START_YEAR || decade.start > DATA_END_YEAR) {
      setState({ status: 'no-coverage', key, decade });
      return undefined;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const inCoverage = y => y >= DATA_START_YEAR && y <= DATA_END_YEAR;
    const referenceYears = yearsOf(REFERENCE_PERIOD);
    const decadeYears = yearsOf(decade);
    const wanted = [...new Set([...referenceYears, ...decadeYears.filter(inCoverage)])];
    const outOfCoverage = decadeYears.filter(y => !inCoverage(y));
    const fields = new Map();
    const meta = new Map();
    const missing = outOfCoverage.map(y => ({ year: y, message: `fuera de la cobertura de NEX-GDDP-CMIP6 (${DATA_START_YEAR}–${DATA_END_YEAR})` }));
    const base = { key, decade, indicatorId, scenario, stride, total: wanted.length };

    const finish = (partialRun = false) => {
      const points = evaluateField({ fields, indicator, referencePeriod: REFERENCE_PERIOD, evaluatedPeriod: decade });
      const records = [...meta.values()];
      const next = {
        ...base,
        status: 'ready',
        partial: partialRun,
        done: wanted.length,
        points,
        summary: summarizeEvaluation(points),
        missing: missing.sort((a, b) => a.year - b.year),
        referenceYearsLoaded: referenceYears.filter(y => fields.has(y)).length,
        decadeYearsLoaded: decadeYears.filter(y => fields.has(y)).length,
        provenance: {
          model: records[0]?.model,
          realization: records[0]?.realization,
          revisions: [...new Set(records.map(r => r.revision))],
          transports: [...new Set(records.map(r => r.transport))],
          experiments: [...new Set(records.map(r => r.experiment))],
          spacing: records[0]?.spacing,
          sampledCells: records[0]?.sampledCells,
          example: records.find(r => r.year === decade.end)?.source || records[0]?.source
        },
        origins: summarizeOrigins(records)
      };
      // A partial run (offline) is not kept as the result for this selection.
      if (!partialRun) results.set(key, next);
      setState(next);
    };

    const store = (y, field) => { fields.set(y, field.cells); meta.set(y, { ...field, cells: undefined, year: y }); };

    (async () => {
      setState({ ...base, status: 'checking', done: 0, cached: 0 });
      // 1) What is already stored (memory or this browser)?
      const pending = [];
      for (const y of wanted) {
        const field = await getAnnualField({ variable: indicator.variable, year: y, scenario, stride, cacheOnly: true });
        if (signal.aborted) return;
        if (field) store(y, field);
        // Expired years are renewed only if the user allowed downloads.
        if (!field || (field.expired && mode === 'fetch')) pending.push(y);
      }
      if (!pending.length) { finish(); return; }
      // Offline: evaluate with the stored years only, when the user asks.
      if (partial === key) {
        pending.filter(y => !fields.has(y)).forEach(y => missing.push({ year: y, message: 'no disponible sin conexión con NASA (no se rellena)' }));
        finish(true);
        return;
      }
      if (mode === 'cache-only') {
        setState({ ...base, status: 'needs-download', done: wanted.length - pending.length, cached: wanted.length - pending.length, pending: pending.length });
        return;
      }
      // 2) Download the rest: reference years first, a few at a time.
      let done = wanted.length - pending.length;
      let stop = null;
      const queue = [...pending];
      setState({ ...base, status: 'loading', done, cached: done });
      const worker = async () => {
        while (queue.length && !stop && !signal.aborted) {
          const y = queue.shift();
          try {
            const field = await getAnnualField({ variable: indicator.variable, year: y, scenario, stride, signal, catalogCache: catalogCache.current });
            store(y, field);
          } catch (error) {
            if (signal.aborted || error.name === 'AbortError') return;
            if (isConnectivityError(error)) { stop = error; return; }
            fields.delete(y);
            meta.delete(y);
            missing.push({ year: y, message: error.message });
          }
          done += 1;
          if (!signal.aborted) setState(prev => ({ ...prev, status: 'loading', done }));
        }
      };
      await Promise.all(Array.from({ length: WORKERS }, worker));
      if (signal.aborted) return;
      if (stop) {
        setState({
          ...base,
          status: 'error',
          connectivity: true,
          done,
          available: fields.size,
          availableReference: referenceYears.filter(y => fields.has(y)).length,
          availableDecade: decadeYears.filter(y => fields.has(y)).length,
          error: stop.message
        });
        return;
      }
      finish();
    })().catch(error => {
      if (signal.aborted || error.name === 'AbortError') return;
      setState({ ...base, status: 'error', connectivity: isConnectivityError(error), error: error.message });
    });

    return () => {
      controller.abort();
      catalogCache.current.clear();
    };
  }, [key, mode, retry, partial]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = state.key === key ? state : { status: mode === 'off' ? 'idle' : 'checking', key, decade };
  // Offline evaluation is offered only if the stored years can meet the
  // minimum of the method; otherwise every point would be insufficient.
  const canEvaluateAvailable = current.status === 'error' && current.connectivity
    && (current.availableReference ?? 0) >= DATA_REQUIREMENTS.minReferenceYears
    && (current.availableDecade ?? 0) >= DATA_REQUIREMENTS.minEvaluatedYears;
  return {
    ...current,
    canEvaluateAvailable,
    indicator,
    decade,
    // An explicit retry by the user tests the connection again at once,
    // instead of waiting for the automatic pause after a failure.
    retry: () => { resetThreddsBreaker(); setPartial(null); setRetry(value => value + 1); },
    evaluateAvailable: () => setPartial(key)
  };
}

// Whether the user agreed, in this session, to download the years of the evaluation.
const DOWNLOAD_CONSENT = 'geoclimate:evaluation-download';
export const hasDownloadConsent = () => { try { return sessionStorage.getItem(DOWNLOAD_CONSENT) === '1'; } catch { return false; } };
export const giveDownloadConsent = () => { try { sessionStorage.setItem(DOWNLOAD_CONSENT, '1'); } catch { /* storage unavailable */ } };
export const forgetDownloadConsent = () => { try { sessionStorage.removeItem(DOWNLOAD_CONSENT); } catch { /* storage unavailable */ } };

/** Forget evaluated results kept for the session (after clearing the cache). */
export function clearEvaluationResults() {
  results.clear();
}
