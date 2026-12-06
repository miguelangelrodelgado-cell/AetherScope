# AETHERSCOPE

*Observing Earth's Climate.* Antes llamado GeoClimate.

Una ventana interactiva al comportamiento climático del planeta: globo 3D, cartografía regional y datos de NASA POWER, NASA NEX-GDDP-CMIP6 y Open-Meteo, cada uno con su fuente, su método y sus limitaciones a la vista.

Versión: **0.25.0-rc.1** (candidata; **integración del simulador climático con la biodiversidad**: panel «Impacto ecológico» en Simulación y motor ecológico con seis resultados, ver `docs/LABORATORIO-ECOLOGICO.md`). 0.24 optimizó las descargas y amplió la biblioteca biológica (`docs/DESCARGAS.md`). 0.23 hizo la **renovación visual** (`docs/DISENO.md`). 0.22 añadió la **biodiversidad de Colombia y el laboratorio de simulación ecológica** (`docs/BIODIVERSIDAD.md`, `docs/LABORATORIO-ECOLOGICO.md`). 0.21 hizo la **auditoría de Predicciones NASA en móviles** (`docs/AUDITORIA-MOVIL-PREDICCIONES.md`). 0.20 hizo el **cambio de marca de GeoClimate a AETHERSCOPE** (`docs/DISENO.md`). 0.19 hizo el **rediseño final y la preparación para producción en Vercel** (`docs/PRODUCCION-VERCEL.md`). 0.18 añadió el **simulador de temperatura global** (`docs/SIMULADOR-GLOBAL.md`). 0.17 añadió **Noticias ambientales** (`docs/NOTICIAS.md`). 0.16 añadió la optimización de rendimiento y los niveles de calidad gráfica (`docs/RENDIMIENTO.md`). La integración NASA de 0.10.0-rc.3 se verificó con datos reales. 0.11 añadió la ayuda «¿Qué significa?», 0.12 la evaluación de cambios y el mapa 2D, 0.13 los datos reutilizables y la ubicación en Predicciones, y esta candidata añade la interfaz en **español e inglés** (selector ES | EN). Las versiones 0.8.0 y 0.9.0-rc.1 se conservan en sus ZIP originales.

## Instalación y ejecución

Requisitos: Node.js LTS (20 o posterior) y npm, con conexión a internet.

```bash
npm install      # instala dependencias y regenera package-lock.json (ver nota)
npm run dev      # servidor de desarrollo, normalmente http://localhost:5173
npm run build    # compilación de producción en dist/
npm run preview  # sirve la compilación
npm test         # pruebas de los servicios con respuestas simuladas (node --test)
node scripts/build-nex-datasets.mjs   # genera conjuntos precalculados desde NASA (ver docs/DATOS-PRECALCULADOS.md)
```

Nota: el `package-lock.json` heredado de v0.8.0 declara `maplibre-gl` pero no contiene su entrada, por lo que `npm ci` fallaría. Ejecuta `npm install` una vez y conserva el lockfile actualizado.

## Qué incluye

AetherScope se organiza en siete secciones; las cuatro primeras comparten **un único globo 3D persistente**:

1. **Globo**: exploración del planeta y cartografía regional con MapLibre (al acercar el globo o con «Región»), búsqueda mundial, coordenadas manuales, geolocalización, tiempo actual (Open-Meteo), historial diario (Open-Meteo Archive), clima mensual (NASA POWER) y la tabla de fuentes.
2. **Predicciones NASA**, con dos modos:
   - **Evaluar el cambio** (por defecto): compara la década elegida con 1981–2010 en cada punto de la rejilla (163 puntos de tierra a 10°) para la temperatura máxima o la precipitación anual, y clasifica cada punto en rojo (señal de riesgo elevado), naranja (atención), azul (sin señal relevante) o gris (evidencia insuficiente) según cuántas veces supera el cambio a la variabilidad entre años. Incluye leyenda «¿Qué significa cada punto?», ficha por punto con explicación en tres pasos y limitaciones, y resumen general.
   - **Valores del año**: indicadores de calor (TXge35, TXx, TXm) del año elegido con avisos exploratorios de umbral fijo (como en 0.10).
   Un bloque compacto de ubicación permite usar el GPS del dispositivo (📍 Usar mi ubicación, solo al pulsarlo) o escribir latitud y longitud, con el mismo sistema de ubicación del resto de la aplicación.
   Ambos usan el selector de años 1950–2100, los escenarios SSP2-4.5 y SSP5-8.5 y la serie anual 1950–2100 del punto elegido.
3. **Simulación**: laboratorio hipotético donde el usuario cambia temperatura, humedad, precipitación y radio, y el planeta reacciona según reglas visuales transparentes. No son datos reales.
4. **Agricultura**: sección reservada, sin funciones todavía.
5. **Biodiversidad y riesgo ambiental** (0.22): fauna y flora registradas en Colombia según GBIF y SiB Colombia, con la categoría nacional de amenaza (Resolución 0126 de 2024), la global de la UICN, fotos con licencia abierta y la evidencia de sensibilidad climática disponible. Empieza en La Loma y El Paso (Cesar) y admite cualquier departamento o municipio. Otros países aparecen como «Próximamente», sin consultas. Detalle: [docs/BIODIVERSIDAD.md](docs/BIODIVERSIDAD.md).
6. **Laboratorio de simulación ecológica** (0.22): escenarios hipotéticos de temperatura, lluvia y humedad para una zona; cada especie queda como Estable, Estrés potencial, Riesgo elevado o Evidencia insuficiente según límites térmicos medidos (GlobTherm) y envolventes climáticas estimadas de sus registros. Funciona sin red una vez preparada la zona. Son resultados de simulación, no advertencias reales. Detalle: [docs/LABORATORIO-ECOLOGICO.md](docs/LABORATORIO-ECOLOGICO.md).
7. **Noticias ambientales** (0.17).

El contrato de datos para futuros sensores (PMS5003, BME280) está definido pero no conectado: [docs/IOT-CONTRATO.md](docs/IOT-CONTRATO.md).

En Globo, Predicciones y Simulación se puede alternar entre **globo 3D y mapa 2D** (MapLibre, misma cartografía OpenStreetMap que la vista regional). Ambos muestran las mismas capas, colores y símbolos; la ubicación, los filtros y la ficha abierta se conservan al cambiar.

La interfaz está en **español (predeterminado) e inglés**: selector ES | EN en la barra superior, sin recargar y sin perder la ubicación ni los resultados; el idioma se recuerda en el navegador. Arquitectura y cómo añadir textos o idiomas: [docs/IDIOMAS.md](docs/IDIOMAS.md).

La pantalla de inicio muestra el nombre a un lado y el planeta junto al borde opuesto; «Comenzar» hace girar el planeta y lo lleva al centro. Hay diseño para escritorio y teléfono (menú inferior, paneles apilados, controles táctiles) y una variante de movimiento reducido.

Junto a cada indicador de Predicciones NASA hay una ayuda **«¿Qué significa?»** con definición sencilla, ejemplo, interpretación del valor en pantalla y ficha científica (unidades, método, fuente y limitaciones). Arquitectura y cómo extenderla a otras secciones e idiomas: [docs/AYUDA-CONTEXTUAL.md](docs/AYUDA-CONTEXTUAL.md).

Los resúmenes anuales de NASA se reutilizan: memoria, este navegador (IndexedDB), conjuntos precalculados publicados con el sitio y, solo si faltan, NASA THREDDS. La interfaz indica siempre de dónde salen los datos y su fecha. Detalle en [docs/DATOS-PRECALCULADOS.md](docs/DATOS-PRECALCULADOS.md).

La evaluación de cambios está documentada en la sección 1b de la metodología. La metodología de Predicciones y Simulación está en [docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md](docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md).

## Estructura

```
src/
  main.jsx, App.jsx                capa del globo, navegación, secciones
  sections/                        GlobeSection, PredictionsSection, SimulationSection, AgricultureSection,
                                   NewsSection, BiodiversitySection, EcoLabSection
  coverage/                        países y zonas disponibles o «Próximamente», ecosistemas (0.22)
  biodiversity/                    modelo de especie, licencias, caché, cliente HTTP y adaptadores
                                   (sources/gbif, checklists, inaturalist) (0.22)
  ecosim/                          motor de simulación ecológica, envolventes y preparación de datos (0.22)
  iot/                             contrato de datos de sensores, sin conexión (0.22)
  hooks/                           useLocationSelection, useCurrentWeather, useGlobalProjection, useChangeEvaluation, useElementWidth
  services/                        geocoding, weather, historicalWeather, nasaPower, nexGddp (serie de un punto),
                                   nexGddpGlobal (campo global tasmax y pr), annualFieldCache (caché de resúmenes anuales),
                                   nexDatasets (conjuntos precalculados), coordinates (validación),
                                   dapBinary y netcdf3 (lectores), reverseGeocoding
  i18n/                            traducción: core.js, index.jsx (useI18n), en.js (diccionario inglés)
  content/help/, content/evaluation/  textos de la ayuda y de las fichas de evaluación (es, en)
  science/                         heatIndicators (indicadores y niveles), changeEvaluation (anomalía, variabilidad,
                                   S/N y clasificación), simulationRules (reglas visuales)
  components/
    brand/, charts/, ui/, predictions/, help/, evaluation/ (leyenda, resumen, ficha, símbolos), map/ (WorldMap 2D, basemap compartido)
    IntroScreen, AppNav, GlobeView, ExplorerStage, LocalMap, LocationSearch, LocationPanel,
    CurrentWeather, ModuleTabs, ClimateHistory, NasaPowerHistory, NexGddpProjection, SourcesOverview
  styles/                          tokens, base, wordmark, intro, layout, modules, charts, sections, help, evaluation, map, i18n
tests/                             pruebas de servicios y reglas (node:test, fetch simulado)
scripts/build-nex-datasets.mjs     generador de conjuntos precalculados (se ejecuta fuera del navegador)
public/data/nex/v1/                conjuntos precalculados y manifest.json (vacío hasta generarlos)
public/data/biodiversity/          lista oficial de especies amenazadas (Res. 0126/2024) y límites GlobTherm (0.22)
public/data/climate/               climatología NASA POWER del Neotrópico para envolventes (0.22)
docs/                              auditorías, diseño, metodología, pruebas
```

No se añadió ninguna dependencia (los lectores OPeNDAP y NetCDF-3 son propios). Los servicios no requieren claves; si en el futuro una API necesitara una clave secreta, debe ir en un backend, nunca en el código del navegador.

## Fuentes y atribución

- Geocodificación: [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api), basada en GeoNames.
- Meteorología actual: [Open-Meteo Forecast API](https://open-meteo.com/en/docs).
- Historial diario: [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) (reanálisis y modelos).
- Clima mensual: [NASA POWER Monthly API](https://power.larc.nasa.gov/docs/services/api/temporal/monthly/). Las variables meteorológicas se basan en MERRA-2; véase la [documentación de fuentes meteorológicas](https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/).
- Nombres de región en los avisos: [OpenStreetMap Nominatim](https://nominatim.org/), © colaboradores de OpenStreetMap, bajo demanda y conforme a su [política de uso](https://operations.osmfoundation.org/policies/nominatim/).
- Proyecciones: [NASA NEX-GDDP-CMIP6](https://www.nccs.nasa.gov/data-collections/nex-gddp-cmip6/) mediante el [catálogo THREDDS de NASA NCCS](https://ds.nccs.nasa.gov/thredds/catalog/AMES/NEX/GDDP-CMIP6/catalog.html); [nota técnica v2](https://www.nccs.nasa.gov/wp-content/uploads/2025/06/NEX-GDDP-CMIP6-v2-Tech_Note.pdf). El [catálogo de Google Earth Engine](https://developers.google.com/earth-engine/datasets/catalog/NASA_GDDP-CMIP6) se cita solo como referencia de variables y escenarios; la aplicación no lo usa.
- Globo 3D: [react-globe.gl](https://github.com/vasturiano/react-globe.gl); texturas de [three-globe](https://github.com/vasturiano/three-globe) 2.45.6.
- Cartografía: [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) y © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright). El servidor estándar de teselas tiene una [política de uso](https://operations.osmfoundation.org/policies/tiles/); para despliegues públicos con mucho tráfico configura un proveedor propio o contratado.
- Tipografía: Archivo (Google Fonts), con fuentes del sistema como respaldo.

- Descripciones de especies (0.24): resúmenes de Wikipedia (CC BY-SA) servidos por iNaturalist; distribución y hábitat de las listas de especies publicadas en GBIF, cada una con su fuente.
- Biodiversidad (0.22): [GBIF.org](https://www.gbif.org) (registros, taxonomía, nombres, fotos; cada registro con la licencia de su conjunto de datos), incluidos los datos publicados por [SiB Colombia](https://biodiversidad.co); MinAmbiente, Resolución 0126 de 2024 ([doi:10.15472/frowz3](https://doi.org/10.15472/frowz3), CC0); Lista Roja de la UICN vía GBIF (uso no comercial); Catálogo de Plantas y Líquenes de Colombia ([doi:10.15472/7avdhn](https://doi.org/10.15472/7avdhn), CC BY); [iNaturalist](https://www.inaturalist.org) (nombres y fotos con licencia abierta); GlobTherm ([doi:10.1038/sdata.2018.22](https://doi.org/10.1038/sdata.2018.22), CC0); Pizano y García (eds.) 2014, *El bosque seco tropical en Colombia*, Instituto Humboldt.
- Laboratorio ecológico (0.22): climatología [NASA POWER](https://power.larc.nasa.gov) (MERRA-2, 2001–2025) y NASA NEX-GDDP-CMIP6 (2005–2014).

Revisa los [términos de Open-Meteo](https://open-meteo.com/en/terms) antes de publicar o monetizar el proyecto.

## Alcance y precisión

Ningún módulo ofrece mediciones de una estación situada en el marcador. El tiempo actual es una estimación de modelo; el historial diario procede de reanálisis y modelos; NASA POWER representa una celda de aproximadamente 0,5° × 0,625° (MERRA-2); NEX-GDDP-CMIP6 es una simulación de un modelo en una celda de 0,25° (≈ 25 km). Las coordenadas de respuesta de cada servicio se muestran porque pueden diferir de las solicitadas.

La cartografía es una capa de referencia: que el mapa muestre calles no significa que los datos climáticos tengan esa resolución.

### Historial diario (Open-Meteo Archive)

Hasta 366 días por consulta. El archivo se publica con retraso: la interfaz propone por defecto los 30 días que terminan hace siete y limita la fecha final a cinco días atrás. El periodo mostrado corresponde a los días que realmente traen datos. La media del periodo es el promedio de las medias diarias; la precipitación acumulada suma los totales diarios disponibles (los días sin dato no se rellenan).

### Clima mensual (NASA POWER)

Servicio mensual de punto, comunidad Agroclimatology (AG), de 1981 al último año completo. Parámetros: T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M y WS10M; las unidades se leen de la respuesta. `PRECTOTCORR` es la **tasa media diaria del mes (mm/día)**, no el total mensual. El valor −999 es dato ausente. La API devuelve además un valor anual por año (periodo «13»), que se excluye de la serie mensual y se informa en la nota metodológica. Esta serie no se mezcla con Open-Meteo.

### Proyecciones (NASA NEX-GDDP-CMIP6)

Conexión directa con NASA NCCS THREDDS: catálogo XML (y HTML como alternativa) para descubrir la realización publicada (preferida `r1i1p1f1`) y el archivo anual de cada variable, priorizando la revisión más reciente que anuncie el catálogo (v2.0, v1.2, v1.1, v1.0 o sin sufijo); después, una solicitud NCSS por variable y año (`point=true`, `accept=csv`, `timeStride=1`) para la celda más cercana. Modelo ACCESS-CM2, un solo modelo (no es un ensamble multimodelo).

- Para cada año: experimento `historical` si es ≤ 2014, escenario SSP elegido si es ≥ 2015. La década 2011–2020 combina 2011–2014 historical con 2015–2020 del escenario.
- Periodos seleccionables: 1950 y 1951–1960 … 2091–2100 (máximo diez años por consulta).
- `tasmax`: °C = K − 273,15; promedio anual de las máximas diarias válidas y máxima diaria absoluta. `pr`: mm/día = kg m⁻² s⁻¹ × 86 400; suma anual en mm/año.
- La línea temporal muestra 1900–1949 como contexto **sin cobertura**: no se interpolan ni se fabrican datos.
- Máximo tres solicitudes simultáneas, caché de catálogos durante cada consulta, cancelación al cambiar de ubicación o periodo, progreso visible y errores parciales listados (un año al que le falte una variable no se completa). Los resultados se guardan por periodo y escenario mientras la ubicación no cambie, de modo que volver a un escenario o compararlos no repite descargas.
- Cobertura del producto: 60° S a 90° N.

Son simulaciones condicionadas a un escenario, no pronósticos meteorológicos ni certezas sobre el futuro.

### Predicciones NASA: vista global

Para cada año se lee un subconjunto con salto espacial del archivo diario de `tasmax`: una muestra de 0,25° cada 10° (o cada 5°). Primero por OPeNDAP binario; si falla, por NCSS en NetCDF-3. Por celda se calculan TXge35 (días ≥ 35 °C, ET-SCI), TXx (ETCCDI) y TXm, con la misma conversión K→°C y el mismo filtro de días válidos que la serie de un punto. Los puntos son muestras, no promedios de área. Los niveles de riesgo (moderado, alto, crítico) son una **clasificación exploratoria**, no alertas oficiales. Detalle y umbrales en `docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md`.

### Predicciones NASA: capa térmica (desde 0.15.0-rc.1)

Control «Capa térmica»: *Apagada* (mapa habitual), *Encendida* (solo el mapa térmico) o *Ambas* (mapa térmico debajo de los indicadores de riesgo, que siguen pulsables). Muestra la **temperatura proyectada** (TXm de la década en «Evaluar el cambio»; TXm o TXx del año en «Valores del año») o la **anomalía térmica** frente a 1981–2010 en la misma celda y con el mismo método. Usa solo los datos NEX-GDDP-CMIP6 ya cargados y la caché compartida; no hace consultas nuevas salvo la referencia 1981–2010 de «Valores del año», que pide permiso y queda guardada. Se dibuja **por celdas**: cada recuadro del tamaño del muestreo (10° o 5°) toma el valor de su celda de 0,25° muestreada; no se interpola. Escala fija en °C para la temperatura y centrada en 0 para la anomalía. Las celdas son semitransparentes (opacidad configurable en `src/components/predictions/thermalStyle.js`, igual en el globo y en el mapa) para que la Tierra y la cartografía sigan visibles. Detalle en `docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md` (§1c).

### Noticias ambientales (desde 0.17.0-rc.1)

Noticias recientes de NASA Earth Observatory, NOAA, UNEP, Carbon Brief, Mongabay, Mongabay Latam y ScienceDaily, leídas por la función de Vercel `api/news.js` (sin claves) y guardadas en la CDN y en el navegador. Titulares y resúmenes originales, sin traducción automática; temas asignados por palabras clave, sin atribuir causas. Detalle en `docs/NOTICIAS.md`.

### Simulación

Dos modos, ambos hipotéticos. **Planeta** (desde 0.18): el usuario elige un cambio de temperatura global (−2 a +6 °C respecto a 1850–1900 o al nivel actual) y ve un reparto ilustrativo por latitud sobre el globo y el mapa, con lo que el IPCC evalúa para ese nivel (`docs/SIMULADOR-GLOBAL.md`). **Región local**: valores hipotéticos introducidos por el usuario y traducidos a efectos visuales con reglas explícitas. No es un modelo físico, no modifica datos reales y no es una predicción.

## Historial de versiones

Véase [CHANGELOG.md](CHANGELOG.md). Las notas de v0.6.3 a v0.8.0 que estaban en este README se han trasladado allí sin cambios de contenido.
