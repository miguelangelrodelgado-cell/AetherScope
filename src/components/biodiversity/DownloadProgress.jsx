import React from 'react';
import { useI18n } from '../../i18n/index.jsx';

/**
 * Real counters of a download task (services/downloadJob.js): requested,
 * received (and how many from this browser), stored, failed and pending.
 * No percentages are estimated. Hidden once a task finished without errors.
 */
export default function DownloadProgress({ progress, photos = null, photoIndex = null }) {
  const { t, intl } = useI18n();
  const n = value => new Intl.NumberFormat(intl).format(value);
  const lines = [];
  if (progress && (progress.state === 'running' || progress.failed > 0)) {
    lines.push(t('Datos: {requested} solicitados · {received} recibidos ({cached} de este navegador) · {stored} guardados · {pending} pendientes · {failed} con error', {
      requested: n(progress.requested), received: n(progress.received), cached: n(progress.fromCache), stored: n(progress.stored), pending: n(progress.pending), failed: n(progress.failed)
    }));
  }
  if (photoIndex?.status === 'loading') lines.push(t('Fotos: buscando las fotografías registradas en la zona…'));
  if (photos && (photos.state === 'running' || photos.failed > 0)) {
    lines.push(t('Fotos: {received} de {requested} resueltas · {pending} pendientes · {failed} con error', {
      received: n(photos.received), requested: n(photos.requested), pending: n(photos.pending), failed: n(photos.failed)
    }));
  }
  if (!lines.length) return null;
  return (
    <div className="eco-progress fine-print" role="status" aria-live="polite">
      {lines.map(line => <p key={line}>{line}</p>)}
    </div>
  );
}
