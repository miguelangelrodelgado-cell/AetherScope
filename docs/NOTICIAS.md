# Noticias ambientales (desde 0.17.0-rc.1)

Sección **Noticias ambientales / Environmental News** en la navegación principal. Muestra acontecimientos recientes de fuentes institucionales y periodísticas, con enlace al artículo original. Es independiente de los datos y las proyecciones de AetherScope.

## 1. Fuentes integradas

Todas son canales públicos que ofrece el propio editor y no necesitan claves. Comprobado el 14 de noviembre de 2026.

| Fuente | Tipo | Idioma | Canal |
| --- | --- | --- | --- |
| NASA Earth Observatory | Institucional | inglés | https://science.nasa.gov/feed/?science_org=19791%2C22453 (los antiguos canales de earthobservatory.nasa.gov redirigen aquí) |
| NOAA | Institucional | inglés | https://www.noaa.gov/rss.xml |
| UNEP / PNUMA | Institucional | inglés | https://www.unep.org/news-and-stories/rss.xml. No es RSS: es una lista XML con `<path>`, `<created>`, `<field_synopsis>` y `<field_article_billboard_image>`, que el lector interpreta. |
| Carbon Brief | Periodismo especializado | inglés | https://www.carbonbrief.org/feed/ |
| Mongabay | Periodismo especializado | inglés | https://news.mongabay.com/feed/ |
| Mongabay Latam | Periodismo especializado | español | https://es.mongabay.com/feed/ |
| ScienceDaily (Earth & Climate) | Divulgación de investigaciones | inglés | https://www.sciencedaily.com/rss/earth_climate.xml |

**No integradas:**
- **WMO / OMM:** no tiene un canal RSS oficial vigente. El antiguo de wmo.int está marcado como obsoleto y solo existen copias hechas por terceros, que no se usan.
- **NASA Climate Change** (climate.nasa.gov): su antiguo RSS ya no es un canal. El contenido de clima de NASA se publica en NASA Science, cubierto por Earth Observatory.

**Tipos de fuente:**
- **Institucional:** agencias y programas de la ONU.
- **Periodismo:** redacciones especializadas.
- **Divulgación de investigaciones:** noticias sobre estudios publicados (comunicados). No son los artículos científicos revisados por pares; se distinguen con su etiqueta.

**Pendiente de verificar en producción:** los canales generales de Mongabay siguen el patrón de canales documentado por Mongabay. Si alguno no respondiera, la sección lo indica y sigue con las demás fuentes.

## 2. Arquitectura

```
navegador ──GET /api/news──▶ Vercel Function (api/news.js)
                                 └─ src/news/aggregate.js: lee las 7 fuentes en paralelo
                                      ├─ feedParser.js  RSS 2.0, Atom y XML de UNEP (sin dependencias)
                                      ├─ normalize.js   validación, resumen corto, sin duplicados
                                      └─ classify.js    tema y lugares mencionados
```

- **La lectura se hace en el servidor:** la mayoría de los editores no permiten peticiones desde otro origen en el navegador (CORS). No hay claves ni secretos.
- **Cada fuente tiene un límite de 7 s** y se lee con `Promise.allSettled`: una fuente que falla no detiene a las demás. La respuesta indica el estado de cada fuente.
- **Validación:**
  - se muestran solo noticias con fecha de publicación válida y de los últimos 45 días;
  - las que no tienen fecha, tienen fecha futura o no tienen enlace web se descartan;
  - imágenes solo por HTTPS y tal como las publica el propio canal;
  - resumen de 240 caracteres como máximo, sin el pie automático de WordPress;
  - se eliminan duplicados por enlace o titular;
  - como máximo 12 noticias por fuente y 60 en total.
- **Tema:** se asigna por palabras del titular (o, si no hay ninguna, del resumen) en ES y EN, con prioridad a los acontecimientos concretos. Temas: incendios, temperaturas extremas, fenómenos meteorológicos, deforestación, océanos y biodiversidad, renovables, cambio climático, investigación y otros. **Describe el asunto, no una causa.**
- **Lugar:**
  - si la fuente lo indica (Mongabay `<locations>`), se muestra como «Lugar indicado por la fuente»;
  - si no, se buscan nombres de países o regiones en el texto y se muestra «Menciona: …»: es una mención, no necesariamente el lugar del suceso.
- **Sección:**
  - se carga solo al abrirla (`React.lazy`), así que no afecta al arranque del globo, las predicciones ni la simulación;
  - mientras está abierta, el globo se oculta y deja de renderizar.

## 3. Caché y actualización

- **CDN de Vercel:**
  - con todas las fuentes respondiendo, `s-maxage=1800, stale-while-revalidate=21600`: los canales se leen como mucho unas pocas veces por hora, haya los visitantes que haya;
  - si falla alguna fuente, 10 minutos;
  - si fallan todas, `no-store`, para no guardar el fallo.
- **Navegador:**
  - copia en `localStorage` (`geoclimate:news:v1`); al abrir la sección se muestra al instante;
  - solo se pide al servidor si no hay copia o si tiene más de 30 minutos;
  - cambiar de sección no repite la consulta.
- **«Actualizar»:** pide una copia de como mucho 10 minutos (la URL cambia cada 10 minutos), así que pulsar varias veces no sobrecarga las fuentes.
- **Sin conexión o si fallan todas las fuentes:** se muestran las noticias guardadas con un aviso. Si no hay ninguna guardada, se muestra un mensaje y nunca contenido de ejemplo.
- **Carga progresiva:** una noticia destacada y 8 recientes; «Mostrar más» añade 8 cada vez.
- **Imágenes:**
  - carga diferida (`loading="lazy"`), sin enviar la página de origen (`referrerpolicy="no-referrer"`), con tamaño reservado;
  - desactivadas por defecto con la calidad gráfica «Ligera» o con el ahorro de datos del navegador, y activables con «Mostrar imágenes».

## 4. Vercel

- `api/news.js` es una Vercel Function (Node.js, ESM). `vercel.json` le da un límite de 15 s.
- No necesita variables de entorno ni claves.
- **En local, `npm run dev`** responde `/api/news` con el mismo código, mediante `vite.config.js`. Ese archivo solo añade esa ruta de desarrollo y no cambia la compilación.

## 5. Idiomas

- La interfaz está en ES y EN con el selector existente.
- Titulares y resúmenes se muestran **tal como los publica la fuente**, sin traducción automática.
- Cuando el idioma de la noticia no coincide con el de la interfaz, se indica «Titular y resumen originales en inglés/español».
- Filtro por idioma: todos, español o inglés.
- **No se muestra ninguna traducción:** las fuentes no ofrecen traducciones fiables de sus resúmenes y no se usa ningún servicio de traducción.

## 6. Responsabilidad

- **Aviso permanente:** las noticias no son datos de AetherScope ni resultados de modelos, y el tema asignado no significa que un fenómeno haya sido causado por el cambio climático; solo el artículo original puede establecer esa relación.
- **En cada noticia:** fuente, tipo de fuente, fecha absoluta y relativa, y enlace al original.
- No se generan textos ni noticias. Las de prueba solo existen en las herramientas de control de calidad, fuera del proyecto.
