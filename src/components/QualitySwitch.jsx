import React from 'react';
import { Gauge } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

const LABELS = { high: 'Alta', balanced: 'Equilibrada', light: 'Ligera' };

/**
 * Graphics quality: automatic (from the device and the measured frame rate)
 * or fixed by the user. It changes how the planet is drawn, never the data.
 */
export default function QualitySwitch({ preference, effective, onChange }) {
  const { t } = useI18n();
  const auto = t('Automática ({level})', { level: t(LABELS[effective]).toLowerCase() });
  return (
    <label className="quality-switch" title={t('Calidad gráfica del globo y el mapa: no cambia los datos')}>
      <Gauge size={14} aria-hidden="true" />
      <span className="visually-hidden">{t('Calidad gráfica')}</span>
      <select value={preference} onChange={event => onChange(event.target.value)} aria-label={t('Calidad gráfica')}>
        <option value="auto">{auto}</option>
        <option value="high">{t('Alta')}</option>
        <option value="balanced">{t('Equilibrada')}</option>
        <option value="light">{t('Ligera')}</option>
      </select>
    </label>
  );
}
