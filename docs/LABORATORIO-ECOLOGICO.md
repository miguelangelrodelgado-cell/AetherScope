# Laboratorio de simulación ecológica (0.22; motor ampliado en 0.25)

El laboratorio responde una sola pregunta: **si la temperatura, la lluvia o la humedad de un lugar cambiaran como indica un escenario hipotético, ¿superarían las condiciones lo que la evidencia disponible dice de cada especie registrada allí?**

Todo resultado se presenta como **resultado de simulación**. No es una advertencia ambiental real ni una predicción oficial. La interfaz lo dice en un aviso fijo y en cada alerta.

Desde 0.25 el mismo motor sirve a dos interfaces: el **Laboratorio ecológico** y el panel **«Impacto ecológico»** de Simulación (sección «Integración con Simulación», más abajo). No hay una segunda base de especies: las dos usan la misma preparación de datos (`src/ecosim/prepare.js`) y la misma caché.

## Qué se distingue

| Tipo | Ejemplos | Dónde aparece |
|---|---|---|
| **Dato documentado** | Límite térmico medido en laboratorio (GlobTherm); registros de GBIF; clima de referencia de NASA | Etiquetado con su fuente |
| **Estimación** | Envolvente climática calculada a partir de los registros | «Evidencia: envolvente estimada (n celdas, n registros)» |
| **Escenario hipotético** | Los cambios de temperatura, lluvia y humedad que elige el usuario, y la trayectoria lineal hasta el horizonte | «Escenario hipotético»; «trayectoria ilustrativa, no una proyección» |

## Resultados (0.25)

Hasta 0.24 había cuatro estados. Desde 0.25 hay seis resultados; los cuatro estados se siguen calculando (campo `state`) para las alertas y los datos guardados.

| Resultado | Cuándo se asigna | Estado de 0.24 |
|---|---|---|
| **Relativamente estable** | El escenario queda dentro del 90 % central (p05–p95) del intervalo donde se ha registrado la especie y por debajo de su límite térmico medido. | Estable |
| **Cambio moderado** (en la idoneidad del hábitat) | Sale del p05–p95, pero sigue dentro del mínimo y el máximo registrados. Solo envolvente. | Estable |
| **Fuera del intervalo documentado** | Sale del mínimo o del máximo registrados. Solo envolvente. | Estrés potencial |
| **Posible estrés térmico** | La máxima diaria más alta del periodo, más ΔT, alcanza el CTmax medido. Solo con evidencia fisiológica. | Estrés potencial |
| **Posible incompatibilidad con límites fisiológicos conocidos** | La máxima diaria habitual (media de las máximas), más ΔT, alcanza el CTmax medido. Solo con evidencia fisiológica. | Riesgo elevado |
| **Evidencia insuficiente** | Sin límite fisiológico utilizable y sin registros suficientes, sin clima de referencia, o comparación no informativa. | Evidencia insuficiente |

El resultado de una especie es el más severo de sus variables (temperatura, precipitación, humedad). En temperatura, si hay límite fisiológico **y** envolvente, se evalúan las dos (son preguntas distintas: tolerancia medida frente a clima donde se la ha visto) y cuenta la más severa.

### Incrementos pequeños y escenarios extremos

- **Tolerancia** (`ENGINE_RULES.baselineTolerance`, 0,5 °C; 0,5 puntos de humedad; 2 % de la precipitación): todos los límites de comparación de la envolvente incluyen el valor actual del lugar más esa tolerancia. Un cambio igual o menor que la tolerancia **nunca** cruza un umbral, aunque el lugar esté en el borde del intervalo registrado. Antes de 0.25 la tolerancia solo se usaba para decidir si el lugar estaba dentro de la envolvente.
- El cambio local que llega desde Simulación se redondea a 0,1 °C, la precisión de los controles: se evalúa exactamente el valor que se muestra.
- **Escenario extremo** (`ENGINE_RULES.extremeDeltaT`, 6 °C, el máximo que exploran el simulador global y el laboratorio): por encima, cada resultado lleva la marca «escenario extremo» y la interfaz lo avisa. **Se evalúa igual, especie por especie**: un +10 °C no convierte automáticamente todas las especies en alerta (prueba en `tests/ecoimpact.test.js`: una especie con CTmax 50 °C sigue «relativamente estable» con +10 °C en un lugar con máximas de 36 °C).

### La temperatura habitual no es un límite de supervivencia

- Nunca se usa la temperatura de los lugares con registros como límite fisiológico: la envolvente solo puede llegar a «Fuera del intervalo documentado».
- Si la máxima diaria **habitual** del clima actual ya alcanza el CTmax y la especie vive allí, la comparación con la temperatura del aire no es informativa (amortiguación por sombra o comportamiento): resultado «Evidencia insuficiente» para esa parte.
- Si solo la máxima **más alta** del clima actual lo alcanza, esa comparación no describe un cambio: solo cuenta la máxima habitual, y se indica («ya ocurre con el clima actual»).
- Enfriamiento con límite fisiológico: el CTmax no aplica y el límite inferior no se compara, porque el clima de referencia integrado (NEX-GDDP-CMIP6 `tasmax`) no tiene temperaturas mínimas diarias. Añadirlas exigiría una consulta NCSS nueva, que esta fase no hace. El resultado sale de la envolvente.

### Confianza

Describe la evidencia, no el resultado. **Media**: límite medido en laboratorio en una población a menos de 250 km. **Baja**: límite medido en otra población o intervalo estimado a partir de registros. **Nunca alta**: ninguna fuente integrada mide la respuesta de la especie en el campo.

**Reglas que no se rompen**

1. Una categoría de amenaza (nacional o UICN) **nunca** cambia el resultado. Se muestra solo como contexto de conservación.
2. No se inventan límites térmicos. Los únicos umbrales son los de la propia evidencia: el CTmax medido y los percentiles 5 y 95, el mínimo y el máximo de la envolvente; y las reglas de cantidad y resolución de datos de `ENGINE_RULES`.
3. Salir de la envolvente solo puede dar «Fuera del intervalo documentado», nunca estrés ni incompatibilidad: no haber sido registrada en un clima no prueba que la especie no pueda vivir en él.
4. Si el clima actual del lugar ya está fuera de la envolvente de una especie, esa variable se marca como no informativa, en lugar de declarar un cambio.
5. Un escenario sin cambios (ΔT = 0, ΔP = 0, ΔHR = 0) siempre da «Relativamente estable» o «Evidencia insuficiente».

## Evidencia 1: límite fisiológico (GlobTherm y curvas de rendimiento)

- Fuente: GlobTherm (Bennett et al. 2018, *Scientific Data* 5: 180022; CC0). De 2133 especies se cotejaron con la taxonomía de GBIF las 1289 con un límite superior distinto de UTNZ; 40 tienen registros en Colombia; se conservaron las terrestres y vegetales (11 entradas).
- **Se usan 5**, todas CTmax de animales ectotermos terrestres:

| Especie (taxonomía GBIF) | CTmax | Estudio original | Medido en |
|---|---|---|---|
| *Rhinella marina* (publicado como *Bufo marinus*) | 41,8 °C | Brattstrom 1968 | Panamá |
| *Dendropsophus molitor* (publicado como *Hyla labialis*, sabana de Bogotá) | 38,6 °C | Mahoney y Hutchison 1969 | Colombia |
| *Anolis lemurinus* | 37,3 °C | van Berkum 1986 | Costa Rica |
| *Micrathyria aequalis* | 45,4 °C | May 1976 | Panamá |
| *Linepithema humile* | 37,7 °C | Jumbam et al. 2008 | Sudáfrica |

- **Se excluyen 6** y la ficha explica por qué: una métrica LT100 (mortalidad, no CTmax), un homónimo (*Hyla bicolor* medida en Australia, que GBIF asocia a una especie amazónica), tolerancias de tejido vegetal y entradas sin valor.
- La comparación es con la **temperatura del aire**, con dos datos de NASA NEX-GDDP-CMIP6 (simulación histórica 2005–2014, corregida de sesgo con observaciones, ssp245 para la descarga), obtenidos con la función existente `getNexGddpProjection` sin cambiar ninguna consulta NCSS ni OPeNDAP:
  - máxima diaria media del periodo → «Riesgo elevado» si + ΔT ≥ CTmax;
  - máxima diaria más alta del periodo → «Estrés potencial» si + ΔT ≥ CTmax.
- Incertidumbres que se muestran: temperatura del aire frente a temperatura corporal (sombra, humedad, comportamiento) y, cuando el límite se midió a más de 250 km del lugar, que la tolerancia puede variar entre poblaciones.

### Datos térmicos añadidos en 0.25

Extraídos el 2 de diciembre de 2026, copiados sin cambios (redondeo a 0,01 °C), con fuente, fecha y método en cada archivo.

**Límites inferiores de GlobTherm** (mismas filas, columnas `tmin`, `min_metric`, `REF_min`, `lat_min`, `long_min`), en `globtherm-colombia-v1.json` (esquema 2):

| Especie | Valor | Métrica | ¿Se trata como CTmin? |
|---|---|---|---|
| *Anolis lemurinus* | 12,9 °C (EE 0,3; n = 9) | ctmin | Sí (van Berkum 1986, Costa Rica) |
| *Linepithema humile* | −0,1 °C (n = 500) | ctmin | Sí (Jumbam et al. 2008, Sudáfrica) |
| *Rhinella marina* | 11 °C (n = 55) | LT50 | No: mortalidad del 50 %, no CTmin |

También se copiaron la temperatura de pretratamiento y la velocidad de rampa cuando GlobTherm las da, y el error de la medida.

**Curvas de rendimiento térmico** (Buckley, Huey y Kingsolver 2022, *Global Ecology and Biogeography*; datos en Dryad, doi:10.5061/dryad.vhhmgqnwq, copia en Zenodo 6781791; **CC0**), en `public/data/biodiversity/tpc-buckley2022-colombia-v1.json`:

- De las curvas terrestres con nombre binomial (131 nombres) se cotejaron con GBIF (coincidencia exacta estricta; sinónimos a su nombre aceptado) y se conservaron las **29 especies con registros en Colombia** (7 lagartos, 22 insectos).
- **Lagartos** (Huey et al. 2009): CTmin y CTmax medidos con rampa de temperatura → utilizables como límites; Topt = temperatura **corporal** de máxima velocidad de carrera. Ejemplo: *Holcosus festivus* (publicado como *Ameiva festiva*; 1307 registros en Colombia): CTmax 43,7 °C, CTmin 15,5 °C, Topt 38 °C, medido en Costa Rica.
- **Insectos** (Deutsch et al. 2008; Rezende y Bozinovic 2019): Topt = temperatura de máxima tasa de crecimiento poblacional; CTmin y CTmax **extrapolados** de la curva ajustada → se muestran, marcados como no medidos, y **no se usan para clasificar**. Ejemplos: broca del café (*Hypothenemus hampei*), *Diaphorina citri*, *Aphis gossypii*.
- GlobTherm tiene prioridad para el límite superior; las curvas añaden el óptimo y, cuando falta, el límite inferior.
- **Temperatura óptima**: solo la de este conjunto. Para el resto de especies la ficha dice «No documentada en las fuentes integradas». El óptimo es informativo: el motor no lo usa como umbral (es una temperatura corporal o de una tasa poblacional, no del aire).

**Margen de seguridad térmica** (CTmax menos la temperatura del aire del lugar, con el clima actual): se muestra solo con un CTmax medido y la temperatura absoluta de NASA NEX-GDDP-CMIP6, como medida de sensibilidad. No se clasifica con umbrales propios.

Fusión: `src/biodiversity/thermalTraits.js`. Los datos preparados con 0.24 reciben estos datos al evaluarse (`withCurrentTraits`), sin volver a descargar.

## Evidencia 2: envolvente climática (estimación)

- Coordenadas de los registros de la especie en GBIF dentro del Neotrópico (25° S–30° N, 110° O–35° O), sin problemas geoespaciales y con incertidumbre de coordenadas de hasta 10 km; hasta 600 registros (2 páginas de 300).
- Cada registro se asigna a una celda de la rejilla climática y **cada celda cuenta una sola vez**, para que los lugares muy muestreados no dominen.
- Rejilla: climatología de NASA POWER sobre la rejilla nativa MERRA-2 (0,5° × 0,625°, unos 55 km), periodo 2001–2025, guardada en `public/data/climate/power-neotropics-v1.json` (255 kB). Variables: máxima media del mes más cálido, máxima absoluta, precipitación anual, precipitación del mes más seco, humedad relativa media.
- Mínimos de datos (configurables en `ENGINE_RULES`): **5 celdas distintas y 10 registros**. Por debajo, la envolvente no se usa.
- Para cada variable se compara el valor del escenario en el lugar con los percentiles 5 y 95 (cambio moderado) y con el mínimo y el máximo (fuera del intervalo) de la envolvente.
- Incertidumbres que se muestran: la envolvente describe dónde se ha registrado la especie, no lo que tolera; sesgo de muestreo; resolución de la rejilla; clima de reanálisis.
- **Truncamiento**: las especies cuya distribución sale del Neotrópico tienen una envolvente recortada a esa área.

### Por qué la rejilla no se usa para los límites fisiológicos

Las máximas de MERRA-2 en tierras bajas secas del Caribe colombiano son varios grados más altas que las de estaciones: la celda de La Loma da una máxima media del mes más cálido de unos 41 °C. Por eso la rejilla solo se usa para comparaciones **relativas** (envolventes), y los límites fisiológicos se comparan con NEX-GDDP-CMIP6, que está corregido de sesgo.

## Escenario

| Control | Rango | Unidad |
|---|---|---|
| Cambio de temperatura (ΔT) | −2 a +6 | °C |
| Cambio de precipitación anual (ΔP) | −50 a +50 | % |
| Cambio de humedad relativa (ΔHR) | −20 a +20 | puntos |
| Horizonte | 2030, 2040, 2050, 2070, 2100 | año |
| Año de la trayectoria | desde 2025 hasta el horizonte | año |

El cambio crece en línea recta desde 2025 hasta el horizonte. Es una trayectoria ilustrativa para explorar umbrales, no una proyección de ningún modelo. Las proyecciones de NASA siguen en la sección «Predicciones NASA».

## Alertas de simulación

Cuando una especie cambia de estado al mover los controles se crea una alerta con: la especie, el estado anterior y el nuevo, la variable responsable, el escenario exacto (ΔT, ΔP, ΔHR, año), el tipo de evidencia y sus incertidumbres. Todas llevan la etiqueta **SIMULACIÓN**. Se guardan las 40 más recientes durante la visita.

## Preparación de datos y funcionamiento sin conexión

1. Elegir una zona (municipio o zona con radio). **Un departamento entero no se admite**: mezclaría climas muy distintos en un único valor de referencia.
2. «Preparar datos» descarga una sola vez: las 120 especies con más registros de la zona **más, desde 0.25, todas las especies de la zona con datos térmicos documentados** (aunque tengan pocos registros), sus coordenadas en el Neotrópico, sus datos térmicos y la temperatura absoluta del lugar (NASA). Motivo, medido con datos reales de GBIF el 2 de diciembre de 2026: en La Loma (10 km), La Loma (50 km), Bogotá, Leticia y Santa Marta (25 km), **ninguna** de las 120 especies más registradas tiene un límite térmico documentado; *Rhinella marina* aparece en el puesto 287 en La Loma (50 km) y *Dendropsophus molitor* en el 143 en Bogotá.
3. Todo queda en IndexedDB (90 días para el clima, 30 para las especies). Después, los controles calculan **sin red**: el motor (`src/ecosim/engine.js`) es una función pura, sin acceso a la red ni a la interfaz.
4. Si NASA no responde, la zona se prepara igualmente; el límite fisiológico no se aplica y se ofrece reintentar solo esa parte.

Punto de referencia del lugar: el centro del círculo en las zonas con radio; la cabecera municipal (geocodificación de Open-Meteo) en los municipios.

## Integración con Simulación (0.25)

Panel **«Impacto ecológico»** al final de los dos modos de Simulación. Se abre a petición; su código se carga solo entonces.

**Cambio local** (`src/ecosim/impact.js`):

| Modo | ΔT | ΔHR | ΔP |
|---|---|---|---|
| Planeta | Valor de la banda de latitud del punto para el escenario mostrado (año, contraste) **menos** el de la misma banda para el nivel actual (≈ 1,4 °C sobre 1850–1900). El clima de referencia ya es el actual. | 0 (el simulador global no la cambia) | 0 |
| Región local | Temperatura simulada mostrada − temperatura actual de Open-Meteo (sigue «Iniciar»). | Humedad elegida − humedad actual de Open-Meteo, **solo cuando el usuario mueve el control** (el 50 % inicial no es un dato del lugar). | No se usa: la precipitación del simulador es una intensidad momentánea en mm/día y la envolvente usa la lluvia anual. |

El panel muestra estas notas junto al cambio aplicado.

**Zona de especies**: círculo de 10, 25 o 50 km alrededor del punto, con el clima de referencia del propio punto. Si el punto está a menos de 2 km del centro de una zona predefinida con el mismo radio (La Loma, 10 km), se reutiliza esa zona y los datos que el Laboratorio ya haya preparado. Cobertura: Colombia (código de país del buscador o, si no lo hay, el recuadro del país; cerca de una frontera puede incluir registros del país vecino). Fuera, «Próximamente», sin consultas. Se eligió un radio en lugar del municipio para que clima y especies se refieran al mismo punto.

**Panel**: recuentos de los seis resultados (filtros), filtro por grupo taxonómico, lista de especies (más severas primero; foto del índice de fotos de la zona con autor y licencia; línea con la información térmica en que se apoya el resultado) y ficha individual. La ficha es la de Biodiversidad con un bloque nuevo «Impacto del escenario simulado» (resultado, cambio aplicado, zona y registros, explicación por variable, confianza, incertidumbres, origen de cada dato etiquetado como **Observado**, **Modelado** o **Hipotético**, y efectos que aún no se evalúan) y el bloque «Información térmica documentada» (límites superior e inferior, óptimo, margen de seguridad, temperaturas donde se ha registrado — marcadas como hábitat, no límite).

**Redacción**: «Posible alteración de las condiciones del hábitat», «Posible reducción de idoneidad ambiental», «Riesgo potencial de estrés térmico», «Condiciones fuera del intervalo documentado», «Evidencia insuficiente para determinar el impacto». Ningún texto dice que una especie sufrirá, morirá, dejará de reproducirse o desaparecerá (prueba automática).

**Rendimiento en teléfonos**: el cuerpo del panel se carga de forma diferida; la evaluación usa valores diferidos (los controles responden mientras se recalcula); se muestran 30 especies y «Mostrar más»; las fotos salen de dos consultas paginadas de la zona, de baja prioridad.

## Efectos futuros (sin modelo)

`src/ecosim/effects.js` registra seis dimensiones: reproducción, actividad y comportamiento, disponibilidad de alimento, estrés hídrico, desplazamiento de la distribución e interacciones ecológicas. **Todas tienen `status: 'no-model'` y ningún valor.** La ficha las lista como «sin modelo integrado». Para activar una hará falta un modelo documentado con datos abiertos, que devuelva `{ outcome, sources, uncertainty }` con la misma forma que las variables actuales; hasta entonces no se calcula nada.

## Archivos

- `src/ecosim/engine.js`: motor (seis resultados, estados de 0.24, reglas, alertas, incertidumbres, confianza).
- `src/ecosim/impact.js`: cambio local desde Simulación, zona de especies, redacción, tipos de dato.
- `src/ecosim/effects.js`: dimensiones de efectos futuros (sin modelo).
- `src/biodiversity/thermalTraits.js`: fusión de GlobTherm y curvas de rendimiento; perfil térmico.
- `src/components/ecosim/`: etiquetas compartidas, panel, ficha de impacto, información térmica.
- `tests/ecoimpact.test.js`: 18 pruebas de la integración.
- `src/ecosim/envelope.js`: rejilla y envolventes.
- `src/ecosim/prepare.js`: descarga, caché y clima de referencia.
- `src/sections/EcoLabSection.jsx`: interfaz.
- `tests/ecosim.test.js`: 15 pruebas del motor (una ajustada en 0.25 a la tolerancia de cambio mínimo).

## Limitaciones

- 11 especies con registros en Colombia tienen un límite superior medido utilizable (5 de GlobTherm y 6 lagartos de las curvas de rendimiento, varios con muy pocos registros en Colombia); casi todas las demás dependen de envolventes o quedan como «Evidencia insuficiente». Es el resultado honesto con los datos abiertos disponibles.
- Los límites inferiores documentados no se comparan: falta la temperatura mínima diaria en el clima de referencia integrado.
- Sin modelos de distribución, interacciones entre especies, uso del suelo, fuego ni disponibilidad de agua.
- La rejilla de 55 km no ve microclimas, el relieve local ni el interior del bosque.
- La humedad relativa y la precipitación solo se evalúan con envolventes: no hay límites fisiológicos documentados para ellas en las fuentes integradas.
