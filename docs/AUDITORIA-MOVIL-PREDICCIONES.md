# Auditoría de Predicciones NASA en móviles (0.21.0-rc.1)

Capa térmica y advertencias de Predicciones NASA en teléfonos, tabletas y escritorio. No cambia ningún dato, conversión, escenario, umbral, regla de evaluación ni interpretación de la incertidumbre: las correcciones son de visualización, interacción y ciclo de vida.

## Cómo se probó

| Entorno | Qué es | Para qué sirvió |
|---|---|---|
| Vista previa QA (Chromium/Playwright) | Código real de la aplicación con sustitutos de react-globe.gl, MapLibre y NASA (datos de prueba deterministas). Emulación de móvil (`isMobile`, `hasTouch`, toques reales con `touchscreen.tap`). | Las 8 pruebas obligatorias en 360×740, 390×844, 430×932, 820×1180 y 1440×900, más el giro a horizontal de cada una (`mobile-audit.mjs`). Comparación con el código anterior. |
| `localhost:5173` del usuario (0.19.0-rc.1, bibliotecas reales, WebGL real) | Panel del navegador de la app de escritorio, emulación de móvil (390×844 y 375×812, agente de usuario Android, 5 puntos táctiles). | Comprobar el WebGL real en emulación móvil (relación de píxeles 1,5 en «Equilibrada»), los toques en los controles y el comportamiento sin datos y sin conexión con NASA. |
| Dispositivo móvil físico | **No disponible.** | Nada se validó en hardware real. |

## Qué fallaba y se reprodujo

1. **Leyenda y clave de avisos ocultas en pantallas de hasta 860 px** (`.stage-key { display: none }`). En el teléfono, el globo mostraba colores térmicos y símbolos sin leyenda. Las leyendas solo estaban en el panel, varios cientos de píxeles más abajo. Era la causa principal de que la capa «pareciera no funcionar».
2. **Al activar la capa sin evaluación calculada, el globo no cambiaba.** Faltan los datos de NASA, y el aviso («La capa térmica aparecerá cuando la evaluación esté calculada») solo estaba en el panel, fuera de la vista de quien mira el globo.
3. **El valor de una celda térmica no se podía consultar con el dedo.** La ficha solo respondía a `pointermove`, que no existe sin ratón. Comprobado con el código anterior: un toque daba «sin ficha». Con la corrección se ve, por ejemplo, «36,5 °C · TXm 2041–2050».
4. **Al cambiar de módulo y volver, Predicciones se reiniciaba**: capa térmica apagada, SSP2-4.5, 2050 y modo por defecto. El estado vivía en la sección, que se desmonta al cambiar de módulo. Afectaba también al escritorio.
5. **Horizontal en teléfono.**
   - Con 844 × 390, el globo quedaba en unos 218 px de alto.
   - Con 932 × 430 se aplicaba el diseño de escritorio: barra superior cortada, barra de años fuera de la pantalla y globo de 242 px.
6. **El aviso «Proyección de un modelo climático: no son observaciones» se cortaba** con puntos suspensivos («no s…») en 360–390 px. También se vio en el WebGL real.
7. **El botón «Año siguiente» quedaba cortado** en el borde derecho por debajo de unos 420 px.
8. **El nivel gráfico bajaba por una pausa de dibujado.** El navegador puede pausar el dibujado sin cambiar de pestaña: pantalla bloqueada, cambio de app, página ralentizada. Esa pausa se medía como dispositivo lento y bajaba el nivel gráfico para el resto de la visita. Comprobado con el código anterior: una pausa de 6 s bajó de «Alta» a «Equilibrada».
9. **Marcadores no mostrados sin explicarlo.** En «Valores del año» se marcan como máximo 40 puntos alto o crítico. El texto decía «máx. 40», pero no cuántos quedaban sin símbolo.

## Correcciones

| # | Corrección | Archivos |
|---|---|---|
| 1 | La clave (leyenda térmica compacta y símbolos de aviso) se mantiene sobre el globo en móviles, encima del selector 3D/2D, sin captar toques (el globo se sigue arrastrando a través de ella). | `styles/evaluation.css` |
| 2 | Estado corto sobre el globo cuando la capa está pedida pero aún no dibujada: pendiente, preparando, sin conexión o sin cobertura. El panel conserva la explicación completa. | `sections/PredictionsSection.jsx`, `i18n/en.js`, `styles/evaluation.css` |
| 3 | Toque sin arrastre: muestra la ficha de la celda. Arrastre: la oculta. La ficha se mantiene dentro del área del globo y se cierra al cambiar los valores. | `components/GlobeView.jsx` |
| 4 | Los ajustes de vista de Predicciones (escenario, año, indicador, muestreo, modo, capa térmica y tipo) se recuerdan en memoria durante la sesión de la página. No se guardan en el navegador. | `hooks/sessionStore.js`, `hooks/useSessionState.js`, `sections/PredictionsSection.jsx` |
| 5 | Teléfonos en horizontal (hasta 1100 × 520 px) usan la distribución móvil. El globo ocupa toda la altura visible y la navegación inferior se compacta en una línea. | `styles/sections.css`, `layout.css`, `map.css`, `i18n.css`, `evaluation.css`, `news.css` |
| 6 | El aviso de proyección pasa a dos líneas en lugar de cortarse; la nota de polos del mapa 2D baja para no tocarlo. | `styles/sections.css`, `styles/map.css` |
| 7 | En móviles, el año y su escenario pueden ocupar dos líneas, y los dos botones de año quedan visibles. | `styles/sections.css` |
| 8 | Una pausa de más de 500 ms entre fotogramas reinicia la medición en lugar de contar como lentitud. Con fotogramas lentos sostenidos, el nivel sigue bajando como antes. | `components/GlobeView.jsx` |
| 9 | Cuando hay más de 40 puntos alto o crítico, se indica cuántos se marcan y cuántos hay en total. | `sections/PredictionsSection.jsx`, `i18n/en.js` |

## Lo que se comprobó y estaba bien

- **Datos y renderizado.**
  - Los datos térmicos llegan al globo como una sola malla: 3213 vértices, opacidad 0,42 en «Encendida» y 0,26 en «Ambas».
  - En el mapa 2D: 357 polígonos.
  - Los colores corresponden a la escala fija: TXm de −25 a 40 °C; anomalía con escala propia, centrada en cero.
- **Leyendas.** Panel y clave sobre el globo muestran el mismo título y las mismas marcas, y se actualizan con el año (2041–2050 → 2081–2090), el escenario y el tipo (temperatura o anomalía).
- **Avisos.**
  - Se recalculan con año y escenario. Ejemplo con los datos de prueba:
    - SSP2-4.5 2050: 49 riesgo elevado, 206 atención, 101 sin señal, 1 insuficiente.
    - SSP5-8.5 2050: 177, 154, 25, 1.
    - SSP5-8.5 2090: 342, 14, 0, 1.
  - Los que dejan de cumplirse desaparecen. En «Evaluar el cambio» cada punto evaluado tiene su símbolo (357 de 357).
  - Las cuatro categorías se distinguen por forma y color:
    - **riesgo elevado**: triángulo rojo;
    - **atención**: círculo naranja con «!»;
    - **sin señal relevante**: círculo azul con «–»;
    - **evidencia insuficiente**: círculo discontinuo.
  - La categoría «sin señal» indica que no es ausencia de riesgo. «Evidencia insuficiente» no se clasifica.
  - La ayuda («?») explica cada categoría y el criterio.
- **Interacción.** Tocar un aviso abre su detalle, y en móvil la página se desplaza hasta él. Los controles de la capa responden al toque (también con WebGL real en emulación).
- **Ubicación.** El campo térmico es global: elegir otra ubicación no lo cambia, por diseño. Cambian el punto evaluado más cercano y la serie.
- **Otros.**
  - Memoria: las mallas sustituidas se liberan (tras cambiar de tipo: 4 materiales creados y 2 liberados; los 2 restantes son los de la malla visible).
  - Errores de consola: ninguno en ningún tamaño.

## No se pudo reproducir o validar

- **Dispositivo físico.** No se tuvo acceso: no hay validación en hardware real (GPU móvil, memoria limitada, pérdida de contexto WebGL).
- **Capa térmica con datos reales de NASA en el WebGL real.** Durante la auditoría, `ds.nccs.nasa.gov` no respondía desde el equipo del usuario (`ERR_CONNECTION_TIMED_OUT` en el catálogo y en la mayoría de los `.dds`). La aplicación se comportó como debe: dejó de insistir, mostró «Sin conexión con NASA THREDDS … no se muestran valores inventados» y ofreció reintentar.
- **Giro de pantalla con WebGL real.** El panel del navegador estaba oculto y no dibujaba fotogramas, así que el `ResizeObserver` no se disparaba. La prueba no fue concluyente con WebGL real; en la vista previa QA el lienzo se ajusta en ambos sentidos (390×473 ↔ 844×292).

## Causa de fondo y recomendación

En un teléfono, la capa térmica y los avisos dependen de que se calcule primero la evaluación. Eso exige leer de NASA THREDDS unos 40 archivos anuales (unos 32 MB por década) directamente en el navegador. Por red móvil, o cuando THREDDS está lento como durante esta auditoría, puede tardar mucho o no completarse. El conjunto precalculado (`public/data/nex/v1`) está vacío.

Generarlo, con `node scripts/build-nex-datasets.mjs` en un equipo con acceso a NASA, y publicarlo con el sitio reduciría la descarga a unos 15 kB comprimidos por década y variable. La capa funcionaría al instante en móviles, con los mismos cálculos (`docs/DATOS-PRECALCULADOS.md`). No se hizo aquí porque este entorno no tiene acceso a NASA.

## Pendiente

- Validar en al menos un Android y un iPhone reales, en vertical y horizontal, con la evaluación calculada.
- En 360 px con «Ambas», la clave cubre la franja sur del globo. Los avisos de esa zona siguen accesibles por toque, porque la clave deja pasar los toques, y en la lista del panel.
