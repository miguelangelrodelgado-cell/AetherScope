# Pruebas de GeoClimate 0.9.0-rc.1

Fecha: 14 de noviembre de 2026. Ubicación de referencia: Bogotá (4,60971° N, 74,08175° O).

Hay tres tipos de prueba, y se indican siempre por separado:

- **Real**: el código de los servicios de esta versión se ejecutó en un navegador (el navegador integrado de Claude, en el equipo del usuario) contra los servicios públicos reales.
- **Simulada**: `npm test` (26 pruebas, `node --test`) con respuestas falsas de `fetch`. Sirve para verificar el procesamiento interno, no sustituye una consulta real.
- **Estática / visual**: compilación de comprobación y capturas de la interfaz con el globo 3D y MapLibre **sustituidos por maquetas** y datos sintéticos (el entorno de trabajo no tenía acceso a npm).

## Lo que no se pudo ejecutar

El entorno de trabajo no tenía acceso a npm, así que **no se ejecutaron `npm install`, `npm run build` ni `npm run dev`**, y la interfaz completa con react-globe.gl y MapLibre reales no se abrió en un navegador. Por eso la versión es candidata (`0.9.0-rc.1`). La lista del final de este documento es lo que falta comprobar.

## 1. Instalación y compilación

| Prueba | Tipo | Resultado |
|---|---|---|
| `npm install` | — | **No ejecutada** (sin acceso a npm). |
| `npm run build` | — | **No ejecutada**. |
| `npm run dev` | — | **No ejecutada**. |
| Compilación de comprobación con esbuild y transformación JSX clásica (la de Vite por defecto); dependencias no instaladas marcadas como externas | Estática | 37 módulos, 0 errores, 0 avisos. |
| ESLint (`no-undef`, `no-unused-vars`, `no-unreachable`, `no-dupe-keys`, `no-redeclare`, `no-const-assign`) | Estática | Sin hallazgos. Solo aparecen 2 avisos de regla no encontrada por comentarios `react-hooks/exhaustive-deps`, igual que en v0.8.0. |
| `npm test` | Simulada | 26/26 superadas. |

## 2. Open-Meteo

| Prueba | Tipo | Resultado |
|---|---|---|
| Buscar «Bogotá» | Real | 8 resultados; el primero es Bogotá, Bogotá D.C., Colombia, 4,60971 / −74,08175, America/Bogota, 2582 m. Normalización correcta. |
| Meteorología actual | Real | 20,3 °C, «Nublado» (código 3), 2026-11-14T10:30 America/Bogota. Celda del modelo 4,6749 / −74,1133. Unidades leídas de la API: °C, %, mm, hPa, km/h, °. |
| Coordenadas inválidas (lat 95) | Real | Rechazadas antes de consultar: «Las coordenadas no son válidas…». |
| Historial de 30 días (9 oct–7 nov 2026) | Real | 30 filas, 30 días con precipitación, unidades °C y mm, zona America/Bogota, fechas devueltas iguales a las pedidas. |
| Historial de días recientes (8–13 nov) | Real | La API devolvió los 6 días. La interfaz mantiene el límite conservador de 5 días de retraso (véase la auditoría, H12). |
| Respuesta HTTP fallida (enero de 1930) | Real | Error con el motivo de la API: «Parameter 'start_date' is out of allowed range from 1940-01-01 to 2026-11-14». |
| Intervalo > 366 días | Real y simulada | Rechazado sin consultar. |
| HTTP 503, respuesta incompleta, cancelación | Simulada | Errores correctos; `AbortError` propagado. |
| Fechas del periodo = días con datos | Simulada | Superada (corrección H6). |

## 3. NASA POWER

| Prueba | Tipo | Resultado |
|---|---|---|
| Periodo válido 2016–2025 | Real | 120 meses, solo meses 1–12; **10 periodos anuales «13» excluidos** (corrección H1). Coordenadas de respuesta 4,61 / −74,082, 1790,38 m. |
| Parámetros | Real y simulada | T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M, WS10M; comunidad AG; formato JSON. |
| Unidades | Real | Leídas de la respuesta: T2M `C`, PRECTOTCORR `mm/day`, RH2M `%`, WS10M `m/s`. La interfaz muestra `C` como °C sin cambiar el valor. |
| Tratamiento de −999 | Simulada | Dato ausente: no entra en promedios y se cuenta. En la consulta real no hubo valores −999. |
| Año incompleto | Real | Una consulta directa a 2026 devuelve una serie parcial (11 claves). El servicio solo permite hasta el último año completo (2025) y rechaza 2026. |
| Error HTTP con mensaje de la API | Simulada | Se transmite el mensaje. |
| Regresión: periodo «13» en v0.8.0 | Simulada | La misma prueba **falla con el servicio original** y pasa con el nuevo. |

## 4. NASA NEX-GDDP-CMIP6 (THREDDS)

Modelo ACCESS-CM2, realización r1i1p1f1. En todas las consultas reales el catálogo anunció **archivos v2.0**, y fueron los que se usaron.

| # | Prueba | Tipo | Resultado |
|---|---|---|---|
| 1 | Década histórica 2001–2010 | **Real** | 10/10 años, 20/20 archivos, todos `historical`, en 231 s. Máxima diaria media 18,67 °C; precipitación anual media 1375 mm; 365/366 días (2004 y 2008 bisiestos). |
| 2 | Transición 2011–2020 | **Real** | 10/10 años: 2011–2014 `historical`, 2015–2020 `ssp245`, en 179 s. Realización r1i1p1f1 en los dos experimentos. |
| 3 | Década futura 2041–2050 | **Real, incompleta** | SSP2-4.5: 1/10 años (2041: 20,14 °C, 1159 mm); SSP5-8.5: 1/10 (2044). El resto falló por «Failed to fetch»: THREDDS dejó de responder después de unas 45 consultas seguidas, incluso a su catálogo raíz, mientras Open-Meteo y NASA POWER respondían. Volvió a responder minutos después. **No se inventó ningún año** y los fallos quedaron listados. Prueba reducida posterior: 2041 SSP5-8.5 correcto (20,53 °C, 1755 mm) y 2042 de nuevo con fallo de red. Simulada: superada. |
| 4 | Última década | **Real (reducida a 2099–2100)** | SSP2-4.5: 2099 21,94 °C / 2320 mm; 2100 21,78 °C / 1287 mm. 365 días en 2100 (no es bisiesto). La década completa 2091–2100 falló por la misma caída de THREDDS. Simulada: superada. |
| 5 | Cambio SSP2-4.5 ↔ SSP5-8.5 | **Real** | 2099–2100 SSP5-8.5: 25,20 / 25,17 °C, es decir, unos +3,3 °C sobre SSP2-4.5, coherente con el escenario de emisiones muy altas. Rutas `/ssp585/` verificadas en simulación. |
| 6 | Cambiar de ubicación durante una consulta | Simulada, real fallida | El componente se vuelve a montar con la nueva ubicación y cancela la consulta anterior. La consulta real posterior (Medellín, 2091) falló por la caída de red de THREDDS. |
| 7 | Cancelación | **Real** | Consulta 2091–2100 SSP5-8.5 cancelada al primer progreso: `AbortError: Solicitud cancelada`, 6 solicitudes hechas en total. |
| 8 | Archivo no disponible (404) | **Real** | NCSS para el año 2101 responde `404 FileNotFound`. En la simulación, un 404 en un año genera un fallo parcial y otros códigos (503) no prueban más revisiones. |
| 9 | Kelvin → °C | **Real** | Encabezado de THREDDS `tasmax[unit="K"]`. 294,42496 K → 21,275 °C (1 de enero de 2100). Promedio y máximo verificados con una serie constante simulada. |
| 10 | Precipitación | **Real** | Encabezado `pr[unit="kg m-2 s-1"]`. 4,6011e-5 → 3,975 mm/día. Suma anual (no promedio) verificada en simulación: 1 mm/día × 365 = 365 mm/año. |
| 11 | Sin datos inventados antes de 1950 | Simulada y por diseño | El servicio rechaza años < 1950 sin consultar; la línea temporal muestra 1900–1949 como «sin cobertura» y esos años no se pueden elegir. |
| — | Concurrencia | **Real** | Pico medido de 3 solicitudes NCSS simultáneas. |

Conclusión NEX: la conexión directa, el descubrimiento de catálogo y realización, la selección v2.0, el enrutamiento historical/SSP, las conversiones, la cancelación y el tratamiento de errores parciales funcionaron con datos reales. La cobertura completa de 2041–2050 y 2091–2100 queda pendiente por la inestabilidad de THREDDS ante muchas consultas seguidas (≈ 45 solicitudes NCSS). Para la interfaz se añadió una explicación en español para «Failed to fetch» y un botón «Volver a consultar el periodo» en los resultados parciales.

## 5. Interfaz (maquetas de globo y mapa)

Capturas automáticas con Playwright/Chromium a 1440 × 900 y 390 × 844, con datos sintéticos:

- Pantalla de entrada, entrada a la plataforma, buscador con teclado (Enter elige; la lista ya no se reabre), panel de lugar y tiempo actual.
- Pestañas Historial diario, Clima mensual, Proyecciones (periodo de transición, comparación de escenarios, periodo histórico con el escenario desactivado) y Fuentes.
- Control «Región», aviso de resolución cartográfica y base Oscuro/Original.
- Estado de fallo parcial NEX con detalle.
- Sin errores ni avisos de consola de React en el recorrido.

No se comprobó con las bibliotecas reales: el renderizado del globo (texturas, anillos del marcador, rotación en reposo), la transición por zoom a MapLibre, el aspecto real del mapa base «Oscuro» (pintura raster invertida), la atribución de OSM en pantalla ni el selector de coordenadas del mapa.

## 6. Lista de verificación pendiente (en el equipo del usuario)

1. `npm install` (regenera el lockfile) → `npm run build` → `npm run dev`.
2. Entrar desde la pantalla de bienvenida; recargar y comprobar que en la misma sesión no vuelve a aparecer.
3. Globo: carga, rotación lenta sin punto, clic para elegir un punto, anillos del marcador, texturas Satélite/Nocturna.
4. Buscar «Cartagena», elegir con Enter y comprobar el centrado.
5. Acercar el globo hasta que se abra el mapa; también con el control «Región». Hacer clic en otro punto y comprobar que se actualizan las coordenadas del panel. Bases Oscuro/Original. Volver con «Planeta». Atribución de OpenStreetMap visible.
6. Coordenadas manuales inválidas (lat 95) → mensaje; válidas → centrado.
7. Abrir las tres pestañas de datos y comprobar que muestran datos reales con sus fuentes.
8. Proyecciones: 2011–2020 con comparación; 2041–2050; 2091–2100. Si aparece un fallo parcial, usar «Volver a consultar el periodo».
9. Cambiar de ubicación mientras carga una década: la consulta anterior debe cancelarse.
10. Móvil (≈ 390 px) y teclado (Tab, flechas en pestañas, gráficos y línea temporal).
11. Si todo pasa, cambiar la versión a `0.9.0` en `package.json`.
