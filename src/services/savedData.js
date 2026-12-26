import { clearBiodiversityCache, countEntries, pruneExpired } from '../biodiversity/store.js';
import { clearNews, countNews, pruneNews } from '../news/newsClient.js';
import { clearAnnualFieldCache, countAnnualFields, pruneAnnualFields } from './annualFieldCache.js';
import { clearClimateSeries, countClimateSeries, pruneClimateSeries } from './climateCopies.js';
import { clearPointSeries, countPointSeries, prunePointSeries } from './pointSeriesCache.js';

// Everything the app keeps of the sources in this browser, under the same rules:
//  - a copy is reused until it expires, then the source is asked again;
//  - if the source does not answer, the expired copy is used with its date;
//  - past its grace period (as long again as its life, at least 30 days) it is
//    deleted (cleanUpSavedData, once per visit).
// News are the exception: they are refreshed every 30 minutes and deleted
// after 30 days. Settings (quality, language) are not data and are not here.
export const SAVED_DATA = [
  { id: 'climate', count: countClimateSeries, prune: pruneClimateSeries, clear: clearClimateSeries },
  { id: 'points', count: countPointSeries, prune: prunePointSeries, clear: clearPointSeries },
  { id: 'annual', count: countAnnualFields, prune: pruneAnnualFields, clear: clearAnnualFieldCache },
  { id: 'biodiversity', count: countEntries, prune: pruneExpired, clear: clearBiodiversityCache },
  { id: 'news', count: async () => countNews(), prune: async () => pruneNews(), clear: async () => clearNews() }
];

/** Delete what is too old to be used, in every store. Returns how many copies were deleted. */
export async function cleanUpSavedData() {
  const deleted = await Promise.all(SAVED_DATA.map(group => group.prune()));
  return deleted.reduce((sum, count) => sum + count, 0);
}
