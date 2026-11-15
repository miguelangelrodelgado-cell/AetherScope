import React from 'react';
import HelpButton from '../help/HelpButton.jsx';

/** A key figure: label, value with unit, and what the number means. */
export default function Stat({ label, value, unit, note, tone, help }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <dt>{label}{help && <HelpButton topic={help.topic} context={help.context} />}</dt>
      <dd>
        <strong>{value}</strong>{unit && value !== '—' && <span className="stat-unit">{unit}</span>}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}
