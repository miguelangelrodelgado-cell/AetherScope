// Geometry of the thermal cells on the 3D globe (pure functions, no Three.js
// objects, so they can be tested without WebGL). Used by thermalMesh.js.
import { THERMAL_STYLE } from './predictions/thermalStyle.js';

const THERMAL_ALTITUDE = THERMAL_STYLE.altitude;

/** CSS rgb()/rgba() colour → linear RGB 0–1 (vertex colours are linear in three.js). */
export function linearRgb(css) {
  const [r, g, b] = (css.match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map(Number);
  const lin = c => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return { r: lin(r), g: lin(g), b: lin(b) };
}

const RAD = Math.PI / 180;

/** Same spherical convention as globe.gl (polar2Cartesian). */
export function toCartesian(lat, lng, radius, altitude = 0) {
  const phi = (90 - lat) * RAD;
  const theta = (90 - lng) * RAD;
  const r = radius * (1 + altitude);
  return [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)];
}

const boundsCache = new WeakMap();
function bounds(geometry) {
  const cached = boundsCache.get(geometry);
  if (cached) return cached;
  const ring = geometry.coordinates[0];
  const lons = ring.map(([lon]) => lon);
  const lats = ring.map(([, lat]) => lat);
  const box = { w: Math.min(...lons), e: Math.max(...lons), s: Math.min(...lats), n: Math.max(...lats) };
  boundsCache.set(geometry, box);
  return box;
}

/**
 * Positions, colours, triangle indices and edge lines for all cells. Each
 * cell is a grid of (nx + 1) × (ny + 1) vertices shared by its triangles
 * (indexed geometry); cells do not share vertices, so each keeps one colour.
 * @param {Array<{geometry, color}>} cells  cells of buildThermalCells (opaque colours)
 * @param {{radius:number, step:number, altitude?:number}} options
 */
export function buildThermalBuffers(cells, { radius, step, altitude = THERMAL_ALTITUDE, toPoint = toCartesian }) {
  const positions = [];
  const colors = [];
  const indices = [];
  const edges = [];
  for (const cell of cells) {
    const { w, e, s, n } = bounds(cell.geometry);
    const nx = Math.max(1, Math.ceil((e - w) / step));
    const ny = Math.max(1, Math.ceil((n - s) / step));
    const color = linearRgb(cell.color);
    const base = positions.length / 3;
    const grid = [];
    for (let j = 0; j <= ny; j += 1) {
      const lat = s + ((n - s) * j) / ny;
      const row = [];
      for (let i = 0; i <= nx; i += 1) {
        const point = toPoint(lat, w + ((e - w) * i) / nx, radius, altitude);
        positions.push(point[0], point[1], point[2]);
        colors.push(color.r, color.g, color.b);
        row.push(point);
      }
      grid.push(row);
    }
    const at = (i, j) => base + j * (nx + 1) + i;
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
      }
    }
    // Outline following the curvature of the cell.
    const ring = [
      ...grid[0],
      ...grid.slice(1).map(row => row[nx]),
      ...[...grid[ny]].reverse().slice(1),
      ...grid.slice(0, ny).reverse().map(row => row[0])
    ];
    for (let k = 0; k < ring.length - 1; k += 1) edges.push(...ring[k], ...ring[k + 1]);
  }
  const vertexCount = positions.length / 3;
  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    indices: vertexCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    edges: new Float32Array(edges)
  };
}

/**
 * Vertex colours only, in the same order as buildThermalBuffers, for cells
 * whose geometry did not change (same boxes, new values).
 */
export function buildThermalColors(cells, { step }) {
  const colors = [];
  for (const cell of cells) {
    const { w, e, s, n } = bounds(cell.geometry);
    const count = (Math.max(1, Math.ceil((e - w) / step)) + 1) * (Math.max(1, Math.ceil((n - s) / step)) + 1);
    const color = linearRgb(cell.color);
    for (let k = 0; k < count; k += 1) colors.push(color.r, color.g, color.b);
  }
  return new Float32Array(colors);
}

/** Thermal cell under some coordinates (for the tooltip), or null. */
export function cellAt(cells, lat, lng) {
  for (const cell of cells) {
    const { w, e, s, n } = bounds(cell.geometry);
    if (lat >= s && lat <= n && lng >= w && lng <= e) return cell;
  }
  return null;
}
