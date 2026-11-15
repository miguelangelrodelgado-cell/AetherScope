import React from 'react';
import ExplorerStage from '../components/ExplorerStage.jsx';
import LocationPanel from '../components/LocationPanel.jsx';
import CurrentWeather from '../components/CurrentWeather.jsx';
import ModuleTabs from '../components/ModuleTabs.jsx';
import ClimateHistory from '../components/ClimateHistory.jsx';
import NasaPowerHistory from '../components/NasaPowerHistory.jsx';
import SourcesOverview from '../components/SourcesOverview.jsx';
import useCurrentWeather from '../hooks/useCurrentWeather.js';
import { useI18n } from '../i18n/index.jsx';

/** Home: globe exploration, place and current weather, observational analysis. */
export default function GlobeSection({ selection, stage, analysisTab, onAnalysisTab, onSubmitCoordinates, onLocate, onGoToPredictions }) {
  const { location } = selection;
  const { t } = useI18n();
  const weather = useCurrentWeather(location);
  const locationKey = location ? `${location.latitude},${location.longitude}` : 'none';

  return (
    <>
      <div className="workspace" id="explorer">
        <ExplorerStage {...stage} location={location} />
        <aside className="rail" aria-label={t('Lugar y condiciones actuales')}>
          <LocationPanel selection={selection} onSubmitCoordinates={onSubmitCoordinates} onLocate={onLocate} />
          {location && <CurrentWeather state={weather} />}
          {location && (
            <div className="rail-section">
              <button type="button" className="secondary-button full-width" onClick={onGoToPredictions}>{t('Ver proyecciones NASA de este punto')}</button>
            </div>
          )}
          <p className="rail-note">{t('La cartografía y los datos climáticos son capas independientes: cada fuente conserva su resolución y su cobertura temporal.')}</p>
        </aside>
      </div>

      <section className="section-below" id="analysis" aria-label={t('Análisis climático observado')}>
        {location ? (
          <ModuleTabs
            key={locationKey}
            initial={analysisTab}
            onChange={onAnalysisTab}
            tabs={[
              { id: 'history', label: t('Historial diario'), source: 'Open-Meteo Archive', render: () => <ClimateHistory location={location} /> },
              { id: 'monthly', label: t('Clima mensual'), source: 'NASA POWER', render: () => <NasaPowerHistory location={location} /> },
              { id: 'sources', label: t('Fuentes y método'), source: t('Procedencia de cada módulo'), render: () => <SourcesOverview /> }
            ]}
          />
        ) : (
          <div className="analysis-empty">
            <h2>{t('Análisis climático')}</h2>
            <p>{t('Elige un punto en el globo, busca un lugar o escribe coordenadas para consultar su historial diario y el clima mensual de NASA POWER. Las proyecciones hasta 2100 están en Predicciones NASA.')}</p>
          </div>
        )}
      </section>
    </>
  );
}
