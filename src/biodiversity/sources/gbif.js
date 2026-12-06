// GBIF adapter (https://api.gbif.org/v1, no key, CORS enabled).
// GBIF also carries the data of SiB Colombia (the national node publishes
// through GBIF), iNaturalist research-grade observations and many
// collections, each with its own dataset licence (CC0, CC BY or CC BY-NC).
//
// Only aggregate counts (facets) are requested for region lists; individual
// records are read only for climate envelopes, in pages of at most 300.
import { getJson, queryString } from '../http.js';
import { cached, readCache, TTL } from '../store.js';
import { regionQuery } from '../../coverage/coverage.js';
import { GROUPS, KINGDOM_TAXON_KEYS, iucnCode, summarizeRecords, speciesFromGbifTaxon, vernacularByLanguage } from '../model.js';
import { isPresentablePhotoRecord } from '../photoPolicy.js';
import { isShowableLicense, normalizeLicense } from '../licenses.js';
import { md5 } from '../md5.js';

export const GBIF_API = 'https://api.gbif.org/v1';
export const SOURCE_GBIF = {
  id: 'gbif',
  name: 'GBIF — Global Biodiversity Information Facility',
  url: 'https://www.gbif.org',
  terms: 'https://www.gbif.org/terms',
  citation: 'GBIF.org, consulta en línea de la API de ocurrencias. Cada registro conserva la licencia de su conjunto de datos (CC0, CC BY o CC BY-NC).'
};

// Records with known spatial problems or reported absences are left out.
const QUALITY = { hasGeospatialIssue: false, occurrenceStatus: 'PRESENT' };
const MAX_REGION_SPECIES = 3000;

function taxonKeysFor(groupId) {
  if (!groupId || groupId === 'all') return [...KINGDOM_TAXON_KEYS.fauna, ...KINGDOM_TAXON_KEYS.flora];
  if (groupId === 'fauna' || groupId === 'flora') return KINGDOM_TAXON_KEYS[groupId];
  return GROUPS[groupId]?.taxonKeys ?? null;
}

const regionKey = region => `${region.id}|${region.kind === 'admin' ? region.gadmGid : `${region.center.lat},${region.center.lon},${region.radiusKm}`}`;

/**
 * Species recorded in a region, most recorded first:
 * { species: [{ key, count }], truncated, totalRecords, fetchedAt }.
 * `iucn` limits to global IUCN categories (array of codes).
 */
export async function regionSpecies(region, { group = 'all', iucn = null, signal } = {}) {
  const taxonKey = taxonKeysFor(group);
  // «Otros animales»: all animals; the groups are separated afterwards.
  const keys = group === 'otherAnimals' ? KINGDOM_TAXON_KEYS.fauna : taxonKey;
  const params = {
    ...regionQuery(region), ...QUALITY, taxonKey: keys, limit: 0,
    facet: 'speciesKey', facetLimit: MAX_REGION_SPECIES, facetMincount: 1,
    iucnRedListCategory: iucn ?? undefined
  };
  const cacheKey = `gbif:region-species:${regionKey(region)}|${group}|${(iucn ?? []).join(',')}`;
  const { value, storedAt } = await cached(cacheKey, TTL.regionSpecies, async () => {
    const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, weight: 'heavy' });
    const counts = data.facets?.find(f => f.field === 'SPECIES_KEY')?.counts ?? [];
    return {
      species: counts.map(entry => ({ key: Number(entry.name), count: entry.count })),
      truncated: counts.length >= MAX_REGION_SPECIES,
      totalRecords: data.count
    };
  });
  return { ...value, fetchedAt: storedAt };
}

/** Totals of a region by biological group (one request with class/phylum facets). */
export async function regionOverview(region, { signal } = {}) {
  const params = { ...regionQuery(region), ...QUALITY, limit: 0, facet: ['kingdomKey', 'classKey', 'phylumKey', 'basisOfRecord'], facetLimit: 200 };
  const { value, storedAt } = await cached(`gbif:region-overview:${regionKey(region)}`, TTL.regionSpecies, async () => {
    const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, weight: 'heavy' });
    const facet = name => Object.fromEntries((data.facets?.find(f => f.field === name)?.counts ?? []).map(c => [c.name, c.count]));
    return { totalRecords: data.count, kingdom: facet('KINGDOM_KEY'), class: facet('CLASS_KEY'), phylum: facet('PHYLUM_KEY'), basis: facet('BASIS_OF_RECORD') };
  });
  return { ...value, fetchedAt: storedAt };
}

/** Accepted backbone taxon as a Species skeleton. */
export async function speciesByKey(key, { signal } = {}) {
  const { value } = await cached(`gbif:species:${key}`, TTL.species, () => getJson(`${GBIF_API}/species/${key}`, { signal }));
  return speciesFromGbifTaxon(value);
}

export async function vernacularNames(key, { signal } = {}) {
  const { value } = await cached(`gbif:vernacular:${key}`, TTL.species, async () => {
    const data = await getJson(`${GBIF_API}/species/${key}/vernacularNames?limit=300`, { signal });
    return vernacularByLanguage(data.results ?? []);
  });
  return value;
}

/** Global IUCN Red List category as served by GBIF, or null when not assessed there. */
export async function iucnCategory(key, { signal } = {}) {
  const { value } = await cached(`gbif:iucn:${key}`, TTL.species, async () => {
    try {
      const data = await getJson(`${GBIF_API}/species/${key}/iucnRedListCategory`, { signal });
      return { category: iucnCode(data.category) ?? iucnCode(data.code), iucnTaxonId: data.iucnTaxonID ?? null, assessedName: data.scientificName ?? null };
    } catch (error) {
      if (error.kind === 'not-found') return null;
      throw error;
    }
  });
  return value;
}

/** Records of a species in a region: kinds (observation / specimen), years, datasets. */
export async function recordsInRegion(key, region, { signal } = {}) {
  const params = { ...regionQuery(region), ...QUALITY, taxonKey: key, limit: 0, facet: ['basisOfRecord', 'year', 'datasetKey'], facetLimit: 300 };
  const { value, storedAt } = await cached(`gbif:records:${key}|${regionKey(region)}`, TTL.regionSpecies, async () => {
    const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, weight: 'heavy' });
    const facet = name => data.facets?.find(f => f.field === name)?.counts ?? [];
    return summarizeRecords({ basisCounts: facet('BASIS_OF_RECORD'), yearCounts: facet('YEAR'), datasetCount: facet('DATASET_KEY').length });
  });
  return { ...value, fetchedAt: storedAt };
}

/** Thumbnail through GBIF's image cache (Thumbor), as documented by GBIF. */
export function gbifThumbnail(occurrenceKey, identifier, width = 360) {
  return `${GBIF_API}/image/cache/${width}x/occurrence/${occurrenceKey}/media/${md5(identifier)}`;
}

/** Photo of one occurrence record, or null when it may not be shown (licence, presentation policy). */
export function photoFromOccurrence(occurrence) {
  if (!isPresentablePhotoRecord(occurrence)) return null;
  for (const media of occurrence.media ?? []) {
    if (media.type && media.type !== 'StillImage') continue;
    if (!media.identifier) continue;
    const license = media.license || occurrence.license;
    if (!isShowableLicense(license)) continue;
    return {
      url: media.identifier,
      thumbUrl: gbifThumbnail(occurrence.key, media.identifier),
      license: normalizeLicense(license),
      creator: media.creator || occurrence.recordedBy || null,
      rightsHolder: media.rightsHolder || occurrence.rightsHolder || null,
      source: occurrence.datasetName || occurrence.publishingOrgKey || 'GBIF',
      sourceUrl: `https://www.gbif.org/occurrence/${occurrence.key}`,
      eventDate: occurrence.eventDate ?? null
    };
  }
  return null;
}

const REGION_PHOTO_PAGES = 2;
const REGION_PHOTO_PAGE = 300;

/**
 * Photos recorded INSIDE a region, indexed by species (0.24). One or two
 * paged requests (300 records each) of the region's records with images
 * replace one request per species: in El Paso the first page alone covers
 * 71 species (measured). Each page is stored as it arrives, so an
 * interrupted index resumes where it stopped. Returns
 * { photos: { [speciesKey]: photo }, recordsWithImages, pagesRead, complete }.
 */
export async function regionPhotoIndex(region, { signal, onPage } = {}) {
  const photos = {};
  let recordsWithImages = 0;
  let pagesRead = 0;
  let complete = false;
  for (let page = 0; page < REGION_PHOTO_PAGES; page += 1) {
    const params = { ...regionQuery(region), ...QUALITY, mediaType: 'StillImage', limit: REGION_PHOTO_PAGE, offset: page * REGION_PHOTO_PAGE };
    const { value } = await cached(`gbif:region-photos:${regionKey(region)}|${page}`, TTL.photo, async () => {
      const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, priority: 'low', weight: 'heavy' });
      const found = {};
      for (const occurrence of data.results ?? []) {
        const key = occurrence.speciesKey;
        if (!key || found[key]) continue;
        const photo = photoFromOccurrence(occurrence);
        if (photo) found[key] = photo;
      }
      return { found, count: data.count ?? 0, endOfRecords: Boolean(data.endOfRecords) };
    });
    for (const [key, photo] of Object.entries(value.found)) if (!photos[key]) photos[key] = photo;
    recordsWithImages = value.count;
    pagesRead += 1;
    onPage?.(pagesRead);
    if (value.endOfRecords) { complete = true; break; }
  }
  return { photos, recordsWithImages, pagesRead, complete };
}

/**
 * One photograph with an open licence (licenses.js), preferring records from
 * the country of the region. Returns null when none qualifies. Low priority:
 * it never holds the slots that names and categories need.
 */
export async function photoFor(key, { country = 'CO', signal } = {}) {
  // v2 (0.23): photos chosen with the presentation policy (photoPolicy.js); the
  // cache key changed so photos stored before the policy are not reused.
  const { value } = await cached(`gbif:photo:v2:${key}|${country}`, TTL.photo, async () => {
    for (const scope of [{ country }, {}]) {
      const params = { taxonKey: key, mediaType: 'StillImage', limit: 20, ...scope };
      const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, priority: 'low', weight: 'heavy' });
      for (const occurrence of data.results ?? []) {
        const photo = photoFromOccurrence(occurrence);
        if (photo) return photo;
      }
    }
    return null;
  });
  return value;
}

/**
 * Documented distribution of a species from GBIF checklists (IUCN, ITIS,
 * Catalogue of Life, Colombian lists…): each entry keeps its source. This is
 * literature, not records, and says nothing about presence in the region.
 */
export async function speciesDistributions(key, { signal } = {}) {
  const { value, storedAt } = await cached(`gbif:distributions:${key}`, TTL.species, async () => {
    const data = await getJson(`${GBIF_API}/species/${key}/distributions?limit=100`, { signal });
    const seen = new Set();
    const items = [];
    for (const d of data.results ?? []) {
      const locality = (d.locality || d.country || '').trim();
      if (!locality) continue;
      const id = `${locality}|${d.source ?? ''}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({ locality, country: d.country ?? null, establishmentMeans: d.establishmentMeans ?? null, status: d.status ?? null, threatStatus: d.threatStatus ?? null, source: d.source ?? null });
    }
    return items;
  });
  return { items: value, fetchedAt: storedAt };
}

/**
 * Habitat as described by GBIF checklists (species profiles): free text and
 * the marine / freshwater / terrestrial flags, each with its source.
 */
export async function speciesHabitats(key, { signal } = {}) {
  const { value, storedAt } = await cached(`gbif:profiles:${key}`, TTL.species, async () => {
    const data = await getJson(`${GBIF_API}/species/${key}/speciesProfiles?limit=100`, { signal });
    const seen = new Set();
    const items = [];
    for (const p of data.results ?? []) {
      const media = ['terrestrial', 'freshwater', 'marine'].filter(flag => p[flag] === true);
      const habitat = (p.habitat ?? '').trim();
      if (!habitat && !media.length) continue;
      const id = `${habitat.toLowerCase()}|${media.join(',')}|${p.source ?? ''}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({ habitat: habitat || null, media, source: p.source ?? null });
    }
    return items;
  });
  return { items: value, fetchedAt: storedAt };
}

const MAX_UNCERTAINTY_M = 10000;

/**
 * Coordinates of the records of a species inside a bounding box (for the
 * climate envelope of the ecological lab). At most `pages` × 300 records;
 * records with a stated coordinate uncertainty above 10 km are discarded.
 */
export async function occurrencePoints(key, bbox, { pages = 2, signal, priority = 'high' } = {}) {
  const box = `${bbox.minLat},${bbox.maxLat},${bbox.minLon},${bbox.maxLon}`;
  // Points stored whole by 0.22–0.23 are reused instead of being downloaded again.
  const legacy = await readCache(`gbif:points:${key}|${box}|${pages}`, TTL.occurrences);
  if (legacy) return { ...legacy.value, fetchedAt: legacy.storedAt };
  const points = [];
  let total = 0;
  let fetchedAt = null;
  // Each page is stored as soon as it arrives (0.24): an interrupted
  // preparation resumes without asking again for the pages it already has.
  for (let page = 0; page < pages; page += 1) {
    const params = {
      taxonKey: key, ...QUALITY, hasCoordinate: true, limit: 300, offset: page * 300,
      decimalLatitude: `${bbox.minLat},${bbox.maxLat}`, decimalLongitude: `${bbox.minLon},${bbox.maxLon}`
    };
    const { value, storedAt } = await cached(`gbif:points-page:${key}|${box}|${page}`, TTL.occurrences, async () => {
      const data = await getJson(`${GBIF_API}/occurrence/search?${queryString(params)}`, { signal, priority, weight: 'heavy' });
      const pagePoints = [];
      for (const r of data.results ?? []) {
        if (!Number.isFinite(r.decimalLatitude) || !Number.isFinite(r.decimalLongitude)) continue;
        if (Number.isFinite(r.coordinateUncertaintyInMeters) && r.coordinateUncertaintyInMeters > MAX_UNCERTAINTY_M) continue;
        pagePoints.push([r.decimalLatitude, r.decimalLongitude]);
      }
      return { points: pagePoints, total: data.count ?? 0, endOfRecords: Boolean(data.endOfRecords) };
    });
    points.push(...value.points);
    total = value.total;
    fetchedAt = Math.max(fetchedAt ?? 0, storedAt);
    if (value.endOfRecords) break;
  }
  return { points, totalInBox: total, fetchedAt };
}

/** Administrative areas (GADM) below `parentGid`, e.g. departments of COL. */
export async function gadmSubregions(parentGid, level, { signal } = {}) {
  const { value } = await cached(`gbif:gadm:${parentGid}|${level}`, TTL.regions, async () => {
    const data = await getJson(`${GBIF_API}/geocode/gadm/search?${queryString({ gadmGid: parentGid, gadmLevel: level, limit: 200 })}`, { signal });
    return (data.results ?? []).map(r => ({ id: r.id, name: r.name, gadmLevel: r.gadmLevel, higherRegions: r.higherRegions ?? [] }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
  return value;
}
