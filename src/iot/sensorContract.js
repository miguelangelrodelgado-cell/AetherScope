// Data contract for future physical sensor nodes (IoT). NOT connected to
// anything in this phase: it defines and validates the JSON a node could send
// so that later integrations do not change the scientific modules.
//
// Principles:
//  - quantities and units are a fixed vocabulary, independent of the sensor
//    model; the sensor is metadata of each measurement;
//  - every reading is marked as MEASURED (provenance.kind = 'measured'), so it
//    can never be mixed up with model estimates or projections;
//  - sensor descriptors (operating ranges from the manufacturers' datasheets)
//    are a registry: adding a model is adding an entry.

export const SENSOR_SCHEMA = 'aetherscope.sensor-reading/1';

export const QUANTITIES = {
  pm2_5: { unit: 'µg/m³', min: 0, max: 1000, label: 'Partículas PM2.5' },
  pm10: { unit: 'µg/m³', min: 0, max: 1000, label: 'Partículas PM10' },
  air_temperature: { unit: '°C', min: -60, max: 70, label: 'Temperatura del aire' },
  relative_humidity: { unit: '%', min: 0, max: 100, label: 'Humedad relativa' },
  air_pressure: { unit: 'hPa', min: 300, max: 1100, label: 'Presión atmosférica' }
};

// Operating ranges stated in the manufacturers' datasheets.
export const SENSOR_MODELS = {
  PMS5003: { maker: 'Plantower', quantities: { pm2_5: { min: 0, max: 1000 }, pm10: { min: 0, max: 1000 } } },
  BME280: { maker: 'Bosch Sensortec', quantities: { air_temperature: { min: -40, max: 85 }, relative_humidity: { min: 0, max: 100 }, air_pressure: { min: 300, max: 1100 } } }
};

const isIsoDate = value => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /\d{4}-\d{2}-\d{2}T/.test(value);

/**
 * Validate one reading. Returns { valid, errors, warnings, reading } where
 * `reading` is the normalised object (only when valid). Unknown sensor models
 * are accepted (with a warning) as long as quantities and units are valid.
 */
export function validateSensorReading(input, { now = Date.now() } = {}) {
  const errors = [];
  const warnings = [];
  if (!input || typeof input !== 'object') return { valid: false, errors: ['el mensaje no es un objeto JSON'], warnings };
  if (input.schema !== SENSOR_SCHEMA) errors.push(`esquema desconocido (${input.schema}); se espera ${SENSOR_SCHEMA}`);
  const node = input.node ?? {};
  if (!node.id || typeof node.id !== 'string') errors.push('node.id es obligatorio');
  const { lat, lon } = node.location ?? {};
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) errors.push('node.location (lat, lon) no es válida');
  if (!isIsoDate(input.timestamp)) errors.push('timestamp debe ser una fecha ISO 8601 con hora');
  else if (Date.parse(input.timestamp) > now + 5 * 60 * 1000) errors.push('timestamp en el futuro');
  if (input.provenance?.kind !== 'measured') errors.push("provenance.kind debe ser 'measured' (los datos de sensores no son estimaciones)");
  if (!Array.isArray(input.measurements) || !input.measurements.length) errors.push('measurements debe ser una lista no vacía');

  const measurements = [];
  for (const [index, m] of (input.measurements ?? []).entries()) {
    const where = `measurements[${index}]`;
    const quantity = QUANTITIES[m?.quantity];
    if (!quantity) { errors.push(`${where}: magnitud desconocida (${m?.quantity})`); continue; }
    if (m.unit !== quantity.unit) { errors.push(`${where}: unidad ${m.unit} no válida para ${m.quantity} (se espera ${quantity.unit})`); continue; }
    if (!Number.isFinite(m.value)) { errors.push(`${where}: valor no numérico`); continue; }
    if (m.value < quantity.min || m.value > quantity.max) { errors.push(`${where}: ${m.value} ${m.unit} fuera del rango físico admitido`); continue; }
    const model = SENSOR_MODELS[m.sensor];
    if (!model) warnings.push(`${where}: modelo de sensor no registrado (${m.sensor ?? 'sin indicar'})`);
    else if (!model.quantities[m.quantity]) errors.push(`${where}: ${m.sensor} no mide ${m.quantity}`);
    else {
      const range = model.quantities[m.quantity];
      if (m.value < range.min || m.value > range.max) warnings.push(`${where}: valor fuera del rango de operación de ${m.sensor}`);
    }
    measurements.push({ quantity: m.quantity, value: m.value, unit: m.unit, sensor: m.sensor ?? null, flags: Array.isArray(m.flags) ? m.flags : [] });
  }
  const valid = errors.length === 0;
  return {
    valid,
    errors,
    warnings,
    reading: valid ? { schema: SENSOR_SCHEMA, node: { id: node.id, location: { lat, lon, elevationM: node.location.elevationM ?? null } }, timestamp: new Date(input.timestamp).toISOString(), provenance: { kind: 'measured' }, measurements } : null
  };
}
