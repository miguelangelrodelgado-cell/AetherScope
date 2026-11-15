import React from 'react';
import { Info } from 'lucide-react';
import HelpButton from '../help/HelpButton.jsx';
import { useI18n } from '../../i18n/index.jsx';

/**
 * Provenance strip shown on every data module: source, variable, unit, period,
 * resolution and method are always visible. The longer methodological note is
 * one click away in a native <details> element (keyboard accessible).
 */
export default function SourceStrip({ items, limitation, methodology, label }) {
  const { t } = useI18n();
  return (
    <section className="source-strip" aria-label={label ?? t('Procedencia de los datos')}>
      <dl>
        {items.filter(item => item && item.value != null && item.value !== '').map(item => (
          <div key={item.label} className={item.wide ? 'is-wide' : undefined}>
            <dt>{item.label}{item.help && <HelpButton topic={item.help.topic} context={item.help.context} />}</dt>
            <dd>{item.href ? <a href={item.href} target="_blank" rel="noreferrer">{item.value}</a> : item.value}</dd>
          </div>
        ))}
      </dl>
      {limitation && <p className="source-limitation"><Info size={14} aria-hidden="true" /> {limitation}</p>}
      {methodology && (
        <details className="source-method">
          <summary>{t('Metodología y limitaciones')}</summary>
          <div>{methodology}</div>
        </details>
      )}
    </section>
  );
}
