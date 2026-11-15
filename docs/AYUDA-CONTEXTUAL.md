# Ayuda contextual «¿Qué significa?»

Introducida en 0.11.0-rc.1. Primera sección cubierta: **Predicciones NASA**.

## Qué ve el usuario

Junto a cada indicador, escenario o dato técnico hay un icono «?» discreto (o un enlace «¿Qué significa?» en textos y etiquetas). Al pulsarlo se abre un panel con cuatro niveles:

1. **En pocas palabras**: definición sencilla, sin jerga.
2. **Un ejemplo**: un caso práctico con números ilustrativos (nunca presentados como datos del lugar).
3. **Lo que estás viendo**: interpretación del valor que aparece en pantalla en ese momento (por ejemplo, «Para 2041–2050, la simulación da una máxima diaria media de 19,1 °C»). Solo aparece cuando hay un valor que interpretar y nunca añade umbrales, comparaciones o conclusiones que los datos no sostienen.
4. **Ficha científica** (plegada): unidades, método, fuente y limitaciones.

Al pie, «Ver también» enlaza temas relacionados; «Volver» regresa al anterior.

En escritorio el panel es un recuadro junto al botón; en pantallas de 600 px o menos es una hoja inferior. Se cierra con «Cerrar», Esc, un toque fuera o al desplazar la página (escritorio), y el foco vuelve al botón que lo abrió. Los botones tienen área táctil ampliada y nombre accesible («¿Qué significa? Temperatura máxima diaria media»). Con movimiento reducido no hay animación de entrada.

## Temas disponibles (Predicciones NASA)

| Tema | Identificador |
| --- | --- |
| Temperatura máxima diaria media | `nex.txMaxMean` |
| Precipitación anual total | `nex.annualPrecipitation` |
| Máximo diario del período | `nex.periodMaxDaily` |
| Años disponibles | `nex.availableYears` |
| SSP2-4.5 / SSP5-8.5 | `nex.ssp245`, `nex.ssp585` |
| Diferencia entre escenarios | `nex.scenarioDifference` |
| Modelo ACCESS-CM2 | `nex.model` |
| Realización r1i1p1f1 | `nex.realization` |
| Resolución 0,25° | `nex.resolution` |
| Período histórico | `nex.historical` |
| Proyecciones futuras (no son pronósticos) | `nex.projections` |
| Experimentos historical / SSP | `nex.experiments` |
| Variables tasmax y pr | `nex.variables`, `nex.tasmax`, `nex.pr` |
| Conversión K → °C | `nex.kelvin` |
| Conversión a mm/día y acumulado anual | `nex.precipConversion` |
| Cobertura geográfica y limitaciones | `nex.coverage` |
| Indicadores del globo TXge35, TXx, TXm | `nex.txge35`, `nex.txx`, `nex.txm` |
| Niveles exploratorios | `nex.exploratoryLevels` |
| Muestreo global (densidad) | `nex.globalSampling` |

Evaluación de cambios (0.12.0-rc.1, `src/content/help/es/evaluation.js`):

| Tema | Identificador |
| --- | --- |
| ¿Qué significa cada punto? | `eval.classification` |
| Anomalía climática | `eval.anomaly` |
| Variabilidad natural | `eval.naturalVariability` |
| Cambio comparado con la variabilidad (S/N) | `eval.signalToNoise` |
| Periodo histórico de referencia | `eval.referencePeriod` |
| Década evaluada | `eval.evaluatedPeriod` |
| Riesgo climático | `eval.risk` |
| Evidencia insuficiente | `eval.insufficient` |
| Cambio promedio de los puntos | `eval.pointAverage` |
| Variación porcentual | `eval.percent` |
| Disponibilidad y calidad de los datos | `eval.dataQuality` |
| Globo 3D y mapa 2D | `eval.view2d` |
| Capa térmica | `eval.thermalLayer` |

Los textos de la ficha de cada punto (los tres pasos y las limitaciones) están en `src/content/evaluation/es.js`.

Fuentes del contenido: documentación de NEX-GDDP-CMIP6 (Thrasher et al., 2022, *Scientific Data*), O'Neill et al. (2016) para los SSP, IPCC AR6 GTI para la sensibilidad climática, definiciones ETCCDI y ET-SCI/Climpact para los índices, y la metodología propia del proyecto (`docs/METODOLOGIA-PREDICCIONES-Y-SIMULACION.md`) para los niveles exploratorios.

## Arquitectura

```
src/content/help/
  index.js            getHelpEntry(topic, context, locale), getHelpUi(locale), listHelpTopics(locale)
  es/
    index.js          { ui, entries }  — reúne los archivos por sección
    ui.js             textos de la interfaz del panel
    predictions.js    temas nex.*
    evaluation.js     temas eval.*
src/components/help/
  HelpProvider.jsx    contexto único; guarda tema, valor en pantalla, posición e historial
  HelpButton.jsx      <HelpButton topic="nex.model" context={{ ... }} variant="icon" | "link" />
  HelpPanel.jsx       panel (recuadro o hoja inferior), cierre, foco, navegación
src/styles/help.css
```

- El contenido está separado de los componentes: ningún texto explicativo vive en JSX.
- `Stat` y `SourceStrip` aceptan la propiedad `help: { topic, context }`, de modo que cualquier tarjeta de datos existente puede llevar ayuda sin duplicar marcado.
- `context` recibe **cadenas ya formateadas** por el componente (valor, período, años), así la ayuda repite exactamente lo que el usuario ve y no recalcula nada. La ayuda no importa servicios ni módulos científicos.
- Un solo panel abierto a la vez, montado en `document.body`.

### Añadir una sección (globo, clima actual, historial, simulación, agricultura)

1. Crear `src/content/help/es/<seccion>.js` con temas de prefijo propio (`globe.*`, `weather.*`, `history.*`, `sim.*`, `agri.*`). Cada tema: `title`, `simple`, opcionalmente `example`, `interpret(ctx)` (devuelve texto o `null`), `science { units, method, source, limitations }` y `related`.
2. Añadirlo a `es/index.js`.
3. Colocar `<HelpButton topic="..." />` o la propiedad `help` en `Stat`/`SourceStrip`.
4. `tests/help.test.js` detecta automáticamente los temas usados en `src/` y falla si alguno no tiene explicación o si un «Ver también» apunta a un tema inexistente.

### Añadir un idioma (en, pt)

1. Copiar `es/` a `en/` (o `pt/`) y traducir `ui.js` y las entradas, manteniendo los mismos identificadores.
2. Registrar el idioma en `LOCALES` de `src/content/help/index.js`.
3. Desde 0.14.0-rc.1 el idioma activo llega de `useI18n()` (selector ES | EN) y la ayuda existe en español e inglés (`src/content/help/en/`). Si falta un tema en un idioma, se usa el español. Ver `docs/IDIOMAS.md`.

Los números de las interpretaciones llegan ya formateados en el idioma activo desde los componentes.
