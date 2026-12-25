import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { sep } from 'node:path';
import { join } from 'node:path/posix';
import { fileURLToPath } from 'node:url';
import en from '../src/i18n/en.js';
import { translate, translateMessage, setActiveLocale, intlLocale } from '../src/i18n/core.js';
import { formatNumber } from '../src/components/charts/scale.js';
import { INDICATORS } from '../src/science/heatIndicators.js';
import { EVALUATION_INDICATORS, CATEGORIES, evaluatePoint } from '../src/science/changeEvaluation.js';
import { TEMPERATURE_BANDS, SIM_LIMITS } from '../src/science/simulationRules.js';
import { describeWeatherCode } from '../src/services/weather.js';
import { getHelpEntry, getHelpUi, listHelpTopics } from '../src/content/help/index.js';
import * as evalEs from '../src/content/evaluation/es.js';
import * as evalEn from '../src/content/evaluation/en.js';
import { describeOrigins, originBadge } from '../src/content/evaluation/origins.js';
import { GROUPS, CONFIDENCE_REASONS } from '../src/biodiversity/model.js';
import { COUNTRIES, PRESET_REGIONS } from '../src/coverage/coverage.js';
import { ECOSYSTEMS } from '../src/coverage/ecosystems.js';

// Forward slashes on every platform: the filters and lookups below rely on them.
const SRC = fileURLToPath(new URL('../src', import.meta.url)).split(sep).join('/');
const files = [];
const walk = dir => readdirSync(dir).forEach(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) walk(path); else if (/\.jsx?$/.test(name)) files.push(path);
});
walk(SRC);
const code = Object.fromEntries(files.map(file => [file, readFileSync(file, 'utf8')]));
const uiFiles = files.filter(file => !/\/(i18n|content\/help|services|science)\//.test(file));

// 1. Literal keys: t('…'), tx('…'), translate('…') and error objects { key: '…' }.
const literalKeys = new Set();
for (const file of uiFiles) {
  for (const m of code[file].matchAll(/\b(?:t|tx|translate|translateRich)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) literalKeys.add(m[2]);
  for (const m of code[file].matchAll(/error:\s*\{\s*key:\s*'((?:\\.|[^'])*)'/g)) literalKeys.add(m[1]);
}

// 2. Keys that reach t() through data: constants of UI modules and of the
//    science/service modules (whose texts are Spanish and are translated at render).
const dynamicKeys = new Set();
const fromConstants = (file, props) => {
  for (const m of code[join(SRC, file)].matchAll(new RegExp(`\\b(?:${props}):\\s*'((?:\\\\.|[^'])*)'`, 'g'))) dynamicKeys.add(m[1]);
};
fromConstants('components/AppNav.jsx', 'label|long');
fromConstants('news/classify.js', 'label');
fromConstants('science/globalSimulation.js', 'label|description');
fromConstants('sections/NewsSection.jsx', 'institutional|journalism|research');
fromConstants('components/NexGddpProjection.jsx', 'description');
fromConstants('components/SourcesOverview.jsx', 'module|source|kind|resolution|period');
fromConstants('components/ClimateHistory.jsx', 'label');
fromConstants('components/GlobeView.jsx', 'label');
fromConstants('components/LocationPanel.jsx', 'search|manual|globe|map|device');
fromConstants('hooks/useLocationSelection.js', 'name|country|error');
fromConstants('components/evaluation/EvaluationSummary.jsx', 'historical');
for (const m of code[join(SRC, 'components/ExplorerStage.jsx')].matchAll(/\['(?:dark|original)', '([^']+)'\]/g)) dynamicKeys.add(m[1]);
for (const m of code[join(SRC, 'sections/SimulationSection.jsx')].matchAll(/\['([^']+)', effects\.\w+\]/g)) dynamicKeys.add(m[1]);
Object.values(INDICATORS).forEach(item => { dynamicKeys.add(item.label); dynamicKeys.add(item.unit); item.levels.forEach(level => dynamicKeys.add(level.label)); });
Object.values(EVALUATION_INDICATORS).forEach(item => { dynamicKeys.add(item.label); dynamicKeys.add(item.long); dynamicKeys.add(item.unit); });
Object.values(CATEGORIES).forEach(item => dynamicKeys.add(item.short));
TEMPERATURE_BANDS.forEach(band => { dynamicKeys.add(band.label); dynamicKeys.add(band.description); });
Object.values(SIM_LIMITS).forEach(limit => dynamicKeys.add(limit.unit));
[0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99, 12345].forEach(c => dynamicKeys.add(describeWeatherCode(c)));
// Biodiversity and ecological lab (0.22).
Object.values(GROUPS).forEach(group => dynamicKeys.add(group.label));
Object.values(CONFIDENCE_REASONS).forEach(key => dynamicKeys.add(key));
COUNTRIES.forEach(country => dynamicKeys.add(country.name));
PRESET_REGIONS.forEach(region => dynamicKeys.add(region.name));
Object.values(ECOSYSTEMS).forEach(eco => { dynamicKeys.add(eco.name); dynamicKeys.add(eco.summary); dynamicKeys.add(eco.status); });
fromConstants('ecosim/engine.js', 'reason');
const objectValues = (file, constant) => {
  const body = code[join(SRC, file)].match(new RegExp(`const ${constant} = (\\{[\\s\\S]*?\\n\\}|\\[[\\s\\S]*?\\n\\]);`))?.[1] ?? '';
  for (const m of body.matchAll(/(?:^|[{,\s])'?([\w-]+)'?:\s*'((?:\\.|[^'])*)'/g)) if (m[1] !== 'id') dynamicKeys.add(m[2]);
};
objectValues('components/biodiversity/SpeciesCard.jsx', 'CATEGORY_LABELS');
objectValues('components/biodiversity/SpeciesDetail.jsx', 'CONFIDENCE_LABEL');
objectValues('sections/BiodiversitySection.jsx', 'GROUP_FILTER_LABEL');
objectValues('sections/BiodiversitySection.jsx', 'CONSERVATION_FILTERS');
for (const name of ['OUTCOME_LABELS', 'OUTCOME_HELP', 'UNCERTAINTY_LABELS', 'VARIABLE_LABELS', 'CONFIDENCE_LABELS', 'LOCAL_CHANGE_NOTES']) objectValues('components/ecosim/labels.js', name);
// Impact panel (0.25): wording, evidence kinds, effect dimensions, thermal labels.
for (const name of ['CONFIDENCE_TEXT', 'INFO_KINDS']) objectValues('ecosim/impact.js', name);
fromConstants('ecosim/impact.js', 'label|effect|text');
fromConstants('ecosim/effects.js', 'label|question');
for (const name of ['METRIC_LABEL', 'PERFORMANCE_LABEL']) objectValues('components/ecosim/ThermalInfo.jsx', name);
fromConstants('biodiversity/thermalTraits.js', 'extrapolatedLower|extrapolatedUpper');
const globtherm = JSON.parse(readFileSync(new URL('../public/data/biodiversity/globtherm-colombia-v1.json', import.meta.url)));
globtherm.entries.forEach(entry => { if (entry.reason) dynamicKeys.add(entry.reason); if (entry.note) dynamicKeys.add(entry.note); if (entry.lower?.reason) dynamicKeys.add(entry.lower.reason); });
// Notes built from the curves file (thermalTraits.js): «Publicado como X; nombre aceptado actual: Y.»
const tpcDoc = JSON.parse(readFileSync(new URL('../public/data/biodiversity/tpc-buckley2022-colombia-v1.json', import.meta.url)));
tpcDoc.entries.filter(e => e.reportedName !== e.acceptedName).forEach(e => dynamicKeys.add(`Publicado como ${e.reportedName}; nombre aceptado actual: ${e.acceptedName}.`));
dynamicKeys.add('Zona horaria no disponible');
dynamicKeys.add('Ubicación seleccionada');

const placeholders = text => [...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test('i18n: cada texto de la interfaz tiene traducción al inglés', () => {
  assert.ok(literalKeys.size > 350, `claves literales: ${literalKeys.size}`);
  const missing = [...literalKeys, ...dynamicKeys].filter(key => key && !(key in en));
  assert.deepEqual([...new Set(missing)], []);
});

test('i18n: los marcadores {…} coinciden entre español e inglés', () => {
  const mismatched = Object.entries(en)
    .filter(([key, value]) => !key.startsWith('__') && typeof value === 'string')
    .filter(([key, value]) => placeholders(key).join() !== placeholders(value).join())
    .map(([key]) => key);
  assert.deepEqual(mismatched, []);
});

test('i18n: no quedan formatos de fecha o número fijados a es-CO en los componentes', () => {
  const offenders = uiFiles.filter(file => /'es-CO'/.test(code[file]) && !/charts\/scale\.js$/.test(file));
  assert.deepEqual(offenders, []);
});

test('i18n: traducción, interpolación y respaldo en español', () => {
  assert.equal(translate('Reintentar', null, 'es'), 'Reintentar');
  assert.equal(translate('Reintentar', null, 'en'), 'Retry');
  assert.equal(translate('Resumen de {n} puntos', { n: 163 }, 'en'), 'Summary of 163 points');
  assert.equal(translate('Resumen de {n} puntos', { n: 163 }, 'es'), 'Resumen de 163 puntos');
  assert.equal(translate('Texto sin traducción {x}', { x: 1 }, 'en'), 'Texto sin traducción 1', 'respaldo: el texto español');
  // Scientific codes are not translated.
  for (const code of ['SSP2-4.5', 'SSP5-8.5', 'ACCESS-CM2', 'r1i1p1f1', 'tasmax', 'TXge35']) assert.equal(translate(code, null, 'en'), code);
});

test('i18n: formato numérico según el idioma, sin cambiar el valor', () => {
  setActiveLocale('en');
  assert.equal(formatNumber(1234.5, 1), '1,234.5');
  assert.equal(intlLocale(), 'en-US');
  setActiveLocale('es');
  assert.equal(formatNumber(1234.5, 1), '1.234,5');
});

test('i18n: mensajes de los servicios en inglés; los desconocidos se muestran como originales', () => {
  assert.equal(translateMessage('El servicio meteorológico respondió con HTTP 503.', 'en'), 'The weather service responded with HTTP 503.');
  assert.equal(translateMessage('NEX-GDDP-CMIP6 cubre 1950–2100. No hay datos para 1949.', 'en'), 'NEX-GDDP-CMIP6 covers 1950–2100. There are no data for 1949.');
  assert.match(translateMessage('No se pudo conectar con NASA THREDDS (ds.nccs.nasa.gov) para leer x.nc. Esto no significa…', 'en'), /does not mean NASA has no data/);
  assert.equal(translateMessage('Permiso de ubicación denegado. Puedes introducir las coordenadas manualmente.', 'en'), 'Location permission denied. You can enter the coordinates manually.');
  assert.match(translateMessage('Mensaje nuevo del servicio', 'en'), /^Original message \(Spanish\): Mensaje nuevo del servicio$/);
  assert.equal(translateMessage('Mensaje nuevo del servicio', 'es'), 'Mensaje nuevo del servicio');
});

test('i18n: ayuda «¿Qué significa?» completa en inglés con la misma estructura', () => {
  const es = listHelpTopics('es');
  assert.deepEqual(listHelpTopics('en').sort(), [...es].sort());
  for (const topic of es) {
    const a = getHelpEntry(topic, {}, 'es');
    const b = getHelpEntry(topic, {}, 'en');
    assert.notEqual(a.simple, b.simple, `${topic}: texto traducido`);
    assert.deepEqual(b.related ?? [], a.related ?? [], `${topic}: mismos enlaces`);
    assert.deepEqual(Object.keys(b.science ?? {}).sort(), Object.keys(a.science ?? {}).sort(), `${topic}: misma ficha`);
    assert.equal(Boolean(a.example), Boolean(b.example), `${topic}: ejemplo`);
    assert.ok(!/undefined|NaN/.test(b.interpretation ?? ''), topic);
  }
  assert.equal(getHelpUi('en').trigger, 'What does this mean?');
  assert.match(getHelpEntry('nex.txMaxMean', { value: '19.1 °C', period: '2041–2050' }, 'en').interpretation, /2041–2050.*19\.1 °C/);
  assert.match(getHelpEntry('nex.projections', {}, 'en').example, /not a forecast/);
});

test('i18n: explicación de la evaluación en inglés con los mismos números y estructura', () => {
  const series = (start, values) => values.map((value, i) => ({ year: start + i, value }));
  const wiggle = (n, level) => Array.from({ length: n }, (_, i) => level + (i % 2 ? 1 : -1));
  const point = evaluatePoint({ reference: series(1981, wiggle(30, 20)), evaluated: series(2041, wiggle(10, 22.5)), indicator: EVALUATION_INDICATORS.tx, referenceYearsRequested: 30, evaluatedYearsRequested: 10 });
  const ctx = { reference: '1981–2010', decade: '2041–2050' };
  const es = evalEs.explainPoint(point, EVALUATION_INDICATORS.tx, ctx);
  const enText = evalEn.explainPoint(point, EVALUATION_INDICATORS.tx, ctx);
  assert.deepEqual(Object.keys(enText), Object.keys(es));
  assert.match(enText.change, /22,5 °C in 2041–2050, compared with 20,0 °C in 1981–2010: 2,5 °C warmer/);
  assert.match(enText.signal, /exceeds both the watch criterion \(1\) and the high-risk criterion \(2\)/);
  assert.deepEqual(Object.keys(evalEn.CATEGORY_TEXT), Object.keys(evalEs.CATEGORY_TEXT));
  assert.equal(evalEn.limitationsFor({ decade: '2011–2020', mixesExperiments: true }).length, evalEs.limitationsFor({ decade: '2011–2020', mixesExperiments: true }).length);
  assert.equal(evalEn.translateReason('solo 20 de 30 años de referencia con datos completos (mínimo 24)'), 'only 20 of 30 baseline years have complete data (minimum 24)');
  const origins = { total: 40, staticCount: 0, staticVersions: [], threddsNow: 40, threddsEarlier: 0, unknown: 0 };
  assert.deepEqual(describeOrigins(origins, 'en'), ['40 years downloaded just now from NASA THREDDS.']);
  assert.equal(originBadge(origins, 'en').text, 'Downloaded just now from NASA');
  assert.equal(originBadge(origins, 'es').text, 'Descargado ahora de NASA');
});
