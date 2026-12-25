import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupOf, recordKind, summarizeRecords, dataConfidence, iucnCode, mostSevere, isThreatened, vernacularByLanguage, speciesFromGbifTaxon, GROUPS } from '../src/biodiversity/model.js';
import { attributionParts, normalizeLicense, isShowableLicense } from '../src/biodiversity/licenses.js';
import { COUNTRIES, isCountryAvailable, makeRegion, regionQuery, regionProblem, PRESET_REGIONS, regionFromGadm } from '../src/coverage/coverage.js';
import { ecosystemLinks } from '../src/coverage/ecosystems.js';
import { parseElevation, nationalConservation } from '../src/biodiversity/sources/checklists.js';
import { validateSensorReading, SENSOR_SCHEMA } from '../src/iot/sensorContract.js';
import { queryString } from '../src/biodiversity/http.js';

test('Grupos biológicos a partir de la taxonomía de GBIF', () => {
  assert.equal(groupOf({ classKey: 212 }), 'birds');
  assert.equal(groupOf({ classKey: 11592253 }), 'reptiles');
  assert.equal(groupOf({ classKey: 131 }), 'amphibians');
  assert.equal(groupOf({ classKey: 204 }), 'fish');
  assert.equal(groupOf({ kingdomKey: 1, classKey: 367 }), 'arachnids');
  assert.equal(groupOf({ kingdomKey: 1, phylumKey: 52 }), 'molluscs');
  assert.equal(groupOf({ kingdomKey: 1, phylumKey: 42 }), 'otherAnimals', 'p. ej. anélidos');
  assert.equal(groupOf({ kingdomKey: 6, phylumKey: 7707728, classKey: 196, familyKey: 7689 }), 'orchids');
  assert.equal(groupOf({ kingdomKey: 6, phylumKey: 7707728, classKey: 7228684 }), 'ferns');
  assert.equal(groupOf({ kingdomKey: 6, phylumKey: 7707728, classKey: 220 }), 'plants');
  assert.equal(groupOf({ kingdomKey: 6, phylumKey: 35 }), 'otherPlants');
  assert.equal(groupOf({ kingdomKey: 5 }), null, 'hongos: ni fauna ni flora');
  assert.ok(GROUPS.birds.taxonKeys.includes(212));
});

test('Tipo de registro: ejemplar de colección frente a observación', () => {
  assert.equal(recordKind('PRESERVED_SPECIMEN'), 'specimen');
  assert.equal(recordKind('MATERIAL_SAMPLE'), 'specimen');
  assert.equal(recordKind('HUMAN_OBSERVATION'), 'observation');
  assert.equal(recordKind('MACHINE_OBSERVATION'), 'observation');
  assert.equal(recordKind('OCCURRENCE'), 'other');
  const r = summarizeRecords({ basisCounts: [{ name: 'HUMAN_OBSERVATION', count: 40 }, { name: 'PRESERVED_SPECIMEN', count: 3 }, { name: 'OCCURRENCE', count: 1 }], yearCounts: [{ name: '1975', count: 1 }, { name: '2024', count: 30 }], datasetCount: 4 });
  assert.deepEqual(r, { total: 44, observation: 40, specimen: 3, other: 1, firstYear: 1975, lastYear: 2024, datasets: 4 });
});

test('Confianza de los datos: reglas sobre cantidad, tipo y antigüedad de los registros', () => {
  assert.equal(dataConfidence({ total: 60, specimen: 2, lastYear: 2023 }).level, 'high');
  assert.equal(dataConfidence({ total: 8, specimen: 0, lastYear: 2023 }).level, 'medium');
  const old = dataConfidence({ total: 30, specimen: 3, lastYear: 1980 });
  assert.equal(old.level, 'low');
  assert.ok(old.reasons.some(r => r.code === 'old' && r.params.year === 1980));
  assert.equal(dataConfidence(null).level, 'low');
});

test('Categorías UICN y nacionales: códigos, severidad y amenaza', () => {
  assert.equal(iucnCode('ENDANGERED'), 'EN');
  assert.equal(iucnCode('VU'), 'VU');
  assert.equal(iucnCode('nonsense'), null);
  assert.equal(mostSevere([{ category: 'LC' }, { category: 'EN' }]), 'EN');
  assert.ok(isThreatened({ conservation: [{ scope: 'national', category: 'EN' }, { scope: 'global', category: 'LC' }] }));
  assert.ok(!isThreatened({ conservation: [{ category: 'NT' }] }));
});

test('Nombres comunes por idioma sin duplicados', () => {
  const names = vernacularByLanguage([
    { language: 'spa', vernacularName: 'Guayacán de bola', source: 'X' },
    { language: 'spa', vernacularName: 'guayacán de bola', source: 'Y' },
    { language: 'eng', vernacularName: 'verawood' },
    { language: 'por', vernacularName: 'pau-santo' }
  ]);
  assert.equal(names.es.length, 1);
  assert.equal(names.en[0].name, 'verawood');
});

test('Modelo unificado desde un taxón de GBIF (sinónimo → aceptado)', () => {
  const s = speciesFromGbifTaxon({ key: 3189905, acceptedKey: 10323509, taxonomicStatus: 'SYNONYM', accepted: 'Plectrocarpa arborea (Jacq.) Christenh. & Byng', scientificName: 'Bulnesia arborea (Jacq.) Engl.', canonicalName: 'Bulnesia arborea', rank: 'SPECIES', kingdomKey: 6, phylumKey: 7707728, classKey: 220, kingdom: 'Plantae' });
  assert.equal(s.id, 'gbif:10323509');
  assert.equal(s.group, 'plants');
  assert.deepEqual(s.distribution, { documented: null, potential: null }, 'la distribución potencial no se inventa');
});

test('Licencias: solo CC que permiten mostrar la foto; ND y «todos los derechos» se excluyen', () => {
  assert.equal(normalizeLicense('http://creativecommons.org/licenses/by-nc/4.0/'), 'CC BY-NC');
  assert.equal(normalizeLicense('cc-by'), 'CC BY');
  assert.equal(normalizeLicense('http://creativecommons.org/publicdomain/zero/1.0/legalcode'), 'CC0');
  assert.ok(isShowableLicense('cc-by-nc-sa'));
  assert.ok(!isShowableLicense('cc-by-nd'));
  assert.ok(!isShowableLicense('All rights reserved'));
  assert.ok(!isShowableLicense(null));
});

test('Licencias: el crédito de la foto conserva la licencia ya normalizada por la fuente', () => {
  for (const code of ['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa']) {
    const license = normalizeLicense(code);
    assert.ok(license, code);
    assert.equal(attributionParts({ creator: 'Autora', license, source: 'iNaturalist' }).license, license);
  }
  assert.ok(!isShowableLicense('CC BY-ND'), 'ND sigue excluida');
});

test('Cobertura: Colombia disponible; el resto, próximamente y sin consultas', () => {
  assert.ok(isCountryAvailable('CO'));
  assert.ok(COUNTRIES.filter(c => c.id !== 'CO').every(c => c.status === 'coming-soon' && c.national.length === 0));
  assert.equal(isCountryAvailable('PE'), false);
});

test('Regiones: GADM o punto con radio; parámetros de consulta independientes del país', () => {
  const loma = PRESET_REGIONS.find(r => r.id === 'co-la-loma');
  assert.equal(regionQuery(loma).geoDistance, '9.61913,-73.59738,10km');
  assert.deepEqual(regionQuery(PRESET_REGIONS.find(r => r.id === 'co-el-paso')), { gadmGid: 'COL.12.10_2' });
  assert.throws(() => makeRegion({ id: 'x', country: 'CO', kind: 'admin', gadmGid: 'nope', name: 'x' }));
  assert.match(regionProblem({ id: 'y', country: 'CO', kind: 'radius', center: { lat: 9, lon: -73 }, radiusKm: 500 }), /radio/);
  const r = regionFromGadm({ id: 'COL.12.25_2', name: 'Valledupar', gadmLevel: 2, higherRegions: [{ id: 'COL', name: 'Colombia' }, { id: 'COL.12_2', name: 'Cesar' }] });
  assert.equal(r.name, 'Valledupar (Cesar)');
  assert.equal(r.gadmGid, 'COL.12.25_2');
});

test('Ecosistemas: «documentado» solo con fuente; si no, coexistencia en la región', () => {
  const loma = PRESET_REGIONS.find(r => r.id === 'co-la-loma');
  assert.equal(ecosystemLinks(loma)[0].basis, 'co-occurrence');
  assert.equal(ecosystemLinks(loma, { documented: ['tropical-dry-forest'] })[0].basis, 'documented');
});

test('Lista oficial de especies amenazadas (Res. 0126 de 2024): recuentos oficiales y cruce por taxón aceptado', () => {
  const doc = JSON.parse(readFileSync(new URL('../public/data/biodiversity/co/res0126-2024.json', import.meta.url)));
  assert.deepEqual(doc.counts, { CR: 466, EN: 800, VU: 838 });
  assert.equal(doc.license, 'CC0 1.0');
  const index = new Map(doc.entries.filter(e => e[0]).map(e => [e[0], { category: e[4], name: e[3], rank: e[7] }]));
  const threats = { index, meta: { id: 'co-res0126-2024', authority: 'MinAmbiente', url: doc.doi } };
  const bear = doc.entries.find(e => e[3] === 'Tremarctos ornatus');
  assert.equal(nationalConservation(bear[0], threats).category, 'VU');
  // Un subespecífico no asigna categoría a la especie.
  const sub = doc.entries.find(e => e[7] === 'SUBSPECIES' && e[0]);
  assert.equal(nationalConservation(sub[0], threats), null);
});

test('GlobTherm: solo límites CTmax de animales ectotermos terrestres son utilizables; el homónimo se descarta', () => {
  const doc = JSON.parse(readFileSync(new URL('../public/data/biodiversity/globtherm-colombia-v1.json', import.meta.url)));
  const usable = doc.entries.filter(e => e.usable);
  assert.ok(usable.every(e => e.metric === 'ctmax' && ['Amphibia', 'Squamata', 'Insecta', 'Arachnida'].includes(e.class)));
  assert.equal(doc.entries.find(e => e.reportedName === 'Hyla bicolor').usable, false);
  assert.equal(doc.entries.find(e => e.acceptedName === 'Rhinella marina').ctmax, 41.8);
});

test('Catálogo de plantas: rango altitudinal «0 - 1050 msnm»', () => {
  assert.deepEqual(parseElevation('0 - 1050 msnm'), { min: 0, max: 1050 });
  assert.equal(parseElevation('sin dato'), null);
});

test('Consultas GBIF: parámetros repetidos para listas', () => {
  assert.equal(queryString({ taxonKey: [212, 359], limit: 0, empty: '', none: null }), 'taxonKey=212&taxonKey=359&limit=0');
});

test('Contrato de sensores (IoT): lecturas medidas válidas y errores explicados', () => {
  const ok = validateSensorReading({
    schema: SENSOR_SCHEMA, node: { id: 'nodo-01', location: { lat: 9.6, lon: -73.6 } }, timestamp: '2026-11-20T10:00:00Z', provenance: { kind: 'measured' },
    measurements: [{ quantity: 'pm2_5', value: 12.4, unit: 'µg/m³', sensor: 'PMS5003' }, { quantity: 'air_temperature', value: 33.1, unit: '°C', sensor: 'BME280' }]
  }, { now: Date.parse('2026-11-25T00:00:00Z') });
  assert.ok(ok.valid, ok.errors.join('; '));
  assert.equal(ok.reading.provenance.kind, 'measured');
  const bad = validateSensorReading({ schema: SENSOR_SCHEMA, node: { id: 'n', location: { lat: 9, lon: -73 } }, timestamp: '2026-11-20T10:00:00Z', provenance: { kind: 'model' }, measurements: [{ quantity: 'air_temperature', value: 30, unit: 'K', sensor: 'BME280' }, { quantity: 'pm10', value: 20, unit: 'µg/m³', sensor: 'BME280' }] });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some(e => e.includes('measured')));
  assert.ok(bad.errors.some(e => e.includes('unidad K')));
  assert.ok(bad.errors.some(e => e.includes('no mide pm10')));
  const unknown = validateSensorReading({ schema: SENSOR_SCHEMA, node: { id: 'n', location: { lat: 9, lon: -73 } }, timestamp: '2026-11-20T10:00:00Z', provenance: { kind: 'measured' }, measurements: [{ quantity: 'relative_humidity', value: 70, unit: '%', sensor: 'DHT22' }] });
  assert.ok(unknown.valid);
  assert.ok(unknown.warnings[0].includes('no registrado'));
});

import { isPresentablePhotoRecord } from '../src/biodiversity/photoPolicy.js';

test('photos of dead or injured animals and animal specimens are not presented', () => {
  const live = { kingdomKey: 1, basisOfRecord: 'HUMAN_OBSERVATION', vitality: 'alive' };
  assert.equal(isPresentablePhotoRecord(live), true);
  assert.equal(isPresentablePhotoRecord({ kingdomKey: 1, basisOfRecord: 'HUMAN_OBSERVATION' }), true);
  assert.equal(isPresentablePhotoRecord({ ...live, vitality: 'dead' }), false);
  assert.equal(isPresentablePhotoRecord({ ...live, vitality: 'Dead ' }), false);
  assert.equal(isPresentablePhotoRecord({ kingdomKey: 1, basisOfRecord: 'PRESERVED_SPECIMEN' }), false);
  assert.equal(isPresentablePhotoRecord({ kingdom: 'Animalia', basisOfRecord: 'FOSSIL_SPECIMEN' }), false);
  assert.equal(isPresentablePhotoRecord({ ...live, occurrenceRemarks: 'Atropellado en la vía a Valledupar' }), false);
  assert.equal(isPresentablePhotoRecord({ ...live, occurrenceRemarks: 'Roadkill, km 12' }), false);
  assert.equal(isPresentablePhotoRecord({ ...live, occurrenceRemarks: 'Individuo herido' }), false);
  assert.equal(isPresentablePhotoRecord({ ...live, occurrenceRemarks: 'Cantando al amanecer' }), true);
  // Plants and fungi: herbarium sheets and remarks about dead wood are fine.
  assert.equal(isPresentablePhotoRecord({ kingdomKey: 6, basisOfRecord: 'PRESERVED_SPECIMEN' }), true);
  assert.equal(isPresentablePhotoRecord({ kingdomKey: 5, basisOfRecord: 'HUMAN_OBSERVATION', occurrenceRemarks: 'Sobre madera muerta' }), true);
});
