// Ecosystems referenced by regions. Each entry cites the document that
// describes it; nothing here is used to change a species' state in the
// ecological lab (it is context for the reader and a filter).
//
// Association of a SPECIES with an ecosystem has two levels, kept apart:
//   'documented'    – a cited source links the species to the ecosystem;
//   'co-occurrence' – the species has records inside a region whose
//                     ecosystem is documented (it says where it was seen,
//                     not that it depends on that ecosystem).

export const ECOSYSTEM_SOURCES = {
  'pizano-garcia-2014': {
    citation: 'Pizano, C. y García, H. (eds.) (2014). El Bosque Seco Tropical en Colombia. Instituto de Investigación de Recursos Biológicos Alexander von Humboldt (IAvH), Bogotá. ISBN 978-958-8343-97-6.',
    url: 'http://www.humboldt.org.co/es/'
  }
};

export const ECOSYSTEMS = {
  'tropical-dry-forest': {
    id: 'tropical-dry-forest',
    name: 'Bosque seco tropical',
    // Short description built from the cited source (not a quotation).
    summary: 'Bosque de tierras bajas con una estación seca marcada de varios meses. En Colombia se distribuye en la región Caribe, los valles interandinos del Magdalena y el Cauca y otras zonas secas; es uno de los ecosistemas más transformados del país.',
    status: 'Según Pizano y García (2014), queda en torno al 8 % de su cobertura original en Colombia.',
    sources: ['pizano-garcia-2014']
  }
};

export const ecosystemById = id => ECOSYSTEMS[id] ?? null;

/** Ecosystems of a region, with their association basis for a species. */
export function ecosystemLinks(region, { documented = [] } = {}) {
  return (region?.ecosystems ?? []).map(id => ({
    ecosystem: ecosystemById(id),
    basis: documented.includes(id) ? 'documented' : 'co-occurrence'
  })).filter(link => link.ecosystem);
}
