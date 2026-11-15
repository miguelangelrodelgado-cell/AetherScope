const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';

const DAILY_FIELDS = [
  'temperature_2m_mean',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum'
].join(',');

export async function getHistoricalWeather(latitude, longitude, startDate, endDate, signal) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Las coordenadas no son válidas para consultar el historial.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error('Selecciona un intervalo de fechas válido.');
  }

  if (startDate > endDate) {
    throw new Error('La fecha inicial no puede ser posterior a la fecha final.');
  }
  const rangeDays = Math.round((new Date(`${endDate}T00:00:00Z`) - new Date(`${startDate}T00:00:00Z`)) / 86400000) + 1;
  if (!Number.isFinite(rangeDays) || rangeDays > 366) {
    throw new Error('El intervalo histórico máximo permitido es de 366 días.');
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    start_date: startDate,
    end_date: endDate,
    daily: DAILY_FIELDS,
    timezone: 'auto',
    temperature_unit: 'celsius',
    precipitation_unit: 'mm'
  });

  const response = await fetch(`${ARCHIVE_URL}?${params}`, {
    signal,
    headers: { Accept: 'application/json' }
  });

  if (!response.ok) {
    let detail = '';
    try {
      const payload = await response.json();
      detail = payload?.reason || payload?.error || '';
    } catch {
      // The service may return a non-JSON error response.
    }
    throw new Error(detail || `El archivo meteorológico respondió con HTTP ${response.status}.`);
  }

  const payload = await response.json();
  const daily = payload?.daily;
  if (!daily || !Array.isArray(daily.time) || !Array.isArray(daily.temperature_2m_mean)) {
    throw new Error('El archivo no devolvió una serie histórica válida para este punto.');
  }

  const rows = daily.time.map((date, index) => ({
    date,
    mean: daily.temperature_2m_mean[index] == null ? null : Number(daily.temperature_2m_mean[index]),
    max: daily.temperature_2m_max?.[index] == null ? null : Number(daily.temperature_2m_max[index]),
    min: daily.temperature_2m_min?.[index] == null ? null : Number(daily.temperature_2m_min[index]),
    precipitation: daily.precipitation_sum?.[index] == null ? null : Number(daily.precipitation_sum[index])
  })).filter(row => row.mean !== null && Number.isFinite(row.mean));

  if (!rows.length) {
    throw new Error('No hay temperaturas históricas disponibles para el intervalo seleccionado.');
  }

  return {
    latitude: payload.latitude,
    longitude: payload.longitude,
    elevation: payload.elevation ?? null,
    timezone: payload.timezone ?? 'Zona horaria no disponible',
    // Report the first and last dates that actually carry data (rows without a
    // valid mean temperature are dropped above), plus the requested interval.
    startDate: rows[0].date,
    endDate: rows[rows.length - 1].date,
    requestedStartDate: startDate,
    requestedEndDate: endDate,
    daysReturned: daily.time.length,
    daysWithPrecipitation: rows.filter(row => Number.isFinite(row.precipitation)).length,
    units: payload.daily_units ?? {},
    rows
  };
}
