import { getServiceJson } from './request.js';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
// Someone is waiting for the suggestions: a short limit and only one retry.
const TIMEOUT_MS = 10000;
const RETRIES = 1;

/**
 * Search named places worldwide. Results are normalized so the UI does not
 * depend on the provider's response shape.
 */
export async function searchLocations(query, signal) {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return [];

  const params = new URLSearchParams({
    name: cleanQuery,
    count: '8',
    language: 'es',
    format: 'json'
  });

  const payload = await getServiceJson(`${GEOCODING_URL}?${params}`, {
    service: 'El servicio de geocodificación',
    signal,
    timeoutMs: TIMEOUT_MS,
    retries: RETRIES
  });
  if (!payload || (payload.results != null && !Array.isArray(payload.results))) {
    throw new Error('El servicio devolvió una respuesta inesperada.');
  }

  return (payload.results ?? []).map(place => ({
    id: place.id ?? `${place.latitude}-${place.longitude}-${place.name}`,
    name: place.name,
    latitude: Number(place.latitude),
    longitude: Number(place.longitude),
    country: place.country ?? 'País desconocido',
    countryCode: place.country_code ?? null,
    admin1: place.admin1 ?? '',
    admin2: place.admin2 ?? '',
    population: place.population ?? null,
    timezone: place.timezone ?? null,
    elevation: place.elevation ?? null,
    featureCode: place.feature_code ?? null
  })).filter(place =>
    Number.isFinite(place.latitude) &&
    Number.isFinite(place.longitude) &&
    place.latitude >= -90 && place.latitude <= 90 &&
    place.longitude >= -180 && place.longitude <= 180
  );
}
