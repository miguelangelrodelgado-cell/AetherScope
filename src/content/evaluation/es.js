// Plain-language explanation of an evaluated point, in Spanish.
// Receives the numbers computed by src/science/changeEvaluation.js; it only
// words them. It never adds thresholds, impacts or conclusions that the
// criterion does not support. Keep ids/structure when translating (en, pt).
import { formatNumber } from '../../components/charts/scale.js';

const signed = (value, digits) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}`;

export const CATEGORY_TEXT = {
  high: {
    label: 'Señal de riesgo elevado',
    legend: 'El cambio supera al menos 2 veces la variabilidad habitual entre años (criterio de riesgo elevado del indicador).'
  },
  attention: {
    label: 'Señal de atención',
    legend: 'El cambio supera la variabilidad habitual entre años (1 vez o más), sin llegar al criterio de riesgo elevado.'
  },
  none: {
    label: 'Sin señal relevante detectada',
    legend: 'El cambio no supera los criterios definidos. No significa que no haya riesgo climático.'
  },
  insufficient: {
    label: 'Evidencia insuficiente',
    legend: 'Faltan años con datos completos o no se puede medir la variabilidad: no se clasifica.'
  }
};

export const LEGEND_TITLE = '¿Qué significa cada punto?';

export const translateReason = reason => reason;

export const PROJECTION_NOTE = 'Resultado de una simulación climática; no es un pronóstico meteorológico.';

/**
 * Three explicit steps for one point:
 *   change   – what the simulation shows (always, when there are values)
 *   signal   – does it exceed the estimated historical variability?
 *   meaning  – possible climate implication, worded for the category
 */
export function explainPoint(point, indicator, { reference, decade }) {
  const d = indicator.digits;
  const unit = indicator.unit;
  const isTemp = indicator.id === 'tx';
  const out = { change: null, signal: null, meaning: null };

  if (Number.isFinite(point.delta)) {
    const amount = `${formatNumber(Math.abs(point.delta), d)} ${unit}`;
    const more = point.delta >= 0;
    const percent = point.percent != null ? ` (${signed(point.percent, 0)} %)` : '';
    out.change = isTemp
      ? `El modelo simula una temperatura máxima diaria media de ${formatNumber(point.evaluatedMean, d)} °C en ${decade}, frente a ${formatNumber(point.referenceMean, d)} °C en ${reference}: ${amount} ${more ? 'más' : 'menos'}.`
      : `El modelo simula ${formatNumber(point.evaluatedMean, d)} mm de precipitación al año en ${decade}, frente a ${formatNumber(point.referenceMean, d)} mm en ${reference}: ${amount} ${more ? 'más' : 'menos'}${percent}.`;
  }

  if (point.category === 'insufficient') {
    out.signal = `No se puede comparar el cambio con la variabilidad histórica: ${point.reasons.join('; ')}.`;
    out.meaning = 'Sin una referencia fiable no se asigna ninguna clasificación. La diferencia, si aparece, es solo informativa.';
    return out;
  }

  const times = formatNumber(Math.abs(point.snr), 1);
  const noise = `${formatNumber(point.noise, d)} ${unit}`;
  const { attention, high } = indicator.criteria;
  out.signal = `En ${reference}, el valor cambiaba de un año a otro en torno a ±${noise} (desviación típica, sin la tendencia). El cambio equivale a ${times} veces esa variabilidad: `
    + (point.category === 'high'
      ? `supera el criterio de atención (${attention}) y el de riesgo elevado (${high}).`
      : point.category === 'attention'
        ? `supera el criterio de atención (${attention}), pero no el de riesgo elevado (${high}).`
        : point.opposite
          ? `es un cambio claro, pero hacia valores más bajos, y este criterio solo evalúa aumentos de la temperatura máxima.`
          : `no supera el criterio de atención (${attention}).`);

  if (point.category === 'high') {
    out.meaning = isTemp
      ? 'Con un aumento así, un año típico de este periodo sería muy poco habitual en el clima de referencia. Máximas más altas pueden aumentar el estrés por calor en personas, cultivos y ecosistemas; el riesgo real también depende de la exposición y la vulnerabilidad del lugar, que esta evaluación no mide.'
      : point.delta < 0
        ? 'Una disminución así haría que un año típico fuera muy poco habitual en el clima de referencia. Podría implicar menos agua disponible y años secos más frecuentes; el riesgo real depende también del uso del agua y de la vulnerabilidad del lugar.'
        : 'Un aumento así haría que un año típico fuera muy poco habitual en el clima de referencia. Podría implicar cambios en la disponibilidad de agua o excesos de agua; los totales anuales no muestran por sí solos lluvias intensas ni inundaciones.';
  } else if (point.category === 'attention') {
    out.meaning = isTemp
      ? 'El calentamiento simulado ya es mayor que las variaciones habituales entre años, por lo que conviene prestar atención a su evolución en las décadas siguientes.'
      : `El cambio en la lluvia anual (${point.delta < 0 ? 'menos' : 'más'} agua) ya es mayor que las variaciones habituales entre años, por lo que conviene prestar atención a su evolución.`;
  } else {
    out.meaning = point.opposite
      ? 'El periodo es más fresco que la referencia. No se marca como señal de riesgo porque el criterio evalúa el calentamiento.'
      : 'En este periodo el cambio simulado queda dentro de las variaciones habituales entre años. Esto no significa ausencia de riesgo climático: otros indicadores, otros modelos o los extremos diarios pueden mostrar cambios.';
  }
  return out;
}

/** Limitations shown on every card (plus period-specific notes). */
export function limitationsFor({ decade, overlapsReference, mixesExperiments, model, realization, spacing }) {
  const list = [
    `Un solo modelo (${model || 'ACCESS-CM2'}) y una realización (${realization || 'r1i1p1f1'}): no representa el rango de modelos CMIP6 ni toda la variabilidad interna. No es una prueba de significancia estadística ni indica consenso entre modelos.`,
    'La variabilidad se estima con los 30 años simulados de la referencia; con otra muestra el valor sería algo distinto.',
    `Valor de una celda de 0,25° muestreada cada ${spacing || '10°'}, no un promedio de la región.`,
    'Se evalúa el promedio anual; no se evalúan los extremos diarios ni los cambios por estación.',
    'El riesgo climático combina la amenaza con la exposición y la vulnerabilidad; aquí solo se evalúa la señal de la amenaza.'
  ];
  if (overlapsReference) list.push(`La década ${decade} se solapa con el periodo de referencia, así que se espera poca diferencia.`);
  if (mixesExperiments) list.push(`La década ${decade} une la simulación histórica (hasta 2014) con el escenario elegido (desde 2015), como es habitual en CMIP6.`);
  return list;
}
