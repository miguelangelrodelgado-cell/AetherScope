import React, { useState } from 'react';
import { Globe2, Layers, Map as MapGlyph, RotateCcw } from 'lucide-react';
import { GLOBE_TEXTURES, INITIAL_VIEW } from './GlobeView.jsx';
import LocalMap from './LocalMap.jsx';
import ProjectionToggle from './map/ProjectionToggle.jsx';
import { useI18n } from '../i18n/index.jsx';

const formatCoordinate = (value, positive, negative) =>
  `${Math.abs(value).toFixed(4)}° ${value >= 0 ? positive : negative}`;

/**
 * Controls of the two-level exploration (planet / region) drawn over the
 * persistent globe. The regional MapLibre map opens here; the globe stays
 * mounted underneath so its camera is preserved.
 */
export default function ExplorerStage({
  location,
  viewMode,
  globeAltitude,
  texture,
  onTextureChange,
  onMapClick,
  onShowMap,
  onShowGlobe,
  onReset,
  projection = '3d',
  onProjectionChange,
  basemap: sharedBasemap,
  onBasemapChange
}) {
  const [ownBasemap, setOwnBasemap] = useState('dark');
  const basemap = sharedBasemap ?? ownBasemap;
  const setBasemap = onBasemapChange ?? setOwnBasemap;
  const isMap = viewMode === 'local' && location;
  const flat = projection === '2d';
  const { t } = useI18n();

  return (
    <section className={`stage ${isMap ? 'stage-map' : 'stage-globe'}`} aria-label={t('Explorador geográfico')}>
      {isMap && (
        <LocalMap
          location={location}
          basemap={basemap}
          initialZoom={Math.max(6, Math.min(11, 6 + (0.48 - globeAltitude) * 10))}
          onMapClick={onMapClick}
        />
      )}

      <div className="stage-toolbar stage-toolbar-top">
        {onProjectionChange && !isMap && <ProjectionToggle value={projection} onChange={onProjectionChange} />}
        <div className="segmented" role="group" aria-label={t('Nivel de exploración')}>
          <button type="button" aria-pressed={!isMap} onClick={onShowGlobe}><Globe2 size={15} aria-hidden="true" /> {t('Planeta')}</button>
          <button type="button" aria-pressed={Boolean(isMap)} onClick={onShowMap} disabled={!location} title={location ? t('Abrir la cartografía regional del punto activo') : t('Selecciona primero un punto')}>
            <MapGlyph size={15} aria-hidden="true" /> {t('Región')}
          </button>
        </div>
        <div className="segmented segmented-quiet" role="group" aria-label={isMap || flat ? t('Presentación del mapa base') : t('Textura del globo')}>
          <Layers size={14} aria-hidden="true" className="segmented-icon" />
          {isMap || flat
            ? [['dark', 'Oscuro'], ['original', 'Original']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={basemap === value} onClick={() => setBasemap(value)}>{t(label)}</button>
            ))
            : Object.entries(GLOBE_TEXTURES).map(([value, item]) => (
              <button key={value} type="button" aria-pressed={texture === value} onClick={() => onTextureChange(value)}>{t(item.label)}</button>
            ))}
        </div>
      </div>

      <div className="stage-toolbar stage-toolbar-bottom">
        <div className="stage-readout" aria-live="polite">
          {location
            ? <><span>{t(location.name)}</span><b>{formatCoordinate(location.latitude, 'N', 'S')}, {formatCoordinate(location.longitude, 'E', t('O'))}</b></>
            : <><span>{t('Vista inicial')}</span><b>{INITIAL_VIEW.lat.toFixed(1)}°, {INITIAL_VIEW.lng.toFixed(1)}°</b></>}
        </div>
        <p className="stage-hint">
          {isMap
            ? t('Haz clic en el mapa para mover el punto. Usa Ctrl o dos dedos para hacer zoom.')
            : flat
              ? t('Arrastra para desplazarte, acerca con la rueda o los botones hasta el nivel de calle y haz clic para elegir un punto.')
              : location
                ? t('Acerca el globo para pasar a la vista regional, o haz clic para elegir otro punto.')
                : t('Arrastra para girar, usa la rueda para acercar y haz clic para elegir un punto.')}
        </p>
        {!isMap && <button type="button" className="ghost-button" onClick={onReset}><RotateCcw size={14} aria-hidden="true" /> {t('Vista global')}</button>}
      </div>

      {isMap && <p className="stage-scale-note">{t('La cartografía es una referencia geográfica: no indica la resolución de los datos climáticos.')}</p>}
    </section>
  );
}
