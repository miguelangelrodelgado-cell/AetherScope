import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { FlaskConical, Pause, Play, RotateCcw } from 'lucide-react';
import EcoImpactPanel from '../ecosim/EcoImpactPanel.jsx';
import { localChangeFromGlobal } from '../../ecosim/impact.js';
import { useI18n } from '../../i18n/index.jsx';
import { formatNumber } from '../charts/scale.js';
import { prefersReducedMotion } from '../GlobeView.jsx';
import { ANOMALY_STOPS, gradientCss, thermalColor } from '../../science/thermalField.js';
import { THERMAL_STYLE } from '../predictions/thermalStyle.js';
import {
  BAND_GEOMETRIES, CURRENT_WARMING, GLOBAL_LIMITS, HORIZONS, LAT_BANDS, PRESETS, REFERENCES, SIM_SCALE,
  areaMean, bandChanges, clampGlobal, deltaAtYear, describeLevel, extremesFor, fromPreindustrial, seaIceNote, toPreindustrial
} from '../../science/globalSimulation.js';

const DEFAULTS = { referenceId: 'preindustrial', target: 2, contrast: 1, horizon: 2100 };
const GEOMETRY_KEY = 'sim-latitude-bands-5';
const PUSH_INTERVAL_MS = 80;   // globe / map updates while a slider is dragged
const STEP_MS = 100;           // timeline playback: one year every 100 ms

const signed = (value, digits = 1) => `${value > 0.049 ? '+' : value < -0.049 ? '−' : ''}${formatNumber(Math.abs(value), digits)}`;
const bandName = band => {
  const hemi = value => (value < 0 ? 'S' : value > 0 ? 'N' : '');
  return band.south >= 0 || band.north <= 0
    ? `${Math.abs(band.south)}–${Math.abs(band.north)}° ${hemi(band.center)}`
    : `${Math.abs(band.south)}° S–${band.north}° N`;
};

function SimLegend({ relation, compact = false }) {
  const { t } = useI18n();
  return (
    <section className={`thermal-legend${compact ? ' is-compact' : ''}`} aria-label={t('Leyenda de la simulación')}>
      <p className="thermal-legend-title">{t('Cambio hipotético por latitud {relation} (°C)', { relation })}</p>
      <div className="thermal-ramp" style={{ background: gradientCss(ANOMALY_STOPS) }} aria-hidden="true" />
      <div className="thermal-ticks">
        {SIM_SCALE.ticks.map((value, index) => (
          <span key={value} style={{ left: `${((value - SIM_SCALE.min) / (SIM_SCALE.max - SIM_SCALE.min)) * 100}%` }}>
            {index === 0 ? '≤ ' : ''}{signed(value, 0)}{index === SIM_SCALE.ticks.length - 1 ? ' ≥' : ''}
          </span>
        ))}
      </div>
      {!compact && <p className="fine-print">{t('Los valores fuera de ±6 °C se dibujan con el color del extremo.')} {t('Simulación hipotética: no son datos observados ni proyecciones de NASA.')}</p>}
    </section>
  );
}

/**
 * «Planeta»: hypothetical global temperature change spread over latitude
 * bands with an illustrative pattern. Educational; not a model or forecast.
 */
export default function GlobalSimulator({ onLayers, globeApi, modeSwitch, location = null }) {
  const { t, locale } = useI18n();
  const reduced = prefersReducedMotion();
  const [referenceId, setReferenceId] = useState(DEFAULTS.referenceId);
  const [target, setTarget] = useState(DEFAULTS.target);
  const [contrast, setContrast] = useState(DEFAULTS.contrast);
  const [horizon, setHorizon] = useState(DEFAULTS.horizon);
  const [year, setYear] = useState(DEFAULTS.horizon);
  const [playing, setPlaying] = useState(false);
  const [presetId, setPresetId] = useState('moderate');

  const reference = REFERENCES[referenceId];
  // «respecto a 1850–1900» / «respecto al nivel actual»
  const relation = t(referenceId === 'preindustrial' ? 'respecto a 1850–1900' : 'respecto al nivel actual');
  // Value at the year shown (illustrative linear path from today's level).
  // The sliders follow the pointer at once; the readouts, the effects and the
  // globe use deferred copies, so a slow device stays responsive while dragging.
  const deferredTarget = useDeferredValue(target);
  const deferredContrast = useDeferredValue(contrast);
  const deferredYear = useDeferredValue(year);
  const shown = useMemo(() => deltaAtYear({ target: deferredTarget, referenceId, year: deferredYear, horizon }), [deferredTarget, referenceId, deferredYear, horizon]);
  const level = toPreindustrial(shown, referenceId);              // above 1850–1900
  const changes = useMemo(() => bandChanges(shown, deferredContrast), [shown, deferredContrast]);
  const range = [Math.min(...changes), Math.max(...changes)];
  // 0.25: local change at the chosen point for «Impacto ecológico».
  const localChange = useMemo(() => (location ? localChangeFromGlobal({ shown, contrast: deferredContrast, referenceId, latitude: location.latitude }) : null), [location?.latitude, shown, deferredContrast, referenceId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { globeApi.current?.view?.({ lat: 25, lng: 0, altitude: 2.4 }); }, [globeApi]);

  // ---- Layer for the globe and the map: fixed bands, new colours only ----
  const cells = useMemo(() => LAT_BANDS.map((band, i) => ({
    lat: band.center,
    lon: 0,
    band,
    value: changes[i],
    geometry: BAND_GEOMETRIES[i],
    color: thermalColor(changes[i], SIM_SCALE, ANOMALY_STOPS, 1)
  })), [changes]);
  const labelFor = useMemo(() => cell => `<div class="globe-tooltip"><b>${signed(cell.value)} °C</b> · ${t('hipotético')}<br/>${t('Banda de latitud {band}', { band: bandName(cell.band) })}<br/><i>${t('Simulación hipotética: patrón ilustrativo por latitud')}</i></div>`, [locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastPush = useRef(0);
  useEffect(() => {
    const push = () => {
      lastPush.current = performance.now();
      onLayers({ thermal: { cells, opacity: THERMAL_STYLE.opacity.on, labelFor, geometryKey: GEOMETRY_KEY } });
    };
    const wait = PUSH_INTERVAL_MS - (performance.now() - lastPush.current);
    if (wait <= 0) { push(); return undefined; }
    const timer = setTimeout(push, wait);
    return () => clearTimeout(timer);
  }, [cells, labelFor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onLayers({}), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Timeline playback (one year per step) ----
  useEffect(() => {
    if (!playing) return undefined;
    if (reduced) { setYear(horizon); setPlaying(false); return undefined; }
    const timer = setInterval(() => {
      setYear(value => {
        if (value >= horizon) { setPlaying(false); return horizon; }
        return value + 1;
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, horizon, reduced]);

  function applyPreset(preset) {
    setPresetId(preset.id);
    setTarget(clampGlobal(fromPreindustrial(preset.level, referenceId)));
    setYear(horizon);
    setPlaying(false);
  }
  function changeReference(next) {
    // Keep the same physical warming; only the way it is expressed changes.
    setTarget(value => clampGlobal(fromPreindustrial(toPreindustrial(value, referenceId), next)));
    setReferenceId(next);
  }
  function reset() {
    setReferenceId(DEFAULTS.referenceId); setTarget(DEFAULTS.target); setContrast(DEFAULTS.contrast);
    setHorizon(DEFAULTS.horizon); setYear(DEFAULTS.horizon); setPlaying(false); setPresetId('moderate');
  }

  const extremes = extremesFor(level);
  const seaIce = seaIceNote(level);
  const row = r => t('a {level} °C: calor extremo de una vez cada 10 años, {heat} veces más frecuente (+{plus} °C de intensidad); lluvias intensas, {rain} veces; sequías agrícolas en regiones que se secan, {drought} veces', { level: formatNumber(r.level, r.level % 1 ? 1 : 0), heat: formatNumber(r.heat, 1), plus: formatNumber(r.heatPlus, 1), rain: formatNumber(r.rain, 1), drought: formatNumber(r.drought, 1) });
  const preset = PRESETS.find(item => item.id === presetId);

  return (
    <div className="viewport-block">
      <aside className="side-panel" aria-label={t('Simulación')}>
        <header className="panel-header">
          <h2>{t('Simulación')}</h2>
          <span className="source-badge source-sim"><FlaskConical size={12} aria-hidden="true" /> {t('Hipotética')}</span>
        </header>
        {modeSwitch}
        <p className="sim-banner sim-banner-strong" role="note">
          <b>{t('SIMULACIÓN HIPOTÉTICA.')}</b> {t('Tú eliges el cambio de temperatura global. No son datos observados ni proyecciones de NASA; no usa ni modifica los datos NEX-GDDP-CMIP6 y no se mezcla con las evaluaciones de Predicciones NASA.')}
        </p>

        <div className="field">
          <span className="field-label">{t('Escenarios de ejemplo')}</span>
          <div className="sim-presets" role="radiogroup" aria-label={t('Escenarios de ejemplo')}>
            {PRESETS.map(item => (
              <button key={item.id} type="button" role="radio" aria-checked={presetId === item.id} onClick={() => applyPreset(item)}>
                <b>{t(item.label)}</b>
                <small>{signed(item.level)} °C {t('sobre 1850–1900')}</small>
              </button>
            ))}
          </div>
          <p className="fine-print">{preset ? `${t(preset.description)} ` : ''}{t('Son ejemplos para experimentar, no predicciones oficiales.')}</p>
        </div>

        <div className="field">
          <span className="field-label">{t('Referencia')}</span>
          <div className="segmented segmented-full segmented-quiet" role="radiogroup" aria-label={t('Referencia')}>
            {Object.values(REFERENCES).map(item => (
              <button key={item.id} type="button" role="radio" aria-checked={referenceId === item.id} onClick={() => changeReference(item.id)}>{t(item.label)}</button>
            ))}
          </div>
        </div>

        <div className="field slider-field">
          <label className="field-label" htmlFor="gsim-t">{t('Temperatura global hipotética ({relation})', { relation })}</label>
          <div className="slider-row">
            <input id="gsim-t" type="range" min={GLOBAL_LIMITS.min} max={GLOBAL_LIMITS.max} step={GLOBAL_LIMITS.step} value={target}
              onChange={event => { setTarget(clampGlobal(Number(event.target.value))); setPresetId(null); }} aria-valuetext={`${signed(target)} °C`} />
            <input type="number" aria-label={t('Temperatura global hipotética (°C)')} min={GLOBAL_LIMITS.min} max={GLOBAL_LIMITS.max} step={GLOBAL_LIMITS.step} value={target}
              onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next)) { setTarget(clampGlobal(next)); setPresetId(null); } }} />
            <span className="slider-unit">°C</span>
          </div>
        </div>

        <div className="field slider-field">
          <label className="field-label" htmlFor="gsim-c">{t('Intensidad del contraste regional')}</label>
          <div className="slider-row">
            <input id="gsim-c" type="range" min={0} max={100} step={5} value={Math.round(contrast * 100)} onChange={event => setContrast(Number(event.target.value) / 100)} aria-valuetext={`${Math.round(contrast * 100)} %`} />
            <output htmlFor="gsim-c" className="slider-output">{Math.round(contrast * 100)} %</output>
          </div>
          <p className="fine-print">{t('0 %: el mismo cambio en todas las latitudes. 100 %: patrón ilustrativo completo (el norte y el Ártico se calientan más). El promedio global no cambia.')}</p>
        </div>

        <div className="field">
          <span className="field-label">{t('Horizonte de la trayectoria')}</span>
          <div className="segmented segmented-full segmented-quiet" role="radiogroup" aria-label={t('Horizonte de la trayectoria')}>
            {HORIZONS.map(value => (
              <button key={value} type="button" role="radio" aria-checked={horizon === value} onClick={() => { setHorizon(value); setYear(value); setPlaying(false); }}>{value}</button>
            ))}
          </div>
          <div className="slider-row sim-year-row">
            <button type="button" className="icon-round" onClick={() => { if (!playing && year >= horizon) setYear(CURRENT_WARMING.year); setPlaying(value => !value); }} aria-label={playing ? t('Pausar la trayectoria') : t('Reproducir la trayectoria')}>
              {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            </button>
            <input type="range" min={CURRENT_WARMING.year} max={horizon} step={1} value={year} onChange={event => { setYear(Number(event.target.value)); setPlaying(false); }} aria-label={t('Año mostrado')} />
            <output className="slider-output">{year}</output>
          </div>
          <p className="fine-print">{t('Trayectoria lineal ilustrativa desde el nivel actual (≈ {now} °C sobre 1850–1900 en {year}) hasta el valor elegido en {horizon}. No es una proyección.', { now: formatNumber(CURRENT_WARMING.value, 1), year: CURRENT_WARMING.year, horizon })}</p>
        </div>

        <div className="sim-actions">
          <button type="button" className="secondary-button" onClick={reset}><RotateCcw size={15} aria-hidden="true" /> {t('Restablecer')}</button>
        </div>

        <div className="sim-readout gsim-readout" aria-live="polite">
          <div>
            <span>{t('Temperatura global hipotética en {year}', { year })}</span>
            <strong style={{ color: thermalColor(shown, SIM_SCALE, ANOMALY_STOPS, 1) }}>{signed(shown)} °C</strong>
            <small>{relation}{referenceId !== 'preindustrial' && ` · ${t('≈ {value} °C sobre 1850–1900', { value: signed(level) })}`}</small>
          </div>
          <div>
            <span>{t('Por latitud (ilustrativo)')}</span>
            <b>{t('de {min} a {max} °C', { min: signed(range[0]), max: signed(range[1]) })}</b>
            <small>{t('promedio global: {mean} °C', { mean: signed(areaMean(changes)) })}</small>
          </div>
        </div>
        <p className="sim-level-text">{t(describeLevel(level))}</p>

        <SimLegend relation={relation} />

        <section className="gsim-effects" aria-label={t('Posibles efectos asociados')}>
          <h3>{t('Qué evalúa la ciencia para este nivel de calentamiento')}</h3>
          <p className="fine-print">{t('Promedios sobre la tierra emergida de todo el planeta, respecto a 1850–1900 (IPCC AR6, Grupo I, figura SPM.6). Un evento «de una vez cada 10 años» es el que ocurría con esa frecuencia en 1850–1900.')}</p>
          <ul>
            {extremes.exact && <li>{row(extremes.exact)}.</li>}
            {extremes.below && <><li>{t('Entre los niveles evaluados de {a} y {b} °C:', { a: formatNumber(extremes.below.level, extremes.below.level % 1 ? 1 : 0), b: formatNumber(extremes.above.level, 0) })}</li><li>{row(extremes.below)};</li><li>{row(extremes.above)}.</li></>}
            {extremes.beyond && <><li>{t('Por encima de 4 °C, el nivel más alto de esta figura. Valores a 4 °C (con más calentamiento serían mayores):')}</li><li>{row(extremes.beyond)}.</li></>}
            {extremes.under && <li>{level < 0 ? t('Más frío que en 1850–1900: estos indicadores no se evalúan para enfriamientos.') : t('Por debajo de 1 °C, el nivel más bajo evaluado en esta figura.')}</li>}
            {seaIce && <li>{t(seaIce)}</li>}
          </ul>
          <p className="fine-print">{t('La temperatura global es un promedio: cada región cambia de forma distinta. Sobre la tierra el calentamiento es mayor que sobre el océano, y el Ártico se calienta varias veces más que la media. Para cambios regionales con base en datos, consulta Predicciones NASA.')}</p>
        </section>

        <EcoImpactPanel
          location={location}
          change={localChange}
          scenario={t('Escenario: {value} °C global {relation} en {year}, contraste regional {contrast} %.', { value: signed(shown), relation, year, contrast: Math.round(deferredContrast * 100) })}
        />

        <details className="source-method">
          <summary>{t('Cómo se calcula y limitaciones')}</summary>
          <div>
            <ul className="rules-list">
              <li>{t('Valor global: el que eliges, respecto a la referencia. «Nivel actual» = {value} °C sobre 1850–1900 (OMM, Estado del clima mundial 2024: {min}–{max} °C).', { value: formatNumber(CURRENT_WARMING.value, 1), min: formatNumber(CURRENT_WARMING.range[0], 2), max: formatNumber(CURRENT_WARMING.range[1], 2) })}</li>
              <li>{t('Reparto por latitud: bandas de 5°, cada una con el valor global multiplicado por un factor ilustrativo que crece hacia el norte (hasta unas 2,3 veces en el Ártico). Los factores se ajustan para que el promedio ponderado por área sea exactamente el valor global.')}</li>
              <li>{t('El patrón es una simplificación basada en conclusiones cualitativas del IPCC AR6 (más calentamiento en tierra y en latitudes altas del norte; el Ártico, de dos a cuatro veces la media). No incluye diferencias entre tierra y océano ni por longitud, y no procede de ningún modelo.')}</li>
              <li>{t('Trayectoria temporal: interpolación lineal ilustrativa entre el nivel actual y el valor elegido en el horizonte.')}</li>
              <li>{t('Efectos: valores publicados por el IPCC para niveles de calentamiento global concretos; no se calculan aquí.')}</li>
            </ul>
          </div>
        </details>
      </aside>
      <div className="stage-key sim-key"><SimLegend relation={relation} compact /></div>
    </div>
  );
}
