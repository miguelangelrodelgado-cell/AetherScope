# Metodología: Predicciones NASA y Simulación

## 1. Predicciones NASA (vista global)

### Datos
- Producto: NASA NEX-GDDP-CMIP6, modelo ACCESS-CM2. La realización (preferida r1i1p1f1) y la revisión del archivo se descubren en el catálogo THREDDS con la misma lógica que la serie de un punto (`resolveDatasetPaths` en `nexGddp.js`).
- Variable: `tasmax`, máxima diaria en kelvin. Conversión: °C = K − 273,15 (`kelvinToCelsius`, la misma función que usa la serie de un punto).
- Experimento por año: `historical` si el año es ≤ 2014; el escenario elegido (SSP2-4.5 o SSP5-8.5) si es ≥ 2015 (`experimentForYear`).
- Cobertura: 1950–2100, de 60° S a 90° N. Antes de 1950 no hay datos: el selector muestra 1900–1949 rayado y esos años no se pueden elegir.

### Por qué una lectura global distinta
La serie de un punto pide a NCSS un CSV por variable y año. Un mapa mundial hecho así necesitaría miles de solicitudes por año. La vista global lee, para cada año, **un único subconjunto con salto espacial del mismo archivo de NASA**:
1. Primero OPeNDAP binario (`/thredds/dodsC/…`): `.dds` para conocer las dimensiones y `.dods?tasmax[0:1:T−1][s/2:s:599][s/2:s:1439]`.
2. Si OPeNDAP falla por red, CORS o error del servidor, NCSS (`/thredds/ncss/grid/…?var=tasmax&horizStride=s&accept=netcdf`), el servicio que ya usa la serie de un punto, devolviendo NetCDF-3. NCSS empieza a muestrear en la primera celda del recuadro pedido (`south`, `west`), que se fija para leer exactamente las mismas celdas que OPeNDAP; un año NCSS con otras celdas se descarta y se vuelve a pedir.

Los endpoints de la serie de un punto no cambian. Ambos lectores (`dapBinary.js`, `netcdf3.js`) están escritos sin dependencias externas y tienen pruebas.

### Muestreo
Salto s = 40 celdas (una muestra cada 10°) o s = 20 (cada 5°). **Cada punto es el valor de una sola celda de 0,25°; no es el promedio del área de 10° o 5°.** Las celdas con valores de relleno no se dibujan ni se rellenan.

### Indicadores (por celda y año, con todos los días válidos)
| Indicador | Definición | Referencia |
|---|---|---|
| TXge35 | Días con máxima ≥ 35 °C | WMO ET-SCI / Climpact |
| TXx | Máxima diaria más alta del año | ETCCDI |
| TXm | Media de las máximas diarias | WMO ET-SCI / Climpact |

Días válidos: los que, ya en °C, están entre −100 y 80 °C (el mismo filtro de la serie de un punto).

### Niveles de riesgo (exploratorios)
Las definiciones de los indicadores son estándar; **los niveles son una clasificación exploratoria de AetherScope** para ordenar visualmente proyecciones de un solo modelo. No son alertas oficiales, ni umbrales sanitarios o de protección civil.

| Indicador | Moderado | Alto | Crítico |
|---|---|---|---|
| TXge35 (días/año) | 30–59 | 60–119 | ≥ 120 |
| TXx (°C) | 38–41,9 | 42–45,9 | ≥ 46 |
| TXm | sin niveles | | |

En el globo solo se marcan con un aviso los niveles alto y crítico (máximo 40 marcadores); el crítico parpadea suavemente salvo si el usuario prefiere movimiento reducido. Al seleccionar un aviso se muestran el nombre aproximado de la región (OpenStreetMap Nominatim, bajo demanda y como máximo una consulta por segundo), los tres indicadores, el año, el escenario, el nivel y la aclaración de que es una proyección de un modelo y no un evento en curso.

### Lo que esta vista no hace
- No es un ensamble multimodelo ni mide incertidumbre.
- No calcula anomalías: requieren una climatología de referencia (por ejemplo 1995–2014), lo que supone descargar 20 años completos más. Queda como trabajo pendiente.
- No usa la precipitación: duplicaría la descarga por año.

## 1b. Evaluación de cambios climáticos (desde 0.12.0-rc.1)

Modo por defecto de Predicciones NASA («Evaluar el cambio»). El modo anterior sigue disponible como «Valores del año», sin cambios.

### Pregunta que responde

¿El cambio simulado en la década elegida es mayor que las variaciones normales de un año a otro en ese lugar? Se separan tres cosas:

1. **Cambio en la simulación**: diferencia entre la media de la década y la media de 1981–2010.
2. **Señal frente a la variabilidad**: ese cambio dividido por la variabilidad interanual de la referencia.
3. **Posible implicación**: texto prudente según la categoría. El riesgo real depende también de la exposición y la vulnerabilidad (IPCC AR6), que AetherScope no mide.

### Datos

- Los mismos archivos diarios de NASA NEX-GDDP-CMIP6 (ACCESS-CM2, r1i1p1f1, v2.0) y la misma lectura OPeNDAP/NCSS con muestreo de una celda cada 10° (o 5°) que la vista global. Se añadió la variable `pr` con el mismo patrón de consulta; las consultas de `tasmax` no cambian.
- Conversiones idénticas a la serie de un punto: `tasmax` K − 273,15 = °C; `pr` kg m⁻² s⁻¹ × 86 400 = mm/día.
- Por celda y año: media de las máximas diarias (°C) y suma de la precipitación diaria (mm/año), con el número de días válidos. Los valores de relleno se descartan; nunca se completan.
- Periodo de referencia: **1981–2010** (30 años, todos en el experimento historical, común a los dos escenarios).
- Periodo evaluado: la **década** que contiene el año elegido (2041–2050, 2051–2060…). La década 2011–2020 une historical (hasta 2014) y el escenario (desde 2015).
- Caché: los resúmenes anuales se guardan en memoria y en IndexedDB del navegador. La referencia se descarga una sola vez. La primera descarga requiere confirmación del usuario y muestra el tamaño estimado (≈ 0,79 MB por año y variable a 10°).

### Estadística por punto

| Magnitud | Cálculo |
| --- | --- |
| Media de referencia | media de los años válidos de 1981–2010 |
| Media evaluada | media de los años válidos de la década |
| Anomalía (Δ) | media evaluada − media de referencia |
| Variación porcentual | Δ / media de referencia × 100; solo precipitación y solo si la referencia ≥ 100 mm/año. Nunca para temperatura en °C |
| Variabilidad (N) | desviación típica de los 30 valores anuales de referencia **tras quitar su tendencia lineal** (n − 2) |
| Dispersión | desviación típica sin quitar tendencia, rango mínimo–máximo de la referencia, desviación típica de la década |
| S/N | Δ / N |

Quitar la tendencia evita contar como «ruido» el calentamiento que ocurre dentro de 1981–2010; Hawkins et al. (2020) estiman el ruido como la desviación típica de los residuos tras restar la parte forzada.

### Clasificación (configurable en `src/science/changeEvaluation.js`)

| Categoría | Criterio inicial |
| --- | --- |
| Rojo — Señal de riesgo elevado | S/N ≥ 2 en la dirección evaluada |
| Naranja — Señal de atención | 1 ≤ S/N < 2 |
| Azul — Sin señal relevante detectada | S/N < 1 |
| Gris discontinuo — Evidencia insuficiente | < 24 de 30 años de referencia, < 8 de 10 años evaluados, años con < 350 días válidos, o referencia sin variabilidad |

- Temperatura máxima: solo cuentan los aumentos (`direction: 'increase'`). Un enfriamiento claro queda en azul y la ficha lo indica.
- Precipitación: cuentan aumentos y disminuciones (`direction: 'both'`, |S/N|).
- Los umbrales 1 y 2 siguen la terminología de Frame et al. (2017, *Nature Climate Change* 7:407–411) —S/N > 1 «inusual», > 2 «poco familiar», > 3 «desconocido»— usada por Hawkins et al. (2020, *GRL* 47:e2019GL086259). Son la configuración inicial de AetherScope, no umbrales universales de peligro.
- Cada punto se clasifica con sus propios datos; nada se asigna desde promedios.
- Con una distribución aproximadamente normal, S/N = 2 significa que un año típico de la década solo se alcanzaba en torno a 1 de cada 40 años de la referencia. La precipitación anual no siempre es normal.

### Resumen

- Conteo por categoría y puntos con datos insuficientes.
- Cambio medio de temperatura y de precipitación: **media simple de los puntos con datos suficientes**. No es un promedio ponderado por superficie (los puntos de latitudes altas pesan más de lo que ocupan); la ayuda muestra también la media ponderada por cos(latitud) de las mismas muestras como referencia. En precipitación, el porcentaje es el cambio de la media respecto a la media de referencia (cociente de medias).
- Solo celdas de tierra (el archivo no tiene valores sobre el océano).

### Limitaciones

- Un modelo y una realización: sin rango multimodelo, sin consenso entre modelos, sin prueba de significancia estadística.
- La variabilidad es la del modelo, estimada con 30 años.
- Valores de una celda de 0,25°, no promedios regionales; el mapa 2D (Mercator) no puede mostrar puntos por encima de ~85°.
- Solo medias anuales; no evalúa extremos diarios ni estacionalidad.
- No es una alerta oficial ni un pronóstico meteorológico.

## 1c. Capa térmica (desde 0.15.0-rc.1)

### Qué muestra
- **Temperatura proyectada** (°C): en «Evaluar el cambio», la media de la década evaluada de TXm (media anual de la temperatura máxima diaria) de cada punto, tomada de la evaluación (`evaluatedMean`, exige ≥ 8 años válidos). En «Valores del año», TXm del año seleccionado, o TXx si ese es el indicador; TXge35 es un recuento de días, no una temperatura, y en ese caso se muestra TXm.
- **Anomalía térmica** (°C): en «Evaluar el cambio», exactamente la diferencia de la evaluación (`delta` = década − 1981–2010, misma celda, misma variable, mismo método); los puntos «Evidencia insuficiente» quedan sin color. En «Valores del año», el valor del año menos la media 1981–2010 de la misma métrica y celda (años con ≥ 350 días válidos, al menos 24 años). Es la anomalía de un solo año e incluye la variabilidad de ese año.

### Datos
Solo NEX-GDDP-CMIP6 (ACCESS-CM2 r1i1p1f1), tasmax en K − 273,15, los mismos campos anuales y la misma caché (memoria → IndexedDB → conjuntos precalculados → THREDDS) que la vista global y la evaluación. La capa no hace consultas propias, salvo la referencia 1981–2010 en «Valores del año» cuando no está guardada: se pide permiso y se descarga una vez.

### Representación espacial
Las muestras son una celda de 0,25° cada 10° (≈ 1 100 km) o cada 5°. Se evaluaron cuatro opciones:
- *Ráster o textura global*: exige rellenar todo el planeta a partir de las muestras (interpolación) y cuesta memoria de GPU.
- *Malla o superficie interpolada*: con esa separación inventaría gradientes que no existen en los datos (montañas, costas, contraste tierra-océano).
- *Puntos coloreados*: ya existen en «Valores del año» y se confunden con los indicadores.
- *Polígonos por celda* (elegida): un recuadro del tamaño del espaciado de muestreo, centrado en cada muestra, coloreado con su valor. No crea resolución espacial, reutiliza la capa de polígonos del globo y la capa `fill` de MapLibre, y son ~160 (10°) o ~650 (5°) polígonos: ligero para equipos modestos.
El recuadro no es un promedio del área ni una medición: dentro de él la temperatura real puede variar mucho. Los recuadros se recortan a ±180° y ±89,9°; solo hay muestras sobre tierra.

### Colores
- Temperatura: escala fija (TXm −25…40 °C, TXx −10…50 °C) azul oscuro → azul claro → amarillo → naranja → rojo; fija para que décadas y escenarios sean comparables. Los valores fuera de escala usan el color del extremo y la leyenda lo cuenta.
- Anomalía: escala divergente centrada en 0 °C (azul más frío, casi blanco 0, rojo más cálido); extensión simétrica ±1, 2, 3, 4, 6, 8, 10 o 15 °C, la menor que contiene el 98 % de los valores.
- Transparencia (desde 0.15.1): las celdas son semitransparentes para que la textura de la Tierra y la cartografía sigan reconocibles; opacidad 0,42 «Encendida» y 0,26 «Ambas», igual en globo y mapa (`thermalStyle.js`). En el globo se dibujan sin iluminación, de modo que el color de cada celda es uniforme y corresponde a la escala; la leyenda muestra los colores sin transparencia.
- En «Ambas» la capa es más transparente y queda debajo: el riesgo se sigue leyendo solo por los símbolos; los puntos de color de «Valores del año» se ocultan para no confundir dos escalas de color.

### Limitaciones
- Un solo modelo; proyecciones, no observaciones.
- Muestras puntuales: la capa no describe el clima dentro de cada recuadro.
- El mapa 2D (Mercator) no muestra latitudes por encima de ~85°.

## 2. Simulación (hipotética)

La pestaña Simulación es un laboratorio visual. **No es un modelo físico ni climático**: no calcula transferencia de calor, atmósfera ni retroalimentaciones, y no modifica ningún dato de NASA ni de Open-Meteo.

- Punto de partida: la temperatura actual estimada por Open-Meteo para la ubicación (dato real, etiquetado como tal) o 15 °C si no se puede obtener.
- Valores que introduce el usuario: temperatura objetivo (−60 a 60 °C), humedad relativa (0–100 %), precipitación (0–100 mm/día) y radio de la región (100–2000 km).
- «Iniciar» lleva la temperatura mostrada hacia el objetivo a 6 °C por segundo; «Detener» la congela; «Restablecer» vuelve al punto de partida y a los valores por defecto. Con movimiento reducido, el cambio es inmediato.

Reglas visuales (`src/science/simulationRules.js`):

| Banda | Temperatura | Efecto |
|---|---|---|
| Congelamiento intenso | ≤ −20 °C | Blanco y azul hielo; capa de hielo opaca |
| Helada | −20 a 0 °C | Tonos fríos; escarcha translúcida |
| Templado | 0 a 30 °C | Sin efecto especial |
| Calor | 30 a 40 °C | Naranja |
| Calor extremo | 40 a 50 °C | Rojo y ondas de calor |
| Calor extremo hipotético | > 50 °C | Rojo muy oscuro y ondas intensas |

- Capa de hielo: opacidad proporcional al frío bajo 0 °C, completa a −30 °C.
- Ondas de calor: desde 35 °C, máximas a 55 °C.
- Lluvia (> 0 °C) o nieve (≤ 0 °C): proporcional a la precipitación, máxima a 50 mm/día.
- Bruma húmeda: con ≥ 30 °C y humedad ≥ 60 %.

Las bandas son categorías visuales, no umbrales fisiológicos ni oficiales. La interfaz muestra estas reglas dentro de la propia pestaña.
