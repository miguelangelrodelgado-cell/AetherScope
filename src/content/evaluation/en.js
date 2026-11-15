// Plain-language explanation of an evaluated point, in English.
// Same structure and rules as es.js: it only words the numbers computed by
// src/science/changeEvaluation.js and adds no thresholds or impacts.
import { formatNumber } from '../../components/charts/scale.js';

const signed = (value, digits) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}`;
const UNITS = { '°C': '°C', 'mm/año': 'mm/yr' };

export const CATEGORY_TEXT = {
  high: {
    label: 'High-risk signal',
    legend: 'The change is at least twice the usual year-to-year variability (the indicator’s high-risk criterion).'
  },
  attention: {
    label: 'Watch signal',
    legend: 'The change exceeds the usual year-to-year variability (1× or more) but does not reach the high-risk criterion.'
  },
  none: {
    label: 'No relevant signal detected',
    legend: 'The change does not meet the defined criteria. This does not mean there is no climate risk.'
  },
  insufficient: {
    label: 'Insufficient evidence',
    legend: 'Too few years with complete data, or variability cannot be measured: the point is not classified.'
  }
};

export const LEGEND_TITLE = 'What does each point mean?';

export const PROJECTION_NOTE = 'This is the output of a climate simulation, not a weather forecast.';

export function explainPoint(point, indicator, { reference, decade }) {
  const d = indicator.digits;
  const unit = UNITS[indicator.unit] ?? indicator.unit;
  const isTemp = indicator.id === 'tx';
  const out = { change: null, signal: null, meaning: null };

  if (Number.isFinite(point.delta)) {
    const amount = `${formatNumber(Math.abs(point.delta), d)} ${unit}`;
    const more = point.delta >= 0;
    const percent = point.percent != null ? ` (${signed(point.percent, 0)}%)` : '';
    out.change = isTemp
      ? `The model simulates a mean daily maximum temperature of ${formatNumber(point.evaluatedMean, d)} °C in ${decade}, compared with ${formatNumber(point.referenceMean, d)} °C in ${reference}: ${amount} ${more ? 'warmer' : 'cooler'}.`
      : `The model simulates ${formatNumber(point.evaluatedMean, d)} mm of precipitation per year in ${decade}, compared with ${formatNumber(point.referenceMean, d)} mm in ${reference}: ${amount} ${more ? 'more' : 'less'}${percent}.`;
  }

  if (point.category === 'insufficient') {
    out.signal = `The change cannot be compared with historical variability: ${point.reasons.map(translateReason).join('; ')}.`;
    out.meaning = 'Without a reliable baseline no classification is assigned. Any difference shown is for information only.';
    return out;
  }

  const times = formatNumber(Math.abs(point.snr), 1);
  const noise = `${formatNumber(point.noise, d)} ${unit}`;
  const { attention, high } = indicator.criteria;
  out.signal = `In ${reference}, the value varied from year to year by about ±${noise} (standard deviation, trend removed). The change amounts to ${times} times that variability: `
    + (point.category === 'high'
      ? `it exceeds both the watch criterion (${attention}) and the high-risk criterion (${high}).`
      : point.category === 'attention'
        ? `it exceeds the watch criterion (${attention}) but not the high-risk criterion (${high}).`
        : point.opposite
          ? 'it is a clear change, but towards lower values, and this criterion only assesses increases in maximum temperature.'
          : `it does not exceed the watch criterion (${attention}).`);

  if (point.category === 'high') {
    out.meaning = isTemp
      ? 'With an increase of this size, a typical year in this period would be highly unusual in the baseline climate. Higher maximum temperatures can increase heat stress on people, crops and ecosystems; actual risk also depends on local exposure and vulnerability, which this assessment does not measure.'
      : point.delta < 0
        ? 'A decrease of this size would make a typical year highly unusual in the baseline climate. It could mean less available water and more frequent dry years; actual risk also depends on water use and local vulnerability.'
        : 'An increase of this size would make a typical year highly unusual in the baseline climate. It could mean changes in water availability or water surpluses; annual totals alone do not show heavy rainfall or flooding.';
  } else if (point.category === 'attention') {
    out.meaning = isTemp
      ? 'The simulated warming is already larger than the usual year-to-year variations, so its evolution over the following decades is worth watching.'
      : `The change in annual precipitation (${point.delta < 0 ? 'less' : 'more'} water) is already larger than the usual year-to-year variations, so its evolution is worth watching.`;
  } else {
    out.meaning = point.opposite
      ? 'The period is cooler than the baseline. It is not flagged as a risk signal because the criterion assesses warming.'
      : 'In this period the simulated change stays within the usual year-to-year variations. This does not mean there is no climate risk: other indicators, other models or daily extremes may show changes.';
  }
  return out;
}

// Reasons are produced in Spanish by the science module; worded here.
function translateReason(reason) {
  let m = reason.match(/^solo (\d+) de (\d+) años de referencia con datos completos \(mínimo (\d+)\)$/);
  if (m) return `only ${m[1]} of ${m[2]} baseline years have complete data (minimum ${m[3]})`;
  m = reason.match(/^solo (\d+) de (\d+) años evaluados con datos completos \(mínimo (\d+)\)$/);
  if (m) return `only ${m[1]} of ${m[2]} assessed years have complete data (minimum ${m[3]})`;
  if (/no varía de un año a otro/.test(reason)) return 'the baseline does not vary from year to year, so its variability cannot be measured';
  return reason;
}
export { translateReason };

export function limitationsFor({ decade, overlapsReference, mixesExperiments, model, realization, spacing }) {
  const list = [
    `A single model (${model || 'ACCESS-CM2'}) and a single realization (${realization || 'r1i1p1f1'}): this does not represent the range of CMIP6 models or the full internal variability. It is not a test of statistical significance and does not indicate agreement between models.`,
    'Variability is estimated from the 30 simulated baseline years; a different sample would give a slightly different value.',
    `Value of one 0.25° cell sampled every ${spacing || '10°'}, not a regional average.`,
    'Only the annual mean is assessed; daily extremes and seasonal changes are not.',
    'Climate risk combines the hazard with exposure and vulnerability; only the hazard signal is assessed here.'
  ];
  if (overlapsReference) list.push(`The decade ${decade} overlaps the baseline period, so little difference is expected.`);
  if (mixesExperiments) list.push(`The decade ${decade} joins the historical simulation (up to 2014) with the selected scenario (from 2015), as is standard in CMIP6.`);
  return list;
}
