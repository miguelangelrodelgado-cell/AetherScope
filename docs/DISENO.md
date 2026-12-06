# Propuesta visual de AETHERSCOPE

Concepto: **una ventana interactiva al comportamiento climático del planeta.** La interfaz se comporta como la consola de un centro de observación: el planeta ocupa la mayor parte de la pantalla, la información acompaña sin taparlo y cada dato declara de dónde viene.

## Identidad

**Nombre.** AETHERSCOPE (desde 0.20.0-rc.1; antes GeoClimate). En los textos corridos y en las etiquetas accesibles se escribe «AetherScope», para que los lectores de pantalla lo lean como una palabra y no letra por letra; el logotipo, el título de la pestaña y la metadata usan AETHERSCOPE. Lema: «Observing Earth's Climate».

**Logotipo.** El nombre se dibuja como un trazo geométrico monolínea sobre una altura de mayúscula de 100 unidades, sin depender de una fuente. Así la A de alerta y la O planeta comparten el grosor y las métricas de las demás letras en lugar de ser iconos pegados. Letras: E, T, H, R, S, C y P, construidas con rectas y arcos circulares; P y R comparten el mismo óvalo, y la S está formada por dos arcos del mismo radio. Letras en hueso, planeta salvia y signo de alerta ámbar sobre grafito (desde 0.23; antes negro, blanco y verde neón).

- **La O de SCOPE es el planeta**: contorno verde brillante del mismo grosor que las letras, un poco más grande que ellas (corrección óptica), con una retícula tenue de tres paralelos y meridianos, y un punto que marca una ubicación. En la pantalla de entrada el contorno se dibuja una sola vez empezando arriba a la derecha y girando en sentido antihorario, como el trazo del boceto original; después los meridianos giran muy despacio (un ciclo de 24 s, «un día»).
- **La primera A, la de AETHER, es la alerta**: un triángulo de vértices redondeados con el signo de exclamación ámbar en el lugar del travesaño. Se lee como A dentro de la palabra y como señal de advertencia por sí sola.
- **Favicon**: el planeta solo (la O de SCOPE), que a 16 px es más legible que la palabra completa.
- Archivos: `src/components/brand/` (geometría, `Wordmark`, `PlanetGlyph`, `PlanetMark`) y `public/favicon.svg`.

**Lema.** Se conserva *Observing Earth's Climate*, como pidió el cliente. Alternativa en español si se prefiere una interfaz monolingüe: *Observar el clima de la Tierra*.

## Sistema visual «instrumento de campo» (desde 0.23.0-rc.1)

0.23 sustituye el negro puro con verde neón (0.19–0.22) por un sistema más sobrio, tomado de la referencia visual elegida por el cliente: grafito, verde salvia, títulos y cifras en serifa, controles silenciosos y navegación flotante en el teléfono. Los colores de los datos científicos no cambian.

### Paleta

| Token | Valor | Uso |
|---|---|---|
| `--void` | `#17191a` | Grafito: fondo de la página |
| `--surface` / `--surface-2` / `--surface-3` | `#1c1f20` / `#232728` / `#2c3132` | Hojas y paneles / tarjetas, campos y controles / elemento elegido o pulsado. **La profundidad se expresa con luminosidad, no con bordes** |
| `--overlay` | grafito al 94 % | Controles y leyendas sobre el globo (opacos, sin desenfoque) |
| `--line` / `--line-strong` | `#2a2f30` / `#383e3f` | Líneas finas entre grupos / contorno de campos y tablas |
| `--text` / `--text-2` / `--text-3` | `#ecede8` / `#aeb4b0` / `#929995` | Hueso, secundario y auxiliar (contraste ≥ 4,7:1 sobre todas las superficies) |
| `--green` / `--green-hover` / `--emerald` | `#8bd49a` / `#a8e3b4` / `#5fae73` | Salvia: identidad, foco, acción principal y elemento elegido |
| `--green-ink` | `#10261a` | Texto sobre rellenos salvia (9:1) |
| `--amber` | `#e8c35a` | Atención: avisos, simulación hipotética, categorías de amenaza, estrés potencial |
| `--error` | `#ea868d` | Coral: errores y «Riesgo elevado» del laboratorio |

Colores de datos, sin cambios desde 0.10: máxima `#ff7a52`, media `#f2f4f3`, mínima `#6cbcff`, precipitación `#3d9bff`, simulación histórica `#a9b1ad`, SSP2-4.5 `#f2b134`, SSP5-8.5 `#ff4b3e`, niveles y clases de la evaluación y rampas térmicas.

**Forma.** Radios: 6 px etiquetas, 10 px controles, 14 px tarjetas, 22 px hojas del teléfono y barra flotante. Dos sombras: `--shadow-float` (controles sobre el globo) y `--shadow-pop` (menús, fichas, diálogos). Sin degradados decorativos ni `backdrop-filter`. Espaciado en pasos de 4 px (`--s-1` … `--s-10`).

**Estados.** Elegido: superficie más clara y texto salvia (segmentados, idioma) o fondo salvia tenue con contorno salvia (chips, países). Avisos (`.status`): fondo teñido e icono de color, sin marcos.

### Tipografía

- **Newsreader** (serifa con tamaños ópticos, Google Fonts) para títulos de sección, de panel y de tarjeta, y para las **cifras científicas grandes**: temperatura actual, año del selector, cifras clave de los módulos, recuentos de estados y especies. Cifras de caja alta y tabulares (`--figures`).
- **Archivo** para la interfaz: etiquetas, controles y cuerpo. Sigue dibujando el logotipo.
- Escala: 12 / 13 / 15 / 17 / 22 / 32 / 44 px. Nada por debajo de 12 px, salvo los créditos de foto superpuestos en las tarjetas compactas del teléfono (11 px). Minúscula de frase; sin mayúsculas sostenidas (el botón de entrada dejó de ir en mayúsculas espaciadas).

### Navegación

- **Escritorio**: pestañas de texto; la sección actual va en hueso con un punto salvia debajo. Nombres largos desde 1960 px, cortos desde 1580 px e iconos por debajo (el nombre completo queda como etiqueta accesible y descripción emergente).
- **Teléfono**: barra flotante redondeada, separada 10 px de los bordes, con la pestaña actual sobre una superficie más clara. El contenido reserva `--nav-clearance` debajo.
- **Cabecera del teléfono**: en Globo, Predicciones y Simulación, el buscador ocupa su propia fila a lo ancho (antes quedaba cortado a una palabra).

### Teléfono: hojas sobre el globo

El primer bloque bajo el globo (el panel de Globo, el selector de año de Predicciones, el panel de Simulación) es una hoja: esquinas superiores de 22 px, un asa y 18 px de solapamiento con el globo. En Biodiversidad, las especies se muestran como filas compactas (foto a la izquierda), y la ficha de especie se abre como hoja inferior. Los chips de filtros y países se desplazan en una fila en lugar de apilarse.

## Pantalla de entrada

Fondo grafito, logotipo a la izquierda y el globo 3D como protagonista a la derecha, lema en serifa debajo y una única acción, «Comenzar» (botón relleno salvia). Las fuentes de datos aparecen en una línea discreta al pie. La plataforma se carga detrás mientras tanto, de modo que el globo ya está listo al entrar. La transición es un fundido con una ligera reducción de escala (0,75 s). Se muestra una vez por sesión del navegador y respeta `prefers-reduced-motion`.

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
1. Lo numérico manda: los valores científicos van en serifa grande y sus etiquetas, pequeñas y discretas.
1. Profundidad por luminosidad, no por bordes; los bordes solo separan datos.
2. Una sola animación memorable (el trazo del planeta); el resto del movimiento responde a acciones del usuario.
3. Cada número dice de dónde viene, en qué unidad está y qué no es.
4. La estética nunca cambia un dato.
