// Validation of typed coordinates (no React, so it can be tested and reused).
export function validateCoordinates(latText, lngText) {
  if (String(latText).trim() === '' || String(lngText).trim() === '') {
    return { error: 'Introduce tanto la latitud como la longitud.' };
  }
  // A single decimal comma is accepted (4,60971), as written in Spanish.
  // Only plain decimal numbers (no exponents, hex or extra text).
  const parse = text => {
    const normalized = String(text).trim().replace(/^([-+]?\d+),(\d+)$/, '$1.$2');
    return /^[-+]?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
  };
  const lat = parse(latText);
  const lng = parse(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: 'Coordenadas inválidas. Latitud: −90 a 90; longitud: −180 a 180.' };
  }
  return { lat, lng };
}
