import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';

const FIRST = 1950;
const LAST = 2100;
const HIST_END = 2014;
const CONTEXT_START = 1900;

/**
 * Horizontal year selector for 1950–2100. Dragging (mouse or touch) updates the
 * displayed year immediately; the year is committed for data loading once the
 * user pauses, so a drag does not fire one NASA request per year.
 * 1900–1949 is drawn as context without data and cannot be selected.
 */
export default function YearScroller({ year, onCommit, scenarioLabel, scenarioColor, status, eraHelp }) {
  const [draft, setDraft] = useState(year);
  const { t } = useI18n();
  const timer = useRef(null);
  useEffect(() => setDraft(year), [year]);

  function update(value, immediate = false) {
    const next = Math.max(FIRST, Math.min(LAST, Math.round(value)));
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onCommit(next), immediate ? 0 : 450);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const historical = draft <= HIST_END;
  const span = LAST - CONTEXT_START;
  const pct = value => ((value - CONTEXT_START) / span) * 100;
  const decades = Array.from({ length: 21 }, (_, index) => CONTEXT_START + index * 10);

  return (
    <div className="year-scroller" style={{ '--scenario': scenarioColor }}>
      <div className="year-head">
        <button type="button" className="icon-round" onClick={() => update(draft - 1, true)} disabled={draft <= FIRST} aria-label={t('Año anterior')}><ChevronLeft size={18} /></button>
        <div className="year-display" aria-live="polite">
          <strong>{draft}</strong>
          <span className={historical ? 'era-chip era-chip-hist' : 'era-chip era-chip-ssp'}>{historical ? t('Simulación histórica') : t('Proyección {scenario}', { scenario: scenarioLabel })}</span>
          {eraHelp?.(draft)}
        </div>
        <button type="button" className="icon-round" onClick={() => update(draft + 1, true)} disabled={draft >= LAST} aria-label={t('Año siguiente')}><ChevronRight size={18} /></button>
        <span className="year-status">{status}</span>
      </div>
      <div className="year-track-wrap">
        <div className="year-track" aria-hidden="true">
          <span className="track-none" style={{ left: 0, width: `${pct(FIRST)}%` }}>{t('Sin datos NEX')}</span>
          <span className="track-hist" style={{ left: `${pct(FIRST)}%`, width: `${pct(HIST_END + 1) - pct(FIRST)}%` }} />
          <span className="track-ssp" style={{ left: `${pct(HIST_END + 1)}%`, width: `${100 - pct(HIST_END + 1)}%` }} />
        </div>
        <input
          type="range"
          className="year-range"
          min={CONTEXT_START}
          max={LAST}
          step={1}
          value={draft}
          aria-label={t('Año de la proyección')}
          aria-valuetext={`${draft}, ${historical ? t('simulación histórica') : t('proyección {scenario}', { scenario: scenarioLabel })}`}
          onChange={event => update(Number(event.target.value) < FIRST ? FIRST : Number(event.target.value))}
        />
        <div className="year-ticks" aria-hidden="true">
          {decades.map(value => <span key={value} style={{ left: `${pct(value)}%` }} className={value % 50 === 0 ? 'is-major' : ''}>{value % 50 === 0 ? value : ''}</span>)}
        </div>
      </div>
    </div>
  );
}
