import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, decodeEntities, htmlToText } from '../src/news/feedParser.js';
import { normalizeFeed, mergeItems, excerpt, NEWS_LIMITS } from '../src/news/normalize.js';
import { categorize, placesMentioned } from '../src/news/classify.js';
import { aggregateNews } from '../src/news/aggregate.js';
import { NEWS_SOURCES } from '../src/news/sources.js';
import { readNewsCache, writeNewsCache, isStale, fetchNews, NEWS_TTL_MS } from '../src/news/newsClient.js';
import handler from '../api/news.js';

const NOW = Date.parse('2026-11-14T12:00:00Z');
const day = n => new Date(NOW - n * 864e5).toUTCString();

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Feed</title>
<item><title><![CDATA[Heatwave grips southern Europe &amp; North Africa]]></title><link>https://example.org/a?utm=1</link><pubDate>${day(1)}</pubDate>
<description><![CDATA[<p>Temperatures passed 44&deg;C in Spain.</p><p>The post Heatwave grips appeared first on Example.</p>]]></description>
<enclosure url="https://img.example.org/a.jpg" type="image/jpeg" /></item>
<item><title>Old story</title><link>https://example.org/old</link><pubDate>${day(90)}</pubDate><description>old</description></item>
<item><title>No date story</title><link>https://example.org/nodate</link><description>no date</description></item>
<item><title>Future story</title><link>https://example.org/future</link><pubDate>${new Date(NOW + 5 * 864e5).toUTCString()}</pubDate></item>
<item><title>HTTP image</title><link>https://example.org/b</link><pubDate>${day(2)}</pubDate><media:content url="http://img.example.org/b.jpg" medium="image"/><locations><![CDATA[Gabon, Congo]]></locations></item>
<item><title>Not a web link</title><link>javascript:alert(1)</link><pubDate>${day(1)}</pubDate></item>
</channel></rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Solar power &lt;b&gt;record&lt;/b&gt; in Chile</title>
<link rel="alternate" href="https://atom.example.org/solar"/><link rel="enclosure" href="https://atom.example.org/x.mp3"/>
<updated>2026-11-12T08:00:00Z</updated><summary>Researchers report a new record.</summary></entry></feed>`;

const UNEP = `<?xml version="1.0"?><response><item key="0"><title>Earth has two football pitches of land for every human</title>
<path>http://www.unep.org/news-and-stories/story/earth-has-two-football-pitches</path>
<created><time datetime="2026-11-10T16:30:13+03:00">2026-11-10 16:30:13</time></created>
<field_synopsis>Much of it is ailing, and agriculture is a leading cause of land degradation.</field_synopsis>
<field_article_billboard_image>https://cdn.unenvironment.org/2026-11/pitch.jpg</field_article_billboard_image></item></response>`;

const source = { id: 'test', name: 'Test', kind: 'journalism', lang: 'en' };

test('Noticias: lectura de RSS, Atom y del formato de UNEP', () => {
  const rss = parseFeed(RSS);
  assert.equal(rss.length, 6);
  assert.equal(rss[0].title, 'Heatwave grips southern Europe & North Africa');
  assert.equal(rss[0].image, 'https://img.example.org/a.jpg');
  const atom = parseFeed(ATOM)[0];
  assert.equal(atom.link, 'https://atom.example.org/solar');
  assert.equal(atom.title, 'Solar power record in Chile');
  assert.equal(atom.date, '2026-11-12T08:00:00Z');
  const unep = parseFeed(UNEP)[0];
  assert.equal(unep.link, 'http://www.unep.org/news-and-stories/story/earth-has-two-football-pitches');
  assert.equal(unep.date, '2026-11-10T16:30:13+03:00');
  assert.equal(unep.image, 'https://cdn.unenvironment.org/2026-11/pitch.jpg');
  assert.match(htmlToText(unep.summaryHtml), /agriculture is a leading cause/);
  assert.equal(decodeEntities('&#8220;A&#x201D; &amp; &deg;'), '“A” & °');
});

test('Noticias: sin fecha válida, antiguas, futuras o sin enlace web no se muestran', () => {
  const { items, stats } = normalizeFeed(RSS, source, { now: NOW });
  assert.deepEqual(items.map(item => item.title), ['Heatwave grips southern Europe & North Africa', 'HTTP image']);
  assert.equal(stats.tooOld, 1);
  assert.equal(stats.noDate, 2); // no date + future date
  assert.equal(stats.invalid, 1);
  const [first, second] = items;
  assert.equal(first.publishedAt, new Date(Date.parse(day(1))).toISOString());
  assert.equal(first.summary, 'Temperatures passed 44°C in Spain.'); // WordPress footer removed
  assert.equal(first.category, 'extreme-temperatures');
  assert.deepEqual(first.places, { basis: 'mentioned', names: [{ es: 'Europa', en: 'Europe' }, { es: 'África', en: 'Africa' }] });
  assert.equal(second.image, null); // HTTP image would be mixed content
  assert.deepEqual(second.places, { basis: 'source', names: [{ es: 'Gabon', en: 'Gabon' }, { es: 'Congo', en: 'Congo' }] });
  const unep = normalizeFeed(UNEP, { ...source, id: 'unep' }, { now: NOW }).items[0];
  assert.equal(unep.link, 'https://www.unep.org/news-and-stories/story/earth-has-two-football-pitches');
});

test('Noticias: se leen las fechas RSS con el mes abreviado en español (Mongabay Latam)', () => {
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  months.forEach((month, index) => {
    const xml = `<rss version="2.0"><channel><item><title>Noticia</title><link>https://es.mongabay.com/nota/</link><pubDate>24 ${month} 2026 18:11:16 +0000</pubDate></item></channel></rss>`;
    const { items, stats } = normalizeFeed(xml, { ...source, lang: 'es' }, { now: Date.UTC(2026, index, 25) });
    assert.equal(stats.noDate, 0, month);
    assert.equal(items[0].publishedAt, new Date(Date.UTC(2026, index, 24, 18, 11, 16)).toISOString());
  });
});

test('Noticias: el tema describe el asunto, no una causa', () => {
  assert.equal(categorize('Wildfires burn across Canada'), 'wildfires');
  assert.equal(categorize('Hurricane Melissa makes landfall'), 'weather');
  assert.equal(categorize('Ola de calor en Colombia'), 'extreme-temperatures');
  assert.equal(categorize('Deforestación en la Amazonía cae un 30 %'), 'deforestation');
  assert.equal(categorize('New offshore wind farm approved'), 'renewables');
  assert.equal(categorize('Global emissions hit new high'), 'climate-change');
  assert.equal(categorize('Scientists map the deep seafloor', ''), 'research');
  assert.equal(categorize('A quiet week', 'nothing to see'), 'other');
  // "seashell" does not match "sea"; "tala" not inside "Catalan"
  assert.equal(categorize('Catalan cuisine'), 'other');
  assert.deepEqual(placesMentioned('U.S. agency warns'), [{ es: 'Estados Unidos', en: 'United States' }]);
  assert.deepEqual(placesMentioned('Use less water'), []);
});

test('Noticias: resumen corto, mezcla sin duplicados y más reciente primero', () => {
  const long = `<p>${'palabra '.repeat(80)}</p>`;
  const text = excerpt(long);
  assert.ok(text.length <= NEWS_LIMITS.summaryChars + 1 && text.endsWith('…'));
  const a = { id: 'a', title: 'Same', link: 'https://x.org/1', publishedAt: '2026-11-10T00:00:00.000Z' };
  const b = { id: 'b', title: 'same', link: 'https://y.org/2', publishedAt: '2026-11-11T00:00:00.000Z' };
  const c = { id: 'c', title: 'Other', link: 'http://x.org/1/', publishedAt: '2026-11-12T00:00:00.000Z' };
  const d = { id: 'd', title: 'Fresh', link: 'https://z.org/3', publishedAt: '2026-11-13T00:00:00.000Z' };
  assert.deepEqual(mergeItems([[a, c], [b, d]]).map(item => item.id), ['d', 'c', 'b']);
});

test('Noticias: una fuente que falla o no responde no detiene a las demás', async () => {
  const sources = [
    { ...source, id: 'ok', url: 'https://ok.test/feed' },
    { ...source, id: 'down', url: 'https://down.test/feed' },
    { ...source, id: 'slow', url: 'https://slow.test/feed' },
    { ...source, id: 'html', url: 'https://html.test/feed' }
  ];
  const fetchImpl = async (url, { signal }) => {
    if (url.includes('down')) return { ok: false, status: 503, text: async () => '' };
    if (url.includes('html')) return { ok: true, status: 200, text: async () => '<html><body>Not a feed</body></html>' };
    if (url.includes('slow')) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    return { ok: true, status: 200, text: async () => RSS };
  };
  const result = await aggregateNews({ fetchImpl, sources, now: NOW, timeoutMs: 50 });
  assert.deepEqual(result.sources.map(s => s.status), ['ok', 'error', 'error', 'error']);
  assert.equal(result.sources[1].error, 'HTTP 503');
  assert.match(result.sources[2].error, /sin respuesta/);
  assert.match(result.sources[3].error, /no es un canal/);
  assert.equal(result.items.length, 2);
  assert.equal(result.version, 1);
  assert.equal(result.maxAgeDays, 45);
});

test('Noticias: la función de Vercel guarda en la CDN y no guarda los fallos totales', async () => {
  const realFetch = globalThis.fetch;
  const run = async fetchImpl => {
    globalThis.fetch = fetchImpl;
    const headers = {}; let body = '';
    const res = { statusCode: 0, setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, end: chunk => { body = chunk ?? ''; } };
    await handler({ method: 'GET' }, res);
    return { status: res.statusCode, headers, json: body ? JSON.parse(body) : null };
  };
  try {
    const all = await run(async () => ({ ok: true, status: 200, text: async () => RSS.replaceAll(day(1), new Date().toUTCString()).replaceAll(day(2), new Date().toUTCString()) }));
    assert.equal(all.status, 200);
    assert.match(all.headers['cache-control'], /s-maxage=1800/);
    assert.equal(all.json.sources.length, NEWS_SOURCES.length);
    let n = 0;
    const partial = await run(async () => (n++ % 2 ? { ok: false, status: 500, text: async () => '' } : { ok: true, status: 200, text: async () => RSS }));
    assert.equal(partial.status, 200);
    assert.match(partial.headers['cache-control'], /s-maxage=600/);
    const none = await run(async () => { throw new Error('offline'); });
    assert.equal(none.status, 502);
    assert.equal(none.headers['cache-control'], 'no-store');
    assert.equal(none.json.items.length, 0); // nothing invented
    const post = await run(async () => ({}));
    assert.ok(post.status === 200 || post.status === 502);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('Noticias: caché del navegador y actualización como mucho cada 10 minutos', async () => {
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(readNewsCache(storage), null);
  const data = { version: 1, generatedAt: '2026-11-14T11:00:00Z', sources: [], items: [] };
  writeNewsCache(data, { storage, now: NOW });
  const cached = readNewsCache(storage);
  assert.equal(cached.savedAt, NOW);
  assert.equal(isStale(cached, NOW + 60e3), false);
  assert.equal(isStale(cached, NOW + NEWS_TTL_MS + 1), true);
  store.set('geoclimate:news:v1', '{broken');
  assert.equal(readNewsCache(storage), null);
  const urls = [];
  const fetchImpl = async url => { urls.push(url); return { ok: true, status: 200, json: async () => data }; };
  await fetchNews({ fetchImpl, now: NOW });
  await fetchNews({ force: true, fetchImpl, now: NOW });
  await fetchNews({ force: true, fetchImpl, now: NOW + 5 * 60e3 });
  await fetchNews({ force: true, fetchImpl, now: NOW + 11 * 60e3 });
  assert.equal(urls[0], '/api/news');
  assert.equal(urls[1], urls[2]);       // same 10-minute window → CDN copy
  assert.notEqual(urls[2], urls[3]);
  await assert.rejects(fetchNews({ fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) }), /HTTP 500/);
});
