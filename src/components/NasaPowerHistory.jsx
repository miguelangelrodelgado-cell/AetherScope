import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { getNasaPowerMonthly } from '../services/nasaPower.js';
import ModuleHeader from './ui/ModuleHeader.jsx';
import SourceStrip from './ui/SourceStrip.jsx';
import StatusMessage from './ui/StatusMessage.jsx';
import SavedCopyNote from './SavedCopyNote.jsx';
import Stat from './ui/Stat.jsx';
import TimeSeriesChart from './charts/TimeSeriesChart.jsx';
import { formatNumber } from './charts/scale.js';
import { useI18n, intlLocale } from '../i18n/index.jsx';

const FIRST_YEAR = 1981;
const LAST_COMPLETE_YEAR = new Date().getFullYear() - 1;

function formatMonth(row, options = { month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat(intlLocale(), { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(row.year, row.month - 1, 1)));
}

function meanOf(rows, key) {
  const values = rows.map(row => row[key]).filter(Number.isFinite);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

// NASA POWER returns "C" for Celsius; show it with the degree sign without
// changing the value or the unit.
const displayUnit = unit => (unit === 'C' ? '°C' : unit);

export default function NasaPowerHistory({ location }) {
  const { t, tm } = useI18n();
  const defaultStart = Math.max(FIRST_YEAR, LAST_COMPLETE_YEAR - 9);
  const [yearRange, setYearRange] = useState({ start: String(defaultStart), end: String(LAST_COMPLETE_YEAR) });
  const [appliedRange, setAppliedRange] = useState({ start: defaultStart, end: LAST_COMPLETE_YEAR });
  const [dataState, setDataState] = useState({ data: null, loading: false, error: '' });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!location) return undefined;
    const controller = new AbortController();
    setDataState({ data: null, loading: true, error: '' });
    getNasaPowerMonthly(location.latitude, location.longitude, appliedRange.start, appliedRange.end, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setDataState({ data, loading: false, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted && error.name !== 'AbortError') {
          setDataState({ data: null, loading: false, error: error.message || 'No fue posible consultar NASA POWER.' });
        }
      });
    return () => controller.abort();
  }, [location?.latitude, location?.longitude, appliedRange.start, appliedRange.end, retry]);

  const data = dataState.data;
  const rows = data?.rows ?? [];
  const units = data?.units ?? {};
  const tempUnit = displayUnit(units.temperature || '°C');
  const meanTemperature = meanOf(rows, 'mean');
  const meanHumidity = meanOf(rows, 'humidity');
  const meanWind = meanOf(rows, 'windSpeed');
  const wettestMonth = useMemo(() => rows.filter(row => Number.isFinite(row.precipitationRate))
    .reduce((best, row) => !best || row.precipitationRate > best.precipitationRate ? row : best, null), [rows]);
  const missingTotal = data ? Object.values(data.missingValues || {}).reduce((sum, value) => sum + value, 0) : 0;

  function submitRange(event) {
    event.preventDefault();
    const start = Number(yearRange.start);
    const end = Number(yearRange.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < FIRST_YEAR || end > LAST_COMPLETE_YEAR || start > end) {
      setDataState({ data: null, loading: false, error: { key: 'Introduce un intervalo de años válido entre {first} y {last}.', params: { first: FIRST_YEAR, last: LAST_COMPLETE_YEAR } } });
      return;
    }
    setAppliedRange({ start, end });
  }

  const xLabel = rows.length > 36 ? row => String(row.year) : row => formatMonth(row, { month: 'short', year: '2-digit' });

  return (
    <section className="module" aria-labelledby="power-title">
      <ModuleHeader
        id="power-title"
        kind="nasa"
        title={t('Clima mensual')}
        description={t('Series mensuales desde {first} para comparar años y reconocer patrones de largo plazo en {place}.', { first: FIRST_YEAR, place: t(location.name) })}
        source="NASA POWER"
      />

      <form className="controls" onSubmit={submitRange}>
        <label><span>{t('Año inicial')}</span><input type="number" min={FIRST_YEAR} max={LAST_COMPLETE_YEAR} value={yearRange.start} onChange={event => setYearRange(current => ({ ...current, start: event.target.value }))} /></label>
        <label><span>{t('Año final')}</span><input type="number" min={FIRST_YEAR} max={LAST_COMPLETE_YEAR} value={yearRange.end} onChange={event => setYearRange(current => ({ ...current, end: event.target.value }))} /></label>
        <button type="submit" className="primary-button" disabled={dataState.loading}><CalendarRange size={15} aria-hidden="true" /> {t('Consultar años')}</button>
        <span className="controls-hint">{t('Disponible: {first}–{last} (último año completo).', { first: FIRST_YEAR, last: LAST_COMPLETE_YEAR })}</span>
      </form>

      {dataState.loading && <StatusMessage>{t('Consultando el archivo mensual de NASA POWER…')}</StatusMessage>}
      {dataState.error && <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={() => setRetry(v => v + 1)}>{t('Reintentar')}</button>}>{typeof dataState.error === 'string' ? tm(dataState.error) : t(dataState.error.key, dataState.error.params)}</StatusMessage>}

      {data && (
        <>
          <SavedCopyNote copy={data.copy} source="NASA POWER" onRetry={() => setRetry(v => v + 1)} />
          <dl className="stats">
            <Stat label={t('Temperatura media')} value={formatNumber(meanTemperature)} unit={tempUnit} note={t('Promedio de {n} meses', { n: rows.filter(r => Number.isFinite(r.mean)).length })} />
            <Stat label={t('Mes más lluvioso')} value={wettestMonth ? formatNumber(wettestMonth.precipitationRate, 2) : '—'} unit={units.precipitationRate} tone="rain" note={wettestMonth ? t('{month}, tasa media diaria', { month: formatMonth(wettestMonth) }) : t('Sin datos')} />
            <Stat label={t('Humedad relativa media')} value={formatNumber(meanHumidity)} unit={units.humidity} />
            <Stat label={t('Viento medio a 10 m')} value={formatNumber(meanWind)} unit={units.windSpeed} />
          </dl>

          <div className="chart-block">
            <h3>{t('Temperatura mensual')} <span>{tempUnit}</span></h3>
            <TimeSeriesChart
              rows={rows}
              ariaLabel={t('Serie mensual de temperaturas mínima, media y máxima de NASA POWER')}
              yTitle={t('Temperatura a 2 m ({unit})', { unit: tempUnit })}
              unit={tempUnit}
              digits={1}
              maxXLabels={rows.length > 36 ? 10 : 7}
              xLabel={xLabel}
              tooltipTitle={row => formatMonth(row)}
              series={[
                { key: 'max', label: t('Máxima (T2M_MAX)'), color: 'var(--c-temp-max)', value: row => row.max, width: 1.5 },
                { key: 'mean', label: t('Media (T2M)'), color: 'var(--c-temp-mean)', value: row => row.mean, width: 2.2 },
                { key: 'min', label: t('Mínima (T2M_MIN)'), color: 'var(--c-temp-min)', value: row => row.min, width: 1.5 }
              ]}
            />
          </div>

          <div className="chart-block">
            <h3>{t('Precipitación: tasa media diaria de cada mes')} <span>{units.precipitationRate}</span></h3>
            <TimeSeriesChart
              rows={rows}
              height={190}
              ariaLabel={t('Precipitación media diaria de cada mes, NASA POWER PRECTOTCORR')}
              yTitle={`PRECTOTCORR (${units.precipitationRate})`}
              unit={units.precipitationRate}
              digits={2}
              maxXLabels={rows.length > 36 ? 10 : 7}
              xLabel={xLabel}
              tooltipTitle={row => formatMonth(row)}
              tooltipNote={() => t('Promedio diario dentro del mes; no es el total mensual.')}
              series={[{ key: 'pr', type: 'bar', label: t('Tasa media diaria'), color: 'var(--c-rain)', value: row => row.precipitationRate }]}
            />
          </div>

          {missingTotal > 0 && (
            <StatusMessage kind="warning">
              {missingTotal === 1
                ? t('NASA POWER marcó 1 valor mensual como ausente (−999). Se muestra como «sin dato» y no entra en los promedios.')
                : t('NASA POWER marcó {n} valores mensuales como ausentes (−999). Se muestran como «sin dato» y no entran en los promedios.', { n: missingTotal })}
            </StatusMessage>
          )}

          <SourceStrip
            items={[
              { label: t('Fuente'), value: t('NASA POWER, API mensual de punto'), href: 'https://power.larc.nasa.gov/docs/services/api/temporal/monthly/' },
              { label: t('Comunidad'), value: `${data.community} (Agroclimatology)` },
              { label: t('Parámetros'), value: 'T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M, WS10M' },
              { label: t('Unidades (según la respuesta)'), value: `${tempUnit}; ${units.precipitationRate}; ${units.humidity}; ${units.windSpeed}` },
              { label: t('Periodo'), value: t('{start}–{end}, {n} meses', { start: data.startYear, end: data.endYear, n: rows.length }) },
              { label: t('Coordenadas de respuesta'), value: `${data.latitude.toFixed(3)}°, ${data.longitude.toFixed(3)}°` },
              { label: t('Resolución'), value: t('Aprox. 0,5° lat × 0,625° lon (MERRA-2, variables meteorológicas)') },
              { label: t('Método'), value: t('Modelado y asimilación de datos') }
            ]}
            limitation={t('Valores representativos de una celda de cuadrícula, no mediciones en el marcador. La precipitación es una tasa media diaria del mes, no el acumulado mensual.')}
            methodology={<>
              <p>{t('Los parámetros meteorológicos mensuales proceden principalmente del sistema de asimilación MERRA-2 de NASA. La temperatura, la humedad y el viento del resumen son promedios de los meses disponibles.')}</p>
              <p>{t('El valor −999 de NASA POWER se trata como dato ausente.')}{data.annualPeriodsExcluded > 0 ? ` ${data.annualPeriodsExcluded === 1 ? t('La API también devuelve un valor anual por año (periodo «13»); se ha excluido 1 valor anual de la serie mensual para no tratarlo como un mes.') : t('La API también devuelve un valor anual por año (periodo «13»); se han excluido {n} valores anuales de la serie mensual para no tratarlos como meses.', { n: data.annualPeriodsExcluded })}` : ''}</p>
              <p>{t('Para estudiar tendencias climáticas conviene analizar periodos largos y no interpretar variaciones de pocos meses como cambio climático. Esta serie no se mezcla con Open-Meteo.')}</p>
            </>}
          />
        </>
      )}
    </section>
  );
}
