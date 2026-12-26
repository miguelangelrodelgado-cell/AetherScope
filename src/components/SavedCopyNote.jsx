import React from 'react';
import StatusMessage from './ui/StatusMessage.jsx';
import { useI18n } from '../i18n/index.jsx';

/** Says when a series comes from this browser, and warns when it could not be updated. */
export default function SavedCopyNote({ copy, source, onRetry }) {
  const { t, intl } = useI18n();
  if (!copy?.fromBrowser) return null;
  const date = new Date(copy.storedAt).toLocaleString(intl, { dateStyle: 'medium', timeStyle: 'short' });
  if (!copy.stale) return <p className="fine-print">{t('Copia guardada en este navegador (descargada el {date}).', { date })}</p>;
  return (
    <StatusMessage kind="warning" action={<button type="button" className="text-button" onClick={onRetry}>{t('Reintentar')}</button>}>
      {t('No se pudo actualizar desde {source}. Se muestra la copia guardada en este navegador (descargada el {date}).', { source, date })}
    </StatusMessage>
  );
}
