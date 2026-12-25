// Validation of one annual summary of NEX-GDDP-CMIP6 (the record produced by
// getNexGddpGlobalYear, stored in this browser, read from a precomputed
// dataset or returned by /api/nex-annual). An incomplete or corrupt record is
// rejected and never reaches the thermal layer or the evaluation: the year is
// then requested again from NASA instead of being shown with invented values.
//
// The checks only test the SHAPE and the physical plausibility of values that
// were already computed with the usual conversions (K → °C, kg m⁻² s⁻¹ → mm);
// they do not change, round or fill anything.
import { DATA_START_YEAR, DATA_END_YEAR, experimentForYear, isValidDailyCelsius } from './nexGddp.js';
import { isSampledCell } from './nexGddpGlobal.js';

const STRIDES = [20, 40];
const MAX_CELLS = { 40: 15 * 36, 20: 30 * 72 }; // strided 600 × 1440 grid

export class InvalidAnnualFieldError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidAnnualFieldError';
    this.kind = 'invalid';
  }
}

const finite = Number.isFinite;

/** Reason why `record` is not a usable annual summary, or null when it is. */
export function annualFieldProblem(record, { variable, year, scenario, stride } = {}) {
  if (!record || typeof record !== 'object') return 'registro vacío';
  if (variable && record.variable !== variable) return `variable ${record.variable} en lugar de ${variable}`;
  if (year !== undefined && record.year !== Number(year)) return `año ${record.year} en lugar de ${year}`;
  if (!Number.isInteger(record.year) || record.year < DATA_START_YEAR || record.year > DATA_END_YEAR) return `año fuera de cobertura (${record.year})`;
  if (stride !== undefined && record.stride !== Number(stride)) return `muestreo ${record.stride} en lugar de ${stride}`;
  if (!STRIDES.includes(record.stride)) return `muestreo no válido (${record.stride})`;
  if (scenario && record.experiment && record.experiment !== experimentForYear(record.year, scenario)) return `experimento ${record.experiment} no corresponde a ${record.year}`;
  if (!Array.isArray(record.cells) || !record.cells.length) return 'sin celdas con datos';
  if (record.cells.length > MAX_CELLS[record.stride]) return `demasiadas celdas (${record.cells.length})`;
  // An incomplete year (fewer days) is not rejected here: the evaluation already
  // judges it by its valid days and marks it insufficient, without filling.
  if (finite(record.timeCount) && (record.timeCount < 1 || record.timeCount > 366)) return `año con ${record.timeCount} días en el archivo`;
  // Versions up to 0.25.0-rc.1 stored NCSS years sampled on other cells than OPeNDAP.
  const checkGrid = /^NCSS/.test(record.transport ?? '');
  for (const cell of record.cells) {
    if (!cell || !finite(cell.lat) || !finite(cell.lon) || cell.lat < -90 || cell.lat > 90 || cell.lon < -180 || cell.lon > 180) return 'coordenadas no válidas';
    if (checkGrid && !isSampledCell(cell, record.stride)) return 'celdas fuera de la malla de muestreo';
    if (!Number.isInteger(cell.days) || cell.days < 1 || cell.days > 366) return `días con datos no válidos (${cell.days})`;
    if (record.variable === 'tasmax') {
      if (!isValidDailyCelsius(cell.txm) || !isValidDailyCelsius(cell.txx) || cell.txx < cell.txm - 1e-6) return 'temperaturas no válidas';
      if (!Number.isInteger(cell.txge35) || cell.txge35 < 0 || cell.txge35 > cell.days) return 'recuento de días ≥ 35 °C no válido';
    } else if (record.variable === 'pr') {
      if (!finite(cell.prTotal) || cell.prTotal < 0 || cell.prTotal > 2000 * cell.days) return 'precipitación no válida';
    } else {
      return `variable desconocida (${record.variable})`;
    }
  }
  return null;
}

/** Throws InvalidAnnualFieldError when the record is not usable. */
export function assertAnnualField(record, expected) {
  const problem = annualFieldProblem(record, expected);
  if (problem) {
    const what = `${expected?.variable ?? record?.variable ?? '?'} ${expected?.year ?? record?.year ?? '?'}`;
    throw new InvalidAnnualFieldError(`Datos anuales de NASA incompletos o dañados (${what}): ${problem}. No se usan.`);
  }
  return record;
}
