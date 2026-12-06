// Server side of GET /api/nex-annual (Vercel Function api/nex-annual.js and the
// `npm run dev` middleware in vite.config.js).
//
// It runs, on the server, exactly the same code the browser runs
// (getNexGddpGlobalYear): same NASA THREDDS catalog, same OPeNDAP strided
// subset with NCSS as fallback, same K → °C conversion and the same annual
// summaries. It is not another data provider: it reads NASA and returns only
// the small annual summary (~15–30 kB of JSON instead of ~0.8 MB of daily
// values per year), which matters on phones and slow connections.
//
// Nothing is written to disk (Vercel's file system is ephemeral). A
// successful response is cached by Vercel's CDN: the published v2.0 files do
// not change, so later visitors get the same year without contacting NASA.
// Errors are never cached, and nothing is filled in when NASA fails.
import { getNexGddpGlobalYear, GLOBAL_STRIDES, GLOBAL_VARIABLES } from './nexGddpGlobal.js';
import { DATA_START_YEAR, DATA_END_YEAR, VALID_SCENARIO_IDS, experimentForYear } from './nexGddp.js';
import { isConnectivityError, resetThreddsBreaker } from './threddsRequest.js';
import { annualFieldProblem } from './annualFieldValidation.js';

export const NEX_ANNUAL_SCHEMA = 1;
// Seconds. Below the function limit set in vercel.json (60 s), so the
// function always answers (with an error) instead of being cut off.
const TIME_BUDGET_MS = 52000;
const CACHE_OK = 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800';
const CACHE_NOT_FOUND = 'public, max-age=0, s-maxage=3600';

/** Validated parameters, or { error } with a message for HTTP 400. */
export function parseNexAnnualQuery(query) {
  const get = name => (typeof query.get === 'function' ? query.get(name) : query[name]);
  const variable = String(get('variable') ?? 'tasmax');
  const year = Number(get('year'));
  const scenario = String(get('scenario') ?? '');
  const stride = Number(get('stride') ?? 40);
  if (!GLOBAL_VARIABLES.includes(variable)) return { error: `variable no válida: ${variable}` };
  if (!Number.isInteger(year) || year < DATA_START_YEAR || year > DATA_END_YEAR) return { error: `año fuera de ${DATA_START_YEAR}–${DATA_END_YEAR}` };
  if (!VALID_SCENARIO_IDS.includes(scenario)) return { error: 'escenario no válido (ssp245 o ssp585)' };
  if (!(stride in GLOBAL_STRIDES)) return { error: 'muestreo no válido (40 o 20)' };
  return { variable, year, scenario, stride };
}

/**
 * Answer for one request: { status, headers, body }. `fetchYear` can be
 * replaced in tests; by default it is getNexGddpGlobalYear.
 */
export async function nexAnnualResponse(query, { fetchYear = getNexGddpGlobalYear, budgetMs = TIME_BUDGET_MS } = {}) {
  const json = (status, body, cache = 'no-store') => ({
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
    body: JSON.stringify({ schema: NEX_ANNUAL_SCHEMA, ...body })
  });
  const params = parseNexAnnualQuery(query);
  if (params.error) return json(400, { error: params.error, kind: 'bad-request' });
  const { variable, year, scenario, stride } = params;

  // Each request decides by itself whether NASA answers: a previous failure
  // in the same server instance must not block it.
  resetThreddsBreaker();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  try {
    const record = await fetchYear({ variable, year, scenario, stride, signal: controller.signal });
    const problem = annualFieldProblem(record, { variable, year, scenario, stride });
    if (problem) return json(502, { error: `NASA THREDDS devolvió datos incompletos o dañados para ${variable} ${year}: ${problem}.`, kind: 'invalid' });
    return json(200, {
      record: { ...record, scenario, experiment: experimentForYear(year, scenario) },
      fetchedAt: new Date().toISOString(),
      via: 'server'
    }, CACHE_OK);
  } catch (error) {
    if (controller.signal.aborted || error.name === 'AbortError') {
      return json(504, { error: `NASA THREDDS no respondió en ${Math.round(budgetMs / 1000)} s para ${variable} ${year}. Esto no significa que NASA no tenga datos.`, kind: 'timeout' });
    }
    if (isConnectivityError(error)) return json(504, { error: error.message, kind: 'unreachable' });
    if (/no encontró/.test(error.message)) return json(404, { error: error.message, kind: 'not-found' }, CACHE_NOT_FOUND);
    return json(502, { error: String(error.message || error), kind: error.kind || 'server' });
  } finally {
    clearTimeout(timer);
  }
}
