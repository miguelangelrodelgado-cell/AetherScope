// Geographic coverage of the biodiversity module and the ecological lab.
//
// The scientific engine and the data services never test for a country or a
// department: they receive a REGION object (below) and read its query
// parameters. Adding a country later means adding its entry here (and, if
// needed, a national checklist adapter), not changing the modules.
//
// Region identifiers follow GADM (the administrative areas GBIF indexes for
// every country), so departments and municipalities of any country can be
// listed from the same service (services in biodiversity/regions.js).

/** Availability states. Only 'available' regions can be queried. */
export const COVERAGE_STATUS = { available: 'available', comingSoon: 'coming-soon' };

/**
 * Countries. `national` lists the national data sources integrated for the
 * country (empty for countries that are not available: no query is made and
 * no result is shown for them).
 */
export const COUNTRIES = [
  {
    id: 'CO',
    gadm: 'COL',
    status: COVERAGE_STATUS.available,
    name: 'Colombia',
    national: ['co-res0126-2024', 'co-plant-catalogue'],
    // Starting point of this phase: El Paso (Cesar) and La Loma.
    defaultRegion: 'co-la-loma',
    // Bounding box used to keep coordinates inside the country.
    bbox: { minLat: -4.3, maxLat: 13.5, minLon: -82, maxLon: -66.8 }
  },
  // Future coverage: shown as «Próximamente», never queried.
  { id: 'EC', gadm: 'ECU', status: COVERAGE_STATUS.comingSoon, name: 'Ecuador', national: [] },
  { id: 'PE', gadm: 'PER', status: COVERAGE_STATUS.comingSoon, name: 'Perú', national: [] },
  { id: 'VE', gadm: 'VEN', status: COVERAGE_STATUS.comingSoon, name: 'Venezuela', national: [] },
  { id: 'PA', gadm: 'PAN', status: COVERAGE_STATUS.comingSoon, name: 'Panamá', national: [] },
  { id: 'BR', gadm: 'BRA', status: COVERAGE_STATUS.comingSoon, name: 'Brasil', national: [] },
  { id: 'MX', gadm: 'MEX', status: COVERAGE_STATUS.comingSoon, name: 'México', national: [] },
  { id: 'CR', gadm: 'CRI', status: COVERAGE_STATUS.comingSoon, name: 'Costa Rica', national: [] }
];

export const countryById = id => COUNTRIES.find(country => country.id === id) ?? null;
export const isCountryAvailable = id => countryById(id)?.status === COVERAGE_STATUS.available;

/**
 * Region model.
 *   kind 'admin'  – a GADM administrative area (department, municipality…):
 *                   queried with GBIF `gadmGid`.
 *   kind 'radius' – a point and a radius (a town and its surroundings):
 *                   queried with GBIF `geoDistance`.
 * `center` is used for the climate baseline of the lab; for admin regions it
 * is the geocoded centre of the area (resolved and cached at run time when
 * not given here).
 */
export function makeRegion(fields) {
  const region = {
    id: fields.id,
    country: fields.country,
    kind: fields.kind,
    name: fields.name,
    level: fields.level ?? null,
    gadmGid: fields.gadmGid ?? null,
    parentId: fields.parentId ?? null,
    center: fields.center ?? null,
    radiusKm: fields.radiusKm ?? null,
    ecosystems: fields.ecosystems ?? [],
    sources: fields.sources ?? []
  };
  const problem = regionProblem(region);
  if (problem) throw new Error(`Región no válida (${region.id}): ${problem}`);
  return region;
}

export function regionProblem(region) {
  if (!region?.id) return 'sin identificador';
  if (!countryById(region.country)) return `país desconocido (${region.country})`;
  if (region.kind === 'admin') {
    if (!/^[A-Z]{3}(\.\d+)*_\d$/.test(region.gadmGid ?? '')) return `código GADM no válido (${region.gadmGid})`;
  } else if (region.kind === 'radius') {
    const { lat, lon } = region.center ?? {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'centro no válido';
    if (!(region.radiusKm > 0 && region.radiusKm <= 100)) return 'radio no válido (1–100 km)';
  } else {
    return `tipo desconocido (${region.kind})`;
  }
  return null;
}

/** GBIF occurrence-search parameters that select the region. */
export function regionQuery(region) {
  if (region.kind === 'admin') return { gadmGid: region.gadmGid };
  return { geoDistance: `${region.center.lat},${region.center.lon},${region.radiusKm}km` };
}

// Starting regions of this phase. More Colombian departments and
// municipalities are listed at run time from GADM (any of them can be used).
export const PRESET_REGIONS = [
  makeRegion({
    id: 'co-la-loma',
    country: 'CO',
    kind: 'radius',
    name: 'La Loma y alrededores (10 km)',
    // OpenStreetMap node 703272022 «La Loma, El Paso, Cesar» (ODbL), via Nominatim.
    center: { lat: 9.61913, lon: -73.59738 },
    radiusKm: 10,
    parentId: 'co-el-paso',
    ecosystems: ['tropical-dry-forest'],
    sources: ['osm-nominatim']
  }),
  makeRegion({
    id: 'co-el-paso',
    country: 'CO',
    kind: 'admin',
    level: 2,
    name: 'El Paso (Cesar)',
    gadmGid: 'COL.12.10_2',
    parentId: 'co-cesar',
    ecosystems: ['tropical-dry-forest']
  }),
  makeRegion({
    id: 'co-cesar',
    country: 'CO',
    kind: 'admin',
    level: 1,
    name: 'Departamento del Cesar',
    gadmGid: 'COL.12_2',
    ecosystems: ['tropical-dry-forest']
  })
];

export const regionById = id => PRESET_REGIONS.find(region => region.id === id) ?? null;

/** Region object for any GADM area returned by the regions service. */
export function regionFromGadm({ id, name, gadmLevel, higherRegions = [] }, country = 'CO') {
  const parent = higherRegions[higherRegions.length - 1];
  return makeRegion({
    id: `gadm-${id}`,
    country,
    kind: 'admin',
    level: gadmLevel,
    name: parent && gadmLevel > 1 ? `${name} (${parent.name})` : name,
    gadmGid: id,
    parentId: parent ? `gadm-${parent.id}` : null
  });
}
