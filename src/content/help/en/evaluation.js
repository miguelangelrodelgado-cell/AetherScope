// «What does this mean?» — Climate change assessment (NASA Projections), English.
// Same structure, rules and topic ids as ../es/evaluation.js.

const METHOD_SOURCE = 'Signal-to-noise criterion described by Frame et al. (2017, Nature Climate Change 7:407–411) and Hawkins et al. (2020, Geophysical Research Letters 47:e2019GL086259). Data: NASA NEX-GDDP-CMIP6, ACCESS-CM2, r1i1p1f1.';
const ONE_MODEL = 'One model and one realization: it describes this simulation, not the CMIP6 model ensemble. It is not a test of statistical significance.';

export default {
  'eval.classification': {
    title: 'What does each point mean?',
    simple: 'Each point compares the simulated climate of the selected decade with 1981–2010 at that location. The colour shows whether the change is larger than the normal year-to-year variations.',
    example: 'If the mean maximum temperature at a place usually varies by ±0.5 °C between years and the selected decade is 1.5 °C warmer, the change is 3 times that variation: a red point.',
    interpret: ({ counts }) => counts || null,
    science: {
      method: 'Red: the change is at least 2 times the year-to-year variability (S/N ≥ 2). Orange: between 1 and 2 times. Blue: less than 1 time. Dashed grey: not enough data to assess it. For maximum temperature only increases count; for precipitation, both increases and decreases.',
      source: METHOD_SOURCE,
      limitations: `${ONE_MODEL} The thresholds 1 and 2 are AetherScope’s initial configuration (src/science/changeEvaluation.js), not universal danger thresholds. Blue does not mean there is no risk.`
    },
    related: ['eval.signalToNoise', 'eval.risk', 'eval.insufficient', 'eval.referencePeriod']
  },

  'eval.anomaly': {
    title: 'Climate anomaly',
    simple: 'The difference between the value for a period and the average of a reference period. An anomaly of +2 °C means 2 °C above what was normal in the reference period.',
    example: 'If the mean maximum for 1981–2010 was 20 °C and for 2041–2050 it is 22 °C, the anomaly is +2 °C.',
    interpret: ({ value, decade }) => value ? `At this point, the anomaly for ${decade || 'the decade'} relative to 1981–2010 is ${value}.` : null,
    science: {
      units: 'Those of the indicator: °C or mm/yr. For precipitation also in %, if the baseline exceeds 100 mm/yr.',
      method: 'Anomaly = mean of the valid years of the decade − mean of the valid years of 1981–2010, in the same cell and with the same model.',
      source: METHOD_SOURCE,
      limitations: 'An anomaly alone does not say whether a change is large or small for that place: it must be compared with natural variability.'
    },
    related: ['eval.naturalVariability', 'eval.signalToNoise', 'eval.percent']
  },

  'eval.naturalVariability': {
    title: 'Natural variability',
    simple: 'The climate is not the same every year: some years are warmer or wetter than others without that being climate change. This year-to-year variation is natural variability.',
    example: 'A year being 0.5 °C warmer than the previous one can be normal at a place. A whole decade being 3 °C warmer than the baseline is not.',
    interpret: ({ noise }) => noise ? `At this point, between 1981 and 2010, the value varied from year to year by about ±${noise}.` : null,
    science: {
      method: 'Standard deviation of the 30 annual values for 1981–2010 after removing their linear trend, so that warming already happening within the baseline is not counted as “noise”. Hawkins et al. (2020) do the same by subtracting the part of the change associated with global warming.',
      source: METHOD_SOURCE,
      limitations: 'This is the model’s variability, estimated from 30 years; observed variability may differ. With a single realization, internal variability cannot be fully separated from the forced change.'
    },
    related: ['eval.signalToNoise', 'eval.referencePeriod']
  },

  'eval.signalToNoise': {
    title: 'Change compared with variability (S/N)',
    simple: 'The change divided by the normal year-to-year variation. It indicates how many “normal variations” the change represents.',
    example: 'A value of 1 means that a typical year in the decade would be an unusual year in the baseline. With 2 it would be highly unusual; if variability were roughly normal, it would occur only about 1 year in 40 in the baseline.',
    interpret: ({ snr }) => snr ? `At this point the change amounts to ${snr} times the historical variability.` : null,
    science: {
      method: 'S/N = (mean of the decade − mean of 1981–2010) / detrended standard deviation of 1981–2010. Frame et al. (2017) call S/N > 1 “unusual”, > 2 “unfamiliar” and > 3 “unknown”.',
      source: METHOD_SOURCE,
      limitations: `${ONE_MODEL} The decade mean also carries sampling uncertainty (10 years).`
    },
    related: ['eval.naturalVariability', 'eval.anomaly', 'eval.classification']
  },

  'eval.referencePeriod': {
    title: 'Historical baseline period (1981–2010)',
    simple: 'Thirty years used as the point of comparison. Every change is measured against the simulated climate of 1981 to 2010 at the same place.',
    example: 'It is like comparing your height today with your height years ago: the baseline is the starting point.',
    science: {
      method: 'Thirty years is the length the World Meteorological Organization (WMO) recommends for climate averages. The WMO currently uses 1991–2020 as the standard normal; 1981–2010 lies entirely within the CMIP6 historical simulation (which ends in 2014), so it does not mix scenarios. It is the same for both scenarios.',
      source: 'NASA NEX-GDDP-CMIP6, ACCESS-CM2 historical experiment.',
      limitations: 'It is the model’s simulated baseline, not the observed one. It already includes part of the warming since pre-industrial times.'
    },
    related: ['nex.historical', 'eval.anomaly', 'eval.naturalVariability']
  },

  'eval.evaluatedPeriod': {
    title: 'Assessed decade',
    simple: 'The assessment uses the 10 years of the decade containing the selected year. A 10-year average is more reliable than a single year.',
    interpret: ({ decade, year }) => decade ? `You selected ${year}: ${decade} is assessed.` : null,
    science: {
      method: 'Decades 1951–1960, 1961–1970 … 2091–2100, as elsewhere in AetherScope. A year counts only if it has at least 350 days with data; the decade needs 8 valid years and the baseline 24.',
      source: 'NASA NEX-GDDP-CMIP6.',
      limitations: 'Decades before 1950 are outside the coverage. The decade 2011–2020 joins the historical simulation (to 2014) and the scenario (from 2015).'
    },
    related: ['eval.referencePeriod', 'nex.projections']
  },

  'eval.risk': {
    title: 'Climate risk',
    simple: 'Risk depends on three things: the climate hazard (for example, more heat), how many people or assets are exposed, and how vulnerable they are. This assessment measures only the first.',
    example: 'The same temperature rise means more risk in a city without shade or access to water than in an area prepared for heat.',
    science: {
      method: 'IPCC (AR6) definition: risk results from the interaction of hazard, exposure and vulnerability. “High-risk signal” here means that the hazard signal exceeds the indicator’s configured criterion.',
      source: 'IPCC AR6, Working Group II, glossary.',
      limitations: 'AetherScope has no exposure or vulnerability data. A red point is not an official alert and a blue point does not guarantee the absence of risk.'
    },
    related: ['eval.classification', 'nex.projections']
  },

  'eval.insufficient': {
    title: 'Insufficient evidence',
    simple: 'Shown when there are not enough years with complete data or variability cannot be measured. Rather than inventing a classification, the point is left unclassified.',
    interpret: ({ reasons }) => reasons ? `Reason at this point: ${reasons}.` : null,
    science: {
      method: 'Requirements: at least 350 valid days per year, 24 of 30 baseline years and 8 of 10 decade years, and a baseline that varies from year to year.',
      source: 'AetherScope configuration (src/science/changeEvaluation.js).',
      limitations: 'If a year could not be downloaded, its data are not filled in: it counts as a missing year.'
    },
    related: ['eval.classification', 'eval.dataQuality']
  },

  'eval.pointAverage': {
    title: 'Mean change of the points',
    simple: 'The simple average of the changes at the points with sufficient data. It is not the planet’s mean temperature or an area average.',
    example: 'Points are every 10° of latitude and longitude. Near the poles they are closer together, so in a simple average those areas weigh more than the surface they cover.',
    interpret: ({ weighted }) => weighted ? `Weighting each point by the cosine of its latitude (to account for its approximate area), the average would be ${weighted}. It is still an average of samples, not of all land.` : null,
    science: {
      method: 'Arithmetic mean of the anomalies of the points not marked as insufficient. For precipitation, the percentage is the change of the mean relative to the mean baseline of the same points.',
      source: 'AetherScope calculation from NASA NEX-GDDP-CMIP6.',
      limitations: 'Land points only (the file has no values over the ocean) and one cell every 10°.'
    },
    related: ['nex.globalSampling', 'eval.anomaly']
  },

  'eval.percent': {
    title: 'Percentage change',
    simple: 'Expresses the change as a percentage of the baseline value. It is shown for precipitation only.',
    example: 'Going from 1,000 to 900 mm/yr is −10%. It is not used for temperature: going from 10 to 20 °C is not “twice as hot”, because 0 °C is not the absence of temperature.',
    science: {
      method: '(mean of the decade − baseline mean) / baseline mean × 100. Not shown if the baseline is below 100 mm/yr, because in very dry areas small changes would give huge percentages.',
      source: 'AetherScope configuration.',
      limitations: 'The same percentage can mean very different amounts of water in different places.'
    },
    related: ['eval.anomaly', 'nex.annualPrecipitation']
  },

  'eval.dataQuality': {
    title: 'Data availability and quality',
    simple: 'Shows how many years of NASA data were used, where they came from (precomputed dataset, stored in this browser or downloaded now) with their dates, which file version was used and whether any year is missing.',
    science: {
      method: 'Each year is one NASA daily file read via OPeNDAP (or NCSS if that fails) with one cell every 10°. For each cell the annual summary and the number of valid days are kept; fill values are discarded, never completed. Precomputed datasets contain those same summaries, generated with the same code and published with the site with their date and version.',
      source: 'NASA NEX-GDDP-CMIP6 on THREDDS (ds.nccs.nasa.gov).',
      limitations: 'If NASA does not respond, the assessment stops and says so: it is not completed with other data.'
    },
    related: ['eval.insufficient', 'nex.availableYears']
  },

  'eval.view2d': {
    title: '3D globe and 2D map',
    simple: 'Both show the same points, colours and data. The globe preserves the planet’s proportions; the flat map lets you see everything at once and zoom in to street level.',
    science: {
      method: 'The map uses MapLibre’s Mercator projection with OpenStreetMap cartography, the same as the regional view. Mercator enlarges areas near the poles and cannot show latitudes above about 85°.',
      source: 'MapLibre GL and © OpenStreetMap contributors.',
      limitations: 'The map is a geographic reference: it does not indicate the resolution of the climate data.'
    },
    related: ['nex.globalSampling']
  },

  'eval.thermalLayer': {
    title: 'Thermal layer',
    simple: 'Colours the map by the maximum temperature projected by the model (dark blue = low, red = very high) or by its anomaly, that is, how much warmer or cooler it is than in 1981–2010. “Both” keeps the risk symbols on top: the background colour shows temperature, and risk is shown only by the symbols.',
    science: {
      method: 'In “Assess change” the temperature assessment results are used: the decade mean of the annual mean daily maximum temperature (TXm) and its difference from 1981–2010, in the same cell and with the same method. In “Values for the year” the already downloaded annual field is used (TXm, or TXx if that is the indicator) and, for the anomaly, the 1981–2010 mean of the same metric and cell (at least 24 years with 350 valid days). Each box, the size of the sampling spacing, takes the value of the 0.25° cell at its centre: there is no interpolation between samples 500–1,000 km apart, because that would invent detail (mountains, coasts). Temperature uses a fixed scale; the anomaly, a scale centred on 0 °C.',
      source: 'NASA NEX-GDDP-CMIP6, model ACCESS-CM2 r1i1p1f1, variable tasmax converted from K to °C.',
      limitations: 'It is the projection of a single model, not observations. The box is not an area average or a measurement: real temperature can vary greatly within it. A single-year anomaly includes that year’s variability.'
    },
    related: ['eval.anomaly', 'eval.referencePeriod', 'nex.globalSampling']
  }
};
