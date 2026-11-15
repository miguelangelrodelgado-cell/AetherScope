import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { reverseGeocode } from '../../services/reverseGeocoding.js';
import { REFERENCE_PERIOD } from '../../science/changeEvaluation.js';
import { evaluationText } from '../../content/evaluation/index.js';
import { useI18n } from '../../i18n/index.jsx';
import { CATEGORY_COLORS } from './classSymbols.js';
import { ClassSymbol } from './EvaluationLegend.jsx';
import { formatNumber } from '../charts/scale.js';
import HelpButton from '../help/HelpButton.jsx';

const signed = (value, digits) => (Number.isFinite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}` : '—');
const coord = (value, pos, neg) => `${formatNumber(Math.abs(value), 3)}° ${value >= 0 ? pos : neg}`;

/** Annual values of the point: reference (grey) with mean ± variability, decade (category colour). */
function ChangeSparkline({ point, category }) {
  const { t } = useI18n();
  const all = [...point.reference, ...point.evaluated];
  if (all.length < 2) return null;
  const W = 300; const H = 96; const padX = 6; const padY = 10;
  const values = all.map(item => item.value).concat([point.referenceMean + point.noise, point.referenceMean - point.noise].filter(Number.isFinite));
  const min = Math.min(...values); const max = Math.max(...values); const span = max - min || 1;
  // Reference and decade side by side, separated by a gap (they may be decades apart).
  const slots = point.reference.length + point.evaluated.length + 2;
  const x = index => padX + (index / (slots - 1)) * (W - 2 * padX);
  const y = value => H - padY - ((value - min) / span) * (H - 2 * padY);
  const refEnd = x(point.reference.length - 1);
  const band = Number.isFinite(point.noise) ? [y(point.referenceMean + point.noise), y(point.referenceMean - point.noise)] : null;
  return (
    <figure className="eval-spark">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Valores anuales: referencia {reference} y década evaluada', { reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}` })}>
        {band && <rect x={padX} y={band[0]} width={W - 2 * padX} height={Math.max(1, band[1] - band[0])} className="eval-spark-band" />}
        {Number.isFinite(point.referenceMean) && <line x1={padX} x2={W - padX} y1={y(point.referenceMean)} y2={y(point.referenceMean)} className="eval-spark-mean" />}
        <line x1={refEnd + (x(1) - x(0))} x2={refEnd + (x(1) - x(0))} y1={2} y2={H - 2} className="eval-spark-gap" />
        {point.reference.map((item, index) => <circle key={`r${item.year}`} cx={x(index)} cy={y(item.value)} r="2.2" className="eval-spark-ref" />)}
        {point.evaluated.map((item, index) => <circle key={`e${item.year}`} cx={x(point.reference.length + 2 + index)} cy={y(item.value)} r="2.6" style={{ fill: CATEGORY_COLORS[category] }} />)}
      </svg>
      <figcaption>
        <span>{t('Años {reference}; franja: media ± variabilidad', { reference: `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}` })}</span>
        <span>{t('Década evaluada')}</span>
      </figcaption>
    </figure>
  );
}

/** Card of one evaluated point. */
export default function EvaluationDetail({ point, evaluation, indicator, scenarioLabel, onClose, onShowSeries }) {
  const [region, setRegion] = useState({ loading: true, label: null, error: '' });
  const { t, tm, locale } = useI18n();
  const { CATEGORY_TEXT, PROJECTION_NOTE, explainPoint, limitationsFor, translateReason } = evaluationText(locale);
  useEffect(() => {
    const controller = new AbortController();
    setRegion({ loading: true, label: null, error: '' });
    reverseGeocode(point.lat, point.lon, controller.signal)
      .then(result => !controller.signal.aborted && setRegion({ loading: false, label: result.label, error: '' }))
      .catch(error => !controller.signal.aborted && error.name !== 'AbortError' && setRegion({ loading: false, label: null, error: error.message }));
    return () => controller.abort();
  }, [point.lat, point.lon]);

  const { decade } = evaluation;
  const reference = `${REFERENCE_PERIOD.start}–${REFERENCE_PERIOD.end}`;
  const text = explainPoint(point, indicator, { reference, decade: decade.label });
  const d = indicator.digits;
  const unit = t(indicator.unit);
  const scenario = decade.end <= 2014 ? t('Simulación histórica (antes de 2015 no hay escenarios)') : decade.start <= 2014 ? t('Simulación histórica hasta 2014 y {scenario} desde 2015', { scenario: scenarioLabel }) : scenarioLabel;
  const limitations = limitationsFor({
    decade: decade.label,
    overlapsReference: decade.start <= REFERENCE_PERIOD.end && decade.end >= REFERENCE_PERIOD.start,
    mixesExperiments: decade.start <= 2014 && decade.end >= 2015,
    model: evaluation.provenance?.model,
    realization: evaluation.provenance?.realization,
    spacing: evaluation.provenance?.spacing
  });

  return (
    <section className="alert-detail eval-detail" aria-labelledby="eval-detail-title">
      <div className="alert-detail-head">
        <div>
          <h3 id="eval-detail-title">{region.loading ? t('Identificando la región…') : region.label || t('Región sin nombre (zona remota)')}</h3>
          <p>{coord(point.lat, 'N', 'S')}, {coord(point.lon, 'E', t('O'))} · {t('celda de 0,25°')}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('Cerrar ficha')}><X size={16} /></button>
      </div>

      <p className={`eval-badge eval-badge-${point.category}`}><ClassSymbol category={point.category} size={18} />{CATEGORY_TEXT[point.category].label}</p>

      <dl className="alert-values eval-values">
        <div><dt>{t('Indicador')} <HelpButton topic={indicator.helpTopic} /></dt><dd>{t(indicator.long)}</dd></div>
        <div><dt>{t('Escenario')}</dt><dd>{scenario}</dd></div>
        <div><dt>{t('Periodo de referencia')} <HelpButton topic="eval.referencePeriod" /></dt><dd>{t('{period} ({n} de {total} años)', { period: reference, n: point.referenceYears, total: point.referenceYearsRequested })}</dd></div>
        <div><dt>{t('Periodo proyectado')} <HelpButton topic="eval.evaluatedPeriod" context={{ decade: decade.label, year: decade.end }} /></dt><dd>{t('{period} ({n} de {total} años)', { period: decade.label, n: point.evaluatedYears, total: point.evaluatedYearsRequested })}</dd></div>
        <div><dt>{t('Valor histórico')}</dt><dd>{formatNumber(point.referenceMean, d)} {unit}</dd></div>
        <div><dt>{t('Valor proyectado')}</dt><dd>{formatNumber(point.evaluatedMean, d)} {unit}</dd></div>
        <div className="is-active"><dt>{t('Diferencia (anomalía)')} <HelpButton topic="eval.anomaly" context={{ value: `${signed(point.delta, d)} ${unit}`, decade: decade.label }} /></dt><dd>{signed(point.delta, d)} {unit}{point.percent != null ? ` (${signed(point.percent, 1)} %)` : ''}</dd></div>
        <div>
          <dt>{t('Variabilidad histórica')} <HelpButton topic="eval.naturalVariability" context={Number.isFinite(point.noise) ? { noise: `${formatNumber(point.noise, d)} ${unit}` } : {}} /></dt>
          <dd>{Number.isFinite(point.noise) ? `±${formatNumber(point.noise, d)} ${unit}` : '—'}</dd>
        </div>
        <div><dt>{t('Cambio / variabilidad')} <HelpButton topic="eval.signalToNoise" context={Number.isFinite(point.snr) ? { snr: formatNumber(point.snr, 1) } : {}} /></dt><dd>{Number.isFinite(point.snr) ? t('{n} veces', { n: formatNumber(point.snr, 1) }) : '—'}</dd></div>
        <div><dt>{t('Rango 1981–2010')}</dt><dd>{Number.isFinite(point.referenceMin) ? t('{min} a {max}', { min: formatNumber(point.referenceMin, d), max: formatNumber(point.referenceMax, d) }) : '—'}</dd></div>
      </dl>

      <ChangeSparkline point={point} category={point.category} />

      <ol className="eval-steps">
        {text.change && <li><strong>{t('Cambio en la simulación.')}</strong> {text.change}</li>}
        <li><strong>{t('¿Supera la variabilidad histórica?')}</strong> {text.signal}{point.category === 'insufficient' && <> <HelpButton topic="eval.insufficient" context={{ reasons: point.reasons.map(translateReason).join('; ') }} /></>}</li>
        <li><strong>{t('Qué podría significar.')}</strong> {text.meaning}</li>
      </ol>
      <p className="eval-note">{PROJECTION_NOTE}</p>

      <details className="eval-limits">
        <summary>{t('Limitaciones de esta evaluación')}</summary>
        <ul>{limitations.map(item => <li key={item}>{item}</li>)}</ul>
      </details>
      <p className="fine-print">{region.error ? t('Nombre de la región no disponible: {error}', { error: tm(region.error) }) : t('Nombre aproximado: © colaboradores de OpenStreetMap (Nominatim).')}</p>
      <button type="button" className="secondary-button" onClick={onShowSeries}>{t('Ver la serie 1950–2100 de este punto')}</button>
    </section>
  );
}
