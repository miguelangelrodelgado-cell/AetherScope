# Auditoría de GeoClimate Lab v0.8.0

Fecha: 14 de noviembre de 2026. Alcance: todo el código fuente, la documentación y las dependencias del ZIP `GeoClimate-Lab-v0.8.0.zip` (SHA-256 `bf2b27f9…dc1b`). La auditoría se hizo antes de modificar código; los hallazgos marcados como **confirmado en real** se comprobaron con consultas a los servicios reales desde un navegador.

## 1. Arquitectura

Aplicación de una sola página con React 19 y Vite 6, sin backend. No existe `vite.config.js`: Vite usa su configuración por defecto (todos los `.jsx` importan `React`, así que la transformación clásica de JSX funciona).

```
src/
  main.jsx            monta <App/> e importa styles.css
  App.jsx             estado global (ubicación, coordenadas manuales, geolocalización,
                      meteorología actual, modo globo/mapa) + todo el panel lateral
  styles.css          268 líneas, 7 capas acumuladas por versión (v0.2 … v0.8)
  components/
    GlobeView.jsx           react-globe.gl, texturas three-globe (unpkg, sin versión)
    LocalMap.jsx            MapLibre GL + teselas raster OSM
    LocationSearch.jsx      buscador con debounce de 450 ms y cancelación
    ClimateHistory.jsx      historial diario (Open-Meteo Archive) + 2 gráficos SVG
    NasaPowerHistory.jsx    NASA POWER mensual + 2 gráficos SVG
    NexGddpProjection.jsx   NEX-GDDP-CMIP6 + línea temporal + 2 gráficos SVG
  services/
    geocoding.js            Open-Meteo Geocoding
    weather.js              Open-Meteo Forecast (actual)
    historicalWeather.js    Open-Meteo Archive (diario, ≤ 366 días)
    nasaPower.js            NASA POWER monthly/point, comunidad AG
    nexGddp.js              NASA NCCS THREDDS: catálogos XML/HTML, realizaciones,
                            revisiones v2.0/v1.2/v1.1/v1.0/sin sufijo, NCSS CSV,
                            conversiones y resumen anual, concurrencia 3
```

Puntos fuertes: los servicios están bien separados de la interfaz, validan parámetros, usan `AbortSignal`, distinguen HTTP 404 de otros errores y no fabrican datos. Las notas de procedencia y las advertencias metodológicas ya estaban presentes.

Puntos débiles: `App.jsx` concentra estado, lógica de selección y el panel lateral completo; los tres módulos repiten el código de sus gráficos; la hoja de estilos acumula capas por versión con colores y tamaños inconsistentes.

## 2. Flujo de datos

| Módulo | Servicio | Disparo | Cancelación |
|---|---|---|---|
| Búsqueda | `searchLocations` | escritura, debounce 450 ms | sí |
| Tiempo actual | `getCurrentWeather` | cambio de ubicación | sí |
| Historial diario | `getHistoricalWeather` | ubicación o periodo | sí |
| NASA POWER | `getNasaPowerMonthly` | ubicación o años | sí |
| NEX-GDDP-CMIP6 | `getNexGddpProjection` | ubicación, década o escenario | sí |

Globo → mapa: con un punto activo, una altitud de cámara < 0,48 cambia a MapLibre; el globo permanece montado (oculto) para conservar su cámara.

## 3. Dependencias

| Paquete | package.json | package-lock |
|---|---|---|
| react / react-dom | ^19.0.0 | 19.3.1 |
| react-globe.gl | ^2.35.0 | 2.38.0 (three 0.187, three-globe 2.45.6) |
| lucide-react | ^0.468.0 | 0.468.0 |
| maplibre-gl | ^5.6.2 | **ausente** |
| vite / @vitejs/plugin-react | ^6.0.7 / ^4.3.4 | 6.4.5 / — |

## 4. Hallazgos

| # | Gravedad | Hallazgo | Estado en la nueva versión |
|---|---|---|---|
| H1 | Alta (científica) | **NASA POWER: el periodo «13» (valor anual) entra en la serie mensual.** La API mensual devuelve `YYYY13` con el valor anual de cada año; el filtro `/^\d{6}$/` lo acepta y se crea una fila con `month: 13`. Efectos: un punto extra por año en los gráficos, promedios del resumen que mezclan valores anuales con mensuales y, si ese valor fuera el máximo, un «mes más lluvioso» etiquetado como enero del año siguiente. **Confirmado en real** (Bogotá, 2023–2024: 26 claves, 2 de ellas `…13`). | Corregido en `nasaPower.js`: solo meses 01–12; se cuentan y se informan los periodos anuales excluidos. |
| H2 | Alta (funcional) | **NEX: la década por defecto no existe.** El estado inicial es `'2091-2100'`, pero las opciones son `1950-1959 … 2090-2099, 2100-2100`. Consecuencias: el módulo no consulta nada al abrirse, el `<select>` muestra «1950–1959» sin que esté seleccionado y elegir esa primera opción no dispara `onChange`. | Corregido: periodos `1950`, `1951–1960 … 2091–2100` (cubren 1950–2100 sin solaparse y coinciden con las décadas del contrato científico). |
| H3 | Media | **Décadas del código distintas de las documentadas.** README y contrato hablan de 2001–2010, 2011–2020 (transición) y 2091–2100; el código usaba 2000–2009, 2010–2019, 2090–2099. | Alineado con la documentación (véase H2). |
| H4 | Media | **package-lock.json desincronizado:** declara `maplibre-gl` en la raíz pero no contiene su entrada; `npm ci` fallaría. | Pendiente: requiere `npm install` con red (no disponible en el entorno de trabajo). Documentado. |
| H5 | Media | **README desactualizado:** dice que la cartografía de alta resolución «todavía no está integrada» (sí lo está con MapLibre) y que la concurrencia NEX es de «cuatro» solicitudes (el código usa tres). Además, atribuye MERRA-2 a la lista de fuentes de NEX. | Corregido en el README. |
| H6 | Baja | Historial: `startDate`/`endDate` se tomaban de `daily.time` aunque los primeros o últimos días se descartaran por falta de datos. | Corregido: fechas de las filas válidas; también se devuelven las fechas solicitadas. |
| H7 | Baja | Buscador: al elegir un resultado se escribe su nombre en el campo y eso lanza otra búsqueda que vuelve a abrir la lista. | Corregido. |
| H8 | Baja | Texturas del globo cargadas desde `unpkg.com/three-globe/...` sin versión: podrían cambiar. **Comprobado en real:** hoy redirigen a `three-globe@2.45.6`, la misma del lockfile. | Fijadas a `@2.45.6`. |
| H9 | Baja | Mensaje de error NEX afirmaba que la distribución de v2.0 por THREDDS «no está confirmada». **Comprobado en real:** el catálogo publica hoy `…_v2.0.nc` para ACCESS-CM2. | Mensaje neutral: la revisión depende del catálogo. |
| H10 | Baja | Etiquetas de desarrollo en la interfaz: «LABORATORIO · V0.8.0», lista «EN ESTA VERSIÓN», «LABORATORIO DE APRENDIZAJE». | Retiradas. |
| H11 | Informativo | NEX: al pedir la comparación de escenarios en una década de transición, los años 2011–2014 (historical) se descargan dos veces, porque el servicio exige la década completa. | Aceptado y documentado; evita cambiar la lógica del servicio. |
| H12 | Informativo | El archivo de Open-Meteo devolvió en real datos hasta el día anterior; la interfaz mantiene el límite conservador de cinco días de retraso. | Sin cambios. |

## 5. Riesgos

- Dependencia de servicios públicos sin clave: disponibilidad y límites de uso fuera de nuestro control. Las teselas de OSM no son aptas para tráfico alto (política de la OSMF).
- NEX descarga 20 series anuales por década: tiempos de espera largos y presión sobre THREDDS; la concurrencia de 3 se mantiene.
- Fuentes de Google Fonts y texturas de unpkg: requieren red; hay tipografías de respaldo del sistema.

## 6. Oportunidades aprovechadas en el rediseño

Componentes de gráfico compartidos (sin dependencias nuevas), procedencia visible y uniforme en cada módulo, caché por escenario en NEX para comparar sin repetir descargas, pestañas que solo montan un módulo al abrirlo (evita disparar consultas a NASA al seleccionar un punto) y pruebas automáticas de servicios con `node --test`.
