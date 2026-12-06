// iNaturalist adapter (https://api.inaturalist.org/v1, no key).
// Used only as a complement: common names in Spanish / English and a photo
// when GBIF has none with an open licence. iNaturalist's API asks for a
// moderate request rate, so it has its own low concurrency (http.js) and
// every answer is cached for 30 days. Research-grade iNaturalist
// observations already reach AetherScope through GBIF; they are not read
// twice from here.
import { getJson, queryString } from '../http.js';
import { cached, TTL } from '../store.js';
import { isShowableLicense, normalizeLicense } from '../licenses.js';

export const INAT_API = 'https://api.inaturalist.org/v1';
export const SOURCE_INAT = { id: 'inaturalist', name: 'iNaturalist', url: 'https://www.inaturalist.org', terms: 'https://www.inaturalist.org/pages/terms' };

async function taxonMatch(scientificName, locale, signal, extra = {}) {
  const data = await getJson(`${INAT_API}/taxa?${queryString({ q: scientificName, rank: 'species', per_page: 5, locale, ...extra })}`, { signal, priority: 'low' });
  return (data.results ?? []).find(t => (t.name ?? '').toLowerCase() === scientificName.toLowerCase()) ?? null;
}

// Names of one locale from `all_names` (iNaturalist's own order: position).
const namesOf = (taxon, locale) => (taxon?.names ?? [])
  .filter(n => n.locale === locale && n.name && n.is_valid !== false)
  .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  .map(n => n.name);

/**
 * { inaturalistId, commonNames: { es, en }, photo } for an exact species name, or null.
 * 0.24: ONE search with `all_names=true` returns the Spanish and English names
 * (before: two searches; iNaturalist's name search took 2–20 s each, measured).
 */
export async function inatTaxon(scientificName, { signal } = {}) {
  const { value } = await cached(`inat:taxon:${scientificName}`, TTL.species, async () => {
    const es = await taxonMatch(scientificName, 'es', signal, { all_names: true });
    if (!es) return null;
    const photo = es.default_photo;
    const usablePhoto = photo && isShowableLicense(photo.license_code) ? {
      url: photo.medium_url || photo.url,
      thumbUrl: photo.square_url ? photo.square_url.replace('/square.', '/small.') : photo.url,
      license: normalizeLicense(photo.license_code),
      creator: photo.attribution ?? null,
      rightsHolder: null,
      source: 'iNaturalist',
      sourceUrl: `https://www.inaturalist.org/taxa/${es.id}`
    } : null;
    const preferredEs = es.preferred_common_name && es.preferred_common_name !== es.name ? es.preferred_common_name : null;
    const enName = namesOf(es, 'en')[0] ?? null;
    const esListed = namesOf(es, 'es');
    // Without a Spanish name iNaturalist falls back to the English one: the
    // same text in both locales is kept as English only.
    const esName = preferredEs && preferredEs !== enName ? preferredEs : (esListed[0] ?? null);
    return {
      inaturalistId: es.id,
      commonNames: {
        es: esName && esName !== enName ? [{ name: esName, source: 'iNaturalist' }] : [],
        en: enName ? [{ name: enName, source: 'iNaturalist' }] : []
      },
      photo: usablePhoto
    };
  });
  return value;
}

const stripHtml = html => String(html ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

/**
 * General description of a species: the Wikipedia summary that iNaturalist
 * serves for its taxon (`locale` es or en). Wikipedia text is CC BY-SA; the
 * result carries the attribution and links. null when there is none.
 */
export async function inatDescription(inaturalistId, locale = 'es', { signal } = {}) {
  if (!inaturalistId) return null;
  const { value, storedAt } = await cached(`inat:description:${inaturalistId}|${locale}`, TTL.species, async () => {
    const data = await getJson(`${INAT_API}/taxa/${inaturalistId}?${queryString({ locale })}`, { signal, priority: 'low' });
    const taxon = data.results?.[0];
    const text = stripHtml(taxon?.wikipedia_summary);
    if (!text) return null;
    return {
      text,
      wikipediaUrl: taxon.wikipedia_url ? String(taxon.wikipedia_url).replace(/ /g, '_') : null,
      inaturalistUrl: `https://www.inaturalist.org/taxa/${inaturalistId}`,
      license: 'CC BY-SA',
      source: 'Wikipedia (vía iNaturalist)'
    };
  });
  return value ? { ...value, locale, fetchedAt: storedAt } : null;
}
