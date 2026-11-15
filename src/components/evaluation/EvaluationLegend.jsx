import React from 'react';
import { CATEGORY_ORDER } from '../../science/changeEvaluation.js';
import { evaluationText } from '../../content/evaluation/index.js';
import { useI18n } from '../../i18n/index.jsx';
import { symbolSvg } from './classSymbols.js';
import HelpButton from '../help/HelpButton.jsx';

export function ClassSymbol({ category, size = 18 }) {
  return <span className="class-symbol" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: symbolSvg(category) }} />;
}

/** «¿Qué significa cada punto?» — the same symbols as the globe and the map. */
export default function EvaluationLegend({ indicator, counts, compact = false }) {
  const { t, locale } = useI18n();
  const { CATEGORY_TEXT, LEGEND_TITLE } = evaluationText(locale);
  const criteria = indicator.criteria;
  const direction = indicator.direction === 'increase' ? t('aumento') : t('cambio (aumento o disminución)');
  if (compact) {
    return (
      <div className="eval-key" role="note" aria-label={LEGEND_TITLE}>
        {CATEGORY_ORDER.map(id => (
          <span key={id}><ClassSymbol category={id} size={15} />{CATEGORY_TEXT[id].label}</span>
        ))}
      </div>
    );
  }
  return (
    <section className="eval-legend" aria-labelledby="eval-legend-title">
      <h3 id="eval-legend-title">{LEGEND_TITLE} <HelpButton topic="eval.classification" context={counts ? { counts } : {}} /></h3>
      <ul>
        {CATEGORY_ORDER.map(id => (
          <li key={id}>
            <ClassSymbol category={id} />
            <div>
              <strong>{CATEGORY_TEXT[id].label}</strong>
              <span>{CATEGORY_TEXT[id].legend}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="fine-print">
        {t('Criterio para {indicator}: {direction} respecto a 1981–2010 dividido por la variabilidad entre años. Atención desde {attention}, riesgo elevado desde {high} (configurable).', { indicator: t(indicator.label).toLowerCase(), direction, attention: criteria.attention, high: criteria.high })} <HelpButton topic="eval.risk" variant="link">{t('¿Qué es el riesgo climático?')}</HelpButton>
      </p>
    </section>
  );
}
