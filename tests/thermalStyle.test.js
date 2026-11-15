import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THERMAL_STYLE } from '../src/components/predictions/thermalStyle.js';
import { THERMAL_SCALES, buildThermalCells } from '../src/science/thermalField.js';

test('Capa térmica: opacidad semitransparente, menor en «Ambas», sin transparencia extrema', () => {
  const { on, both } = THERMAL_STYLE.opacity;
  assert.ok(on > 0.3 && on <= 0.5, `on=${on}`);
  assert.ok(both >= 0.2 && both < on, `both=${both}`);
  // The underlying texture keeps at least half of its contrast with the layer on.
  assert.ok(1 - on >= 0.5);
  const strokeAlpha = Number(THERMAL_STYLE.stroke.match(/,\s*([\d.]+)\)$/)[1]);
  assert.ok(strokeAlpha > 0 && strokeAlpha < 0.4);
});

test('Capa térmica: la geometría no se hunde en el globo (sagita < altitud)', () => {
  // Chord sagitta of a cap facet of `curvatureResolution` degrees on a unit sphere.
  const half = (THERMAL_STYLE.curvatureResolution * Math.PI) / 360;
  const sagitta = 1 - Math.cos(half * Math.SQRT2); // diagonal of a facet
  assert.ok(sagitta < THERMAL_STYLE.altitude / 4, `sagitta ${sagitta}`);
});

test('Capa térmica: colores opacos; la transparencia se aplica una sola vez (globo y mapa)', () => {
  const { cells } = buildThermalCells([{ lat: 5.125, lon: 25.125, value: 20 }], { kind: 'absolute', scale: THERMAL_SCALES.txm, spacing: 10, alpha: 1 });
  assert.match(cells[0].color, /,1\)$/);
  const section = readFileSync(new URL('../src/sections/PredictionsSection.jsx', import.meta.url), 'utf8');
  assert.match(section, /alpha: 1 \}\)/);
  assert.match(section, /opacity: THERMAL_STYLE\.opacity\[thermalLayer\]/);
  const map = readFileSync(new URL('../src/components/map/WorldMap.jsx', import.meta.url), 'utf8');
  assert.match(map, /setPaintProperty\('gc-thermal-fill', 'fill-opacity', thermalOpacity\)/);
  const mesh = readFileSync(new URL('../src/components/thermalMesh.js', import.meta.url), 'utf8');
  for (const rule of ['MeshBasicMaterial', 'vertexColors: true', 'transparent: true', 'depthWrite: false', 'polygonOffset: true']) assert.ok(mesh.includes(rule), rule);
});
