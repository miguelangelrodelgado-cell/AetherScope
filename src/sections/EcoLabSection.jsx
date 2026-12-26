import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, FlaskRound, RotateCcw } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { regionById } from '../coverage/coverage.js';
import { commonName, GROUPS } from '../biodiversity/model.js';
import { evaluateAll, scenarioAt, outcomeChanges, summarizeOutcomes, SCENARIO_LIMITS, ENGINE_RULES, OUTCOMES } from '../ecosim/engine.js';
import { prepareRegion, peekPrepared, peekPartial, retryAbsolute, isPartialBaseline, withCurrentTraits, DEFAULT_MAX_SPECIES } from '../ecosim/prepare.js';
import { thermalLimits } from '../biodiversity/sources/checklists.js';
import { OUTCOME_LABELS, OUTCOME_HELP, UNCERTAINTY_LABELS, VARIABLE_LABELS, CONFIDENCE_LABELS, explainVariable } from '../components/ecosim/labels.js';
import useSessionState from '../hooks/useSessionState.js';
import RegionPicker from '../components/biodiversity/RegionPicker.jsx';
import StatusMessage from '../components/ui/StatusMessage.jsx';
import DownloadProgress from '../components/biodiversity/DownloadProgress.jsx';
import { createDownloadJob, throttleLatest } from '../services/downloadJob.js';

const DEFAULT_SCENARIO = { dT: 0, dP: 0, dRH: 0, horizon: 2050, startYear: 2025 };

function useNumber(intl, digits = 1) {
  return useMemo(() => {
    const f = new Intl.NumberFormat(intl, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
    const s = new Intl.NumberFormat(intl, { maximumFractionDigits: digits, minimumFractionDigits: 0, signDisplay: 'exceptZero' });
    return { f: v => f.format(v), s: v => s.format(v) };
  }, [intl, digits]);
}

export default function EcoLabSection() {
  const { t, tm, locale, intl } = useI18n();
  const num = useNumber(intl);
  const [regionId, setRegionId] = useSessionState('lab:region-id', 'co-la-loma');
  const [customRegion, setCustomRegion] = useSessionState('lab:region', null);
  const region = customRegion ?? regionById(regionId);
  const [scenario, setScenario] = useSessionState('lab:scenario', DEFAULT_SCENARIO);
  const [year, setYear] = useSessionState('lab:year', DEFAULT_SCENARIO.horizon);
  const [data, setData] = useState({ status: 'idle' });
  const [progress, setProgress] = useState(null);
  const [jobProgress, setJobProgress] = useState(null);
  const [stateFilter, setStateFilter] = useState('all');
  const [limits, setLimits] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const previous = useRef(null);
  const controller = useRef(null);
  const partials = useRef(null);
  const alertSeq = useRef(0);

  const usableRegion = region.kind === 'radius' || region.level === 2;
  // Thermal traits shipped with this version (0.25): applied to data prepared earlier too.
  useEffect(() => { thermalLimits().then(setLimits).catch(() => setLimits(null)); }, []);

  // Data already prepared in this browser: no request.
  useEffect(() => {
    let active = true;
    setData({ status: 'idle' });
    setAlerts([]);
    previous.current = null;
    if (!usableRegion) return undefined;
    // Complete preparation, or what an interrupted one left (0.24): usable at once.
    peekPrepared(region)
      .then(stored => stored ?? peekPartial(region))
      .then(stored => { if (active && stored) setData({ status: stored.complete === false ? 'partial' : 'ready', value: stored }); });
    return () => { active = false; controller.current?.abort(); };
  }, [region, usableRegion]);

  const prepare = () => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setData(prev => ({ status: 'loading', value: prev.value }));
    setProgress({ done: 0, total: 0 });
    const job = createDownloadJob({ label: 'lab' });
    job.subscribe(setJobProgress);
    // Partial results are shown while the rest is prepared, at most every 400 ms.
    const shown = throttleLatest(value => { if (!c.signal.aborted) setData({ status: 'loading', value }); }, 400);
    partials.current = shown;
    prepareRegion(region, { signal: c.signal, job, onPartial: shown.push, onProgress: (done, total) => setProgress({ done, total }) })
      .then(value => { shown.cancel(); job.finish(value.complete ? 'done' : 'error'); if (!c.signal.aborted) setData({ status: value.complete ? 'ready' : 'partial', value }); })
      .catch(error => {
        shown.flush();
        job.finish(error.name === 'AbortError' ? 'cancelled' : 'error');
        if (error.name === 'AbortError') return;
        setData(prev => (prev.value?.species?.length ? { status: 'partial', value: prev.value, error: error.message } : { status: 'error', error: error.message }));
      });
  };
  const stop = () => {
    partials.current?.flush(); // the count shown is what has been prepared
    controller.current?.abort();
    setData(prev => (prev.value?.species?.length ? { status: 'partial', value: { ...prev.value, complete: false } } : { status: 'idle' }));
  };

  const retryNasa = () => {
    setData(prev => ({ ...prev, retrying: true }));
    retryAbsolute(region, data.value)
      .then(value => setData({ status: value.complete === false ? 'partial' : 'ready', value }))
      .catch(error => setData(prev => ({ ...prev, retrying: false, retryError: error.message })));
  };

  const change = useMemo(() => scenarioAt(scenario, Math.min(year, scenario.horizon)), [scenario, year]);
  const deferredChange = useDeferredValue(change);
  const rawItems = data.value?.species?.length ? data.value.species : null;
  const items = useMemo(() => (rawItems ? withCurrentTraits(rawItems, limits) : null), [rawItems, limits]);
  const results = useMemo(() => (items ? evaluateAll(items, data.value.baseline, deferredChange) : null), [items, data.value?.baseline, deferredChange]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = results ? summarizeOutcomes(results) : null;

  // Simulation alerts: state changes between consecutive evaluations.
  useEffect(() => {
    if (!results) return;
    if (previous.current) {
      const changes = outcomeChanges(previous.current, results, deferredChange);
      if (changes.length) setAlerts(prev => [...changes.map(a => ({ ...a, at: Date.now(), uid: ++alertSeq.current })), ...prev].slice(0, 40));
    }
    previous.current = results;
  }, [results]); // eslint-disable-line react-hooks/exhaustive-deps

  const speciesById = useMemo(() => Object.fromEntries((items ?? []).map(s => [s.id, s])), [items]);
  const label = s => commonName(s, locale) ?? s.canonicalName ?? t('Especie sin nombre');
  const update = patch => setScenario(prev => ({ ...prev, ...patch }));
  const reset = () => { setScenario(DEFAULT_SCENARIO); setYear(DEFAULT_SCENARIO.horizon); };
  const changeRegion = next => { if (regionById(next.id)) { setRegionId(next.id); setCustomRegion(null); } else setCustomRegion(next); };

  const visible = (items ?? []).filter(s => stateFilter === 'all' || results?.[s.id]?.outcome === stateFilter);
  const base = data.value?.baseline;

  return (
    <div className="eco-page eco-lab">
      <header className="eco-head">
        <div className="eco-heading">
          <FlaskRound className="panel-icon" size={22} aria-hidden="true" />
          <div>
            <h2>{t('Laboratorio de simulación ecológica')}</h2>
            <p className="eco-lede">{t('Elige una zona y un escenario hipotético de temperatura, lluvia y humedad, y comprueba si las condiciones superarían lo documentado para las especies registradas allí. Solo se usa evidencia con fuente; donde no la hay, se indica.')}</p>
          </div>
        </div>
      </header>

      <p className="sim-banner sim-banner-strong" role="note">{t('Resultados de simulación con escenarios hipotéticos. No son advertencias ambientales reales ni predicciones oficiales.')}</p>

      <RegionPicker region={region} onChange={changeRegion} levels={[2]} idPrefix="lab" />

      {!usableRegion && <StatusMessage kind="warning">{t('Elige un municipio o una zona con radio: un departamento entero mezcla climas muy distintos para un único valor de referencia.')}</StatusMessage>}

      {usableRegion && data.status !== 'ready' && (
        <section className="eco-prepare">
          <h3>{t('Preparar los datos de la zona')}</h3>
          <p>{t('Se descarga una sola vez y se guarda en este navegador: las {n} especies con más registros de la zona (GBIF), las coordenadas de sus registros en el Neotrópico para estimar su envolvente climática, sus datos térmicos documentados (GlobTherm; Buckley et al. 2022) y la temperatura del lugar (NASA NEX-GDDP-CMIP6, 2005–2014). Después, los controles calculan sin conexión.', { n: DEFAULT_MAX_SPECIES })}</p>
          <p>{t('Cada especie se guarda en cuanto está lista: si la preparación se interrumpe, continúa donde quedó, y los resultados de las especies ya preparadas se pueden consultar mientras tanto.')}</p>
          {data.status === 'loading' && <StatusMessage progress={progress?.total ? Math.round(progress.done / progress.total * 100) : null}>{progress?.total ? t('Preparando: {done} de {total} especies…', progress) : t('Leyendo la zona…')}</StatusMessage>}
          {data.status === 'loading' && <DownloadProgress progress={jobProgress} />}
          {data.status === 'partial' && <StatusMessage kind="warning">{t('Preparación incompleta: {done} de {total} especies listas.', data.value.progress ?? { done: data.value.species.length, total: DEFAULT_MAX_SPECIES })} {data.value.failures?.length ? t('{n} no se pudieron preparar; se reintentarán al continuar.', { n: data.value.failures.length }) : ''} {data.error ? tm(data.error) : ''}</StatusMessage>}
          {data.status === 'error' && <StatusMessage kind="error">{t('No se pudo preparar la zona: {message}', { message: tm(data.error) })}</StatusMessage>}
          {data.status === 'loading'
            ? <button type="button" className="secondary-button" onClick={stop}>{t('Detener (lo preparado se conserva)')}</button>
            : <button type="button" className="primary-button" onClick={prepare}>{data.status === 'partial' ? t('Continuar la preparación') : t('Preparar datos')}</button>}
        </section>
      )}

      {items && data.value && (
        <>
          <section className="eco-baseline">
            <h3>{t('Clima de referencia del lugar')}</h3>
            {base?.tmaxMean !== undefined ? (
              <dl className="eco-dl">
                <dt>{t('Punto')}</dt><dd>{num.f(data.value.point.lat)}, {num.f(data.value.point.lon)}{data.value.point.label ? ` (${data.value.point.label})` : ''}</dd>
                <dt>{t('Precipitación anual')}</dt><dd>{num.f(base.prAnnual)} mm</dd>
                <dt>{t('Humedad relativa media')}</dt><dd>{num.f(base.rhMean)} %</dd>
                <dt>{t('Máxima media del mes más cálido (rejilla)')}</dt><dd>{num.f(base.tmaxMean)} °C</dd>
                <dt>{t('Temperatura absoluta (NASA NEX-GDDP-CMIP6)')}</dt>
                <dd>{base.absolute
                  ? t('máxima diaria media {mean} °C · máxima más alta {max} °C ({period}, {years} años)', { mean: num.f(base.absolute.meanDailyMax), max: num.f(base.absolute.highestDailyMax), period: base.absolute.period, years: base.absolute.years })
                  : t('No disponible: {message}', { message: tm(data.value.absoluteError ?? '') })}
                  {base.absolute?.copyFrom && <> · {t('NASA no respondió: copia guardada el {date}.', { date: new Date(base.absolute.copyFrom).toLocaleDateString(intl) })}</>}
                  {(!base.absolute || base.absolute.copyFrom || isPartialBaseline(base.absolute)) && <> <button type="button" className="text-button" disabled={data.retrying} onClick={retryNasa}>{t('Reintentar')}</button></>}</dd>
              </dl>
            ) : <p className="eco-muted">{t('Sin clima de referencia para este punto.')}</p>}
            <p className="fine-print">{t('La rejilla (NASA POWER, MERRA-2, 2001–2025, ~55 km) se usa solo para comparar con las envolventes; sus máximas absolutas son varios grados más altas que las de estaciones en el Caribe colombiano, por eso los límites fisiológicos se comparan con NEX-GDDP-CMIP6, corregido de sesgo.')} {data.value.preparedAt && t('Preparado: {date}.', { date: new Date(data.value.preparedAt).toLocaleString(intl) })}</p>
          </section>

          <section className="eco-controls" aria-label={t('Escenario')}>
            <h3>{t('Escenario hipotético')}</h3>
            <label className="eco-slider" htmlFor="lab-dt">
              <span>{t('Cambio de temperatura')} <b>{num.s(scenario.dT)} °C</b></span>
              <input id="lab-dt" type="range" min={SCENARIO_LIMITS.dT.min} max={SCENARIO_LIMITS.dT.max} step={SCENARIO_LIMITS.dT.step} value={scenario.dT} onChange={e => update({ dT: Number(e.target.value) })} />
            </label>
            <label className="eco-slider" htmlFor="lab-dp">
              <span>{t('Cambio de precipitación anual')} <b>{num.s(scenario.dP)} %</b></span>
              <input id="lab-dp" type="range" min={SCENARIO_LIMITS.dP.min} max={SCENARIO_LIMITS.dP.max} step={SCENARIO_LIMITS.dP.step} value={scenario.dP} onChange={e => update({ dP: Number(e.target.value) })} />
            </label>
            <label className="eco-slider" htmlFor="lab-drh">
              <span>{t('Cambio de humedad relativa')} <b>{num.s(scenario.dRH)} {t('puntos')}</b></span>
              <input id="lab-drh" type="range" min={SCENARIO_LIMITS.dRH.min} max={SCENARIO_LIMITS.dRH.max} step={SCENARIO_LIMITS.dRH.step} value={scenario.dRH} onChange={e => update({ dRH: Number(e.target.value) })} />
            </label>
            <div className="eco-filter-row">
              <label className="field eco-select" htmlFor="lab-horizon">
                <span className="field-label">{t('Horizonte')}</span>
                <select id="lab-horizon" className="text-input" value={scenario.horizon} onChange={e => { const h = Number(e.target.value); update({ horizon: h }); setYear(h); }}>
                  {SCENARIO_LIMITS.horizons.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
              <label className="eco-slider eco-year" htmlFor="lab-year">
                <span>{t('Año de la trayectoria')} <b>{Math.min(year, scenario.horizon)}</b> <span className="eco-small">({t('{p} % del cambio', { p: Math.round(change.fraction * 100) })})</span></span>
                <input id="lab-year" type="range" min={scenario.startYear} max={scenario.horizon} step={1} value={Math.min(year, scenario.horizon)} onChange={e => setYear(Number(e.target.value))} />
              </label>
              <button type="button" className="secondary-button" onClick={reset}><RotateCcw size={14} aria-hidden="true" /> {t('Restablecer')}</button>
            </div>
            <p className="fine-print">{t('El cambio crece en línea recta desde {start} hasta el horizonte (trayectoria ilustrativa, no una proyección).', { start: scenario.startYear })}</p>
          </section>

          <section className="eco-summary" aria-live="polite">
            {OUTCOMES.map(state => (
              <button key={state} type="button" className={`eco-state-box eco-outcome-${state}`} aria-pressed={stateFilter === state} onClick={() => setStateFilter(prev => (prev === state ? 'all' : state))}>
                <b>{counts?.[state] ?? 0}</b>
                <span>{t(OUTCOME_LABELS[state])}</span>
              </button>
            ))}
          </section>
          <p className="fine-print">{t('{n} especies evaluadas de {total} con registros en la zona (las de más registros). Una categoría de amenaza nunca cambia el resultado.', { n: items.length, total: data.value.speciesInRegion })} {t('Envolvente: mínimo {cells} celdas y {records} registros.', { cells: ENGINE_RULES.minEnvelopeCells, records: ENGINE_RULES.minEnvelopeRecords })}</p>

          <div className="eco-lab-grid">
            <section className="eco-results">
              <h3>{stateFilter === 'all' ? t('Especies') : t(OUTCOME_LABELS[stateFilter])}</h3>
              <ul className="eco-rows">
                {visible.map(s => {
                  const r = results[s.id];
                  return (
                    <li key={s.id} className="eco-row">
                      <div className="eco-row-head">
                        <span className={`eco-state eco-outcome-${r.outcome}`}>{t(OUTCOME_LABELS[r.outcome])}</span>
                        <span className="eco-row-name">{label(s) !== s.canonicalName ? <>{label(s)} <i className="eco-small">{s.canonicalName}</i></> : <i>{s.canonicalName}</i>}</span>
                        <span className="eco-small eco-muted">{t(GROUPS[s.group]?.label ?? 'Otros')}</span>
                      </div>
                      <details>
                        <summary>{r.evidenceKinds.includes('physiological') ? t('Evidencia: límite fisiológico documentado') : r.evidenceKinds.includes('envelope') ? t('Evidencia: envolvente estimada ({cells} celdas, {records} registros)', { cells: s.evidence.envelope.cells, records: s.evidence.envelope.records }) : t('Sin evidencia suficiente')}</summary>
                        <ul className="eco-plain eco-small">
                          {Object.entries(r.variables).map(([name, v]) => (
                            <li key={name}><b>{t(VARIABLE_LABELS[name])}</b> · {t(OUTCOME_LABELS[v.outcome])}: {explainVariable(v, t, num)}</li>
                          ))}
                          {s.evidence.thermalLimit && <li>{s.evidence.thermalLimit.source === 'tpc' ? t('Datos térmicos: {ref}.', { ref: s.evidence.thermalLimit.reference }) : t('Límite térmico: GlobTherm, estudio {ref}.', { ref: s.evidence.thermalLimit.reference })} {s.evidence.thermalLimit.note && t(s.evidence.thermalLimit.note)} {s.evidence.thermalLimit.reason && t(s.evidence.thermalLimit.reason)}</li>}
                          <li><b>{t(CONFIDENCE_LABELS[r.confidence])}.</b> <b>{t('Incertidumbre')}:</b> {r.uncertainty.map(code => t(UNCERTAINTY_LABELS[code] ?? code)).join(' ')}</li>
                        </ul>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </section>

            <aside className="eco-alerts" aria-label={t('Alertas de simulación')}>
              <h3><BellRing size={16} aria-hidden="true" /> {t('Alertas de simulación')}</h3>
              <p className="fine-print">{t('Aparecen cuando una especie cambia de estado al mover los controles. Son resultados del escenario simulado, no advertencias reales.')}</p>
              {alerts.length === 0 && <p className="eco-muted eco-small">{t('Sin cambios todavía.')}</p>}
              <ul className="eco-plain">
                {alerts.map(a => {
                  const s = speciesById[a.speciesId];
                  return (
                    <li key={a.uid} className={`eco-alert ${a.worsened ? 'is-worse' : 'is-better'}`}>
                      <span className="eco-alert-tag">{t('Simulación')}</span>
                      <b>{s ? label(s) : a.speciesId}</b>: {t(OUTCOME_LABELS[a.from])} → {t(OUTCOME_LABELS[a.to])}
                      <span className="eco-small"> · {t('por {variables}', { variables: a.variables.map(v => t(VARIABLE_LABELS[v]).toLowerCase()).join(', ') })} · {t('escenario ΔT {dT} °C, ΔP {dP} %, ΔHR {dRH} puntos, año {year}', { dT: num.s(a.change.dT), dP: num.s(a.change.dP), dRH: num.s(a.change.dRH), year: a.change.year })}</span>
                      <span className="eco-small eco-block">{a.evidenceKinds.includes('physiological') ? t('Evidencia: límite térmico medido en laboratorio.') : t('Evidencia: envolvente climática estimada a partir de registros de GBIF.')} {t('Incertidumbre')}: {a.uncertainty.filter(c => c !== 'hypothetical-scenario').map(code => t(UNCERTAINTY_LABELS[code] ?? code)).slice(0, 2).join(' ')}</span>
                    </li>
                  );
                })}
              </ul>
              {alerts.length > 0 && <button type="button" className="text-button" onClick={() => setAlerts([])}>{t('Borrar alertas')}</button>}
            </aside>
          </div>

          <section className="eco-glossary fine-print">
            <h3>{t('Qué significa cada resultado')}</h3>
            <dl className="eco-dl">
              {OUTCOMES.map(state => <React.Fragment key={state}><dt>{t(OUTCOME_LABELS[state])}</dt><dd>{t(OUTCOME_HELP[state])}</dd></React.Fragment>)}
            </dl>
            <p>{t('Datos documentados: límites térmicos medidos (GlobTherm; Buckley et al. 2022), registros (GBIF), clima de referencia (NASA). Estimaciones: envolventes climáticas. Escenarios hipotéticos: los cambios que eliges. Detalle del método en docs/LABORATORIO-ECOLOGICO.md.')}</p>
          </section>
        </>
      )}
    </div>
  );
}
