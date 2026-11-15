// One drawing per evaluation category, shared by the 3D globe, the 2D map,
// the legend and the point card, so colours and symbols are identical in
// every view. Shape carries the meaning as well as colour:
//   high          red circle, hazard triangle with "!"
//   attention     orange circle, "!"
//   none          blue circle, "−"
//   insufficient  dashed grey ring, slash (no fill: no result)

const SYMBOLS = {
  high: '<circle cx="10" cy="10" r="9" class="cs-fill"/><path d="M10 4.6 15.2 14H4.8Z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><rect x="9.3" y="7.6" width="1.4" height="3.6" rx=".7" fill="#fff"/><circle cx="10" cy="12.6" r=".8" fill="#fff"/>',
  attention: '<circle cx="10" cy="10" r="9" class="cs-fill"/><rect x="8.9" y="4.6" width="2.2" height="7" rx="1.1" fill="#111"/><circle cx="10" cy="14.4" r="1.25" fill="#111"/>',
  none: '<circle cx="10" cy="10" r="9" class="cs-fill"/><rect x="5.6" y="9" width="8.8" height="2" rx="1" fill="#fff"/>',
  insufficient: '<circle cx="10" cy="10" r="8.2" fill="rgba(0,0,0,.45)" stroke="#9aa39f" stroke-width="1.6" stroke-dasharray="2.6 2.2"/><path d="M6.6 13.4 13.4 6.6" stroke="#9aa39f" stroke-width="1.6" stroke-linecap="round"/>'
};

export const CATEGORY_COLORS = {
  high: '#ff3b3b',      // same red as the most severe level elsewhere in the app
  attention: '#ff8a2a', // orange
  none: '#3d8bff',      // blue
  insufficient: '#9aa39f'
};

export function symbolSvg(category) {
  return `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" style="--cs:${CATEGORY_COLORS[category]}">${SYMBOLS[category] ?? SYMBOLS.insufficient}</svg>`;
}

// Marker icons as images (one data-URI per category, rasterised once by the
// browser and shared by every marker) instead of an inline SVG tree in each
// of the hundreds of markers. The soft shadow is part of the image: a CSS
// drop-shadow filter on every marker was repainted whenever the markers
// moved with the camera.
function iconDataUri(category) {
  const color = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.insufficient;
  const body = (SYMBOLS[category] ?? SYMBOLS.insufficient)
    .replace('class="cs-fill"', `fill="${color}" stroke="rgba(0,0,0,.55)" stroke-width="1"`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 26 26"><defs><filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#000" flood-opacity=".7"/></filter></defs><g filter="url(#s)">${body}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

let iconStylesReady = false;
function ensureIconStyles() {
  if (iconStylesReady || typeof document === 'undefined') return;
  iconStylesReady = true;
  const style = document.createElement('style');
  style.dataset.geoclimate = 'marker-icons';
  style.textContent = Object.keys(SYMBOLS).map(category => `.geo-mark-${category} .geo-mark-icon{background-image:${iconDataUri(category)}}`).join('\n');
  document.head.appendChild(style);
}

/**
 * DOM button for one point. Used as an HTML element on the globe and as a
 * MapLibre marker on the map. Two DOM nodes per marker (button + icon).
 */
export function classMarkerElement({ category, label, onSelect, selected = false, lat, lon }) {
  ensureIconStyles();
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `geo-mark geo-mark-${category}${selected ? ' is-selected' : ''}`;
  element.setAttribute('aria-label', label);
  element.title = label;
  const icon = document.createElement('span');
  icon.className = 'geo-mark-icon';
  icon.setAttribute('aria-hidden', 'true');
  element.appendChild(icon);
  // Exact coordinates of the sampled cell (the label rounds them).
  if (Number.isFinite(lat)) element.dataset.lat = String(lat);
  if (Number.isFinite(lon)) element.dataset.lon = String(lon);
  element.addEventListener('click', event => { event.stopPropagation(); onSelect?.(); });
  element.style.pointerEvents = 'auto';
  return element;
}
