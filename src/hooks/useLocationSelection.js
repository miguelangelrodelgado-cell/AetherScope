import { useCallback, useState } from 'react';

// Active location and the three ways to choose it: search, coordinates
// (typed, clicked on the globe or on the map) and device geolocation.
// Behaviour and messages are those of v0.8.0, moved out of App.jsx.

import { validateCoordinates } from '../services/coordinates.js';

export { validateCoordinates };

export default function useLocationSelection() {
  const [location, setLocation] = useState(null);
  const [manual, setManual] = useState({ lat: '', lng: '' });
  const [geoStatus, setGeoStatus] = useState({ loading: false, error: '' });

  const selectPlace = useCallback(place => {
    setManual({ lat: '', lng: '' });
    setGeoStatus({ loading: false, error: '' });
    setLocation({ ...place, origin: 'search' });
  }, []);

  const selectCoordinates = useCallback(({ lat, lng }, origin = 'globe') => {
    const precision = origin === 'map' ? 5 : 4;
    const place = {
      id: `${origin}-${lat.toFixed(precision)}-${lng.toFixed(precision)}`,
      name: origin === 'map' ? 'Punto seleccionado en el mapa' : 'Punto seleccionado',
      country: origin === 'map' ? 'Coordenadas del mapa' : 'Coordenadas manuales',
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lng.toFixed(5)),
      origin
    };
    setLocation(place);
    setManual({ lat: String(place.latitude), lng: String(place.longitude) });
    return place;
  }, []);

  const submitManual = useCallback(() => {
    const result = validateCoordinates(manual.lat, manual.lng);
    if (result.error) {
      setGeoStatus({ loading: false, error: result.error });
      return null;
    }
    setGeoStatus({ loading: false, error: '' });
    return selectCoordinates(result, 'manual');
  }, [manual, selectCoordinates]);

  const locate = useCallback(onFound => {
    if (!navigator.geolocation) {
      setGeoStatus({ loading: false, error: 'Este navegador no permite obtener tu ubicación.' });
      return;
    }
    setGeoStatus({ loading: true, error: '' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGeoStatus({ loading: false, error: '' });
        const place = {
          id: `gps-${coords.latitude.toFixed(5)}-${coords.longitude.toFixed(5)}`,
          name: 'Mi ubicación',
          country: 'Ubicación del dispositivo',
          latitude: coords.latitude,
          longitude: coords.longitude,
          elevation: coords.altitude,
          accuracy: coords.accuracy,
          origin: 'device'
        };
        setManual({ lat: '', lng: '' });
        setLocation(place);
        onFound?.(place);
      },
      error => {
        const message = error.code === 1
          ? 'Permiso de ubicación denegado. Puedes introducir las coordenadas manualmente.'
          : error.code === 2
            ? 'No se pudo determinar tu ubicación.'
            : 'La solicitud de ubicación tardó demasiado.';
        setGeoStatus({ loading: false, error: message });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }, []);

  const clear = useCallback(() => {
    setLocation(null);
    setManual({ lat: '', lng: '' });
    setGeoStatus({ loading: false, error: '' });
  }, []);

  return { location, manual, setManual, geoStatus, selectPlace, selectCoordinates, submitManual, locate, clear };
}
