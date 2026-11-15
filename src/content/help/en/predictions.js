// «What does this mean?» — NASA Projections (NEX-GDDP-CMIP6), English.
// Same structure, rules and topic ids as ../es/predictions.js.

const NEX_SOURCE = 'NASA NEX-GDDP-CMIP6 (Thrasher et al., 2022, Scientific Data), ACCESS-CM2 model, NASA NCCS THREDDS service.';
const ONE_MODEL = 'This is a simulation from a single climate model in a cell of about 25 km, not a measurement. Other models would give different values.';

export default {
  'nex.txMaxMean': {
    title: 'Mean daily maximum temperature',
    simple: 'The average of each day’s highest temperature over the period. It does not mean every day reaches that temperature.',
    example: 'If the maxima on three days were 18, 20 and 22 °C, the mean daily maximum would be 20 °C: one day was cooler and another warmer than that average.',
    interpret: ({ value, period }) => value
      ? `For ${period || 'this period'}, the simulation gives a mean daily maximum of ${value}. Some days will be cooler and some warmer than this value.`
      : null,
    science: {
      units: '°C (converted from kelvin).',
      method: 'For each year, the valid daily maximum temperatures (variable tasmax) are averaged. The value for the period is the average of those annual means.',
      source: NEX_SOURCE,
      limitations: ONE_MODEL
    },
    related: ['nex.tasmax', 'nex.kelvin', 'nex.periodMaxDaily']
  },

  'nex.annualPrecipitation': {
    title: 'Total annual precipitation',
    simple: 'The amount of water that falls in a year (rain, plus snow or hail converted to water). It is expressed in millimetres and lets you compare drier and wetter years.',
    example: '1 mm of precipitation equals 1 litre of water on each square metre of ground. A total of 1,200 mm/yr equals 1,200 litres per square metre over the year.',
    interpret: ({ value, period, kind }) => value
      ? (kind === 'mean'
        ? `${value} is the average of the annual totals for ${period || 'this period'}: some simulated years are wetter and others drier.`
        : `${value} is the total simulated precipitation for that year in this cell.`)
      : null,
    science: {
      units: 'mm/yr (sum of the daily values in mm/day).',
      method: 'The variable pr is converted to mm/day (× 86,400) and all days of the year are summed. The period summary averages the annual totals.',
      source: NEX_SOURCE,
      limitations: `${ONE_MODEL} Precipitation varies greatly from year to year; compare long periods before drawing conclusions.`
    },
    related: ['nex.pr', 'nex.precipConversion']
  },

  'nex.periodMaxDaily': {
    title: 'Highest daily maximum in the period',
    simple: 'The highest single-day maximum temperature in the whole period: the hottest day in the simulation.',
    example: 'It is similar to a heat record, but within the simulation rather than on a thermometer.',
    interpret: ({ value, period }) => value
      ? `The hottest simulated day in ${period || 'this period'} reached ${value}. It is one day from one model: extremes change a lot from year to year and between simulations, so they should be read with more caution than averages.`
      : null,
    science: {
      units: '°C.',
      method: 'Maximum of all valid daily maximum temperatures in the available years.',
      source: NEX_SOURCE,
      limitations: ONE_MODEL
    },
    related: ['nex.txMaxMean']
  },

  'nex.availableYears': {
    title: 'Years available',
    simple: 'How many years of the period could be downloaded from NASA and summarised completely.',
    example: '10/10 means every year is there; 8/10 means two are missing (for example, because a file did not respond).',
    interpret: ({ available, requested }) => (available && requested
      ? (available === requested
        ? `All ${requested} years of the period were used.`
        : `${available} of ${requested} years were used. Missing years are not filled in or estimated: the summaries use complete years only.`)
      : null),
    science: {
      method: 'A year counts if both of its daily series (tasmax and pr) were obtained and both contain valid values.',
      limitations: 'If years are missing, the period averages represent fewer years and may differ from those of the full period.'
    }
  },

  'nex.ssp245': {
    title: 'SSP2-4.5 scenario',
    simple: 'A climate scenario representing an intermediate emissions pathway. It is used to study how the climate could evolve under those future conditions.',
    example: 'It asks “what if…?”: it does not say what will happen, but what the climate could be like if emissions followed an intermediate pathway.',
    interpret: () => 'Results labelled SSP2-4.5 answer the question “what could the climate be like with intermediate emissions?”. It is not a probability or a forecast.',
    science: {
      method: 'SSP stands for Shared Socioeconomic Pathway. The 4.5 refers to the approximate radiative forcing in 2100: 4.5 W/m². CMIP6 scenario (ScenarioMIP), applied from 2015.',
      source: NEX_SOURCE,
      limitations: 'A scenario is an assumption about the future, not a prediction of which scenario will occur.'
    },
    related: ['nex.ssp585', 'nex.scenarioDifference', 'nex.projections']
  },

  'nex.ssp585': {
    title: 'SSP5-8.5 scenario',
    simple: 'A very high emissions scenario. It is used to study how the climate could respond under an emissions-intensive pathway.',
    example: 'It is often used as the high end for risk studies: “what would happen with very high emissions?”.',
    interpret: () => 'Results labelled SSP5-8.5 show what the climate could be like with very high emissions. They do not mean that this future is the most likely one.',
    science: {
      method: 'The 8.5 refers to an approximate radiative forcing of 8.5 W/m² in 2100. CMIP6 scenario (ScenarioMIP), applied from 2015.',
      source: NEX_SOURCE,
      limitations: 'A scenario is an assumption about the future, not a prediction of which scenario will occur.'
    },
    related: ['nex.ssp245', 'nex.scenarioDifference', 'nex.projections']
  },

  'nex.scenarioDifference': {
    title: 'Difference between scenarios',
    simple: 'How much the result changes when moving from intermediate emissions (SSP2-4.5) to very high emissions (SSP5-8.5), with the same model, cell and period.',
    example: 'If the mean daily maximum is 20.0 °C under SSP2-4.5 and 21.5 °C under SSP5-8.5, the difference is +1.5 °C.',
    interpret: ({ value, period }) => value
      ? `In ${period || 'this period'}, the difference SSP5-8.5 − SSP2-4.5 is ${value}. A positive sign means the value is higher with very high emissions.`
      : null,
    science: {
      method: 'Direct subtraction of the period summaries of both scenarios. Years up to 2014 are the same historical simulation in both, so in the decade 2011–2020 only 2015–2020 differ.',
      limitations: 'In the early decades the scenarios are similar and the difference may mostly reflect year-to-year variability; differences grow towards the end of the century. It is the response of a single model.'
    },
    related: ['nex.ssp245', 'nex.ssp585']
  },

  'nex.model': {
    title: 'ACCESS-CM2 climate model',
    simple: 'A climate model is a mathematical representation of the Earth’s climate system that uses equations and data to simulate its behaviour. ACCESS-CM2 is one of the models taking part in CMIP6, developed in Australia.',
    example: 'It is like a flight simulator for the planet: it calculates how the atmosphere, ocean, ice and land interact over decades.',
    interpret: () => 'All results in this section come from this single model. They are not an average of several models.',
    science: {
      method: 'The global model output was brought to 0.25° and bias-corrected against reference observations with the BCSD method (bias correction and spatial disaggregation).',
      source: NEX_SOURCE,
      limitations: 'Each model has a different sensitivity to greenhouse gases. ACCESS-CM2’s (≈ 4.7 °C of equilibrium warming for doubled CO₂) is above the IPCC AR6 “likely” range (2.5–4 °C), so it may project more warming than other models. Formal studies should compare several models.'
    },
    related: ['nex.realization', 'nex.resolution']
  },

  'nex.realization': {
    title: 'Realization r1i1p1f1',
    simple: 'The label identifying one specific run of the model. The same model can be run several times from slightly different starting points or configurations.',
    example: 'Like repeating an experiment from a slightly different initial state: r1 is the first repetition.',
    interpret: () => 'A single run (r1i1p1f1) is used here. Another run of the same model would give different individual years, though a similar climate.',
    science: {
      method: 'Standard CMIP6 label: r = realization (initial conditions), i = initialization method, p = physics version, f = forcings. AetherScope looks up the published realization in the catalogue and prefers r1i1p1f1.'
    },
    related: ['nex.model']
  },

  'nex.resolution': {
    title: '0.25° spatial resolution',
    simple: 'The data are on a grid that divides the planet into 0.25° × 0.25° cells. Each value represents a whole cell, not an exact point.',
    example: '0.25° of latitude is about 27.8 km. In longitude, the cell narrows away from the equator.',
    interpret: ({ cellKm }) => cellKm
      ? `At the selected latitude, a cell measures about 27.8 km north–south and ${cellKm} km east–west. The value you see is that of the cell nearest to the chosen point.`
      : 'The value you see is that of the cell nearest to the chosen point.',
    science: {
      method: 'NCSS returns the series of the grid point nearest to the requested coordinates.',
      limitations: 'A map showing streets does not mean the climate data have that resolution: a single cell can contain mountains, valleys and cities with different climates.'
    },
    related: ['nex.coverage']
  },

  'nex.historical': {
    title: 'Historical period (1950–2014)',
    simple: 'The simulation of the past: the model reproduces the 1950–2014 climate with the gases and particles that were actually in the atmosphere.',
    example: 'It is used to check whether the model reproduces a place’s typical climate well before looking at the future.',
    interpret: () => 'Historical values are simulations, not measurements. The model reproduces climate statistics (averages, variability), but the value for a given year need not match what was observed that year.',
    science: {
      method: 'CMIP6 “historical” experiment. In AetherScope, every year ≤ 2014 is read from this experiment.',
      limitations: 'This product has no data before 1950; AetherScope does not invent or interpolate them.'
    },
    related: ['nex.projections']
  },

  'nex.projections': {
    title: 'Future projections (2015–2100)',
    simple: 'From 2015 the model continues under an emissions scenario. These are conditional simulations: “if emissions follow this pathway, the climate could look like this”.',
    example: 'A weather forecast says whether it will rain on Tuesday; a climate projection says how the typical climate of a decade could change. It is not a forecast.',
    interpret: () => 'No value in this section is a forecast for a specific day or year. Compare them as trends across decades and scenarios.',
    science: {
      method: 'CMIP6 SSP experiments. In AetherScope, every year ≥ 2015 is read from the selected scenario.',
      limitations: 'They depend on the scenario and the model. They do not include events the model does not represent.'
    },
    related: ['nex.historical', 'nex.ssp245', 'nex.ssp585']
  },

  'nex.experiments': {
    title: 'Experiments: historical and scenarios',
    simple: 'The data combine two experiments: the simulation of the past (1950–2014) and its continuation under an emissions scenario (2015–2100).',
    interpret: () => 'That is why the charts change colour in 2015: the historical simulation on the left, the projection on the right.',
    related: ['nex.historical', 'nex.projections']
  },

  'nex.variables': {
    title: 'Variables tasmax and pr',
    simple: 'tasmax is the daily maximum air temperature near the ground. pr is the daily precipitation.',
    interpret: () => 'AetherScope downloads these two daily variables for every year and converts them to °C and mm.',
    related: ['nex.tasmax', 'nex.pr', 'nex.kelvin', 'nex.precipConversion']
  },

  'nex.tasmax': {
    title: 'Variable tasmax',
    simple: 'Daily maximum near-surface air temperature, about 2 m above the ground, the height at which air temperature is usually measured.',
    science: {
      units: 'Kelvin (K) in the NASA file; AetherScope shows it in °C.',
      method: 'One value per day per 0.25° cell.',
      source: NEX_SOURCE
    },
    related: ['nex.kelvin', 'nex.txMaxMean']
  },

  'nex.pr': {
    title: 'Variable pr',
    simple: 'Daily precipitation, including rain and also snow or hail expressed as water.',
    science: {
      units: 'kg m⁻² s⁻¹ in the NASA file (mean rate over the day); AetherScope converts it to mm/day.',
      method: 'One value per day per 0.25° cell.',
      source: NEX_SOURCE
    },
    related: ['nex.precipConversion', 'nex.annualPrecipitation']
  },

  'nex.kelvin': {
    title: 'Converting kelvin to degrees Celsius',
    simple: 'NASA stores temperature in kelvin, a scale that starts at absolute zero. To convert to °C, subtract 273.15.',
    example: '300 K − 273.15 = 26.85 °C. A difference of 1 K equals a difference of 1 °C.',
    science: {
      method: '°C = K − 273.15. Values outside −100 to 80 °C, which are not physically plausible near the surface, are then discarded.'
    },
    related: ['nex.tasmax']
  },

  'nex.precipConversion': {
    title: 'Converting precipitation to mm/day and mm/yr',
    simple: 'NASA provides precipitation as a rate (how much water falls per second on each square metre). It is multiplied by the number of seconds in a day to get millimetres per day, and the days are summed to get the annual total.',
    example: '0.00005 kg m⁻² s⁻¹ × 86,400 s = 4.32 mm on that day. 1 kg of water spread over 1 m² forms a layer 1 mm deep.',
    science: {
      method: 'mm/day = pr × 86,400. Annual total = sum of the mm/day of all valid days (not an average). Negative values and values above 2,000 mm/day are discarded.'
    },
    related: ['nex.pr', 'nex.annualPrecipitation']
  },

  'nex.coverage': {
    title: 'Data coverage and limitations',
    simple: 'The product covers 1950 to 2100 and 60° S to 90° N. There are no data south of 60° S (most of Antarctica).',
    interpret: () => 'If you choose a point outside that area or a year before 1950, AetherScope tells you instead of showing invented values.',
    science: {
      method: 'The data combine the model simulation with a statistical correction based on reference observations (GMFD, 0.25°).',
      source: NEX_SOURCE,
      limitations: 'A single model and a single run; cells of about 25 km; the statistical correction adjusts averages and variability but does not remove all model errors. These are scenario-conditional simulations, not forecasts.'
    },
    related: ['nex.resolution', 'nex.model']
  },

  // Global view (map of indicators)
  'nex.txge35': {
    title: 'Days with maximum ≥ 35 °C (TXge35)',
    simple: 'Counts how many days of the year the maximum temperature reaches or exceeds 35 °C.',
    example: 'A value of 90 days/yr means about three months a year with maxima of 35 °C or more.',
    interpret: ({ value, year }) => value ? `In ${year || 'the selected year'}, this cell has ${value} according to the simulation.` : null,
    science: {
      units: 'days/yr.',
      method: 'TXge35 index from the WMO ET-SCI (Climpact) index set, computed from the model’s daily maximum temperature.',
      limitations: 'The moderate, high and critical levels are an exploratory AetherScope classification, not an official alert.'
    },
    related: ['nex.exploratoryLevels', 'nex.txx']
  },

  'nex.txx': {
    title: 'Highest daily maximum of the year (TXx)',
    simple: 'The maximum temperature of the hottest day of the year in each cell.',
    science: {
      units: '°C.',
      method: 'ETCCDI TXx index: the annual maximum of daily maximum temperatures.',
      limitations: 'It is a single-day value: it varies a lot between years and between models.'
    },
    related: ['nex.txge35', 'nex.txm']
  },

  'nex.txm': {
    title: 'Mean of daily maxima (TXm)',
    simple: 'The annual average of each day’s maximum temperature.',
    science: {
      units: '°C.',
      method: 'TXm index (WMO ET-SCI / Climpact). It is the same calculation as the “mean daily maximum” of the single-point series.'
    },
    related: ['nex.txMaxMean']
  },

  'nex.exploratoryLevels': {
    title: 'Exploratory risk levels',
    simple: 'The moderate, high and critical colours rank the highest values so they stand out on the globe. They are a visual aid, not an official alert.',
    interpret: ({ thresholds }) => (thresholds ? `Thresholds used: ${thresholds}.` : null),
    science: {
      method: 'The indicator follows a standard definition (for example, days with maximum ≥ 35 °C); the cut-offs between levels are set by AetherScope and documented.',
      limitations: 'They are not health or civil-protection thresholds, and they are applied to a single model. An alert on the globe is a projection, not an ongoing event.'
    },
    related: ['nex.txge35', 'nex.txx']
  },

  'nex.globalSampling': {
    title: 'Map sampling density',
    simple: 'To draw the whole planet without downloading the full file, one 0.25° cell is taken every 10° (or every 5°).',
    example: 'It is like measuring the temperature in a few cities spread across the map rather than on every street.',
    interpret: ({ spacing }) => spacing ? `One point every ${spacing} is shown. Each point is the value of its cell, not the average of the surrounding area.` : null,
    science: {
      limitations: 'Values between two points can be very different and the map does not show them. For a specific place, use the single-point series.'
    },
    related: ['nex.resolution']
  }
};
