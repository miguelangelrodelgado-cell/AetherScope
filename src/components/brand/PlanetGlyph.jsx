import React, { useId } from 'react';

/**
 * The planet that replaces the O of SCOPE. Bright green outline (the hand-drawn
 * circle of the original sketch), with a faint graticule: three latitude lines
 * and meridians whose apparent width cycles to suggest a slow rotation.
 */
export default function PlanetGlyph({ cx = 50, cy = 50, r = 44, stroke = 11, animated = false, marker = true }) {
  const id = useId().replace(/:/g, '');
  const inner = r - stroke / 2;
  const circumference = 2 * Math.PI * r;
  const latitudes = [-0.5, 0, 0.5].map(k => cy - k * inner);
  const meridianPhases = [0, 1 / 3, 2 / 3];
  const period = 24; // seconds: one "day"
  const rotate = animated && !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  return (
    <g className="planet-glyph">
      <defs>
        <clipPath id={`globe-${id}`}><circle cx={cx} cy={cy} r={inner - 1} /></clipPath>
      </defs>
      <g clipPath={`url(#globe-${id})`} stroke="var(--wm-planet, #2be38a)" fill="none" strokeWidth="1.6" opacity="0.5">
        {latitudes.map((y, index) => {
          const half = Math.sqrt(Math.max(0, inner * inner - (y - cy) ** 2));
          return <line key={index} x1={cx - half} x2={cx + half} y1={y} y2={y} strokeDasharray={index === 1 ? undefined : '2 3'} />;
        })}
        <line x1={cx} x2={cx} y1={cy - inner} y2={cy + inner} />
        {meridianPhases.map((phase, index) => (
          <ellipse key={index} cx={cx} cy={cy} rx={inner * Math.abs(Math.sin((phase + 0.17) * Math.PI))} ry={inner}>
            {rotate && (
              <animate
                className="planet-rotation"
                attributeName="rx"
                values={`0;${inner};0`}
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.37 0 0.63 1;0.37 0 0.63 1"
                dur={`${period}s`}
                begin={`${-phase * period}s`}
                repeatCount="indefinite"
              />
            )}
          </ellipse>
        ))}
      </g>
      <circle
        className="planet-outline"
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="var(--wm-planet, #2be38a)"
        strokeWidth={stroke}
        // Start at the upper right and sweep counter-clockwise, like the sketch.
        transform={`rotate(-40 ${cx} ${cy}) scale(1 -1) translate(0 ${-2 * cy})`}
        style={{ '--planet-length': circumference }}
        strokeDasharray={animated ? circumference : undefined}
      />
      {marker && (
        <g className="planet-marker">
          <circle cx={cx - inner * 0.28} cy={cy + inner * 0.18} r="3.6" fill="var(--wm-planet, #2be38a)" />
          {rotate && <circle className="planet-marker-ring" cx={cx - inner * 0.28} cy={cy + inner * 0.18} r="3.6" fill="none" stroke="var(--wm-planet, #2be38a)" strokeWidth="1.4" />}
        </g>
      )}
    </g>
  );
}
