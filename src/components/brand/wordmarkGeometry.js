// Geometry of the AETHERSCOPE wordmark. Letters are drawn as monoline strokes on a
// 100-unit cap height so the alert (first A, of AETHER) and the planet (O, of
// SCOPE) share the exact stroke weight and metrics of the typography instead of
// being icons placed beside it.

export const CAP = 100;
export const STROKE = 11;
const H = STROKE / 2;
const LETTER_GAP = 19;

function arcPoint(cx, cy, r, degrees) {
  const a = (degrees * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
}
const f = n => Number(n.toFixed(2));

// Bowl shared by P and R: from the stem at the top to `bottom`, right edge at `right`.
function bowl(right, bottom) {
  const r = (bottom - H) / 2;
  const x = right - H - r;
  return { d: `M${H} ${CAP} V${H} H${f(x)} A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(bottom - H)} H${H}`, joinX: x, bottomY: bottom - H };
}

const glyphs = {
  E: () => ({ width: 70, d: `M70 ${H} H${H} V${CAP - H} H70 M${H} 50 H60` }),
  T: () => ({ width: 82, d: `M0 ${H} H82 M41 ${H} V${CAP}` }),
  H: () => ({ width: 80, d: `M${H} 0 V${CAP} M${80 - H} 0 V${CAP} M${H} 50 H${80 - H}` }),
  R: () => {
    const b = bowl(72, 58);
    // The leg starts where the bowl closes and ends cut flat at the baseline.
    return { width: 78, d: `${b.d} M${f(b.joinX - 2)} ${f(b.bottomY)} L${78 - H} ${CAP + H}` };
  },
  P: () => ({ width: 72, d: bowl(72, 58).d }),
  // Geometric S: two stacked circular arcs of equal radius.
  S: () => {
    const r = (CAP - STROKE) / 4;
    const cx = r + H;
    const [sx, sy] = arcPoint(cx, H + r, r, 24);
    const [ex, ey] = arcPoint(cx, CAP - H - r, r, 204);
    return { width: f(2 * cx), d: `M${f(sx)} ${f(sy)} A${f(r)} ${f(r)} 0 1 0 ${f(cx)} 50 A${f(r)} ${f(r)} 0 1 1 ${f(ex)} ${f(ey)}` };
  },
  C: () => {
    const r = 50 - H;
    const [sx, sy] = arcPoint(50, 50, r, 44);
    const [ex, ey] = arcPoint(50, 50, r, -44);
    return { width: 92, d: `M${f(sx)} ${f(sy)} A${r} ${r} 0 1 0 ${f(ex)} ${f(ey)}` };
  }
};

// Special glyphs reserve space; the component draws them.
const PLANET_WIDTH = 108;  // slightly wider than cap height: optical overshoot
const ALERT_WIDTH = 104;

// A E T H E R S C O P E: the first A is the alert, the O is the planet.
export const SEQUENCE = ['ALERT', 'E', 'T', 'H', 'E', 'R', 'S', 'C', 'PLANET', 'P', 'E'];

export function layoutWordmark(sequence = SEQUENCE) {
  let x = 0;
  const items = [];
  sequence.forEach((key, index) => {
    if (index > 0) x += LETTER_GAP;
    if (key === 'PLANET') {
      items.push({ type: 'planet', x, width: PLANET_WIDTH, cx: x + PLANET_WIDTH / 2, cy: 50, r: PLANET_WIDTH / 2 - H });
      x += PLANET_WIDTH;
    } else if (key === 'ALERT') {
      items.push({ type: 'alert', x, width: ALERT_WIDTH });
      x += ALERT_WIDTH;
    } else {
      const glyph = glyphs[key]();
      items.push({ type: 'letter', key, x, width: glyph.width, d: glyph.d });
      x += glyph.width;
    }
  });
  return { items, width: x };
}

// Alert glyph: the A drawn as a warning triangle with rounded apex; the
// exclamation mark takes the place of the crossbar.
export function alertPaths(width = ALERT_WIDTH) {
  const mid = width / 2;
  return {
    legs: `M${H} ${CAP - H} L${mid} ${H + 2} L${width - H} ${CAP - H} Z`,
    bar: { x1: mid, y1: 38, x2: mid, y2: 66 },
    dot: { cx: mid, cy: 80, r: STROKE / 2 + 0.5 }
  };
}
