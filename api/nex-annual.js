// Vercel Function: GET /api/nex-annual?variable=tasmax&year=1981&scenario=ssp245&stride=40
// Reads one year of NASA NEX-GDDP-CMIP6 from NASA THREDDS on the server with
// the app's own code and returns its annual summary (src/services/nexAnnualServer.js).
// Time limit (60 s) is set in vercel.json. No keys, no disk writes; successful
// answers are cached by Vercel's CDN.
import { nexAnnualResponse } from '../src/services/nexAnnualServer.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end();
    return;
  }
  const query = req.query ?? Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
  const { status, headers, body } = await nexAnnualResponse(query);
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.end(req.method === 'HEAD' ? undefined : body);
}
