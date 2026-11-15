import React from 'react';
import { LOCALES, useI18n } from '../i18n/index.jsx';

/** ES | EN switch. Changes the interface language without reloading. */
export default function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="language-switch" role="radiogroup" aria-label={t('Idioma de la interfaz')}>
      {Object.entries(LOCALES).map(([id, item]) => (
        <button key={id} type="button" role="radio" aria-checked={locale === id} lang={item.html} title={item.name} onClick={() => setLocale(id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
