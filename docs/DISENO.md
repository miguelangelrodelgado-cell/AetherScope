# Propuesta visual de AETHERSCOPE

Concepto: **una ventana interactiva al comportamiento climático del planeta.** La interfaz se comporta como la consola de un centro de observación: el planeta ocupa la mayor parte de la pantalla, la información acompaña sin taparlo y cada dato declara de dónde viene.

## Identidad

**Nombre.** AETHERSCOPE (desde 0.20.0-rc.1; antes GeoClimate). En los textos corridos y en las etiquetas accesibles se escribe «AetherScope», para que los lectores de pantalla lo lean como una palabra y no letra por letra; el logotipo, el título de la pestaña y la metadata usan AETHERSCOPE. Lema: «Observing Earth's Climate».

**Logotipo.** El nombre se dibuja como un trazo geométrico monolínea sobre una altura de mayúscula de 100 unidades, sin depender de una fuente. Así la A de alerta y la O planeta comparten el grosor y las métricas de las demás letras en lugar de ser iconos pegados. Letras: E, T, H, R, S, C y P, construidas con rectas y arcos circulares; P y R comparten el mismo óvalo, y la S está formada por dos arcos del mismo radio. Fondo negro, letras blancas, planeta verde y signo de alerta ámbar.

- **La O de SCOPE es el planeta**: contorno verde brillante del mismo grosor que las letras, un poco más grande que ellas (corrección óptica), con una retícula tenue de tres paralelos y meridianos, y un punto que marca una ubicación. En la pantalla de entrada el contorno se dibuja una sola vez empezando arriba a la derecha y girando en sentido antihorario, como el trazo del boceto original; después los meridianos giran muy despacio (un ciclo de 24 s, «un día»).
- **La primera A, la de AETHER, es la alerta**: un triángulo de vértices redondeados con el signo de exclamación ámbar en el lugar del travesaño. Se lee como A dentro de la palabra y como señal de advertencia por sí sola.
- **Favicon**: el planeta solo (la O de SCOPE), que a 16 px es más legible que la palabra completa.
- Archivos: `src/components/brand/` (geometría, `Wordmark`, `PlanetGlyph`, `PlanetMark`) y `public/favicon.svg`.

**Lema.** Se conserva *Observing Earth's Climate*, como pidió el cliente. Alternativa en español si se prefiere una interfaz monolingüe: *Observar el clima de la Tierra*.

## Paleta

| Token | Valor | Uso |
|---|---|---|
| `--void` | `#000000` | Fondo principal (negro puro) |
| `--surface` / `--surface-2` / `--surface-3` | `#0a0c0b` / `#111413` / `#191d1b` | Paneles / tarjetas y campos / estado pulsado |
| `--overlay` | `#050606` | Controles y leyendas sobre el globo: opacos, sin desenfoque (desde 0.19) |
| `--line` / `--line-strong` | `#1e2422` / `#2e3633` | Bordes |
| `--text` / `--text-2` / `--text-3` | `#ffffff` / `#b8c0bc` / `#8a938f` | Texto principal, secundario y auxiliar (≥ 6:1 sobre negro) |
| `--green` / `--green-hover` / `--green-line` | `#2be38a` / `#5cf0a8` / 50 % | Identidad, foco, acción principal; **selección** (contorno verde en segmentados, navegación y escenarios) |
| `--emerald` | `#10b26a` | Estado pulsado/secundario |
| `--amber` | `#ffb020` | **Solo advertencias**: alertas, «Simulación climática», «Simulación hipotética» (aviso, insignia y fuente; antes en azul), punto de la insignia «Proyección de un modelo» |
| `--error` | `#ff7a45` | Errores |

Colores de datos, solo donde significan algo: máxima `#ff7a52`, media `#f2f4f3`, mínima `#6cbcff`, precipitación `#3d9bff`, simulación histórica `#a9b1ad`, SSP2-4.5 `#f2b134`, SSP5-8.5 `#ff4b3e` (la convención cálida/roja de los informes del IPCC). Sin degradados decorativos ni efectos de cristal: desde 0.19 no queda ningún `backdrop-filter`; todo lo que flota sobre el globo usa `--overlay` opaco. Una sola sombra (`--shadow-pop`) en menús y fichas flotantes. Radios: 6 px elementos internos, 8 px controles, 12 px tarjetas y paneles flotantes. Los avisos (`.status`) llevan una franja izquierda de su color (verde cargando, ámbar advertencia, naranja error). Las secciones entran con un fundido de 0,32 s (desactivado con `prefers-reduced-motion`).

## Tipografía

Archivo (variable, con eje de anchura) para toda la interfaz. El corte ensanchado al 112 % se reserva a los títulos de módulo y del panel, que así hacen eco a las proporciones anchas del logotipo; el cuerpo usa la anchura normal. Las cifras usan dígitos tabulares. Escala: 12 / 13 / 15 / 18 / 24 / 36 px. Las etiquetas van en minúscula de frase; no se usan mayúsculas espaciadas ni tipografía monoespaciada para datos.

## Pantalla de entrada

Negro completo, logotipo a la izquierda y el globo 3D como protagonista a la derecha, lema debajo y una única acción, COMENZAR (botón relleno en verde desde 0.19). Las fuentes de datos aparecen en una línea discreta al pie. La plataforma se carga detrás mientras tanto, de modo que el globo ya está listo al entrar. La transición es un fundido con una ligera reducción de escala (0,75 s). Se muestra una vez por sesión del navegador y respeta `prefers-reduced-motion`.

## Distribución de la plataforma

```
┌───────────────────────────────────────────────────────────────────┐
│ GEO◯ CLIM△TE   [ Buscar ciudad, región o país…        ]   Explorador  Análisis │
├───────────────────────────────────────────────┬───────────────────┤
│ [Planeta|Región]                [Satélite|Nocturna] │ Lugar             │
│                                               │  nombre, coordenadas│
│                 GLOBO 3D / MAPA               │  [lat][lon] Ir     │
│                                               │ Tiempo actual      │
│ [lugar · coordenadas]   pista   [Vista global] │  15 °C nublado …   │
├───────────────────────────────────────────────┴───────────────────┤
│ Historial diario | Clima mensual | Proyecciones 1950–2100 | Fuentes │
│ título del módulo + fuente                                         │
│ controles · cifras clave · gráficos · procedencia                  │
└───────────────────────────────────────────────────────────────────┘
```

- **Escenario** (altura de la ventana): globo o mapa a sangre, controles mínimos en las esquinas. «Planeta / Región» hace explícita la transición que antes solo ocurría al acercar el globo (que sigue funcionando). El mapa base puede verse oscuro (luminancia invertida por MapLibre, mismas teselas y atribución) u original.
- **Panel lateral**: lugar activo, coordenadas manuales, tiempo actual y la nota de que cartografía y datos son capas independientes.
- **Análisis**: pestañas accesibles; cada módulo se monta al abrirlo y queda montado, así que cambiar de pestaña no cancela ni repite consultas, y seleccionar un punto ya no lanza descargas a NASA por sí solo.
- **Móvil**: el escenario pasa a ocupar el 62 % de la altura y el panel lateral se apila debajo.

## Módulos y gráficos

Cada módulo sigue la misma jerarquía: título y fuente → controles → cifras clave → gráficos → franja de procedencia (fuente, variables, unidades, periodo, coordenadas de respuesta, resolución, método, limitación visible y «Metodología y limitaciones» desplegable).

Un único componente de serie temporal en SVG, sin librerías nuevas: título del eje con unidad, cuadrícula con pasos «redondos», etiquetas de fecha, leyenda, cursor e información emergente con todas las series y sus unidades, navegación con flechas del teclado. Los valores ausentes cortan la línea: nunca se interpolan.

**Proyecciones NEX-GDDP-CMIP6.** La línea temporal 1900–2100 es a la vez contexto y selector: 1900–1949 aparece rayado como «sin cobertura» y no se puede elegir; los periodos llevan una franja gris (historical), verde (SSP) o mixta (2011–2020). En los gráficos, la simulación histórica va en gris y cada escenario en su color, con una marca en 2015. La comparación SSP2-4.5 / SSP5-8.5 superpone ambos escenarios y añade una tabla con la diferencia. Todos los gráficos de este módulo llevan la etiqueta ámbar «Simulación climática».

## Principios

1. El planeta es el protagonista; todo lo demás se retira.
2. Una sola animación memorable (el trazo del planeta); el resto del movimiento responde a acciones del usuario.
3. Cada número dice de dónde viene, en qué unidad está y qué no es.
4. La estética nunca cambia un dato.
