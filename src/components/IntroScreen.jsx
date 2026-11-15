import React, { useEffect, useRef } from 'react';
import Wordmark from './brand/Wordmark.jsx';
import { useI18n } from '../i18n/index.jsx';
import LanguageSwitch from './LanguageSwitch.jsx';

/**
 * Opening composition: the name on one side, the real 3D globe (rendered by
 * the persistent globe layer) near the opposite edge. "Comenzar" hands over to
 * App, which moves the globe to the centre and reveals the navigation.
 */
export default function IntroScreen({ leaving, onStart }) {
  const { t } = useI18n();
  const buttonRef = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => buttonRef.current?.focus({ preventScroll: true }), 900);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`intro ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="intro-title">
      <div className="intro-copy">
        <h1 id="intro-title" className="intro-wordmark"><Wordmark size={96} animated title="AetherScope" /></h1>
        <p className="intro-tagline">Observing Earth's Climate</p>
        <p className="intro-lede">{t('Observación, proyecciones y experimentos climáticos a escala planetaria.')}</p>
        <button ref={buttonRef} type="button" className="intro-start" onClick={onStart} disabled={leaving}>{t('Comenzar')}</button>
      </div>
      <p className="intro-sources">{t('Datos de NASA POWER, NASA NEX-GDDP-CMIP6 y Open-Meteo. Cartografía de OpenStreetMap.')}</p>
      <div className="intro-language"><LanguageSwitch /></div>
    </div>
  );
}
