import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { osmStyle, applyBasemap } from './map/basemap.js';
import { translate, useI18n } from '../i18n/index.jsx';

export default function LocalMap({ location, initialZoom = 8, onMapClick, basemap = 'dark' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const lastLocationRef = useRef(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: osmStyle(basemap),
      center: [location.longitude, location.latitude],
      zoom: initialZoom,
      minZoom: 2,
      maxZoom: 19,
      attributionControl: false,
      cooperativeGestures: true
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');

    map.on('load', () => {
      markerRef.current = new maplibregl.Marker({ color: '#2be38a' })
        .setLngLat([location.longitude, location.latitude])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setText(translate(location.name || 'Ubicación seleccionada')))
        .addTo(map);
    });

    map.on('click', event => {
      onMapClick?.({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    });

    lastLocationRef.current = `${location.latitude},${location.longitude}`;
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; location updates are handled by the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const key = `${location.latitude},${location.longitude}`;
    if (lastLocationRef.current === key) return;
    lastLocationRef.current = key;
    markerRef.current?.setLngLat([location.longitude, location.latitude]);
    markerRef.current?.setPopup(new maplibregl.Popup({ offset: 18 }).setText(translate(location.name || 'Ubicación seleccionada')));
    map.flyTo({ center: [location.longitude, location.latitude], zoom: Math.max(map.getZoom(), 10), duration: 1100 });
  }, [location.latitude, location.longitude, location.name]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const apply = () => applyBasemap(map, basemap);
    if (map.isStyleLoaded()) apply();
    else map.once('load', apply);
    return undefined;
  }, [basemap]);

  return (
    <div className="local-map-shell">
      <div ref={containerRef} className="local-map-canvas" aria-label={t('Mapa geográfico interactivo. Haz clic para seleccionar un punto.')} />
    </div>
  );
}
