# Descargas, caché y progreso (0.24)

Este documento recoge el diagnóstico, las mediciones y las decisiones técnicas de la fase de optimización de datos. Ninguna optimización reduce registros ni cambia la ciencia: se piden los mismos datos a las mismas fuentes, en mejor orden, una sola vez, y lo descargado se conserva.

## 1. Diagnóstico (mediciones reales, 27 de noviembre de 2026)

Medido desde el navegador del usuario contra las API públicas.

| Operación | Sin otras consultas en curso | Con otras consultas en curso | Notas |
|---|---|---|---|
| Lista de especies de El Paso (faceta, hasta 3000 especies) | 3,7 s | 15–18,5 s | Cesar: 5,4 s. El límite de 20 s quedaba justo; un tiempo agotado provocaba 3 reintentos completos. |
| Taxón (`/species/{key}`) | 3 s | 5–16 s | Antes se pedía primero y el resto esperaba. |
| Nombres comunes | 0,4 s | 1–19 s | |
| Categoría UICN | 1,2 s | 0,4–18 s | |
| Foto de una especie (20 registros completos, 132 kB) | 4,4 s | 12–40 s | **Principal cuello de botella**: ocupaba plazas de GBIF y conexiones del navegador. |
| Búsqueda de nombre en iNaturalist | 2–20 s | — | `/taxa/{id}`, en cambio, 0,25 s. |
| Registros con foto de El Paso (300 por página) | 37–94 s | — | Una página: 94 registros con imagen, **71 especies**. |

Con la versión 0.23, cargar una página de 24 tarjetas sin caché llevó **más de 8 minutos** y terminó con un fallo de red, en una conexión con cortes intermitentes.

**NASA.** Los resúmenes anuales del campo global ya tenían memoria, IndexedDB, solicitudes compartidas, 3 descargas a la vez, reintentos e interruptor de corte, y cada año queda guardado al llegar: una evaluación interrumpida ya se reanudaba. Faltaba la serie de un punto (20 descargas NCSS por visita al mismo lugar, sin caché). La primera evaluación descarga unos 31 MB por variable y escenario (40 años × ~0,8 MB con muestreo 40). Las dos palancas grandes existen pero están apagadas: los conjuntos precalculados (0.13; hay que generarlos con `scripts/build-nex-datasets.mjs` en un equipo con acceso a NASA) y la ruta de servidor con CDN (0.22; `VITE_NEX_SERVER_ROUTE=on` tras comprobarla en Vercel).

## 2. Arquitectura

### Cliente HTTP (`src/biodiversity/http.js`)

- **Prioridades por servidor**: `high` (lo que se lee: listas, nombres, categorías) y `low` (fotos, revisión en segundo plano). Las de baja prioridad usan como mucho parte de las plazas (GBIF: 2 de 4; iNaturalist: 1 de 2) y solo arrancan si no hay de alta esperando.
- **Límite de tiempo por tipo**: `light` 20 s, `heavy` 45 s (facetas de región, páginas de registros, fotos).
- **Reintentos** con espera creciente y variación aleatoria (±20 %) ante 429, 5xx y errores de red; `Retry-After` se respeta; un tiempo agotado se reintenta **una sola vez**.
- **Solicitudes compartidas**: una petición por URL. Se cancela solo cuando **todos** los interesados cancelan (antes, la cancelación del primero hacía fallar a los demás).
- **Cancelación segura**: una solicitud cancelada mientras espera plaza no llega a iniciarse (se corrigió lo mismo en el cliente de NASA THREDDS, que dejaba descargas colgadas hasta su límite de tiempo).
- Contadores para diagnóstico y pruebas: `httpStats()`.

### Caché (`src/biodiversity/store.js`)

- IndexedDB `aetherscope-biodiversity` + memoria (máximo 1500 entradas). Cada entrada guarda su fecha y su caducidad.
- **Copia caducada utilizable**: si la fuente no responde (red, tiempo, 429, 5xx) y existe una copia caducada dentro de su periodo de gracia (tanto como su caducidad, mínimo 30 días), se usa marcada como `stale` con su fecha original. Un «no encontrado» real no se oculta tras una copia vieja.
- **Limpieza**: las entradas pasadas su periodo de gracia se borran una vez por visita (`pruneExpired`).
- **Espacio**: estimación del navegador y petición de almacenamiento persistente, desde «Datos guardados en este navegador».

### Progreso real (`src/services/downloadJob.js`)

Contadores, nunca porcentajes estimados:

| Contador | Significado |
|---|---|
| `requested` | elementos pedidos (a la red o a este navegador) |
| `received` / `fromCache` | respuestas recibidas / de ellas, cuántas de este navegador |
| `processed` | respuestas convertidas en datos utilizables |
| `stored` | resultados guardados en este navegador |
| `failed` | elementos que terminaron en error |
| `pending` | `requested − received − failed` |

Se muestran en Biodiversidad (tarjetas, fotos, revisión de plantas) y en el laboratorio.

### Biodiversidad

- **Tarjetas en paralelo**: taxón, nombres y categoría a la vez; iNaturalist solo si falta un nombre; las partes se guardan juntas (`card:v1:<clave>`), así una tarjeta ya vista es una lectura. Una tarjeta con alguna parte fallida no se guarda 30 días: se reintenta en la siguiente visita.
- **Fotos en su carril**: empiezan cuando el texto de la página ya está; primero el **índice de fotos de la región** (1–2 páginas de 300 registros con imagen, guardadas página a página), después GBIF por especie (país y, si no hay, cualquier lugar) y por último la foto del taxón en iNaturalist. La política de fotos (sin animales muertos ni ejemplares de museo de animales) se aplica también al índice.
- **iNaturalist**: una sola búsqueda con `all_names=true` da los nombres en español e inglés (antes, dos búsquedas de 2–20 s cada una).
- **Coordenadas para envolventes**: cada página de 300 registros se guarda al llegar.
- **Revisión de plantas** (árboles, nativas): bajo demanda, de 60 en 60 especies, con contadores y reanudación.

### Laboratorio ecológico (`src/ecosim/prepare.js`)

- Se guarda primero la **lista de especies elegidas y el clima de referencia**, y después **cada especie en cuanto está lista**.
- Mientras prepara, los resultados de las especies listas ya se ven y se pueden explorar.
- «Detener» conserva lo preparado; al volver (incluso tras cerrar la pestaña), «Continuar la preparación» pide solo lo que falta. Las especies que fallaron se reintentan al continuar.
- El resultado completo se guarda entero como antes.

### NASA

- **Serie de un punto** (`src/services/pointSeriesCache.js`): cada respuesta NCSS (punto, variable, experimento, año) se guarda 90 días en IndexedDB `aetherscope-nex-points`. La consulta NCSS no cambia. Sin IndexedDB solo se conserva durante la visita.
- El resto, sin cambios: no se modificó ninguna consulta NCSS ni OPeNDAP.

### NASA POWER y Open-Meteo (`src/services/climateCopies.js`)

- **Series** (clima mensual e historial diario): cada respuesta se guarda en IndexedDB `aetherscope-climate`. Dura 30 días, o 1 día si se descargó cuando los tres últimos meses del periodo aún podían corregirse.
- **Tiempo actual**: se reutiliza 15 minutos, solo en memoria.
- **Si la fuente falla** (red, tiempo, 429, 5xx) se muestra la copia caducada con su fecha y un aviso, hasta 30 días después de caducar. Un rechazo de la API no se oculta tras una copia.
- **Laboratorio**: un municipio que el buscador no encuentra ya no se recuerda; al continuar la preparación se busca de nuevo sin repetir las especies. Si NASA no responde, se usa la referencia guardada, con su fecha.

### Reglas comunes de los datos guardados (`src/services/savedData.js`)

Todos los almacenes usan `src/services/browserStore.js`, cada uno con su base de datos. Lo que guardaron versiones anteriores se sigue leyendo.

| Datos | Base de datos | Se renueva | Se borra solo |
|---|---|---|---|
| Clima mensual e historial diario | `aetherscope-climate` | 30 días (1 día si es reciente) | 30 días después de caducar |
| Proyecciones de NASA por punto | `aetherscope-nex-points` | 90 días | 90 días después |
| Mapas anuales de NASA | `geoclimate` | 180 días | 180 días después |
| Biodiversidad y laboratorio | `aetherscope-biodiversity` | 7–90 días | igual que su caducidad, mínimo 30 días |
| Noticias | `localStorage` | 30 minutos | a los 30 días |

- **Fuente sin respuesta**: se usa la copia caducada, con su fecha y «Reintentar». Un «no encontrado» no se oculta.
- **Mapas anuales**: los años caducados solo se renuevan si el usuario ya permitió la descarga; si no, la evaluación usa los guardados. Los años de los conjuntos precalculados se renuevan por versión, no por fecha.
- **Limpieza**: una vez por visita, 10 s después de abrir la aplicación.
- **Descargas simultáneas** (`src/services/sharedLoads.js`): quien pide lo mismo comparte la descarga; se cancela solo cuando todos cancelan.
- **Panel**: «Fuentes y método» muestra cuánto hay de cada tipo y permite borrarlo por separado.

## 3. Resultados

| Prueba | 0.23 | 0.24 |
|---|---|---|
| Vista previa, nombres a 1 s por respuesta y fotos a 15 s (como en GBIF): primera tarjeta con texto | 33,5 s | **3,5 s** |
| Ídem: 24 tarjetas con texto | 208,7 s | **23,5 s** |
| Vista previa, todas las respuestas a 1,5 s: primera tarjeta / 24 tarjetas | 11,0 s / 56,2 s | **5,4 s / 30,5 s** |
| Segunda visita (recarga) | 0 solicitudes | 0 solicitudes, < 1 s |
| Solicitudes repetidas en una carga de página | — | 0 (antes del arreglo de la cola de fotos: 26) |
| Real, El Paso, caché vacía: lista / primera tarjeta / 24 tarjetas con texto | — | 15,2 s / 7,2 s después / 33,0 s, sin errores |
| Real: fotos de las 24 | — | 22 de 24 con foto en 77,9 s (7 desde el índice de la región), sin bloquear el texto |
| Real: segunda pasada | — | solo se volvieron a pedir las 5 partes que habían fallado la primera vez |
| Laboratorio: interrumpido en 19 de 60 especies y recargada la página | todo o nada | 19 visibles al instante; al continuar, solo las 41 restantes (41 páginas de coordenadas) |

Las cifras reales dependen de la conexión y de la carga de GBIF en el momento; se midieron una vez.

## 4. Decisiones y límites

- **No se reduce ningún dato** para ganar velocidad: el número de especies, registros por página y fotos consultadas es el de antes. Solo cambia el orden, la prioridad y la reutilización.
- **No se descarga «todo»**: todo es bajo demanda por región, grupo y página.
- **Límites de cortesía**: 4 consultas simultáneas a GBIF y 2 a iNaturalist, como antes. Con 1 s por respuesta, una página de 24 tarjetas queda limitada por esas 4 plazas (~23 s).
- **Sin trabajadores en segundo plano (Service Worker)**: la caché vive en IndexedDB; las descargas se detienen si se cierra la pestaña, y se reanudan al volver.
- **NASA**: las dos palancas grandes (conjuntos precalculados y ruta con CDN) requieren el equipo del usuario o un despliegue de Vercel; están documentadas en `docs/DATOS-PRECALCULADOS.md` y `docs/PRODUCCION-VERCEL.md`.
