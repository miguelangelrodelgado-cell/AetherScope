// National checklists and documented evidence that AetherScope ships as
// static, versioned files (public/data/biodiversity), plus the Colombian
// plant catalogue read through GBIF's checklist API.
//
// Each country lists its integrated checklists in coverage.js (`national`);
// the functions below are keyed by checklist id, never by country.
import { getJson, queryString } from '../http.js';
import { cached, TTL } from '../store.js';
import { GBIF_API } from './gbif.js';
import { mergeThermalTraits } from '../thermalTraits.js';

// Vite serves public/ at BASE_URL; outside Vite (tests, previews) use '/'.
let BASE = '/';
try { BASE = import.meta.env?.BASE_URL ?? '/'; } catch { /* not in Vite */ }
const loaded = new Map();

async function staticJson(path) {
  if (!loaded.has(path)) {
    loaded.set(path, fetch(`${BASE}${path}`).then(response => {
      if (!response.ok) throw new Error(`No se pudo leer ${path} (HTTP ${response.status}).`);
      return response.json();
    }).catch(error => { loaded.delete(path); throw error; }));
  }
  return loaded.get(path);
}

export const CHECKLISTS = {
  'co-res0126-2024': {
    id: 'co-res0126-2024',
    scope: 'national',
    country: 'CO',
    authority: 'MinAmbiente — Resolución 0126 de 2024',
    path: 'data/biodiversity/co/res0126-2024.json',
    url: 'https://doi.org/10.15472/frowz3',
    license: 'CC0 1.0',
    citation: 'Ministerio de Ambiente y Desarrollo Sostenible (2024). Lista de especies silvestres amenazadas de la diversidad biológica continental y marino-costera de Colombia - Resolución 0126 de 2024. Version 1.2. MADS. Checklist dataset https://doi.org/10.15472/frowz3, vía GBIF.org.'
  },
  'co-plant-catalogue': {
    id: 'co-plant-catalogue',
    scope: 'national',
    country: 'CO',
    title: 'Catálogo de Plantas y Líquenes de Colombia',
    gbifDatasetKey: '5c0b1470-8884-4914-ae76-70a7c81d6d08',
    url: 'https://doi.org/10.15472/7avdhn',
    license: 'CC BY 4.0',
    // Citation as given by GBIF for the dataset.
    citation: 'Raz L, Agudelo Zamora H (2023). Catálogo de Plantas y Líquenes de Colombia. Version 1.3. Universidad Nacional de Colombia. Checklist dataset https://doi.org/10.15472/7avdhn, vía GBIF.org.'
  },
  globtherm: {
    id: 'globtherm',
    scope: 'global',
    path: 'data/biodiversity/globtherm-colombia-v1.json',
    url: 'https://doi.org/10.1038/sdata.2018.22',
    license: 'CC0 1.0'
  },
  // 0.25: thermal performance curves (CTmin, Topt, CTmax), Buckley et al. 2022.
  tpc: {
    id: 'tpc',
    scope: 'global',
    path: 'data/biodiversity/tpc-buckley2022-colombia-v1.json',
    url: 'https://doi.org/10.5061/dryad.vhhmgqnwq',
    license: 'CC0 1.0'
  }
};

/**
 * Index of a national threat list: Map(acceptedKey → { category, name, rank }).
 * Infraspecific entries are matched only with their own taxon.
 */
export async function threatIndex(checklistId) {
  const meta = CHECKLISTS[checklistId];
  const doc = await staticJson(meta.path);
  const index = new Map();
  for (const [acceptedKey, , , name, category, , , rank] of doc.entries) {
    if (acceptedKey) index.set(acceptedKey, { category, name, rank });
  }
  return { index, meta: { ...meta, title: doc.title, extractedAt: doc.extractedAt, counts: doc.counts } };
}

/** National category entry for a species, in the unified conservation shape. */
export function nationalConservation(key, threat) {
  const hit = threat?.index.get(key);
  if (!hit || hit.rank !== 'SPECIES') return null;
  return { scope: 'national', category: hit.category, authority: threat.meta.authority, sourceId: threat.meta.id, url: threat.meta.url };
}

/**
 * Documented thermal traits: Map(gbifKey → merged entry) from GlobTherm
 * (measured limits) and the thermal performance curves of Buckley et al. 2022
 * (optimum; lower limits). See thermalTraits.js. If the curves file cannot be
 * read, GlobTherm alone is used (as in 0.24) and the failure is reported.
 */
export async function thermalLimits() {
  const [doc, tpc] = await Promise.all([
    staticJson(CHECKLISTS.globtherm.path),
    staticJson(CHECKLISTS.tpc.path).catch(error => ({ error: error.message }))
  ]);
  const index = mergeThermalTraits(doc, tpc.error ? null : tpc);
  const sources = [{ id: 'globtherm', citation: doc.citation, dataset: doc.dataset, license: doc.license, extractedAt: doc.extractedAt }];
  if (!tpc.error) sources.push({ id: 'tpc', citation: tpc.citation, dataset: tpc.dataset, license: tpc.license, extractedAt: tpc.extractedAt, notes: tpc.notes });
  return { index, meta: { citation: doc.citation, dataset: doc.dataset, license: doc.license, extractedAt: doc.extractedAt, sources, tpcError: tpc.error ?? null } };
}

const DESCRIPTION_TYPES = {
  'Rango de distribución altitudinal': 'elevation',
  'Región biogeográfica': 'biogeography',
  'Distribución global': 'globalRange'
};

/** Parse «0 - 1050 msnm» into { min, max } metres. */
export function parseElevation(text) {
  const match = String(text ?? '').match(/(-?\d+)\s*[-–]\s*(-?\d+)/);
  return match ? { min: Number(match[1]), max: Number(match[2]) } : null;
}

/**
 * Data of the Colombian plant catalogue for one species (matched by its
 * canonical name in that checklist): life form, elevation range, regions,
 * departments and whether it is native. Null when the catalogue has no
 * exact match.
 */
export async function plantCatalogueEntry(canonicalName, { signal } = {}) {
  const meta = CHECKLISTS['co-plant-catalogue'];
  const { value } = await cached(`catalogue:plant:${canonicalName}`, TTL.species, async () => {
    const search = await getJson(`${GBIF_API}/species/search?${queryString({ datasetKey: meta.gbifDatasetKey, q: canonicalName, rank: 'SPECIES', limit: 5 })}`, { signal });
    const match = (search.results ?? []).find(item => (item.canonicalName ?? '').toLowerCase() === canonicalName.toLowerCase());
    if (!match) return null;
    const [profiles, descriptions, distributions] = await Promise.all([
      getJson(`${GBIF_API}/species/${match.key}/speciesProfiles`, { signal }),
      getJson(`${GBIF_API}/species/${match.key}/descriptions`, { signal }),
      getJson(`${GBIF_API}/species/${match.key}/distributions`, { signal })
    ]);
    const text = {};
    for (const d of descriptions.results ?? []) {
      const field = DESCRIPTION_TYPES[d.type];
      if (field && d.description) text[field] = d.description.trim();
    }
    const distribution = (distributions.results ?? []).find(d => d.country === 'CO') ?? null;
    const lifeForm = (profiles.results ?? []).map(p => p.lifeForm).filter(Boolean).join(', ') || null;
    return {
      catalogueKey: match.key,
      lifeForm,
      isTree: /\bárbol\b/i.test(lifeForm ?? ''),
      native: distribution?.establishmentMeans ? distribution.establishmentMeans === 'NATIVE' : null,
      establishmentMeans: distribution?.establishmentMeans ?? null,
      areas: distribution?.locality ? distribution.locality.split(',').map(s => s.trim()).filter(Boolean) : [],
      elevation: parseElevation(text.elevation),
      biogeography: text.biogeography ?? null,
      globalRange: text.globalRange ?? null
    };
  });
  return value ? { ...value, source: meta } : null;
}
