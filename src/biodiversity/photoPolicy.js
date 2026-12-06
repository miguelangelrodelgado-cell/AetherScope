// Which record photos are shown in the usual presentation (cards and sheets).
//
// Scientific outreach should not lead with photos of dead, road-killed or
// injured animals. This does NOT change any query: it only chooses among the
// records GBIF already returned for the existing photo request, using fields
// those records carry:
// - `vitality` (Darwin Core): iNaturalist publishes its «Alive or Dead»
//   annotation there; records marked "dead" are skipped.
// - `basisOfRecord`: museum specimens of animals (preserved, fossil) are
//   skipped; herbarium sheets of plants and fungi are kept.
// - `occurrenceRemarks` (animals): an explicit mention of roadkill or of a dead or
//   injured animal skips the record (Spanish and English).
// When no record passes, the existing fallback applies (iNaturalist's taxon
// photo, chosen by its community as representative) or no photo is shown.

const ANIMAL_SPECIMEN_BASIS = new Set(['PRESERVED_SPECIMEN', 'FOSSIL_SPECIMEN']);
const REMARK_PATTERN = /\b(road ?kill(ed)?|dead on road|found dead|dead (animal|specimen|individual)|carcass|injured|wounded|atropellad[oa]s?|muert[oa]s?|cad[aá]ver|herid[oa]s?|lesionad[oa]s?)\b/i;

/** True when a GBIF occurrence's photos may appear in the usual presentation. */
export function isPresentablePhotoRecord(occurrence = {}) {
  const vitality = String(occurrence.vitality ?? '').trim().toLowerCase();
  if (vitality === 'dead') return false;
  const isAnimal = occurrence.kingdomKey === 1 || String(occurrence.kingdom ?? '').toLowerCase() === 'animalia';
  if (isAnimal && ANIMAL_SPECIMEN_BASIS.has(occurrence.basisOfRecord)) return false;
  // Remarks are checked for animals only («madera muerta» is a normal substrate for fungi).
  // A false match only skips to the next photo.
  if (isAnimal && occurrence.occurrenceRemarks && REMARK_PATTERN.test(occurrence.occurrenceRemarks)) return false;
  return true;
}
