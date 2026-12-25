import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry, getHelpUi, listHelpTopics } from '../src/content/help/index.js';

function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'content' ? [] : sourceFiles(path);
    return /\.(jsx?|mjs)$/.test(name) ? [path] : [];
  });
}

// Every topic referenced by a component, found statically.
const used = new Set();
for (const file of sourceFiles(fileURLToPath(new URL('../src', import.meta.url)))) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/topic(?:=|:\s*)["'`]((?:nex|eval|globe|weather|history|sim|agri)\.[\w]+)["'`]/g)) used.add(m[1]);
  if (/topic=\{`nex\.\$\{item\.id\}`\}/.test(text)) ['nex.txge35', 'nex.txx', 'nex.txm'].forEach(t => used.add(t));
  for (const m of text.matchAll(/'(nex\.(?:txMaxMean|annualPrecipitation|periodMaxDaily))'/g)) used.add(m[1]);
}

test('Ayuda: cada tema usado en la interfaz tiene explicación', () => {
  assert.ok(used.size >= 20, `temas detectados: ${used.size}`);
  const topics = new Set(listHelpTopics());
  const missing = [...used].filter(topic => !topics.has(topic));
  assert.deepEqual(missing, []);
});

test('Ayuda: todas las entradas tienen título y definición sencilla; enlaces relacionados válidos', () => {
  const topics = listHelpTopics();
  for (const topic of topics) {
    const entry = getHelpEntry(topic);
    assert.ok(entry.title?.length > 3, `${topic}: título`);
    assert.ok(entry.simple?.length > 20, `${topic}: definición sencilla`);
    for (const related of entry.related ?? []) assert.ok(topics.includes(related), `${topic} → ${related}`);
    const science = entry.science ?? {};
    for (const [key, value] of Object.entries(science)) assert.ok(typeof value === 'string' && value.trim().length >= 2, `${topic}.science.${key}`);
  }
});

test('Ayuda: las interpretaciones usan el valor en pantalla y no fallan sin contexto', () => {
  for (const topic of listHelpTopics()) {
    const empty = getHelpEntry(topic, {});
    assert.ok(empty.interpretation === null || typeof empty.interpretation === 'string', topic);
    assert.ok(!/undefined|NaN|\[object/.test(empty.interpretation ?? ''), `${topic}: sin valores vacíos`);
  }
  assert.match(getHelpEntry('nex.txMaxMean', { value: '19,1 °C', period: '2041–2050' }).interpretation, /2041–2050.*19,1 °C/);
  assert.match(getHelpEntry('nex.availableYears', { available: 9, requested: 10 }).interpretation, /9 de 10 años.*no se rellenan/);
  assert.match(getHelpEntry('nex.availableYears', { available: 10, requested: 10 }).interpretation, /los 10 años/);
  assert.match(getHelpEntry('nex.annualPrecipitation', { value: '1.375 mm/año', period: '2001–2010', kind: 'mean' }).interpretation, /promedio de los totales anuales/);
  assert.match(getHelpEntry('nex.resolution', { cellKm: '27,7' }).interpretation, /27,7 km de este a oeste/);
});

test('Ayuda: mensajes de proyección no presentan pronósticos', () => {
  const projections = getHelpEntry('nex.projections');
  assert.match(projections.simple + projections.example, /condicionadas|pronóstico/);
  for (const topic of ['nex.ssp245', 'nex.ssp585']) assert.match(getHelpEntry(topic, {}).interpretation, /No es una probabilidad|No significan/);
});

test('Ayuda: textos de interfaz centralizados y tema desconocido controlado', () => {
  const ui = getHelpUi();
  assert.equal(ui.trigger, '¿Qué significa?');
  assert.equal(getHelpEntry('nex.noExiste'), null);
});
