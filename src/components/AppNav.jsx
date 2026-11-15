import React from 'react';
import { FlaskConical, Globe2, Newspaper, Sprout, TrendingUp } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export const SECTIONS = [
  { id: 'globe', label: 'Globo', long: 'Globo terrestre', icon: Globe2 },
  { id: 'predictions', label: 'Predicciones', long: 'Predicciones NASA', icon: TrendingUp },
  { id: 'simulation', label: 'Simulación', long: 'Simulación', icon: FlaskConical },
  { id: 'agriculture', label: 'Agricultura', long: 'Agricultura', icon: Sprout },
  { id: 'news', label: 'Noticias', long: 'Noticias ambientales', icon: Newspaper }
];

/** Section navigation: inline in the top bar on desktop, a bottom tab bar on phones. */
export default function AppNav({ section, onChange, variant = 'top' }) {
  const { t } = useI18n();
  return (
    <nav className={`app-nav app-nav-${variant}`} aria-label={t('Secciones de AetherScope')}>
      {SECTIONS.map(item => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className="app-nav-item"
            aria-current={section === item.id ? 'page' : undefined}
            aria-label={variant === 'bottom' ? undefined : t(item.long)}
            onClick={() => onChange(item.id)}
          >
            <Icon size={variant === 'bottom' ? 20 : 16} aria-hidden="true" />
            {variant === 'bottom'
              ? <span>{t(item.label)}</span>
              // Long name, and the short one where the top bar is narrow (CSS).
              : <><span className="nav-long">{t(item.long)}</span><span className="nav-short">{t(item.label)}</span></>}
          </button>
        );
      })}
    </nav>
  );
}
