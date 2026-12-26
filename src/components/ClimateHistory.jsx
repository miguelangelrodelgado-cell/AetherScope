import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { getHistoricalWeather } from '../services/historicalWeather.js';
import ModuleHeader from './ui/ModuleHeader.jsx';
import SourceStrip from './ui/SourceStrip.jsx';
import StatusMessage from './ui/StatusMessage.jsx';
import SavedCopyNote from './SavedCopyNote.jsx';
import Stat from './ui/Stat.jsx';
import TimeSeriesChart from './charts/TimeSeriesChart.jsx';
import { formatNumber } from './charts/scale.js';
import { useI18n, intlLocale } from '../i18n/index.jsx';

// The archive is published with a delay of several days: the end date is
// capped five days ago and the default window ends seven days ago (as in v0.8.0).
const ARCHIVE_DELAY_DAYS = 5;
const MAX_DAYS = 366;

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function rangeEndingDaysAgo(daysAgo, length) {
  const end = new Date();
  end.setDate(end.getDate() - daysAgo);
  const start = new Date(end);
  start.setDate(start.getDate() - (length - 1));
  return { start: toDateInputValue(start), end: toDateInputValue(end) };
}

const getDefaultRange = () => rangeEndingDaysAgo(7, 30);

function formatDate(dateString, options = { day: '2-digit', month: 'short' }) {
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: 'UTC', ...options }).format(new Date(`${dateString}T12:00:00Z`));
}
const longDate = date => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' });

const PRESETS = [
  { label: '30 días', days: 30 },
  { label: '90 días', days: 90 },
  { label: '12 meses', days: 365 }
];

export default function ClimateHistory({ location }) {
  const { t, tm } = useI18n();
  const [dateRange, setDateRange] = useState(getDefaultRange);
  const [appliedRange, setAppliedRange] = useState(getDefaultRange);
  const [historyState, setHistoryState] = useState({ data: null, loading: false, error: '' });
  const [requestVersion, setRequestVersion] = useState(0);
  const maxDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - ARCHIVE_DELAY_DAYS);
    return toDateInputValue(date);
  }, []);

  useEffect(() => {
    if (!location) return undefined;
    const controller = new AbortController();
    setHistoryState({ data: null, loading: true, error: '' });
    getHistoricalWeather(location.latitude, location.longitude, appliedRange.start, appliedRange.end, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setHistoryState({ data, loading: false, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted && error.name !== 'AbortError') {
          setHistoryState({ data: null, loading: false, error: error.message || 'No fue posible consultar el historial.' });
        }
      });
    return () => controller.abort();
  }, [location?.latitude, location?.longitude, appliedRange.start, appliedRange.end, requestVersion]);

  const data = historyState.data;
  const rows = data?.rows ?? [];
  const units = data?.units ?? {};
  const tempUnit = units.temperature_2m_mean || '°C';
  const precipUnit = units.precipitation_sum || 'mm';
  const average = rows.length ? rows.reduce((sum, row) => sum + row.mean, 0) / rows.length : null;
  const maxValues = rows.map(row => row.max).filter(Number.isFinite);
  const minValues = rows.map(row => row.min).filter(Number.isFinite);
  const maxTemperature = maxValues.length ? Math.max(...maxValues) : null;
  const minTemperature = minValues.length ? Math.min(...minValues) : null;
  const precipitationDays = rows.filter(row => Number.isFinite(row.precipitation));
  const totalPrecipitation = precipitationDays.length ? precipitationDays.reduce((sum, row) => sum + row.precipitation, 0) : null;

  function validateAndApply(range) {
    const start = new Date(`${range.start}T00:00:00`);
    const end = new Date(`${range.end}T00:00:00`);
    const days = Math.round((end - start) / 86400000) + 1;
    if (!range.start || !range.end || range.start > range.end) {
      setHistoryState({ data: null, loading: false, error: { key: 'Selecciona un intervalo de fechas válido: la fecha inicial debe ser anterior a la final.' } });
      return;
    }
    if (range.end > maxDate) {
      setHistoryState({ data: null, loading: false, error: { key: 'El archivo se publica con varios días de retraso. Elige una fecha final igual o anterior al {date}.', params: { date: maxDate }, dates: ['date'] } });
      return;
    }
    if (days > MAX_DAYS) {
      setHistoryState({ data: null, loading: false, error: { key: 'Consulta como máximo {max} días por solicitud. El intervalo elegido tiene {days}.', params: { max: MAX_DAYS, days } } });
      return;
    }
    setAppliedRange({ ...range });
    setRequestVersion(version => version + 1);
  }

  function submitRange(event) {
    event.preventDefault();
    validateAndApply(dateRange);
  }

  // Errors are kept as source texts and translated when shown.
  const errorText = error => (typeof error === 'string' ? tm(error) : t(error.key, Object.fromEntries(Object.entries(error.params || {}).map(([k, v]) => [k, error.dates?.includes(k) ? longDate(v) : v]))));

  function applyPreset(days) {
    const range = rangeEndingDaysAgo(ARCHIVE_DELAY_DAYS + 2, days);
    setDateRange(range);
    validateAndApply(range);
  }

  return (
    <section className="module" aria-labelledby="history-title">
      <ModuleHeader
        id="history-title"
        kind="meteo"
        title={t('Historial meteorológico diario')}
        description={t('Temperatura y precipitación día a día en {place}, a partir de reanálisis y modelos.', { place: t(location.name) })}
        source="Open-Meteo Archive"
      />

      <form className="controls" onSubmit={submitRange}>
        <div className="segmented segmented-quiet" role="group" aria-label={t('Periodos rápidos')}>
          {PRESETS.map(preset => <button key={preset.days} type="button" onClick={() => applyPreset(preset.days)} disabled={historyState.loading}>{t(preset.label)}</button>)}
        </div>
        <label><span>{t('Desde')}</span><input type="date" value={dateRange.start} max={dateRange.end || maxDate} onChange={event => setDateRange(current => ({ ...current, start: event.target.value }))} /></label>
        <label><span>{t('Hasta')}</span><input type="date" value={dateRange.end} min={dateRange.start} max={maxDate} onChange={event => setDateRange(current => ({ ...current, end: event.target.value }))} /></label>
        <button type="submit" className="primary-button" disabled={historyState.loading}><CalendarDays size={15} aria-hidden="true" /> {t('Consultar periodo')}</button>
        <span className="controls-hint">{t('Hasta {max} días. Última fecha disponible aprox.: {date}.', { max: MAX_DAYS, date: longDate(maxDate) })}</span>
      </form>

      {historyState.loading && <StatusMessage>{t('Consultando el archivo meteorológico histórico…')}</StatusMessage>}
      {historyState.error && <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={() => setRequestVersion(v => v + 1)}>{t('Reintentar')}</button>}>{errorText(historyState.error)}</StatusMessage>}

      {data && (
        <>
          <SavedCopyNote copy={data.copy} source="Open-Meteo" onRetry={() => setRequestVersion(v => v + 1)} />
          <dl className="stats">
            <Stat label={t('Temperatura media del periodo')} value={formatNumber(average)} unit={tempUnit} note={t('Promedio de {n} medias diarias', { n: rows.length })} />
            <Stat label={t('Máxima diaria más alta')} value={formatNumber(maxTemperature)} unit={tempUnit} tone="warm" />
            <Stat label={t('Mínima diaria más baja')} value={formatNumber(minTemperature)} unit={tempUnit} tone="cool" />
            <Stat label={t('Precipitación acumulada')} value={formatNumber(totalPrecipitation)} unit={precipUnit} tone="rain" note={t('Suma de {n} días con dato', { n: precipitationDays.length })} />
          </dl>

          <div className="chart-block">
            <h3>{t('Temperatura diaria')} <span>{tempUnit}</span></h3>
            <TimeSeriesChart
              rows={rows}
              ariaLabel={t('Temperaturas mínima, media y máxima diarias entre {start} y {end}', { start: longDate(data.startDate), end: longDate(data.endDate) })}
              yTitle={t('Temperatura ({unit})', { unit: tempUnit })}
              unit={tempUnit}
              xLabel={row => formatDate(row.date)}
              tooltipTitle={row => longDate(row.date)}
              series={[
                { key: 'max', label: t('Máxima'), color: 'var(--c-temp-max)', value: row => row.max, width: 1.6 },
                { key: 'mean', label: t('Media'), color: 'var(--c-temp-mean)', value: row => row.mean, width: 2.4 },
                { key: 'min', label: t('Mínima'), color: 'var(--c-temp-min)', value: row => row.min, width: 1.6 }
              ]}
            />
          </div>

          <div className="chart-block">
            <h3>{t('Precipitación diaria')} <span>{precipUnit}</span></h3>
            <TimeSeriesChart
              rows={rows}
              height={180}
              ariaLabel={t('Precipitación diaria acumulada')}
              yTitle={t('Precipitación ({unit}/día)', { unit: precipUnit })}
              unit={precipUnit}
              xLabel={row => formatDate(row.date)}
              tooltipTitle={row => longDate(row.date)}
              series={[{ key: 'precipitation', type: 'bar', label: t('Precipitación del día'), color: 'var(--c-rain)', value: row => row.precipitation }]}
            />
          </div>

          <SourceStrip
            items={[
              { label: t('Fuente'), value: 'Open-Meteo Historical Weather API', href: 'https://open-meteo.com/en/docs/historical-weather-api' },
              { label: t('Variables'), value: 'temperature_2m_mean, _max, _min; precipitation_sum' },
              { label: t('Unidades'), value: t('{temp}; {precip} acumulados por día', { temp: tempUnit, precip: precipUnit }) },
              { label: t('Periodo con datos'), value: t('{start} – {end} ({n} días)', { start: longDate(data.startDate), end: longDate(data.endDate), n: rows.length }) },
              { label: t('Coordenadas de respuesta'), value: `${Number(data.latitude).toFixed(3)}°, ${Number(data.longitude).toFixed(3)}°` },
              { label: t('Zona horaria'), value: t(data.timezone) },
              { label: t('Método'), value: t('Reanálisis y modelos meteorológicos') }
            ]}
            limitation={t('Datos de reanálisis/modelos, no mediciones de una estación en el marcador. El archivo puede tener varios días de retraso.')}
            methodology={<>
              <p>{t('La temperatura media del periodo es el promedio aritmético de las medias diarias disponibles. La precipitación acumulada suma los totales diarios devueltos; los días sin dato no se rellenan.')}</p>
              {(data.requestedStartDate !== data.startDate || data.requestedEndDate !== data.endDate) && (
                <p>{t('Se solicitó {start} – {end}; la API devolvió datos válidos solo para el periodo indicado arriba.', { start: longDate(data.requestedStartDate), end: longDate(data.requestedEndDate) })}</p>
              )}
              <p>{t('Las coordenadas de respuesta pueden diferir de las solicitadas porque el servicio usa la celda de su cuadrícula más cercana.')}</p>
            </>}
          />
        </>
      )}
    </section>
  );
}
