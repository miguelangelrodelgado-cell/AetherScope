// Assembles the unified Species model from the adapters, for the interface
// and the ecological lab. Requests are made only for what is on screen
// (one page of cards, or the species opened in detail) and every answer is
// cached (store.js).
import { countryById } from '../coverage/coverage.js';
import { ecosystemLinks } from '../coverage/ecosystems.js';
import { dataConfidence, THREATENED, isVascularPlant } from './model.js';
import { regionSpecies, speciesByKey, vernacularNames, iucnCategory, photoFor, recordsInRegion, speciesDistributions, speciesHabitats } from './sources/gbif.js';
import { cached, deleteCache, TTL } from './store.js';
import { threatIndex, nationalConservation, thermalLimits, plantCatalogueEntry, CHECKLISTS } from './sources/checklists.js';
import { inatTaxon, inatDescription } from './sources/inaturalist.js';
import { getJson, queryString } from './http.js';
import { GBIF_API } from './sources/gbif.js';

export const PAGE_SIZE = 24;
const GBIF_BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
export const IUCN_THREATENED = ['CR', 'EN', 'VU'];

/** National threat list of the region's country (or null when none is integrated). */
export async function nationalThreats(region) {
  const id = countryById(region.country)?.national.find(item => CHECKLISTS[item]?.authority);
  return id ? threatIndex(id) : null;
}

/**
 * Species keys of a region after the filters that need no per-species
 * request: group (GBIF taxon keys), global IUCN categories (GBIF filter) and
 * national threat category (static list). Returns { items, truncated, … }.
 */
export async function regionList(region, { group = 'all', conservation = 'all', signal } = {}) {
  const iucn = conservation === 'iucn-threatened' ? IUCN_THREATENED : null;
  const [list, threats] = await Promise.all([
    regionSpecies(region, { group, iucn, signal }),
    nationalThreats(region).catch(() => null)
  ]);
  let items = list.species;
  if (conservation === 'national-threatened') {
    items = threats ? items.filter(item => THREATENED.has(threats.index.get(item.key)?.category)) : [];
  }
  return { items, truncated: list.truncated, totalRecords: list.totalRecords, fetchedAt: list.fetchedAt, threats };
}

/** Keys matching a free-text name search (scientific or common) among `items`. */
export async function searchInList(items, text, { signal } = {}) {
  const query = text.trim();
  if (query.length < 3) return items;
  // Every GBIF checklist, scientific and vernacular names; results point to
  // the GBIF backbone through nubKey / acceptedKey.
  const data = await getJson(`${GBIF_API}/species/search?${queryString({ q: query, rank: 'SPECIES', limit: 100 })}`, { signal });
  const keys = new Set((data.results ?? []).flatMap(r => [r.nubKey, r.acceptedKey, r.datasetKey === GBIF_BACKBONE ? r.key : null]).filter(Boolean));
  return items.filter(item => keys.has(item.key));
}

/**
 * Network parts of a card, fetched IN PARALLEL (0.24; before, the taxon was
 * fetched first and the rest waited for it, about 3 s per card) and stored
 * together, so a card seen before is one read from this browser.
 * iNaturalist is asked only when GBIF lacks a Spanish or English name.
 */
async function cardParts(key, { signal } = {}) {
  const { value, storedAt, stale } = await cached(`card:v1:${key}`, TTL.species, async () => {
    const [taxon, names, iucn] = await Promise.all([
      speciesByKey(key, { signal }),
      vernacularNames(key, { signal }).catch(error => { if (error.name === 'AbortError') throw error; return null; }),
      iucnCategory(key, { signal }).catch(error => { if (error.name === 'AbortError') throw error; return undefined; })
    ]);
    let inat = null;
    if (!names?.es?.length || !names?.en?.length) inat = await inatTaxon(taxon.canonicalName, { signal }).catch(error => { if (error.name === 'AbortError') throw error; return null; });
    return { taxon, names: names ?? { es: [], en: [] }, iucn: iucn === undefined ? null : iucn, inat, partial: names === null || iucn === undefined };
  });
  // A card assembled while a source failed is not kept for 30 days.
  if (value.partial) deleteCache(`card:v1:${key}`);
  return { ...value, storedAt, stale: Boolean(stale) };
}

/** Data for one card, WITHOUT the photo (see speciesPhoto): names, categories, evidence flags. */
export async function speciesCard(key, region, { threats, limits, signal } = {}) {
  const { taxon, names, iucn, inat, storedAt, stale } = await cardParts(key, { signal });
  const species = { ...taxon, keys: { ...taxon.keys }, conservation: [...taxon.conservation], climateEvidence: [], sources: [...taxon.sources], checkedAt: storedAt, stale };
  species.commonNames = { es: names.es.length ? names.es : (inat?.commonNames.es ?? []), en: names.en.length ? names.en : (inat?.commonNames.en ?? []) };
  if (inat) { species.keys.inaturalist = inat.inaturalistId; species.sources.push('inaturalist'); species.inatPhoto = inat.photo ?? null; }
  const national = nationalConservation(key, threats);
  if (national) species.conservation.push(national);
  if (iucn?.category) species.conservation.push({ scope: 'global', category: iucn.category, authority: 'UICN — Lista Roja de Especies Amenazadas (vía GBIF)', sourceId: 'iucn-gbif', iucnTaxonId: iucn.iucnTaxonId ?? null, url: iucn.iucnTaxonId ? `https://www.iucnredlist.org/species/${iucn.iucnTaxonId.split('_')[0]}/${iucn.iucnTaxonId.split('_')[1] ?? ''}` : 'https://www.iucnredlist.org' });
  const limit = limits?.index.get(key);
  if (limit) species.climateEvidence.push({ kind: 'thermal-limit', ...limit, sourceId: limit.upperSource ?? 'globtherm' });
  species.ecosystems = ecosystemLinks(region).map(link => ({ id: link.ecosystem.id, basis: link.basis }));
  return species;
}

/**
 * Photo of a species, in this order: a record of the region itself (region
 * photo index), a record of the country or anywhere (GBIF, low priority),
 * iNaturalist's taxon photo. null when none has an open licence.
 */
export async function speciesPhoto(species, region, { regionIndex, signal } = {}) {
  const key = species.keys.gbif;
  const local = regionIndex?.photos?.[key];
  if (local) return { ...local, scope: 'region' };
  const gbif = await photoFor(key, { country: region.country, signal }).catch(error => { if (error.name === 'AbortError') throw error; return null; });
  if (gbif) return gbif;
  if (species.inatPhoto !== undefined) return species.inatPhoto;
  const inat = await inatTaxon(species.canonicalName, { signal }).catch(error => { if (error.name === 'AbortError') throw error; return null; });
  return inat?.photo ?? null;
}

/**
 * Full detail: records in the region (observation / specimen), documented
 * distribution, habitat, description, catalogue data, confidence. Every
 * block keeps its source and the date it was consulted.
 */
export async function speciesDetail(key, region, context = {}) {
  const species = await speciesCard(key, region, context);
  const locale = context.locale === 'en' ? 'en' : 'es';
  const optional = promise => promise.catch(error => { if (error.name === 'AbortError') throw error; return null; });
  const [records, catalogue, distributions, habitats, photo] = await Promise.all([
    optional(recordsInRegion(key, region, context)),
    isVascularPlant(species.group) && region.country === 'CO' ? optional(plantCatalogueEntry(species.canonicalName, context)) : null,
    optional(speciesDistributions(key, context)),
    optional(speciesHabitats(key, context)),
    optional(speciesPhoto(species, region, context))
  ]);
  species.photo = photo;
  species.records = records;
  species.confidence = dataConfidence(records);
  species.distribution.literature = distributions;
  species.habitats = habitats;
  if (catalogue) {
    species.ecology = { lifeForm: catalogue.lifeForm, elevation: catalogue.elevation, biogeography: catalogue.biogeography, globalRange: catalogue.globalRange, native: catalogue.native, source: catalogue.source };
    species.distribution.documented = { areas: catalogue.areas, elevation: catalogue.elevation, source: catalogue.source };
    species.sources.push('co-plant-catalogue');
  }
  // Description: Wikipedia through iNaturalist (needs the iNaturalist taxon).
  let inatId = species.keys.inaturalist;
  if (!inatId) {
    const inat = await optional(inatTaxon(species.canonicalName, context));
    inatId = inat?.inaturalistId ?? null;
    if (inatId) species.keys.inaturalist = inatId;
  }
  species.description = inatId ? await optional(inatDescription(inatId, locale, context)) : null;
  return species;
}

export { thermalLimits };
