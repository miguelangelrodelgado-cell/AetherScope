// Evaluation texts by interface language (es is the source).
import * as es from './es.js';
import * as en from './en.js';

const TEXTS = { es, en };
export const evaluationText = locale => TEXTS[locale] ?? es;
