import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import Globe from 'react-globe.gl';
import { useI18n } from '../i18n/index.jsx';
import { horizonFade } from './globeOcclusion.js';
import { cellAt, createThermalObject, disposeThermalObject, setThermalOpacity, updateThermalColors } from './thermalMesh.js';
import { QUALITY_PRESETS, pixelRatioFor } from '../services/graphicsQuality.js';

// Reference textures from three-globe, pinned to the version resolved in
// package-lock.json (three-globe 2.45.6) so they cannot change underneath us.
const TEXTURE_BASE = 'https://unpkg.com/three-globe@2.45.6/example/img';
export const GLOBE_TEXTURES = {
  satellite: { label: 'Satélite', url: `${TEXTURE_BASE}/earth-blue-marble.jpg` },
  night: { label: 'Nocturna', url: `${TEXTURE_BASE}/earth-night.jpg` }
};
const TOPOLOGY_TEXTURE = `${TEXTURE_BASE}/earth-topology.png`;
export const INITIAL_VIEW = { lat: 18, lng: 8, altitude: 2.5 };

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const EMPTY = [];
const NOOP = () => {};
const ringColorAccessor = d => d.color;
// Frame-rate sampling for the automatic quality level (see onSlowFrames).
const FPS_WINDOW_MS = 4000;
const SLOW_FPS = 24;
const STALL_MS = 500; // a gap between frames longer than this is a pause, not slowness

/**
 * The single, persistent 3D globe of AetherScope. Every section draws on it
 * through `layers` (points, rings, polygons, HTML markers, thermal cells);
 * the selected location marker is added on top. Each datum carries its own
 * style.
 *
 * Performance notes (0.16):
 * - Every callback given to react-globe.gl is stable. A new function on each
 *   render made the library re-process the layer it belongs to (and, for
 *   htmlElement, the HTML markers) on every render of the app.
 * - The camera (onZoom) no longer re-renders React: it fires on every frame
 *   while the globe turns.
 * - Thermal cells are one Three.js object (thermalMesh.js).
 * - Marker visibility is written only when it changes.
 */
const GlobeView = forwardRef(function GlobeView({
  selectedLocation,
  onGlobeClick,
  onZoom,
  texture = 'satellite',
  autoRotate = false,
  layers = {},
  showMarker = true,
  quality = 'high',
  onSlowFrames
}, forwardedRef) {
  const globeRef = useRef(null);
  const wrapRef = useRef(null);
  const tooltipRef = useRef(null);
  const [size, setSize] = useState({ width: 640, height: 590 });
  const [globeReady, setGlobeReady] = useState(false);
  const reduced = prefersReducedMotion();
  const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS.high;
  // HTML markers created for the globe: datum → { element, lat, lng, point, fade }.
  const htmlItems = useRef(new Map());
  const occlusion = useRef({ last: '', paused: false, hidden: false });
  const { t } = useI18n();
  // Renderer options are only read when the globe is created.
  const rendererConfig = useRef(RENDERER_CONFIG[quality] ?? RENDERER_CONFIG.high).current;

  // Latest props for the stable callbacks below.
  const latest = useRef({});
  latest.current = { onGlobeClick, onZoom, onPointClick: layers.onPointClick, onSlowFrames, thermal: layers.thermal };

  useEffect(() => {
    if (!wrapRef.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      if (!(width > 0 && height > 0)) return;
      const next = { width: Math.round(width), height: Math.round(height) };
      setSize(prev => (prev.width === next.width && prev.height === next.height ? prev : next));
    });
    observer.observe(wrapRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!globeReady) return;
    const controls = globeRef.current?.controls?.();
    if (!controls) return;
    controls.autoRotate = autoRotate && !reduced;
    controls.autoRotateSpeed = 0.45;
  }, [globeReady, autoRotate, reduced]);

  // Rendering resolution for the quality level (also on high-density screens).
  useEffect(() => {
    if (!globeReady) return;
    const renderer = globeRef.current?.renderer?.();
    const ratio = pixelRatioFor(quality);
    if (renderer && renderer.getPixelRatio?.() !== ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize?.(size.width, size.height, false);
    }
  }, [globeReady, quality, size.width, size.height]);

  // No rendering while the tab is in the background.
  useEffect(() => {
    const onVisibility = () => {
      const globe = globeRef.current;
      occlusion.current.hidden = document.hidden;
      if (document.hidden) globe?.pauseAnimation?.();
      else if (!occlusion.current.paused) { occlusion.current.last = ''; globe?.resumeAnimation?.(); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useImperativeHandle(forwardedRef, () => ({
    focus(lat, lng, altitude = 1.65) {
      globeRef.current?.pointOfView({ lat, lng, altitude }, prefersReducedMotion() ? 0 : 1400);
    },
    view(pov, duration = 1100) {
      globeRef.current?.pointOfView(pov, prefersReducedMotion() ? 0 : duration);
    },
    reset() {
      globeRef.current?.pointOfView(INITIAL_VIEW, prefersReducedMotion() ? 0 : 1100);
    },
    getView() {
      return globeRef.current?.pointOfView?.() ?? null;
    },
    // Stop rendering while the 2D map is shown (the camera is kept).
    pause() { occlusion.current.paused = true; globeRef.current?.pauseAnimation?.(); },
    resume() {
      occlusion.current.paused = false;
      occlusion.current.last = '';
      if (!occlusion.current.hidden) globeRef.current?.resumeAnimation?.();
    }
  }), []);

  // Frame-rate sampling, re-armed for every quality level.
  const fpsSampler = useRef({ windows: 0, reported: false, last: null });
  useEffect(() => { fpsSampler.current = { windows: 0, reported: false, last: null }; }, [quality]);

  // Forget markers that are no longer in the layer.
  useEffect(() => {
    const current = new Set(layers.html ?? EMPTY);
    for (const datum of htmlItems.current.keys()) if (!current.has(datum)) htmlItems.current.delete(datum);
    occlusion.current.last = '';
  }, [layers.html]);

  // Marker visibility follows the camera (drag, zoom, auto rotation,
  // programmatic flights). Styles are written only for markers whose state
  // changed. The same loop samples the frame rate for the automatic level.
  useEffect(() => {
    if (!globeReady) return undefined;
    let frame;
    let windowStart = performance.now();
    let frames = 0;
    let previous = windowStart;
    const tick = now => {
      frame = requestAnimationFrame(tick);
      const fpsState = fpsSampler.current;
      const gap = now - previous;
      previous = now;
      if (occlusion.current.paused || occlusion.current.hidden) { windowStart = now; frames = 0; return; }
      // A pause of the browser's rendering (phone screen locked, app switched,
      // page throttled) is not a slow device: start a new window instead of
      // judging one that contains the stall, which used to lower the quality
      // level for the rest of the visit.
      if (gap > STALL_MS) { windowStart = now; frames = 0; return; }
      frames += 1;
      if (now - windowStart >= FPS_WINDOW_MS) {
        const fps = (frames * 1000) / (now - windowStart);
        fpsState.last = fps;
        // The first windows after start or a level change include texture
        // uploads and shader compilation: they are not judged.
        fpsState.windows += 1;
        if (fpsState.windows > 2 && fps < SLOW_FPS && !fpsState.reported && latest.current.onSlowFrames) {
          fpsState.reported = true;
          latest.current.onSlowFrames(fps);
        }
        windowStart = now;
        frames = 0;
      }
      const globe = globeRef.current;
      if (!globe?.camera || !htmlItems.current.size) return;
      const camera = globe.camera().position;
      const key = `${camera.x.toFixed(3)},${camera.y.toFixed(3)},${camera.z.toFixed(3)},${htmlItems.current.size}`;
      if (key === occlusion.current.last) return;
      occlusion.current.last = key;
      const radius = globe.getGlobeRadius?.() ?? 100;
      for (const item of htmlItems.current.values()) {
        if (!item.point) item.point = globe.getCoords?.(item.lat, item.lng, 0);
        if (!item.point) continue;
        const fade = Math.round(horizonFade(item.point, camera, radius) * 20) / 20;
        if (fade === item.fade) continue;
        const wasVisible = item.fade > 0;
        item.fade = fade;
        item.element.style.opacity = String(fade);
        // visibility (not only opacity) so hidden markers cannot be clicked
        // and no animation on the marker can make them reappear.
        if (wasVisible !== fade > 0 || item.element.style.visibility === '') {
          item.element.style.visibility = fade > 0 ? 'visible' : 'hidden';
          item.element.dataset.occluded = fade > 0 ? 'false' : 'true';
        }
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [globeReady]);

  // Each marker is wrapped so the occlusion fade does not interfere with the
  // marker's own styles (for example the blinking of critical alerts).
  const createHtmlElement = useCallback(datum => {
    const wrapper = document.createElement('div');
    wrapper.className = 'globe-html-item';
    wrapper.appendChild(datum.element());
    htmlItems.current.set(datum, { element: wrapper, lat: datum.lat, lng: datum.lng, point: null, fade: null });
    occlusion.current.last = '';
    return wrapper;
  }, []);

  // ---- Thermal layer: one object, rebuilt only when its cells change -----
  const thermal = layers.thermal ?? null;
  const thermalObject = useRef(null);
  // A layer that gives a `geometryKey` (fixed cells whose values change, as
  // in the global simulator) keeps the same object while the key is the
  // same: new values only recolour it. Otherwise the object follows the cells.
  const thermalIdentity = thermal?.geometryKey ?? thermal?.cells;
  const thermalData = useMemo(() => (thermal?.cells?.length ? [{ cells: thermal.cells, step: preset.thermalStep }] : EMPTY), [thermalIdentity, preset.thermalStep]); // eslint-disable-line react-hooks/exhaustive-deps
  const thermalThreeObject = useCallback((datum, radius) => {
    disposeThermalObject(thermalObject.current);
    const cells = latest.current.thermal?.cells ?? datum.cells;
    const object = createThermalObject(cells, { radius: radius || globeRef.current?.getGlobeRadius?.() || 100, step: datum.step, opacity: latest.current.thermal?.opacity ?? 0.42 });
    object.userData.cells = cells;
    thermalObject.current = object;
    return object;
  }, []);
  useEffect(() => {
    const object = thermalObject.current;
    const cells = thermal?.cells;
    if (!object || !cells || object.userData.cells === cells || !thermalData.length) return;
    if (updateThermalColors(object, cells, thermalData[0].step)) object.userData.cells = cells;
  }, [thermal?.cells, thermalData]);
  useEffect(() => { setThermalOpacity(thermalObject.current, thermal?.opacity); }, [thermal?.opacity, thermalData]);
  useEffect(() => {
    if (thermalData.length) return undefined;
    // Layer switched off: free its GPU buffers once the globe dropped it.
    const timer = setTimeout(() => { disposeThermalObject(thermalObject.current); thermalObject.current = null; }, 500);
    return () => clearTimeout(timer);
  }, [thermalData]);
  useEffect(() => () => disposeThermalObject(thermalObject.current), []);

  // Tooltip of the thermal cell under the pointer (the layer itself takes no
  // pointer events, so clicks still select the place on the globe). Touch
  // screens have no hover: there a tap (no drag) shows the cell and a drag
  // hides it, so turning the globe never leaves a stale value on screen.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !thermalData.length) { if (tooltipRef.current) tooltipRef.current.hidden = true; return undefined; }
    let pending = null;
    let press = null;
    const hide = () => { if (tooltipRef.current) tooltipRef.current.hidden = true; };
    const showAt = (clientX, clientY, target) => {
      const tip = tooltipRef.current;
      const current = latest.current.thermal;
      if (!tip || !current?.cells) return;
      // Not over a marker, a tooltip or another overlay element.
      const onCanvas = !target?.closest?.('.globe-html-item, button, a, .thermal-tooltip');
      const rect = wrap.getBoundingClientRect();
      const coords = onCanvas ? globeRef.current?.toGlobeCoords?.(clientX - rect.left, clientY - rect.top) : null;
      const cell = coords ? cellAt(current.cells, coords.lat, coords.lng) : null;
      if (!cell) { tip.hidden = true; return; }
      tip.innerHTML = current.labelFor(cell);
      tip.hidden = false;
      // Keep the whole tooltip inside the globe area (narrow phone screens).
      const x = Math.max(6, Math.min(clientX - rect.left + 14, rect.width - tip.offsetWidth - 6));
      const below = clientY - rect.top + 14;
      const y = below + tip.offsetHeight > rect.height - 6 ? Math.max(6, clientY - rect.top - tip.offsetHeight - 14) : below;
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    };
    const move = event => {
      if (event.pointerType && event.pointerType !== 'mouse') {
        // Touch / pen: moving means turning or zooming the globe.
        if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) { press.moved = true; hide(); }
        return;
      }
      if (pending) return;
      pending = requestAnimationFrame(() => { pending = null; showAt(event.clientX, event.clientY, event.target); });
    };
    const down = event => {
      if (event.pointerType === 'mouse') return;
      press = { x: event.clientX, y: event.clientY, time: event.timeStamp, moved: false, id: event.pointerId };
    };
    const up = event => {
      if (event.pointerType === 'mouse' || !press || press.id !== event.pointerId) return;
      const tap = !press.moved && event.timeStamp - press.time < 600;
      press = null;
      if (tap) showAt(event.clientX, event.clientY, event.target);
    };
    const cancel = () => { press = null; };
    const leave = event => { if (!event.pointerType || event.pointerType === 'mouse') hide(); };
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerdown', down);
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', cancel);
    wrap.addEventListener('pointerleave', leave);
    return () => {
      wrap.removeEventListener('pointermove', move);
      wrap.removeEventListener('pointerdown', down);
      wrap.removeEventListener('pointerup', up);
      wrap.removeEventListener('pointercancel', cancel);
      wrap.removeEventListener('pointerleave', leave);
      if (pending) cancelAnimationFrame(pending);
      hide();
    };
  }, [thermalData]);
  // New values (year, scenario, kind): a tooltip left open would show the old value.
  useEffect(() => { if (tooltipRef.current) tooltipRef.current.hidden = true; }, [thermal?.cells]);

  // ---- Stable callbacks ----------------------------------------------------
  const handlePointClick = useCallback(point => (point.isMarker ? null : latest.current.onPointClick?.(point)), []);
  const handleGlobeClick = useCallback(({ lat, lng }) => latest.current.onGlobeClick?.({ lat, lng }), []);
  const handleZoom = useCallback(view => latest.current.onZoom?.(view), []);
  const handleReady = useCallback(() => setGlobeReady(true), []);

  const marker = useMemo(() => (selectedLocation && showMarker ? [{
    lat: selectedLocation.latitude,
    lng: selectedLocation.longitude,
    label: `<div class="globe-tooltip">${escapeHtml(t(selectedLocation.name))}</div>`,
    color: '#8bd49a',
    altitude: 0.02,
    radius: 0.16,
    isMarker: true
  }] : EMPTY), [selectedLocation, showMarker, t]);

  const points = useMemo(() => [...(layers.points ?? EMPTY), ...marker], [layers.points, marker]);
  const rings = useMemo(() => [
    ...(layers.rings ?? EMPTY),
    ...(reduced ? EMPTY : marker.map(m => ({ ...m, color: t => `rgba(139,212,154,${Math.max(0, 1 - t)})`, maxR: 2.6, speed: 1.4, period: 1600 })))
  ], [layers.rings, marker, reduced]);

  return (
    <div className="globe-wrap" ref={wrapRef}>
      {!globeReady && <div className="globe-loading" role="status"><span className="loading-orbit" aria-hidden="true" />{t('Cargando el globo 3D…')}</div>}
      <Globe
        ref={globeRef}
        width={size.width}
        height={size.height}
        backgroundColor="rgba(0,0,0,0)"
        rendererConfig={rendererConfig}
        globeImageUrl={GLOBE_TEXTURES[texture]?.url ?? GLOBE_TEXTURES.satellite.url}
        bumpImageUrl={preset.bumpMap ? TOPOLOGY_TEXTURE : null}
        showAtmosphere={preset.atmosphere}
        atmosphereColor="#7fc99a"
        atmosphereAltitude={0.13}
        showGraticules
        pointsData={points}
        pointLat="lat"
        pointLng="lng"
        pointColor="color"
        pointAltitude="altitude"
        pointRadius="radius"
        pointResolution={preset.pointResolution}
        pointLabel="label"
        onPointClick={handlePointClick}
        ringsData={rings}
        ringLat="lat"
        ringLng="lng"
        ringColor={ringColorAccessor}
        ringMaxRadius="maxR"
        ringPropagationSpeed="speed"
        ringRepeatPeriod="period"
        polygonsData={layers.polygons ?? EMPTY}
        polygonGeoJsonGeometry="geometry"
        polygonCapColor="cap"
        polygonSideColor="side"
        polygonStrokeColor="stroke"
        polygonAltitude="altitude"
        polygonLabel="label"
        polygonsTransitionDuration={reduced ? 0 : 600}
        // Thermal cells: one object for the whole layer (thermalMesh.js).
        customLayerData={thermalData}
        customThreeObject={thermalThreeObject}
        customThreeObjectUpdate={NOOP}
        htmlElementsData={layers.html ?? EMPTY}
        htmlLat="lat"
        htmlLng="lng"
        htmlAltitude="altitude"
        htmlElement={createHtmlElement}
        // Markers appear at their place at once: a position animation of
        // hundreds of HTML elements on every data change is costly.
        htmlTransitionDuration={0}
        // AetherScope handles occlusion itself (see horizonFade); a library
        // version that has its own visibility handling must not override it.
        htmlElementVisibilityModifier={NOOP}
        onGlobeClick={handleGlobeClick}
        onZoom={handleZoom}
        animateIn={!reduced}
        waitForGlobeReady
        onGlobeReady={handleReady}
      />
      <div ref={tooltipRef} className="thermal-tooltip" hidden />
    </div>
  );
});

// Renderer options are read once, when the globe is created.
const RENDERER_CONFIG = {
  high: { antialias: true, alpha: true, powerPreference: 'high-performance' },
  balanced: { antialias: true, alpha: true, powerPreference: 'high-performance' },
  light: { antialias: false, alpha: true, powerPreference: 'default' }
};

export default GlobeView;
