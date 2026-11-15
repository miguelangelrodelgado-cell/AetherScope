// Small, dependency-free helpers for axis scales. They never alter data values;
// they only decide where ticks go.

export function niceStep(span, targetTicks = 5) {
  const raw = span / Math.max(1, targetTicks);
  const magnitude = 10 ** Math.floor(Math.log10(raw || 1));
  const normalized = raw / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function niceDomain(values, { zero = false, padding = 0.08, minSpan = 1, ticks = 5 } = {}) {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return { min: 0, max: 1, ticks: [0, 1], decimals: 0 };
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (zero) min = Math.min(0, min);
  const span = Math.max(max - min, minSpan);
  if (!zero) min -= span * padding / 2;
  max += span * padding;
  if (max - min < minSpan) { const mid = (max + min) / 2; min = mid - minSpan / 2; max = mid + minSpan / 2; }
  const step = niceStep(max - min, ticks);
  const niceMin = zero ? Math.min(0, Math.floor(min / step) * step) : Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const tickValues = [];
  for (let value = niceMin; value <= niceMax + step / 2; value += step) tickValues.push(Number(value.toFixed(10)));
  const decimals = Number.isInteger(step) ? 0 : Number.isInteger(step * 10) ? 1 : 2;
  return { min: niceMin, max: niceMax, ticks: tickValues, decimals };
}

/** Evenly spaced label indexes, always including the first and last. */
export function labelIndexes(count, maxLabels) {
  if (count <= 0) return [];
  if (count <= maxLabels) return Array.from({ length: count }, (_, index) => index);
  const step = (count - 1) / (maxLabels - 1);
  return [...new Set(Array.from({ length: maxLabels }, (_, index) => Math.round(index * step)))];
}

// Number formatting follows the interface language (es-CO: 1.234,5 · en-US:
// 1,234.5); set by the i18n provider. Values are never changed, only written.
let numberLocale = 'es-CO';
export const setNumberLocale = locale => { numberLocale = locale; };
// One Intl.NumberFormat per locale and number of decimals (same output as
// toLocaleString, without creating a formatter on every call).
const formatters = new Map();
function numberFormatter(digits) {
  const key = `${numberLocale}|${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(key, formatter);
  }
  return formatter;
}
export const formatNumber = (value, digits = 1) =>
  Number.isFinite(value) ? numberFormatter(digits).format(value) : '—';
