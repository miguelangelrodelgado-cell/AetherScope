# Datos reutilizables: caché y conjuntos precalculados (0.13.0-rc.1)

## Qué se puede guardar

Las proyecciones de NEX-GDDP-CMIP6 para un mismo modelo, escenario, variable y año no cambian mientras NASA no publique otra revisión del archivo. Lo que AetherScope necesita para los puntos globales y su clasificación es pequeño: por celda muestreada y año, el resumen anual que ya calcula la vista global.

| Variable | Valores por celda y año |
| --- | --- |
| tasmax | txm (media de las máximas, °C), txx (°C), txge35 (días), days (días válidos) |
| pr | prTotal (mm/año), days |

Con muestreo cada 10° son unos 163 puntos de tierra: una década de una variable ocupa unos 45 kB (≈15 kB comprimida), frente a ~8 MB de archivos OPeNDAP.

No se guardan series diarias ni la serie de un punto (NCSS), que sigue consultándose a NASA como antes.

## Orden de lectura (services/annualFieldCache.js)

1. **Memoria** de la sesión.
2. **Este navegador (IndexedDB)**: lo descargado antes, de NASA o de un conjunto precalculado. Si el sitio publica una versión más nueva del conjunto, se sustituye.
3. **Conjunto precalculado** publicado con el sitio (`/data/nex/v1/…`, archivos estáticos servidos por Vercel), si el manifiesto lo incluye.
4. **NASA THREDDS** (OPeNDAP y, si falla, NCSS), como en 0.12.

Solo se descarga lo que pide la selección actual: un archivo por variable, experimento y década. Nunca se descargan todas las combinaciones a la vez.

## Conjuntos precalculados

- Se generan **fuera del navegador** con `node scripts/build-nex-datasets.mjs`, en un equipo con acceso a NASA THREDDS, usando el mismo código de la aplicación (`getNexGddpGlobalYear`): mismas solicitudes, conversiones y resúmenes. Después se publican con el sitio (carpeta `public/data/nex/v1`).
- Conjunto prioritario por defecto: referencia 1981–2010 y 2021–2100 para SSP2-4.5 y SSP5-8.5, tasmax y pr, cada 10°. `--set all` genera 1950–2100. El script reanuda lo que falte y se detiene si se pierde la conexión: nunca escribe un archivo con años faltantes por culpa de la conexión. Los años que NASA no tiene se listan como faltantes.
- Cada archivo guarda modelo, realización, variable, experimento, década, muestreo, revisión del archivo NASA, transporte y URL de cada año, versión del conjunto (`datasetVersion`), fecha de generación y generador.
- Precisión guardada: 0,0001 °C y 0,001 mm. Comprobado con datos simulados: la evaluación en vivo y la precalculada difieren como máximo en 0,00003 °C de anomalía y ninguna categoría cambia.
- `manifest.json` lista los archivos disponibles. Incluye los años 1951–2100 generados el 2026-12-26 con datos de NASA (50 archivos, 472 años de variable, 162 puntos cada 10°, sin años faltantes): el conjunto prioritario y, generadas aparte, las décadas 1951–1980 (`--from 1951 --to 1980`) y 2011–2020 (`--from 2011 --to 2020`), que une historical (hasta 2014) y cada escenario (desde 2015). Lo que no está en la lista (1950 y la malla de 5°) se sigue pidiendo a NASA THREDDS.
- Versionado: la ruta `v1` cambia si cambia el formato; `datasetVersion` cambia en cada generación. Las copias guardadas en el navegador con una versión anterior se sustituyen al leer la nueva.
- `vercel.json` hace que el manifiesto se revalide siempre y que los archivos se puedan reutilizar desde la caché del navegador y del CDN.

## Sin conexión

- Si los años necesarios están guardados o en el conjunto precalculado, la evaluación se muestra sin contactar con NASA, indicando de dónde salen los datos.
- Si faltan años y NASA no responde, la descarga se detiene sin insistir y se ofrece «Evaluar con los N años disponibles». Esa evaluación lleva un aviso, lista los años faltantes («no se rellenan») y los puntos sin años suficientes quedan como «Evidencia insuficiente». «Completar con NASA» la termina cuando vuelve la conexión.
- Si una combinación no tiene ningún dato guardado ni precalculado, se dice claramente y no se muestra nada inventado.

## Cómo se informa al usuario

El resumen lleva una etiqueta («Conjunto precalculado», «Datos guardados en este navegador», «Descargado ahora de NASA» o «Datos guardados y descargados ahora»), y «Datos utilizados» detalla cuántos años vienen de cada origen con sus fechas reales: generación del conjunto o descarga desde NASA. La vista «Valores del año» lo indica en su texto de procedencia. Nunca se presenta un dato guardado como recién descargado.
