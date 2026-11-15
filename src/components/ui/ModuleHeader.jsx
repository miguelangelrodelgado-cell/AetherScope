import React from 'react';

/** Header of a data module: title, one-line purpose and the source badge. */
export default function ModuleHeader({ id, title, description, source, kind }) {
  return (
    <header className="module-header">
      <div>
        <h2 id={id}>{title}</h2>
        <p>{description}</p>
      </div>
      <span className={`source-badge source-${kind}`}>{source}</span>
    </header>
  );
}
