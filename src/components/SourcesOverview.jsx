import React from 'react';
import { useI18n } from '../i18n/index.jsx';
import SavedClimateData from './SavedClimateData.jsx';

export const SOURCES = [
  {
    module: 'Tiempo actual',
    source: 'Open-Meteo Forecast API',
    href: 'https://open-meteo.com/en/docs',
    kind: 'Modelo meteorológico (estimación actual)',
    resolution: 'Depende del modelo que use el servicio en cada región',
    period: 'Condiciones del momento, zona horaria local'
  },
  {
    module: 'Historial diario',
    source: 'Open-Meteo Historical Weather API',
    href: 'https://open-meteo.com/en/docs/historical-weather-api',
    kind: 'Reanálisis y modelos',
    resolution: 'Celda de la cuadrícula del producto; coordenadas de respuesta visibles',
    period: 'Hasta 366 días por consulta; varios días de retraso'
  },
  {
    module: 'Clima mensual',
    source: 'NASA POWER, API mensual (comunidad AG)',
    href: 'https://power.larc.nasa.gov/docs/services/api/temporal/monthly/',
    kind: 'Modelado y asimilación (MERRA-2)',
    resolution: 'Aprox. 0,5° × 0,625° para variables meteorológicas',
    period: '1981 hasta el último año completo'
  },
  {
    module: 'Proyecciones',
    source: 'NASA NEX-GDDP-CMIP6 vía NCCS THREDDS',
    href: 'https://www.nccs.nasa.gov/data-collections/nex-gddp-cmip6/',
    kind: 'Simulación climática de un modelo (ACCESS-CM2), historical y SSP',
    resolution: '0,25° × 0,25° (aprox. 25 km); 60° S a 90° N',
    period: '1950–2014 historical; 2015–2100 SSP2-4.5 y SSP5-8.5'
  },
  {
    module: 'Predicciones NASA (vista global)',
    source: 'NASA NEX-GDDP-CMIP6 vía NCCS THREDDS (OPeNDAP o NCSS)',
    href: 'https://ds.nccs.nasa.gov/thredds/catalog/AMES/NEX/GDDP-CMIP6/catalog.html',
    kind: 'Simulación climática de un modelo; indicadores TXge35, TXx y TXm por año',
    resolution: 'Muestras de una celda de 0,25° cada 10° o 5° (no promedios de área)',
    period: '1950–2014 historical; 2015–2100 SSP2-4.5 y SSP5-8.5'
  },
  {
    module: 'Nombres de región (alertas)',
    source: 'OpenStreetMap Nominatim (geocodificación inversa)',
    href: 'https://operations.osmfoundation.org/policies/nominatim/',
    kind: 'Nombre aproximado de una coordenada, bajo demanda',
    resolution: 'Nivel de estado o país',
    period: 'Máx. 1 consulta por segundo (política de uso)'
  },
  {
    module: 'Simulación',
    source: 'Reglas visuales de AetherScope; punto de partida de Open-Meteo',
    href: 'https://open-meteo.com/en/docs',
    kind: 'Hipotética: valores introducidos por el usuario, no son datos',
    resolution: 'Región circular elegida por el usuario',
    period: '—'
  },
  {
    module: 'Búsqueda de lugares',
    source: 'Open-Meteo Geocoding API (GeoNames)',
    href: 'https://open-meteo.com/en/docs/geocoding-api',
    kind: 'Nomenclátor',
    resolution: 'Coordenadas del lugar en GeoNames',
    period: '—'
  },
  {
    module: 'Cartografía regional',
    source: 'OpenStreetMap, teselas raster con MapLibre GL JS',
    href: 'https://www.openstreetmap.org/copyright',
    kind: 'Referencia geográfica (no son datos climáticos)',
    resolution: 'Hasta zoom 19 del proveedor; no cambia la resolución de los datos',
    period: 'Uso sujeto a la política de teselas de la OSMF'
  },
  {
    module: 'Globo 3D',
    source: 'react-globe.gl con texturas de three-globe 2.45.6',
    href: 'https://github.com/vasturiano/three-globe',
    kind: 'Imagen de referencia del planeta',
    resolution: 'Textura ilustrativa',
    period: '—'
  }
];

/** One place that lists every source, so they are never presented as one system. */
export default function SourcesOverview() {
  const { t, tx } = useI18n();
  return (
    <section className="module" aria-labelledby="sources-title">
      <header className="module-header">
        <div>
          <h2 id="sources-title">{t('Fuentes y método')}</h2>
          <p>{t('Cada módulo conserva su fuente, su método y su resolución. Las series no se mezclan entre fuentes.')}</p>
        </div>
      </header>
      <div className="sources-table-wrap">
        <table className="sources-table">
          <thead><tr><th scope="col">{t('Módulo')}</th><th scope="col">{t('Fuente')}</th><th scope="col">{t('Tipo de dato')}</th><th scope="col">{t('Resolución espacial')}</th><th scope="col">{t('Cobertura temporal')}</th></tr></thead>
          <tbody>
            {SOURCES.map(item => (
              <tr key={item.module}>
                <th scope="row">{t(item.module)}</th>
                <td><a href={item.href} target="_blank" rel="noreferrer">{t(item.source)}</a></td>
                <td>{t(item.kind)}</td>
                <td>{t(item.resolution)}</td>
                <td>{t(item.period)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine-print">
        {tx('El mapa puede mostrar calles, ríos y poblaciones, pero los datos climáticos conservan la resolución de su cuadrícula. Para despliegues públicos con mucho tráfico conviene usar un proveedor de teselas propio o contratado, conforme a la {tiles}. Revisa también los {terms} antes de publicar o monetizar la plataforma.', {
          tiles: <a href="https://operations.osmfoundation.org/policies/tiles/" target="_blank" rel="noreferrer">{t('política de teselas de OpenStreetMap')}</a>,
          terms: <a href="https://open-meteo.com/en/terms" target="_blank" rel="noreferrer">{t('términos de Open-Meteo')}</a>
        })}
      </p>
      <SavedClimateData />
    </section>
  );
}
