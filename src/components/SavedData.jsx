import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { requestPersistentStorage, storageInfo } from '../biodiversity/store.js';
import { clearEvaluationResults, forgetDownloadConsent } from '../hooks/useChangeEvaluation.js';
import { SAVED_DATA } from '../services/savedData.js';

const TEXT = {
  climate: { name: 'Clima mensual e historial diario', life: 'Se renueva a los 30 días, o cada día si el periodo es reciente' },
  points: { name: 'Proyecciones de NASA por punto', life: 'Se renueva a los 90 días' },
  annual: { name: 'Mapas anuales de NASA', life: 'Se renueva a los 180 días' },
  biodiversity: { name: 'Biodiversidad y laboratorio', life: 'Se renueva entre 7 y 90 días, según el dato' },
  news: { name: 'Noticias ambientales', life: 'Se renueva cada 30 minutos' }
};

/** Everything this browser keeps of the sources, and the buttons to delete it. */
export default function SavedData() {
  const { t, intl } = useI18n();
  const [counts, setCounts] = useState({});
  const [info, setInfo] = useState(null);
  const [message, setMessage] = useState('');
  const panel = useRef(null);
  const n = value => new Intl.NumberFormat(intl).format(value);
  const mb = bytes => new Intl.NumberFormat(intl, { maximumFractionDigits: 1 }).format(bytes / 1048576);

  const refresh = async () => {
    const entries = await Promise.all(SAVED_DATA.map(async group => [group.id, await group.count()]));
    setCounts(Object.fromEntries(entries));
    setInfo(await storageInfo());
  };
  // The tab stays mounted while others add data: count again each time it is shown.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) refresh(); });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);

  const clear = async group => {
    await group.clear();
    // Without its data the evaluation starts over, and asks before downloading.
    if (group.id === 'annual') { clearEvaluationResults(); forgetDownloadConsent(); }
    setMessage(t('Datos borrados: {name}.', { name: t(TEXT[group.id].name) }));
    refresh();
  };
  const keep = async () => {
    const granted = await requestPersistentStorage();
    setMessage(granted ? t('El navegador conservará estos datos.') : granted === null ? t('Este navegador no permite pedirlo.') : t('El navegador no lo concedió; puede borrar los datos si le falta espacio.'));
    refresh();
  };

  return (
    <div ref={panel} className="chart-block eco-storage">
      <h3>{t('Datos guardados en este navegador')}</h3>
      <p className="fine-print">{t('Lo que consultas se guarda aquí para no descargarlo otra vez. Las series y proyecciones incluyen las coordenadas de esos puntos, también las de tu ubicación si la usas.')}</p>
      <p className="fine-print">{t('Lo caducado se vuelve a pedir. Si la fuente no responde, se muestra la copia guardada; las copias demasiado antiguas se borran solas.')}</p>
      <ul className="saved-data">
        {SAVED_DATA.map(group => {
          const { name, life } = TEXT[group.id];
          const count = counts[group.id];
          return (
            <li key={group.id}>
              <span><b>{t(name)}</b><small>{t(life)}</small></span>
              <span>{count === undefined ? '…' : t('Guardados: {n}', { n: n(count) })}</span>
              <button type="button" className="secondary-button" disabled={!count} aria-label={t('Borrar: {name}', { name: t(name) })} onClick={() => clear(group)}>{t('Borrar')}</button>
            </li>
          );
        })}
      </ul>
      {info?.usage != null && info.quota != null && (
        <p className="fine-print">{t('{used} MB usados por este sitio de {quota} MB disponibles', { used: mb(info.usage), quota: mb(info.quota) })}{info.persisted === true && ` · ${t('conservación garantizada')}`}</p>
      )}
      {info && info.persisted !== true && (
        <div className="eco-storage-actions"><button type="button" className="secondary-button" onClick={keep}>{t('Pedir al navegador que conserve los datos')}</button></div>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
