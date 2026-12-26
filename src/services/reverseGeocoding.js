const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';

// Approximate region names for a coordinate, used only on demand (one request
// per selected alert, cached) to respect the Nominatim usage policy
// (max. 1 request per second, no bulk use). Data © OpenStreetMap contributors.
const cache = new Map();
let lastRequest = 0;
let turn = Promise.resolve();

// Waits for the previous request's turn, then until 1.1 s after it was sent.
// A cancelled request gives up its turn without delaying the next one.
function nextTurn(signal) {
  const mine = turn.then(async () => {
    const wait = signal?.aborted ? 0 : Math.max(0, 1100 - (Date.now() - lastRequest));
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
    lastRequest = Date.now();
  });
  turn = mine.catch(() => {});
  return mine;
}

export async function reverseGeocode(latitude, longitude, signal) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('Coordenadas no válidas para identificar la región.');
  }
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (cache.has(key)) return cache.get(key);

  await nextTurn(signal);

  const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '5', 'accept-language': 'es' });
  const response = await fetch(`${NOMINATIM_URL}?${params}`, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`El servicio de nombres de lugar respondió con HTTP ${response.status}.`);
  const payload = await response.json();
  // Over the ocean Nominatim returns { error: "Unable to geocode" }.
  const result = payload?.error
    ? { name: null, country: null, label: null }
    : {
      name: payload.address?.state || payload.address?.region || payload.address?.county || payload.name || null,
      country: payload.address?.country || null,
      label: [payload.address?.state || payload.address?.region, payload.address?.country].filter(Boolean).join(', ') || payload.display_name || null
    };
  cache.set(key, result);
  return result;
}
