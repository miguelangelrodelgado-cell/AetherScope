import React from 'react';
import { Bird, FlaskConical, FlaskRound, Globe2, Newspaper, Sprout, TrendingUp } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export const SECTIONS = [
  { id: 'globe', label: 'Globo', long: 'Globo terrestre', tab: 'Globo', icon: Globe2 },
  { id: 'predictions', label: 'Predicciones', long: 'Predicciones NASA', tab: 'NASA', icon: TrendingUp },
  { id: 'simulation', label: 'Simulación', long: 'Simulación', tab: 'Simular', icon: FlaskConical },
  { id: 'agriculture', label: 'Agricultura', long: 'Agricultura', tab: 'Agro', icon: Sprout },
  { id: 'biodiversity', label: 'Biodiversidad', long: 'Biodiversidad y riesgo', tab: 'Biodiv.', icon: Bird },
  { id: 'ecolab', label: 'Laboratorio', long: 'Laboratorio ecológico', tab: 'Lab.', icon: FlaskRound },
  { id: 'news', label: 'Noticias', long: 'Noticias ambientales', tab: 'Noticias', icon: Newspaper }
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
            aria-label={t(variant === 'bottom' ? item.label : item.long)}
            title={variant === 'bottom' ? undefined : t(item.long)}
            onClick={() => onChange(item.id)}
          >
            <Icon size={variant === 'bottom' ? 20 : 16} aria-hidden="true" />
            {variant === 'bottom'
              // Compact name on very narrow phones (CSS), so the seven tabs fit in one row.
              ? <><span className="nav-label">{t(item.label)}</span><span className="nav-tab" aria-hidden="true">{t(item.tab)}</span></>
              // Long name, and the short one where the top bar is narrow (CSS).
              : <><span className="nav-long">{t(item.long)}</span><span className="nav-short">{t(item.label)}</span></>}
          </button>
        );
      })}
    </nav>
  );
}
