import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { formatNumber } from '../charts/scale.js';
import { gradientCss } from '../../science/thermalField.js';
import HelpButton from '../help/HelpButton.jsx';

const signed = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), Number.isInteger(value) ? 0 : 1)}`;

/** Legend of the thermal layer with the real values of the scale (°C). */
export default function ThermalLegend({ thermal, compact = false }) {
  const { t } = useI18n();
  const { kind, scale, stops, stats, metric, period, spacing, singleYear } = thermal;
  const label = kind === 'anomaly'
    ? t('Anomalía de {metric}, {period} − 1981–2010 (°C)', { metric, period })
    : t('{metric} proyectada, {period} (°C)', { metric, period });
  const tick = value => (kind === 'anomaly' ? signed(value) : `${value < 0 ? '−' : ''}${formatNumber(Math.abs(value), 0)}`);
  return (
    <section className={`thermal-legend${compact ? ' is-compact' : ''}`} aria-label={t('Leyenda de la capa térmica')}>
      <p className="thermal-legend-title">{label}{!compact && <> <HelpButton topic="eval.thermalLayer" /></>}</p>
      <div className="thermal-ramp" style={{ background: gradientCss(stops) }} aria-hidden="true" />
      <div className="thermal-ticks">
        {scale.ticks.map((value, index) => (
          <span key={value} style={{ left: `${((value - scale.min) / (scale.max - scale.min)) * 100}%` }}>
            {index === 0 && kind !== 'anomaly' ? '≤ ' : ''}{tick(value)}{index === scale.ticks.length - 1 && kind !== 'anomaly' ? ' ≥' : ''}
          </span>
        ))}
      </div>
      {!compact && (
        <>
          <p className="fine-print">
            {t('Datos mostrados: de {min} a {max} °C en {n} celdas.', { min: kind === 'anomaly' ? signed(Number(stats.min.toFixed(1))) : `${stats.min < 0 ? '−' : ''}${formatNumber(Math.abs(stats.min), 1)}`, max: kind === 'anomaly' ? signed(Number(stats.max.toFixed(1))) : `${stats.max < 0 ? '−' : ''}${formatNumber(Math.abs(stats.max), 1)}`, n: stats.count })}
            {stats.outside > 0 && ` ${stats.outside === 1 ? t('1 queda fuera de la escala y se dibuja con el color del extremo.') : t('{n} quedan fuera de la escala y se dibujan con el color del extremo.', { n: stats.outside })}`}
            {stats.skipped > 0 && ` ${stats.skipped === 1 ? t('1 punto sin datos suficientes queda sin color.') : t('{n} puntos sin datos suficientes quedan sin color.', { n: stats.skipped })}`}
          </p>
          <p className="fine-print">
            {t('Representación por celdas: cada recuadro de {spacing} toma el valor de la celda de 0,25° muestreada en su centro; no es una interpolación, un promedio del recuadro ni una medición.', { spacing })}
            {' '}{kind === 'anomaly' ? t('Anomalía calculada en la misma celda, con la misma variable y el mismo método que la referencia.') : t('Escala fija para comparar décadas y escenarios.')}
            {singleYear && kind === 'anomaly' ? ` ${t('Es la anomalía de un solo año: incluye la variabilidad de ese año.')}` : ''}
            {' '}{t('Proyección de un modelo climático (ACCESS-CM2), no observaciones. Los colores térmicos indican temperatura; el riesgo solo lo indican los símbolos.')}
          </p>
        </>
      )}
    </section>
  );
}
