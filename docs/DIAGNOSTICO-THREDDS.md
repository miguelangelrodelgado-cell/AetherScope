# Diagnóstico: acceso a NASA THREDDS (NEX-GDDP-CMIP6), 14 de noviembre de 2026

Archivo de referencia: `AMES/NEX/GDDP-CMIP6/ACCESS-CM2/ssp245/r1i1p1f1/tasmax/tasmax_day_ACCESS-CM2_ssp245_r1i1p1f1_gn_2050_v2.0.nc`

## Resumen
Hubo **dos problemas distintos**:

1. **HTTP 400 en OPeNDAP (error de código, corregido en 0.10.0-rc.2).** La vista global enviaba la restricción `tasmax[0:1:364][20:40:599][20:40:1439]` con los corchetes sin codificar. El Tomcat que sirve THREDDS rechaza `[` y `]` sin codificar en la consulta con un 400, y los navegadores no los codifican. Ahora viajan como `%5B` y `%5D`.
2. **Conexión imposible con `ds.nccs.nasa.gov` desde la red del usuario (no es un error de código).** Desde las 12:10 aproximadamente, el navegador no logra establecer una conexión TCP con ese servidor (`net::ERR_CONNECTION_TIMED_OUT`), mientras otros servidores de la NASA responden con normalidad.

## Diagnóstico por apartado

### Conectividad
- `ds.nccs.nasa.gov`: sin conexión. Los registros del usuario muestran `net::ERR_CONNECTION_TIMED_OUT` (≈ 21 s). Las fallas de ≈ 0,25 s que aparecen entre ellas son el navegador reutilizando el intento de conexión fallido inmediatamente anterior; no son una causa distinta.
- Desde el mismo equipo (navegador integrado de Claude), con `fetch(..., { mode: 'no-cors' })`, una petición que no depende de CORS: `power.larc.nasa.gov` respondió en 0,9 s y `www.nccs.nasa.gov` (el mismo centro NCCS, otro servidor) en 1,0 s, pero `ds.nccs.nasa.gov` no respondió (21,4 s).
- Conclusión: hay internet y la red llega a la NASA; lo que falla es específicamente el servidor THREDDS desde esta red. Puede ser una caída de ese servidor o un bloqueo o limitación de la dirección IP del usuario. Hacia las 13:00 el servidor sí respondió (el HTTP 400), y en las pruebas de la mañana dejó de responder después de unas 45 consultas seguidas y se recuperó a los pocos minutos. Esto encaja con una limitación por IP, pero **no está confirmado**. Para confirmarlo hay que probar desde otra red, por ejemplo con los datos móviles del teléfono (`diagnostico-thredds.ps1`, paso 2).

### CORS
- **No es la causa actual.** Con `no-cors`, el navegador no aplica CORS y aun así no hubo conexión. Además, un bloqueo CORS aparece en la consola como «blocked by CORS policy», no como `ERR_CONNECTION_TIMED_OUT`.
- Antes de la caída, el catálogo y NCSS respondieron con datos legibles desde otro origen, y OPeNDAP devolvió un 400 legible: los tres servicios envían cabeceras CORS.

### OPeNDAP
- El 400 se debía a los corchetes sin codificar (corregido). En el diagnóstico del usuario, el paso 7 envía a propósito los corchetes sin codificar, para compararlo con el paso 8; ninguno de los dos llegó al servidor por la falta de conexión.
- `.dds`, `.das` y `.ascii` fallan por igual por la conexión, no por el formato.

### NCSS
- La serie de un punto genera **exactamente las mismas solicitudes** que la versión 0.9.0-rc.1, que obtuvo datos reales esta mañana (2001–2010, 2011–2020, 2099–2100 en los dos escenarios). Comprobado URL por URL. Su «Failed to fetch» actual se debe a la conectividad.
- La lectura en rejilla por NCSS (alternativa de la vista global) no se ha podido probar con datos reales.

### Selección de coordenadas
- `[0:1:0][0:1:0][0:1:0]` solo se usa en el script de diagnóstico, como la consulta más pequeña posible (día 1, primera latitud −59,875°, primera longitud 0,125°). **La app no la usa.**
- Serie de un punto: NCSS con `latitude`/`longitude` geográficas; THREDDS devuelve la celda más cercana. Sin cambios.
- Vista global: índices con salto (`[20:40:599]` → latitud −54,875° + 10° por paso; `[20:40:1439]` → longitud 5,125° + 10° por paso). Las coordenadas que se dibujan son las que devuelve el propio archivo (`lat`, `lon`), no se calculan.

### Disponibilidad del archivo
- El catálogo oficial consultado hoy a las 12:10 publica el archivo con `urlPath="AMES/NEX/GDDP-CMIP6/ACCESS-CM2/ssp245/r1i1p1f1/tasmax/tasmax_day_ACCESS-CM2_ssp245_r1i1p1f1_gn_2050_v2.0.nc"`. Modelo (ACCESS-CM2), escenario (ssp245), realización (r1i1p1f1) y revisión (v2.0) son válidos. En las pruebas reales de la mañana todos los años consultados usaron v2.0 según el catálogo.
- La app sigue eligiendo la revisión que anuncia el catálogo y, como alternativa, v2.0, v1.2, v1.1, v1.0 y el nombre sin sufijo, pasando al siguiente solo ante un 404.

## Cambios de 0.10.0-rc.3 (sin tocar fórmulas, datos ni diseño)
- `services/threddsRequest.js`, la capa de acceso a THREDDS:
  - diagnóstico por tipo de fallo: 400, 404, 413, 5xx, red, tiempo agotado, respuesta no válida;
  - **reintentos limitados** solo para fallos transitorios (red, tiempo agotado, 5xx, 429): 3 intentos con esperas de 2 s y 6 s, cancelables. 400 y 404 no se reintentan;
  - **límite compartido** de 3 solicitudes simultáneas a THREDDS para toda la app (vista global y serie de un punto juntas);
  - **cortacircuitos por servicio**: si un servicio (catálogo, OPeNDAP, NCSS) no responde, no se le envían más solicitudes durante 90 s y se informa a qué hora se volverá a intentar. Sin conexión, la serie de una década envía ahora 12 solicitudes en lugar de cientos.
- La serie de un punto (catálogo y NCSS) pasa por esa capa. Sus URL no cambian.
- Los mensajes distinguen «Sin conexión con NASA THREDDS… esto no significa que NASA no tenga datos» de «No hay datos».

## Proxy o backend: evaluación
- Un proxy local o de desarrollo (por ejemplo, el `server.proxy` de Vite) **no resolvería** este fallo: saldría por la misma red e IP del usuario.
- Un pequeño backend desplegado en un servidor sí aportaría: caché de respuestas (cada año y escenario se pediría una vez a NASA y no una vez por visitante), un único cliente educado con NASA (menos riesgo de limitaciones), sin dependencia de CORS y con mejores registros. Los datos seguirían viniendo de NASA sin modificarse. Requiere un servidor y mantenimiento. Lo recomiendo para un despliegue público, no para el desarrollo local.

## Lo que falta
- Ejecutar `diagnostico-thredds.ps1` en el equipo del usuario y, si THREDDS sigue sin responder, repetir el paso 2 desde otra red.
- Cuando haya conexión: repetir con datos reales 2050, 2041–2050 y 2091–2100 (serie de un punto y vista global).
