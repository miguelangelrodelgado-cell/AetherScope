import React from 'react';
import { AlertCircle, Crosshair, LocateFixed, MapPin } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

const ORIGIN_LABEL = {
  search: 'Lugar encontrado en el buscador',
  manual: 'Coordenadas introducidas manualmente',
  globe: 'Punto elegido sobre el globo',
  map: 'Punto elegido en el mapa regional',
  device: 'Posición proporcionada por tu dispositivo'
};

/** Active location card and the manual-coordinates form. */
export default function LocationPanel({ selection, onSubmitCoordinates, onLocate }) {
  const { location, manual, setManual, geoStatus } = selection;
  const { t, tm, intl } = useI18n();

  function submit(event) {
    event.preventDefault();
    onSubmitCoordinates();
  }

  return (
    <section className="rail-section" aria-labelledby="place-title">
      <div className="rail-heading">
        <h2 id="place-title">{t('Lugar')}</h2>
        <button type="button" className="text-button" onClick={onLocate} disabled={geoStatus.loading}>
          <LocateFixed size={14} aria-hidden="true" /> {geoStatus.loading ? t('Localizando…') : t('Usar mi ubicación')}
        </button>
      </div>

      {location ? (
        <div className="place">
          <div className="place-name"><MapPin size={16} aria-hidden="true" /><strong>{t(location.name)}</strong></div>
          <p className="place-sub">{[location.admin1, location.country].filter(Boolean).map(part => t(part)).join(', ')}</p>
          <dl className="place-coords">
            <div><dt>{t('Latitud')}</dt><dd>{location.latitude.toFixed(5)}°</dd></div>
            <div><dt>{t('Longitud')}</dt><dd>{location.longitude.toFixed(5)}°</dd></div>
            {location.elevation != null && <div><dt>{t('Elevación de referencia')}</dt><dd>{Math.round(location.elevation)} m</dd></div>}
            {location.population ? <div><dt>{t('Población (GeoNames)')}</dt><dd>{location.population.toLocaleString(intl)}</dd></div> : null}
          </dl>
          <p className="place-origin">{t(ORIGIN_LABEL[location.origin] ?? 'Punto seleccionado')}{location.accuracy ? t(', precisión ±{m} m', { m: Math.round(location.accuracy) }) : ''}. {t('Coordenadas WGS84.')}</p>
        </div>
      ) : (
        <div className="place-empty">
          <Crosshair size={20} aria-hidden="true" />
          <p><strong>{t('Elige un punto del planeta.')}</strong> {t('Busca un lugar arriba, haz clic sobre el globo, usa tu ubicación o escribe coordenadas.')}</p>
        </div>
      )}

      <form className="coords-form" onSubmit={submit} noValidate>
        <label>{t('Latitud')}<input type="number" inputMode="decimal" step="any" min="-90" max="90" placeholder="10.4626" value={manual.lat} onChange={event => setManual(value => ({ ...value, lat: event.target.value }))} /></label>
        <label>{t('Longitud')}<input type="number" inputMode="decimal" step="any" min="-180" max="180" placeholder="-73.2532" value={manual.lng} onChange={event => setManual(value => ({ ...value, lng: event.target.value }))} /></label>
        <button type="submit" className="secondary-button"><Crosshair size={14} aria-hidden="true" /> {t('Ir a coordenadas')}</button>
      </form>
      {geoStatus.error && <p className="inline-error" role="alert"><AlertCircle size={14} aria-hidden="true" />{tm(geoStatus.error)}</p>}
    </section>
  );
}
