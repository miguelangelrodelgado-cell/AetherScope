import test from 'node:test';
import assert from 'node:assert/strict';
import { annualFieldProblem, assertAnnualField, InvalidAnnualFieldError } from '../src/services/annualFieldValidation.js';
import { parseNexAnnualQuery, nexAnnualResponse, NEX_ANNUAL_SCHEMA } from '../src/services/nexAnnualServer.js';

// Synthetic record with the shape produced by getNexGddpGlobalYear (test data only).
const record = (over = {}) => ({
  variable: 'tasmax', year: 2050, stride: 40, experiment: 'ssp245', timeCount: 365,
  cells: [{ lat: 10, lon: -74, days: 365, txm: 33.1, txx: 38.4, txge35: 40 }, { lat: 4.6, lon: -74.1, days: 365, txm: 20.2, txx: 24.9, txge35: 0 }],
  ...over
});

test('a complete annual summary is accepted', () => {
  assert.equal(annualFieldProblem(record(), { variable: 'tasmax', year: 2050, scenario: 'ssp245', stride: 40 }), null);
  assert.equal(assertAnnualField(record(), { variable: 'tasmax', year: 2050 }).year, 2050);
});

test('corrupt or mismatched summaries are rejected, never repaired', () => {
  const cases = [
    [null, /vacío/],
    [record({ year: 2051 }), /año 2051/],
    [record({ stride: 30 }), /muestreo/],
    [record({ experiment: 'historical' }), /experimento/],
    [record({ cells: [] }), /sin celdas/],
    [record({ cells: [{ lat: 95, lon: 0, days: 365, txm: 20, txx: 25, txge35: 0 }] }), /coordenadas/],
    [record({ cells: [{ lat: 0, lon: 0, days: 365, txm: 300, txx: 305, txge35: 0 }] }), /temperaturas/], // Kelvin left unconverted
    [record({ cells: [{ lat: 0, lon: 0, days: 365, txm: 30, txx: 25, txge35: 0 }] }), /temperaturas/], // max below mean
    [record({ cells: [{ lat: 0, lon: 0, days: 10, txm: 30, txx: 36, txge35: 11 }] }), /35/],
    [record({ variable: 'pr', cells: [{ lat: 0, lon: 0, days: 365, prTotal: -1 }] }), /precipitación/]
  ];
  for (const [value, pattern] of cases) assert.match(annualFieldProblem(value, { scenario: 'ssp245', year: 2050 }) ?? 'ok', pattern);
  assert.throws(() => assertAnnualField(record({ cells: [] }), { variable: 'tasmax', year: 2050 }), InvalidAnnualFieldError);
});

test('NCSS years sampled on other cells than OPeNDAP are rejected (stored by versions before the fix)', () => {
  const ncss = (lat, lon, stride = 40) => record({ stride, transport: 'NCSS (NetCDF-3)', cells: [{ lat, lon, days: 365, txm: 20, txx: 25, txge35: 0 }] });
  assert.match(annualFieldProblem(ncss(-49.875, -159.875)) ?? 'ok', /malla/);
  assert.match(annualFieldProblem(ncss(-54.875, -159.875)) ?? 'ok', /malla/);
  assert.equal(annualFieldProblem(ncss(-54.875, -64.875)), null);
  assert.equal(annualFieldProblem(ncss(5.125, 5.125)), null);
  assert.equal(annualFieldProblem(ncss(-57.375, 2.625, 20)), null);
  assert.match(annualFieldProblem(ncss(-59.875, 0.125, 20)) ?? 'ok', /malla/);
});

test('the server route validates its parameters', () => {
  assert.deepEqual(parseNexAnnualQuery({ variable: 'tasmax', year: '2050', scenario: 'ssp585', stride: '20' }), { variable: 'tasmax', year: 2050, scenario: 'ssp585', stride: 20 });
  assert.match(parseNexAnnualQuery({ variable: 'tas', year: '2050', scenario: 'ssp245' }).error, /variable/);
  assert.match(parseNexAnnualQuery({ year: '1900', scenario: 'ssp245' }).error, /año/);
  assert.match(parseNexAnnualQuery({ year: '2050', scenario: 'ssp126' }).error, /escenario/);
  assert.match(parseNexAnnualQuery({ year: '2050', scenario: 'ssp245', stride: '5' }).error, /muestreo/);
});

test('the server answers the same record it read, cached only when valid', async () => {
  const query = { variable: 'tasmax', year: '2050', scenario: 'ssp245', stride: '40' };
  const ok = await nexAnnualResponse(query, { fetchYear: async () => record() });
  assert.equal(ok.status, 200);
  const body = JSON.parse(ok.body);
  assert.equal(body.schema, NEX_ANNUAL_SCHEMA);
  assert.equal(body.via, 'server');
  assert.deepEqual(body.record.cells, record().cells);
  assert.match(ok.headers['Cache-Control'], /s-maxage/);

  const bad = await nexAnnualResponse({ ...query, year: 'x' }, { fetchYear: async () => record() });
  assert.equal(bad.status, 400);

  const invalid = await nexAnnualResponse(query, { fetchYear: async () => record({ cells: [] }) });
  assert.equal(invalid.status, 502);
  assert.equal(invalid.headers['Cache-Control'], 'no-store');

  const slow = await nexAnnualResponse(query, { budgetMs: 20, fetchYear: ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))) });
  assert.equal(slow.status, 504);
  assert.equal(JSON.parse(slow.body).kind, 'timeout');

  const missing = await nexAnnualResponse(query, { fetchYear: async () => { throw new Error('NASA THREDDS no encontró el archivo'); } });
  assert.equal(missing.status, 404);
});
