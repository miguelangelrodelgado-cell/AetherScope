# Simulador de temperatura global (desde 0.18.0-rc.1)

Modo **Planeta** de la sección Simulación. El modo **Región local** (el laboratorio anterior) se conserva sin cambios. Todo es **SIMULACIÓN HIPOTÉTICA**: no son datos observados ni proyecciones de NASA. No usa ni modifica los datos NEX-GDDP-CMIP6 y no se mezcla con las evaluaciones de Predicciones NASA.

## Controles
- **Escenarios de ejemplo**, en °C sobre 1850–1900: estable (nivel actual, 1,4), calentamiento moderado (2), elevado (3) y extremo (4,5). Son ejemplos, no predicciones.
- **Referencia:** 1850–1900 (preindustrial) o el nivel actual. Al cambiarla se conserva el mismo calentamiento físico; solo cambia cómo se expresa.
- **Temperatura global hipotética:** de −2 a +6 °C respecto a la referencia, en pasos de 0,1 °C.
- **Intensidad del contraste regional:** de 0 % (mismo cambio en todas las latitudes) a 100 % (patrón ilustrativo completo). El promedio global no cambia.
- **Horizonte (2050, 2075 o 2100) y año mostrado**, con reproducción. Es una trayectoria lineal ilustrativa desde el nivel actual (2025) hasta el valor elegido, no una proyección.
- **Restablecer.**

## Cálculo
1. Valor global elegido Δ, respecto a la referencia. «Nivel actual» = 1,4 °C sobre 1850–1900. Fuente: OMM, *State of the Global Climate 2024*, que estima el calentamiento a largo plazo en 1,34–1,41 °C.
2. **Reparto en 36 bandas de latitud de 5°:**
   - fórmula: Δ_banda = Δ × (1 + c × (f_banda − 1)), donde c es el contraste;
   - f es un patrón zonal ilustrativo: unas 0,65 en el océano Austral, 0,86 en los trópicos, ~1,2 en latitudes medias del norte y hasta ~2,35 en el Ártico;
   - el patrón se normaliza para que su media ponderada por área sea exactamente 1, así que el promedio global de las bandas es siempre Δ.
3. **Origen del patrón:** simplificación de conclusiones cualitativas del IPCC AR6 WGI: más calentamiento sobre tierra y en latitudes altas del norte, y el Ártico de dos a cuatro veces la media.
4. **Qué no incluye el patrón:** contraste tierra-océano, diferencias por longitud ni detalle regional. No procede de ningún modelo.
5. **Colores:** escala divergente fija centrada en 0 (±6 °C, la misma rampa que la anomalía térmica); los valores mayores toman el color del extremo. La capa es semitransparente (opacidad de `thermalStyle.js`).
6. **Efectos:**
   - valores publicados en la figura SPM.6 del IPCC AR6 para 1, 1,5, 2 y 4 °C de calentamiento: frecuencia del calor extremo de una vez cada 10 años, lluvias intensas y sequías agrícolas, sobre la tierra emergida global;
   - entre dos niveles evaluados se muestran ambos; por encima de 4 °C se indica que es el máximo de la figura;
   - frases sobre el hielo marino del Ártico (AR6 SPM B.2.5);
   - nada se calcula ni se extrapola.

## Datos reales y elementos simulados
- **Reales (citados):** calentamiento actual (OMM 2024), valores de extremos (IPCC AR6 SPM.6), frases sobre el hielo marino (IPCC AR6).
- **Simulados:** el valor global elegido, el reparto por latitud, la trayectoria temporal y los colores.
- **No intervienen:** datos de NASA (ni NEX-GDDP-CMIP6 ni POWER) ni Open-Meteo. El modo Planeta no hace ninguna solicitud de red.

## Rendimiento
- Las 36 bandas son una sola malla en el globo, la misma capa térmica de 0.15–0.16. Mover un control **solo reescribe el búfer de colores** (`updateThermalColors`): no se crean geometrías ni materiales nuevos. En el mapa 2D se actualizan los datos de 36 polígonos de la fuente térmica existente.
- El globo y el mapa se actualizan como mucho cada 80 ms mientras se arrastra. Lecturas y efectos usan valores diferidos (`useDeferredValue`), y la reproducción avanza un año cada 100 ms.
- `formatNumber` reutiliza un formateador por idioma y número de decimales. Da el mismo resultado y evita crear un `Intl.NumberFormat` en cada llamada.


## Impacto ecológico (0.25)

Al final del panel hay un bloque «Impacto ecológico» que traduce el escenario al punto elegido: cambio local = valor de la banda de latitud del punto para el escenario mostrado menos el de la misma banda para el nivel actual (≈ 1,4 °C sobre 1850–1900), redondeado a 0,1 °C. La precipitación y la humedad no cambian en este modo. El simulador en sí, sus controles, su capa y sus textos no cambian. Método completo en `docs/LABORATORIO-ECOLOGICO.md`.
