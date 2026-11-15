// Translation core without React (usable from content modules and tests).
// See src/i18n/index.jsx for the rules.
import en from './en.js';
import { setNumberLocale } from '../components/charts/scale.js';

export const LOCALES = { es: { label: 'ES', name: 'Español', intl: 'es-CO', html: 'es' }, en: { label: 'EN', name: 'English', intl: 'en-US', html: 'en' } };
export const DEFAULT_LOCALE = 'es';
const STORAGE_KEY = 'geoclimate:locale';
const DICTIONARIES = { en };

let current = DEFAULT_LOCALE;

function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (params[name] !== undefined && params[name] !== null ? String(params[name]) : match));
}

/** Translate a Spanish source text into `locale` (default: the active one). */
export function translate(key, params, locale = current) {
  if (key == null) return key;
  const value = locale === DEFAULT_LOCALE ? undefined : DICTIONARIES[locale]?.[key];
  if (typeof value === 'function') return value(params || {});
  return interpolate(value ?? key, params);
}

/**
 * Messages produced by the data services (kept in Spanish inside the
 * services so they are not modified). English: exact entries, then the
 * documented patterns of en.js; otherwise the original Spanish message is
 * shown, labelled as such.
 */
export function translateMessage(message, locale = current) {
  if (!message || locale === DEFAULT_LOCALE) return message;
  const dictionary = DICTIONARIES[locale];
  if (dictionary[message]) return translate(message, null, locale);
  for (const [pattern, replace] of dictionary.__patterns ?? []) {
    const match = String(message).match(pattern);
    if (match) return replace(match);
  }
  return `${dictionary.__untranslated ?? ''}${message}`;
}

export const activeLocale = () => current;
export const intlLocale = (locale = current) => LOCALES[locale]?.intl ?? 'es-CO';

/** Called by the provider when the language changes. */
export function setActiveLocale(locale) {
  current = LOCALES[locale] ? locale : DEFAULT_LOCALE;
  setNumberLocale(intlLocale(current));
}

export function readStoredLocale() {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    return stored && LOCALES[stored] ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function storeLocale(locale) {
  try { globalThis.localStorage?.setItem(STORAGE_KEY, locale); } catch { /* storage unavailable */ }
}
