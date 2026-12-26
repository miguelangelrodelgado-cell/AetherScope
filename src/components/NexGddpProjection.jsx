import React, { useEffect, useMemo, useState } from 'react';
import { getNexGddpProjection } from '../services/nexGddp.js';
import ModuleHeader from './ui/ModuleHeader.jsx';
import SourceStrip from './ui/SourceStrip.jsx';
import StatusMessage from './ui/StatusMessage.jsx';
import { resetThreddsBreaker } from '../services/threddsRequest.js';
import Stat from './ui/Stat.jsx';
import TimeSeriesChart from './charts/TimeSeriesChart.jsx';
import { formatNumber } from './charts/scale.js';
import HelpButton from './help/HelpButton.jsx';
import { translate, translateMessage, useI18n } from '../i18n/index.jsx';

const HISTORICAL_END_YEAR = 2014;
const TIMELINE_START = 1900;
const DATA_START = 1950;

// Selectable periods (max. 10 years per request, as the service requires):
// 1950 on its own, then 1951–1960 … 2091–2100, which covers 1950–2100 exactly.
export const PERIODS = [
  { start: 1950, end: 1950 },
  ...Array.from({ length: 15 }, (_, index) => ({ start: 1951 + index * 10, end: 1960 + index * 10 }))
].map(period => ({ ...period, id: `${period.start}-${period.end}`, label: period.start === period.end ? String(period.start) : `${period.start}–${period.end}` }));

export const SCENARIOS = {
  ssp245: { label: 'SSP2-4.5', description: 'emisiones intermedias', color: 'var(--c-ssp245)' },
  ssp585: { label: 'SSP5-8.5', description: 'emisiones muy altas', color: 'var(--c-ssp585)' }
};
const HISTORICAL_COLOR = 'var(--c-historical)';
const otherScenario = scenario => (scenario === 'ssp245' ? 'ssp585' : 'ssp245');

// Browsers report a dropped connection as "Failed to fetch"/"NetworkError";
// add a plain explanation without hiding the original message.
const NETWORK_ERROR = /failed to fetch|networkerror|load failed/i;
export const explainError = message => (NETWORK_ERROR.test(message || '')
  ? `${translateMessage(message)} (${translate('NASA THREDDS no respondió: sin conexión con el servidor; vuelve a intentarlo en unos minutos')}).`
  : translateMessage(message));

const isFullyHistorical = period => period.end <= HISTORICAL_END_YEAR;
const cacheKey = (period, scenario) => `${period.id}|${isFullyHistorical(period) ? 'historical' : scenario}`;

function PeriodTimeline({ value, onChange, disabled }) {
  const { t } = useI18n();
  return (
    <div className="timeline">
      <div className="timeline-track" role="radiogroup" aria-label={t('Periodo de análisis (1900–2100)')}>
        <div className="timeline-gap" style={{ flexGrow: DATA_START - TIMELINE_START }} aria-label={t('1900–1949: sin cobertura de NEX-GDDP-CMIP6')} role="note">
          <span>1900–1949</span><small>{t('Sin cobertura NEX')}</small>
        </div>
        {PERIODS.map(period => {
          const years = period.end - period.start + 1;
          const era = period.end <= HISTORICAL_END_YEAR ? 'historical' : period.start > HISTORICAL_END_YEAR ? 'future' : 'transition';
          return (
            <button
              key={period.id}
              type="button"
              role="radio"
              aria-checked={value === period.id}
              aria-label={`${period.label}: ${t(era === 'transition' ? 'simulación histórica hasta 2014 y escenario desde 2015' : era === 'historical' ? 'simulación histórica' : 'escenario SSP')}`}
              className={`timeline-period period-${era}`}
              style={{ flexGrow: years }}
              onClick={() => onChange(period.id)}
              disabled={disabled}
            >
              <span>{period.start}</span>{period.end !== period.start && <small>{t('a {year}', { year: period.end })}</small>}
            </button>
          );
        })}
      </div>
      <div className="timeline-legend">
        <span><i className="era-swatch era-none" aria-hidden="true" />{t('Sin cobertura (1900–1949)')} <HelpButton topic="nex.coverage" /></span>
        <span><i className="era-swatch era-historical" aria-hidden="true" />{t('Simulación histórica (1950–2014)')} <HelpButton topic="nex.historical" /></span>
        <span><i className="era-swatch era-future" aria-hidden="true" />{t('Escenarios SSP (2015–2100)')} <HelpButton topic="nex.projections" /></span>
      </div>
    </div>
  );
}

export default function NexGddpProjection({ location }) {
  const { t, intl } = useI18n();
  const [periodId, setPeriodId] = useState('2091-2100');
  const [scenario, setScenario] = useState('ssp245');
  const [compare, setCompare] = useState(false);
  const [cache, setCache] = useState({});
  const [progress, setProgress] = useState({ key: null, completed: 0, total: 0 });

  const period = PERIODS.find(item => item.id === periodId) ?? PERIODS[PERIODS.length - 1];
  const historicalOnly = isFullyHistorical(period);
  const comparing = compare && !historicalOnly;
  const primaryKey = cacheKey(period, scenario);
  const secondaryKey = comparing ? cacheKey(period, otherScenario(scenario)) : null;
  const neededKeys = [primaryKey, secondaryKey].filter(Boolean);
  const pendingKey = neededKeys.find(key => !cache[key]);

  // One NEX query at a time (each already uses up to 3 concurrent NCSS requests).
  // Results are kept per period and scenario, so switching back does not
  // download the same files again. Changing location remounts this component.
  useEffect(() => {
    if (!pendingKey) return undefined;
    const [, routed] = pendingKey.split('|');
    const requestScenario = routed === 'historical' ? scenario : routed;
    const controller = new AbortController();
    setProgress({ key: pendingKey, completed: 0, total: (period.end - period.start + 1) * 2 });

    getNexGddpProjection({
      latitude: location.latitude,
      longitude: location.longitude,
      scenario: requestScenario,
      startYear: period.start,
      endYear: period.end,
      signal: controller.signal,
      onProgress: (completed, total) => {
        if (!controller.signal.aborted) setProgress({ key: pendingKey, completed, total });
      }
    }).then(data => {
      if (!controller.signal.aborted) setCache(current => ({ ...current, [pendingKey]: { data } }));
    }).catch(error => {
      if (!controller.signal.aborted && error.name !== 'AbortError') {
        setCache(current => ({ ...current, [pendingKey]: { error: error.message || 'No fue posible consultar las proyecciones NEX-GDDP-CMIP6.' } }));
      }
    });
    return () => controller.abort();
  }, [pendingKey, location.latitude, location.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  const primary = cache[primaryKey];
  const secondary = secondaryKey ? cache[secondaryKey] : null;
  const loading = Boolean(pendingKey);
  const progressPercent = progress.total ? Math.round((progress.completed / progress.total) * 100) : 0;
  const loadingScenario = pendingKey?.split('|')[1];

  // Results keyed by scenario for the charts (ssp245 always first in compare mode).
  // The comparison is drawn only when both scenarios are ready; until then the
  // selected scenario stays on screen.
  const showCompare = Boolean(comparing && primary?.data && secondary?.data);
  const resultA = showCompare ? (scenario === 'ssp245' ? primary.data : secondary.data) : primary?.data;
  const resultB = showCompare ? (scenario === 'ssp585' ? primary.data : secondary.data) : null;

  const rows = useMemo(() => {
    const years = Array.from({ length: period.end - period.start + 1 }, (_, index) => period.start + index);
    const byYear = result => new Map((result?.annualRows ?? []).map(row => [row.year, row]));
    const a = byYear(resultA);
    const b = byYear(resultB);
    return years.map(year => ({ year, a: a.get(year) ?? null, b: year > HISTORICAL_END_YEAR ? b.get(year) ?? null : null }));
  }, [resultA, resultB, period.start, period.end]);

  const scenarioA = showCompare ? 'ssp245' : scenario;
  const historicalValue = key => row => (row.a && row.year <= HISTORICAL_END_YEAR ? row.a[key] : null);
  const futureValue = (side, key) => row => (row[side] && row.year > HISTORICAL_END_YEAR ? row[side][key] : null);
  const hasHistorical = rows.some(row => row.year <= HISTORICAL_END_YEAR);
  const hasFuture = rows.some(row => row.year > HISTORICAL_END_YEAR);

  const lineSeries = [
    hasHistorical && { key: 'hist', label: t('Simulación histórica'), color: HISTORICAL_COLOR, value: historicalValue('meanDailyMaximum'), points: 'large', hideInTooltipWhenEmpty: true },
    hasFuture && { key: 'a', label: SCENARIOS[scenarioA].label, color: SCENARIOS[scenarioA].color, value: futureValue('a', 'meanDailyMaximum'), points: 'large', hideInTooltipWhenEmpty: true },
    hasFuture && showCompare && { key: 'b', label: SCENARIOS.ssp585.label, color: SCENARIOS.ssp585.color, value: futureValue('b', 'meanDailyMaximum'), points: 'large', hideInTooltipWhenEmpty: true }
  ].filter(Boolean);

  const colorA = row => (row.year <= HISTORICAL_END_YEAR ? HISTORICAL_COLOR : SCENARIOS[scenarioA].color);
  const barSeries = [
    { key: 'pa', type: 'bar', label: t('Precipitación anual'), color: SCENARIOS[scenarioA].color, colorOf: colorA, value: row => row.a?.annualPrecipitation ?? null, tooltipLabel: row => (row.year <= HISTORICAL_END_YEAR ? t('Simulación histórica') : SCENARIOS[scenarioA].label), hideInTooltipWhenEmpty: true },
    showCompare && { key: 'pb', type: 'bar', label: SCENARIOS.ssp585.label, color: SCENARIOS.ssp585.color, value: futureValue('b', 'annualPrecipitation'), hideInTooltipWhenEmpty: true }
  ].filter(Boolean);
  const legend = lineSeries.map(s => ({ key: s.key, label: s.label, color: s.color, type: 'bar' }));

  const transitionMarker = hasHistorical && hasFuture
    ? [{ label: t('2015: inicio del escenario'), x: x => { const index = rows.findIndex(row => row.year === 2015); return (x(index - 1) + x(index)) / 2; } }]
    : [];
  const tooltipNote = row => {
    const parts = [row.a, row.b].filter(Boolean).map(r => t('{t} días con tasmax y {p} con pr', { t: r.temperatureDays, p: r.precipitationDays }));
    const experiment = row.year <= HISTORICAL_END_YEAR ? t('Experimento historical.') : t('Proyección bajo escenario SSP.');
    return `${experiment} ${parts[0] ?? t('Sin datos para este año.')}`;
  };

  const failures = [primary?.data, comparing ? secondary?.data : null].filter(Boolean).flatMap(result =>
    result.failures.map(failure => ({ ...failure, scenarioLabel: failure.scenario === 'historical' ? 'historical' : SCENARIOS[failure.scenario]?.label ?? result.scenario }))
  );
  const errorEntries = [[primaryKey, primary], [secondaryKey, secondary]].filter(([, entry]) => entry?.error);

  const expiredEntries = [[primaryKey, primary], [secondaryKey, secondary]].filter(([, entry]) => entry?.data?.copyFrom);

  function retry(key) {
    resetThreddsBreaker(); // test the connection again at once
    setCache(current => { const next = { ...current }; delete next[key]; return next; });
  }

  const shown = [resultA, resultB].filter(Boolean);
  const realizationText = shown.length
    ? Object.entries(Object.assign({}, ...shown.map(result => result.realizations || {}))).map(([experiment, value]) => `${value} (${experiment})`).join(', ')
    : null;
  const revisionText = shown.length
    ? Object.entries(Object.assign({}, ...shown.map(result => result.revisions || {}))).map(([experiment, value]) => `${value.join(', ')} (${experiment})`).join('; ')
    : null;

  return (
    <section className="module" aria-labelledby="nex-title">
      <ModuleHeader
        id="nex-title"
        kind="nasa"
        title={t('Proyecciones climáticas 1950–2100')}
        description={t('Simulación histórica y escenarios futuros de un modelo climático para la celda de {place}.', { place: t(location.name) })}
        source="NASA NEX-GDDP-CMIP6"
      />

      <PeriodTimeline value={period.id} onChange={setPeriodId} />

      <div className="controls">
        <div className="segmented" role="radiogroup" aria-label={t('Escenario de emisiones')}>
          {Object.entries(SCENARIOS).map(([value, item]) => (
            <button key={value} type="button" role="radio" aria-checked={scenario === value} disabled={historicalOnly} onClick={() => setScenario(value)} style={{ '--accent': item.color }}>
              <i className="scenario-dot" aria-hidden="true" />{item.label} <small>{t(item.description)}</small>
            </button>
          ))}
        </div>
        <span className="help-links" aria-label={t('Qué significan los escenarios')}>
          <HelpButton topic="nex.ssp245" variant="link">SSP2-4.5</HelpButton>
          <HelpButton topic="nex.ssp585" variant="link">SSP5-8.5</HelpButton>
        </span>
        <label className={`toggle ${historicalOnly ? 'is-disabled' : ''}`}>
          <input type="checkbox" checked={comparing} disabled={historicalOnly} onChange={event => setCompare(event.target.checked)} />
          <span>{t('Comparar SSP2-4.5 y SSP5-8.5')}</span>
        </label>
        <span className="controls-hint">
          {historicalOnly
            ? t('Periodo de simulación histórica: el escenario no se aplica antes de 2015.')
            : period.start <= HISTORICAL_END_YEAR
              ? t('{start}–2014 usa el experimento historical; 2015–{end}, el escenario elegido.', { start: period.start, end: period.end })
              : t('Cada consulta descarga dos series diarias por año desde NASA THREDDS.')}
        </span>
      </div>

      {loading && (
        <StatusMessage progress={progressPercent}>
          {t('Consultando NASA THREDDS ({scenario}, {period}): {done} de {total} archivos procesados. Puede tardar porque se leen datos diarios de cada año.', { scenario: loadingScenario === 'historical' ? t('simulación histórica') : SCENARIOS[loadingScenario]?.label, period: period.label, done: progress.completed, total: progress.total })}
        </StatusMessage>
      )}
      {errorEntries.map(([key, entry]) => (
        <StatusMessage key={key} kind="error" action={<button type="button" className="text-button" onClick={() => retry(key)}>{t('Reintentar')}</button>}>{explainError(entry.error)}</StatusMessage>
      ))}

      {expiredEntries.length > 0 && (
        <StatusMessage kind="warning" action={<button type="button" className="text-button" onClick={() => expiredEntries.forEach(([key]) => retry(key))}>{t('Reintentar')}</button>}>
          {t('NASA no respondió: copia guardada el {date}.', { date: new Date(Math.min(...expiredEntries.map(([, entry]) => entry.data.copyFrom))).toLocaleDateString(intl) })}
        </StatusMessage>
      )}

      {resultA && (
        <>
          {showCompare ? (
            <div className="compare-table-wrap">
              <table className="compare-table">
                <caption>{t('Resumen del periodo {period} por escenario', { period: period.label })}</caption>
                <thead><tr><th scope="col">{t('Indicador')}</th><th scope="col">{SCENARIOS.ssp245.label} <HelpButton topic="nex.ssp245" /></th><th scope="col">{SCENARIOS.ssp585.label} <HelpButton topic="nex.ssp585" /></th><th scope="col">{t('Diferencia (SSP5-8.5 − SSP2-4.5)')} <HelpButton topic="nex.scenarioDifference" context={{ period: period.label }} /></th></tr></thead>
                <tbody>
                  {[
                    ['Máxima diaria media', 'meanDailyMaximum', '°C', 1],
                    ['Precipitación anual media', 'meanAnnualPrecipitation', 'mm/año', 0],
                    ['Máximo diario del periodo', 'highestDailyMaximum', '°C', 1]
                  ].map(([sourceLabel, key, sourceUnit, digits]) => {
                    const label = t(sourceLabel);
                    const unit = t(sourceUnit);
                    const a = resultA.summary[key];
                    const b = resultB.summary[key];
                    const diff = b - a;
                    const topic = { meanDailyMaximum: 'nex.txMaxMean', meanAnnualPrecipitation: 'nex.annualPrecipitation', highestDailyMaximum: 'nex.periodMaxDaily' }[key];
                    return (
                      <tr key={key}>
                        <th scope="row">{label} <HelpButton topic={topic} context={{ period: period.label, kind: 'mean' }} /></th>
                        <td>{formatNumber(a, digits)} {unit}</td>
                        <td>{formatNumber(b, digits)} {unit}</td>
                        <td>{diff > 0 ? '+' : ''}{formatNumber(diff, digits)} {unit} <HelpButton topic="nex.scenarioDifference" context={{ period: period.label, value: `${diff > 0 ? '+' : ''}${formatNumber(diff, digits)} ${unit} (${label.toLowerCase()})` }} /></td>
                      </tr>
                    );
                  })}
                  <tr><th scope="row">{t('Años disponibles')} <HelpButton topic="nex.availableYears" /></th><td>{resultA.availableYears}/{resultA.requestedYears}</td><td>{resultB.availableYears}/{resultB.requestedYears}</td><td>—</td></tr>
                </tbody>
              </table>
              {period.start <= HISTORICAL_END_YEAR && <p className="fine-print">{t('Los años {start}–2014 proceden del mismo experimento historical en ambas columnas.', { start: period.start })}</p>}
            </div>
          ) : (
            <dl className="stats">
              <Stat label={t('Máxima diaria media')} value={formatNumber(resultA.summary.meanDailyMaximum)} unit="°C" tone="warm" note={t('Promedio anual de las máximas diarias')} help={{ topic: 'nex.txMaxMean', context: { value: `${formatNumber(resultA.summary.meanDailyMaximum)} °C`, period: period.label } }} />
              <Stat label={t('Precipitación anual media')} value={formatNumber(resultA.summary.meanAnnualPrecipitation, 0)} unit={t('mm/año')} tone="rain" note={t('Promedio de los acumulados anuales')} help={{ topic: 'nex.annualPrecipitation', context: { value: `${formatNumber(resultA.summary.meanAnnualPrecipitation, 0)} ${t('mm/año')}`, period: period.label, kind: 'mean' } }} />
              <Stat label={t('Máximo diario del periodo')} value={formatNumber(resultA.summary.highestDailyMaximum)} unit="°C" tone="warm" note={t('Máxima diaria más alta simulada')} help={{ topic: 'nex.periodMaxDaily', context: { value: `${formatNumber(resultA.summary.highestDailyMaximum)} °C`, period: period.label } }} />
              <Stat label={t('Años disponibles')} value={`${resultA.availableYears}/${resultA.requestedYears}`} note={t('Modelo {model}', { model: resultA.model })} help={{ topic: 'nex.availableYears', context: { available: resultA.availableYears, requested: resultA.requestedYears } }} />
            </dl>
          )}

          <div className="chart-block">
            <h3>{t('Temperatura máxima diaria media por año')} <span>°C</span> <HelpButton topic="nex.txMaxMean" context={{ period: period.label }} /> <em className="sim-tag">{t('Simulación climática')}</em> <HelpButton topic="nex.projections" variant="link" /></h3>
            <TimeSeriesChart
              rows={rows}
              ariaLabel={t('Temperatura máxima diaria media anual simulada, {period}', { period: period.label })}
              yTitle={t('Máxima diaria media (°C)')}
              unit="°C"
              digits={2}
              maxXLabels={11}
              xLabel={row => String(row.year)}
              tooltipTitle={row => String(row.year)}
              tooltipNote={tooltipNote}
              series={lineSeries}
              legendItems={legend.map(item => ({ ...item, type: 'line' }))}
              markers={transitionMarker}
            />
          </div>
          <div className="chart-block">
            <h3>{t('Precipitación anual total')} <span>{t('mm/año')}</span> <HelpButton topic="nex.annualPrecipitation" context={{ period: period.label }} /> <em className="sim-tag">{t('Simulación climática')}</em></h3>
            <TimeSeriesChart
              rows={rows}
              height={210}
              ariaLabel={t('Precipitación anual simulada, {period}', { period: period.label })}
              yTitle={t('Precipitación (mm/año)')}
              unit={t('mm/año')}
              digits={0}
              maxXLabels={11}
              xLabel={row => String(row.year)}
              tooltipTitle={row => String(row.year)}
              tooltipNote={tooltipNote}
              series={barSeries}
              legendItems={legend}
              markers={transitionMarker}
            />
          </div>

          {failures.length > 0 && (
            <StatusMessage kind="warning" action={!loading && <button type="button" className="text-button" onClick={() => { retry(primaryKey); if (secondaryKey && secondary?.data?.failures.length) retry(secondaryKey); }}>{t('Volver a consultar el periodo')}</button>}>
              {failures.length === 1 ? t('No se pudo recuperar 1 archivo o resumen anual; los resultados usan solo los años completos. No se rellenan años faltantes.') : t('No se pudieron recuperar {n} archivos o resúmenes anuales; los resultados usan solo los años completos. No se rellenan años faltantes.', { n: failures.length })}
              <details className="failure-list">
                <summary>{t('Ver detalle')}</summary>
                <ul>{failures.map((failure, index) => <li key={index}><b>{failure.year}, {failure.variable}, {failure.scenarioLabel}:</b> {explainError(failure.message)}</li>)}</ul>
              </details>
            </StatusMessage>
          )}

          <SourceStrip
            items={[
              { label: t('Fuente'), value: t('NASA NEX-GDDP-CMIP6, servicio THREDDS de NASA NCCS'), href: 'https://ds.nccs.nasa.gov/thredds/catalog/AMES/NEX/GDDP-CMIP6/catalog.html' },
              { label: t('Modelo'), value: t('{model} (un solo modelo, no ensamble)', { model: resultA.model }), help: { topic: 'nex.model' } },
              { label: t('Realización'), value: realizationText, help: { topic: 'nex.realization' } },
              { label: t('Escenario'), value: historicalOnly ? t('No aplica (historical)') : showCompare ? t('SSP2-4.5 y SSP5-8.5') : SCENARIOS[scenario].label },
              { label: t('Experimentos'), value: 'historical 1950–2014; SSP 2015–2100', help: { topic: 'nex.experiments' } },
              { label: t('Variables'), value: t('tasmax (K → °C); pr (kg m⁻² s⁻¹ → mm/día)'), help: { topic: 'nex.variables' } },
              { label: t('Revisión de archivos'), value: revisionText },
              { label: t('Periodo'), value: period.label },
              { label: t('Resolución'), value: t('0,25° × 0,25° (aprox. 25 km), celda más cercana'), help: { topic: 'nex.resolution', context: { cellKm: formatNumber(27.8 * Math.cos((location.latitude * Math.PI) / 180), 1) } } },
              { label: t('Cobertura'), value: t('60° S a 90° N; datos desde 1950'), help: { topic: 'nex.coverage' } }
            ]}
            limitation={t('Simulaciones de un modelo climático condicionadas a un escenario. No son observaciones ni pronósticos meteorológicos, ni representan el consenso de todos los modelos CMIP6.')}
            methodology={<>
              <p>{t('Para cada año se consulta el experimento historical si el año es 2014 o anterior, y el escenario elegido si es 2015 o posterior. La serie diaria se solicita a NCSS para el punto de cuadrícula más cercano.')}</p>
              <p>{t('Temperatura: °C = K − 273,15; se promedian las máximas diarias válidas del año y se conserva la máxima diaria absoluta. Precipitación: mm/día = pr × 86 400 (1 kg/m² de agua equivale a 1 mm); los valores diarios se suman para obtener mm/año.')}</p>
              <p>{t('1900–1949 aparece en la línea temporal solo como contexto: NEX-GDDP-CMIP6 no tiene datos para esos años y no se interpolan ni se fabrican valores. Algunos modelos usan calendarios de 360 o 365 días; el número de días válidos de cada año aparece al pasar sobre el gráfico.')}</p>
            </>}
          />
        </>
      )}
    </section>
  );
}
