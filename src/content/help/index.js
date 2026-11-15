// Help content registry («¿Qué significa?»).
// All explanation texts live in src/content/help/<locale>/ — never inside
// components. Spanish (es) and English (en); an entry missing in a language
// falls back to Spanish.
import es from './es/index.js';
import en from './en/index.js';

export const DEFAULT_LOCALE = 'es';
const LOCALES = { es, en };

export function getHelpUi(locale = DEFAULT_LOCALE) {
  return (LOCALES[locale] ?? LOCALES[DEFAULT_LOCALE]).ui;
}

/** Returns the entry with its interpretation already resolved for `context`. */
export function getHelpEntry(topic, context = {}, locale = DEFAULT_LOCALE) {
  const entry = (LOCALES[locale] ?? LOCALES[DEFAULT_LOCALE]).entries[topic] ?? LOCALES[DEFAULT_LOCALE].entries[topic];
  if (!entry) return null;
  let interpretation = null;
  try {
    interpretation = typeof entry.interpret === 'function' ? entry.interpret(context ?? {}) : entry.interpret ?? null;
  } catch {
    interpretation = null;
  }
  return { ...entry, topic, interpretation };
}

export function listHelpTopics(locale = DEFAULT_LOCALE) {
  return Object.keys((LOCALES[locale] ?? LOCALES[DEFAULT_LOCALE]).entries);
}
