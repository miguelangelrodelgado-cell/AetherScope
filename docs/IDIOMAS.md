# Idiomas: español e inglés (0.14.0-rc.1)

## Qué ve el usuario

- Selector **ES | EN** en la barra superior (también en la pantalla de inicio). Español es el idioma predeterminado.
- Al cambiar de idioma no se recarga la aplicación: se conservan la ubicación, la sección, los filtros, la vista 2D/3D, la ficha abierta y los resultados ya cargados (comprobado: ninguna solicitud nueva a NASA).
- El idioma elegido se guarda en este navegador (`localStorage`, clave `geoclimate:locale`) y se recupera al volver a abrir la aplicación. El atributo `lang` del documento cambia con él.
- Los números se escriben según el idioma (1.234,5 en español; 1,234.5 en inglés) y las fechas también. Los valores no cambian.

## Arquitectura

```
src/i18n/
  core.js      translate(), translateMessage(), idioma activo, formato numérico (sin React)
  index.jsx    I18nProvider, useI18n() → { t, tx, tm, locale, setLocale, intl }, translateRich()
  en.js        diccionario inglés (único lugar con los textos de interfaz en inglés)
src/components/LanguageSwitch.jsx   selector ES | EN
src/content/help/en/                ayuda «¿Qué significa?» en inglés (mismos temas que es/)
src/content/evaluation/en.js        explicación y limitaciones de cada punto evaluado
src/content/evaluation/origins.js   procedencia de los datos (es y en)
```

- **El texto español es la clave** (estilo gettext): `t('Reintentar')` devuelve «Reintentar» en español y «Retry» en inglés. Así el español no necesita diccionario y nunca puede romperse; si faltara una traducción, se muestra el español.
- Marcadores: `t('Resumen de {n} puntos', { n })`. `tx()` admite elementos React como parámetros (enlaces, negritas). Un valor del diccionario puede ser una función cuando el inglés necesita otra estructura.
- `tm()` traduce mensajes que llegan de los servicios de datos: coincidencia exacta, luego patrones documentados en `en.js` (`__patterns`); si no hay traducción, se muestra el mensaje original indicando que está en español. Los servicios no se modificaron.
- Las constantes de los módulos científicos y de servicios (nombres de indicadores, niveles, categorías, bandas de la simulación, descripciones meteorológicas) siguen en español en su módulo y se traducen al mostrarlas, sin tocar la ciencia.
- `tests/i18n.test.js` recorre el código y falla si un texto usado con `t()`/`tx()` (o una de esas constantes) no tiene traducción, si los marcadores `{…}` no coinciden, si queda un formato fijado a `es-CO` en un componente, o si a la ayuda inglesa le falta un tema o cambia su estructura.

### Añadir un texto

1. Escribirlo en español dentro de `t('…')` en el componente.
2. Añadir la entrada `'texto español': 'English text'` en `src/i18n/en.js`.
3. `npm test` confirma que no falta ninguna.

### Añadir un idioma (por ejemplo, portugués)

1. Crear `src/i18n/pt.js` con las mismas claves, `src/content/help/pt/`, `src/content/evaluation/pt.js` y el bloque `pt` de `origins.js`.
2. Registrarlo en `LOCALES` y `DICTIONARIES` de `src/i18n/core.js`, en `src/content/help/index.js` y en `src/content/evaluation/index.js`.
3. El selector muestra automáticamente los idiomas de `LOCALES`.

## Qué no se traduce, a propósito

- Nombres científicos e identificadores: tasmax, pr, T2M, PRECTOTCORR, TXge35, TXx, TXm, ACCESS-CM2, r1i1p1f1, SSP2-4.5, SSP5-8.5, historical, NEX-GDDP-CMIP6, OPeNDAP, NCSS.
- Unidades: se conservan los símbolos (°C, mm, km, %, W/m²); solo se traduce la palabra «año/día» de mm/año y mm/día (mm/yr, mm/day).
- Nombres de servicios y conjuntos de datos.

## Limitaciones conocidas

- **Nombres de lugar en español.** El buscador (Open-Meteo Geocoding) y los nombres de región (Nominatim) se consultan con `language=es` / `accept-language=es`, como antes. Cambiarlo modificaría las consultas, y eso quedaba fuera de esta etapa. Por eso «Estados Unidos» o «Bogotá D.C.» aparecen igual en inglés.
- **Mensajes técnicos de los servicios.** Los más frecuentes (HTTP, conexión con NASA, cobertura, archivos no encontrados) se muestran en inglés. Los poco frecuentes se muestran tal como llegan, indicando que el original está en español.
- La documentación del proyecto (`docs/`) y los conjuntos precalculados siguen en español.
