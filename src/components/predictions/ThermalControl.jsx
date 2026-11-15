import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import HelpButton from '../help/HelpButton.jsx';

/** Thermal layer: Off / On / Both, and projected temperature / anomaly. */
export default function ThermalControl({ layer, onLayer, kind, onKind }) {
  const { t } = useI18n();
  return (
    <div className="field thermal-control">
      <span className="field-label field-label-help">{t('Capa térmica')} <HelpButton topic="eval.thermalLayer" /></span>
      <div className="segmented segmented-full" role="radiogroup" aria-label={t('Capa térmica')}>
        {[['off', 'Apagada', 'Mapa habitual con los indicadores de riesgo'], ['on', 'Encendida', 'Solo el mapa térmico'], ['both', 'Ambas', 'Mapa térmico con los indicadores de riesgo encima']].map(([value, label, hint]) => (
          <button key={value} type="button" role="radio" aria-checked={layer === value} title={t(hint)} onClick={() => onLayer(value)}>{t(label)}</button>
        ))}
      </div>
      {layer !== 'off' && (
        <div className="segmented segmented-full segmented-quiet" role="radiogroup" aria-label={t('Qué muestra la capa térmica')}>
          {[['absolute', 'Temperatura proyectada'], ['anomaly', 'Anomalía térmica']].map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => onKind(value)}>{t(label)}</button>
          ))}
        </div>
      )}
    </div>
  );
}
