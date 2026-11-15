import React from 'react';
import { Sprout } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

/** Reserved section for future agricultural tools. Intentionally empty. */
export default function AgricultureSection() {
  const { t } = useI18n();
  return (
    <div className="viewport-block">
    <aside className="side-panel side-panel-center" aria-label={t('Agricultura')}>
      <Sprout size={28} aria-hidden="true" className="panel-icon" />
      <h2>{t('Agricultura')}</h2>
      <p className="panel-lede">{t('Sección en preparación.')}</p>
    </aside>
    </div>
  );
}
