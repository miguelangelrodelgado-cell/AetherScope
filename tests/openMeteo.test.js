import test from 'node:test';
import assert from 'node:assert/strict';
import { getCurrentWeather } from '../src/services/weather.js';
import { searchLocations } from '../src/services/geocoding.js';
import { getHistoricalWeather } from '../src/services/historicalWeather.js';
import { mockFetch, jsonResponse } from './helpers.js';

test('meteorología actual: rechaza coordenadas inválidas sin consultar', async () => {
  const m = mockFetch(() => { throw new Error('no debería consultar'); });
  try {
    await assert.rejects(getCurrentWeather(91, 0), /no son válidas/);
    await assert.rejects(getCurrentWeather(0, -181), /no son válidas/);
    await assert.rejects(getCurrentWeather('x', 0), /no son válidas/);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('meteorología actual: solicita las 11 variables y conserva unidades de la API', async () => {
  const m = mockFetch(() => jsonResponse({
    latitude: 4.7, longitude: -74.1, timezone: 'America/Bogota',
    current_units: { temperature_2m: '°C', wind_speed_10m: 'km/h' },
    current: { time: '2026-11-14T10:00', temperature_2m: 14.2, relative_humidity_2m: 80, apparent_temperature: 13, is_day: 1, precipitation: 0.1, weather_code: 3, cloud_cover: 90, pressure_msl: 1025, wind_speed_10m: 6, wind_direction_10m: 120, wind_gusts_10m: 15 }
  }));
  try {
    const data = await getCurrentWeather(4.7, -74.1);
    const url = new URL(m.calls[0]);
    assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
    assert.equal(url.searchParams.get('current').split(',').length, 11);
    assert.equal(url.searchParams.get('timezone'), 'auto');
    assert.equal(url.searchParams.get('forecast_days'), '1');
    assert.equal(data.units.wind_speed_10m, 'km/h');
    assert.equal(data.temperature, 14.2);
  } finally { m.restore(); }
});

test('meteorología actual: HTTP fallido produce error, no datos', async () => {
  const m = mockFetch(() => jsonResponse({ error: true }, 503));
  try { await assert.rejects(getCurrentWeather(4, -74), /HTTP 503/); } finally { m.restore(); }
});

test('meteorología actual: respuesta incompleta produce error', async () => {
  const m = mockFetch(() => jsonResponse({ current: { temperature_2m: 1 } }));
  try { await assert.rejects(getCurrentWeather(4, -74), /incompletos/); } finally { m.restore(); }
});

test('meteorología actual: la cancelación se propaga como AbortError', async () => {
  const m = mockFetch(() => jsonResponse({}));
  const c = new AbortController(); c.abort();
  try { await assert.rejects(getCurrentWeather(4, -74, c.signal), { name: 'AbortError' }); } finally { m.restore(); }
});

test('geocodificación: parámetros y normalización, descarta coordenadas inválidas', async () => {
  const m = mockFetch(() => jsonResponse({ results: [
    { id: 1, name: 'Bogotá', latitude: 4.6, longitude: -74.08, country: 'Colombia', country_code: 'CO', admin1: 'Bogotá D.C.', population: 7e6, timezone: 'America/Bogota', elevation: 2640 },
    { id: 2, name: 'Roto', latitude: 200, longitude: 0 }
  ] }));
  try {
    const out = await searchLocations('Bogo');
    const url = new URL(m.calls[0]);
    assert.equal(url.searchParams.get('count'), '8');
    assert.equal(url.searchParams.get('language'), 'es');
    assert.equal(out.length, 1);
    assert.deepEqual(Object.keys(out[0]).sort(), ['admin1','admin2','country','countryCode','elevation','featureCode','id','latitude','longitude','name','population','timezone']);
  } finally { m.restore(); }
});

test('historial: valida intervalo de 366 días y fechas', async () => {
  const m = mockFetch(() => { throw new Error('no'); });
  try {
    await assert.rejects(getHistoricalWeather(4, -74, '2024-01-01', '2025-01-02'), /366/);
    await assert.rejects(getHistoricalWeather(4, -74, '2024-02-01', '2024-01-01'), /posterior/);
    await assert.rejects(getHistoricalWeather(4, -74, '2024/01/01', '2024-01-02'), /válido/);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('historial: fechas reportadas corresponden a días con datos reales', async () => {
  const m = mockFetch(() => jsonResponse({
    latitude: 4.6, longitude: -74.1, timezone: 'America/Bogota',
    daily_units: { temperature_2m_mean: '°C', precipitation_sum: 'mm' },
    daily: {
      time: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'],
      temperature_2m_mean: [14, 15, 13, null],
      temperature_2m_max: [19, 20, 18, null],
      temperature_2m_min: [9, 10, 8, null],
      precipitation_sum: [1.2, null, 3, null]
    }
  }));
  try {
    const d = await getHistoricalWeather(4.6, -74.1, '2026-11-01', '2026-11-04');
    const url = new URL(m.calls[0]);
    assert.equal(url.searchParams.get('daily'), 'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum');
    assert.equal(url.searchParams.get('precipitation_unit'), 'mm');
    assert.equal(d.rows.length, 3);
    assert.equal(d.startDate, '2026-11-01');
    assert.equal(d.endDate, '2026-11-03');
    assert.equal(d.requestedEndDate, '2026-11-04');
    assert.equal(d.daysWithPrecipitation, 2);
    assert.equal(d.rows[1].precipitation, null, 'precipitación ausente no se rellena');
  } finally { m.restore(); }
});
