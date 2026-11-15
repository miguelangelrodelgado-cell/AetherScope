// «¿Qué significa?» — Predicciones NASA (NEX-GDDP-CMIP6), español.
//
// Each entry has up to four levels:
//   simple         plain-language definition (always)
//   example        everyday comparison (optional)
//   interpret(ctx) what the value on screen means (optional; ctx carries
//                  already formatted strings from the component)
//   science        { units, method, source, limitations } (optional)
// plus `related`: ids of other entries.
//
// Rules: say only what the data support. No invented thresholds,
// equivalences or conclusions. Projections are conditional simulations.

const NEX_SOURCE = 'NASA NEX-GDDP-CMIP6 (Thrasher et al., 2022, Scientific Data), modelo ACCESS-CM2, servicio THREDDS de NASA NCCS.';
const ONE_MODEL = 'Es la simulación de un solo modelo climático en una celda de unos 25 km, no una medición. Otros modelos darían valores distintos.';

export default {
  'nex.txMaxMean': {
    title: 'Temperatura máxima diaria media',
    simple: 'Es el promedio de las temperaturas más altas de cada día durante el periodo. No significa que todos los días tengan esa temperatura.',
    example: 'Si en tres días las máximas fueran 18, 20 y 22 °C, la máxima diaria media sería 20 °C: un día fue más fresco y otro más caluroso que ese promedio.',
    interpret: ({ value, period }) => value
      ? `Para ${period || 'este periodo'}, la simulación da una máxima diaria media de ${value}. Habrá días más frescos y días más calurosos que ese valor.`
      : null,
    science: {
      units: '°C (convertidos desde kelvin).',
      method: 'Para cada año se promedian las temperaturas máximas diarias válidas (variable tasmax). El valor del periodo es el promedio de esos promedios anuales.',
      source: NEX_SOURCE,
      limitations: ONE_MODEL
    },
    related: ['nex.tasmax', 'nex.kelvin', 'nex.periodMaxDaily']
  },

  'nex.annualPrecipitation': {
    title: 'Precipitación anual total',
    simple: 'Es la cantidad de agua que cae en un año (lluvia, y también nieve o granizo convertidos a agua). Se expresa en milímetros y permite comparar años más secos y más húmedos.',
    example: '1 mm de precipitación equivale a 1 litro de agua sobre cada metro cuadrado de suelo. Un total de 1.200 mm/año equivale a 1.200 litros por metro cuadrado a lo largo del año.',
    interpret: ({ value, period, kind }) => value
      ? (kind === 'mean'
        ? `${value} es el promedio de los totales anuales de ${period || 'este periodo'}: algunos años de la simulación son más lluviosos y otros más secos.`
        : `${value} es la precipitación total simulada para ese año en esta celda.`)
      : null,
    science: {
      units: 'mm/año (suma de los valores diarios en mm/día).',
      method: 'La variable pr se convierte a mm/día (× 86 400) y se suman todos los días del año. En el resumen del periodo se promedian los totales anuales.',
      source: NEX_SOURCE,
      limitations: `${ONE_MODEL} La precipitación varía mucho de un año a otro; compara periodos largos antes de sacar conclusiones.`
    },
    related: ['nex.pr', 'nex.precipConversion']
  },

  'nex.periodMaxDaily': {
    title: 'Máximo diario del periodo',
    simple: 'Es la temperatura máxima más alta de un solo día dentro de todo el periodo consultado: el día más caluroso de la simulación.',
    example: 'Es parecido a un récord de calor, pero dentro de la simulación, no en un termómetro.',
    interpret: ({ value, period }) => value
      ? `El día más caluroso simulado en ${period || 'este periodo'} alcanzó ${value}. Es un solo día de un solo modelo: los extremos cambian mucho de un año a otro y entre simulaciones, así que conviene interpretarlos con más cautela que los promedios.`
      : null,
    science: {
      units: '°C.',
      method: 'Máximo de todas las temperaturas máximas diarias válidas de los años disponibles.',
      source: NEX_SOURCE,
      limitations: ONE_MODEL
    },
    related: ['nex.txMaxMean']
  },

  'nex.availableYears': {
    title: 'Años disponibles',
    simple: 'Cuántos años del periodo se pudieron descargar y resumir completos desde NASA.',
    example: '10/10 significa que están todos los años; 8/10, que faltan dos (por ejemplo, porque un archivo no respondió).',
    interpret: ({ available, requested }) => (available && requested
      ? (available === requested
        ? `Se usaron los ${requested} años del periodo.`
        : `Se usaron ${available} de ${requested} años. Los años que faltan no se rellenan ni se estiman: los resúmenes usan solo los años completos.`)
      : null),
    science: {
      method: 'Un año cuenta si se obtuvieron sus dos series diarias (tasmax y pr) y ambas tienen valores válidos.',
      limitations: 'Si faltan años, los promedios del periodo representan menos años y pueden diferir de los del periodo completo.'
    }
  },

  'nex.ssp245': {
    title: 'Escenario SSP2-4.5',
    simple: 'Es un escenario climático que representa una trayectoria de emisiones intermedias. Permite estudiar cómo podría evolucionar el clima bajo esas condiciones futuras.',
    example: 'Es como preguntar «¿qué pasaría si…?»: no dice qué ocurrirá, sino cómo podría ser el clima si las emisiones siguieran una trayectoria intermedia.',
    interpret: () => 'Los resultados marcados como SSP2-4.5 responden a la pregunta «¿cómo podría ser el clima con emisiones intermedias?». No es una probabilidad ni un pronóstico.',
    science: {
      method: 'SSP significa «trayectoria socioeconómica compartida». El 4.5 indica el forzamiento radiativo aproximado en 2100: 4,5 W/m². Escenario de CMIP6 (ScenarioMIP), aplicado desde 2015.',
      source: NEX_SOURCE,
      limitations: 'Un escenario es un supuesto sobre el futuro, no una predicción de qué escenario ocurrirá.'
    },
    related: ['nex.ssp585', 'nex.scenarioDifference', 'nex.projections']
  },

  'nex.ssp585': {
    title: 'Escenario SSP5-8.5',
    simple: 'Es un escenario de emisiones muy altas. Sirve para estudiar cómo podría responder el clima bajo una trayectoria de emisiones intensiva.',
    example: 'Se usa a menudo como el extremo alto para estudiar riesgos: «¿qué pasaría con emisiones muy altas?».',
    interpret: () => 'Los resultados marcados como SSP5-8.5 muestran cómo podría ser el clima con emisiones muy altas. No significan que ese futuro sea el más probable.',
    science: {
      method: 'El 8.5 indica un forzamiento radiativo aproximado de 8,5 W/m² en 2100. Escenario de CMIP6 (ScenarioMIP), aplicado desde 2015.',
      source: NEX_SOURCE,
      limitations: 'Un escenario es un supuesto sobre el futuro, no una predicción de qué escenario ocurrirá.'
    },
    related: ['nex.ssp245', 'nex.scenarioDifference', 'nex.projections']
  },

  'nex.scenarioDifference': {
    title: 'Diferencia entre escenarios',
    simple: 'Es lo que cambia el resultado al pasar de emisiones intermedias (SSP2-4.5) a emisiones muy altas (SSP5-8.5), con el mismo modelo, la misma celda y el mismo periodo.',
    example: 'Si con SSP2-4.5 la máxima diaria media es 20,0 °C y con SSP5-8.5 es 21,5 °C, la diferencia es +1,5 °C.',
    interpret: ({ value, period }) => value
      ? `En ${period || 'este periodo'}, la diferencia SSP5-8.5 − SSP2-4.5 es ${value}. Un signo positivo significa que el valor es mayor con emisiones muy altas.`
      : null,
    science: {
      method: 'Resta directa de los resúmenes del periodo de ambos escenarios. Los años hasta 2014 son la misma simulación histórica en los dos, así que en la década 2011–2020 solo difieren los años 2015–2020.',
      limitations: 'En las primeras décadas los escenarios se parecen y la diferencia puede deberse sobre todo a la variabilidad de un año a otro; las diferencias crecen hacia finales de siglo. Es la respuesta de un solo modelo.'
    },
    related: ['nex.ssp245', 'nex.ssp585']
  },

  'nex.model': {
    title: 'Modelo climático ACCESS-CM2',
    simple: 'Un modelo climático es una representación matemática del sistema climático terrestre que utiliza ecuaciones y datos para simular su comportamiento. ACCESS-CM2 es uno de los modelos que participan en CMIP6, desarrollado en Australia.',
    example: 'Es como un simulador de vuelo, pero del planeta: calcula cómo interactúan la atmósfera, el océano, el hielo y la tierra a lo largo de décadas.',
    interpret: () => 'Todos los resultados de esta sección vienen de este único modelo. No son el promedio de varios modelos.',
    science: {
      method: 'Los resultados del modelo global se llevaron a 0,25° y se corrigieron sus sesgos con observaciones de referencia mediante el método BCSD (corrección de sesgo y desagregación espacial).',
      source: NEX_SOURCE,
      limitations: 'Cada modelo tiene una sensibilidad distinta a los gases de efecto invernadero. La de ACCESS-CM2 (≈ 4,7 °C de calentamiento de equilibrio al duplicar el CO₂) está por encima del rango «probable» del IPCC AR6 (2,5–4 °C), por lo que puede proyectar más calentamiento que otros modelos. Para estudios formales se recomienda comparar varios modelos.'
    },
    related: ['nex.realization', 'nex.resolution']
  },

  'nex.realization': {
    title: 'Realización r1i1p1f1',
    simple: 'Es la etiqueta que identifica una ejecución concreta del modelo. El mismo modelo puede ejecutarse varias veces con puntos de partida o configuraciones ligeramente distintos.',
    example: 'Como repetir un experimento empezando desde un estado un poco diferente: r1 es la primera repetición.',
    interpret: () => 'Aquí se usa una sola ejecución (r1i1p1f1). Otra ejecución del mismo modelo daría años concretos distintos, aunque con un clima parecido.',
    science: {
      method: 'Etiqueta estándar de CMIP6: r = realización (condiciones iniciales), i = método de inicialización, p = versión de la física, f = forzamientos. AetherScope busca en el catálogo la realización publicada y prefiere r1i1p1f1.'
    },
    related: ['nex.model']
  },

  'nex.resolution': {
    title: 'Resolución espacial de 0,25°',
    simple: 'Los datos están en una cuadrícula que divide el planeta en celdas de 0,25° × 0,25°. Cada valor representa toda una celda, no un punto exacto.',
    example: '0,25° de latitud son unos 27,8 km. En longitud, la celda se estrecha al alejarse del ecuador.',
    interpret: ({ cellKm }) => cellKm
      ? `En la latitud seleccionada, una celda mide aproximadamente 27,8 km de norte a sur y ${cellKm} km de este a oeste. El valor que ves es el de la celda más cercana al punto elegido.`
      : 'El valor que ves es el de la celda más cercana al punto elegido.',
    science: {
      method: 'NCSS devuelve la serie del punto de cuadrícula más cercano a las coordenadas pedidas.',
      limitations: 'Que el mapa muestre calles no significa que los datos climáticos tengan esa resolución: dentro de una celda puede haber montañas, valles y ciudades con climas distintos.'
    },
    related: ['nex.coverage']
  },

  'nex.historical': {
    title: 'Periodo histórico (1950–2014)',
    simple: 'Es la simulación del pasado: el modelo reproduce el clima de 1950 a 2014 con los gases y partículas que realmente hubo en la atmósfera.',
    example: 'Sirve para comprobar si el modelo reproduce bien el clima típico de un lugar antes de mirar el futuro.',
    interpret: () => 'Los valores históricos son simulaciones, no mediciones. El modelo reproduce estadísticas del clima (promedios, variabilidad), pero el valor de un año concreto no tiene por qué coincidir con lo que se observó ese año.',
    science: {
      method: 'Experimento «historical» de CMIP6. En AetherScope, todo año ≤ 2014 se consulta en este experimento.',
      limitations: 'Antes de 1950 no hay datos en este producto; AetherScope no los inventa ni los interpola.'
    },
    related: ['nex.projections']
  },

  'nex.projections': {
    title: 'Proyecciones futuras (2015–2100)',
    simple: 'Desde 2015 el modelo continúa bajo un escenario de emisiones. Son simulaciones condicionadas: «si las emisiones siguen esta trayectoria, el clima podría parecerse a esto».',
    example: 'Un pronóstico del tiempo dice si lloverá el martes; una proyección climática dice cómo podría cambiar el clima típico de una década.',
    interpret: () => 'Ningún valor de esta sección es un pronóstico de un día o un año concreto. Compáralos como tendencias entre décadas y entre escenarios.',
    science: {
      method: 'Experimentos SSP de CMIP6. En AetherScope, todo año ≥ 2015 se consulta en el escenario elegido.',
      limitations: 'Dependen del escenario y del modelo. No incluyen eventos que el modelo no representa.'
    },
    related: ['nex.historical', 'nex.ssp245', 'nex.ssp585']
  },

  'nex.experiments': {
    title: 'Experimentos: histórico y escenarios',
    simple: 'Los datos combinan dos experimentos: la simulación del pasado (1950–2014) y la continuación bajo un escenario de emisiones (2015–2100).',
    interpret: () => 'Por eso los gráficos cambian de color en 2015: a la izquierda la simulación histórica, a la derecha la proyección.',
    related: ['nex.historical', 'nex.projections']
  },

  'nex.variables': {
    title: 'Variables tasmax y pr',
    simple: 'tasmax es la temperatura máxima del aire cerca del suelo de cada día. pr es la precipitación de cada día.',
    interpret: () => 'AetherScope descarga estas dos variables diarias para cada año y las convierte a °C y a mm.',
    related: ['nex.tasmax', 'nex.pr', 'nex.kelvin', 'nex.precipConversion']
  },

  'nex.tasmax': {
    title: 'Variable tasmax',
    simple: 'Temperatura máxima diaria del aire cerca de la superficie, a unos 2 m del suelo, que es la altura a la que se suele medir la temperatura del aire.',
    science: {
      units: 'Kelvin (K) en el archivo de NASA; AetherScope la muestra en °C.',
      method: 'Un valor por día y por celda de 0,25°.',
      source: NEX_SOURCE
    },
    related: ['nex.kelvin', 'nex.txMaxMean']
  },

  'nex.pr': {
    title: 'Variable pr',
    simple: 'Precipitación diaria, que incluye lluvia y también nieve o granizo expresados como agua.',
    science: {
      units: 'kg m⁻² s⁻¹ en el archivo de NASA (tasa media del día); AetherScope la convierte a mm/día.',
      method: 'Un valor por día y por celda de 0,25°.',
      source: NEX_SOURCE
    },
    related: ['nex.precipConversion', 'nex.annualPrecipitation']
  },

  'nex.kelvin': {
    title: 'Conversión de kelvin a grados Celsius',
    simple: 'NASA guarda la temperatura en kelvin, una escala que empieza en el cero absoluto. Para pasarla a °C se restan 273,15.',
    example: '300 K − 273,15 = 26,85 °C. Una diferencia de 1 K es igual a una diferencia de 1 °C.',
    science: {
      method: '°C = K − 273,15. Después se descartan valores fuera de −100 a 80 °C, que no son físicamente plausibles cerca de la superficie.'
    },
    related: ['nex.tasmax']
  },

  'nex.precipConversion': {
    title: 'Conversión de la precipitación a mm/día y mm/año',
    simple: 'NASA da la precipitación como una tasa (cuánta agua cae por segundo sobre cada metro cuadrado). Se multiplica por los segundos del día para obtener milímetros por día, y se suman los días para obtener el total del año.',
    example: '0,00005 kg m⁻² s⁻¹ × 86 400 s = 4,32 mm en ese día. 1 kg de agua repartido sobre 1 m² forma una lámina de 1 mm.',
    science: {
      method: 'mm/día = pr × 86 400. Total anual = suma de los mm/día de todos los días válidos (no un promedio). Se descartan valores negativos o mayores de 2 000 mm/día.'
    },
    related: ['nex.pr', 'nex.annualPrecipitation']
  },

  'nex.coverage': {
    title: 'Cobertura y limitaciones de los datos',
    simple: 'El producto cubre de 1950 a 2100 y de 60° S a 90° N. Al sur de 60° S (la mayor parte de la Antártida) no hay datos.',
    interpret: () => 'Si eliges un punto fuera de esa zona o un año anterior a 1950, AetherScope te lo indica en lugar de mostrar valores inventados.',
    science: {
      method: 'Los datos combinan la simulación del modelo con una corrección estadística basada en observaciones de referencia (GMFD, de 0,25°).',
      source: NEX_SOURCE,
      limitations: 'Un solo modelo y una sola ejecución; celdas de unos 25 km; la corrección estadística ajusta promedios y variabilidad, pero no elimina todos los errores del modelo. Son simulaciones condicionadas a escenarios, no pronósticos.'
    },
    related: ['nex.resolution', 'nex.model']
  },

  // Global view (map of indicators)
  'nex.txge35': {
    title: 'Días con máxima ≥ 35 °C (TXge35)',
    simple: 'Cuenta cuántos días del año la temperatura máxima alcanza o supera 35 °C.',
    example: 'Un valor de 90 días/año equivale a unos tres meses al año con máximas de 35 °C o más.',
    interpret: ({ value, year }) => value ? `En ${year || 'el año elegido'}, esta celda tiene ${value} según la simulación.` : null,
    science: {
      units: 'días/año.',
      method: 'Índice TXge35 del conjunto de índices WMO ET-SCI (Climpact), calculado con la temperatura máxima diaria del modelo.',
      limitations: 'Los niveles moderado, alto y crítico son una clasificación exploratoria de AetherScope, no una alerta oficial.'
    },
    related: ['nex.exploratoryLevels', 'nex.txx']
  },

  'nex.txx': {
    title: 'Máxima diaria más alta del año (TXx)',
    simple: 'La temperatura máxima del día más caluroso del año en cada celda.',
    science: {
      units: '°C.',
      method: 'Índice TXx del ETCCDI: el máximo anual de las temperaturas máximas diarias.',
      limitations: 'Es un valor de un solo día: varía mucho entre años y entre modelos.'
    },
    related: ['nex.txge35', 'nex.txm']
  },

  'nex.txm': {
    title: 'Media de las máximas diarias (TXm)',
    simple: 'El promedio anual de las temperaturas máximas de cada día.',
    science: {
      units: '°C.',
      method: 'Índice TXm (WMO ET-SCI / Climpact). Es el mismo cálculo que la «máxima diaria media» de la serie de un punto.'
    },
    related: ['nex.txMaxMean']
  },

  'nex.exploratoryLevels': {
    title: 'Niveles exploratorios de riesgo',
    simple: 'Los colores moderado, alto y crítico ordenan los valores más altos para que destaquen en el globo. Son una ayuda visual, no una alerta oficial.',
    interpret: ({ thresholds }) => (thresholds ? `Umbrales usados: ${thresholds}.` : null),
    science: {
      method: 'El indicador sigue una definición estándar (por ejemplo, días con máxima ≥ 35 °C); los cortes entre niveles los fija AetherScope y están documentados.',
      limitations: 'No son umbrales sanitarios ni de protección civil, y se aplican a un solo modelo. Una alerta en el globo es una proyección, no un evento que esté ocurriendo.'
    },
    related: ['nex.txge35', 'nex.txx']
  },

  'nex.globalSampling': {
    title: 'Densidad de muestreo del mapa',
    simple: 'Para dibujar todo el planeta sin descargar el archivo completo, se toma una celda de 0,25° cada 10° (o cada 5°).',
    example: 'Es como medir la temperatura en algunas ciudades repartidas por el mapa, en vez de en cada calle.',
    interpret: ({ spacing }) => spacing ? `Ahora se muestra un punto cada ${spacing}. Cada punto es el valor de su celda, no el promedio de la zona que lo rodea.` : null,
    science: {
      limitations: 'Entre dos puntos puede haber valores muy distintos que el mapa no muestra. Para un lugar concreto, usa la serie de un punto.'
    },
    related: ['nex.resolution']
  }
};
