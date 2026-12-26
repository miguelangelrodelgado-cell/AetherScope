import { getServiceJson } from './request.js';
import { recentConditions } from './climateCopies.js';

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';

const TIMEOUT_MS = 15000;

const CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m'
].join(',');

export async function getCurrentWeather(latitude, longitude, signal) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Las coordenadas no son válidas para consultar el tiempo.');
  }

  return recentConditions({ latitude: lat, longitude: lng, signal }, () => downloadCurrent({ lat, lng, signal }));
}

async function downloadCurrent({ lat, lng, signal }) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    current: CURRENT_FIELDS,
    timezone: 'auto',
    forecast_days: '1'
  });

  const data = await getServiceJson(`${WEATHER_URL}?${params}`, {
    service: 'El servicio meteorológico',
    signal,
    timeoutMs: TIMEOUT_MS
  });
  if (!data?.current || !data?.current_units) {
    throw new Error('El servicio meteorológico devolvió datos incompletos.');
  }

  const current = data.current;
  const requiredValues = [
    current.temperature_2m,
    current.relative_humidity_2m,
    current.apparent_temperature,
    current.precipitation,
    current.weather_code,
    current.wind_speed_10m
  ];

  if (!requiredValues.every(value => Number.isFinite(Number(value)))) {
    throw new Error('No hay suficientes variables meteorológicas para este punto.');
  }

  return {
    latitude: data.latitude,
    longitude: data.longitude,
    elevation: data.elevation ?? null,
    timezone: data.timezone ?? 'Zona horaria no disponible',
    time: current.time,
    interval: current.interval ?? null,
    temperature: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    apparentTemperature: current.apparent_temperature,
    isDay: Boolean(current.is_day),
    precipitation: current.precipitation,
    weatherCode: current.weather_code,
    cloudCover: current.cloud_cover,
    pressure: current.pressure_msl,
    windSpeed: current.wind_speed_10m,
    windDirection: current.wind_direction_10m,
    windGusts: current.wind_gusts_10m,
    units: data.current_units
  };
}

export function describeWeatherCode(code) {
  const descriptions = {
    0: 'Despejado',
    1: 'Mayormente despejado',
    2: 'Parcialmente nublado',
    3: 'Nublado',
    45: 'Niebla',
    48: 'Niebla con escarcha',
    51: 'Llovizna ligera',
    53: 'Llovizna moderada',
    55: 'Llovizna intensa',
    56: 'Llovizna helada ligera',
    57: 'Llovizna helada intensa',
    61: 'Lluvia ligera',
    63: 'Lluvia moderada',
    65: 'Lluvia intensa',
    66: 'Lluvia helada ligera',
    67: 'Lluvia helada intensa',
    71: 'Nevada ligera',
    73: 'Nevada moderada',
    75: 'Nevada intensa',
    77: 'Granos de nieve',
    80: 'Chubascos ligeros',
    81: 'Chubascos moderados',
    82: 'Chubascos violentos',
    85: 'Chubascos de nieve ligeros',
    86: 'Chubascos de nieve intensos',
    95: 'Tormenta',
    96: 'Tormenta con granizo ligero',
    99: 'Tormenta con granizo intenso'
  };
  return descriptions[Number(code)] ?? 'Condición no clasificada';
}
