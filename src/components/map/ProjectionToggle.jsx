import React from 'react';
import { Globe2, Map as MapGlyph } from 'lucide-react';
import HelpButton from '../help/HelpButton.jsx';
import { useI18n } from '../../i18n/index.jsx';

/** Switch between the 3D globe and the flat 2D map. */
export default function ProjectionToggle({ value, onChange, className = '' }) {
  const { t } = useI18n();
  return (
    <div className={`projection-toggle ${className}`}>
      <div className="segmented" role="radiogroup" aria-label={t('Vista del planeta')}>
        <button type="button" role="radio" aria-checked={value === '3d'} onClick={() => onChange('3d')}><Globe2 size={15} aria-hidden="true" /> {t('Globo 3D')}</button>
        <button type="button" role="radio" aria-checked={value === '2d'} onClick={() => onChange('2d')}><MapGlyph size={15} aria-hidden="true" /> {t('Mapa 2D')}</button>
      </div>
      <HelpButton topic="eval.view2d" />
    </div>
  );
}
