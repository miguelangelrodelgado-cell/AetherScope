import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildThermalBuffers, cellAt, linearRgb, toCartesian } from '../src/components/thermalGeometry.js';
import { QUALITY_PRESETS, detectQuality, lowerLevel, pixelRatioFor } from '../src/services/graphicsQuality.js';
import { THERMAL_SCALES, buildThermalCells } from '../src/science/thermalField.js';
import { THERMAL_STYLE } from '../src/components/predictions/thermalStyle.js';

const sample = [
  { lat: 5.125, lon: 25.125, value: 31 },
  { lat: 5.125, lon: 35.125, value: -4 },
  { lat: 85.125, lon: 175.125, value: 2 }
];
const { cells } = buildThermalCells(sample, { kind: 'absolute', scale: THERMAL_SCALES.txm, spacing: 10, alpha: 1 });

test('Rendimiento: coordenadas con la misma convención que globe.gl', () => {
  const [x, y, z] = toCartesian(0, 0, 100);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9 && Math.abs(z - 100) < 1e-9);
  const [, yn] = toCartesian(90, 0, 100, 0.01);
  assert.ok(Math.abs(yn - 101) < 1e-9);
});

test('Rendimiento: todas las celdas térmicas en un solo búfer, un color por celda', () => {
  const step = 2.5;
  const { positions, colors, indices, edges } = buildThermalBuffers(cells, { radius: 100, step });
  // 10° cells at 2.5° → a 5 × 5 vertex grid and 4 × 4 quads (2 triangles each) per
  // cell; the polar cell is clipped (85.125 ± 5 → 89.9).
  const grids = cells.map(cell => {
    const ring = cell.geometry.coordinates[0];
    const lons = ring.map(p => p[0]); const lats = ring.map(p => p[1]);
    return [Math.ceil((Math.max(...lons) - Math.min(...lons)) / step), Math.ceil((Math.max(...lats) - Math.min(...lats)) / step)];
  });
  const perCell = grids.map(([nx, ny]) => (nx + 1) * (ny + 1));
  assert.equal(positions.length / 3, perCell.reduce((a, b) => a + b, 0));
  assert.equal(indices.length, grids.reduce((a, [nx, ny]) => a + nx * ny * 6, 0));
  assert.ok(Math.max(...indices) < positions.length / 3);
  // Triangles never mix vertices of two cells.
  let start = 0; const owner = [];
  perCell.forEach((count, c) => { for (let k = 0; k < count; k += 1) owner[start + k] = c; start += count; });
  for (let k = 0; k < indices.length; k += 3) assert.ok(owner[indices[k]] === owner[indices[k + 1]] && owner[indices[k]] === owner[indices[k + 2]]);
  assert.equal(colors.length, positions.length);
  // Every vertex at the layer altitude: no vertex inside the globe.
  for (let k = 0; k < positions.length; k += 3) {
    const r = Math.hypot(positions[k], positions[k + 1], positions[k + 2]);
    assert.ok(Math.abs(r - 100 * (1 + THERMAL_STYLE.altitude)) < 1e-3);
  }
  // First cell: one colour for all its vertices, equal to its scale colour.
  const first = linearRgb(cells[0].color);
  for (let k = 0; k < perCell[0] * 3; k += 3) { // first cell's vertices
    assert.ok(Math.abs(colors[k] - first.r) < 1e-6 && Math.abs(colors[k + 1] - first.g) < 1e-6 && Math.abs(colors[k + 2] - first.b) < 1e-6);
  }
  // Closed outline per cell: 4 sides × 4 segments × 2 points × 3 coordinates.
  assert.equal(edges.length, cells.length * 16 * 6);
});

test('Rendimiento: la celda bajo el puntero corresponde a su muestra', () => {
  assert.equal(cellAt(cells, 6, 26).value, 31);
  assert.equal(cellAt(cells, 6, 36).value, -4);
  assert.equal(cellAt(cells, -40, 0), null);
});

test('Rendimiento: niveles de calidad automáticos y conservadores', () => {
  const gpu = { webgl: true, renderer: 'ANGLE (NVIDIA GeForce RTX)' };
  const desktop = { navigator: { deviceMemory: 8, hardwareConcurrency: 8 }, window: { matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 } }, gpu };
  assert.equal(detectQuality(desktop).level, 'high');
  assert.equal(detectQuality({ ...desktop, gpu: { webgl: true, renderer: 'Google SwiftShader' } }).level, 'light');
  assert.equal(detectQuality({ ...desktop, gpu: { webgl: false, renderer: '' } }).level, 'light');
  assert.equal(detectQuality({ ...desktop, navigator: { deviceMemory: 4, hardwareConcurrency: 4 } }).level, 'balanced');
  const phone = { navigator: { deviceMemory: 4, hardwareConcurrency: 8 }, window: { matchMedia: () => ({ matches: true }), screen: { width: 390, height: 844 } }, gpu };
  assert.equal(detectQuality(phone).level, 'light');
  assert.equal(detectQuality({ ...phone, navigator: { deviceMemory: 8, hardwareConcurrency: 8 } }).level, 'balanced');
  // Unknown values (Safari, Firefox) do not lower the level.
  assert.equal(detectQuality({ ...desktop, navigator: {} }).level, 'high');
  assert.equal(lowerLevel('high'), 'balanced');
  assert.equal(lowerLevel('light'), 'light');
  assert.equal(pixelRatioFor('high', 3), 2);
  assert.equal(pixelRatioFor('balanced', 3), 1.5);
  assert.equal(pixelRatioFor('light', 3), 1);
  assert.equal(pixelRatioFor('high', 1), 1);
});

test('Rendimiento: la calidad no cambia la cantidad de datos', () => {
  for (const preset of Object.values(QUALITY_PRESETS)) {
    assert.deepEqual(Object.keys(preset).sort(), ['antialias', 'atmosphere', 'blinking', 'bumpMap', 'maxPixelRatio', 'pointResolution', 'thermalStep'].sort());
    // Coarsest thermal step still keeps vertices above the surface (sagitta < altitude).
    const half = (preset.thermalStep * Math.PI) / 360;
    assert.ok(1 - Math.cos(half * Math.SQRT2) < THERMAL_STYLE.altitude);
  }
});

test('Rendimiento: callbacks estables hacia el globo y la cámara fuera del estado de React', () => {
  const globe = readFileSync(new URL('../src/components/GlobeView.jsx', import.meta.url), 'utf8');
  // No inline arrow functions as props of <Globe> (each render would re-process a layer).
  const props = globe.slice(globe.indexOf('<Globe'), globe.indexOf('/>', globe.indexOf('<Globe')));
  assert.doesNotMatch(props, /=\{\s*\(?[\w{},\s]*\)?\s*=>/);
  assert.match(props, /htmlTransitionDuration=\{0\}/);
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /setGlobeAltitude/);
});
