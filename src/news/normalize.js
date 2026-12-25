import { htmlToText, parseFeed } from './feedParser.js';
import { categorize, placesMentioned } from './classify.js';

export const NEWS_LIMITS = {
  maxAgeDays: 45,        // older items are not shown as news
  perSource: 12,         // newest items kept per source
  total: 60,             // items sent to the browser
  summaryChars: 240      // short excerpt; the full text stays on the publisher's site
};

const BOILERPLATE = [
  /The post .* appeared first on .*\.?$/i,
  /Continue reading .*$/i,
  /\[…\]|\[\.\.\.\]/g,
  /Read more\.?$/i,
  /Leer más\.?$/i
];

export function excerpt(html, max = NEWS_LIMITS.summaryChars) {
  let text = htmlToText(html);
  for (const re of BOILERPLATE) text = text.replace(re, '').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,;:.–-]+$/, '')}…`;
}

// Mongabay Latam writes «24 Dic 2026»: Date.parse only knows English months.
// The other Spanish abbreviations are the same in both languages.
const SPANISH_MONTHS = { ene: 'Jan', abr: 'Apr', ago: 'Aug', dic: 'Dec' };
const parseDate = value => Date.parse(String(value ?? '').replace(/\b(ene|abr|ago|dic)\b/i, month => SPANISH_MONTHS[month.toLowerCase()]));

const isHttp = value => /^https?:\/\//i.test(value || '');

function cleanLink(link) {
  if (!isHttp(link)) return '';
  // Same page on HTTPS where the site redirects to it.
  return link.replace(/^http:\/\/(www\.)?unep\.org/i, 'https://www.unep.org');
}

/** Only HTTPS images (an HTTP image would be blocked as mixed content). */
function cleanImage(url) {
  return /^https:\/\//i.test(url || '') && !/\.(svg)(\?|$)/i.test(url) ? url : null;
}

/**
 * Validated items of one source. Items without a valid publication date are
 * dropped (their recency cannot be shown honestly), as are items older than
 * maxAgeDays or dated in the future.
 */
export function normalizeFeed(xml, source, { now = Date.now(), limits = NEWS_LIMITS } = {}) {
  const raw = parseFeed(xml);
  const stats = { found: raw.length, noDate: 0, tooOld: 0, invalid: 0 };
  const items = [];
  for (const entry of raw) {
    const link = cleanLink(entry.link);
    if (!entry.title || !link) { stats.invalid += 1; continue; }
    const time = parseDate(entry.date);
    if (!Number.isFinite(time) || time > now + 36e5 * 24) { stats.noDate += 1; continue; }
    if (now - time > limits.maxAgeDays * 864e5) { stats.tooOld += 1; continue; }
    const summary = excerpt(entry.summaryHtml, limits.summaryChars);
    const sourcePlaces = entry.locations ? entry.locations.split(/\s*,\s*/).filter(Boolean).slice(0, 2) : [];
    items.push({
      id: `${source.id}:${link.replace(/[?#].*$/, '').replace(/\/$/, '')}`,
      title: entry.title,
      link,
      sourceId: source.id,
      publishedAt: new Date(time).toISOString(),
      summary,
      image: cleanImage(entry.image),
      lang: source.lang,
      kind: source.kind,
      category: categorize(entry.title, summary),
      places: sourcePlaces.length
        ? { basis: 'source', names: sourcePlaces.map(name => ({ es: name, en: name })) }
        : (() => { const names = placesMentioned(entry.title, summary); return names.length ? { basis: 'mentioned', names } : null; })()
    });
  }
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { items: items.slice(0, limits.perSource), stats };
}

/** Newest first, without the same article twice (same link or same headline). */
export function mergeItems(lists, limits = NEWS_LIMITS) {
  const seen = new Set();
  const merged = [];
  for (const item of lists.flat().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))) {
    const keys = [item.link.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, ''), item.title.toLowerCase().replace(/\s+/g, ' ')];
    if (keys.some(key => seen.has(key))) continue;
    keys.forEach(key => seen.add(key));
    merged.push(item);
  }
  return merged.slice(0, limits.total);
}
