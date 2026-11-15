// Small, tolerant reader for RSS 2.0, Atom and UNEP's XML list. No
// dependencies: it only extracts the few fields AetherScope shows.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', deg: '°', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', ccedil: 'ç', iexcl: '¡', iquest: '¿' };

export function decodeEntities(text = '') {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) && value > 0 && value < 0x110000 ? String.fromCodePoint(value) : '';
    }
    return NAMED[code] ?? NAMED[code.toLowerCase()] ?? match;
  });
}

const unwrapCdata = text => String(text).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const escapeName = name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Raw inner content of the first matching element (CDATA unwrapped), or ''. */
export function tagContent(block, names) {
  for (const name of [].concat(names)) {
    const match = block.match(new RegExp(`<${escapeName(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeName(name)}>`, 'i'));
    if (match) return unwrapCdata(match[1]).trim();
  }
  return '';
}

/** Attribute of the first matching (possibly self-closing) element, or ''. */
export function tagAttribute(block, name, attribute, filter = () => true) {
  const re = new RegExp(`<${escapeName(name)}(\\s[^>]*?)/?>`, 'gi');
  let match;
  while ((match = re.exec(block))) {
    const attrs = match[1];
    const value = attrs.match(new RegExp(`\\s${escapeName(attribute)}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1];
    if (value && filter(attrs)) return decodeEntities(value.trim());
  }
  return '';
}

/** HTML → plain text. */
export function htmlToText(html = '') {
  const decoded = decodeEntities(unwrapCdata(html));
  return decodeEntities(decoded
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function firstImageInHtml(html = '') {
  const decoded = decodeEntities(unwrapCdata(html));
  return decoded.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
}

function dateOf(block) {
  // UNEP: <created><time datetime="2026-07-01T16:30:13+03:00">…</time></created>
  const created = tagContent(block, 'created');
  const timeAttr = created && tagAttribute(created, 'time', 'datetime');
  return timeAttr || tagContent(block, ['pubDate', 'dc:date', 'published', 'updated', 'created']);
}

/**
 * Raw entries of a feed: { title, link, date, summaryHtml, image, locations }.
 * Values are as published; validation happens in normalize.js.
 */
export function parseFeed(xml = '') {
  const text = String(xml);
  const blocks = [...text.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map(match => match[2]);
  return blocks.map(block => {
    const atomLink = tagAttribute(block, 'link', 'href', attrs => !/rel\s*=\s*["'](?!alternate)/i.test(attrs));
    const link = decodeEntities(tagContent(block, 'link')) || atomLink || decodeEntities(tagContent(block, ['path', 'guid']));
    const summaryHtml = tagContent(block, ['description', 'summary', 'field_synopsis', 'content:encoded', 'content']);
    const image = tagAttribute(block, 'media:content', 'url', attrs => !/medium\s*=\s*["'](?!image)/i.test(attrs))
      || tagAttribute(block, 'media:thumbnail', 'url')
      || tagAttribute(block, 'enclosure', 'url', attrs => /type\s*=\s*["']image\//i.test(attrs))
      || decodeEntities(tagContent(block, 'field_article_billboard_image'))
      || firstImageInHtml(tagContent(block, ['content:encoded', 'description', 'content']));
    return {
      title: htmlToText(tagContent(block, 'title')),
      link: link.trim(),
      date: dateOf(block),
      summaryHtml,
      image: image.trim(),
      locations: htmlToText(tagContent(block, 'locations'))
    };
  });
}
