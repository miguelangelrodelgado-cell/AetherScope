import React from 'react';
import PlanetGlyph from './PlanetGlyph.jsx';

/** Standalone planet symbol (favicon, compact headers). */
export default function PlanetMark({ size = 28, title = 'AetherScope', animated = false }) {
  return (
    <svg className="planet-mark" viewBox="-2 -2 104 104" width={size} height={size} role="img" aria-label={title}>
      <title>{title}</title>
      <PlanetGlyph cx={50} cy={50} r={44} stroke={11} animated={animated} />
    </svg>
  );
}
