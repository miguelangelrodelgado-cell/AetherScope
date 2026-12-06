import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { storageInfo, requestPersistentStorage, clearBiodiversityCache, pruneExpired } from '../../biodiversity/store.js';

/**
 * What this browser keeps of the biodiversity library (0.24): entries, space
 * used, whether the browser may evict it, and controls to keep or clear it.
 * Expired entries past their grace period are pruned once per visit.
 */
export default function StoragePanel() {
  const { t, intl } = useI18n();
  const [info, setInfo] = useState(null);
  const [message, setMessage] = useState(null);
  const n = value => new Intl.NumberFormat(intl).format(value);
  const mb = bytes => new Intl.NumberFormat(intl, { maximumFractionDigits: 1 }).format(bytes / 1048576);

  const refresh = () => storageInfo().then(setInfo).catch(() => setInfo(null));
  useEffect(() => {
    let cancelled = false;
    pruneExpired().then(deleted => { if (!cancelled && deleted) setMessage(t('Se borraron {n} datos caducados.', { n: n(deleted) })); }).finally(() => { if (!cancelled) refresh(); });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const keep = async () => {
    const granted = await requestPersistentStorage();
    setMessage(granted ? t('El navegador conservará estos datos.') : granted === null ? t('Este navegador no permite pedirlo.') : t('El navegador no lo concedió; puede borrar los datos si le falta espacio.'));
    refresh();
  };
  const clear = async () => {
    await clearBiodiversityCache();
    setMessage(t('Datos de biodiversidad borrados de este navegador.'));
    refresh();
  };

  if (!info) return null;
  return (
    <details className="eco-storage" onToggle={event => { if (event.currentTarget.open) refresh(); }}>
      <summary>{t('Datos guardados en este navegador')}</summary>
      <p>
        {t('{entries} respuestas guardadas', { entries: n(info.entries) })}
        {info.usage !== null && info.quota !== null && ` · ${t('{used} MB usados por este sitio de {quota} MB disponibles', { used: mb(info.usage), quota: mb(info.quota) })}`}
        {info.persisted === true && ` · ${t('conservación garantizada')}`}
      </p>
      <p>{t('Lo guardado se reutiliza en las siguientes visitas y sin conexión; cada dato muestra su fecha. Los datos caducados se vuelven a pedir y, si la fuente no responde, se muestra la copia guardada indicándolo.')}</p>
      <div className="eco-storage-actions">
        {info.persisted !== true && <button type="button" className="secondary-button" onClick={keep}>{t('Pedir al navegador que conserve los datos')}</button>}
        <button type="button" className="secondary-button" onClick={clear}>{t('Borrar datos de biodiversidad')}</button>
      </div>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
