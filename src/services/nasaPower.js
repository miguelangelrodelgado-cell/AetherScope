const NASA_POWER_MONTHLY_URL = 'https://power.larc.nasa.gov/api/temporal/monthly/point';

const PARAMETERS = ['T2M', 'T2M_MAX', 'T2M_MIN', 'PRECTOTCORR', 'RH2M', 'WS10M'];
const FILL_VALUE = -999;

function readParameterValues(parameterObject, parameterName) {
  const values = parameterObject?.[parameterName];
  if (!values || typeof values !== 'object' || Array.isArray(values)) return [];

  return Object.entries(values)
    .map(([period, rawValue]) => ({
      period,
      value: rawValue == null || Number(rawValue) === FILL_VALUE || !Number.isFinite(Number(rawValue))
        ? null
        : Number(rawValue)
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

function getUnit(payload, parameter, fallback) {
  return payload?.parameters?.[parameter]?.units
    || payload?.header?.parameters?.[parameter]?.units
    || fallback;
}

export async function getNasaPowerMonthly(latitude, longitude, startYear, endYear, signal) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const firstYear = Number(startYear);
  const lastYear = Number(endYear);
  const latestCompleteYear = new Date().getFullYear() - 1;

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Las coordenadas no son válidas para consultar NASA POWER.');
  }

  if (!Number.isInteger(firstYear) || !Number.isInteger(lastYear) ||
      firstYear < 1981 || lastYear > latestCompleteYear || firstYear > lastYear) {
    throw new Error(`Selecciona años entre 1981 y ${latestCompleteYear}, con el año inicial anterior o igual al final.`);
  }

  const params = new URLSearchParams({
    parameters: PARAMETERS.join(','),
    community: 'AG',
    longitude: String(lng),
    latitude: String(lat),
    start: String(firstYear),
    end: String(lastYear),
    format: 'JSON'
  });

  const response = await fetch(`${NASA_POWER_MONTHLY_URL}?${params}`, {
    signal,
    headers: { Accept: 'application/json' }
  });

  if (!response.ok) {
    let detail = '';
    try {
      const payload = await response.json();
      detail = (Array.isArray(payload?.messages) ? payload.messages.join(' ') : payload?.messages) || payload?.message || payload?.error || '';
    } catch {
      // NASA POWER may return a non-JSON error response.
    }
    throw new Error(detail || `NASA POWER respondió con HTTP ${response.status}.`);
  }

  const payload = await response.json();
  const parameterData = payload?.properties?.parameter;
  const temperature = readParameterValues(parameterData, 'T2M');
  if (!temperature.length) {
    const apiMessage = Array.isArray(payload?.messages) ? payload.messages.filter(Boolean).join(' ') : '';
    throw new Error(apiMessage || 'NASA POWER no devolvió una serie mensual válida para este punto.');
  }

  const byParameter = Object.fromEntries(
    PARAMETERS.map(name => [name, new Map(readParameterValues(parameterData, name).map(item => [item.period, item.value]))])
  );

  // The monthly endpoint also returns a period "YYYY13" holding NASA POWER's
  // annual value. It is not a calendar month: keep only months 01–12 in the
  // monthly series and count the annual entries so the UI can disclose them.
  let annualPeriodsExcluded = 0;
  const rows = temperature.map(({ period, value }) => {
    if (!/^\d{6}$/.test(period)) return null;
    const month = Number(period.slice(4, 6));
    if (month === 13) {
      annualPeriodsExcluded += 1;
      return null;
    }
    if (month < 1 || month > 12) return null;
    return {
      period,
      year: Number(period.slice(0, 4)),
      month,
      mean: value,
      max: byParameter.T2M_MAX.get(period) ?? null,
      min: byParameter.T2M_MIN.get(period) ?? null,
      precipitationRate: byParameter.PRECTOTCORR.get(period) ?? null,
      humidity: byParameter.RH2M.get(period) ?? null,
      windSpeed: byParameter.WS10M.get(period) ?? null
    };
  }).filter(Boolean);

  if (!rows.length) {
    throw new Error('No hay meses válidos en la respuesta de NASA POWER para el periodo solicitado.');
  }

  // Values equal to the fill value (-999) are already null. Count them per
  // variable so missing data is reported instead of hidden.
  const missingValues = {
    temperature: rows.filter(row => row.mean == null).length,
    maximum: rows.filter(row => row.max == null).length,
    minimum: rows.filter(row => row.min == null).length,
    precipitationRate: rows.filter(row => row.precipitationRate == null).length,
    humidity: rows.filter(row => row.humidity == null).length,
    windSpeed: rows.filter(row => row.windSpeed == null).length
  };

  return {
    latitude: Number(payload?.geometry?.coordinates?.[1] ?? lat),
    longitude: Number(payload?.geometry?.coordinates?.[0] ?? lng),
    elevation: payload?.geometry?.coordinates?.[2] ?? null,
    startYear: firstYear,
    endYear: lastYear,
    community: payload?.parameters?.community || 'AG',
    units: {
      temperature: getUnit(payload, 'T2M', '°C'),
      precipitationRate: getUnit(payload, 'PRECTOTCORR', 'mm/day'),
      humidity: getUnit(payload, 'RH2M', '%'),
      windSpeed: getUnit(payload, 'WS10M', 'm/s')
    },
    annualPeriodsExcluded,
    missingValues,
    rows
  };
}
