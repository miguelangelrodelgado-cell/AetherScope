import React, { useMemo } from 'react';
import { FlaskConical } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { OUTCOME_TEXT, INFO_KINDS, evidenceItems, confidenceText } from '../../ecosim/impact.js';
import { effectDimensions } from '../../ecosim/effects.js';
import { thermalProfile } from '../../biodiversity/thermalTraits.js';
import { OUTCOME_LABELS, UNCERTAINTY_LABELS, VARIABLE_LABELS, LOCAL_CHANGE_NOTES, explainVariable } from './labels.js';

/**
 * Result of the simulated scenario for one species, shown at the top of the
 * species sheet when it is opened from «Impacto ecológico» (0.25).
 *   impact { result, change, zone, item, entry, baseline }
 */
export default function SpeciesImpact({ impact }) {
  const { t, intl } = useI18n();
  const num = useMemo(() => {
    const f = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 });
    const s = new Intl.NumberFormat(intl, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
    return { f: v => f.format(v), s: v => s.format(v) };
  }, [intl]);
  const { result, change, zone, item, entry } = impact;
  const text = OUTCOME_TEXT[result.outcome];
  const profile = thermalProfile(entry, impact.baseline?.absolute ?? null);
  const items = evidenceItems(item, result, profile);

  return (
    <section className="eco-sheet eco-impact-sheet" aria-label={t('Impacto del escenario simulado')}>
      <h3><FlaskConical size={16} aria-hidden="true" /> {t('Impacto del escenario simulado')}</h3>
      <p className="eco-impact-outcome">
        <span className={`eco-state eco-outcome-${result.outcome}`}>{t(OUTCOME_LABELS[result.outcome])}</span>
        <span className="eco-info-kind">{t(INFO_KINDS.modelled)}</span>
      </p>
      <p><b>{t(text.label)}.</b> {t(text.effect)}</p>
      <dl className="eco-dl">
        <dt>{t('Cambio simulado')}</dt>
        <dd>
          {t('ΔT {dT} °C', { dT: num.s(change.dT) })}{change.dRH ? ` · ${t('ΔHR {dRH} puntos', { dRH: num.s(change.dRH) })}` : ''}
          <span className="eco-info-kind">{t(INFO_KINDS.hypothetical)}</span>
          {result.extreme && <span className="eco-small eco-block eco-warn">{t(UNCERTAINTY_LABELS['extreme-scenario'])}</span>}
          {(change.notes ?? []).map(code => <span key={code} className="eco-small eco-block eco-muted">{t(LOCAL_CHANGE_NOTES[code] ?? code)}</span>)}
        </dd>
        <dt>{t('Zona')}</dt>
        <dd>{t(zone.name)} · {t('{n} registros en la zona (GBIF)', { n: new Intl.NumberFormat(intl).format(item.recordsInRegion ?? 0) })}<span className="eco-info-kind">{t(INFO_KINDS.observed)}</span></dd>
        {Object.entries(result.variables).map(([name, v]) => (
          <React.Fragment key={name}>
            <dt>{t(VARIABLE_LABELS[name])}</dt>
            <dd><span className={`eco-state eco-outcome-${v.outcome}`}>{t(OUTCOME_LABELS[v.outcome])}</span> {explainVariable(v, t, num)}</dd>
          </React.Fragment>
        ))}
        <dt>{t('Confianza')}</dt>
        <dd>{confidenceText(result.confidence, t)}</dd>
        <dt>{t('Incertidumbre')}</dt>
        <dd className="eco-small">{result.uncertainty.map(code => t(UNCERTAINTY_LABELS[code] ?? code)).join(' ')}</dd>
      </dl>

      <h4>{t('De dónde sale cada dato')}</h4>
      <ul className="eco-plain eco-small eco-evidence">
        {items.map((e, i) => (
          <li key={i}><span className="eco-info-kind">{t(INFO_KINDS[e.kind])}</span> {t(e.text, e.values)}{e.source ? ` · ${e.source}` : ''}</li>
        ))}
      </ul>

      <h4>{t('Efectos que aún no se evalúan')}</h4>
      <ul className="eco-plain eco-small eco-future">
        {effectDimensions().map(d => <li key={d.id}><b>{t(d.label)}</b>: {t('sin modelo integrado')}.</li>)}
      </ul>
      <p className="fine-print">{t('AetherScope no calcula estos efectos: no hay modelos ni datos abiertos integrados para hacerlo con rigor. Se muestran para que quede claro qué falta.')}</p>
    </section>
  );
}
