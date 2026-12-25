// Licences of photographs and records.
//
// Rules (docs/BIODIVERSIDAD.md):
//  - a photo is shown only with a Creative Commons licence that allows
//    redistribution without modification requirements we cannot meet:
//    CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA;
//  - «all rights reserved», unknown licences and NoDerivatives (ND) licences
//    are not shown (thumbnails are resized copies);
//  - every photo carries its author / rights holder, licence and source.
// Occurrence records keep the licence of their dataset (CC0, CC BY or
// CC BY-NC on GBIF) and are cited through the dataset.

const CANONICAL = {
  cc0: 'CC0', 'cc-0': 'CC0', 'cc0-1.0': 'CC0', 'cc0_1_0': 'CC0', publicdomain: 'CC0',
  'cc-by': 'CC BY', 'cc_by': 'CC BY', 'cc-by-4.0': 'CC BY', cc_by_4_0: 'CC BY',
  'cc-by-sa': 'CC BY-SA', 'cc_by_sa': 'CC BY-SA',
  'cc-by-nc': 'CC BY-NC', 'cc_by_nc': 'CC BY-NC', cc_by_nc_4_0: 'CC BY-NC',
  'cc-by-nc-sa': 'CC BY-NC-SA', 'cc_by_nc_sa': 'CC BY-NC-SA',
  'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND'
};
const SHOWABLE = new Set(['CC0', 'CC BY', 'CC BY-SA', 'CC BY-NC', 'CC BY-NC-SA']);

const DEEDS = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC BY': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC BY-NC': 'https://creativecommons.org/licenses/by-nc/4.0/',
  'CC BY-NC-SA': 'https://creativecommons.org/licenses/by-nc-sa/4.0/'
};

/** Canonical short name of a licence given as URL or code ('CC BY-NC'…), or null. */
export function normalizeLicense(value) {
  if (!value) return null;
  const text = String(value).trim().toLowerCase();
  // Sources store the canonical name ('CC BY-NC'): it must map to itself.
  const code = text.replace(/\s+/g, '-');
  if (CANONICAL[code]) return CANONICAL[code];
  if (text.includes('publicdomain/zero') || text.includes('cc0')) return 'CC0';
  const match = text.match(/licenses\/(by(?:-nc)?(?:-sa|-nd)?)\//);
  if (match) return CANONICAL[`cc-${match[1]}`] ?? null;
  if (text.includes('all rights reserved') || text === 'c') return 'ARR';
  return null;
}

export const isShowableLicense = value => SHOWABLE.has(normalizeLicense(value));
export const licenseUrl = value => DEEDS[normalizeLicense(value)] ?? null;

/** «© author · CC BY-NC · iNaturalist» style attribution parts. */
export function attributionParts(photo) {
  const who = photo.creator || photo.rightsHolder || null;
  return { who, license: normalizeLicense(photo.license), source: photo.source, url: photo.sourceUrl ?? null };
}
