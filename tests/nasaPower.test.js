import test from 'node:test';
import assert from 'node:assert/strict';
import { getNasaPowerMonthly } from '../src/services/nasaPower.js';
import { mockFetch, jsonResponse } from './helpers.js';

// Response shape copied from a real NASA POWER monthly response (Bogotá,
// 2024, consulted 2026-11-14); values reduced and one -999 injected.
function payload() {
  const months = ['01','02','03','04','05','06','07','08','09','10','11','12','13'];
  const series = base => Object.fromEntries(months.map((m, i) => [`2024${m}`, base + i * 0.1]));
  const pr = series(2); pr['202403'] = -999;
  return {
    geometry: { type: 'Point', coordinates: [-74.072, 4.711, 1790.38] },
    properties: { parameter: { T2M: series(19), T2M_MAX: series(25), T2M_MIN: series(12), PRECTOTCORR: pr, RH2M: series(80), WS10M: series(1.5) } },
    parameters: { T2M: { units: 'C' }, PRECTOTCORR: { units: 'mm/day' }, RH2M: { units: '%' }, WS10M: { units: 'm/s' } },
    messages: []
  };
}

test('NASA POWER: parámetros y configuración de la solicitud', async () => {
  const m = mockFetch(() => jsonResponse(payload()));
  try {
    await getNasaPowerMonthly(4.711, -74.072, 2024, 2024);
    const url = new URL(m.calls[0]);
    assert.equal(url.origin + url.pathname, 'https://power.larc.nasa.gov/api/temporal/monthly/point');
    assert.equal(url.searchParams.get('parameters'), 'T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M,WS10M');
    assert.equal(url.searchParams.get('community'), 'AG');
    assert.equal(url.searchParams.get('format'), 'JSON');
  } finally { m.restore(); }
});

test('NASA POWER: el periodo 13 (anual) no se trata como un mes', async () => {
  const m = mockFetch(() => jsonResponse(payload()));
  try {
    const d = await getNasaPowerMonthly(4.711, -74.072, 2024, 2024);
    assert.equal(d.rows.length, 12);
    assert.ok(d.rows.every(r => r.month >= 1 && r.month <= 12));
    assert.equal(d.annualPeriodsExcluded, 1);
  } finally { m.restore(); }
});

test('NASA POWER: -999 es dato ausente y se contabiliza', async () => {
  const m = mockFetch(() => jsonResponse(payload()));
  try {
    const d = await getNasaPowerMonthly(4.711, -74.072, 2024, 2024);
    assert.equal(d.rows.find(r => r.month === 3).precipitationRate, null);
    assert.equal(d.missingValues.precipitationRate, 1);
  } finally { m.restore(); }
});

test('NASA POWER: unidades leídas de la respuesta (PRECTOTCORR es tasa diaria)', async () => {
  const m = mockFetch(() => jsonResponse(payload()));
  try {
    const d = await getNasaPowerMonthly(4.711, -74.072, 2024, 2024);
    assert.equal(d.units.temperature, 'C');
    assert.equal(d.units.precipitationRate, 'mm/day');
    assert.equal(d.latitude, 4.711);
  } finally { m.restore(); }
});

test('NASA POWER: rechaza años fuera de 1981–último año completo', async () => {
  const m = mockFetch(() => { throw new Error('no'); });
  const last = new Date().getFullYear() - 1;
  try {
    await assert.rejects(getNasaPowerMonthly(4, -74, 1980, 1990), /1981/);
    await assert.rejects(getNasaPowerMonthly(4, -74, last, last + 1), /1981/);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('NASA POWER: HTTP fallido transmite el mensaje de la API', async () => {
  const m = mockFetch(() => jsonResponse({ messages: ['Invalid range'] }, 422));
  try { await assert.rejects(getNasaPowerMonthly(4, -74, 2020, 2021), /Invalid range/); } finally { m.restore(); }
});
