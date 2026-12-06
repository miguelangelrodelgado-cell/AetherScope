import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { thermalProfile } from '../../biodiversity/thermalTraits.js';

const METRIC_LABEL = {
  ctmax: 'temperatura crítica máxima (CTmax), medida en laboratorio',
  'ctmax-extrapolated': 'CTmax estimado extrapolando una curva de rendimiento (no medido)',
  LT50: 'temperatura letal para el 50 % (LT50)',
  LT100: 'temperatura letal para el 100 % (LT100)',
  ctmin: 'temperatura crítica mínima (CTmin), medida en laboratorio',
  'ctmin-extrapolated': 'CTmin estimado extrapolando una curva de rendimiento (no medido)'
};
const PERFORMANCE_LABEL = {
  'sprint-speed': 'temperatura corporal de máxima velocidad de carrera',
  'population-growth-rate': 'temperatura de máxima tasa de crecimiento poblacional'
};

/**
 * Documented thermal information of a species (0.25), shared by the species
 * sheet and the impact panel. It keeps apart what was MEASURED on the animal
 * (limits, optimum: laboratory data) from the temperatures of the places
 * where it was RECORDED (envelope: habitat, not tolerance).
 *   entry     merged thermal entry (thermalTraits.js) or null
 *   habitat   absolute baseline of the place (NEX-GDDP-CMIP6), optional
 *   envelope  climate envelope of the species, optional
 */
export default function ThermalInfo({ entry, habitat = null, envelope = null }) {
  const { t, intl } = useI18n();
  const f = value => new Intl.NumberFormat(intl, { maximumFractionDigits: 1 }).format(value);
  const profile = thermalProfile(entry, habitat);
  const deg = new Intl.NumberFormat(intl, { maximumFractionDigits: 2 });
  const where = at => (at && Number.isFinite(at.lat) ? t('población medida en lat. {lat}°, lon. {lon}°', { lat: deg.format(at.lat), lon: deg.format(at.lon) }) : t('sin coordenadas de la población medida'));
  const range = envelope?.tmaxMean;

  return (
    <div className="eco-thermal">
      <dl className="eco-dl">
        <dt>{t('Límite superior')}</dt>
        <dd>
          {profile.upper ? (
            <>
              <b>{f(profile.upper.value)} °C</b> · {t(METRIC_LABEL[profile.upper.metric] ?? profile.upper.metric ?? '')}
              <span className="eco-small eco-block">{profile.upper.reference} · {where(profile.upper.measuredAt)}{profile.upper.n ? ` · n = ${profile.upper.n}` : ''}</span>
              {!profile.upper.usable && profile.upper.reason && <span className="eco-small eco-block eco-muted">{t('No se usa para clasificar: {reason}', { reason: t(profile.upper.reason) })}</span>}
            </>
          ) : <span className="eco-muted">{t('No documentado en las fuentes integradas.')}</span>}
        </dd>

        <dt>{t('Límite inferior')}</dt>
        <dd>
          {profile.lower ? (
            <>
              <b>{f(profile.lower.value)} °C</b> · {t(METRIC_LABEL[profile.lower.metric] ?? profile.lower.metric ?? '')}
              <span className="eco-small eco-block">{profile.lower.reference} · {where(profile.lower.measuredAt)}</span>
              {profile.lower.reason && <span className="eco-small eco-block eco-muted">{t(profile.lower.reason)}</span>}
            </>
          ) : <span className="eco-muted">{t('No documentado en las fuentes integradas.')}</span>}
        </dd>

        <dt>{t('Temperatura óptima')}</dt>
        <dd>
          {profile.optima.length ? profile.optima.map((o, i) => (
            <span key={i} className="eco-block">
              <b>{f(o.value)} °C</b> · {t(PERFORMANCE_LABEL[o.performance] ?? o.performance)}
              <span className="eco-small eco-block">{o.reference} · {where(o.measuredAt)}</span>
            </span>
          )) : <span className="eco-muted">{t('No documentada en las fuentes integradas.')}</span>}
        </dd>

        {profile.safetyMargin && (
          <>
            <dt>{t('Margen de seguridad térmica')}</dt>
            <dd>
              {t('{a} °C hasta la máxima más alta del lugar y {b} °C hasta la máxima diaria media (CTmax menos la temperatura del aire, clima actual).', { a: f(profile.safetyMargin.toHighest), b: f(profile.safetyMargin.toMeanMax) })}
            </dd>
          </>
        )}

        <dt>{t('Temperaturas donde se ha registrado')}</dt>
        <dd>
          {range ? (
            <>
              {t('Máxima media del mes más cálido: {min}–{max} °C (90 % central: {p05}–{p95} °C).', { min: f(range.min), max: f(range.max), p05: f(range.p05), p95: f(range.p95) })}
              <span className="eco-small eco-block eco-muted">{t('Es el clima de los lugares con registros (hábitat), no un límite de supervivencia.')}</span>
            </>
          ) : <span className="eco-muted">{t('Sin registros suficientes para estimarlas.')}</span>}
        </dd>
      </dl>
    </div>
  );
}
