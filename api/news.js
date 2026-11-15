// Vercel Function: GET /api/news
// Reads the public feeds listed in src/news/sources.js on the server (most
// publishers do not allow cross-origin requests from browsers) and returns
// normalised JSON. No API keys are needed.
//
// Caching: Vercel's CDN keeps the response for 30 minutes and may serve it
// for up to 6 more hours while it refreshes in the background, so the feeds
// are read at most a few times per hour whatever the number of visitors.
// When a source fails the response is kept for 10 minutes only; when all
// fail it is not cached.
import { aggregateNews } from '../src/news/aggregate.js';

// Time limit (15 s) is set in vercel.json; each feed has its own 7 s limit.

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end();
    return;
  }
  let body;
  try {
    body = await aggregateNews();
  } catch (error) {
    body = { version: 1, generatedAt: new Date().toISOString(), sources: [], items: [], error: String(error.message || error) };
  }
  const ok = body.sources.filter(source => source.status === 'ok').length;
  const allFailed = ok === 0;
  res.statusCode = allFailed ? 502 : 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', allFailed
    ? 'no-store'
    : ok < body.sources.length
      ? 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600'
      : 'public, max-age=0, s-maxage=1800, stale-while-revalidate=21600');
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
}
