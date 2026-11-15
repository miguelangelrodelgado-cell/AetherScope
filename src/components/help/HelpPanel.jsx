import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { getHelpEntry, getHelpUi } from '../../content/help/index.js';
import { useI18n } from '../../i18n/index.jsx';

const PANEL_WIDTH = 360;
const GAP = 8;

/** Non-modal explanation panel: a popover on desktop, a bottom sheet on phones. */
export default function HelpPanel({ topic, context, anchor, history, onClose, onNavigate, onBack }) {
  const { locale } = useI18n();
  const ui = getHelpUi(locale);
  const entry = getHelpEntry(topic, context, locale);
  const panelRef = useRef(null);
  const [position, setPosition] = useState(null);
  const sheet = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 600px)').matches;

  // Place the popover next to its trigger, inside the viewport.
  useLayoutEffect(() => {
    if (sheet || !panelRef.current) { setPosition(null); return; }
    const height = panelRef.current.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(GAP, Math.min((anchor?.left ?? vw / 2 - PANEL_WIDTH / 2) - 12, vw - PANEL_WIDTH - GAP));
    let top = anchor ? anchor.bottom + GAP : vh / 2 - height / 2;
    if (anchor && top + height > vh - GAP) top = Math.max(GAP, anchor.top - GAP - height);
    setPosition({ left, top: Math.max(GAP, Math.min(top, vh - height - GAP)) });
  }, [topic, anchor, sheet]);

  useEffect(() => { panelRef.current?.focus({ preventScroll: true }); }, [topic]);

  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } };
    const onPointer = event => {
      if (panelRef.current && !panelRef.current.contains(event.target) && !event.target.closest?.('.help-trigger')) onClose();
    };
    // A popover anchored to a trigger would drift if the page scrolls.
    const onScroll = event => { if (!sheet && !panelRef.current?.contains(event.target)) onClose(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose, sheet]);

  const science = entry?.science;
  const scienceRows = science ? [['units', science.units], ['method', science.method], ['source', science.source], ['limitations', science.limitations]].filter(([, value]) => value) : [];

  return createPortal(
    <div
      ref={panelRef}
      className={`help-panel ${sheet ? 'help-panel-sheet' : 'help-panel-popover'}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="help-panel-title"
      tabIndex={-1}
      style={sheet ? undefined : { left: position?.left ?? -9999, top: position?.top ?? 0, width: PANEL_WIDTH }}
    >
      <header className="help-panel-head">
        {history.length > 0 && <button type="button" className="icon-button" onClick={onBack} aria-label={ui.back}><ArrowLeft size={16} /></button>}
        <h2 id="help-panel-title">{entry?.title ?? ui.trigger}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label={ui.close}><X size={16} /></button>
      </header>
      {!entry ? <p className="help-text">{ui.missing}</p> : (
        <div className="help-body">
          <section>
            <h3>{ui.simple}</h3>
            <p className="help-text">{entry.simple}</p>
          </section>
          {entry.example && (
            <section>
              <h3>{ui.example}</h3>
              <p className="help-text">{entry.example}</p>
            </section>
          )}
          {entry.interpretation && (
            <section className="help-interpretation">
              <h3>{ui.interpretation}</h3>
              <p className="help-text">{entry.interpretation}</p>
            </section>
          )}
          {scienceRows.length > 0 && (
            <details className="help-science">
              <summary>{ui.science}</summary>
              <dl>
                {scienceRows.map(([key, value]) => <div key={key}><dt>{ui[key]}</dt><dd>{value}</dd></div>)}
              </dl>
            </details>
          )}
          {entry.related?.length > 0 && (
            <nav className="help-related" aria-label={ui.related}>
              <h3>{ui.related}</h3>
              <ul>
                {entry.related.map(id => {
                  const related = getHelpEntry(id, {}, locale);
                  return related ? <li key={id}><button type="button" onClick={() => onNavigate(id)}>{related.title}</button></li> : null;
                })}
              </ul>
            </nav>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
