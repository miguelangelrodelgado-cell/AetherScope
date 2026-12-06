// Labels shared by the ecological lab and the «Impacto ecológico» panel
// (0.25). Responsible wording: no result says that a species will suffer,
// die, stop reproducing or disappear.

/** Short labels of the six outcomes (summary boxes, tags). */
export const OUTCOME_LABELS = {
  stable: 'Relativamente estable',
  moderate: 'Cambio moderado',
  outside: 'Fuera del intervalo documentado',
  stress: 'Posible estrés térmico',
  incompatible: 'Posible incompatibilidad fisiológica',
  insufficient: 'Evidencia insuficiente'
};

/** What each outcome means (glossaries). */
export const OUTCOME_HELP = {
  stable: 'Con la evidencia disponible, el escenario mantiene las condiciones del lugar dentro de lo documentado para la especie (dentro del 90 % central de su intervalo registrado y por debajo de su límite térmico medido).',
  moderate: 'Posible reducción de idoneidad ambiental: el escenario sale del 90 % central del intervalo donde se ha registrado la especie, sin salir del intervalo completo.',
  outside: 'Condiciones fuera del intervalo documentado: el escenario sale del intervalo climático donde se ha registrado la especie. No demuestra que no pueda vivir en esas condiciones.',
  stress: 'Riesgo potencial de estrés térmico: la temperatura máxima más alta del escenario alcanza el límite térmico medido en laboratorio. Solo con evidencia fisiológica.',
  incompatible: 'Posible incompatibilidad con límites fisiológicos conocidos: la temperatura máxima diaria habitual del escenario alcanza el límite térmico medido. Solo con evidencia fisiológica.',
  insufficient: 'Evidencia insuficiente para determinar el impacto: no hay límite fisiológico documentado ni registros suficientes para estimar un intervalo climático.'
};

export const UNCERTAINTY_LABELS = {
  'hypothetical-scenario': 'Escenario hipotético elegido por el usuario; no es una proyección.',
  'air-vs-body-temperature': 'El límite se compara con la temperatura del aire; la temperatura del cuerpo depende de la sombra, la humedad y el comportamiento.',
  'no-absolute-baseline': 'No se obtuvo la temperatura absoluta del lugar (NASA NEX-GDDP-CMIP6); el límite fisiológico no se aplica.',
  'few-records': 'Pocos registros o pocas celdas de rejilla para estimar una envolvente.',
  'envelope-is-not-tolerance': 'La envolvente describe dónde se ha registrado la especie, no lo que tolera.',
  'sampling-bias': 'Los registros se concentran donde hay más observadores y colecciones.',
  'grid-resolution': 'Clima de rejilla de unos 55 km: no representa microclimas ni el interior del bosque.',
  'reanalysis-climate': 'Clima de referencia de un reanálisis (NASA POWER, MERRA-2), con sesgos locales.',
  'no-baseline': 'Sin clima de referencia del lugar.',
  'measured-elsewhere': 'El límite se midió en otra población, a más de 250 km de este lugar; la tolerancia puede variar entre poblaciones.',
  'extreme-scenario': 'Escenario extremo: el cambio supera los 6 °C que exploran el simulador global y el laboratorio. Se evalúa igual, especie por especie, pero queda fuera del intervalo de los escenarios integrados.',
  'already-at-baseline': 'La máxima más alta del clima actual ya alcanza el límite medido y la especie vive aquí: esa comparación no indica un cambio, por eso solo cuenta la máxima diaria habitual.',
  'cold-limit-not-compared': 'Enfriamiento: el clima de referencia integrado no tiene temperaturas mínimas diarias, así que el límite inferior documentado no se compara.'
};

export const VARIABLE_LABELS = { temperature: 'Temperatura', precipitation: 'Precipitación', humidity: 'Humedad relativa' };

export const CONFIDENCE_LABELS = { medium: 'Confianza media', low: 'Confianza baja', insufficient: 'Sin evidencia suficiente' };

export const LOCAL_CHANGE_NOTES = {
  'precipitation-not-simulated': 'El simulador global no cambia la precipitación: se mantiene la actual.',
  'humidity-not-simulated': 'El simulador global no cambia la humedad: se mantiene la actual.',
  'latitude-pattern-illustrative': 'El cambio local sale del patrón ilustrativo por latitud del simulador, no de un modelo regional.',
  'precipitation-not-comparable': 'La precipitación del simulador (mm/día, una intensidad momentánea) no es comparable con la precipitación anual del intervalo de la especie: no se usa.',
  'instantaneous-reference': 'La referencia es la temperatura actual de Open-Meteo, un valor del momento; el cambio se suma al clima medio del lugar.',
  'humidity-reference-missing': 'No se obtuvo la humedad actual: la humedad no cambia en la evaluación.',
  'humidity-not-set': 'La humedad se aplica cuando mueves su control: el valor inicial del simulador (50 %) no es un dato del lugar.'
};

/** One sentence explaining a variable's result. */
export function explainVariable(v, t, num) {
  if (!v) return t('sin evidencia');
  const parts = [];
  if (v.basis === 'physiological') {
    if (v.exposure) parts.push(t('Límite medido (CTmax) {ctmax} °C; máxima diaria media del escenario {typical} °C y máxima más alta {extreme} °C.', { ctmax: num.f(v.threshold), typical: num.f(v.exposure.meanDailyMax), extreme: num.f(v.exposure.highestDailyMax) }));
    if (v.reason) parts.push(t(v.reason));
    if (v.envelope) parts.push(explainEnvelope(v.envelope, t, num));
    return parts.filter(Boolean).join(' ');
  }
  if (v.outcome === 'insufficient' || v.state === 'insufficient') return t(v.reason ?? 'sin evidencia');
  return explainEnvelope(v, t, num);
}

function explainEnvelope(v, t, num) {
  if (!v || v.outcome === 'insufficient' || !v.range) return v?.reason ? t(v.reason) : '';
  const unit = v.unit;
  const range = `${num.f(v.range.min)}–${num.f(v.range.max)} ${unit}`;
  if (v.outside === 'above') return t('Escenario {value} {unit}, por encima del máximo registrado ({range}).', { value: num.f(v.projected), unit, range });
  if (v.outside === 'below') return t('Escenario {value} {unit}, por debajo del mínimo registrado ({range}).', { value: num.f(v.projected), unit, range });
  if (v.tail) {
    const core = `${num.f(v.range.p05)}–${num.f(v.range.p95)} ${unit}`;
    return t('Escenario {value} {unit}: dentro del rango registrado ({range}) pero fuera del 90 % central ({core}).', { value: num.f(v.projected), unit, range, core });
  }
  return t('Escenario {value} {unit}, dentro del rango registrado ({range}).', { value: num.f(v.projected), unit, range });
}
