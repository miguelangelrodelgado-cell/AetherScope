// Unified species model of AetherScope.
//
// Every source (GBIF, national checklists, iNaturalist, GlobTherm…) is
// translated into this shape by its adapter, so the interface and the
// ecological engine never depend on one provider. Fields that a source does
// not provide stay null or empty: they are never filled with guesses.
//
// Species {
//   id            'gbif:<acceptedKey>' (stable identifier of the accepted taxon)
//   keys          { gbif: number, inaturalist?: number }
//   scientificName, canonicalName, authorship, rank
//   taxonomy      { kingdom, phylum, class, order, family, genus }
//   group         one of GROUP_IDS
//   commonNames   { es: [{ name, source }], en: [{ name, source }] }
//   photo         { url, thumbUrl, license, creator, rightsHolder, source, sourceUrl } | null
//   conservation  [{ scope: 'national'|'global', category, authority, sourceId, url }]
//   records       { total, observation, specimen, other, firstYear, lastYear, datasets }  (in the region)
//   distribution  { documented: { areas, elevation, source } | null, potential: null }
//   ecology       { lifeForm, elevation, biogeography, globalRange, source } | null
//   ecosystems    [{ id, basis: 'documented'|'co-occurrence' }]
//   climateEvidence [{ kind, ... , sourceId }]     (see ecosim/evidence.js)
//   confidence    { level: 'high'|'medium'|'low', reasons: [string] }
//   sources       [sourceId]
// }

/** Biological groups shown in the interface, defined on the GBIF taxonomy. */
export const GROUPS = {
  mammals: { kingdom: 'fauna', label: 'Mamíferos', taxonKeys: [359] },
  birds: { kingdom: 'fauna', label: 'Aves', taxonKeys: [212] },
  reptiles: { kingdom: 'fauna', label: 'Reptiles', taxonKeys: [11592253, 11418114, 11493978] }, // Squamata, Testudines, Crocodylia
  amphibians: { kingdom: 'fauna', label: 'Anfibios', taxonKeys: [131] },
  fish: { kingdom: 'fauna', label: 'Peces', taxonKeys: [204, 121, 120] }, // Actinopterygii, Elasmobranchii, Holocephali
  insects: { kingdom: 'fauna', label: 'Insectos', taxonKeys: [216] },
  arachnids: { kingdom: 'fauna', label: 'Arácnidos', taxonKeys: [367] }, // 0.24
  molluscs: { kingdom: 'fauna', label: 'Moluscos', taxonKeys: [52] },    // 0.24
  otherAnimals: { kingdom: 'fauna', label: 'Otros animales', taxonKeys: null },
  plants: { kingdom: 'flora', label: 'Plantas vasculares', taxonKeys: [7707728] }, // Tracheophyta
  // Subgroups of the vascular plants (0.24): own filter, still vascular plants.
  orchids: { kingdom: 'flora', label: 'Orquídeas', taxonKeys: [7689], within: 'plants' },   // family Orchidaceae
  ferns: { kingdom: 'flora', label: 'Helechos', taxonKeys: [7228684], within: 'plants' },   // class Polypodiopsida
  otherPlants: { kingdom: 'flora', label: 'Otras plantas (musgos, hepáticas)', taxonKeys: [35, 9, 13] }
};
/** True for vascular plants, including their subgroups (orchids, ferns). */
// A region with fewer GBIF records than this gets a «few data» notice (0.24).
export const REGION_DATA_RULES = { minRecords: 1000 };

export const isVascularPlant = group => group === 'plants' || GROUPS[group]?.within === 'plants';
export const GROUP_IDS = Object.keys(GROUPS);
export const FAUNA_GROUPS = GROUP_IDS.filter(id => GROUPS[id].kingdom === 'fauna');
export const FLORA_GROUPS = GROUP_IDS.filter(id => GROUPS[id].kingdom === 'flora');
// Keys that select «all fauna» / «all flora» in a single query.
export const KINGDOM_TAXON_KEYS = { fauna: [1], flora: [7707728, 35, 9, 13] };

const REPTILE_CLASSES = new Set([11592253, 11418114, 11493978]);
const FISH_CLASSES = new Set([204, 121, 120]);
const NONVASCULAR_PHYLA = new Set([35, 9, 13]);

/** Group of a GBIF taxon record (null when it is neither fauna nor flora). */
export function groupOf(taxon) {
  const classKey = taxon?.classKey;
  if (classKey === 359) return 'mammals';
  if (classKey === 212) return 'birds';
  if (REPTILE_CLASSES.has(classKey)) return 'reptiles';
  if (classKey === 131) return 'amphibians';
  if (FISH_CLASSES.has(classKey)) return 'fish';
  if (classKey === 216) return 'insects';
  if (classKey === 367) return 'arachnids';
  if (taxon?.phylumKey === 52) return 'molluscs';
  if (taxon?.kingdomKey === 1) return 'otherAnimals';
  if (taxon?.familyKey === 7689) return 'orchids';
  if (classKey === 7228684) return 'ferns';
  if (taxon?.phylumKey === 7707728) return 'plants';
  if (NONVASCULAR_PHYLA.has(taxon?.phylumKey)) return 'otherPlants';
  return null;
}

/**
 * Kind of evidence of one occurrence record (GBIF basisOfRecord):
 *   'specimen'    – a voucher (preserved, living, material sample or citation
 *                   of one): confirmed presence, checkable in a collection;
 *   'observation' – a registered human or machine observation;
 *   'other'       – basis not stated.
 */
export function recordKind(basisOfRecord) {
  switch (basisOfRecord) {
    case 'PRESERVED_SPECIMEN':
    case 'LIVING_SPECIMEN':
    case 'MATERIAL_SAMPLE':
    case 'MATERIAL_CITATION':
    case 'FOSSIL_SPECIMEN':
      return 'specimen';
    case 'HUMAN_OBSERVATION':
    case 'MACHINE_OBSERVATION':
    case 'OBSERVATION':
      return 'observation';
    default:
      return 'other';
  }
}

/** Summary of the records of a species in a region from GBIF facets. */
export function summarizeRecords({ basisCounts = [], yearCounts = [], datasetCount = null }) {
  const out = { total: 0, observation: 0, specimen: 0, other: 0, firstYear: null, lastYear: null, datasets: datasetCount };
  for (const { name, count } of basisCounts) {
    out[recordKind(name)] += count;
    out.total += count;
  }
  const years = yearCounts.map(entry => Number(entry.name)).filter(Number.isInteger);
  if (years.length) { out.firstYear = Math.min(...years); out.lastYear = Math.max(...years); }
  return out;
}

/** IUCN and national category codes in display order (most severe first). */
export const CATEGORY_ORDER = ['EX', 'EW', 'CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE'];
export const THREATENED = new Set(['CR', 'EN', 'VU']);
const GBIF_IUCN = {
  EXTINCT: 'EX', EXTINCT_IN_THE_WILD: 'EW', CRITICALLY_ENDANGERED: 'CR', ENDANGERED: 'EN', VULNERABLE: 'VU',
  NEAR_THREATENED: 'NT', LEAST_CONCERN: 'LC', DATA_DEFICIENT: 'DD', NOT_EVALUATED: 'NE'
};
export const iucnCode = value => GBIF_IUCN[value] ?? (CATEGORY_ORDER.includes(value) ? value : null);

/** Most severe category of a list of conservation entries (or null). */
export function mostSevere(conservation = []) {
  const codes = conservation.map(entry => entry.category).filter(Boolean);
  return CATEGORY_ORDER.find(code => codes.includes(code)) ?? null;
}

export const isThreatened = species => (species?.conservation ?? []).some(entry => THREATENED.has(entry.category));

/**
 * Data-quality level of what AetherScope knows about a species in a region.
 * These are rules about the DATA (amount, kind and age of the records), not
 * about the biology of the species. Configurable and documented in
 * docs/BIODIVERSIDAD.md.
 */
export const CONFIDENCE_RULES = { minRecords: 5, goodRecords: 25, recentYear: 2000 };

// Reasons are { key, params } so the interface can translate them.
export const CONFIDENCE_REASONS = {
  none: 'sin registros en la región',
  few: 'pocos registros en la región ({n})',
  noSpecimen: 'ningún ejemplar de colección; solo observaciones',
  old: 'último registro en {year}',
  noYear: 'registros sin año'
};

export function dataConfidence(records, rules = CONFIDENCE_RULES) {
  const reasons = [];
  const reason = (code, params) => reasons.push({ code, key: CONFIDENCE_REASONS[code], params });
  if (!records || !records.total) { reason('none'); return { level: 'low', reasons }; }
  if (records.total < rules.minRecords) reason('few', { n: records.total });
  if (!records.specimen) reason('noSpecimen');
  if (records.lastYear !== null && records.lastYear !== undefined && records.lastYear < rules.recentYear) reason('old', { year: records.lastYear });
  if (records.lastYear === null) reason('noYear');
  const level = records.total >= rules.goodRecords && records.specimen > 0 && (records.lastYear ?? 0) >= rules.recentYear
    ? 'high'
    : records.total >= rules.minRecords && (records.lastYear ?? 0) >= rules.recentYear ? 'medium' : 'low';
  return { level, reasons };
}

/** Build a Species from a GBIF backbone taxon (the adapters add the rest). */
export function speciesFromGbifTaxon(taxon) {
  const key = taxon.acceptedKey && taxon.taxonomicStatus !== 'ACCEPTED' ? taxon.acceptedKey : taxon.key;
  return {
    id: `gbif:${key}`,
    keys: { gbif: key },
    scientificName: taxon.taxonomicStatus !== 'ACCEPTED' && taxon.accepted ? taxon.accepted : taxon.scientificName,
    canonicalName: taxon.canonicalName ?? taxon.species ?? taxon.scientificName,
    authorship: taxon.authorship || null,
    rank: taxon.rank,
    taxonomy: {
      kingdom: taxon.kingdom ?? null, phylum: taxon.phylum ?? null, class: taxon.class ?? null,
      order: taxon.order ?? null, family: taxon.family ?? null, genus: taxon.genus ?? null
    },
    group: groupOf(taxon),
    commonNames: { es: [], en: [] },
    photo: null,
    conservation: [],
    records: null,
    distribution: { documented: null, potential: null },
    ecology: null,
    ecosystems: [],
    climateEvidence: [],
    confidence: null,
    sources: ['gbif-backbone']
  };
}

/** Vernacular names by language from GBIF (ISO 639-2: spa / eng). */
export function vernacularByLanguage(results = []) {
  const out = { es: [], en: [] };
  const seen = { es: new Set(), en: new Set() };
  for (const item of results) {
    const lang = item.language === 'spa' ? 'es' : item.language === 'eng' ? 'en' : null;
    const name = item.vernacularName?.trim();
    if (!lang || !name) continue;
    const key = name.toLowerCase();
    if (seen[lang].has(key)) continue;
    seen[lang].add(key);
    out[lang].push({ name, source: item.source || 'GBIF' });
  }
  return out;
}

/** Best common name in a language, or null. */
export const commonName = (species, locale) => species?.commonNames?.[locale]?.[0]?.name ?? null;
