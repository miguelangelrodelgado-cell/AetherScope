# Historial de cambios

## 0.21.0-rc.1 — 15 de noviembre de 2026 (candidata)

Auditoría y corrección de Predicciones NASA en móviles: capa térmica y advertencias. Detalle en `docs/AUDITORIA-MOVIL-PREDICCIONES.md`. No cambia ningún dato, conversión, escenario, umbral ni regla de evaluación.

### Corregido
- **Leyenda sobre el globo en móviles.** La leyenda térmica y la clave de avisos se ven en pantallas de hasta 860 px; antes estaban ocultas y solo aparecían en el panel.
- **Capa pedida pero sin datos.** Un estado corto sobre el globo explica por qué no se dibuja todavía: pendiente, preparando, sin conexión o sin cobertura.
- **Celda térmica al tocar.** En pantallas táctiles, un toque sobre una celda muestra su valor y un arrastre lo oculta. La ficha ya no se sale de la pantalla y se cierra cuando cambian los valores.
- **Estado al cambiar de módulo.** Predicciones conserva escenario, año, indicador, muestreo, modo y capa térmica al cambiar de módulo y volver. Se guarda en memoria durante la sesión de la página (`hooks/sessionStore.js`).
- **Teléfonos en horizontal** (hasta 1100 × 520 px): distribución móvil, globo a toda la altura visible y navegación inferior en una línea. Antes el globo medía unos 220 px, o se aplicaba el diseño de escritorio con la barra de años fuera de la pantalla.
- **Aviso de proyección completo.** «Proyección de un modelo climático: no son observaciones» ya no se corta en 360–390 px.
- **Botones de año en móvil.** El botón «Año siguiente» ya no queda cortado.
- **Nivel gráfico automático.** Una pausa del dibujado (pantalla bloqueada, cambio de app) ya no se interpreta como dispositivo lento.
- **Marcadores limitados.** En «Valores del año» se indica cuántos puntos alto o crítico se marcan cuando superan el máximo de 40.

### Pruebas
- `tests/sessionState.test.js`.
- Prueba de navegador `mobile-audit.mjs`: las 8 pruebas obligatorias en 360, 390, 430, 820 y 1440 px, con giro a horizontal.
- Prueba `stall-flow.mjs`: los fotogramas lentos sostenidos bajan el nivel; una pausa no.

## 0.20.0-rc.1 — 15 de noviembre de 2026 (candidata)

Cambio de marca: **GeoClimate → AETHERSCOPE**. Solo cambian la identidad y los textos de marca; ninguna función, cálculo, fuente, consulta a NASA, mapa, noticia ni configuración de Vercel.

### Identidad
- Nuevo logotipo AETHERSCOPE dibujado con el mismo sistema monolínea: la primera A (de AETHER) es el triángulo de alerta con el signo ámbar y la O de SCOPE es el planeta de contorno verde. Letras nuevas: H, R, S y P (`src/components/brand/wordmarkGeometry.js`). Se mantiene el lema «Observing Earth's Climate».
- Pantalla de bienvenida, barra superior, pie, etiquetas accesibles y navegación con el nuevo nombre.
- Título de pestaña `AETHERSCOPE | Observing Earth's Climate`, descripción, `application-name` y metadatos Open Graph.
- En móvil (≤ 520 px), el logotipo de la barra superior baja de 14 a 12 px de altura, porque la palabra es una sola y más larga y así deja sitio al buscador de lugares.
- Textos de la interfaz, ayuda «¿Qué significa?» (ES/EN), orígenes de datos, avisos de Noticias y User-Agent del lector de noticias (`AetherScope/0.20`).
- `package.json`: `name` pasa a `aetherscope`.

### Se mantiene a propósito
- Identificadores internos que guardan datos en el navegador del usuario (`geoclimate:locale`, `geoclimate:graphics-quality`, `geoclimate:news:v1`, `geoclimate:nex-manifest`, `geoclimate:intro-seen`, `geoclimate:evaluation-download`, base IndexedDB `geoclimate`) y el formato del conjunto precalculado (`geoclimate-nex-manifest`, `geoclimate-nex-annual`). Cambiarlos borraría las preferencias y las descargas ya guardadas e invalidaría `public/data/nex/v1/manifest.json`. No se ven en la interfaz.
- Historial de versiones anteriores (este archivo, `docs/PRUEBAS.md` y las auditorías), que documenta lo que se publicó con el nombre anterior.

### Pruebas
- `tests/wordmark.test.js`: la secuencia se lee AETHERSCOPE, con una única alerta en la primera A y un único planeta en la O, y los glifos no se solapan.

## 0.19.0-rc.1 — 15 de noviembre de 2026 (candidata)

Rediseño final de la interfaz y revisión para producción. **Sin funciones nuevas**: no cambia ningún cálculo, fuente, consulta NASA, umbral, texto científico ni comportamiento de mapas. Solo cambian hojas de estilo y documentación.

### Identidad visual
- Paleta afinada: superficies más limpias, bordes más definidos, texto auxiliar más legible (`--text-3` #8a938f, ≥ 6:1 sobre negro).
- **Verde como color de interacción**: el estado seleccionado de segmentados, navegación y escenarios de ejemplo es un contorno verde sobre fondo verde tenue (antes gris o ámbar).
- **Amarillo solo para advertencias**: la identificación de la simulación hipotética pasa de azul a ámbar (aviso, insignia, fuente); la insignia de proyección pasa a neutra con punto ámbar; las etiquetas de idioma y tipo de fuente de Noticias pasan a neutras.
- **Sin glassmorphism**: se eliminan todos los `backdrop-filter` (barra superior, leyendas, conmutador 2D/3D) y las transparencias de los controles flotantes; se sustituyen por `--overlay` opaco.
- Radios coherentes (6/8/12 px), una sombra para elementos flotantes, avisos de estado con franja de color.
- Títulos de panel en una línea (la insignia de fuente baja si no cabe); etiquetas de campo más legibles.
- En escritorio se oculta el nombre de sección repetido de la barra superior (la navegación ya lo muestra).
- Entrada de sección con un fundido discreto de 0,32 s (respeta `prefers-reduced-motion`).
- Intro: botón COMENZAR relleno en verde, lema en blanco, texto de apoyo más legible. La transición de entrada no cambia.

### Producción
- Revisión de Vercel (`docs/PRODUCCION-VERCEL.md`): sin variables de entorno necesarias, sin claves privadas, una función (`api/news.js`) compatible, sin rutas del lado del cliente que requieran reescrituras.

## 0.18.0-rc.1 — 14 de noviembre de 2026 (candidata)

Simulador de temperatura global en la sección Simulación. Detalle en `docs/SIMULADOR-GLOBAL.md`.

### Nuevo
- Simulación con dos modos: **Planeta** (nuevo, predeterminado) y **Región local** (el laboratorio anterior, sin cambios).
- **Controles del modo Planeta:**
  - escenarios de ejemplo (estable, moderado, elevado, extremo);
  - referencia 1850–1900 o nivel actual (≈ 1,4 °C, OMM 2024);
  - temperatura global de −2 a +6 °C;
  - intensidad del contraste regional;
  - horizonte 2050/2075/2100 con año mostrado y reproducción (trayectoria lineal ilustrativa);
  - restablecer.
- **Visualización:**
  - 36 bandas de latitud con un patrón ilustrativo normalizado: el promedio global es exactamente el valor elegido y el Ártico se calienta más;
  - escala divergente fija de ±6 °C, leyenda en el panel y sobre el globo, globo 3D y mapa 2D;
  - capa semitransparente que deja ver la superficie.
- **Información:**
  - temperatura hipotética, diferencia respecto a la referencia y equivalente sobre 1850–1900, y rango por latitud;
  - descripción del nivel;
  - efectos según IPCC AR6 SPM.6 y el hielo marino ártico, con fuentes;
  - aviso de que la temperatura global es un promedio.
- **Identificación permanente** como SIMULACIÓN HIPOTÉTICA: aviso en el panel, insignia sobre el globo, leyenda y ficha de cada banda.
- `science/globalSimulation.js` (módulo puro) y `components/simulation/GlobalSimulator.jsx`.
- **Globo:** una capa térmica con `geometryKey` (celdas fijas, valores que cambian) se recolorea en el mismo objeto, sin crear geometrías nuevas (`updateThermalColors`, `buildThermalColors`).
- Pruebas: `tests/globalSimulation.test.js`.

### Mejorado
- `formatNumber` reutiliza formateadores. El resultado es idéntico y es más rápido en toda la interfaz.

### Sin cambios
- Predicciones NASA, noticias, sistema de mapas, servicios y lógica científica. El modo Región local mantiene su comportamiento.

## 0.17.0-rc.1 — 14 de noviembre de 2026 (candidata)

Nueva sección «Noticias ambientales / Environmental News». Detalle en `docs/NOTICIAS.md`.

### Nuevo
- **Fuentes:** canales públicos de NASA Earth Observatory, NOAA, UNEP, Carbon Brief, Mongabay, Mongabay Latam y ScienceDaily. WMO no tiene un canal oficial vigente: queda documentado y no se integra.
- **`api/news.js` (Vercel Function):**
  - lee las fuentes en el servidor (sin CORS ni claves), en paralelo, con 7 s por fuente;
  - una fuente que falla no detiene a las demás;
  - caché en la CDN: 30 min, o 10 min si falla alguna fuente; los fallos totales no se guardan.
- **`src/news/`:**
  - lector RSS/Atom/XML sin dependencias;
  - validación: solo noticias con fecha válida de los últimos 45 días, enlaces web, imágenes HTTPS, resumen corto y sin duplicados;
  - tema y lugares mencionados por palabras clave, sin atribuir causas;
  - caché en el navegador de 30 min, con modo sin conexión.
- **Sección:**
  - noticia destacada y listado con «Mostrar más»;
  - filtros por tema e idioma, botón «Actualizar» (como mucho una lectura nueva cada 10 min) e indicador de actualización y de fuentes que respondieron;
  - etiqueta del tipo de fuente: institucional, periodismo o divulgación de investigaciones;
  - aviso de que las noticias no son datos de GeoClimate ni atribuyen causas;
  - imágenes diferidas y desactivables;
  - carga solo al abrirla; el globo se oculta y se pausa mientras está abierta.
- **Navegación:** quinta sección. Nombres cortos en la barra superior en pantallas medianas; barra inferior de 5 columnas en teléfonos.
- **Interfaz ES/EN** completa. Titulares y resúmenes originales, señalados cuando están en otro idioma.
- `vite.config.js`: responde `/api/news` en `npm run dev` con el mismo código que en Vercel.
- Pruebas: `tests/news.test.js`.

### Sin cambios
- Servicios NASA NEX-GDDP-CMIP6 y POWER, cálculos, umbrales, evaluación, simulación, cartografía y lógica del globo. El globo solo se pausa con su API existente mientras se leen las noticias.

## 0.16.0-rc.1 — 14 de noviembre de 2026 (candidata)

Optimización de rendimiento y memoria. Diagnóstico completo en `docs/RENDIMIENTO.md`.

### Corregido
- **Congelamiento del navegador.** Cada movimiento de la cámara renderizaba toda la aplicación y hacía que el globo volviera a procesar sus capas en cada fotograma. Ahora la cámara no provoca renders de React y todas las propiedades del globo son estables.
- **Capa térmica:** pasa de una malla, un material y un contorno por celda a un único objeto Three.js indexado. Ya no se reconstruye al cambiar entre «Encendida» y «Ambas» o de idioma, y los recursos de GPU se liberan.
- **Marcadores más ligeros:** 2 nodos DOM por punto de evaluación, icono compartido con sombra incluida y sin filtro CSS por marcador. La oclusión escribe estilos solo cuando cambian.
- **Mapa 2D:** fuentes separadas que se actualizan solo cuando cambian sus datos; la capa térmica tiene fuente y capa propias, y la opacidad es una propiedad de pintura; los marcadores se reutilizan.
- **Valores del año:** puntos y avisos memorizados; seleccionar una celda ya no los recrea.
- **Globo:** sin renderizado con la pestaña en segundo plano; marcadores sin animación de posición al cambiar los datos.

### Nuevo
- **Calidad gráfica** Automática / Alta / Equilibrada / Ligera, en la barra superior y recordada en el navegador. El modo automático se basa en el dispositivo y baja un nivel si la frecuencia medida es baja. Cambia pixel ratio, relieve, atmósfera, desenfoques, suavidad de las superficies y parpadeo; nunca los datos.
- Dependencias: ninguna nueva. `three` ya estaba declarada en 0.15.1.

## 0.15.1-rc.1 — 14 de noviembre de 2026 (candidata)

Corrección visual de la capa térmica tras probarla con las librerías reales. Sin cambios en datos, cálculos ni caché.

### Corregido
- **Celdas demasiado opacas que tapaban la Tierra.** Los colores llevaban una opacidad de 0,8 («Encendida») o 0,5 («Ambas»). Ahora la opacidad está en `src/components/predictions/thermalStyle.js` y es la misma en el globo y en el mapa: 0,42 «Encendida», 0,26 «Ambas». Los colores de la escala se generan opacos y la transparencia se aplica una sola vez.
- **Aspecto triangular en el globo 3D.** Tenía tres causas en la capa de polígonos de three-globe: el material por defecto es iluminado (Lambert) y sombreaba distinto cada triángulo de las celdas grandes; con la resolución de curvatura por defecto (5°) las facetas casi tocaban la superficie a la altitud usada; y la animación de altitud de 600 ms hacía subir las celdas desde la superficie del globo, con parpadeo. Las celdas térmicas usan ahora un material propio (`src/components/thermalMaterials.js`): `MeshBasicMaterial` sin iluminación, transparente, `depthWrite: false` (no se tapan entre ellas; el planeta sigue ocultando la cara posterior), `polygonOffset`, sin paredes laterales, curvatura de 1,5° y sin animación. Hay un material por color, compartido entre celdas y liberado cuando ya no se usa.
- Borde fino y tenue en cada celda (globo y mapa), para que se lean como muestras separadas y no como una superficie continua.
- **Mapa 2D:** `fill-opacity` por celda; las capas de Simulación conservan exactamente su aspecto (opacidad 1 sobre su color con transparencia, como antes).
- **Sin doble renderizado:** con el mapa 2D activo, el globo oculto no conserva una copia de las celdas térmicas.

### Sin cambios
- Cálculos, datos NASA, conversiones, umbrales, metodología, periodo de referencia, anomalías, servicios de descarga y caché. Avisos y símbolos siguen siendo HTML por encima del lienzo y pulsables; la oclusión del globo no cambia.
- Nueva dependencia declarada: `three` (^0.187.0). Ya estaba instalada como dependencia de react-globe.gl, misma versión del `package-lock.json`.

## 0.15.0-rc.1 — 14 de noviembre de 2026 (candidata)

Capa térmica interactiva de Predicciones NASA. Detalle en `docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md` (§1c).

### Nuevo
- Control **Capa térmica** en Predicciones NASA: *Apagada* (mapa habitual con indicadores de riesgo), *Encendida* (solo el mapa térmico) y *Ambas* (mapa térmico debajo de avisos o símbolos de clasificación, que conservan su significado y se pueden pulsar). Funciona en el globo 3D y en el mapa 2D con los mismos datos.
- Dos modos: **Temperatura proyectada** y **Anomalía térmica** (frente a 1981–2010).
  - «Evaluar el cambio»: media de la década de TXm (`evaluatedMean`) y su anomalía (`delta`) tomadas de la evaluación de temperatura, sin recalcular nada; con precipitación seleccionada se usa la evaluación de temperatura (misma caché). Los puntos con datos insuficientes quedan sin color.
  - «Valores del año»: TXm del año (TXx si ese es el indicador); la anomalía resta la media 1981–2010 de la misma métrica y celda, con las reglas de la evaluación (≥ 24 años con ≥ 350 días válidos). Es una anomalía de un solo año y se indica.
- Representación **por celdas** (`src/science/thermalField.js`): cada recuadro del tamaño del espaciado de muestreo toma el valor de su celda de 0,25° muestreada. No se interpola: con muestras a 500–1 000 km una superficie suave inventaría detalle.
- Escalas: temperatura fija (TXm −25…40 °C, TXx −10…50 °C), de azul oscuro a azul claro, amarillo, naranja y rojo; anomalía divergente centrada en 0 (±1…±15 °C según los datos). Leyenda con valores reales en °C, mínimo y máximo de los datos, celdas fuera de escala y aviso de que son proyecciones de un modelo, no observaciones.
- `useThermalReference`: lee la referencia 1981–2010 de la caché anual compartida; si falta, pide permiso con el tamaño estimado y la descarga una sola vez (también sirve después para «Evaluar el cambio»).
- Pulsar una celda térmica en el globo selecciona ese lugar, igual que pulsar el globo.
- Tema de ayuda `eval.thermalLayer` (es/en) y traducciones al inglés.
- `tests/thermalField.test.js`.

### Sin cambios
- Servicios NASA, consultas, conversiones, cálculos de evaluación, clasificación, umbrales y niveles de riesgo; capas de Simulación.

## 0.14.1-rc.1 — 14 de noviembre de 2026 (candidata)

### Corregido
- **Globo 3D: los avisos de la cara posterior se veían a través del planeta** («Valores del año»). Causa: los avisos son elementos HTML superpuestos (capa `htmlElements` de react-globe.gl, CSS2DRenderer), dibujados encima del lienzo WebGL, así que la prueba de profundidad que oculta la cara posterior no los afecta. La ocultación añadida en 0.12 dependía de `htmlElementVisibilityModifier`, cuya disponibilidad en la versión instalada no se podía garantizar, y ocultaba con `opacity: 0`, que la animación de parpadeo de los avisos críticos sobrescribía (en CSS una animación tiene prioridad sobre el estilo en línea). Los puntos de color son objetos Three.js y ya quedaban ocultos por la esfera.
- Nueva oclusión propia (`components/globeOcclusion.js`, `GlobeView.jsx`): en cada fotograma en que la cámara se mueve (arrastre, zoom, rotación automática o vuelo programado), cada marcador se compara con el horizonte de la esfera desde la posición real de la cámara (visible si n·ĉ > R/d). Desvanecimiento en ~3° junto al borde; los ocultos usan `visibility: hidden`, que ninguna animación anula y que impide pulsarlos. Cada marcador va dentro de un contenedor, de modo que el parpadeo sigue funcionando y la posición no cambia.
- Se aplica a todos los marcadores HTML del globo (también «Evaluar el cambio», con el mismo resultado visual que antes cuando la librería ya los ocultaba). El mapa 2D no cambia.

## 0.14.0-rc.1 — 14 de noviembre de 2026 (candidata)

Interfaz bilingüe español / inglés. Detalle en `docs/IDIOMAS.md`.

### Nuevo
- Selector ES | EN en la barra superior y en la pantalla de inicio; español predeterminado; cambio sin recargar que conserva ubicación, filtros, vista, ficha y resultados; idioma recordado en el navegador; atributo `lang` actualizado.
- Sistema centralizado de traducción (`src/i18n/`): el texto español es la clave y el inglés vive en un único diccionario (≈ 560 entradas), con marcadores, parámetros con elementos React y patrones para los mensajes de los servicios.
- Traducción de toda la interfaz: navegación, inicio, búsqueda, ubicación, tiempo actual, historial diario, clima mensual, fuentes, proyecciones de un punto, Predicciones NASA (evaluación, leyenda, resumen, fichas, procedencia de datos, valores del año, niveles), simulación, agricultura, mapa y globo, mensajes de carga, error y estados vacíos, ventanas emergentes y etiquetas accesibles.
- Ayuda «¿Qué significa?» completa en inglés (37 temas) y explicación de cada punto evaluado en inglés.
- Números y fechas según el idioma (es-CO / en-US), sin cambiar los valores.
- `tests/i18n.test.js`: cobertura de traducciones, marcadores, ayuda y mensajes.

### Corregido
- Barra superior en teléfonos: el buscador cede espacio para que quepa el selector.

### Sin cambios
- Servicios NASA y Open-Meteo, módulos científicos, consultas, cálculos, umbrales, globo, mapas y predicciones.

## 0.13.0-rc.1 — 14 de noviembre de 2026 (candidata)

### Corregido
- **Mapa 2D: los marcadores desaparecían.** Causa: la regla `.geo-mark { position: relative }` (0.12) anulaba la regla `.maplibregl-marker { position: absolute }` de MapLibre, porque nuestras hojas de estilo se cargan después de `maplibre-gl.css`. Cada marcador quedaba en el flujo normal debajo del anterior y casi todos salían del mapa. En el globo no ocurría porque react-globe.gl fija `position: absolute` en línea. El sustituto de MapLibre usado en las pruebas también la fijaba en línea, por eso no se detectó. Ahora `.geo-mark` no declara `position` y `map.css` reafirma la regla de MapLibre con mayor especificidad. Las pruebas reproducen la regla real.

### Nuevo
- Conjuntos precalculados y versionados (`public/data/nex/v1`, script `scripts/build-nex-datasets.mjs`) con los mismos resúmenes anuales que calcula la aplicación; se leen antes que NASA THREDDS y se sirven como estáticos en Vercel (`vercel.json`). El manifiesto se entrega vacío hasta generarlos con acceso a NASA.
- Procedencia visible de los datos (conjunto precalculado, guardados en este navegador con su fecha, descargados ahora).
- Sin conexión: evaluación desde los datos guardados; si faltan años, opción «Evaluar con los N años disponibles» con aviso y años faltantes sin rellenar; «Completar con NASA» al reconectar.
- Predicciones: bloque compacto de ubicación con «📍 Usar mi ubicación» y «Coordenadas» (latitud, longitud, «Buscar coordenadas»), nombre del lugar (Nominatim) y punto evaluado más cercano.
- Validación de coordenadas: acepta coma decimal; rechaza exponentes, hexadecimales y texto.

### Cambiado
- `annualFieldCache.js`: orden memoria → navegador → conjunto precalculado → NASA THREDDS; registra origen y fechas; sustituye copias de una versión anterior del conjunto.
- Un reintento manual vuelve a probar la conexión con NASA sin esperar la pausa automática.

### Sin cambios
- Servicios NASA (`nexGddp.js`, `nexGddpGlobal.js`, `threddsRequest.js`), umbrales, fórmulas de evaluación y conversiones.

## 0.12.0-rc.1 — 14 de noviembre de 2026 (candidata)

Evaluación de cambios climáticos y mapa 2D. Método en `docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md` §1b.

### Nuevo
- Predicciones NASA, modo «Evaluar el cambio» (por defecto): década elegida frente a 1981–2010 para temperatura máxima diaria media y precipitación anual total, por punto: medias, anomalía, porcentaje (solo precipitación), variabilidad interanual sin tendencia, dispersión, S/N y años disponibles.
- Clasificación por punto, configurable: rojo (S/N ≥ 2), naranja (1–2), azul (< 1) y «Evidencia insuficiente» cuando faltan datos. Símbolos distintos además del color.
- Leyenda «¿Qué significa cada punto?», ficha del punto (región, coordenadas, valores, gráfica anual, explicación en tres pasos, limitaciones) y resumen (conteos, cambio medio de temperatura y precipitación con su alcance).
- Alternancia globo 3D / mapa 2D en Globo, Predicciones y Simulación, con las mismas capas y símbolos; conserva ubicación, filtros, ficha y cámara.
- 12 temas de ayuda nuevos (`eval.*`).
- Caché de resúmenes anuales en memoria e IndexedDB, compartida por los dos modos; la primera descarga pide confirmación y muestra el tamaño.

### Cambiado
- `nexGddpGlobal.js` acepta `variable: 'pr'` con el mismo patrón OPeNDAP/NCSS y la conversión existente; `tasmax` sigue siendo el valor por defecto y sus consultas no cambian.
- `useGlobalProjection` lee a través de la caché compartida.
- El estilo OpenStreetMap se define una sola vez (`components/map/basemap.js`) para el mapa regional y el mundial.

### Sin cambios
- `nexGddp.js` (serie de un punto) y `threddsRequest.js` idénticos; URL de la serie idénticas a 0.9.0-rc.1. Conversiones y cálculos existentes sin cambios.

## 0.11.0-rc.1 — 14 de noviembre de 2026 (candidata)

Accesibilidad y comprensión. Detalle en `docs/AYUDA-CONTEXTUAL.md`.

### Nuevo
- Ayuda contextual «¿Qué significa?» en Predicciones NASA: 27 puntos de acceso y 24 temas (indicadores de la serie, años disponibles, escenarios y su diferencia, modelo, realización, resolución, período histórico, proyecciones, experimentos, variables, conversiones, cobertura, indicadores y niveles del globo, muestreo global). Cuatro niveles: definición sencilla, ejemplo, interpretación del valor en pantalla y ficha científica.
- Panel accesible: recuadro en escritorio, hoja inferior en teléfono, cierre con Esc o toque fuera, foco devuelto, navegación entre temas relacionados.
- Contenido separado por idioma y sección (`src/content/help/es/`), listo para añadir inglés y portugués; no se añadió selector de idioma.
- `Stat` y `SourceStrip` aceptan la propiedad `help`.
- Pruebas de integridad del contenido (`tests/help.test.js`).

### Sin cambios
- Servicios (`src/services/`) y módulos científicos (`src/science/`) idénticos a 0.10.0-rc.3; URL de NASA idénticas, comprobadas una por una.

## 0.10.0-rc.3 — 14 de noviembre de 2026 (corrección en curso)

Diagnóstico completo en `docs/DIAGNOSTICO-THREDDS.md`.

### Cambiado
- Capa de acceso a THREDDS (`services/threddsRequest.js`): reintentos limitados con espera progresiva (2 s y 6 s) solo para fallos transitorios, límite compartido de 3 solicitudes simultáneas, cortacircuitos por servicio (90 s) y diagnóstico por tipo de fallo.
- La serie de un punto (catálogo y NCSS) usa esa capa; sus URL no cambian.
- Los mensajes separan «sin conexión con NASA THREDDS» de «sin datos».

## 0.10.0-rc.2 — 14 de noviembre de 2026 (corrección en curso)

### Corregido
- Predicciones NASA, vista global: OPeNDAP devolvía **HTTP 400** porque la restricción `tasmax[inicio:salto:fin]` se enviaba con corchetes sin codificar; el Tomcat que sirve THREDDS rechaza `[` y `]` sin codificar en la consulta, y los navegadores no los codifican. Ahora viajan como `%5B` y `%5D` (`encodeConstraint` en `services/threddsRequest.js`).

### Diagnóstico
- Nuevo `services/threddsRequest.js`: cada fallo de THREDDS en la vista global se clasifica (400 mal construida, 404 inexistente, 413 demasiado grande, 5xx servidor, red/CORS, tiempo agotado, respuesta no válida) con URL, tiempo y extracto de la respuesta. Tiempos máximos de 30 s para la descripción y 180 s para los datos.
- Serie de un punto: el mensaje de «Failed to fetch» ahora indica la variable, el año, el tiempo transcurrido y la URL. Las solicitudes son idénticas a las de 0.9.0-rc.1 (comprobado URL por URL).

## 0.10.0-rc.1 — 14 de noviembre de 2026 (candidata)

Evolución de la experiencia visual e interactiva sobre 0.9.0-rc.1. Se asignará 0.10.0 tras la verificación pendiente de `docs/PRUEBAS.md`.

### Nuevo
- Pantalla de inicio: nombre a un lado y el globo 3D real junto al borde opuesto; «Comenzar» lo hace girar, lo lleva al centro y revela la navegación.
- Globo único y persistente compartido por todas las secciones, con capas por sección.
- Navegación en cuatro secciones: Globo, Predicciones NASA, Simulación y Agricultura; menú inferior en teléfonos.
- Predicciones NASA: selector de años 1950–2100 (táctil y por teclado), escenarios SSP2-4.5 y SSP5-8.5, indicadores TXge35, TXx y TXm sobre el globo, avisos exploratorios con umbrales documentados, detalle con nombre de región (Nominatim) y serie anual del punto.
- Servicio `nexGddpGlobal.js` con lectores propios `dapBinary.js` (OPeNDAP) y `netcdf3.js` (NCSS), y `reverseGeocoding.js`.
- Simulación hipotética con reglas visuales explícitas (`science/simulationRules.js`).
- Sección Agricultura reservada, sin contenido.
- 15 pruebas nuevas (41 en total).

### Cambiado
- El módulo de proyecciones de un punto pasó de la pantalla principal a Predicciones NASA, sin cambios funcionales.
- `nexGddp.js` exporta su resolución de catálogo, la regla historical/SSP, las conversiones y los filtros, para no duplicarlos; su lógica no cambió.

### Corregido
- Botón de inicio invisible con movimiento reducido.
- Desbordes horizontales en móvil: ancho inicial de los gráficos, etiqueta 2100 del selector de años y línea temporal de NEX (presente también en 0.9.0-rc.1).
- Zoom automático al enfocar campos en teléfonos.
- Caché de catálogo con solicitudes canceladas en la vista global.

## 0.9.0-rc.1 — 14 de noviembre de 2026 (candidata)

Rediseño visual integral sobre la base funcional de v0.8.0. Se asignará 0.9.0 cuando se complete en el navegador la verificación pendiente descrita en `docs/PRUEBAS.md`.

### Interfaz e identidad
- Nueva identidad GeoClimate: logotipo SVG propio con la O convertida en planeta y la A en señal de alerta; favicon; paleta negro, blanco, verde y ámbar; tipografía Archivo.
- Pantalla de entrada con animación única del planeta y transición a la plataforma.
- Nueva distribución: escenario a pantalla completa (globo/mapa), panel lateral de lugar y tiempo actual, módulos de análisis en pestañas que se montan al abrirse y quedan montados.
- Control explícito «Planeta / Región» además del cambio por zoom; texturas Satélite/Nocturna; base cartográfica oscura u original (mismas teselas OSM y atribución).
- Componente de gráfico compartido (SVG, sin dependencias): ejes con unidad, información emergente, teclado, cortes en valores ausentes.
- Franja de procedencia en cada módulo y pestaña «Fuentes y método».
- NEX: línea temporal 1900–2100 como selector, comparación SSP2-4.5 / SSP5-8.5 con tabla de diferencias, etiqueta «Simulación climática», detalle de errores parciales.
- Buscador con navegación por teclado.
- Retiradas las etiquetas de desarrollo («LABORATORIO · V0.8.0», «EN ESTA VERSIÓN»).
- Estado y lógica de selección extraídos de `App.jsx` a `hooks/`.

### Correcciones
- NASA POWER: el periodo «13» (valor anual) ya no se trata como un mes; se informan los periodos excluidos y los valores −999.
- NEX: la década por defecto (2091–2100) no existía entre las opciones y el módulo no consultaba nada al abrirse; los periodos son ahora 1950 y 1951–1960 … 2091–2100, como en la documentación.
- Historial diario: las fechas mostradas son las de los días que traen datos.
- Buscador: elegir un resultado ya no vuelve a abrir la lista.
- Texturas del globo fijadas a three-globe 2.45.6.

### Servicios (cambios compatibles, lógica científica intacta)
- `nasaPower.js`: excluye meses 13 y fuera de 1–12; añade `annualPeriodsExcluded` y `missingValues`.
- `historicalWeather.js`: `startDate`/`endDate` de las filas válidas; añade `requestedStartDate`, `requestedEndDate`, `daysReturned`, `daysWithPrecipitation`.
- `nexGddp.js`: devuelve `realizations`, `revisions` y `experiment` por año (solo procedencia); mensaje de archivo no encontrado neutral sobre la revisión v2.0. Sin cambios en rutas, conversiones, resúmenes, concurrencia ni cancelación.
- `weather.js`, `geocoding.js`: sin cambios.

### Documentación y pruebas
- README reescrito según el producto actual (cartografía MapLibre, concurrencia 3, fuentes).
- `docs/AUDITORIA-v0.8.0.md`, `docs/DISENO.md`, `docs/PRUEBAS.md`.
- `npm test`: 26 pruebas de servicios con respuestas simuladas (`node --test`).

---

## Notas de versiones anteriores (trasladadas del README de v0.8.0 sin cambios)

### Actualización v0.6.3: robustez de NASA THREDDS

El servicio de proyecciones consulta primero el catálogo XML de THREDDS para identificar el archivo NetCDF publicado para cada variable y año. Si el catálogo no está disponible desde el navegador, intenta las nomenclaturas conocidas del archivo (sin sufijo, `_v1.1` y `_v1.2`). La aplicación prioriza la revisión más reciente que figure en el catálogo y limita la concurrencia a tres solicitudes para reducir la presión sobre el servicio.

Un HTTP 404 ya no se interpreta automáticamente como ausencia de proyecciones para todo el año: se prueban las revisiones conocidas y, si ninguna está disponible, el mensaje identifica los archivos comprobados. Otros códigos HTTP se muestran como errores distintos y no provocan reintentos de nombres de archivo.

Esta mejora hace más robusta la resolución de rutas, pero la disponibilidad final depende del catálogo y del servicio NASA en el momento de la consulta. Debe validarse en el navegador con una conexión real antes de considerar la integración verificada.


### NEX-GDDP-CMIP6 · v0.6.3

Se amplió la detección de archivos NASA THREDDS: primero consulta el catálogo XML y, si no entrega archivos, consulta también el catálogo HTML y extrae los enlaces `dataset`. Esto evita depender exclusivamente de `catalog.xml` cuando el servidor publica el listado en HTML. Se mantienen las revisiones v1.2, v1.1 y v1.0 como alternativas; no se generan ni sustituyen datos.


En v0.6.3 se añadió explícitamente la revisión `_v1.0.nc` a la resolución de archivos, además de reforzar la normalización de `urlPath` y la lectura de enlaces de catálogos THREDDS. La integración sigue consultando directamente el servicio NASA NCCS; no utiliza Google Earth Engine ni requiere credenciales externas.


### v0.6.5 — revisión de archivos y catálogo NASA

La búsqueda de archivos reconoce también el sufijo `_v2.0.nc` si aparece publicado en el catálogo THREDDS, además de las revisiones v1.2, v1.1, v1.0 y archivos sin sufijo. La selección se basa en los archivos anunciados por el catálogo, no solo en nombres construidos. El mensaje de error identifica el catálogo consultado y aclara que la documentación pública de NCCS enumera v1.x para THREDDS; la nota técnica v2.0 no garantiza que esos archivos estén disponibles en ese servicio.

### v0.6.4 — descubrimiento dinámico de realizaciones NASA

La consulta NEX-GDDP-CMIP6 ya no depende exclusivamente de la realización fija `r1i1p1f1`. Primero consulta el catálogo del modelo y escenario para descubrir las realizaciones publicadas por NASA; después consulta el catálogo de la variable y selecciona el archivo anual disponible. Se corrigió además la normalización de `urlPath` cuando THREDDS devuelve rutas que comienzan con `AMES/NEX/GDDP-CMIP6` sin barra inicial, evitando duplicar la raíz al construir la URL NCSS. Se mantiene el acceso directo al servicio THREDDS de NASA, sin Earth Engine ni servicios de terceros.

La validación de esta revisión incluye pruebas locales simuladas de descubrimiento de realización, selección del archivo, normalización de rutas, construcción NCSS y conversión de unidades. La disponibilidad real del servidor NASA debe verificarse desde el navegador del usuario.


## v0.7.0 — línea climática de largo plazo

El módulo NEX-GDDP-CMIP6 se amplía a décadas desde 1950 hasta 2100. Para cada año, la consulta usa el experimento `historical` de 1950 a 2014 y el escenario SSP elegido desde 2015 hasta 2100. La década 2011–2020 combina los últimos años históricos (2011–2014) con los primeros años del escenario seleccionado (2015–2020). Cada consulta sigue limitada a un máximo de diez años para controlar el volumen de solicitudes NCSS.

La escala visual se presenta como 1900–2100, pero 1900–1949 se marca explícitamente como periodo sin cobertura de NEX-GDDP-CMIP6. No se rellenan ni inventan datos para esos años. La serie histórica de este producto es una simulación climática del modelo, no una observación instrumental.


## v0.8.0 — cartografía multinivel

La exploración combina el globo 3D de referencia con una vista cartográfica regional. Al acercar el globo a una ubicación seleccionada (altitud de cámara inferior a 0,48), la interfaz cambia a un mapa interactivo de OpenStreetMap renderizado con MapLibre GL JS. El mapa conserva las coordenadas del punto activo, permite acercar hasta el nivel de detalle disponible por el proveedor y permite seleccionar otro punto haciendo clic. El control «Volver al globo 3D» regresa a la vista planetaria; «Vista global» restablece el inicio.

La capa base utiliza teselas raster de OpenStreetMap y muestra su atribución visible. El servicio estándar de teselas de OpenStreetMap tiene una política de uso; para despliegues públicos de alto tráfico o producción se debe configurar un proveedor de teselas apropiado o alojar una infraestructura propia. La cartografía no altera ni aumenta la resolución de los datos climáticos: el punto seleccionado sigue asociado a las cuadrículas nativas de cada producto. La integración de capas oficiales de IGAC/Colombia en Mapas puede añadirse como una capa temática independiente en una siguiente iteración.

Fuentes cartográficas y técnicas: [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/), [OpenStreetMap Copyright](https://www.openstreetmap.org/copyright) y [política de teselas de OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).
