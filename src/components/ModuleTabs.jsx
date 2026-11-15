import React, { useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';

/**
 * Accessible tabs. A panel is mounted the first time it is opened and then kept
 * mounted (hidden), so leaving a tab never cancels or repeats a running query.
 */
export default function ModuleTabs({ tabs, initial, onChange }) {
  const [active, setActive] = useState(initial ?? tabs[0].id);
  const [visited, setVisited] = useState(() => new Set([initial ?? tabs[0].id]));
  const refs = useRef({});
  const { t } = useI18n();

  function open(id) {
    setActive(id);
    onChange?.(id);
    setVisited(current => (current.has(id) ? current : new Set([...current, id])));
  }

  function onKeyDown(event, index) {
    const keys = { ArrowRight: 1, ArrowLeft: -1 };
    if (!(event.key in keys) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + keys[event.key] + tabs.length) % tabs.length;
    open(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  }

  return (
    <div className="module-tabs">
      <div className="tablist" role="tablist" aria-label={t('Módulos de datos')}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={node => { refs.current[tab.id] = node; }}
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => open(tab.id)}
            onKeyDown={event => onKeyDown(event, index)}
            className="tab"
          >
            <span>{tab.label}</span>
            <small>{tab.source}</small>
          </button>
        ))}
      </div>
      {tabs.map(tab => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={active !== tab.id} className="tabpanel">
          {visited.has(tab.id) && tab.render()}
        </div>
      ))}
    </div>
  );
}
