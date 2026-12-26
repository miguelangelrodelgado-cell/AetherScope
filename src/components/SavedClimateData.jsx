import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { clearClimateData, countClimateData } from '../services/climateCopies.js';

/** What this browser keeps of the places consulted, and the button to delete it. */
export default function SavedClimateData() {
  const { t, intl } = useI18n();
  const [count, setCount] = useState(null);
  const [message, setMessage] = useState('');
  const refresh = () => countClimateData().then(setCount).catch(() => setCount(null));
  const panel = useRef(null);
  // The tab stays mounted while others add series: count again each time it is shown.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) refresh(); });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);

  const clear = async () => {
    await clearClimateData();
    setMessage('Datos climáticos borrados de este navegador.');
    refresh();
  };

  return (
    <div ref={panel} className="chart-block eco-storage">
      <h3>{t('Datos climáticos guardados en este navegador')}</h3>
      <p className="fine-print">{t('Las series de NASA POWER y Open-Meteo y las proyecciones de NASA de los puntos que consultas se guardan aquí para no volver a descargarlas. Incluyen las coordenadas de esos puntos, también las de tu ubicación si la usas.')}</p>
      <p className="fine-print">{t('Los mapas anuales de NASA y los datos de biodiversidad y del laboratorio se borran desde sus propias secciones.')}</p>
      {count !== null && <p>{t('Series guardadas: {n}', { n: new Intl.NumberFormat(intl).format(count) })}</p>}
      <div className="eco-storage-actions"><button type="button" className="secondary-button" onClick={clear}>{t('Borrar datos climáticos')}</button></div>
      {message && count === 0 && <p role="status">{t(message)}</p>}
    </div>
  );
}
