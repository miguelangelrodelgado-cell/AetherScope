import React, { useId } from 'react';
import { CAP, STROKE, layoutWordmark, alertPaths } from './wordmarkGeometry.js';
import PlanetGlyph from './PlanetGlyph.jsx';

const LAYOUT = layoutWordmark();
const PAD = 8;

/**
 * AETHERSCOPE wordmark. `size` is the rendered cap height in px.
 * `animated` enables the one-time outline draw of the planet and its slow
 * graticule rotation (disabled automatically with prefers-reduced-motion).
 */
export default function Wordmark({ size = 64, animated = false, title = 'AetherScope', className = '' }) {
  const clipId = useId().replace(/:/g, '');
  const viewHeight = CAP + PAD * 2;
  const viewWidth = LAYOUT.width + PAD * 2;
  const alert = alertPaths();

  return (
    <svg
      className={`wordmark ${animated ? 'wordmark-animated' : ''} ${className}`}
      viewBox={`${-PAD} ${-PAD} ${viewWidth} ${viewHeight}`}
      height={size * viewHeight / CAP}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        {/* Flattens miter tips (M, E corners) exactly at cap height and baseline. */}
        <clipPath id={`cap-${clipId}`}><rect x={-PAD} y="0" width={viewWidth} height={CAP} /></clipPath>
      </defs>
      <g clipPath={`url(#cap-${clipId})`} fill="none" stroke="var(--wm-letter, #fff)" strokeWidth={STROKE} strokeLinejoin="miter" strokeMiterlimit="10">
        {LAYOUT.items.filter(item => item.type === 'letter').map((item, index) => (
          <path key={index} d={item.d} transform={`translate(${item.x} 0)`} />
        ))}
      </g>
      {LAYOUT.items.map((item, index) => {
        if (item.type === 'planet') {
          return <PlanetGlyph key={index} cx={item.cx} cy={item.cy} r={item.r} stroke={STROKE} animated={animated} />;
        }
        if (item.type === 'alert') {
          return (
            <g key={index} transform={`translate(${item.x} 0)`} className="wordmark-alert">
              <path d={alert.legs} fill="none" stroke="var(--wm-letter, #fff)" strokeWidth={STROKE} strokeLinejoin="round" />
              <line {...alert.bar} stroke="var(--wm-alert, #ffb020)" strokeWidth={STROKE - 1} strokeLinecap="round" />
              <circle {...alert.dot} fill="var(--wm-alert, #ffb020)" />
            </g>
          );
        }
        return null;
      })}
    </svg>
  );
}
