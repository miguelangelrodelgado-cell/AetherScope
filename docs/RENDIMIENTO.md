# Rendimiento y memoria (desde 0.16.0-rc.1)

## Causa del congelamiento

El problema no estaba en una sola pieza: era la combinación de un bucle de renderizado de React a la frecuencia de fotogramas con capas del globo que se volvían a procesar en cada fotograma.

1. **La cámara volvía a renderizar toda la aplicación en cada fotograma.** react-globe.gl llama a `onZoom` en cada cambio de cámara (arrastre, zoom, vuelo programado). `App` guardaba la altitud en el estado de React, así que cada fotograma de movimiento renderizaba `App`, el panel de Predicciones completo y `GlobeView` (medido: 1 render por fotograma; 2 en desarrollo por el modo estricto).
2. **Cada render cambiaba ocho propiedades del globo.** `GlobeView` pasaba funciones nuevas en cada render (`htmlElement`, `onPointClick`, `onPolygonClick`, `ringColor`, `onZoom`, `onGlobeClick`, `onGlobeReady`, `htmlElementVisibilityModifier`). Para globe.gl una función nueva es una propiedad cambiada y vuelve a procesar la capa correspondiente. `htmlElement` afecta a los cientos de marcadores HTML. Medido: 1 904 reprocesos de capas en 240 fotogramas.
3. **Capa térmica: una malla, un material y un contorno por celda** (≈ 160–650 celdas, unas 700 llamadas de dibujo). Además, cambiar entre «Encendida» y «Ambas», o el idioma, creaba objetos nuevos y el globo regeneraba todas las geometrías. Los materiales no se liberaban.
4. **Coste por fotograma en el navegador:**
   - un filtro CSS `drop-shadow` en cada uno de los 357 marcadores, que se mueven con la cámara;
   - un desenfoque de fondo (`backdrop-filter`) sobre el lienzo WebGL, que cambia en cada fotograma;
   - 6–8 nodos DOM por marcador (SVG en línea);
   - escrituras de estilo en todos los marcadores en cada fotograma, aunque no cambiaran.
5. **Resolución completa en pantallas de alta densidad** (pixel ratio 2–3 sin límite) y relieve (bump map) siempre activo.
6. **Mapa 2D:** todos los marcadores se borraban y se volvían a crear con cada cambio de capa. Puntos, polígonos y celdas compartían una sola actualización de fuentes.

En un equipo modesto, 2 + 3 + 4 bastan para que cada fotograma tarde cientos de milisegundos. Mientras el globo se mueve, el hilo principal no queda libre y el navegador muestra «La página no responde».

## Optimizaciones

- **Sin renders de React por la cámara:** la altitud se guarda en una referencia (`App.jsx`).
- **Propiedades estables hacia react-globe.gl** (`useCallback` y una referencia con los últimos callbacks).
  - `htmlTransitionDuration={0}`: sin animación de posición de cientos de marcadores en cada cambio de datos.
  - Puntos y avisos de «Valores del año» memorizados: seleccionar una celda ya no recrea 213 puntos y 40 avisos.
- **Capa térmica en un solo objeto Three.js** (`thermalMesh.js`, `thermalGeometry.js`, mediante la capa personalizada de globe.gl):
  - una malla indexada con color por vértice y un único conjunto de contornos: 2 llamadas de dibujo en lugar de unas 700;
  - la geometría se crea solo cuando cambian las celdas; «Encendida»/«Ambas» solo cambia la opacidad del material;
  - recursos liberados al apagar o cambiar los datos, y al desmontar;
  - la malla no recibe eventos de puntero: el clic llega al globo, como antes, y la ficha emergente se calcula desde las coordenadas;
  - cada celda conserva sus vértices y su color: la correspondencia celda ↔ dato no cambia.
- **Marcadores:**
  - 2 nodos DOM por punto de evaluación;
  - icono en imagen compartida por categoría, con la sombra incluida (sin filtro CSS por marcador);
  - la visibilidad por oclusión se escribe solo cuando cambia.
- **Mapa 2D:**
  - las celdas térmicas tienen fuente y capa propias, con opacidad por propiedad de pintura;
  - cada fuente se actualiza solo cuando cambian sus datos;
  - los marcadores se reutilizan mientras su dato siga en la capa.
- **Pestaña en segundo plano:** el globo deja de renderizar (`pauseAnimation`).
- **Niveles de calidad gráfica** (`services/graphicsQuality.js`, selector en la barra superior; elección guardada en el navegador):

| | Alta | Equilibrada | Ligera |
| --- | --- | --- | --- |
| Pixel ratio máx. | 2 | 1,5 | 1 |
| Relieve del globo | sí | no | no |
| Atmósfera | sí | sí | no |
| Lados de cada cilindro de valor | 12 | 8 | 6 |
| Paso de curvatura de las celdas térmicas | 1,5° | 2,5° | 5° |
| Desenfoque de paneles / sombra de avisos | sí | no | no |
| Parpadeo de avisos críticos | sí | sí | no (el color y la forma se mantienen) |
| Antialias (al crear el globo) | sí | sí | no |

  - **Automático:** se elige según lo que informa el dispositivo:
    - renderizador por software o sin WebGL → ligera;
    - ≤ 2 GB o ≤ 2 núcleos → ligera;
    - teléfono con ≤ 4 GB o ≤ 4 núcleos → ligera; otro teléfono → equilibrada;
    - ≤ 4 GB o ≤ 4 núcleos → equilibrada.
  - Los valores desconocidos (Safari, Firefox) no bajan el nivel.
  - En modo automático, si la frecuencia medida se mantiene por debajo de 24 fps en ventanas de 4 s, el nivel baja un escalón. No se evalúan las dos primeras ventanas, que incluyen la carga de texturas.
  - **Ningún nivel cambia los datos:** mismas celdas, puntos, alertas, clasificaciones y valores.

## Sin cambios

Cálculos, datos de NASA, umbrales, conversiones, resolución y significado de los datos, clasificación de evidencia insuficiente y metodología de evaluación. Los servicios, la carpeta `science/` y los hooks de datos no se modificaron.
