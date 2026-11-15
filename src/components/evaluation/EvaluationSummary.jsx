import React from 'react';
import { CATEGORIES, CATEGORY_ORDER, DATA_REQUIREMENTS, REFERENCE_PERIOD } from '../../science/changeEvaluation.js';
import { evaluationText } from '../../content/evaluation/index.js';
import { useI18n } from '../../i18n/index.jsx';
import { formatNumber } from '../charts/scale.js';
import { ClassSymbol } from './EvaluationLegend.jsx';
import HelpButton from '../help/HelpButton.jsx';
import { describeOrigins, originBadge } from '../../content/evaluation/origins.js';

const signed = (value, digits) => (Number.isFinite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}` : '—');
const EXPERIMENT_LABELS = { historical: 'simulación histórica', ssp245: 'SSP2-4.5', ssp585: 'SSP5-8.5' };
// Experiments that actually contributed to the decade (2011–2020 mixes both).
function experimentsOf(evaluation, decade, t) {
  const used = [];
  if (decade.start <= 2014) used.push('historical');
  if (decade.end >= 2015) used.push(evaluation.scenario);
  return used.length ? ` (${used.map(e => t(EXPERIMENT_LABELS[e] || e)).join(' + ')})` : '';
}
const lat = value => `${formatNumber(Math.abs(value), 0)}° ${value >= 0 ? 'N' : 'S'}`;

function MeanChange({ evaluation, indicator, onCompute, label }) {
  const { t } = useI18n();
  if (evaluation?.status === 'ready') {
    const s = evaluation.summary;
    return (
      <div className="eval-mean">
        <dt>{label} <HelpButton topic="eval.pointAverage" context={{ weighted: `${signed(s.weightedMeanDelta, indicator.digits)} ${t(indicator.unit)}` }} /></dt>
        <dd>
          <b>{signed(s.meanDelta, indicator.digits)}</b> {t(indicator.unit)}
          {indicator.percent && s.percentOfMeans != null && <small> ({signed(s.percentOfMeans, 1)} %)</small>}
        </dd>
      </div>
    );
  }
  const loading = evaluation?.status === 'loading' || evaluation?.status === 'checking';
  return (
    <div className="eval-mean">
      <dt>{label}</dt>
      <dd>
        {loading
          ? <small>{t('Calculando… {done}/{total}', { done: evaluation.done ?? 0, total: evaluation.total ?? '…' })}</small>
          : evaluation?.status === 'error'
            ? <small>{t('Sin conexión con NASA')}</small>
            : <button type="button" className="text-button" onClick={onCompute}>{t('Calcular')}</button>}
      </dd>
    </div>
  );
}

/** Overview of all evaluated points for the decade, scenario and indicator. */
export default function EvaluationSummary({ evaluation, indicator, temperature, precipitation, indicators, onComputeOther, scenarioLabel, onClearCache, onRetry }) {
  const { summary, decade } = evaluation;
  const { t, tm, locale } = useI18n();
  const { CATEGORY_TEXT } = evaluationText(locale);
  const coveredLats = summary.latitudeRange;
  const badge = originBadge(evaluation.origins, locale);
  const missingOffline = evaluation.missing.filter(item => /sin conexión/.test(item.message)).length;
  return (
    <section className="eval-summary" aria-labelledby="eval-summary-title">
      <div className="eval-summary-head">
        <h3 id="eval-summary-title">{t('Resumen de {n} puntos', { n: summary.total })}</h3>
        {badge && <span className={`origin-badge origin-${badge.kind}`}>{badge.text}</span>}
      </div>
      {evaluation.partial && (
        <p className="eval-partial" role="note">{missingOffline === 1 ? t('Evaluación sin conexión con los años guardados: falta 1 año, que no se rellena.') : t('Evaluación sin conexión con los años guardados: faltan {n} años, que no se rellenan.', { n: missingOffline })} {t('Los puntos sin años suficientes quedan como «Evidencia insuficiente».')} <button type="button" className="text-button" onClick={onRetry}>{t('Completar con NASA')}</button></p>
      )}
      <p className="eval-summary-context">{t(indicator.label)} · {t('{decade} frente a {reference}', { decade: decade.label, reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}` })} · {t(scenarioLabel)}</p>
      <ul className="eval-counts">
        {CATEGORY_ORDER.map(id => (
          <li key={id} title={CATEGORY_TEXT[id].label}><ClassSymbol category={id} size={16} /><span>{t(CATEGORIES[id].short)}</span><b>{summary.counts[id]}</b></li>
        ))}
      </ul>
 <h4 className="eval-means-title">{t('Cambio medio respecto a {reference}', { reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}` })}</h4>
      <dl className="eval-means">
        <MeanChange label={t('Temperatura máxima')} evaluation={temperature} indicator={indicators.tx} onCompute={onComputeOther} />
        <MeanChange label={t('Precipitación anual')} evaluation={precipitation} indicator={indicators.pr} onCompute={onComputeOther} />
      </dl>
      <p className="fine-print">
        {t('Promedio simple de los puntos con datos suficientes ({n} de {total})', { n: summary.evaluated, total: summary.total })}{coveredLats ? t(', entre {from} y {to}', { from: lat(coveredLats[0]), to: lat(coveredLats[1]) }) : ''}{t(': puntos de tierra muestreados cada {spacing}. No es un promedio ponderado por superficie ni la media del planeta.', { spacing: evaluation.provenance?.spacing || '10°' })}
      </p>
      <details className="eval-quality">
        <summary>{t('Datos utilizados')} <HelpButton topic="eval.dataQuality" /></summary>
        <ul>
          {describeOrigins(evaluation.origins, locale).map(text => <li key={text} className="eval-origin">{text}</li>)}
          <li>{t('Referencia {reference}: {n} de 30 años disponibles.', { reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}`, n: evaluation.referenceYearsLoaded })}</li>
          <li>{t('Década {decade}: {n} de 10 años', { decade: decade.label, n: evaluation.decadeYearsLoaded })}{experimentsOf(evaluation, decade, t)}.</li>
          <li>{t('Un año cuenta si tiene al menos {days} días válidos; se exigen {ref} años de referencia y {dec} de la década.', { days: DATA_REQUIREMENTS.minValidDays, ref: DATA_REQUIREMENTS.minReferenceYears, dec: DATA_REQUIREMENTS.minEvaluatedYears })}</li>
          <li>{t('{model} {realization}, revisión {revision}, vía {transport}.', { model: evaluation.provenance?.model, realization: evaluation.provenance?.realization, revision: evaluation.provenance?.revisions?.join(', ') || '—', transport: evaluation.provenance?.transports?.join(', ') || '—' })}</li>
          {evaluation.missing.map(item => <li key={item.year} className="eval-missing">{t('Sin datos de {year}: {message}', { year: item.year, message: tm(item.message) })}</li>)}
        </ul>
        <p className="fine-print">{t('Los resúmenes anuales se guardan en este navegador para no volver a descargarlos.')} <button type="button" className="text-button" onClick={onClearCache}>{t('Borrar datos guardados')}</button></p>
      </details>
    </section>
  );
}
