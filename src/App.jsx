import React, { Suspense, lazy, useCallback, useEffect, useRef, useState, useMemo } from 'react';
import Wordmark from './components/brand/Wordmark.jsx';
import IntroScreen from './components/IntroScreen.jsx';
import GlobeView, { INITIAL_VIEW, prefersReducedMotion } from './components/GlobeView.jsx';
import LocationSearch from './components/LocationSearch.jsx';
import AppNav, { SECTIONS } from './components/AppNav.jsx';
import GlobeSection from './sections/GlobeSection.jsx';
import PredictionsSection from './sections/PredictionsSection.jsx';
import SimulationSection from './sections/SimulationSection.jsx';
import AgricultureSection from './sections/AgricultureSection.jsx';
// Loaded only when the section is opened: it adds nothing to the start-up of
// the globe, the predictions or the simulation.
const NewsSection = lazy(() => import('./sections/NewsSection.jsx'));
const BiodiversitySection = lazy(() => import('./sections/BiodiversitySection.jsx'));
const EcoLabSection = lazy(() => import('./sections/EcoLabSection.jsx'));
// Full-page sections: the globe is hidden and paused, and the place search
// of the top bar does not apply.
const PAGE_SECTIONS = new Set(['news', 'biodiversity', 'ecolab']);
import useLocationSelection from './hooks/useLocationSelection.js';
import { HelpProvider } from './components/help/HelpProvider.jsx';
import WorldMap from './components/map/WorldMap.jsx';
import { useI18n } from './i18n/index.jsx';
import LanguageSwitch from './components/LanguageSwitch.jsx';
import QualitySwitch from './components/QualitySwitch.jsx';
import { detectQuality, lowerLevel, readQualityPreference, storeQualityPreference } from './services/graphicsQuality.js';
import ProjectionToggle from './components/map/ProjectionToggle.jsx';
import { cleanUpSavedData } from './services/savedData.js';

// Zooming the globe below this camera altitude opens the regional map (v0.8.0).
const MAP_ALTITUDE_THRESHOLD = 0.48;
const INTRO_SEEN_KEY = 'geoclimate:intro-seen';
const ENTER_MS = 1800;

function introAlreadySeen() {
  try { return sessionStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return false; }
}

export default function App() {
  const { t } = useI18n();
  const globeApi = useRef(null);
  const mapApi = useRef(null);
  const selection = useLocationSelection();
  const { location } = selection;
  const [section, setSection] = useState('globe');
  const [intro, setIntro] = useState(() => (introAlreadySeen() ? 'done' : 'intro'));
  const [viewMode, setViewMode] = useState('globe');
  // Camera altitude of the globe. Kept in a ref: it changes on every frame
  // while the globe turns, and a state update there re-rendered the whole
  // application at the frame rate.
  const globeAltitude = useRef(INITIAL_VIEW.altitude);
  // Graphics quality: user preference ('auto' | level) and automatic level.
  const [qualityPref, setQualityPref] = useState(readQualityPreference);
  const [autoQuality, setAutoQuality] = useState(() => detectQuality().level);
  const quality = qualityPref === 'auto' ? autoQuality : qualityPref;
  const [texture, setTexture] = useState('satellite');
  const [layers, setLayers] = useState({});
  const [analysisTab, setAnalysisTab] = useState('history');
  // '3d' globe or '2d' map; both draw the same layers. Selection, filters and
  // section state live outside the views, so switching keeps them.
  const [projection, setProjection] = useState('3d');
  const [basemap, setBasemap] = useState('dark');
  const [mapStartView, setMapStartView] = useState(null);
  const effectiveProjection = intro === 'done' && section !== 'agriculture' && !PAGE_SECTIONS.has(section) ? projection : '3d';
  // While the 2D map is shown, the hidden globe does not keep a copy of the
  // thermal cells (the same layer is never rendered twice). Markers and the
  // other layers are left as they were.
  const globeLayers = useMemo(() => (
    effectiveProjection === '2d' && layers.thermal ? { ...layers, thermal: null } : layers
  ), [effectiveProjection, layers]);
  const changeQuality = useCallback(value => { setQualityPref(value); storeQualityPreference(value); }, []);
  // Automatic level only: a sustained low frame rate lowers it one step.
  const handleSlowFrames = useCallback(() => {
    if (qualityPref === 'auto') setAutoQuality(level => lowerLevel(level));
  }, [qualityPref]);
  const projectionRef = useRef(effectiveProjection);
  projectionRef.current = effectiveProjection;

  // One camera API for the sections, whichever view is active.
  const stageApi = useRef({
    focus: (...args) => (projectionRef.current === '2d' ? mapApi.current : globeApi.current)?.focus(...args),
    view: (...args) => (projectionRef.current === '2d' ? mapApi.current : globeApi.current)?.view(...args),
    reset: () => (projectionRef.current === '2d' ? mapApi.current : globeApi.current)?.reset()
  });

  const changeProjection = useCallback(next => {
    if (next === projectionRef.current) return;
    if (next === '2d') {
      setMapStartView(globeApi.current?.getView?.() ?? INITIAL_VIEW);
    } else {
      const view = mapApi.current?.getView?.();
      if (view) globeApi.current?.view(view, 0);
    }
    setProjection(next);
  }, []);

  // The hidden globe stops rendering while the map or a full-page section is shown.
  useEffect(() => {
    if (effectiveProjection === '2d' || PAGE_SECTIONS.has(section)) globeApi.current?.pause?.();
    else globeApi.current?.resume?.();
  }, [effectiveProjection, section]);

  // Once per visit, when the first load is over: delete saved copies that are too old to be used.
  useEffect(() => {
    const timer = setTimeout(cleanUpSavedData, 10000);
    return () => clearTimeout(timer);
  }, []);

  const focusGlobe = useCallback(place => {
    stageApi.current.focus(place.latitude, place.longitude);
    setViewMode('globe');
  }, []);

  function start() {
    if (intro !== 'intro') return;
    try { sessionStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* storage unavailable */ }
    setIntro('entering');
    setTimeout(() => setIntro('done'), prefersReducedMotion() ? 0 : ENTER_MS);
  }

  function changeSection(id) {
    setSection(id);
    setViewMode('globe');
    if (id !== 'predictions' && id !== 'simulation') setLayers({});
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function handleSearchSelect(place) {
    selection.selectPlace(place);
    if (section === 'globe' || section === 'simulation') focusGlobe(place);
  }

  function handleGlobeClick(coords) {
    if (intro !== 'done' || section === 'agriculture' || PAGE_SECTIONS.has(section)) return;
    const place = selection.selectCoordinates(coords, 'globe');
    if (section === 'globe') focusGlobe(place);
  }

  function handleGlobeZoom({ altitude }) {
    if (!Number.isFinite(altitude)) return;
    globeAltitude.current = altitude;
    if (section === 'globe' && altitude < MAP_ALTITUDE_THRESHOLD && location && viewMode !== 'local') setViewMode('local');
  }

  function showGlobe() {
    if (viewMode === 'local' && location) stageApi.current.focus(location.latitude, location.longitude, 0.8);
    setViewMode('globe');
  }

  function resetView() {
    selection.clear();
    setViewMode('globe');
    globeAltitude.current = INITIAL_VIEW.altitude;
    stageApi.current.reset();
  }

  const autoRotate = intro === 'entering' || (intro === 'done' && section === 'globe' && !location);
  const sectionLabel = t(SECTIONS.find(item => item.id === section)?.long);

  return (
    <HelpProvider>
    <div className={`app section-${section} intro-${intro} quality-${quality}`}>
      {/* The planet: one persistent globe shared by every section. */}
      <div className="globe-frame">
      <div className={`globe-layer projection-${effectiveProjection}`} aria-hidden={intro === 'intro' ? 'true' : undefined}>
        <div className="globe-canvas" aria-hidden={effectiveProjection === '2d' ? 'true' : undefined}>
        <GlobeView
          ref={globeApi}
          selectedLocation={location}
          texture={texture}
          autoRotate={autoRotate}
          layers={section === 'predictions' || section === 'simulation' ? globeLayers : {}}
          showMarker={section !== 'agriculture'}
          onGlobeClick={handleGlobeClick}
          onZoom={handleGlobeZoom}
          quality={quality}
          onSlowFrames={handleSlowFrames}
        />
        </div>
        {effectiveProjection === '2d' && (
          <WorldMap
            ref={mapApi}
            initialView={mapStartView}
            selectedLocation={location}
            basemap={basemap}
            layers={section === 'predictions' || section === 'simulation' ? layers : {}}
            showMarker={section !== 'agriculture'}
            onMapClick={handleGlobeClick}
          />
        )}
        {intro === 'done' && (section === 'predictions' || section === 'simulation') && (
          <ProjectionToggle value={effectiveProjection} onChange={changeProjection} className="projection-toggle-floating" />
        )}
      </div>
      {/* Inside the frame so panels scrolling over the globe also cover the badge. */}
      {section === 'simulation' && intro === 'done' && <p className="globe-badge globe-badge-sim" role="note">{t('Simulación hipotética: no son datos reales')}</p>}
      {section === 'predictions' && intro === 'done' && <p className="globe-badge" role="note">{t('Proyección de un modelo climático: no son observaciones')}</p>}
      </div>

      {intro !== 'done' && <IntroScreen leaving={intro === 'entering'} onStart={start} />}

      <div className="chrome" inert={intro !== 'done'}>
        <header className="topbar">
          <button type="button" className="topbar-brand" onClick={() => changeSection('globe')} aria-label={t('AetherScope, ir al globo')}><Wordmark size={16} title="AetherScope" /></button>
          <AppNav section={section} onChange={changeSection} variant="top" />
          <div className="topbar-tools">
            {section !== 'agriculture' && !PAGE_SECTIONS.has(section) ? <LocationSearch onSelect={handleSearchSelect} /> : <span className="topbar-section">{sectionLabel}</span>}
            <QualitySwitch preference={qualityPref} effective={quality} onChange={changeQuality} />
            <LanguageSwitch />
          </div>
        </header>

        <main className="sections">
          {section === 'globe' && (
            <GlobeSection
              selection={selection}
              stage={{
                viewMode,
                globeAltitude: globeAltitude.current,
                texture,
                onTextureChange: setTexture,
                onMapClick: coords => selection.selectCoordinates(coords, 'map'),
                onShowMap: () => location && setViewMode('local'),
                onShowGlobe: showGlobe,
                onReset: resetView,
                projection: effectiveProjection,
                onProjectionChange: changeProjection,
                basemap,
                onBasemapChange: setBasemap
              }}
              analysisTab={analysisTab}
              onAnalysisTab={setAnalysisTab}
              onSubmitCoordinates={() => { const place = selection.submitManual(); if (place) focusGlobe(place); }}
              onLocate={() => selection.locate(focusGlobe)}
              onGoToPredictions={() => changeSection('predictions')}
            />
          )}
          {section === 'predictions' && (
            <PredictionsSection
              location={location}
              selection={selection}
              onLocate={() => selection.locate(focusGlobe)}
              onSubmitCoordinates={() => { const place = selection.submitManual(); if (place) focusGlobe(place); return place; }}
              globeApi={stageApi}
              onLayers={setLayers}
              onSelectLocation={coords => selection.selectCoordinates(coords, 'globe')}
            />
          )}
          {section === 'simulation' && <SimulationSection location={location} globeApi={stageApi} onLayers={setLayers} quality={quality} />}
          {section === 'agriculture' && <AgricultureSection />}
          {section === 'biodiversity' && (
            <Suspense fallback={<p className="eco-page eco-muted">{t('Cargando biodiversidad…')}</p>}>
              <BiodiversitySection />
            </Suspense>
          )}
          {section === 'ecolab' && (
            <Suspense fallback={<p className="eco-page eco-muted">{t('Cargando el laboratorio ecológico…')}</p>}>
              <EcoLabSection />
            </Suspense>
          )}
          {section === 'news' && (
            <Suspense fallback={<p className="news-page news-empty">{t('Cargando noticias…')}</p>}>
              <NewsSection quality={quality} />
            </Suspense>
          )}
        </main>

        <footer className="footer">
          <Wordmark size={11} title="AetherScope" />
          <span>{t('Coordenadas WGS84. Datos: Open-Meteo, NASA POWER, NASA NEX-GDDP-CMIP6, GBIF y SiB Colombia. Cartografía y nombres de lugar © colaboradores de OpenStreetMap.')}</span>
        </footer>

        <AppNav section={section} onChange={changeSection} variant="bottom" />
      </div>
    </div>
    </HelpProvider>
  );
}
