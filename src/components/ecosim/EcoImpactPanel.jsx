import React, { Suspense, lazy, useState } from 'react';
import { Leaf } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import StatusMessage from '../ui/StatusMessage.jsx';

// The body (engine, species list, photos) is loaded only when the panel is
// opened, so Simulación keeps its weight and speed on phones.
const EcoImpactBody = lazy(() => import('./EcoImpactBody.jsx'));

/**
 * «Impacto ecológico» (0.25): possible effects of the simulated scenario on
 * the species documented around the chosen point. Reuses the biodiversity
 * library (GBIF, iNaturalist, SiB Colombia via GBIF) and the ecological
 * engine of the lab; it never creates a second species base.
 *   location  selected place ({ latitude, longitude, name, countryCode? })
 *   change    local change { dT, dP, dRH, mode, notes } or null
 *   scenario  short text describing the simulator settings (for the sheet)
 */
export default function EcoImpactPanel({ location, change, scenario, missingChange = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <section className="eco-impact" aria-labelledby="eco-impact-title">
      <div className="eco-impact-head">
        <Leaf size={16} aria-hidden="true" />
        <h3 id="eco-impact-title">{t('Impacto ecológico')}</h3>
      </div>
      <p className="fine-print">{t('Explora cómo cambiarían las condiciones de este escenario para las especies documentadas cerca del punto elegido, con la evidencia disponible para cada una.')}</p>
      {!open ? (
        <button type="button" className="secondary-button" onClick={() => setOpen(true)} disabled={!location}>
          {location ? t('Explorar especies de la zona') : t('Elige un punto para explorar especies')}
        </button>
      ) : (
        <Suspense fallback={<StatusMessage>{t('Cargando el panel…')}</StatusMessage>}>
          <EcoImpactBody location={location} change={change} scenario={scenario} missingChange={missingChange} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </section>
  );
}
