# Pruebas de GeoClimate 0.10.0-rc.1

Fecha: 14 de noviembre de 2026. Las pruebas de 0.9.0-rc.1 están en `PRUEBAS-0.9.0-rc.1.md`.

Tipos de prueba:
- **Real**: código ejecutado en el navegador integrado de Claude (equipo del usuario) contra servicios públicos reales.
- **Simulada**: `npm test` con respuestas falsas.
- **Estática / visual**: compilación de comprobación y recorridos automáticos de la interfaz con Playwright/Chromium, con el globo y MapLibre **sustituidos por maquetas** y datos sintéticos.

## Resumen
- `npm test`: **41/41** (26 de la versión anterior + 15 nuevas).
- Compilación de comprobación (JSX clásico, como Vite): 53 módulos, 0 errores.
- ESLint (reglas de corrección): sin hallazgos; solo 7 avisos de «regla react-hooks no encontrada» por comentarios de desactivación.
- Recorridos de interfaz a 1440 × 900, 768 × 1024 y 390 × 844: sin errores de consola y sin desplazamiento horizontal.
- **No ejecutadas:** `npm install`, `npm run build`, `npm run dev` (sin acceso a npm en el entorno de trabajo).
- **No verificada con datos reales:** la vista global de Predicciones NASA. NASA THREDDS (`ds.nccs.nasa.gov`) no respondió desde la red del usuario en toda la sesión: catálogo, OPeNDAP y apertura directa en el navegador fallaron, mientras Open-Meteo, NASA POWER y Nominatim respondían.

## 1. Pantalla de inicio y navegación

| Prueba | Tipo | Resultado |
|---|---|---|
| Composición: nombre a la izquierda y globo junto al borde derecho; en móvil, nombre arriba y globo abajo | Visual | Correcta (capturas `0-intro`). |
| COMENZAR: el globo empieza a girar, se desplaza al centro, el texto se desvanece y aparece la navegación | Visual | Correcto (capturas `1-entering` y `2-home`); transición de 1,8 s. |
| Movimiento reducido | Visual (Playwright `reducedMotion`) | Entrada inmediata, sin parpadeo de avisos, simulación sin rampa. Se encontró y corrigió un fallo: el botón COMENZAR quedaba invisible con movimiento reducido. |
| Cuatro secciones; menú inferior en móvil | Visual | Correcto. |
| Sin desplazamiento horizontal | Visual | 0 px en las tres resoluciones. Se corrigieron tres desbordes en móvil: el gráfico se dibujaba con 720 px antes de medir su contenedor; la etiqueta «2100» del selector de años; y la línea temporal del módulo NEX ensanchaba su cuadrícula (este último ya estaba en 0.9.0-rc.1). |
| Zoom automático al enfocar campos en móvil | Visual | Corregido: campos de 16 px en móvil. |

## 2. Predicciones NASA

| Prueba | Tipo | Resultado |
|---|---|---|
| Lector OPeNDAP binario (DDS, XDR, Grid con mapas) | Simulada | Superada. |
| Lector NetCDF-3 (variables de registro, coordenadas, atributos) | Simulada | Superada. |
| Indicadores por celda: TXm, TXx, TXge35 (35 °C cuenta), celdas de relleno omitidas, longitudes 0–360 → −180–180 | Simulada | Superada. |
| Año ≤ 2014 → historical; ≥ 2015 → SSP; restricción con salto `[0:1:T−1][20:40:599][20:40:1439]` | Simulada | Superada. |
| Años sin cobertura (1949, 2101) rechazados sin consultar | Simulada | Superada. |
| Si OPeNDAP falla por red, se usa NCSS y se declara en la procedencia; si fallan ambos, error con los dos motivos y sin datos | Simulada | Superada. |
| Umbrales exploratorios (límites inclusivos, TXm sin niveles) | Simulada | Superada. |
| Cambio rápido de año: una solicitud cancelada dejaba promesas rechazadas en la caché de catálogo y el año siguiente quedaba cargando para siempre | Visual | Encontrado y corregido. |
| Mientras carga un año no se muestra el campo de otro año | Revisión de código | Correcto. |
| Selector de años: arrastre, botones, teclado; 1900–1949 no seleccionable | Visual | Correcto. |
| Avisos en el globo, lista y detalle (nombre, indicador, valor, año, escenario, nivel) | Visual (datos sintéticos) | Correcto. |
| Nominatim real: Bogotá → «Bogotá, Distrito Capital, Colombia»; Sahara → «Tamanrasset, Argelia»; océano → «Unable to geocode», que se muestra como región sin nombre | **Real** | Correcto. |
| **Lectura global real desde THREDDS (OPeNDAP o NCSS)** | **Real** | **No ejecutada: servidor inaccesible.** |
| Serie de un punto (módulo NEX trasladado) | Simulada (12 pruebas) | Superada; las pruebas reales son las de 0.9.0-rc.1. |

## 3. Simulación

| Prueba | Tipo | Resultado |
|---|---|---|
| Bandas, efectos (hielo, calor, lluvia, nieve, bruma), color continuo | Simulada | Superada. |
| Polígono geodésico: cerrado y con radio correcto (error < 1 km a 500 km) | Simulada | Superada. |
| Rampa hacia el objetivo sin sobrepasarlo | Simulada | Superada. |
| Iniciar, Detener y Restablecer; calor (45 °C) y frío (−35 °C) | Visual | Correcto. |
| Etiquetado «hipotético» en el panel y sobre el globo | Visual | Correcto. |
| Temperatura de partida de Open-Meteo | Real en 0.9.0-rc.1 (mismo servicio) | Sin cambios en el servicio. |

## 4. Funciones conservadas (recorrido de regresión)
Búsqueda, coordenadas manuales, geolocalización, globo con texturas, cambio a MapLibre por zoom y con «Región», tiempo actual, historial diario, NASA POWER, Fuentes y método, serie NEX de un punto: presentes y sin errores en los recorridos. Las 26 pruebas de servicios anteriores siguen pasando.

## 5. Verificación pendiente en el equipo del usuario
1. `npm install` → `npm run build` → `npm run dev`.
2. Inicio: COMENZAR y transición con el globo real (posición final del planeta, sin saltos).
3. Predicciones NASA con THREDDS accesible: abrir 2050 SSP2-4.5 a 10°; revisar en la procedencia si se usó OPeNDAP o NCSS; probar 2014 frente a 2015, SSP5-8.5 y la densidad de 5°; anotar el tiempo de carga.
4. Hacer clic en un aviso y comprobar el detalle y el botón «Ver la serie 1950–2100».
5. Simulación con el globo real: polígonos, capa de hielo y anillos.
6. Teléfono real: gestos sobre el globo, selector de años con el dedo, menú inferior.
7. Si todo pasa, cambiar la versión a `0.10.0`.

---

## 0.11.0-rc.1 — ayuda contextual (14 de noviembre de 2026)

| Prueba | Resultado |
| --- | --- |
| `npm test` (56 pruebas: servicios, NASA con respuestas simuladas, simulación, THREDDS, integridad de la ayuda) | 56 correctas |
| Compilación completa (62 módulos) | sin avisos |
| ESLint sobre `src` y `tests` | sin avisos nuevos |
| URL de la serie NEX-GDDP-CMIP6 comparadas con 0.9.0-rc.1 | idénticas |
| `src/services` y `src/science` comparados con 0.10.0-rc.3 | sin diferencias |
| Escritorio 1440×900 y teléfono 390×844: abrir ayuda de indicador del globo, de tarjeta de la serie, de la franja de fuentes | correcto; panel dentro de pantalla; hoja inferior en teléfono |
| Interpretación con el valor en pantalla (máxima diaria media 2091–2100, resolución en la latitud elegida) | coincide con lo mostrado |
| Esc cierra y devuelve el foco; toque fuera cierra; «Ver también» y «Volver» | correcto |
| Desbordamiento horizontal, errores de consola, flujos anteriores (inicio, globo, predicciones, simulación, movimiento reducido) | 0 px, ninguno, sin regresiones |

Estas comprobaciones de interfaz usan respuestas NASA simuladas. Las consultas reales a NASA THREDDS no se repitieron en esta etapa porque no se modificó ningún servicio; la última verificación real es la del usuario sobre 0.10.0-rc.3.

---

## 0.12.0-rc.1 — evaluación de cambios y mapa 2D (14 de noviembre de 2026)

| Prueba | Resultado |
| --- | --- |
| `npm test` (75 pruebas; nuevas: estadística y clasificación, precipitación global, caché anual, textos de la ficha, ayuda) | 75 correctas |
| Compilación completa (76 módulos) y ESLint | sin avisos nuevos |
| URL de la serie NEX comparadas con 0.9.0-rc.1; consulta OPeNDAP de tasmax (prueba existente con la URL exacta) | idénticas |
| `nexGddp.js` y `threddsRequest.js` frente a 0.10.0-rc.3 | sin diferencias |
| Cálculos: media, desviación típica, tendencia, anomalía, S/N, porcentaje, umbrales 1/2, dirección (temperatura solo aumentos, precipitación ambas), datos insuficientes, años faltantes no rellenados, medias simple y ponderada | verificados con casos de valor conocido |
| Primera visita: no se descarga nada sin confirmar; aviso con 40 archivos y tamaño | correcto |
| Evaluación 2041–2050 SSP2-4.5 y SSP5-8.5, 2091–2100 y 1971–1980 (histórica): la clasificación cambia con el periodo y el escenario | correcto |
| Cambiar a precipitación: 84 solicitudes (40 años × .dds + .dods + catálogo); volver a temperatura: 0 solicitudes | correcto |
| Ficha: muestra los datos del punto pulsado y lo sigue al cambiar de década o indicador | correcto |
| Datos insuficientes (celda con 11 años sin datos en la referencia): gris, sin categoría | correcto |
| 2D: mismos símbolos y conteos que el resumen (salvo puntos > 85°, avisados); selección desde el mapa, anillo, ubicación verde, filtros conservados, globo en pausa; volver a 3D | correcto |
| 2D en «Valores del año» (puntos y avisos) y en Simulación (polígono) | correcto |
| Escritorio 1440×900 y teléfono 390×844: sin desbordamiento horizontal ni errores de consola; en teléfono la ficha se desplaza a la vista | correcto |
| Flujos anteriores (inicio, globo, valores del año, simulación, agricultura, movimiento reducido, ayuda) | sin regresiones |

Las pruebas de interfaz usan respuestas NASA simuladas y sustitutos de react-globe.gl y MapLibre (no instalables en este entorno). Pendiente en un navegador con dependencias y conexión a NASA: comprobar el mapa MapLibre real, la ocultación de marcadores en la cara oculta del globo y una evaluación completa con datos reales (163 puntos).

---

## 0.13.0-rc.1 — mapa 2D, datos reutilizables y ubicación (14 de noviembre de 2026)

Las pruebas de interfaz reproducen ahora la regla real de MapLibre que coloca los marcadores (`.maplibregl-marker { position: absolute; top: 0; left: 0 }`) y su forma de moverlos con `transform`. Con esa regla, la versión 0.12 dejaba **6 de 321** marcadores dentro del mapa. Con la corrección, todos.

| Prueba | Resultado |
| --- | --- |
| `npm test` (83 pruebas; nuevas: conjuntos precalculados, orden de la caché, sin conexión, coordenadas) | 83 correctas |
| Compilación completa (80 módulos), ESLint (src, tests, scripts) | sin avisos nuevos |
| URL de la serie NEX frente a 0.9.0-rc.1; servicios NASA y fórmulas frente a 0.12 | idénticos |
| 3D y 2D con SSP2-4.5 y SSP5-8.5, 2041–2050, 2091–2100 y 1971–1980 | mismos puntos y categorías que el resumen; 0 mal colocados (comparando la posición en pantalla con las coordenadas exactas de cada celda), 0 duplicados |
| Zoom −1, 3 y 6 en 2D | marcadores colocados en todos los niveles; tamaño 11–22 px |
| Las cuatro categorías presentes en el mapa y en la leyenda | sí |
| Selección de un punto en 2D con el puntero | ficha con las coordenadas del punto pulsado |
| GPS concedido (6,2442; −75,5812) | ubicación, nombre del lugar, punto en el mapa y serie consultada |
| GPS denegado / sin posición | mensajes claros, sin pedir permiso antes de pulsar |
| Coordenadas: vacío, «abc», 95, −181, «0x10» | rechazadas con mensaje |
| Coordenadas 4.60971 / −74,08175 | aceptadas; punto en el mapa 2D en su posición; serie consultada; punto evaluado más cercano con distancia |
| Corte de conexión a mitad (19 de 40 años) | se detiene; no ofrece evaluar porque no alcanza el mínimo (24 + 8) |
| Segundo corte (39 de 40 años) | ofrece «Evaluar con los 39 años disponibles»; resultado con aviso y año faltante sin rellenar; «Completar con NASA» lo termina |
| Recarga sin conexión | evaluación completa desde este navegador, 0 solicitudes a NASA, fecha de descarga visible |
| Combinación no guardada sin conexión | se informa; no se muestra nada inventado |
| Conjunto precalculado (generado con el script contra NASA simulada) | evaluación sin pedir permiso, 0 solicitudes a NASA, 5 archivos estáticos leídos, procedencia y fecha visibles |
| Equivalencia precalculado / en vivo (321 puntos) | anomalía ±0,00003 °C, S/N ±0,00004, ninguna categoría distinta |
| Generador: reanudar sin repetir | los 8 archivos existentes se omiten |
| Escritorio 1440×900 y teléfono 390×844, flujos anteriores, movimiento reducido, ayuda, Simulación y «Valores del año» en 2D | sin regresiones ni errores de consola |

Pendiente en un navegador con dependencias y acceso a NASA: confirmar con MapLibre real los 163 puntos en 2D y generar los conjuntos reales con el script.

---

## 0.14.0-rc.1 — interfaz español / inglés (14 de noviembre de 2026)

| Prueba | Resultado |
| --- | --- |
| `npm test` (91 pruebas; nuevas: cobertura de traducciones, marcadores, ayuda inglesa, mensajes de servicios, formato numérico) | 91 correctas |
| Compilación completa (91 módulos) y ESLint | sin avisos nuevos |
| Servicios y módulos científicos frente a 0.13; URL de la serie NEX frente a 0.9.0-rc.1 | idénticos |
| ES → EN en la pantalla de inicio | botón «Start», `lang="en"` |
| Barrido del DOM con EN activo (texto visible, `aria-label`, `title`, `placeholder`) en Globo, historial, clima mensual, fuentes, Predicciones (evaluación, ficha, ayuda, mapa 2D, valores del año), serie de un punto, Simulación y Agricultura | ningún texto en español salvo el nombre nativo «Español» del selector y nombres de lugar de los datos |
| EN → ES → EN con una evaluación abierta | misma ubicación, mismos conteos, ficha abierta, 0 solicitudes nuevas a NASA |
| Recarga con EN | se conserva EN (`localStorage`) |
| Números y fechas | 1.234,5 en español; 1,234.5 en inglés; valores idénticos |
| Escritorio 1440×900 y teléfono 390×844 | sin desbordamiento; selector visible en la barra superior del teléfono |
| Flujos anteriores en español (globo, valores del año, evaluación, 2D/3D, GPS, coordenadas, conexión cortada, conjuntos precalculados, simulación, movimiento reducido, ayuda) | sin regresiones ni errores de consola |

---

## 0.14.1-rc.1 — oclusión de marcadores en el globo 3D (14 de noviembre de 2026)

El sustituto del globo usado en las pruebas reproduce ahora el comportamiento real del CSS2DRenderer: coloca **todos** los marcadores HTML, también los de la cara posterior (antes los omitía, y por eso el fallo no se veía), y expone `camera()`, `getGlobeRadius()` y `getCoords()` con las convenciones de globe.gl. Para cada marcador se compara lo que muestra la pantalla con lo que debería verse según la geometría (ángulo al centro de la vista frente al horizonte, que depende de la altitud de la cámara).

| Prueba | Resultado |
| --- | --- |
| `npm test` (95; nuevas: geometría del horizonte con Sudamérica, Europa, Asia, zoom y borde) | 95 correctas |
| Mirando Sudamérica («Valores del año», 40 avisos) | 16 visibles, 24 ocultos, 0 en desacuerdo con la geometría; ningún aviso de Europa ni de Asia visible (los 2 visibles con longitud este están en África occidental, dentro del horizonte) |
| Girar a Europa / Asia | sus avisos aparecen (12 y 17 visibles al este), 0 en desacuerdo |
| Giro de 360° en pasos de 20° | siempre 40 marcadores, sin duplicados; los 40 se ven en algún momento; 0 errores |
| Zoom (altitud 2,5; 1,2; 0,6) | el horizonte se reduce al acercarse; 0 errores |
| Avisos críticos que parpadean, detrás del planeta | 0 visibles |
| Avisos ocultos que se puedan pulsar | 0 |
| Posición del marcador dentro de su contenedor | centrado en los 40 avisos y los 357 puntos de evaluación |
| Pulsar un aviso visible / un punto de evaluación visible | se abre su ficha |
| «Evaluar el cambio» mirando Sudamérica (357 puntos) | 0 en desacuerdo con la geometría |
| Mapa 2D | todos los marcadores visibles (321 de evaluación, 40 avisos); sin contenedores del globo |
| Escritorio 1440×900, teléfono 390×844 y flujos anteriores (evaluación, 2D/3D, GPS, conexión, precalculados, simulación, idiomas) | sin regresiones ni errores de consola |

## 0.15.0-rc.1 — capa térmica (14 de noviembre de 2026)

Con los sustitutos de globo, MapLibre y NASA de las versiones anteriores (el sustituto del globo dibuja ahora los polígonos de la capa y reenvía el clic). Script `thermal-flow.mjs`, escritorio 1440×900 y teléfono 390×844.

| Prueba | Resultado |
| --- | --- |
| `npm test` (100; nuevas: rampa, escala centrada en 0, celdas recortadas, referencia por celda con las reglas de la evaluación, sin valor no hay celda) | 100 correctas |
| Apagada | 0 polígonos; 357 símbolos de evaluación |
| Encendida | polígonos térmicos (226 en la cara visible del globo); 0 símbolos; leyenda «TXm proyectada, 2041–2050 (°C)» con −25…40 |
| Ambas | polígonos más transparentes + los 357 símbolos; un símbolo de riesgo sigue abriendo su ficha |
| Anomalía | leyenda «Anomalía de TXm, 2041–2050 − 1981–2010 (°C)», escala simétrica (±3 °C con los datos de prueba); 0 solicitudes nuevas a NASA |
| SSP5-8.5 y década 2081–2090 | la capa y la leyenda se actualizan solas |
| Mapa 2D | los mismos datos: 357 celdas, igual que los puntos evaluados |
| Precipitación seleccionada | la capa sigue mostrando temperatura (evaluación de tasmax en caché) |
| Clic en una celda térmica | selecciona ese lugar |
| «Valores del año» Encendida / Ambas | sin puntos de color; avisos ocultos / visibles (40) |
| Anomalía del año con referencia en caché | 0 solicitudes nuevas |
| Anomalía del año sin referencia | pide permiso (30 archivos, ~24 MB); tras aceptar, capa visible; «Evaluar el cambio» después solo pide la década |
| Apagada de nuevo | 0 polígonos; vuelven los puntos de color |
| Inglés | «Thermal layer» · Off / On / Both; leyenda traducida |
| Teléfono 390×844 | mismo resultado, sin desbordamiento horizontal |
| Regresión: oclusión en el globo, evaluación, 2D/3D | sin cambios ni errores de consola |

Pendiente en el equipo del usuario: rendimiento y transparencia reales de los polígonos en react-globe.gl y MapLibre, en un teléfono modesto.

## 0.15.1-rc.1 — transparencia y superposición de la capa térmica (14 de noviembre de 2026)

### A. Pruebas automatizadas (en este entorno)

Sin react-globe.gl, three.js, MapLibre ni red: los sustitutos del globo y del mapa reproducen la estructura de las capas, no el dibujo WebGL. Comprueban la configuración que llega a cada librería, no el aspecto final.

| Prueba | Resultado |
| --- | --- |
| `npm test` (103; nuevas: opacidad semitransparente y menor en «Ambas», borde tenue, geometría que no se hunde en el globo, colores opacos con transparencia aplicada una sola vez en globo y mapa, reglas del material) | 103 correctas |
| Encendida / Ambas, temperatura y anomalía (globo) | material propio en cada celda: sin iluminación, paredes laterales ocultas, `depthWrite: false`, curvatura 1,5°, opacidad 0,42 / 0,26, borde `rgba(6,14,18,0.28)` |
| Mapa 2D | 357 celdas con `fill-opacity` 0,26 en «Ambas»; el globo oculto no conserva celdas (0) |
| Materiales | se crean por color y se liberan al cambiar de escenario, década o modo; al apagar la capa se liberan todos salvo el material compartido de lados ocultos (1) |
| Símbolos y avisos en «Ambas» | visibles (357 símbolos / 40 avisos) y pulsables; clic en una celda selecciona el lugar |
| Simulación | sus polígonos conservan el material por defecto, curvatura 5° y opacidad 1 en el mapa |
| Solicitudes a NASA al cambiar estados y modos | 0 |
| Escritorio 1440×900 y teléfono 390×844; oclusión del globo, idiomas, simulación 2D | sin regresiones ni errores de consola |

### B. Validación visual con las librerías reales (pendiente en el equipo del usuario)

Este entorno no puede cargar react-globe.gl, three.js, MapLibre, la textura de la Tierra ni los mosaicos de OpenStreetMap, así que esta parte no se ha hecho aquí. Lista de comprobación:

1. Globo 3D, «Evaluar el cambio», «Encendida», temperatura: continentes, costas y relieve de la textura satelital reconocibles a través de los colores; sin triángulos marcados ni parpadeo al cambiar de década o escenario.
2. Lo mismo con «Anomalía térmica».
3. «Ambas»: la capa queda en segundo plano; símbolos nítidos y pulsables; ningún símbolo o aviso de la cara posterior visible.
4. Girar y acercar: sin celdas que desaparezcan o se vean a través del planeta; el halo de la atmósfera sin cortes raros en el borde.
5. Mapa 2D, mismos casos: nombres y fronteras de OpenStreetMap legibles; colores coherentes con el globo.
6. «Valores del año» (Encendida y Ambas, temperatura y anomalía).
7. Teléfono: rotación y zoom fluidos con la capa activa; apagar la capa no deja restos.
8. Si hace falta más o menos intensidad, basta con cambiar `opacity` en `src/components/predictions/thermalStyle.js`; afecta por igual al globo y al mapa.

## 0.16.0-rc.1 — rendimiento y memoria (14 de noviembre de 2026)

### A. Pruebas automatizadas (en este entorno)

`npm test`: 109 correctas. Nuevas en `tests/performance.test.js`:
- convención de coordenadas igual a globe.gl;
- la capa térmica es un único búfer indexado, con un color por celda y sin triángulos que mezclen dos celdas;
- la celda bajo el puntero corresponde a su muestra;
- detección automática y límites de pixel ratio;
- ningún nivel cambia los datos;
- `<Globe>` sin funciones nuevas por render y la altitud fuera del estado de React.

**Medición de rendimiento** (`bench.mjs`) sobre el código de GeoClimate con los sustitutos del globo, el mapa y NASA. Es la misma prueba antes (0.15.1-rc.1) y después: Predicciones, evaluación de 357 puntos y capa térmica «Ambas»; luego 240 fotogramas de arrastre y zoom con `onZoom` en cada fotograma, como globe.gl. **No incluye el dibujo WebGL** de react-globe.gl, three.js ni MapLibre; el dibujo SVG del sustituto se desactivó para no medirlo.

| | Escritorio antes | Escritorio después | Teléfono 390×844, CPU 4× más lenta, antes | Teléfono, después |
| --- | --- | --- | --- | --- |
| Fotogramas por segundo (aprox.) | 34,8 | 55,2 | 6,2 | 13 |
| Peor fotograma | 83 ms | 50 ms | 317 ms | 133 ms |
| Renders de la aplicación | 478* | 0 | 476* | 0 |
| Reprocesos de capas del globo | 1 912 | 0 | 1 904 | 0 |
| Tiempo de script | 3,6 s | 1,6 s | 27,2 s | 11,1 s |
| Recálculo de estilos + layout | 0,71 s | 0,38 s | 2,58 s | 1,59 s |
| Tareas largas (> 50 ms) | 2 | 0 | 320 | 60 |

\* Desarrollo con modo estricto de React (2 renders por fotograma; 1 en producción).

Lo que queda en el teléfono simulado es sobre todo el propio sustituto, que recoloca 357 marcadores con React en cada fotograma.

Otras mediciones:
- **Nodos DOM del globo:** 2 681 → 1 664.
- **Llamadas de dibujo de la capa térmica (estimadas):** unas 700 → 2.
- **Vértices de la capa térmica:** 22 848 en alta (antes, una geometría por celda); 8 925 en equilibrada y 3 213 en ligera.
- **Uso prolongado** (ciclos de escenario, década, capa térmica, 2D/3D y cambio de sección), medido tras recolectar basura:
  - después, en 32 ciclos: nodos estables en 3 715, escuchadores estables en 911; la memoria JS crece hasta unos 27 MB y se estabiliza, que corresponde a la caché de datos NASA cargados;
  - antes: 5 561 nodos estables, y 996 materiales Three.js creados sin liberar;
  - después: materiales y geometrías se crean y se liberan (al apagar la capa: 20 de 20).
- **Fuga aparente descartada:** el aumento de nodos de una primera medición venía de los manejadores de elementos que Playwright retenía (`waitForSelector`), no de la aplicación (comprobado con una instantánea de memoria).
- **Respuesta de los controles** (clic → dos fotogramas, escritorio): 30–60 ms antes y después. No es la causa del bloqueo.

**Calidad gráfica** (`quality-flow.mjs`):
- en Chromium sin GPU, el modo automático elige «ligera» (renderizador por software);
- cada nivel aplica su pixel ratio, relieve, atmósfera, resolución de puntos, paso térmico y parpadeo;
- la preferencia se conserva al recargar;
- sin desbordamiento en escritorio ni en teléfono.

**Regresiones:** capa térmica (3 estados × 2 modos, 3D/2D, clic en celda, escenarios, décadas, idiomas), oclusión del globo, evaluación, mapa 2D, idiomas, simulación 2D, datos precalculados y sin conexión. Todo sin cambios y sin errores de consola.

### B. Validación con las librerías reales (pendiente en el equipo del usuario)

No es posible en este entorno: no hay WebGL acelerado, react-globe.gl, three.js, MapLibre ni red. Lista de comprobación:

1. Repetir la prueba que congelaba el navegador (Predicciones, unos 333 puntos, capa térmica «Ambas», alertas): girar, acercar y cambiar escenario y década sin aviso de «La página no responde».
2. Herramientas de desarrollo → Rendimiento: grabar 10 s girando el globo. No debe haber renders de React por fotograma (pestaña Profiler de React) y los fotogramas deben quedar por debajo de 33 ms en escritorio.
3. Herramientas de desarrollo → Memoria: 20 cambios de escenario, década, capa y 2D/3D; tras recolectar basura, la memoria debe estabilizarse.
4. Capa térmica: mismo aspecto que 0.15.1 (transparencia, bordes); pasar el puntero muestra la ficha de la celda; el clic selecciona el lugar.
5. Selector de calidad: «Ligera» en un equipo modesto o teléfono; comprobar fluidez y que se ven los mismos puntos, alertas y celdas.
6. Cambiar de pestaña y volver: el globo se reanuda.

## 0.17.0-rc.1 — noticias ambientales (14 de noviembre de 2026)

### A. Pruebas automatizadas (en este entorno, sin red)

`npm test`: 116 correctas. Nuevas en `tests/news.test.js`:
- lectura de RSS 2.0 (CDATA, entidades, `enclosure`, `media:content`), Atom (enlace `alternate`) y el XML de UNEP (`path`, `created` con `<time datetime>`, `field_synopsis`, imagen);
- se descartan noticias sin fecha, con fecha futura, de más de 45 días o con enlaces que no son web; imágenes HTTP; pie automático de WordPress;
- temas y lugares: palabras completas, sin falsos positivos dentro de otras palabras; los lugares, en el orden del texto;
- resumen corto; mezcla sin duplicados y de la más reciente a la más antigua;
- una fuente con HTTP 503, otra que no responde (límite de tiempo) y otra que no es XML: las demás siguen funcionando;
- función de Vercel: caché de 30 min con todas las fuentes, 10 min con fallos parciales, `no-store` y HTTP 502 sin noticias inventadas cuando fallan todas;
- caché del navegador (lectura, caducidad, copia dañada) y URL de actualización estable dentro de cada ventana de 10 minutos.

Interfaz (`news-flow.mjs`) con el agregador real sobre canales sintéticos marcados «QA», en escritorio 1440×900, teléfono 390×844 y 360×740:
- no se consultan noticias hasta abrir la sección;
- al abrirla: noticia destacada, 8 recientes y filtros con recuento; las noticias sin fecha o antiguas del canal de prueba no aparecen;
- el globo se oculta y se pausa, y se reanuda al salir;
- filtros por tema y por idioma; «Mostrar más» (8 → 16);
- imágenes diferidas y sin referente, activables;
- volver a la sección: 0 solicitudes nuevas (caché);
- «Actualizar» dos veces seguidas: la misma URL de 10 minutos;
- fallo parcial («5 de 7 fuentes respondieron»);
- fallo total o sin conexión con noticias guardadas: se muestran las guardadas con aviso;
- sin noticias guardadas y fallo total: mensaje y «Reintentar», sin contenido de ejemplo;
- inglés: interfaz y temas traducidos, titulares originales;
- sin desbordamiento horizontal ni errores de consola.

Regresiones (capa térmica, oclusión, evaluación, idiomas, mapa 2D, simulación, calidad gráfica): sin cambios.

Nota: en desarrollo, el modo estricto de React hace una solicitud duplicada al abrir la sección por primera vez (se cancela la primera). En producción es una sola.

### B. Pendiente con red real y en Vercel

1. Desplegar y abrir `/api/news`: comprobar que las 7 fuentes responden (`sources[].status`), en especial UNEP y los canales generales de Mongabay.
2. Revisar que fechas, titulares y enlaces coinciden con los sitios originales.
3. Comprobar la cabecera `Cache-Control` y que una segunda visita no vuelve a leer las fuentes (registros de la función en Vercel).
4. Teléfono con conexión lenta: la sección no bloquea el globo ni las predicciones.

## 0.18.0-rc.1 — simulador de temperatura global (14 de noviembre de 2026)

### A. Pruebas automatizadas
`npm test`: 122 correctas. Nuevas en `tests/globalSimulation.test.js`:
- el promedio ponderado por área de las bandas es exactamente el valor elegido para cualquier contraste; con contraste 0, el valor es el mismo en todas las bandas;
- el Ártico (entre 2 y 2,5 veces) supera a los trópicos (entre 0,8 y 1);
- conversión entre referencias, escenarios, límites y trayectoria (2025 = nivel actual; horizonte = valor elegido);
- efectos: valores exactos y niveles intermedios del IPCC, sin extrapolar;
- textos dinámicos traducidos al inglés;
- el búfer de colores recalculado coincide con el de la geometría completa en los tres niveles de calidad.

Interfaz (`gsim-flow.mjs`, con los sustitutos de globo y mapa):
- escenarios y referencias;
- contraste 0 %;
- reproducción 2025 → 2050;
- mapa 2D (36 bandas, opacidad 0,42) y vuelta al 3D;
- restablecer;
- modo Región local intacto;
- inglés;
- Predicciones no conserva la capa de la simulación;
- sin desbordamiento ni errores.

Rendimiento al arrastrar la temperatura de −2 a +6 °C en 60 pasos (compilación de producción; sin el dibujo WebGL real):

| Equipo simulado | FPS aprox. | Peor fotograma | Tareas largas | Mallas nuevas |
| --- | --- | --- | --- | --- |
| Escritorio | 60,7 | 17 ms | 0 | 0 |
| Escritorio, CPU 4× más lenta | 57,2 | 50 ms | 0 | 0 |
| Teléfono 390×844, CPU 4× más lenta | 47,2 | 67 ms | 1 | 0 |

En modo desarrollo de React, el mismo arrastre en teléfono con CPU 4× más lenta da unos 20 FPS, porque la compilación de desarrollo es más lenta. Antes de usar `useDeferredValue` y de reutilizar los formateadores numéricos eran unos 11 FPS.

Regresiones (capa térmica, evaluación, oclusión, simulación regional 2D, noticias, idiomas, calidad gráfica): sin cambios.

### B. Pendiente con las librerías reales
1. Globo real: las bandas se recolorean sin parpadeo al arrastrar y la textura sigue visible; en «Alta» la malla tiene unos 43 000 vértices.
2. Mapa 2D real: las bandas cubren el mapa hasta ±85° sin cortes en ±180°.
3. Teléfono real: fluidez al arrastrar y al reproducir la trayectoria.


## 0.19.0-rc.1 — rediseño final y preparación para producción (15 de noviembre de 2026)

**Automáticas:** `npm test`: 122 de 122.

**Navegador:** vista previa esbuild con sustitutos de react-globe.gl y MapLibre (Playwright, Chromium). Las 8 pruebas de regresión pasan sin errores de consola y sin desbordamiento horizontal:
- thermal-flow: capa térmica en 3D y 2D, Apagada, Encendida y Ambas, ES/EN; 1 malla, opacidad 0,42;
- gsim-flow: simulador global;
- news-flow;
- quality-flow;
- occl-flow: 321 marcadores en 2D, ninguno oculto por error;
- eval-flow;
- i18n-flow;
- sim2d.

**Capturas:** las 6 secciones y la intro a 1440×900, 820×1180 y 390×844, sin desbordamiento horizontal.

**Compilación:** el bundle de producción (esbuild, `NODE_ENV=production`) compila sin errores ni avisos. `npm run build` (Vite) **no se ejecutó**: el entorno de desarrollo no tiene `node_modules` ni acceso a npm. Instrucciones en `docs/PRODUCCION-VERCEL.md`.

**Función `api/news.js`:** se invocó en Node 22 sin red. Respondió 502 con `no-store` y el estado de las 7 fuentes, que es el comportamiento previsto.

**Pendiente de comprobar con bibliotecas reales:** el aspecto final en tu `localhost` (WebGL real), después de copiar los estilos.

## 0.20.0-rc.1 — cambio de marca a AETHERSCOPE (15 de noviembre de 2026)

- **Automáticas:** `npm test`, 124 de 124 (2 nuevas en `tests/wordmark.test.js`).
- **Navegador:** 9 pruebas de regresión con los sustitutos del globo y del mapa. Todas sin errores de consola y sin desbordamiento horizontal:
  - thermal-flow;
  - gsim-flow;
  - news-flow;
  - quality-flow;
  - occl-flow;
  - eval-flow;
  - i18n-flow;
  - sim2d;
  - help-flow.
- **Logotipo** revisado a 96, 16 y 11 px de altura y en capturas a 1440×900, 390×844 y 360×740 (intro y barra superior).
- **Nombre anterior:** no quedan referencias visibles a «GeoClimate» en `src/` ni en `index.html`. Solo quedan los identificadores internos de almacenamiento y de formato de datos, que se mantienen a propósito (ver CHANGELOG).
- **`npm run build`:** no se pudo ejecutar en el entorno de desarrollo, que no tiene `node_modules`. El bundle completo en modo producción compila con esbuild sin errores.

## 0.21.0-rc.1 — Predicciones NASA en móviles (15 de noviembre de 2026)

- **Automáticas:** `npm test`, 126 de 126.
- **`mobile-audit.mjs`** (vista previa QA, emulación táctil): 360×740, 390×844, 430×932, 820×1180 y 1440×900, cada uno girado a horizontal. En todos:
  - la capa se activa y se desactiva;
  - los datos térmicos se dibujan;
  - la leyenda cambia con año, escenario y tipo;
  - los avisos se recalculan y abren su detalle al tocarlos;
  - el estado se conserva al volver de otro módulo;
  - no hay solapes de la clave ni textos cortados o fuera de pantalla;
  - no hay errores de consola.
  Resultados en `docs/AUDITORIA-MOVIL-PREDICCIONES.md`.
- **Comparación con el código anterior** (mismo flujo):
  - un toque en una celda térmica no mostraba nada;
  - una pausa de 6 s bajaba el nivel gráfico de «Alta» a «Equilibrada».
  Ambos están corregidos.
- **Regresión:** thermal-flow (escritorio y 390 px), gsim, news, quality, occl, eval, i18n, sim2d y help-flow, sin errores.
- **WebGL real** (localhost del usuario, 0.19, emulación móvil):
  - el globo se dibuja con relación de píxeles 1,5;
  - los controles de la capa responden al toque;
  - sin evaluación, el aviso «aparecerá cuando la evaluación esté calculada»;
  - NASA THREDDS no respondía (`ERR_CONNECTION_TIMED_OUT`) y la aplicación lo indicó sin inventar datos.
- **Sin dispositivo físico.**
- **`npm run build`:** no ejecutado en este entorno, que no tiene `node_modules`. El bundle completo compila con esbuild sin errores.

## 0.22.0-rc.1 — biodiversidad de Colombia y laboratorio ecológico (25 de noviembre de 2026)

### Resumen
- `npm test`: **160/160** (126 de 0.21 + 34 nuevas: motor 15, biodiversidad 15, ruta NASA y validación 4; i18n ampliado).
- Compilación de comprobación con esbuild en modo producción: 127 módulos de `src`, 0 errores, 0 avisos. `api/news.js` y `api/nex-annual.js` se cargan como módulos.
- **No ejecutados:** `npm install`, `npm run build` y `npm run dev` (el entorno no tiene `node_modules` ni acceso a npm). Hay que ejecutar `npm run build` en tu equipo antes de publicar.
- **Sin dispositivo físico:** las pruebas móviles se hicieron con Chromium en modo móvil (360, 390, 480, 579, 580, 768 px y 844 × 390 en horizontal).

### Datos reales (navegador integrado, equipo del usuario)
| Prueba | Resultado |
|---|---|
| GBIF, especies con registros en El Paso (`gadmGid=COL.12.10_2`, fauna y flora) | 200: 775 especies, 14 129 registros. |
| GBIF, círculo de 10 km en La Loma | 200: 700 especies, 12 032 registros. |
| GBIF, filtro UICN CR/EN/VU en El Paso | 200: 17 especies. |
| GBIF, ficha, nombres comunes y categoría UICN de la especie con más registros (*Attalea butyracea*) | 200: Liliopsida, LC, nombres en español e inglés. |
| GBIF, fotos con licencia abierta y miniatura de la caché de imágenes con el md5 calculado por `src/biodiversity/md5.js` | Foto CC BY-NC con autor; la miniatura carga (360 × 640). |
| GBIF, coordenadas para la envolvente (*Rhinella marina*, Neotrópico) | 200: 25 271 registros, 300 por página; 13 de 300 con incertidumbre > 10 km (se descartan). |
| GBIF, municipios del Cesar (`/geocode/gadm/search`) | 200: 25 municipios. |
| iNaturalist, nombre en español y foto | 200: nombre común y foto CC BY. |
| Extracción de datos guardados en el repositorio: Res. 0126/2024 (2104 nombres enlazados al taxón aceptado), GlobTherm (1289 cotejados, 40 en Colombia) y climatología NASA POWER (192 solicitudes) | Hecho con las API públicas; método en el campo `method` de cada archivo. |

### Recorridos de interfaz (vista previa con respuestas sintéticas de GBIF y los archivos estáticos reales)
| Prueba | Resultado |
|---|---|
| Biodiversidad: cobertura (Colombia disponible, 7 países «Próximamente»), tarjetas, filtros por grupo y conservación, ficha con sus 8 secciones, cierre con Escape, cambio de departamento y municipio, paginación | Correcto en 1440, 390 y 360 px. |
| Laboratorio: preparación, clima de referencia, estados con ΔT 0 (ningún estrés), ΔT +4, ΔP −40, año 2030 de la trayectoria, alertas, detalle de evidencia, restablecer | Correcto. Se encontró y corrigió un fallo: con ΔT = 0 aparecían especies en «Estrés potencial» cuando el clima del lugar caía en el margen de tolerancia de la envolvente. |
| Volver al laboratorio tras cambiar de sección | Sin descargas nuevas (0 solicitudes). |
| Inglés en las secciones nuevas | Títulos, filtros y recuentos traducidos. |
| Errores de consola | Ninguno. Se corrigió un aviso de React por claves repetidas en las alertas. |
| Desbordamiento horizontal | 0 px. |
| Barra superior con siete secciones (`nav-fit.mjs`, 14 anchos de 861 a 1960 px, ES y EN) | El selector de idioma siempre dentro de la pantalla. Antes del arreglo se salía entre 861 y 1960 px. |
| Barra inferior en teléfonos (`navm.mjs`) | Una fila, sin textos cortados, de 360 a 844 px. |

### Regresión
`thermal-flow`, `news-flow`, `quality-flow`, `gsim-flow`, `occl-flow`, `eval-flow`, `i18n-flow`, `help-flow`, `sim2d`, `mobile-audit` y `shots` (1440 y 390 px): todos terminan sin errores de consola ni desbordamiento. Los recorridos se adaptaron para pulsar la navegación por su nombre accesible, porque en escritorio algunos nombres se muestran ahora como iconos.

## 0.23.0-rc.1 — renovación visual (27 de noviembre de 2026)

### Resumen
- `npm test`: **161/161** (una nueva: política de fotos de biodiversidad).
- Compilación de comprobación con esbuild en modo producción: 128 módulos, 0 errores, 0 avisos.
- **No ejecutados:** `npm install`, `npm run build` y `npm run dev` (el entorno no tiene `node_modules` ni acceso a npm). Hay que ejecutar `npm run build` en tu equipo antes de publicar.
- **Navegador, no dispositivo físico.** Todas las pruebas de interfaz son de Chromium (Playwright) en modo escritorio y en modo móvil con pantalla táctil emulada. No se probó en teléfonos ni tabletas reales.
- **Tipografías en la vista previa.** El entorno de pruebas no tiene red, así que las capturas usan sustitutas locales (Lora en lugar de Newsreader, Inter en lugar de Archivo). En tu navegador se cargan las reales desde Google Fonts.
- El globo y MapLibre se sustituyen por maquetas en la vista previa; los datos de GBIF son sintéticos (nombres «QA»).

### Interfaz
| Prueba | Resultado |
|---|---|
| Rectángulo negro en Simulación (teléfono, 360 y 390 px) | Corregido en su origen: la leyenda mide lo que su contenido (antes ~2000 px) y el globo se ve entero. |
| Agricultura en el teléfono | La tarjeta queda centrada y completa. |
| Barra superior de escritorio (`nav-fit.mjs`, 14 anchos de 861 a 1960 px, ES y EN) | El selector de idioma siempre dentro de la pantalla; sin desplazamiento de la navegación. |
| Barra flotante del teléfono (`navm.mjs`, 360–844 px, ES y EN) | Una fila, sin textos cortados. |
| Cabecera del teléfono (`topm.mjs`) | Buscador en su propia fila en Globo, Predicciones y Simulación; el nombre de sección no se monta sobre el logotipo. |
| Biodiversidad y laboratorio (`eco-flow.mjs` a 1440, 390 y 360 px) | Todos los pasos correctos; sin errores de consola; 0 px de desbordamiento. |
| Filas de especies en el teléfono y cuadrícula en escritorio (`bio-rows.mjs`) | Correcto; créditos de foto visibles. |
| Inglés en las secciones nuevas (`en-check.mjs`) | Correcto. |
| Capturas de todas las secciones (`shots.mjs` a 1440, 768, 390 y 360 px) | Sin errores ni desbordamiento. |

### Política de fotos con datos reales (navegador integrado, equipo del usuario)
Con la misma consulta de foto que ya usaba la aplicación (20 registros con imagen en Colombia): *Didelphis marsupialis* y *Cerdocyon thous* tienen un registro marcado `vitality: dead` cada uno, y *Leptodeira annulata* tres ejemplares de museo; todos quedan fuera. *Rhinella marina*, *Boa constrictor*, *Iguana iguana* y *Tamandua mexicana*: ninguno descartado.

### Regresión
`thermal-flow`, `news-flow`, `quality-flow`, `gsim-flow`, `occl-flow`, `eval-flow`, `i18n-flow`, `help-flow`, `sim2d` y `mobile-audit`: todos terminan sin errores de consola ni desbordamiento. Varios recorridos se adaptaron para pulsar la navegación por su nombre accesible.

## 0.24.0-rc.1 — descargas y biblioteca biológica (27 de noviembre de 2026)

### Resumen
- `npm test`: **170/170** (9 nuevas en `tests/downloads.test.js`; grupos nuevos en `tests/biodiversity.test.js`).
- Compilación de comprobación con esbuild en modo producción: sin errores. **No ejecutados** `npm install` ni `npm run build` (sin `node_modules` ni npm en este entorno).
- Pruebas de interfaz en Chromium (Playwright), escritorio y móvil emulado; **sin dispositivo físico**.

### Pruebas automáticas nuevas
| Prueba | Resultado |
|---|---|
| Contadores de una tarea (pendientes = solicitados − recibidos − errores) | Correcto |
| Grupo de trabajo con límite de concurrencia, orden y fallos aislados; cancelación | Correcto |
| Solicitud compartida: un interesado cancela y el otro recibe la respuesta (1 sola descarga) | Correcto |
| Solicitud compartida cancelada por todos: no queda colgada | Correcto (se encontró y corrigió un fallo: una solicitud cancelada mientras esperaba plaza se iniciaba igualmente) |
| Fotos de baja prioridad: nunca más de 2 a la vez en GBIF; un nombre arranca mientras esperan | Correcto |
| Tiempo agotado: un reintento, no tres | Correcto |
| Copia caducada usada sin red y marcada; un 404 real no se oculta; fuera del periodo de gracia no se ofrece | Correcto |
| Laboratorio: interrumpido, resultado parcial guardado, reanudación sin repetir la lista ni las especies hechas, tercera visita sin solicitudes, NASA sin red informada | Correcto |

### Recorridos de navegador (vista previa con respuestas sintéticas)
| Prueba | Resultado |
|---|---|
| Primera visita a Biodiversidad: solicitudes por tipo | 139 solicitudes, **0 repetidas** (se encontró y corrigió un fallo: la cola de fotos se reiniciaba con cada tarjeta nueva y repetía 26 solicitudes) |
| Segunda visita (recarga) | **0 solicitudes**, tarjetas en < 1 s |
| Fotos lentas (15 s) y nombres a 1 s, comparado con 0.23 | Primera tarjeta 3,5 s (antes 33,5 s); 24 tarjetas 23,5 s (antes 208,7 s) |
| Todas las respuestas a 1,5 s, comparado con 0.23 | Primera tarjeta 5,4 s (antes 11,0 s); 24 tarjetas 30,5 s (antes 56,2 s) |
| Laboratorio: detener en 19 de 60, recargar, continuar | 19 especies visibles al volver; al continuar, solo 41 páginas de coordenadas (las que faltaban) |
| Filtro de árboles (revisión progresiva) y panel de datos guardados, escritorio y 390 px | Correcto, sin errores ni desbordamiento |

### Datos reales (navegador integrado del usuario, El Paso, caché vacía)
Lista 15,2 s; primera tarjeta con texto 7,2 s después; 24 tarjetas con texto en 33,0 s, sin errores; índice de fotos de la región 37 s (94 registros con imagen, 71 especies); 22 de 24 especies con foto en 77,9 s sin bloquear el texto; segunda pasada: solo las 5 partes que habían fallado. Política de fotos y fuentes nuevas (distribuciones, perfiles, `all_names`, resumen de Wikipedia) comprobadas contra las API.

### Regresión
`thermal-flow`, `news-flow`, `quality-flow`, `gsim-flow`, `occl-flow`, `eval-flow`, `i18n-flow`, `help-flow`, `sim2d`, `mobile-audit`, `eco-flow` (1440 y 390 px) y `shots`: sin errores de consola ni desbordamiento.


## 0.25.0-rc.1 — integración del simulador con la biodiversidad (2 de diciembre de 2026)

`npm test`: **189 de 189**.

### Pruebas automáticas nuevas (`tests/ecoimpact.test.js`, 18; `tests/downloads.test.js`, 1)
| Prueba | Resultado |
|---|---|
| Seis resultados con envolvente (estable, moderado, fuera) y con límite fisiológico (estrés, incompatibilidad); compatibilidad con los 4 estados | Correcto |
| ±0,5 °C en el borde del intervalo registrado: siempre «relativamente estable»; +0,6 °C sí cruza | Correcto |
| +10 °C: todas marcadas como extremo; una especie con CTmax 50 °C sigue estable; cada una según su evidencia | Correcto |
| Enfriamiento con límite fisiológico; temperatura habitual del lugar nunca como límite | Correcto |
| Confianza media/baja/insuficiente | Correcto |
| Cambio local desde «Planeta» (banda del escenario menos banda actual) y desde «Región local» (humedad solo al moverla; sin lluvia) | Correcto |
| Zona: solo Colombia; reutiliza La Loma (10 km) | Correcto |
| Redacción: ningún texto afirma muerte, desaparición o sufrimiento | Correcto |
| Tipos de dato (observado, modelado, hipotético); efectos futuros sin modelo ni valor | Correcto |
| Archivos de datos: CC0, fecha, método; LT50 no utilizable; insectos extrapolados no utilizables | Correcto |
| Fusión GlobTherm + curvas; datos de 0.24 reciben los datos térmicos nuevos sin descargar | Correcto |
| Explicaciones para toda combinación de evidencia y escenario (detectó y corrigió un fallo con enfriamiento) | Correcto |
| Preparación: incluye las especies de la zona con datos térmicos fuera de las 120 primeras | Correcto |

### Recorridos de navegador (vista previa con respuestas sintéticas)
| Prueba | Resultado |
|---|---|
| Panel cerrado sin coste; cuerpo cargado al abrir | 0,85 s |
| Planeta +2,0 °C sobre 1850–1900 en La Loma | ΔT local +0,5 °C → ningún aviso |
| Planeta +6 / −2 °C | ΔT local +4,1 / −3 °C; resultados por especie |
| Región local, temperatura actual | ΔT 0, humedad sin aplicar hasta moverla → ningún aviso |
| Región local tras «Iniciar» | ΔT +16 °C, marcado como extremo |
| Ficha desde el panel (*Anolis lemurinus*, *Rhinella marina*) | Bloques de impacto y térmico completos |
| 1440 y 390 px | Sin errores ni desbordamiento |

### Datos reales (navegador integrado del usuario, 2 de diciembre de 2026)
- GlobTherm (Zenodo 4976423) y curvas (Zenodo 6781791) leídos de los archivos originales; nombres cotejados con la API de GBIF.
- Cobertura térmica de zonas reales: en La Loma (10 y 50 km), Bogotá, Leticia y Santa Marta (25 km), ninguna de las 120 especies con más registros tiene datos térmicos; de ahí la inclusión de las especies con datos térmicos.
- No se completó una evaluación de envolventes con coordenadas reales: GBIF tardaba 27 s en una consulta de 20 registros y no respondió a las de 300 en más de 5 minutos.

### Regresión
`eco-flow`, `gsim-flow` (1440 y 390 px), `i18n-flow`, `mobile-audit`, `eval-flow`, `thermal-flow`: sin errores de consola ni desbordamiento. El selector de recuentos de `eco-flow` se actualizó a las clases de los seis resultados.
