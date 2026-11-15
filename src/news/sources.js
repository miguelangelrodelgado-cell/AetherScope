// News sources of «Noticias ambientales». Only public feeds that the
// publishers themselves offer (checked on 14 November 2026); no private keys.
//   kind: 'institutional' – agencies and UN programmes
//         'journalism'    – specialised newsrooms
//         'research'      – news about published studies (press releases);
//                           not peer-reviewed papers themselves
// Feeds are read by the server function api/news.js (most do not allow
// cross-origin requests from a browser).

export const NEWS_SOURCES = [
  {
    id: 'nasa-eo', name: 'NASA Earth Observatory', kind: 'institutional', lang: 'en',
    // Earth Observatory's feed on science.nasa.gov (the old
    // earthobservatory.nasa.gov feeds forward here).
    url: 'https://science.nasa.gov/feed/?science_org=19791%2C22453',
    homepage: 'https://science.nasa.gov/earth/earth-observatory/'
  },
  {
    id: 'noaa', name: 'NOAA', kind: 'institutional', lang: 'en',
    url: 'https://www.noaa.gov/rss.xml',
    homepage: 'https://www.noaa.gov/news'
  },
  {
    id: 'unep', name: 'UNEP', kind: 'institutional', lang: 'en',
    // Not RSS: an XML list (<response><item>) with <path>, <created>,
    // <field_synopsis> and <field_article_billboard_image>.
    url: 'https://www.unep.org/news-and-stories/rss.xml',
    homepage: 'https://www.unep.org/news-and-stories'
  },
  {
    id: 'carbonbrief', name: 'Carbon Brief', kind: 'journalism', lang: 'en',
    url: 'https://www.carbonbrief.org/feed/',
    homepage: 'https://www.carbonbrief.org/'
  },
  {
    id: 'mongabay', name: 'Mongabay', kind: 'journalism', lang: 'en',
    url: 'https://news.mongabay.com/feed/',
    homepage: 'https://news.mongabay.com/'
  },
  {
    id: 'mongabay-latam', name: 'Mongabay Latam', kind: 'journalism', lang: 'es',
    url: 'https://es.mongabay.com/feed/',
    homepage: 'https://es.mongabay.com/'
  },
  {
    id: 'sciencedaily', name: 'ScienceDaily', kind: 'research', lang: 'en',
    url: 'https://www.sciencedaily.com/rss/earth_climate.xml',
    homepage: 'https://www.sciencedaily.com/news/earth_climate/'
  }
];

/** Sources looked for and not integrated, with the reason (shown in the docs). */
export const SOURCES_NOT_INTEGRATED = [
  { name: 'WMO (Organización Meteorológica Mundial)', reason: 'Sin canal RSS oficial vigente: el antiguo de wmo.int está marcado como obsoleto y solo existen copias de terceros.' },
  { name: 'NASA Climate Change (climate.nasa.gov)', reason: 'Su antiguo RSS ya no es un canal; el contenido de clima de NASA se publica en NASA Science, cubierto por Earth Observatory.' }
];
