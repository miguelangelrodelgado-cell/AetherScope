import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { THERMAL_STYLE } from '../predictions/thermalStyle.js';
import 'maplibre-gl/dist/maplibre-gl.css';
import { osmStyle, applyBasemap, altitudeToZoom, zoomToAltitude, MERCATOR_MAX_LAT, MIN_MAP_ZOOM } from './basemap.js';
import { prefersReducedMotion } from '../GlobeView.jsx';
import { translate, useI18n } from '../../i18n/index.jsx';

const EMPTY = { type: 'FeatureCollection', features: [] };
const markerSize = zoom => Math.round(Math.max(11, Math.min(22, 12 + zoom * 3)));

/**
 * Flat 2D view of the same layers drawn on the globe, on the MapLibre
 * cartography already used by the regional map (no second map service).
 *   layers.html     → MapLibre markers with the SAME DOM elements as the globe
 *   layers.points   → circle layer (value colours of "Valores del año")
 *   layers.polygons → fill layer (Simulación)
 *   layers.rings    → pulsing outline on the selected point
 * The selected location keeps its green marker. Exposes the same camera API
 * as GlobeView (focus, view, reset, getView).
 */
const WorldMap = forwardRef(function WorldMap({ layers = {}, selectedLocation, showMarker = true, onMapClick, basemap = 'dark', initialView }, forwardedRef) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const htmlMarkers = useRef([]);
  const ringMarkers = useRef([]);
  const locationMarker = useRef(null);
  const layersRef = useRef(layers);
  const [ready, setReady] = useState(false);
  // HTML marker of each datum, reused while the datum stays in the layer.
  const markerByDatum = useRef(new Map());
  const [hiddenNorth, setHiddenNorth] = useState(0);
  const { t } = useI18n();
  layersRef.current = layers;

  const width = () => containerRef.current?.clientWidth || 800;
  const height = () => containerRef.current?.clientHeight || 500;
  const duration = ms => (prefersReducedMotion() ? 0 : ms);

  useImperativeHandle(forwardedRef, () => ({
    focus(lat, lng, altitude = 1.65) {
      mapRef.current?.flyTo({ center: [lng, lat], zoom: altitudeToZoom(altitude, width(), height()), duration: duration(1200) });
    },
    view({ lat, lng, altitude }, ms = 1100) {
      mapRef.current?.flyTo({ center: [lng, lat], zoom: altitudeToZoom(altitude, width(), height()), duration: duration(ms) });
    },
    reset() {
      mapRef.current?.flyTo({ center: [8, 18], zoom: altitudeToZoom(2.5, width(), height()), duration: duration(1100) });
    },
    getView() {
      const map = mapRef.current;
      if (!map) return null;
      const center = map.getCenter();
      return { lat: center.lat, lng: center.lng, altitude: zoomToAltitude(map.getZoom(), width(), height()) };
    }
  }), []);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const view = initialView || { lat: 18, lng: 8, altitude: 2.5 };
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: osmStyle(basemap),
      center: [view.lng, Math.max(-80, Math.min(80, view.lat))],
      zoom: altitudeToZoom(view.altitude, width(), height()),
      minZoom: MIN_MAP_ZOOM,
      maxZoom: 19,
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false
    });
    mapRef.current = map;
    map.touchZoomRotate?.disableRotation?.();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    const setSize = () => containerRef.current?.style.setProperty('--mark', `${markerSize(map.getZoom())}px`);
    setSize();
    map.on('zoom', setSize);

    map.on('load', () => {
      map.addSource('gc-polygons', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'gc-polygons-fill', type: 'fill', source: 'gc-polygons', paint: { 'fill-color': ['to-color', ['get', 'cap']] } });
      map.addLayer({ id: 'gc-polygons-line', type: 'line', source: 'gc-polygons', paint: { 'line-color': ['to-color', ['get', 'stroke']], 'line-width': 1 } });
      // Thermal cells: their own source and layer (below the points, the
      // markers are DOM elements above the canvas). The data are replaced
      // only when the cells change; On / Both only changes fill-opacity.
      map.addSource('gc-thermal', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'gc-thermal-fill', type: 'fill', source: 'gc-thermal', paint: { 'fill-color': ['to-color', ['get', 'color']], 'fill-opacity': THERMAL_STYLE.opacity.on } });
      map.addLayer({ id: 'gc-thermal-line', type: 'line', source: 'gc-thermal', paint: { 'line-color': THERMAL_STYLE.stroke, 'line-width': 0.6 } });
      map.addSource('gc-points', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'gc-points',
        type: 'circle',
        source: 'gc-points',
        paint: {
          'circle-color': ['to-color', ['get', 'color']],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 3, 3, 6, 6, 10],
          'circle-stroke-color': 'rgba(0,0,0,0.6)',
          'circle-stroke-width': 1
        }
      });
      map.on('click', 'gc-points', event => {
        const index = event.features?.[0]?.properties?.index;
        const point = layersRef.current.points?.[index];
        if (point) { event.preventDefault?.(); layersRef.current.onPointClick?.(point); }
      });
      map.on('mouseenter', 'gc-points', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'gc-points', () => { map.getCanvas().style.cursor = ''; });
      setReady(true);
    });

    map.on('click', event => {
      if (event.defaultPrevented) return;
      const target = event.originalEvent?.target;
      if (target?.closest?.('.geo-mark, .globe-alert, .maplibregl-marker')) return;
      if (map.queryRenderedFeatures?.(event.point, { layers: ['gc-points'] })?.length) return;
      onMapClick?.({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    });

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.resize()) : null;
    observer?.observe(containerRef.current);

    return () => {
      observer?.disconnect();
      [...htmlMarkers.current, ...ringMarkers.current].forEach(marker => marker.remove());
      htmlMarkers.current = [];
      markerByDatum.current = new Map();
      locationMarker.current?.remove();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // Created once; later changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Basemap presentation (dark / original).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applyBasemap(map, basemap);
  }, [basemap, ready]);

  // HTML markers: the same element factories as the globe. Markers whose
  // datum is still in the layer are kept (no DOM rebuild); only new ones are
  // created and only removed ones are taken off the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const next = new Map();
    let hidden = 0;
    for (const item of layers.html ?? []) {
      if (Math.abs(item.lat) > MERCATOR_MAX_LAT) { hidden += 1; continue; }
      const existing = markerByDatum.current.get(item);
      next.set(item, existing ?? new maplibregl.Marker({ element: item.element(), anchor: 'center' }).setLngLat([item.lng, item.lat]).addTo(map));
    }
    for (const [datum, marker] of markerByDatum.current) if (!next.has(datum)) marker.remove();
    markerByDatum.current = next;
    htmlMarkers.current = [...next.values()];
    setHiddenNorth(prev => (prev === hidden ? prev : hidden));
  }, [layers.html]);

  // Value points, simulation polygons and thermal cells as GeoJSON layers,
  // each source updated only when its own data change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.getSource('gc-points')?.setData({
      type: 'FeatureCollection',
      features: (layers.points ?? []).map((point, index) => ({ type: 'Feature', properties: { index, color: point.color }, geometry: { type: 'Point', coordinates: [point.lng, point.lat] } }))
    });
  }, [layers.points, ready]);
  const thermalCells = layers.thermal?.cells ?? null;
  const thermalOpacity = layers.thermal?.opacity ?? null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.getSource('gc-thermal')?.setData({
      type: 'FeatureCollection',
      features: (thermalCells ?? []).map(cell => ({ type: 'Feature', properties: { color: cell.color }, geometry: cell.geometry }))
    });
  }, [thermalCells, ready]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || thermalOpacity == null) return;
    map.setPaintProperty('gc-thermal-fill', 'fill-opacity', thermalOpacity);
  }, [thermalOpacity, ready]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.getSource('gc-polygons')?.setData({
      type: 'FeatureCollection',
      features: (layers.polygons ?? []).map(polygon => ({ type: 'Feature', properties: { cap: polygon.cap, stroke: polygon.stroke || 'rgba(0,0,0,0)' }, geometry: polygon.geometry }))
    });
  }, [layers.polygons, ready]);

  // Selection rings.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    ringMarkers.current.forEach(marker => marker.remove());
    ringMarkers.current = (layers.rings ?? []).map(ring => {
      const element = document.createElement('span');
      element.className = 'map-ring';
      element.setAttribute('aria-hidden', 'true');
      return new maplibregl.Marker({ element, anchor: 'center' }).setLngLat([ring.lng, ring.lat]).addTo(map);
    });
  }, [layers.rings]);

  // Selected location (green, as on the globe).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    locationMarker.current?.remove();
    locationMarker.current = null;
    if (!selectedLocation || !showMarker) return;
    const element = document.createElement('span');
    element.className = 'map-location';
    element.title = translate(selectedLocation.name || 'Ubicación seleccionada');
    locationMarker.current = new maplibregl.Marker({ element, anchor: 'center' }).setLngLat([selectedLocation.longitude, selectedLocation.latitude]).addTo(map);
  }, [selectedLocation, showMarker, t]);

  return (
    <div className="world-map">
      <div ref={containerRef} className="world-map-canvas" aria-label={t('Mapa geográfico plano. Arrastra para desplazarte, usa la rueda o los botones para acercar y haz clic para elegir un punto.')} />
      {hiddenNorth > 0 && <p className="world-map-note">{t('{n} puntos por encima de 85° no caben en la proyección plana; se ven en el globo 3D.', { n: hiddenNorth })}</p>}
    </div>
  );
});

export default WorldMap;
