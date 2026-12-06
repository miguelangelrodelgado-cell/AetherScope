// Plain-language description of where the data on screen came from (es, en).
import { activeLocale, intlLocale } from '../../i18n/core.js';

const day = (iso, locale) => new Date(iso).toLocaleDateString(intlLocale(locale), { day: 'numeric', month: 'short', year: 'numeric' });
const range = (r, locale, and) => (!r ? '' : day(r.first, locale) === day(r.last, locale) ? day(r.first, locale) : `${day(r.first, locale)} ${and} ${day(r.last, locale)}`);

const TEXT = {
  es: {
    years: n => `${n} ${n === 1 ? 'año' : 'años'}`,
    and: 'y',
    static: (n, v, d, b) => `${n} del conjunto precalculado de AetherScope (versión ${v}, generado el ${d} con los mismos cálculos a partir de NASA THREDDS)${b ? `; ${b} ya estaban guardados en este navegador` : ''}.`,
    now: n => `${n} descargados ahora de NASA THREDDS.`,
    viaServer: n => `De ellos, ${n} los leyó de NASA el servidor de AetherScope (mismas solicitudes y cálculos; solo se transmite el resumen anual).`,
    earlier: (n, d) => `${n} descargados de NASA THREDDS el ${d} y guardados en este navegador.`,
    unknown: n => `${n} guardados en este navegador por una versión anterior de AetherScope (fecha de descarga no registrada).`,
    badges: { live: 'Descargado ahora de NASA', mixed: 'Datos guardados y descargados ahora', static: 'Conjunto precalculado', stored: 'Datos guardados en este navegador' }
  },
  en: {
    years: n => `${n} ${n === 1 ? 'year' : 'years'}`,
    and: 'and',
    static: (n, v, d, b) => `${n} from the AetherScope precomputed dataset (version ${v}, generated on ${d} with the same calculations from NASA THREDDS)${b ? `; ${b} were already stored in this browser` : ''}.`,
    now: n => `${n} downloaded just now from NASA THREDDS.`,
    viaServer: n => `Of those, ${n} were read from NASA by the AetherScope server (same requests and calculations; only the annual summary is transferred).`,
    earlier: (n, d) => `${n} downloaded from NASA THREDDS on ${d} and stored in this browser.`,
    unknown: n => `${n} stored in this browser by an earlier version of AetherScope (download date not recorded).`,
    badges: { live: 'Downloaded just now from NASA', mixed: 'Stored and newly downloaded data', static: 'Precomputed dataset', stored: 'Data stored in this browser' }
  }
};

/** Sentences for the "Datos utilizados" block. */
export function describeOrigins(o, locale = activeLocale()) {
  if (!o) return [];
  const T = TEXT[locale] ?? TEXT.es;
  const out = [];
  if (o.staticCount) out.push(T.static(T.years(o.staticCount), o.staticVersions.join(', '), range(o.staticGenerated, locale, T.and), o.staticFromBrowser));
  if (o.threddsNow) out.push(T.now(T.years(o.threddsNow)));
  if (o.threddsViaServer) out.push(T.viaServer(T.years(o.threddsViaServer)));
  if (o.threddsEarlier) out.push(T.earlier(T.years(o.threddsEarlier), range(o.threddsEarlierDates, locale, T.and)));
  if (o.unknown) out.push(T.unknown(T.years(o.unknown)));
  return out;
}

/** One short label for the summary header. */
export function originBadge(o, locale = activeLocale()) {
  if (!o || !o.total) return null;
  const B = (TEXT[locale] ?? TEXT.es).badges;
  const kind = o.threddsNow === o.total ? 'live' : o.threddsNow ? 'mixed' : o.staticCount === o.total ? 'static' : 'stored';
  return { kind, text: B[kind] };
}
