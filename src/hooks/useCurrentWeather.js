import { useEffect, useState } from 'react';
import { getCurrentWeather } from '../services/weather.js';

/** Current conditions for the active point. Previous requests are cancelled. */
export default function useCurrentWeather(location) {
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!location) {
      setState({ data: null, loading: false, error: '' });
      return undefined;
    }
    const controller = new AbortController();
    setState({ data: null, loading: true, error: '' });
    getCurrentWeather(location.latitude, location.longitude, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted && error.name !== 'AbortError') {
          setState({
            data: null,
            loading: false,
            error: `No fue posible consultar las condiciones actuales. ${error.message || ''} Comprueba la conexión y vuelve a intentarlo.`.replace(/\s+/g, ' ').trim()
          });
        }
      });
    return () => controller.abort();
  }, [location?.latitude, location?.longitude, retry]);

  return { ...state, retry: () => setRetry(value => value + 1) };
}
