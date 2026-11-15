import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LOCALES, DEFAULT_LOCALE, translate, translateMessage, intlLocale, activeLocale, setActiveLocale, readStoredLocale, storeLocale } from './core.js';

export { LOCALES, DEFAULT_LOCALE, translate, translateMessage, intlLocale, activeLocale };

// AetherScope internationalisation (ES / EN).
//
// Spanish is the source language: every interface text is written in Spanish
// in the code and used as its own key (gettext style), so Spanish needs no
// dictionary and can never break. English lives in ONE dictionary
// (src/i18n/en.js). A text without an English entry falls back to Spanish
// (tests/i18n.test.js fails if a text used in the code has no entry).
//
// Placeholders use {name}. A dictionary value may be a function of the
// parameters when English needs a different sentence structure or plural.
// Scientific names, model ids, scenario codes and units are never translated.

/** Like translate, but parameters may be React elements (links, buttons, <b>). */
export function translateRich(key, params, locale = activeLocale()) {
  const plain = {};
  const nodes = {};
  Object.entries(params || {}).forEach(([name, value]) => {
    if (React.isValidElement(value)) nodes[name] = value; else plain[name] = value;
  });
  const text = translate(key, plain, locale);
  if (!Object.keys(nodes).length) return text;
  const parts = text.split(/(\{\w+\})/g);
  return parts.map((part, index) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    return name && nodes[name] ? <React.Fragment key={index}>{nodes[name]}</React.Fragment> : part;
  });
}

const I18nContext = createContext(null);

export function I18nProvider({ children, initialLocale }) {
  const [locale, setLocaleState] = useState(() => initialLocale ?? readStoredLocale());
  // Set synchronously so every component rendered in this pass uses it.
  setActiveLocale(locale);

  useEffect(() => {
    document.documentElement.lang = LOCALES[locale].html;
    storeLocale(locale);
  }, [locale]);

  const setLocale = useCallback(next => { if (LOCALES[next]) setLocaleState(next); }, []);
  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Hook used by every component that shows text. */
export function useI18n() {
  const context = useContext(I18nContext);
  const locale = context?.locale ?? activeLocale();
  return useMemo(() => ({
    locale,
    setLocale: context?.setLocale ?? (() => {}),
    intl: intlLocale(locale),
    t: (key, params) => translate(key, params, locale),
    tx: (key, params) => translateRich(key, params, locale),
    tm: message => translateMessage(message, locale)
  }), [locale, context?.setLocale]);
}
