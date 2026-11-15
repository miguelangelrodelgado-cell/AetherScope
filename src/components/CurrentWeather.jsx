import React from 'react';
import { CloudRain, CloudSun, Droplets, Gauge, Thermometer, Wind } from 'lucide-react';
import { describeWeatherCode } from '../services/weather.js';
import StatusMessage from './ui/StatusMessage.jsx';
import { useI18n } from '../i18n/index.jsx';

const COMPASS = { es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
const compass = (degrees, locale) => Number.isFinite(Number(degrees)) ? (COMPASS[locale] ?? COMPASS.es)[Math.round(Number(degrees) / 45) % 8] : '';

/** Current conditions from the Open-Meteo forecast model, units as returned by the API. */
export default function CurrentWeather({ state }) {
  const { data, loading, error, retry } = state;
  const { t, tm, locale } = useI18n();
  return (
    <section className="rail-section" aria-labelledby="weather-title">
      <div className="rail-heading">
        <h2 id="weather-title">{t('Tiempo actual')}</h2>
        <span className="source-badge source-meteo">Open-Meteo</span>
      </div>
      {loading && <StatusMessage>{t('Consultando el modelo meteorológico…')}</StatusMessage>}
      {error && <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={retry}>{t('Reintentar')}</button>}>{tm(error)}</StatusMessage>}
      {data && (
        <div className="weather">
          <div className="weather-now">
            <strong>{Math.round(data.temperature)}<span>{data.units.temperature_2m}</span></strong>
            <div>
              <span>{t(describeWeatherCode(data.weatherCode))}</span>
              <small>{t('Sensación {value}', { value: `${Math.round(data.apparentTemperature)}${data.units.apparent_temperature}` })}</small>
            </div>
          </div>
          <dl className="weather-grid">
            <div><dt><Droplets size={14} aria-hidden="true" />{t('Humedad')}</dt><dd>{data.humidity}{data.units.relative_humidity_2m}</dd></div>
            <div><dt><CloudRain size={14} aria-hidden="true" />{t('Precipitación')}</dt><dd>{data.precipitation} {data.units.precipitation}</dd></div>
            <div><dt><Wind size={14} aria-hidden="true" />{t('Viento')}</dt><dd>{data.windSpeed} {data.units.wind_speed_10m} {compass(data.windDirection, locale)}</dd></div>
            <div><dt><Wind size={14} aria-hidden="true" />{t('Ráfagas')}</dt><dd>{data.windGusts} {data.units.wind_gusts_10m}</dd></div>
            <div><dt><Gauge size={14} aria-hidden="true" />{t('Presión')}</dt><dd>{Math.round(data.pressure)} {data.units.pressure_msl}</dd></div>
            <div><dt><CloudSun size={14} aria-hidden="true" />{t('Nubosidad')}</dt><dd>{data.cloudCover}{data.units.cloud_cover}</dd></div>
          </dl>
          <p className="weather-meta">
            <Thermometer size={13} aria-hidden="true" />
            {t('Hora local {time} ({zone}). Dirección del viento {dir}°.', { time: data.time.replace('T', ' '), zone: t(data.timezone), dir: data.windDirection })}{' '}
            {t('Celda del modelo: {coords}.', { coords: `${Number(data.latitude).toFixed(3)}°, ${Number(data.longitude).toFixed(3)}°${data.elevation != null ? `, ${Math.round(data.elevation)} m` : ''}` })}
          </p>
          <p className="fine-print">{t('Meteorología actual estimada por el modelo de Open-Meteo para estas coordenadas. No es la lectura de una estación situada en el marcador.')}</p>
        </div>
      )}
    </section>
  );
}
