// «¿Qué significa?» — Evaluación de cambios climáticos (Predicciones NASA), español.
// Same structure and rules as predictions.js.

const METHOD_SOURCE = 'Criterio señal/ruido descrito por Frame et al. (2017, Nature Climate Change 7:407–411) y Hawkins et al. (2020, Geophysical Research Letters 47:e2019GL086259). Datos: NASA NEX-GDDP-CMIP6, ACCESS-CM2, r1i1p1f1.';
const ONE_MODEL = 'Un solo modelo y una realización: describe esta simulación, no el conjunto de modelos CMIP6. No es una prueba de significancia estadística.';

export default {
  'eval.classification': {
    title: '¿Qué significa cada punto?',
    simple: 'Cada punto compara el clima simulado de la década elegida con el de 1981–2010 en ese lugar. El color dice si el cambio es más grande que las variaciones normales de un año a otro.',
    example: 'Si en un lugar la temperatura máxima media suele variar ±0,5 °C entre años y la década elegida es 1,5 °C más cálida, el cambio es 3 veces esa variación: punto rojo.',
    interpret: ({ counts }) => counts || null,
    science: {
      method: 'Rojo: el cambio es al menos 2 veces la variabilidad entre años (S/N ≥ 2). Naranja: entre 1 y 2 veces. Azul: menos de 1 vez. Gris discontinuo: faltan datos para evaluarlo. En temperatura máxima solo cuentan los aumentos; en precipitación, aumentos y disminuciones.',
      source: METHOD_SOURCE,
      limitations: `${ONE_MODEL} Los umbrales 1 y 2 son la configuración inicial de AetherScope (src/science/changeEvaluation.js), no umbrales universales de peligro. Azul no significa ausencia de riesgo.`
    },
    related: ['eval.signalToNoise', 'eval.risk', 'eval.insufficient', 'eval.referencePeriod']
  },

  'eval.anomaly': {
    title: 'Anomalía climática',
    simple: 'Es la diferencia entre el valor de un periodo y el promedio de un periodo de referencia. Una anomalía de +2 °C significa 2 °C por encima de lo que era normal en la referencia.',
    example: 'Si la máxima media de 1981–2010 fue 20 °C y la de 2041–2050 es 22 °C, la anomalía es +2 °C.',
    interpret: ({ value, decade }) => value ? `En este punto la anomalía de ${decade || 'la década'} respecto a 1981–2010 es ${value}.` : null,
    science: {
      units: 'Las del indicador: °C o mm/año. En precipitación también en %, si la referencia supera 100 mm/año.',
      method: 'Anomalía = media de los años válidos de la década − media de los años válidos de 1981–2010, en la misma celda y con el mismo modelo.',
      source: METHOD_SOURCE,
      limitations: 'Una anomalía por sí sola no dice si el cambio es grande o pequeño para ese lugar: hay que compararla con la variabilidad natural.'
    },
    related: ['eval.naturalVariability', 'eval.signalToNoise', 'eval.percent']
  },

  'eval.naturalVariability': {
    title: 'Variabilidad natural',
    simple: 'El clima no es igual todos los años: hay años más cálidos o más lluviosos que otros sin que eso sea un cambio climático. Esa variación de un año a otro es la variabilidad natural.',
    example: 'Que un año sea 0,5 °C más cálido que el anterior puede ser normal en un lugar. Que toda una década sea 3 °C más cálida que la referencia ya no lo es.',
    interpret: ({ noise }) => noise ? `En este punto, entre 1981 y 2010, el valor variaba de un año a otro en torno a ±${noise}.` : null,
    science: {
      method: 'Desviación típica de los 30 valores anuales de 1981–2010 después de quitar su tendencia lineal, para no contar como «ruido» el calentamiento que ya ocurre dentro de la referencia. Hawkins et al. (2020) hacen lo mismo restando la parte del cambio asociada al calentamiento global.',
      source: METHOD_SOURCE,
      limitations: 'La variabilidad es la del modelo, estimada con 30 años; la variabilidad observada puede ser distinta. Con una sola realización no se separa por completo la variabilidad interna del cambio forzado.'
    },
    related: ['eval.signalToNoise', 'eval.referencePeriod']
  },

  'eval.signalToNoise': {
    title: 'Cambio comparado con la variabilidad (S/N)',
    simple: 'Divide el cambio entre la variación normal de un año a otro. Indica cuántas «variaciones normales» representa el cambio.',
    example: 'Un valor de 1 significa que un año típico de la década sería un año poco habitual en la referencia. Con 2, sería muy poco habitual; si la variabilidad fuera aproximadamente normal, ocurriría solo en torno a 1 de cada 40 años de la referencia.',
    interpret: ({ snr }) => snr ? `En este punto el cambio equivale a ${snr} veces la variabilidad histórica.` : null,
    science: {
      method: 'S/N = (media de la década − media de 1981–2010) / desviación típica de 1981–2010 sin tendencia. Frame et al. (2017) llaman a S/N > 1 «inusual», > 2 «poco familiar» y > 3 «desconocido».',
      source: METHOD_SOURCE,
      limitations: `${ONE_MODEL} La media de la década también tiene incertidumbre de muestreo (10 años).`
    },
    related: ['eval.naturalVariability', 'eval.anomaly', 'eval.classification']
  },

  'eval.referencePeriod': {
    title: 'Periodo histórico de referencia (1981–2010)',
    simple: 'Son 30 años que sirven de punto de comparación. Todo cambio se mide frente al clima simulado de 1981 a 2010 en el mismo lugar.',
    example: 'Es como comparar tu estatura de hoy con la que tenías hace años: la referencia es el punto de partida.',
    science: {
      method: 'Treinta años es la duración que la Organización Meteorológica Mundial (OMM) recomienda para los promedios climáticos. La OMM usa hoy 1991–2020 como normal vigente; 1981–2010 está entero dentro de la simulación histórica de CMIP6 (que termina en 2014), así que no mezcla escenarios. Es el mismo para los dos escenarios.',
      source: 'NASA NEX-GDDP-CMIP6, experimento historical de ACCESS-CM2.',
      limitations: 'Es la referencia simulada por el modelo, no la observada. Ya incluye parte del calentamiento ocurrido desde la época preindustrial.'
    },
    related: ['nex.historical', 'eval.anomaly', 'eval.naturalVariability']
  },

  'eval.evaluatedPeriod': {
    title: 'Década evaluada',
    simple: 'La evaluación usa los 10 años de la década que contiene el año elegido. Un promedio de 10 años es más fiable que un solo año.',
    interpret: ({ decade, year }) => decade ? `Elegiste ${year}: se evalúa ${decade}.` : null,
    science: {
      method: 'Décadas 1951–1960, 1961–1970 … 2091–2100, como en el resto de AetherScope. Un año cuenta solo si tiene al menos 350 días con datos; la década necesita 8 años válidos y la referencia 24.',
      source: 'NASA NEX-GDDP-CMIP6.',
      limitations: 'Las décadas anteriores a 1950 quedan fuera de la cobertura. La década 2011–2020 une la simulación histórica (hasta 2014) y el escenario (desde 2015).'
    },
    related: ['eval.referencePeriod', 'nex.projections']
  },

  'eval.risk': {
    title: 'Riesgo climático',
    simple: 'El riesgo depende de tres cosas: el peligro climático (por ejemplo, más calor), cuántas personas o bienes están expuestos y qué tan vulnerables son. Esta evaluación solo mide la primera.',
    example: 'El mismo aumento de temperatura implica más riesgo en una ciudad sin sombra ni acceso a agua que en una zona preparada para el calor.',
    science: {
      method: 'Definición del IPCC (AR6): el riesgo resulta de la interacción entre la amenaza, la exposición y la vulnerabilidad. «Señal de riesgo elevado» significa aquí que la señal de la amenaza supera el criterio configurado del indicador.',
      source: 'IPCC AR6, Grupo de Trabajo II, glosario.',
      limitations: 'AetherScope no tiene datos de exposición ni de vulnerabilidad. Un punto rojo no es una alerta oficial y un punto azul no garantiza ausencia de riesgo.'
    },
    related: ['eval.classification', 'nex.projections']
  },

  'eval.insufficient': {
    title: 'Evidencia insuficiente',
    simple: 'Se muestra cuando faltan años con datos completos o cuando no se puede medir la variabilidad. En vez de inventar una clasificación, el punto queda sin clasificar.',
    interpret: ({ reasons }) => reasons ? `Motivo en este punto: ${reasons}.` : null,
    science: {
      method: 'Requisitos: al menos 350 días válidos por año, 24 de 30 años en la referencia y 8 de 10 en la década, y una referencia que varíe de un año a otro.',
      source: 'Configuración de AetherScope (src/science/changeEvaluation.js).',
      limitations: 'Si un año no se pudo descargar, sus datos no se rellenan: cuenta como año faltante.'
    },
    related: ['eval.classification', 'eval.dataQuality']
  },

  'eval.pointAverage': {
    title: 'Cambio promedio de los puntos',
    simple: 'Es el promedio simple de los cambios en los puntos con datos suficientes. No es la temperatura media del planeta ni un promedio por superficie.',
    example: 'Los puntos están cada 10° de latitud y longitud. Cerca de los polos están más juntos, así que en un promedio simple esas zonas pesan más de lo que ocupan.',
    interpret: ({ weighted }) => weighted ? `Si se pondera cada punto por el coseno de su latitud (para tener en cuenta su superficie aproximada), el promedio sería ${weighted}. Sigue siendo un promedio de muestras, no de toda la tierra.` : null,
    science: {
      method: 'Media aritmética de las anomalías de los puntos no marcados como datos insuficientes. Para precipitación, el porcentaje es el cambio de la media respecto a la media de referencia de esos mismos puntos.',
      source: 'Cálculo de AetherScope sobre NASA NEX-GDDP-CMIP6.',
      limitations: 'Solo puntos de tierra (el archivo no tiene valores sobre el océano) y una celda cada 10°.'
    },
    related: ['nex.globalSampling', 'eval.anomaly']
  },

  'eval.percent': {
    title: 'Variación porcentual',
    simple: 'Expresa el cambio como porcentaje del valor de referencia. Solo se muestra para la precipitación.',
    example: 'Pasar de 1.000 a 900 mm/año es −10 %. En temperatura no se usa: pasar de 10 a 20 °C no es «el doble de calor», porque 0 °C no es ausencia de temperatura.',
    science: {
      method: '(media de la década − media de referencia) / media de referencia × 100. No se muestra si la referencia es menor de 100 mm/año, porque en zonas muy secas cambios pequeños darían porcentajes enormes.',
      source: 'Configuración de AetherScope.',
      limitations: 'Un mismo porcentaje puede significar cantidades de agua muy distintas en lugares distintos.'
    },
    related: ['eval.anomaly', 'nex.annualPrecipitation']
  },

  'eval.dataQuality': {
    title: 'Disponibilidad y calidad de los datos',
    simple: 'Indica cuántos años de NASA se usaron, de dónde salieron (conjunto precalculado, guardados en este navegador o descargados ahora) con sus fechas, qué versión de los archivos y si faltó alguno.',
    science: {
      method: 'Cada año es un archivo diario de NASA leído por OPeNDAP (o NCSS si falla) con una celda cada 10°. Por celda se guardan el resumen anual y el número de días válidos; los valores de relleno se descartan, nunca se completan. Los conjuntos precalculados contienen esos mismos resúmenes, generados con el mismo código y publicados con el sitio con su fecha y versión.',
      source: 'NASA NEX-GDDP-CMIP6 en THREDDS (ds.nccs.nasa.gov).',
      limitations: 'Si NASA no responde, la evaluación se detiene y lo indica: no se completa con otros datos.'
    },
    related: ['eval.insufficient', 'nex.availableYears']
  },

  'eval.view2d': {
    title: 'Globo 3D y mapa 2D',
    simple: 'Los dos muestran los mismos puntos, colores y datos. El globo conserva las proporciones del planeta; el mapa plano permite ver todo de un vistazo y acercarse hasta el nivel de calle.',
    science: {
      method: 'El mapa usa la proyección Mercator de MapLibre con la cartografía de OpenStreetMap, la misma de la vista regional. Mercator agranda las zonas cercanas a los polos y no muestra latitudes mayores de unos 85°.',
      source: 'MapLibre GL y © colaboradores de OpenStreetMap.',
      limitations: 'La cartografía es una referencia geográfica: no indica la resolución de los datos climáticos.'
    },
    related: ['nex.globalSampling']
  },

  'eval.thermalLayer': {
    title: 'Capa térmica',
    simple: 'Colorea el mapa según la temperatura máxima proyectada por el modelo (azul oscuro = baja, rojo = muy alta) o según su anomalía, es decir, cuánto más cálida o fría es que en 1981–2010. «Ambas» deja encima los símbolos de riesgo: el color de fondo indica temperatura y el riesgo solo lo indican los símbolos.',
    science: {
      method: 'En «Evaluar el cambio» se usan los resultados de la evaluación de temperatura: la media de la década de la temperatura máxima diaria media anual (TXm) y su diferencia con 1981–2010, en la misma celda y con el mismo método. En «Valores del año» se usa el campo anual ya descargado (TXm, o TXx si ese es el indicador) y, para la anomalía, la media 1981–2010 de esa misma métrica y celda (al menos 24 años con 350 días válidos). Cada recuadro, del tamaño del espaciado de muestreo, toma el valor de la celda de 0,25° de su centro: no se interpola entre muestras que están a 500–1 000 km, porque eso inventaría detalle (montañas, costas). La temperatura usa una escala fija; la anomalía, una escala centrada en 0 °C.',
      source: 'NASA NEX-GDDP-CMIP6, modelo ACCESS-CM2 r1i1p1f1, variable tasmax convertida de K a °C.',
      limitations: 'Es la proyección de un solo modelo, no observaciones. El recuadro no es un promedio del área ni una medición: dentro de él la temperatura real puede variar mucho. La anomalía de un solo año incluye la variabilidad de ese año.'
    },
    related: ['eval.anomaly', 'eval.referencePeriod', 'nex.globalSampling']
  }
};
