import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlaskConical, Pause, Play, RotateCcw } from 'lucide-react';
import useCurrentWeather from '../hooks/useCurrentWeather.js';
import { SIM_LIMITS, TEMPERATURE_BANDS, circlePolygon, effectsFor, stepToward, RAMP_DEGREES_PER_SECOND } from '../science/simulationRules.js';
import { formatNumber } from '../components/charts/scale.js';
import { prefersReducedMotion } from '../components/GlobeView.jsx';
import { useI18n } from '../i18n/index.jsx';
import GlobalSimulator from '../components/simulation/GlobalSimulator.jsx';
import EcoImpactPanel from '../components/ecosim/EcoImpactPanel.jsx';
import { localChangeFromRegion } from '../ecosim/impact.js';

const DEFAULT_START = 15;

function NumberSlider({ id, label, value, onChange, limits }) {
  const { t } = useI18n();
  const unit = t(limits.unit);
  return (
    <div className="field slider-field">
      <label className="field-label" htmlFor={`${id}-range`}>{label}</label>
      <div className="slider-row">
        <input id={`${id}-range`} type="range" min={limits.min} max={limits.max} step={limits.step} value={value} onChange={event => onChange(Number(event.target.value))} />
        <input type="number" aria-label={`${label} (${unit})`} min={limits.min} max={limits.max} step={limits.step} value={value}
          onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(Math.max(limits.min, Math.min(limits.max, next))); }} />
        <span className="slider-unit">{unit}</span>
      </div>
    </div>
  );
}

/** Local lab (unchanged since 0.10): a region around the chosen place. */
function RegionSimulator({ location, onLayers, globeApi, modeSwitch }) {
  const weather = useCurrentWeather(location);
  const reference = Number.isFinite(weather.data?.temperature) ? weather.data.temperature : null;
  const start = reference ?? DEFAULT_START;
  const [target, setTarget] = useState(45);
  const [humidity, setHumidity] = useState(50);
  // 0.25: the starting humidity (50 %) is a control default, not a value of
  // the place: «Impacto ecológico» applies humidity only once it is moved.
  const [humidityTouched, setHumidityTouched] = useState(false);
  const [precipitation, setPrecipitation] = useState(0);
  const [radiusKm, setRadiusKm] = useState(600);
  const [current, setCurrent] = useState(start);
  const [running, setRunning] = useState(false);
  const frame = useRef(null);
  const reduced = prefersReducedMotion();
  const { t, locale } = useI18n();

  // New place or new reference value: go back to the starting point.
  useEffect(() => { setCurrent(start); setRunning(false); }, [location?.latitude, location?.longitude, start]);
  useEffect(() => { if (location) globeApi.current?.focus(location.latitude, location.longitude, 1.9); }, [location?.latitude, location?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!running) return undefined;
    if (reduced) { setCurrent(target); setRunning(false); return undefined; }
    let last = performance.now();
    const tick = now => {
      const seconds = (now - last) / 1000;
      last = now;
      setCurrent(value => stepToward(value, target, seconds));
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [running, target, reduced]);

  useEffect(() => { if (running && current === target) setRunning(false); }, [running, current, target]);

  const effects = useMemo(() => effectsFor({ temperature: current, humidity, precipitation }), [current, humidity, precipitation]);
  // 0.25: local change for «Impacto ecológico» (the displayed temperature, so it follows «Iniciar»).
  const referenceHumidity = Number.isFinite(weather.data?.humidity) ? weather.data.humidity : null;
  const localChange = useMemo(() => localChangeFromRegion({ simulated: current, reference, humidity: humidityTouched ? humidity : null, referenceHumidity }), [current, reference, humidity, humidityTouched, referenceHumidity]);

  useEffect(() => {
    if (!location) { onLayers({}); return; }
    const geometry = circlePolygon(location.latitude, location.longitude, radiusKm);
    const label = `<div class="globe-tooltip"><b>${t('Simulación hipotética')}</b><br/>${formatNumber(current)} °C</div>`;
    const polygons = [{ geometry, cap: effects.color, side: 'rgba(0,0,0,0)', stroke: 'rgba(255,255,255,0.35)', altitude: 0.006, label }];
    if (effects.frost > 0) polygons.push({ geometry, cap: `rgba(240,250,255,${(0.15 + 0.6 * effects.frost).toFixed(2)})`, side: `rgba(220,240,255,${(0.4 * effects.frost).toFixed(2)})`, stroke: 'rgba(255,255,255,0.8)', altitude: 0.006 + 0.012 * effects.frost, label });
    if (effects.haze > 0) polygons.push({ geometry, cap: `rgba(255,170,90,${(0.12 + 0.25 * effects.haze).toFixed(2)})`, side: 'rgba(0,0,0,0)', stroke: 'rgba(0,0,0,0)', altitude: 0.03, label });
    const degrees = radiusKm / 111;
    const rings = [];
    if (effects.heat > 0 && !reduced) rings.push({ lat: location.latitude, lng: location.longitude, color: t => `rgba(255,${Math.round(90 - 60 * effects.heat)},40,${(1 - t) * (0.5 + 0.5 * effects.heat)})`, maxR: degrees * (1 + effects.heat), speed: 1 + 3 * effects.heat, period: 900 - 500 * effects.heat });
    if ((effects.rain > 0 || effects.snow > 0) && !reduced) {
      const snow = effects.snow > 0;
      rings.push({ lat: location.latitude, lng: location.longitude, color: t => (snow ? `rgba(255,255,255,${0.8 * (1 - t)})` : `rgba(90,170,255,${0.8 * (1 - t)})`), maxR: degrees * 0.9, speed: 0.6 + Math.max(effects.rain, effects.snow), period: 1400 - 800 * Math.max(effects.rain, effects.snow) });
    }
    onLayers({ polygons, rings });
  }, [location, radiusKm, current, effects, reduced, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => onLayers({}), []); // eslint-disable-line react-hooks/exhaustive-deps

  function reset() {
    setRunning(false);
    setTarget(45);
    setHumidity(50);
    setHumidityTouched(false);
    setPrecipitation(0);
    setRadiusKm(600);
    setCurrent(start);
  }

  const progress = target === start ? 100 : Math.round(Math.min(1, Math.abs(current - start) / Math.abs(target - start)) * 100);

  return (
    <div className="viewport-block">
    <aside className="side-panel" aria-label={t('Simulación')}>
      <header className="panel-header">
        <h2>{t('Simulación')}</h2>
        <span className="source-badge source-sim"><FlaskConical size={12} aria-hidden="true" /> {t('Hipotética')}</span>
      </header>
      {modeSwitch}
      <p className="sim-banner" role="note">
        {t('Laboratorio visual. Los valores los introduces tú: no son datos de NASA, no modifican ninguna serie real y no son predicciones.')}
      </p>

      {!location ? (
        <div className="place-empty"><p><strong>{t('Elige una ubicación.')}</strong> {t('Haz clic sobre el globo o usa el buscador para situar la región de la simulación.')}</p></div>
      ) : (
        <>
          <div className="sim-place">
            <strong>{t(location.name)}</strong>
            <span>{location.latitude.toFixed(3)}°, {location.longitude.toFixed(3)}°</span>
            <small>
              {t('Punto de partida:')} {reference != null
                ? t('{value} °C, temperatura actual estimada por Open-Meteo (dato real de referencia).', { value: formatNumber(reference) })
                : weather.loading ? t('consultando la temperatura actual…') : t('{value} °C (valor fijo; no se pudo obtener la temperatura actual).', { value: DEFAULT_START })}
            </small>
          </div>

          <div className="sim-readout" aria-live="polite">
            <div>
              <span>{t('Temperatura simulada')}</span>
              <strong style={{ color: effects.color.replace(/,[\d.]+\)$/, ',1)') }}>{formatNumber(current)} °C</strong>
            </div>
            <div>
              <span>{t('Efecto visual')}</span>
              <b>{t(effects.band.label)}</b>
            </div>
            <div className="status-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
          </div>

          <NumberSlider id="sim-t" label={t('Temperatura objetivo')} value={target} onChange={value => { setTarget(value); }} limits={SIM_LIMITS.temperature} />
          <NumberSlider id="sim-h" label={t('Humedad relativa')} value={humidity} onChange={value => { setHumidity(value); setHumidityTouched(true); }} limits={SIM_LIMITS.humidity} />
          <NumberSlider id="sim-p" label={t('Precipitación')} value={precipitation} onChange={setPrecipitation} limits={SIM_LIMITS.precipitation} />
          <NumberSlider id="sim-r" label={t('Radio de la región')} value={radiusKm} onChange={setRadiusKm} limits={SIM_LIMITS.radiusKm} />

          <div className="sim-actions">
            {running
              ? <button type="button" className="primary-button" onClick={() => setRunning(false)}><Pause size={15} aria-hidden="true" /> {t('Detener')}</button>
              : <button type="button" className="primary-button" onClick={() => setRunning(true)} disabled={current === target}><Play size={15} aria-hidden="true" /> {t('Iniciar')}</button>}
            <button type="button" className="secondary-button" onClick={reset}><RotateCcw size={15} aria-hidden="true" /> {t('Restablecer')}</button>
          </div>

          <dl className="effect-meters">
            {[['Hielo y escarcha', effects.frost], ['Ondas de calor', effects.heat], ['Lluvia', effects.rain], ['Nieve', effects.snow], ['Bruma húmeda', effects.haze]].map(([label, value]) => (
              <div key={label}><dt>{t(label)}</dt><dd><span style={{ width: `${Math.round(value * 100)}%` }} /></dd></div>
            ))}
          </dl>
        </>
      )}

      <EcoImpactPanel
        location={location}
        change={localChange}
        scenario={reference != null ? t('Escenario: {value} °C simulados frente a {reference} °C actuales (Open-Meteo); humedad {humidity} %.', { value: formatNumber(current), reference: formatNumber(reference), humidity }) : null}
        missingChange={!weather.loading && reference == null ? t('No se obtuvo la temperatura actual del lugar (Open-Meteo): sin ella no se puede calcular el cambio local.') : null}
      />

      <details className="source-method">
        <summary>{t('Reglas de la simulación y limitaciones')}</summary>
        <div>
          <p>{t('La simulación no es un modelo físico ni climático: no calcula transferencia de calor, atmósfera ni retroalimentaciones. Solo traduce los valores elegidos a efectos visuales con estas reglas:')}</p>
          <ul className="rules-list">
            {TEMPERATURE_BANDS.map(band => <li key={band.id}><b>{t(band.label)}</b> ({Number.isFinite(band.max) ? t('hasta {max} °C', { max: band.max }) : t('por encima de 50 °C')}): {t(band.description)}</li>)}
            <li>{t('Capa de hielo: opacidad proporcional al frío por debajo de 0 °C, completa a −30 °C.')}</li>
            <li>{t('Ondas de calor: empiezan a 35 °C y alcanzan su intensidad máxima a 55 °C.')}</li>
            <li>{t('Lluvia o nieve (según la temperatura sea mayor o menor de 0 °C): intensidad proporcional a la precipitación, máxima a 50 mm/día.')}</li>
            <li>{t('Bruma húmeda: con 30 °C o más y humedad relativa de al menos 60 %.')}</li>
            <li>{t('«Iniciar» cambia la temperatura mostrada {rate} °C por segundo hasta el objetivo; con movimiento reducido el cambio es inmediato.', { rate: RAMP_DEGREES_PER_SECOND })}</li>
          </ul>
          <p>{t('Las bandas son categorías visuales y no umbrales fisiológicos ni oficiales. Para escenarios con base científica, consulta Predicciones NASA.')}</p>
        </div>
      </details>
    </aside>
    </div>
  );
}

/**
 * Simulación: «Planeta» (hypothetical global temperature, 0.18) or «Región»
 * (the local lab). Both are hypothetical; neither reads or changes NASA data.
 */
export default function SimulationSection({ location, onLayers, globeApi, quality }) {
  const { t } = useI18n();
  const [mode, setMode] = useState('planet');
  const modeSwitch = (
    <div className="segmented segmented-full sim-mode" role="radiogroup" aria-label={t('Tipo de simulación')}>
      <button type="button" role="radio" aria-checked={mode === 'planet'} onClick={() => setMode('planet')}>{t('Planeta')}</button>
      <button type="button" role="radio" aria-checked={mode === 'region'} onClick={() => setMode('region')}>{t('Región local')}</button>
    </div>
  );
  return mode === 'planet'
    ? <GlobalSimulator key="planet" onLayers={onLayers} globeApi={globeApi} modeSwitch={modeSwitch} quality={quality} location={location} />
    : <RegionSimulator key="region" location={location} onLayers={onLayers} globeApi={globeApi} modeSwitch={modeSwitch} />;
}
