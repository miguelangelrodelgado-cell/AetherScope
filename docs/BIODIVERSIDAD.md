# Biodiversidad y riesgo ambiental (0.22)

Sección que muestra la fauna y la flora **registradas** en una zona de Colombia según fuentes abiertas, con su estado de conservación y la evidencia disponible sobre su sensibilidad climática. Empieza en La Loma y El Paso (Cesar, bosque seco tropical) y admite cualquier departamento o municipio del país.

No hay datos inventados: todo lo que aparece en una ficha viene de una fuente nombrada en la propia ficha. Cuando una fuente no tiene un dato, la ficha lo dice («No disponible en las fuentes integradas»).

## Cobertura geográfica

| País | Estado | Qué ocurre |
|---|---|---|
| Colombia | Disponible | Se consultan registros, listas oficiales y fotos. |
| Ecuador, Perú, Venezuela, Panamá, Brasil, México, Costa Rica | Próximamente | Aparecen en el selector, pero no se consultan ni muestran resultados. |

La cobertura se declara en `src/coverage/coverage.js` (`COUNTRIES`). Para abrir otro país hay que añadir sus listas nacionales (`national`), sus zonas iniciales y cambiar su estado a `available`; el resto del módulo no contiene nada específico de Colombia ni del Cesar.

Zonas iniciales (`PRESET_REGIONS`):

- **La Loma y alrededores (10 km)**: círculo de 10 km alrededor de 9,61913° N, 73,59738° O (consulta `geoDistance` de GBIF).
- **El Paso (Cesar)**: municipio GADM `COL.12.10_2`.
- **Departamento del Cesar**: GADM `COL.12_2`.

Los demás departamentos y municipios se obtienen de GBIF (`/geocode/gadm/search`), que usa los límites GADM 4.1.

## Fuentes integradas

| Fuente | Qué aporta | Acceso | Licencia y condiciones |
|---|---|---|---|
| **GBIF.org** (incluye los datos publicados por SiB Colombia, iNaturalist, colecciones y museos) | Lista de especies con registros en la zona, número de registros, tipo de registro, años, conjuntos de datos, coordenadas, taxonomía, nombres comunes, fotos de los registros | API pública `api.gbif.org/v1`, sin clave | Cada registro conserva la licencia de su conjunto de datos: CC0, CC BY 4.0 o CC BY-NC 4.0. Se debe citar GBIF.org y los conjuntos de datos. |
| **Resolución 0126 de 2024** (MinAmbiente), publicada por SiB Colombia | Categoría nacional de amenaza (CR, EN, VU) de 2104 taxones | Lista extraída del checklist de GBIF y guardada en `public/data/biodiversity/co/res0126-2024.json` | CC0 1.0. DOI 10.15472/frowz3. |
| **Lista Roja de la UICN** | Categoría global (EX…LC, DD, NE) | A través de GBIF (`/species/{key}/iucnRedListCategory`) | Uso no comercial con cita de la UICN. Para un uso comercial hay que solicitar permiso a la UICN. |
| **Catálogo de Plantas y Líquenes de Colombia** (Raz y Agudelo Zamora 2023, U. Nacional) | Forma de vida (árbol, arbusto…), origen (nativa o no), altitud, región biogeográfica | Checklist en GBIF (`/species/{key}` del catálogo) | CC BY 4.0. DOI 10.15472/7avdhn. |
| **iNaturalist** | Nombres comunes en español e inglés y una foto con licencia abierta cuando GBIF no tiene | API pública `api.inaturalist.org/v1`, sin clave, a ritmo bajo (máximo 2 solicitudes simultáneas) | Cada foto lleva la licencia elegida por su autor; solo se muestran las abiertas (ver abajo). |
| **GlobTherm** (Bennett et al. 2018) | Límites térmicos medidos en laboratorio (CTmax; desde 0.25 también el límite inferior de las mismas filas) | Subconjunto guardado en `public/data/biodiversity/globtherm-colombia-v1.json` | CC0 1.0. DOI 10.1038/sdata.2018.22. |
| **Curvas de rendimiento térmico** (Buckley, Huey y Kingsolver 2022) | CTmin, temperatura óptima y CTmax de 29 especies con registros en Colombia (0.25) | Subconjunto guardado en `public/data/biodiversity/tpc-buckley2022-colombia-v1.json` | CC0 1.0. doi:10.5061/dryad.vhhmgqnwq. Límites de insectos extrapolados: se muestran, no se usan para clasificar. |
| **Pizano y García (eds.) 2014**, Instituto Humboldt | Descripción del bosque seco tropical | Texto breve con su cita (`src/coverage/ecosystems.js`) | Cita bibliográfica (ISBN 978-958-8343-97-6). |

No se usa ninguna clave privada. GBIF e iNaturalist se consultan desde el navegador con CORS.

### Fotos: qué licencias se muestran

Solo se muestran fotos con **CC0, CC BY, CC BY-SA, CC BY-NC o CC BY-NC-SA**. Se excluyen las «sin derivados» (ND) y las de «todos los derechos reservados». Cada foto muestra su autor, su licencia (con enlace) y su fuente. Las fotos de GBIF se piden en miniatura de 360 px a la caché de imágenes de GBIF (`/v1/image/cache/360x/occurrence/{clave}/media/{md5}`), que sirve una copia reducida sin cargar el original.

### Fotos apropiadas para divulgación (desde 0.23)

En la presentación habitual (tarjetas y fichas) no se muestran fotos de animales muertos, atropellados o heridos ni ejemplares de museo de animales. **No cambia ninguna consulta**: entre los registros que GBIF ya devuelve para la foto, `src/biodiversity/photoPolicy.js` descarta los que tienen `vitality: dead` (la anotación «vivo o muerto» de iNaturalist), los de animales con `basisOfRecord` de ejemplar preservado o fósil, y los de animales cuyas observaciones mencionan atropello, muerte o heridas (español e inglés). Las láminas de herbario de plantas se conservan. Si ningún registro pasa, se usa la foto de iNaturalist del taxón o no se muestra foto. Los créditos se conservan siempre, también en las tarjetas compactas del teléfono. Comprobado con datos reales: entre los 20 registros con foto que GBIF devuelve para *Didelphis marsupialis* y *Cerdocyon thous* en Colombia hay uno marcado como muerto en cada caso, y en *Leptodeira annulata* tres ejemplares de museo; todos quedan fuera.

Si se usa AetherScope con fines comerciales, las fotos y registros **CC BY-NC** y las categorías de la UICN deben retirarse o licenciarse aparte.

## Modelo unificado de especie

Se construye en `src/biodiversity/model.js` y `src/biodiversity/species.js`. Campos de una especie:

| Campo | Contenido | Origen |
|---|---|---|
| `id` | Clave del taxón aceptado en la taxonomía de GBIF (en un sinónimo se usa la del aceptado) | GBIF |
| `canonicalName`, `scientificName`, `rank` | Nombre científico | GBIF |
| `vernacular.es`, `vernacular.en` | Nombres comunes | GBIF; iNaturalist si GBIF no tiene |
| `group` | mamíferos, aves, reptiles, anfibios, peces, insectos, arácnidos, moluscos, otros animales, plantas vasculares (con orquídeas y helechos como subgrupos), otras plantas | Clasificación de GBIF (`groupOf`) |
| `taxonomy` | Reino, filo, clase, orden, familia y género, y autoría del nombre | GBIF |
| `photo` | Miniatura, autor, licencia, fuente | GBIF o iNaturalist |
| `records` | Número, tipo (ejemplar de colección / observación / otro), años, conjuntos de datos, enlace a GBIF | GBIF |
| `conservation.national` | Categoría y autoridad (Res. 0126/2024) | Lista oficial |
| `conservation.iucn` | Categoría global | UICN vía GBIF |
| `ecosystem` | Ecosistema de la zona y si la relación es documentada o solo de coexistencia | `coverage/ecosystems.js` |
| `ecology` (plantas) | Forma de vida, origen, altitud, región biogeográfica, distribución global | Catálogo de Plantas y Líquenes |
| `thermalLimit` | CTmax medido, estudio original, lugar de la medición, si se usa o por qué no | GlobTherm |
| `confidence` | Alta, media o baja, con sus motivos | Reglas de abajo |
| `description` | Resumen general de la especie, con enlaces | Wikipedia (CC BY-SA) a través de iNaturalist (0.24) |
| `distribution.literature` | Distribución documentada: cada zona con su fuente (UICN, ITIS, Catalogue of Life, listas de SiB Colombia…) | GBIF, listas de especies (0.24) |
| `habitats` | Hábitat descrito y medio (terrestre, agua dulce, marino), cada uno con su fuente | GBIF, perfiles de especie (0.24) |
| `checkedAt`, `stale` | Fecha en que se consultaron nombres y categoría; si se muestra una copia guardada porque la fuente no respondió | Este navegador (0.24) |
| `keys` | Identificadores originales: GBIF, iNaturalist, UICN | Cada fuente |

### Observación, presencia confirmada y distribución potencial

La ficha separa tres cosas que no son lo mismo:

- **Observación registrada**: registros de observación humana o de máquina en GBIF dentro de la zona.
- **Presencia confirmada con ejemplar de colección**: registros de tipo `PRESERVED_SPECIMEN`, `MATERIAL_SAMPLE` o similares.
- **Distribución potencial**: no se integra en esta fase. Requiere modelos publicados (por ejemplo BioModelos del Instituto Humboldt). La ficha lo indica.

Una observación no prueba que la especie viva hoy en la zona, y la falta de registros no prueba que no esté. Ambas advertencias aparecen en la interfaz.

### Confianza de los datos

Regla explícita (`CONFIDENCE_RULES`), no una puntuación opaca:

- **Alta**: al menos 25 registros, algún ejemplar de colección y último registro de 2000 o posterior.
- **Media**: al menos 5 registros y último registro de 2000 o posterior (sin cumplir lo anterior).
- **Baja**: el resto (sin registros, menos de 5, solo registros antiguos o sin año).

La ficha enumera los motivos (por ejemplo «ningún ejemplar de colección; solo observaciones»).

### Estado de conservación

- La categoría nacional y la global se muestran por separado, cada una con su autoridad. Pueden no coincidir.
- Sin categoría en las fuentes integradas, la ficha lo dice y añade que **eso no significa que la especie no esté amenazada**.
- La categoría de amenaza **nunca** se usa como predicción de impacto climático, ni aquí ni en el laboratorio.
- La lista nacional se cruza por la clave del taxón aceptado. Una subespecie amenazada no marca a la especie entera.

### Tres tipos de información, siempre separados

1. **Observaciones registradas** en la zona (GBIF): número, tipo, años, conjuntos de datos.
2. **Distribución documentada** (Catálogo de Plantas de Colombia y listas de especies en GBIF): literatura; no prueba presencia en la zona.
3. **Información general de la especie** (descripción de Wikipedia, hábitat descrito por listas): no se refiere a la zona.

La ficha lo indica en cada bloque. Nunca se deduce presencia local, hábitat ni tolerancia a partir de 2 o 3.

## Interfaz

- Selector de cobertura y de zona (zona inicial, departamento, municipio).
- Filtros por grupo (fauna, flora y cada grupo, incluidos arácnidos, moluscos, orquídeas y helechos desde 0.24), por conservación (todas; amenazadas en Colombia; amenazadas a nivel global UICN CR/EN/VU) y búsqueda por nombre científico o común.
- **Árboles y nativas (0.24)**: con un grupo de flora, el filtro «Plantas» revisa las especies de la lista en el Catálogo de Plantas y Líquenes de Colombia, de 60 en 60, empezando por las de más registros, y muestra cuántas se revisaron, cuántas cumplen, cuántas no tienen entrada y cuántas fallaron. Cada respuesta se guarda: una revisión interrumpida continúa donde quedó.
- **Aviso de pocos datos (0.24)**: una zona con menos de 1000 registros en GBIF lo indica y sugiere el departamento completo.
- Tarjetas en páginas de 24, ordenadas por número de registros (máximo 3000 especies por zona, el límite de facetas que se pide a GBIF).
- Ficha completa en un diálogo con secciones: Identificación, Estado de conservación, Registros en la zona, Distribución, Ecosistema, Información ecológica, Sensibilidad climática, Fuentes y licencias.
- El estado de los filtros se conserva durante la sesión al cambiar de sección.
- ES/EN con el sistema de idiomas existente.

**Endémicas.** El Catálogo de Plantas de Colombia no marca el endemismo (comprobado: *Espeletia grandiflora*, endémica de Colombia, no lleva ninguna marca) y no hay otra lista oficial integrada. No se ofrece ese filtro en lugar de inventar la categoría.

## Caché y rendimiento

Ver `docs/DESCARGAS.md` (0.24): mediciones, prioridades, caché con copias caducadas, índice de fotos de la región, contadores de progreso y reanudación.

## Archivos

- `src/coverage/coverage.js`, `src/coverage/ecosystems.js`
- `src/biodiversity/model.js`, `licenses.js`, `md5.js`, `http.js`, `store.js`, `species.js`
- `src/biodiversity/sources/gbif.js`, `checklists.js`, `inaturalist.js`
- `src/biodiversity/photoPolicy.js`, `src/services/downloadJob.js`
- `src/components/biodiversity/RegionPicker.jsx`, `SpeciesCard.jsx`, `SpeciesDetail.jsx`, `DownloadProgress.jsx`, `StoragePanel.jsx`
- `src/sections/BiodiversitySection.jsx`, `src/styles/biodiversity.css`
- `public/data/biodiversity/co/res0126-2024.json`, `public/data/biodiversity/globtherm-colombia-v1.json`, `public/data/biodiversity/tpc-buckley2022-colombia-v1.json` (0.25)

## Limitaciones conocidas

- Los registros de GBIF tienen sesgo de muestreo: se concentran cerca de ciudades, vías y centros de investigación.
- Las coordenadas de registros con incertidumbre mayor de 10 km se descartan para las envolventes del laboratorio, no para el recuento.
- Sin distribución potencial ni lista de endémicas en esta fase.
- Hábitat: solo el descrito por listas publicadas en GBIF. Los hábitats de la UICN requieren su API con clave, que no puede ir en el navegador.
- La descripción de Wikipedia puede no existir en español; iNaturalist puede devolver entonces el resumen en otro idioma.
- Los límites GADM de GBIF pueden diferir ligeramente de los del DANE.


## 0.25: ficha térmica e integración con Simulación

- La sección «Sensibilidad climática» de la ficha pasa a llamarse **«Información térmica documentada»** y separa lo medido en el animal (límite superior, límite inferior, temperatura óptima, con estudio, población y lugar de medida) de las temperaturas de los lugares donde se ha registrado (hábitat, no límite). Lo que falta se dice: «No documentado en las fuentes integradas».
- La misma ficha se abre desde el panel «Impacto ecológico» de Simulación con un bloque adicional del escenario simulado. No hay una segunda base de especies: se reutilizan la preparación del laboratorio, las fichas, las fotos y la caché. Detalle en `docs/LABORATORIO-ECOLOGICO.md`.
