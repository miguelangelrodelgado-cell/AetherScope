import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { reverseGeocode } from '../../services/reverseGeocoding.js';
import { formatNumber } from '../charts/scale.js';
import { useI18n } from '../../i18n/index.jsx';

const coord = (value, pos, neg) => `${formatNumber(Math.abs(value), 4)}° ${value >= 0 ? pos : neg}`;

/**
 * Compact location block of Predicciones NASA. It uses the app's single
 * location system (useLocationSelection): the same GPS request, the same
 * coordinate validation and the same selected place as the rest of the app.
 */
export default function PredictionLocation({ selection, onLocate, onSubmitCoordinates, nearest, onShowNearest, onShowSeries }) {
  const { location, manual, setManual, geoStatus } = selection;
  const [open, setOpen] = useState(false);
  const { t, tm } = useI18n();
  const [region, setRegion] = useState(null);
  const needsName = location && ['device', 'manual', 'globe', 'map'].includes(location.origin);

  // Place name for GPS and typed coordinates (Nominatim, already used by the cards).
  useEffect(() => {
    if (!needsName) { setRegion(null); return undefined; }
    const controller = new AbortController();
    setRegion({ loading: true });
    reverseGeocode(location.latitude, location.longitude, controller.signal)
      .then(result => !controller.signal.aborted && setRegion({ label: result.label }))
      .catch(() => !controller.signal.aborted && setRegion({ label: null }));
    return () => controller.abort();
  }, [needsName, location?.latitude, location?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(event) {
    event.preventDefault();
    if (onSubmitCoordinates()) setOpen(false);
  }

  const name = needsName ? (region?.loading ? t('Buscando el nombre del lugar…') : region?.label || t(location.name)) : t(location?.name);

  return (
    <section className="pred-location" aria-label={t('Ubicación consultada')}>
      <div className="pred-location-head">
        <span className="field-label">{t('Ubicación')}</span>
        <div className="pred-location-actions">
          <button type="button" className="secondary-button compact-button" onClick={onLocate} disabled={geoStatus.loading}>
            <span aria-hidden="true">📍</span> {geoStatus.loading ? t('Localizando…') : t('Usar mi ubicación')}
          </button>
          <button type="button" className="text-button" aria-expanded={open} aria-controls="pred-coords" onClick={() => setOpen(value => !value)}>{t('Coordenadas')}</button>
        </div>
      </div>

      {location ? (
        <p className="pred-location-current">
          <strong>{name}</strong>
          <span>{coord(location.latitude, 'N', 'S')}, {coord(location.longitude, 'E', t('O'))}{location.accuracy ? ` · ±${Math.round(location.accuracy)} m` : ''}</span>
          <button type="button" className="text-button" onClick={onShowSeries}>{t('Ver su serie 1950–2100')}</button>
        </p>
      ) : (
        <p className="pred-location-empty">{t('Usa tu ubicación, escribe coordenadas, busca un lugar arriba o pulsa el mapa.')}</p>
      )}

      {open && (
        <form id="pred-coords" className="pred-coords" onSubmit={submit} noValidate>
          <label>{t('Latitud')}<input type="text" inputMode="decimal" autoComplete="off" placeholder="4.60971" value={manual.lat} onChange={event => setManual(value => ({ ...value, lat: event.target.value }))} /></label>
          <label>{t('Longitud')}<input type="text" inputMode="decimal" autoComplete="off" placeholder="-74.08175" value={manual.lng} onChange={event => setManual(value => ({ ...value, lng: event.target.value }))} /></label>
          <button type="submit" className="secondary-button compact-button">{t('Buscar coordenadas')}</button>
        </form>
      )}
      {geoStatus.error && <p className="inline-error" role="alert"><AlertCircle size={14} aria-hidden="true" />{tm(geoStatus.error)}</p>}

      {location && nearest && (
        <button type="button" className="pred-nearest" onClick={onShowNearest}>
          {t('Punto evaluado más cercano: a {km} km', { km: formatNumber(nearest.km, 0) })}{nearest.km > 400 ? ` ${t('(los puntos están cada 10°: no describe tu lugar exacto)')}` : ''}
        </button>
      )}
    </section>
  );
}
