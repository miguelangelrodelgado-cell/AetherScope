// Future effect dimensions of the ecological simulation (0.25).
//
// The engine evaluates only the thermal and climatic conditions of the place
// against documented evidence. The dimensions below are REGISTERED so the
// interface and future models have a stable place to plug in, but none of
// them has an integrated model: every one reports `status: 'no-model'` and no
// value. A dimension becomes active only when a documented model with open
// data is added (see docs/LABORATORIO-ECOLOGICO.md, «Efectos futuros»).
//
// Shape of an active dimension (for the future):
//   { id, label, status: 'active', evaluate(species, baseline, change) →
//     { outcome, sources, uncertainty } }

export const EFFECT_DIMENSIONS = [
  { id: 'reproduction', label: 'Reproducción', question: '¿Cambian las condiciones para la reproducción (épocas, temperatura de incubación, desarrollo)?' },
  { id: 'activity', label: 'Actividad y comportamiento', question: '¿Cambian las horas en que la especie puede estar activa?' },
  { id: 'food', label: 'Disponibilidad de alimento', question: '¿Cambia la disponibilidad de las especies o recursos de los que se alimenta?' },
  { id: 'water', label: 'Estrés hídrico', question: '¿Aumenta la pérdida de agua o la falta de agua disponible?' },
  { id: 'distribution', label: 'Desplazamiento de la distribución', question: '¿Se desplazan hacia otras zonas o altitudes las condiciones adecuadas?' },
  { id: 'interactions', label: 'Interacciones ecológicas', question: '¿Cambian la depredación, la competencia, el parasitismo o la polinización?' }
].map(dimension => Object.freeze({ ...dimension, status: 'no-model' }));

/** Status of every dimension for a species: no value is ever produced without a model. */
export function effectDimensions() {
  return EFFECT_DIMENSIONS.map(({ id, label, question, status }) => ({ id, label, question, status, value: null }));
}
