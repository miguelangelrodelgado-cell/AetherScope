import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useGlobalProjection from '../hooks/useGlobalProjection.js';
import YearScroller from '../components/predictions/YearScroller.jsx';
import AlertDetail from '../components/predictions/AlertDetail.jsx';
import NexGddpProjection, { SCENARIOS } from '../components/NexGddpProjection.jsx';
import StatusMessage from '../components/ui/StatusMessage.jsx';
import { INDICATORS, LEVEL_COLORS, LEVEL_ORDER, classify, colorFor } from '../science/heatIndicators.js';
import { GLOBAL_STRIDES, HOT_DAY_THRESHOLD_C } from '../services/nexGddpGlobal.js';
import { formatNumber } from '../components/charts/scale.js';
import { prefersReducedMotion } from '../components/GlobeView.jsx';
import HelpButton from '../components/help/HelpButton.jsx';
import useChangeEvaluation, { clearEvaluationResults, forgetDownloadConsent, giveDownloadConsent, hasDownloadConsent, summarizeOrigins } from '../hooks/useChangeEvaluation.js';
import { DATA_REQUIREMENTS, EVALUATION_INDICATORS, REFERENCE_PERIOD, decadeFor, rankBySignal } from '../science/changeEvaluation.js';
import { classMarkerElement } from '../components/evaluation/classSymbols.js';
import EvaluationLegend, { ClassSymbol } from '../components/evaluation/EvaluationLegend.jsx';
import EvaluationSummary from '../components/evaluation/EvaluationSummary.jsx';
import EvaluationDetail from '../components/evaluation/EvaluationDetail.jsx';
import { evaluationText } from '../content/evaluation/index.js';
import { useI18n } from '../i18n/index.jsx';
import { clearAnnualFieldCache, estimateAnnualBytes } from '../services/annualFieldCache.js';
import { describeOrigins } from '../content/evaluation/origins.js';
import PredictionLocation from '../components/predictions/PredictionLocation.jsx';
import ThermalControl from '../components/predictions/ThermalControl.jsx';
import ThermalLegend from '../components/predictions/ThermalLegend.jsx';
import useSessionState from '../hooks/useSessionState.js';
import useThermalReference from '../hooks/useThermalReference.js';
import { THERMAL_STYLE } from '../components/predictions/thermalStyle.js';
import { THERMAL_SCALES, anomalyScale, buildThermalCells, referenceMeanByCell } from '../science/thermalField.js';

const signedNumber = (value, digits) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}`;

const MAX_MARKERS = 40;

// Shared empty list: a new [] on every update made the globe re-process the layer.
const NO_ITEMS = [];
const ringFade = t => `rgba(255,255,255,${1 - t})`;

function alertElement({ level, label, onSelect, blink, lat, lon }) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `globe-alert globe-alert-${level.id}${blink ? ' is-blinking' : ''}`;
  element.setAttribute('aria-label', label);
  element.title = label;
  // Exact coordinates of the sampled cell (the label rounds them).
  element.dataset.lat = String(lat);
  element.dataset.lon = String(lon);
  element.innerHTML = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 2 L22.5 20 H1.5 Z" /><rect x="11" y="8" width="2" height="6.5" rx="1"/><circle cx="12" cy="17.3" r="1.2"/></svg>';
  element.addEventListener('click', event => { event.stopPropagation(); onSelect(); });
  // Let the globe still receive drags that start on a marker.
  element.style.pointerEvents = 'auto';
  return element;
}

export default function PredictionsSection({ location, selection, onLocate, onSubmitCoordinates, onSelectLocation, onLayers, globeApi }) {
  const { t, tx, tm, locale, intl } = useI18n();
  const { CATEGORY_TEXT } = evaluationText(locale);
  // Exploratory levels written in the active language (thresholds unchanged).
  const levelsText = id => INDICATORS[id].levels.map((level, index, all) => {
    const unit = t(INDICATORS[id].unit);
    const next = all[index + 1];
    return `${t(level.label)}: ${next ? `${level.min}–${next.min - (INDICATORS[id].digits ? 0.1 : 1)}` : `≥ ${level.min}`} ${unit}`;
  }).join('; ');
  // View settings survive switching module and coming back (useSessionState):
  // the thermal layer, scenario, year and mode stay as the user left them.
  const [scenario, setScenario] = useSessionState('predictions:scenario', 'ssp245');
  const [indicatorId, setIndicatorId] = useSessionState('predictions:indicator', 'txge35');
  const [stride, setStride] = useSessionState('predictions:stride', 40);
  const [year, setYear] = useSessionState('predictions:year', 2050);
  const [selectedCell, setSelectedCell] = useState(null);
  // 'change': evaluation against 1981–2010 (default) · 'values': values of one year (v0.10)
  const [mode, setMode] = useSessionState('predictions:mode', 'change');
  const [evalId, setEvalId] = useSessionState('predictions:evaluation', 'tx');
  const [selectedKey, setSelectedKey] = useState(null);
  const [fetchAllowed, setFetchAllowed] = useState(hasDownloadConsent);
  const [computeOther, setComputeOther] = useSessionState('predictions:compute-other', false);
  // Thermal layer: 'off' | 'on' (thermal only) | 'both' (thermal under the risk markers)
  const [thermalLayer, setThermalLayer] = useSessionState('predictions:thermal', 'off');
  const [thermalKind, setThermalKind] = useSessionState('predictions:thermal-kind', 'absolute');
  const seriesRef = useRef(null);
  const detailRef = useRef(null);
  const projection = useGlobalProjection({ year, scenario, stride, enabled: mode === 'values' });
  const otherId = evalId === 'tx' ? 'pr' : 'tx';
  const evaluation = useChangeEvaluation({ indicatorId: evalId, scenario, year, stride, mode: mode !== 'change' ? 'off' : fetchAllowed ? 'fetch' : 'cache-only' });
  // The thermal layer always shows temperature: with precipitation selected it
  // uses the temperature evaluation (same cache, downloaded only if allowed).
  const thermalNeedsTx = thermalLayer !== 'off' && evalId === 'pr';
  const otherEvaluation = useChangeEvaluation({ indicatorId: otherId, scenario, year, stride, mode: mode !== 'change' ? 'off' : (computeOther || thermalNeedsTx) && fetchAllowed ? 'fetch' : 'cache-only' });
  const thermalReference = useThermalReference({ stride, enabled: mode === 'values' && thermalLayer !== 'off' && thermalKind === 'anomaly', allowFetch: fetchAllowed });
  const evalIndicator = EVALUATION_INDICATORS[evalId];
  const decade = decadeFor(year);
  const evalReady = evaluation.status === 'ready';
  const selectedPoint = evalReady ? evaluation.points.find(point => point.key === selectedKey) ?? null : null;

  // Evaluated grid point closest to the chosen location (great-circle distance).
  const nearest = useMemo(() => {
    if (!evalReady || !location) return null;
    const rad = Math.PI / 180;
    let best = null;
    for (const point of evaluation.points) {
      const a = Math.sin(((point.lat - location.latitude) * rad) / 2) ** 2
        + Math.cos(location.latitude * rad) * Math.cos(point.lat * rad) * Math.sin(((point.lon - location.longitude) * rad) / 2) ** 2;
      const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
      if (!best || km < best.km) best = { key: point.key, lat: point.lat, lon: point.lon, km };
    }
    return best;
  }, [evalReady, evaluation.points, location]);
  const { data } = projection;
  const indicator = INDICATORS[indicatorId];

  // Values of the thermal layer, from data already loaded (no new requests):
  //  change mode – decade mean TXm (evaluatedMean) or its anomaly (delta) of the temperature evaluation
  //  values mode – TXm (or TXx) of the selected year, or minus the 1981–2010 mean of the same cell
  const txEvaluation = evalId === 'tx' ? evaluation : otherEvaluation;
  // Cells depend on the data and on temperature / anomaly only: switching
  // On ↔ Both or the language does not rebuild them (nor the globe mesh).
  const thermalActive = thermalLayer !== 'off';
  const thermal = useMemo(() => {
    if (!thermalActive) return null;
    const spacing = GLOBAL_STRIDES[stride];
    const spacingDeg = stride * 0.25;
    let samples = null;
    let metric = 'TXm';
    let scaleKey = 'txm';
    let period = '';
    let singleYear = false;
    if (mode === 'change') {
      if (txEvaluation.status !== 'ready') return { pending: txEvaluation.status, kind: thermalKind };
      period = txEvaluation.decade.label;
      samples = txEvaluation.points.map(point => ({
        lat: point.lat,
        lon: point.lon,
        value: thermalKind === 'anomaly'
          ? (point.category !== 'insufficient' ? point.delta : NaN)
          : (point.evaluatedYears >= DATA_REQUIREMENTS.minEvaluatedYears ? point.evaluatedMean : NaN)
      }));
    } else {
      if (!data) return { pending: projection.loading ? 'loading' : 'none', kind: thermalKind };
      scaleKey = indicatorId === 'txx' ? 'txx' : 'txm';
      metric = scaleKey === 'txx' ? 'TXx' : 'TXm';
      period = String(data.year);
      singleYear = true;
      if (thermalKind === 'anomaly') {
        if (thermalReference.status !== 'ready') return { pending: thermalReference.status, reference: thermalReference, kind: thermalKind };
        const means = referenceMeanByCell(thermalReference.fields, scaleKey, { minValidDays: DATA_REQUIREMENTS.minValidDays, minYears: DATA_REQUIREMENTS.minReferenceYears });
        samples = data.cells.map(cell => {
          const reference = means.get(`${cell.lat.toFixed(3)},${cell.lon.toFixed(3)}`);
          return { lat: cell.lat, lon: cell.lon, value: cell.days >= DATA_REQUIREMENTS.minValidDays && Number.isFinite(reference) ? cell[scaleKey] - reference : NaN };
        });
      } else {
        samples = data.cells.map(cell => ({ lat: cell.lat, lon: cell.lon, value: cell[scaleKey] }));
      }
    }
    const scale = thermalKind === 'anomaly' ? anomalyScale(samples.map(sample => sample.value)) : THERMAL_SCALES[scaleKey];
    // Opaque colours here; the transparency is applied once by the globe and
    // the map (THERMAL_STYLE), never twice.
    const built = buildThermalCells(samples, { kind: thermalKind, scale, spacing: spacingDeg, alpha: 1 });
    return { ...built, kind: thermalKind, scale, metric, period, spacing, singleYear };
  }, [thermalActive, thermalKind, mode, stride, txEvaluation.status, txEvaluation.points, txEvaluation.decade?.label, data, projection.loading, indicatorId, thermalReference.status, thermalReference.fields]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tooltip of one cell (built on demand, only for the cell under the pointer).
  // Why the requested thermal layer is not drawn yet. The panel keeps the full
  // explanation; next to the globe a short status says the same thing, so a
  // phone user who taps «Encendida» sees why the globe has not changed.
  const thermalPendingText = !thermal?.pending ? null
    : mode === 'change'
      ? (evalId === 'pr' ? t('La capa térmica muestra la temperatura máxima: se usa su evaluación, que aparecerá cuando esté calculada.') : t('La capa térmica aparecerá cuando la evaluación esté calculada.'))
      : thermal.pending === 'loading' || thermal.pending === 'checking'
        ? t('Preparando la capa térmica con los datos de NASA…')
        : t('La capa térmica aparecerá cuando haya datos del año.');
  const thermalStageText = !thermal?.pending ? null
    : thermal.pending === 'error' ? t('Capa térmica: sin conexión con NASA THREDDS. No se muestran valores inventados.')
    : thermal.pending === 'loading' || thermal.pending === 'checking' ? t('Capa térmica: preparando los datos de NASA…')
    : thermal.pending === 'no-coverage' ? t('Capa térmica: sin datos de NASA para este periodo.')
    : t('Capa térmica pendiente: calcula la evaluación o descarga los datos en el panel.');
  const thermalLabel = useCallback(cell => `<div class="globe-tooltip"><b>${thermal.kind === 'anomaly' && cell.value > 0 ? '+' : ''}${formatNumber(cell.value, 1)} °C</b><br/>${thermal.kind === 'anomaly' ? t('Anomalía de {metric}, {period} − 1981–2010', { metric: thermal.metric, period: thermal.period }) : `${thermal.metric} · ${thermal.period}`}<br/>${cell.lat.toFixed(2)}°, ${cell.lon.toFixed(2)}°<br/><i>${t('Celda muestreada; el recuadro es una representación visual')}</i></div>`, [thermal, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the globe and the map receive: the cells (same array while the data
  // do not change) and the opacity of the current state (THERMAL_STYLE).
  const thermalLayerData = useMemo(() => (thermal?.cells?.length ? {
    cells: thermal.cells,
    opacity: THERMAL_STYLE.opacity[thermalLayer] ?? THERMAL_STYLE.opacity.on,
    labelFor: thermalLabel
  } : null), [thermal, thermalLayer, thermalLabel]);
  const scenarioInfo = SCENARIOS[scenario];
  const reduced = prefersReducedMotion();

  useEffect(() => { globeApi.current?.view({ lat: 15, lng: 10, altitude: 2.3 }); }, [globeApi]);
  useEffect(() => setSelectedCell(null), [year, scenario, stride]);

  const alerts = useMemo(() => {
    if (!data) return [];
    return data.cells
      .map(cell => ({ cell, level: classify(indicatorId, cell[indicatorId]) }))
      .filter(item => item.level)
      .sort((a, b) => LEVEL_ORDER.indexOf(b.level.id) - LEVEL_ORDER.indexOf(a.level.id) || b.cell[indicatorId] - a.cell[indicatorId]);
  }, [data, indicatorId]);

  // Points of level «alto» or «crítico»: only the first MAX_MARKERS get a symbol on the globe.
  const markable = useMemo(() => alerts.filter(item => item.level.id !== 'moderado').length, [alerts]);
  const counts = useMemo(() => LEVEL_ORDER.reduce((acc, id) => ({ ...acc, [id]: alerts.filter(a => a.level.id === id).length }), {}), [alerts]);

  // Value dots and alert markers of «Valores del año», built once per data
  // set and indicator. Selecting a cell or changing the thermal layer only
  // changes the ring / the layers shown, not these objects (a new array made
  // the globe recreate every dot and marker).
  const valuePoints = useMemo(() => (mode === 'values' && data ? data.cells.map(cell => ({
    lat: cell.lat,
    lng: cell.lon,
    cell,
    color: colorFor(indicatorId, cell[indicatorId]),
    altitude: 0.006,
    radius: stride === 40 ? 1.6 : 0.85,
    label: `<div class="globe-tooltip"><b>${formatNumber(cell[indicatorId], indicator.digits)} ${t(indicator.unit)}</b><br/>${indicator.short}, ${data.year}<br/>${cell.lat.toFixed(2)}°, ${cell.lon.toFixed(2)}°</div>`
  })) : NO_ITEMS), [mode, data, indicatorId, stride, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  // Markers only for "alto" and "crítico"; "crítico" blinks (not with reduced motion).
  const valueAlerts = useMemo(() => (mode === 'values' && data ? alerts
    .filter(item => item.level.id !== 'moderado')
    .slice(0, MAX_MARKERS)
    .map(({ cell, level }) => ({
      lat: cell.lat,
      lng: cell.lon,
      altitude: 0.02,
      element: () => alertElement({
        level,
        lat: cell.lat,
        lon: cell.lon,
        blink: level.id === 'critico' && !reduced,
        label: t('{level}: {value} en {year}', { level: t(level.label), value: `${formatNumber(cell[indicatorId], indicator.digits)} ${t(indicator.unit)}`, year: data.year }),
        onSelect: () => setSelectedCell(cell)
      })
    })) : NO_ITEMS), [mode, data, alerts, indicatorId, reduced, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectValuePoint = useCallback(point => setSelectedCell(point.cell), []);

  useEffect(() => {
    if (mode !== 'values') return;
    if (!data) { onLayers(thermalLayerData ? { thermal: thermalLayerData } : {}); return; }
    const rings = selectedCell ? [{ lat: selectedCell.lat, lng: selectedCell.lon, color: ringFade, maxR: 3, speed: 2, period: 1200 }] : NO_ITEMS;
    // Thermal layer: 'on' replaces the value dots and alerts; 'both' keeps the
    // alerts above the thermal cells (the value dots would repeat the colours).
    const thermalOn = thermalLayer !== 'off';
    onLayers({
      points: thermalOn ? NO_ITEMS : valuePoints,
      html: thermalLayer === 'on' ? NO_ITEMS : valueAlerts,
      rings,
      thermal: thermalOn ? thermalLayerData : null,
      onPointClick: selectValuePoint
    });
  }, [mode, data, valuePoints, valueAlerts, selectedCell, thermalLayer, thermalLayerData]); // eslint-disable-line react-hooks/exhaustive-deps

  // Evaluation markers: one per sampled point, built once per result so the
  // globe and the map keep the same DOM elements while the selection moves.
  const evalMarkers = useMemo(() => {
    if (!evalReady) return NO_ITEMS;
    return evaluation.points.map(point => ({
      lat: point.lat,
      lng: point.lon,
      altitude: 0.012,
      key: point.key,
      category: point.category,
      element: () => classMarkerElement({
        category: point.category,
        lat: point.lat,
        lon: point.lon,
        label: `${CATEGORY_TEXT[point.category].label}: ${point.lat.toFixed(1)}°, ${point.lon.toFixed(1)}°${Number.isFinite(point.delta) ? `, ${t('cambio {value}', { value: `${signedNumber(point.delta, evalIndicator.digits)} ${t(evalIndicator.unit)}` })}` : ''}`,
        onSelect: () => selectFromMap(point.key)
      })
    }));
  }, [evaluation.points, evalReady, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode !== 'change') return;
    const rings = selectedPoint ? [{ lat: selectedPoint.lat, lng: selectedPoint.lon, color: ringFade, maxR: 3, speed: 2, period: 1200 }] : NO_ITEMS;
    onLayers({
      html: thermalLayer === 'on' ? NO_ITEMS : evalMarkers,
      rings,
      thermal: thermalLayer !== 'off' ? thermalLayerData : null,
      selectedKey: selectedPoint?.key ?? null
    });
  }, [mode, evalMarkers, selectedPoint, thermalLayer, thermalLayerData]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (mode === 'change' && !evalReady) onLayers(thermalLayerData ? { thermal: thermalLayerData } : {}); }, [mode, evalReady, thermalLayerData]); // eslint-disable-line react-hooks/exhaustive-deps

  function selectFromMap(key) {
    setSelectedKey(key);
    // On phones the panel is below the map: bring the card into view.
    if (window.matchMedia?.('(max-width: 860px), (orientation: landscape) and (max-height: 520px) and (max-width: 1100px)').matches) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }), 60);
  }

  function startDownload() {
    giveDownloadConsent();
    setFetchAllowed(true);
  }

  async function clearCache() {
    await clearAnnualFieldCache();
    clearEvaluationResults();
    forgetDownloadConsent();
    setFetchAllowed(false);
    setComputeOther(false);
    setSelectedKey(null);
    evaluation.retry();
    otherEvaluation.retry();
  }

  useEffect(() => () => onLayers({}), []); // eslint-disable-line react-hooks/exhaustive-deps

  function showSeries(cell) {
    onSelectLocation({ lat: cell.lat, lng: cell.lon ?? cell.lng });
    setTimeout(() => seriesRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }), 50);
  }

  const evalStatus = {
    checking: t('Comprobando datos guardados…'),
    'needs-download': t('Década {decade}: faltan {pending} de {total} años', { decade: decade.label, pending: evaluation.pending ?? '…', total: evaluation.total ?? '…' }),
    loading: t('Evaluando {decade}: {done}/{total} años', { decade: decade.label, done: evaluation.done ?? 0, total: evaluation.total ?? '…' }),
    ready: evalReady ? t('{n} puntos · {decade} frente a 1981–2010', { n: evaluation.summary.total, decade: decade.label }) : '',
    error: evaluation.connectivity ? t('Sin conexión con NASA ({period})', { period: decade.label }) : t('Error en {period}', { period: decade.label }),
    'no-coverage': t('{decade}: sin cobertura NEX', { decade: decade.label })
  }[evaluation.status] ?? '';

  const status = mode === 'change' ? evalStatus : projection.loading
    ? t('Cargando {year} desde NASA THREDDS…', { year: projection.year })
    : projection.error
      ? (projection.connectivity ? t('Sin conexión con NASA ({period})', { period: projection.year }) : t('Sin datos para {year}', { year: projection.year }))
      : data ? t('{n} puntos con datos', { n: data.cells.length }) : '';

  return (
    <>
      <div className="viewport-block">
      <aside className="side-panel" aria-label={t('Predicciones NASA')}>
        <header className="panel-header">
          <h2>{t('Predicciones NASA')}</h2>
          <span className="source-badge source-nasa">NEX-GDDP-CMIP6</span>
        </header>
        <p className="panel-lede">{t('Cómo podría cambiar el clima en el planeta según un modelo climático, y si ese cambio es mayor que las variaciones normales de un año a otro. Proyecciones, no observaciones.')} <HelpButton topic="nex.projections" variant="link" /></p>

        {selection && (
          <PredictionLocation
            selection={selection}
            onLocate={onLocate}
            onSubmitCoordinates={onSubmitCoordinates}
            nearest={mode === 'change' ? nearest : null}
            onShowNearest={() => { setSelectedKey(nearest.key); globeApi.current?.focus(nearest.lat, nearest.lon, 1.6); }}
            onShowSeries={() => seriesRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })}
          />
        )}

        <div className="segmented segmented-full mode-switch" role="radiogroup" aria-label={t('Qué mostrar')}>
          <button type="button" role="radio" aria-checked={mode === 'change'} onClick={() => setMode('change')}>{t('Evaluar el cambio')}</button>
          <button type="button" role="radio" aria-checked={mode === 'values'} onClick={() => setMode('values')}>{t('Valores del año')}</button>
        </div>

        <ThermalControl layer={thermalLayer} onLayer={setThermalLayer} kind={thermalKind} onKind={setThermalKind} />
        {thermal?.cells && <ThermalLegend thermal={thermal} />}
        {thermal?.pending && (
          thermal.pending === 'needs-download' && thermal.reference
            ? (
              <div className="eval-download">
                <p>{t('La anomalía necesita la referencia 1981–2010 de tasmax: faltan {n} de 30 archivos anuales de NASA (unos {mb} MB). Se guardan en este navegador y sirven también para «Evaluar el cambio».', { n: thermal.reference.pending, mb: formatNumber((thermal.reference.pending * estimateAnnualBytes(stride)) / 1e6, 0) })}</p>
                <button type="button" className="secondary-button" onClick={startDownload}>{t('Descargar la referencia')}</button>
              </div>
            )
            : thermal.pending === 'error'
              ? <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={thermal.reference?.retry}>{t('Reintentar')}</button>}>{t('Sin conexión con NASA THREDDS: la capa térmica no se puede completar. No se muestran valores inventados.')}</StatusMessage>
              : <p className="fine-print thermal-pending">{thermalPendingText}</p>
        )}

        <div className="field">
          <span className="field-label field-label-help">{t('Escenario')}
            <span className="help-links">
              <HelpButton topic="nex.ssp245" variant="link">SSP2-4.5</HelpButton>
              <HelpButton topic="nex.ssp585" variant="link">SSP5-8.5</HelpButton>
            </span>
          </span>
          <div className="segmented segmented-full" role="radiogroup" aria-label={t('Escenario de emisiones')}>
            {Object.entries(SCENARIOS).map(([value, item]) => (
              <button key={value} type="button" role="radio" aria-checked={scenario === value} onClick={() => setScenario(value)} style={{ '--accent': item.color }}>
                <i className="scenario-dot" aria-hidden="true" />{item.label}
              </button>
            ))}
          </div>
          <small className="field-hint">{year <= 2014 ? t('Hasta 2014 se muestra la simulación histórica; el escenario se aplica desde 2015.') : t(scenarioInfo.description)}</small>
        </div>

        {mode === 'change' && (
          <div className="field">
            <span className="field-label">{t('Indicador')}</span>
            <div className="choice-list" role="radiogroup" aria-label={t('Indicador evaluado')}>
              {Object.values(EVALUATION_INDICATORS).map(item => (
                <div key={item.id} className="choice-row">
                  <button type="button" role="radio" aria-checked={evalId === item.id} className="choice" onClick={() => setEvalId(item.id)}>
                    <strong>{t(item.label)}</strong>
                    <small>{t(item.long)} · {item.variable}</small>
                  </button>
                  <HelpButton topic={item.helpTopic} />
                </div>
              ))}
            </div>
            <small className="field-hint">{t('Se compara la década {decade} con {reference}', { decade: decade.label, reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}` })} <HelpButton topic="eval.referencePeriod" />. {t('Cambia de década con la barra de años.')}</small>
          </div>
        )}
        {mode === 'values' && (
        <div className="field">
          <span className="field-label">{t('Indicador')}</span>
          <div className="choice-list" role="radiogroup" aria-label={t('Indicador climático')}>
            {Object.values(INDICATORS).map(item => (
              <div key={item.id} className="choice-row">
                <button type="button" role="radio" aria-checked={indicatorId === item.id} className="choice" onClick={() => setIndicatorId(item.id)}>
                  <strong>{t(item.label)}</strong>
                  <small>{item.short} · {item.standard}</small>
                </button>
                <HelpButton topic={`nex.${item.id}`} />
              </div>
            ))}
          </div>
        </div>
        )}

        <div className="field">
          <span className="field-label field-label-help">{t('Densidad de muestreo')} <HelpButton topic="nex.globalSampling" context={{ spacing: GLOBAL_STRIDES[stride] }} /></span>
          <div className="segmented segmented-full" role="radiogroup" aria-label={t('Densidad de muestreo')}>
            {Object.entries(GLOBAL_STRIDES).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={stride === Number(value)} onClick={() => setStride(Number(value))}>{t('Cada {spacing}', { spacing: label })}</button>
            ))}
          </div>
          <small className="field-hint">{t('Un punto de 0,25° cada {spacing}. «Cada 5°» descarga unas cuatro veces más datos por año.', { spacing: GLOBAL_STRIDES[stride] })}</small>
        </div>

        {mode === 'change' && (
          <>
            {evaluation.status === 'checking' && <StatusMessage>{t('Comprobando los datos guardados en este navegador…')}</StatusMessage>}
            {evaluation.status === 'needs-download' && (
              <div className="eval-download">
                <p>{tx('Para evaluar {decade} frente a {reference} faltan {pending} de {total} archivos anuales de NASA ({variable}), unos {mb} MB.', { decade: <b>{decade.label}</b>, reference: <b>{REFERENCE_PERIOD.start}–{REFERENCE_PERIOD.end}</b>, pending: evaluation.pending, total: evaluation.total, variable: evalIndicator.variable, mb: formatNumber((evaluation.pending * estimateAnnualBytes(stride)) / 1e6, 0) })} {evaluation.cached > 0 ? `${t('{n} ya están guardados en este navegador.', { n: evaluation.cached })} ` : ''}{t('Se guardan para no volver a descargarlos; la referencia sirve para todas las décadas y escenarios.')}</p>
                <button type="button" className="primary-button" onClick={startDownload}>{t('Calcular la evaluación')}</button>
              </div>
            )}
            {evaluation.status === 'loading' && (
              <StatusMessage>
                {t('Leyendo NASA THREDDS: {done} de {total} años ({variable}, primero la referencia 1981–2010). Puede tardar varios minutos la primera vez.', { done: evaluation.done, total: evaluation.total, variable: evalIndicator.variable })}
                <progress className="eval-progress" max={evaluation.total} value={evaluation.done} aria-label={t('Años leídos')} />
              </StatusMessage>
            )}
            {evaluation.status === 'error' && (
              <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={evaluation.retry}>{t('Reintentar')}</button>}>
                {evaluation.connectivity
                  ? t('Sin conexión con NASA THREDDS: hay {n} de {total} años disponibles (guardados o leídos) y la descarga se detuvo para no insistir. Esto no significa que NASA no tenga datos. Los años leídos quedan guardados.', { n: evaluation.available ?? evaluation.done, total: evaluation.total })
                  : t('No fue posible completar la evaluación.')}
                <details className="status-details"><summary>{t('Detalle técnico')}</summary>{tm(evaluation.error)}</details>
              </StatusMessage>
            )}
            {evaluation.status === 'error' && evaluation.connectivity && (evaluation.canEvaluateAvailable
              ? <button type="button" className="secondary-button" onClick={evaluation.evaluateAvailable}>{t('Evaluar con los {n} años disponibles', { n: evaluation.available })}</button>
              : <p className="fine-print">{t('Con los años disponibles ({ref} de 30 de referencia y {dec} de 10 de la década) no se alcanza el mínimo del método (24 y 8), así que no se puede evaluar sin conexión. No se muestran resultados incompletos.', { ref: evaluation.availableReference ?? 0, dec: evaluation.availableDecade ?? 0 })}</p>)}
            {evaluation.status === 'no-coverage' && <StatusMessage>{t('NEX-GDDP-CMIP6 empieza en 1950: la década {decade} no tiene datos que evaluar. Elige un año desde 1951.', { decade: decade.label })}</StatusMessage>}

            {selectedPoint && (
              <div ref={detailRef}>
                <EvaluationDetail point={selectedPoint} evaluation={evaluation} indicator={evalIndicator} scenarioLabel={scenarioInfo.label} onClose={() => setSelectedKey(null)} onShowSeries={() => showSeries(selectedPoint)} />
              </div>
            )}
            {selectedKey && evalReady && !selectedPoint && <StatusMessage>{t('El punto seleccionado no tiene datos en esta evaluación.')}</StatusMessage>}

            {evalReady && (
              <EvaluationSummary
                evaluation={evaluation}
                indicator={evalIndicator}
                indicators={EVALUATION_INDICATORS}
                temperature={evalId === 'tx' ? evaluation : otherEvaluation}
                precipitation={evalId === 'pr' ? evaluation : otherEvaluation}
                onComputeOther={() => { setComputeOther(true); if (!fetchAllowed) startDownload(); }}
                scenarioLabel={decade.end <= 2014 ? 'simulación histórica' : scenarioInfo.label}
                onClearCache={clearCache}
                onRetry={evaluation.retry}
              />
            )}

            <EvaluationLegend indicator={evalIndicator} counts={evalReady ? t('En esta evaluación: {high} en rojo, {attention} en naranja, {none} en azul y {insufficient} sin datos suficientes.', evaluation.summary.counts) : null} />

            {evalReady && !selectedPoint && (
              <section className="alert-list" aria-label={t('Puntos con la señal más fuerte')}>
                <h3>{t('Puntos con la señal más fuerte')}</h3>
                <ol>
                  {rankBySignal(evaluation.points, evalIndicator).slice(0, 8).map(point => (
                    <li key={point.key}>
                      <button type="button" onClick={() => { setSelectedKey(point.key); globeApi.current?.focus(point.lat, point.lon, 1.6); }}>
                        <ClassSymbol category={point.category} size={14} />
                        <span>{point.lat.toFixed(1)}°, {point.lon.toFixed(1)}°</span>
                        <b>{signedNumber(point.delta, evalIndicator.digits)} {t(evalIndicator.unit)} · {formatNumber(point.snr, 1)}×</b>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {evalReady && (
              <p className="fine-print panel-provenance">
                {t('Fuente: NASA NEX-GDDP-CMIP6 (THREDDS), {model} {realization}, revisión {revision}. Variable {variable} diaria con las conversiones de la serie de un punto ({conversion}); un valor anual por celda y año. Muestras de una celda de 0,25° cada {spacing}: no son promedios de área. La clasificación es exploratoria y describe un solo modelo: no es una alerta oficial ni un pronóstico.', { model: evaluation.provenance.model, realization: evaluation.provenance.realization, revision: evaluation.provenance.revisions.join(', '), variable: evalIndicator.variable, conversion: evalId === 'tx' ? 'K → °C' : t('kg m⁻² s⁻¹ × 86 400 = mm/día'), spacing: evaluation.provenance.spacing })}
              </p>
            )}
          </>
        )}

        {mode === 'values' && (
          <>
        {projection.loading && <StatusMessage>{t('Leyendo el archivo diario de {year} en NASA THREDDS. Puede tardar un minuto o más.', { year: projection.year })}</StatusMessage>}
        {projection.error && (
          <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={projection.retry}>{t('Reintentar')}</button>}>
            {projection.connectivity
              ? <>{t('Sin conexión con NASA THREDDS para {year}.', { year: projection.year })} {tm(projection.error)} {t('El globo queda sin capa hasta recuperar la conexión: no se inventan valores.')}</>
              : <>{t('No hay datos para mostrar en {year}:', { year: projection.year })} {tm(projection.error)} {t('El globo queda sin capa: no se inventan valores.')}</>}
          </StatusMessage>
        )}

        {data?.stale && (
          <StatusMessage kind="warning" action={<button type="button" className="text-button" onClick={projection.retry}>{t('Reintentar')}</button>}>
            {t('NASA no respondió: copia guardada el {date}.', { date: new Date(data.storedAt).toLocaleDateString(intl) })}
          </StatusMessage>
        )}
        {data && (
          <section className="legend" aria-label={t('Leyenda')}>
            <div className="legend-ramp" style={{ '--ramp': `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(t => colorFor(indicatorId, indicator.scale.min + t * (indicator.scale.max - indicator.scale.min), 1)).join(',')})` }} />
            <div className="legend-scale"><span>{indicator.scale.min} {t(indicator.unit)}</span><span>{indicator.scale.max}+ {t(indicator.unit)}</span></div>
            {indicator.levels.length ? (
              <>
                <ul className="level-counts">
                  {LEVEL_ORDER.map(id => <li key={id}><i style={{ background: LEVEL_COLORS[id] }} />{t(indicator.levels.find(l => l.id === id).label)}: <b>{counts[id]}</b></li>)}
                </ul>
                <p className="fine-print">{t('Umbrales: {thresholds}. Clasificación exploratoria de AetherScope sobre un indicador estándar; no es una alerta oficial. Se marcan en el globo los niveles alto y crítico (máx. {max}).', { thresholds: levelsText(indicatorId), max: MAX_MARKERS })} <HelpButton topic="nex.exploratoryLevels" context={{ thresholds: levelsText(indicatorId) }} variant="link" /></p>
                {markable > MAX_MARKERS && <p className="fine-print">{t('En el globo se marcan {shown} de los {total} puntos de nivel alto o crítico (los de valor más alto); todos cuentan en el recuento de arriba.', { shown: MAX_MARKERS, total: markable })}</p>}
              </>
            ) : <p className="fine-print">{t('Este indicador se muestra sin niveles de riesgo.')}</p>}
          </section>
        )}

        {selectedCell && data && (
          <AlertDetail cell={selectedCell} data={data} indicatorId={indicatorId} scenarioLabel={scenarioInfo.label} onClose={() => setSelectedCell(null)} onShowSeries={() => showSeries(selectedCell)} />
        )}

        {data && alerts.length > 0 && !selectedCell && (
          <section className="alert-list" aria-label={t('Puntos con nivel exploratorio más alto')}>
            <h3>{t('Puntos con valores más altos')}</h3>
            <ol>
              {alerts.slice(0, 8).map(({ cell, level }) => (
                <li key={`${cell.lat},${cell.lon}`}>
                  <button type="button" onClick={() => { setSelectedCell(cell); globeApi.current?.focus(cell.lat, cell.lon, 1.6); }}>
                    <i style={{ background: LEVEL_COLORS[level.id] }} aria-hidden="true" />
                    <span>{cell.lat.toFixed(1)}°, {cell.lon.toFixed(1)}°</span>
                    <b>{formatNumber(cell[indicatorId], indicator.digits)} {t(indicator.unit)}</b>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {data && (
          <p className="fine-print panel-provenance">
            {t('Fuente: NASA NEX-GDDP-CMIP6 (THREDDS, {transport}), {model} {realization}, revisión {revision}, {experiment}, año {year}. Variable tasmax diaria convertida de K a °C; días ≥ {threshold} °C contados por celda. Muestras de una celda de 0,25° cada {spacing}: no son promedios de área. Cobertura 60° S–90° N; sin datos antes de 1950.', { transport: data.transport, model: data.model, realization: data.realization, revision: data.revision, experiment: data.experiment === 'historical' ? t('experimento historical') : scenarioInfo.label, year: data.year, threshold: HOT_DAY_THRESHOLD_C, spacing: data.spacing })} {describeOrigins(summarizeOrigins([data]), locale).join(' ')}
          </p>
        )}
          </>
        )}
      </aside>

      {(thermal?.cells || thermalStageText || (mode === 'change' && evalReady && thermalLayer !== 'on')) && (
        <div className="stage-key">
          {thermal?.cells && <ThermalLegend thermal={thermal} compact />}
          {thermalStageText && <p className="thermal-stage-status" role="status">{thermalStageText}</p>}
          {mode === 'change' && evalReady && thermalLayer !== 'on' && <EvaluationLegend indicator={evalIndicator} compact />}
        </div>
      )}

      <div className="year-dock">
        <YearScroller year={year} onCommit={setYear} scenarioLabel={scenarioInfo.label} scenarioColor={scenarioInfo.color} status={status} eraHelp={draftYear => <HelpButton topic={draftYear <= 2014 ? 'nex.historical' : 'nex.projections'} />} />
      </div>
      </div>

      <section className="section-below" ref={seriesRef} aria-label={t('Serie temporal del punto seleccionado')}>
        {location
          ? <NexGddpProjection key={`${location.latitude},${location.longitude}`} location={location} />
          : <div className="analysis-empty"><h2>{t('Serie de un punto')}</h2><p>{t('Selecciona un punto en el globo o en la lista para consultar su serie anual 1950–2100 con datos diarios de NEX-GDDP-CMIP6.')}</p></div>}
      </section>
    </>
  );
}
