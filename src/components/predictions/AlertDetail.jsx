import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { reverseGeocode } from '../../services/reverseGeocoding.js';
import { INDICATORS, classify } from '../../science/heatIndicators.js';
import { formatNumber } from '../charts/scale.js';
import HelpButton from '../help/HelpButton.jsx';
import { useI18n } from '../../i18n/index.jsx';

/** Detail of one sampled cell: indicator values, level, provenance, region name. */
export default function AlertDetail({ cell, data, indicatorId, scenarioLabel, onClose, onShowSeries }) {
  const [region, setRegion] = useState({ loading: true, label: null, error: '' });
  const { t, tm } = useI18n();

  useEffect(() => {
    const controller = new AbortController();
    setRegion({ loading: true, label: null, error: '' });
    reverseGeocode(cell.lat, cell.lon, controller.signal)
      .then(result => !controller.signal.aborted && setRegion({ loading: false, label: result.label, error: '' }))
      .catch(error => !controller.signal.aborted && error.name !== 'AbortError' && setRegion({ loading: false, label: null, error: error.message }));
    return () => controller.abort();
  }, [cell.lat, cell.lon]);

  const indicator = INDICATORS[indicatorId];
  const level = classify(indicatorId, cell[indicatorId]);
  const historical = data.experiment === 'historical';

  return (
    <section className="alert-detail" aria-labelledby="alert-title">
      <div className="alert-detail-head">
        <div>
          <h3 id="alert-title">{region.loading ? t('Identificando la región…') : region.label || t('Región sin nombre (posible océano o zona remota)')}</h3>
          <p>{cell.lat.toFixed(3)}°, {cell.lon.toFixed(3)}° · {t('celda de 0,25°')}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('Cerrar detalle')}><X size={16} /></button>
      </div>
      {level && <p className="level-row"><span className={`level-badge level-${level.id}`}>{t('Nivel exploratorio: {level}', { level: t(level.label) })}</span> <HelpButton topic="nex.exploratoryLevels" /></p>}
      <dl className="alert-values">
        {Object.values(INDICATORS).map(item => (
          <div key={item.id} className={item.id === indicatorId ? 'is-active' : undefined}>
            <dt>{t(item.label)} <small>({item.short})</small> <HelpButton topic={`nex.${item.id}`} context={{ value: `${formatNumber(cell[item.id], item.digits)} ${t(item.unit)}`, year: data.year }} /></dt>
            <dd>{formatNumber(cell[item.id], item.digits)} {t(item.unit)}</dd>
          </div>
        ))}
        <div><dt>{t('Año')}</dt><dd>{data.year}</dd></div>
        <div><dt>{t('Escenario')}</dt><dd>{historical ? t('Simulación histórica (experimento historical)') : scenarioLabel}</dd></div>
        <div><dt>{t('Días válidos')}</dt><dd>{cell.days}</dd></div>
      </dl>
      <p className="fine-print">
        {t('Indicador que genera el nivel: {indicator} ({standard}). Proyección de un modelo climático ({model}, {realization}); no describe un evento que esté ocurriendo ni es una alerta oficial.', { indicator: t(indicator.label), standard: indicator.standard, model: data.model, realization: data.realization })}
        {region.error ? ` ${t('Nombre de la región no disponible: {error}', { error: tm(region.error) })}` : ` ${t('Nombre aproximado: © colaboradores de OpenStreetMap (Nominatim).')}`}
      </p>
      <button type="button" className="secondary-button" onClick={onShowSeries}>{t('Ver la serie 1950–2100 de este punto')}</button>
    </section>
  );
}
