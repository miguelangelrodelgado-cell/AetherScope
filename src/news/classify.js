// Topic and place labels for news items, from words in the headline and the
// summary. They describe what the article is ABOUT; they never say that a
// phenomenon was caused by climate change (only the article can say that).

export const NEWS_CATEGORIES = [
  { id: 'wildfires', label: 'Incendios forestales', words: ['wildfire', 'wildfires', 'bushfire', 'forest fire', 'forest fires', 'fire season', 'incendio forestal', 'incendios forestales', 'incendio', 'incendios', 'quemas'] },
  { id: 'extreme-temperatures', label: 'Temperaturas extremas', words: ['heatwave', 'heat wave', 'heat waves', 'heatwaves', 'extreme heat', 'record heat', 'hottest', 'record temperature', 'cold snap', 'cold wave', 'ola de calor', 'olas de calor', 'calor extremo', 'temperatura récord', 'temperaturas récord', 'ola de frío'] },
  { id: 'weather', label: 'Fenómenos meteorológicos', words: ['hurricane', 'typhoon', 'cyclone', 'storm', 'storms', 'flood', 'floods', 'flooding', 'drought', 'tornado', 'el niño', 'la niña', 'el nino', 'la nina', 'rainfall', 'monsoon', 'blizzard', 'huracán', 'tifón', 'ciclón', 'tormenta', 'tormentas', 'inundación', 'inundaciones', 'sequía', 'lluvias', 'monzón'] },
  { id: 'deforestation', label: 'Deforestación', words: ['deforestation', 'logging', 'forest loss', 'tree cover loss', 'clear-cutting', 'deforestación', 'tala', 'pérdida de bosque', 'pérdida de bosques'] },
  { id: 'oceans-biodiversity', label: 'Océanos y biodiversidad', words: ['ocean', 'oceans', 'marine', 'coral', 'reef', 'sea ice', 'sea level', 'species', 'biodiversity', 'wildlife', 'extinction', 'fisheries', 'whale', 'shark', 'océano', 'océanos', 'marino', 'marina', 'arrecife', 'especie', 'especies', 'biodiversidad', 'fauna', 'extinción', 'pesca', 'tiburón', 'ballena'] },
  { id: 'renewables', label: 'Energías renovables', words: ['renewable', 'renewables', 'solar power', 'solar panels', 'solar energy', 'wind power', 'wind farm', 'offshore wind', 'clean energy', 'heat pump', 'electric vehicle', 'battery storage', 'energía renovable', 'energías renovables', 'energía solar', 'eólica', 'paneles solares', 'transición energética'] },
  { id: 'climate-change', label: 'Cambio climático', words: ['climate change', 'global warming', 'climate crisis', 'greenhouse gas', 'emissions', 'carbon dioxide', 'co2', 'net zero', 'net-zero', 'paris agreement', 'cop30', 'cop31', 'cambio climático', 'calentamiento global', 'crisis climática', 'emisiones', 'gases de efecto invernadero', 'acuerdo de parís'] },
  { id: 'research', label: 'Investigación científica', words: ['study', 'studies', 'research', 'researchers', 'scientists', 'journal', 'satellite data', 'estudio', 'investigación', 'investigadores', 'científicos', 'científicas'] }
];
export const OTHER_CATEGORY = { id: 'other', label: 'Otros temas ambientales' };
export const CATEGORY_IDS = [...NEWS_CATEGORIES.map(category => category.id), OTHER_CATEGORY.id];

const wordRe = word => new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu');
const CATEGORY_RES = NEWS_CATEGORIES.map(category => ({ id: category.id, res: category.words.map(wordRe) }));

/**
 * Category of an item: the first category (in the order above, specific
 * events first) whose words appear in the headline; if none, in the summary.
 */
export function categorize(title = '', summary = '') {
  for (const text of [title, summary]) {
    for (const { id, res } of CATEGORY_RES) if (res.some(re => re.test(text))) return id;
  }
  return OTHER_CATEGORY.id;
}

// Places with their Spanish and English names. Ambiguous short forms ("US")
// are left out on purpose.
const PLACES = [
  ['Amazonía', 'Amazon', ['amazon', 'amazonía', 'amazonia', 'amazonas']], ['Ártico', 'Arctic', ['arctic', 'ártico']], ['Antártida', 'Antarctica', ['antarctica', 'antarctic', 'antártida', 'antártico']],
  ['África', 'Africa', ['africa', 'áfrica']], ['Europa', 'Europe', ['europe', 'europa']], ['Asia', 'Asia', ['asia']], ['América Latina', 'Latin America', ['latin america', 'latinoamérica', 'américa latina', 'latam']],
  ['Caribe', 'Caribbean', ['caribbean', 'caribe']], ['Mediterráneo', 'Mediterranean', ['mediterranean', 'mediterráneo']], ['Sahel', 'Sahel', ['sahel']], ['Himalaya', 'Himalaya', ['himalaya', 'himalayas', 'himalayan']],
  ['Estados Unidos', 'United States', ['united states', 'u.s.', 'estados unidos', 'ee. uu.', 'ee.uu.']], ['Canadá', 'Canada', ['canada', 'canadá']], ['México', 'Mexico', ['mexico', 'méxico']],
  ['Brasil', 'Brazil', ['brazil', 'brasil']], ['Colombia', 'Colombia', ['colombia']], ['Perú', 'Peru', ['peru', 'perú']], ['Ecuador', 'Ecuador', ['ecuador']], ['Bolivia', 'Bolivia', ['bolivia']],
  ['Chile', 'Chile', ['chile']], ['Argentina', 'Argentina', ['argentina']], ['Venezuela', 'Venezuela', ['venezuela']], ['Guatemala', 'Guatemala', ['guatemala']], ['Honduras', 'Honduras', ['honduras']],
  ['Costa Rica', 'Costa Rica', ['costa rica']], ['Panamá', 'Panama', ['panama', 'panamá']], ['Cuba', 'Cuba', ['cuba']], ['España', 'Spain', ['spain', 'españa']], ['Francia', 'France', ['france', 'francia']],
  ['Alemania', 'Germany', ['germany', 'alemania']], ['Reino Unido', 'United Kingdom', ['united kingdom', 'reino unido', 'britain']], ['Italia', 'Italy', ['italy', 'italia']], ['Grecia', 'Greece', ['greece', 'grecia']],
  ['Portugal', 'Portugal', ['portugal']], ['Rusia', 'Russia', ['russia', 'rusia']], ['China', 'China', ['china']], ['India', 'India', ['india']], ['Pakistán', 'Pakistan', ['pakistan', 'pakistán']],
  ['Bangladés', 'Bangladesh', ['bangladesh', 'bangladés']], ['Indonesia', 'Indonesia', ['indonesia']], ['Filipinas', 'Philippines', ['philippines', 'filipinas']], ['Japón', 'Japan', ['japan', 'japón']],
  ['Australia', 'Australia', ['australia']], ['Nueva Zelanda', 'New Zealand', ['new zealand', 'nueva zelanda']], ['Kenia', 'Kenya', ['kenya', 'kenia']], ['Nigeria', 'Nigeria', ['nigeria']],
  ['Sudáfrica', 'South Africa', ['south africa', 'sudáfrica']], ['Congo', 'Congo', ['congo']], ['Madagascar', 'Madagascar', ['madagascar']], ['Etiopía', 'Ethiopia', ['ethiopia', 'etiopía']],
  ['Egipto', 'Egypt', ['egypt', 'egipto']], ['Gabón', 'Gabon', ['gabon', 'gabón']], ['Kazajistán', 'Kazakhstan', ['kazakhstan', 'kazajistán']], ['Nepal', 'Nepal', ['nepal']], ['Mongolia', 'Mongolia', ['mongolia']],
  ['Malasia', 'Malaysia', ['malaysia', 'malasia']], ['Vietnam', 'Vietnam', ['vietnam']], ['Tailandia', 'Thailand', ['thailand', 'tailandia']], ['Irán', 'Iran', ['iran', 'irán']], ['Turquía', 'Turkey', ['turkey', 'turquía', 'türkiye']],
  ['Groenlandia', 'Greenland', ['greenland', 'groenlandia']], ['Alaska', 'Alaska', ['alaska']], ['California', 'California', ['california']], ['Florida', 'Florida', ['florida']], ['Texas', 'Texas', ['texas']], ['Hawái', 'Hawaii', ['hawaii', 'hawái']]
].map(([es, en, words]) => ({ es, en, res: words.map(wordRe) }));

/**
 * Places named in the headline (or, failing that, the summary): at most two,
 * as { es, en }. A mention, not necessarily where something happened.
 */
export function placesMentioned(title = '', summary = '') {
  for (const text of [title, summary]) {
    // In the order they appear in the text.
    const found = PLACES
      .map(place => ({ place, at: Math.min(...place.res.map(re => text.search(re)).filter(index => index >= 0)) }))
      .filter(entry => Number.isFinite(entry.at))
      .sort((a, b) => a.at - b.at);
    if (found.length) return found.slice(0, 2).map(({ place: { es, en } }) => ({ es, en }));
  }
  return [];
}
