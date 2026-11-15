import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial } from 'three';
import { THERMAL_STYLE } from './predictions/thermalStyle.js';
import { buildThermalBuffers, buildThermalColors } from './thermalGeometry.js';

export { cellAt } from './thermalGeometry.js';

// The thermal cells of the 3D globe as ONE mesh (plus one set of edge lines)
// instead of one mesh, material and outline per cell.
//
//   before: ~2 × N draw calls (N = 160–650 cells), N materials, and the
//           library rebuilt every cell geometry whenever the polygon data or
//           a callback prop changed;
//   now:    2 draw calls, 2 materials. The geometry is built once per data
//           set; switching On / Both only changes the material opacity.
//
// Each cell keeps its own vertices and a single colour (no blending between
// cells), so the drawing still corresponds one-to-one to the sampled values.
// The mesh does not take pointer events: clicks reach the globe (the place is
// selected exactly as before) and the tooltip is looked up from the clicked
// coordinates (see cellAt in thermalGeometry.js).

/** Three.js object for the thermal layer. Dispose with disposeThermalObject. */
export function createThermalObject(cells, { radius, step, opacity }) {
  const { positions, colors, indices, edges } = buildThermalBuffers(cells, { radius, step });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,       // never hides markers or other cells
    side: DoubleSide,
    polygonOffset: true,     // no depth fighting with the globe surface
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const mesh = new Mesh(geometry, material);
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute('position', new Float32BufferAttribute(edges, 3));
  lineGeometry.computeBoundingSphere();
  const strokeAlpha = Number(THERMAL_STYLE.stroke.match(/,\s*([\d.]+)\)$/)?.[1] ?? 0.25);
  const lineMaterial = new LineBasicMaterial({ color: new Color().setStyle(THERMAL_STYLE.stroke.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)')), transparent: true, opacity: strokeAlpha, depthWrite: false });
  const lines = new LineSegments(lineGeometry, lineMaterial);
  // No pointer events on the layer itself (see header).
  mesh.raycast = () => {};
  lines.raycast = () => {};
  const group = new Group();
  group.add(mesh, lines);
  group.userData.thermal = { mesh, lines, vertices: positions.length / 3 };
  return group;
}

/**
 * New values on the same cells: only the colour buffer is rewritten (no new
 * geometry). Returns false when the cell layout differs (caller rebuilds).
 */
export function updateThermalColors(object, cells, step) {
  const mesh = object?.userData?.thermal?.mesh;
  const attribute = mesh?.geometry?.attributes?.color;
  if (!attribute) return false;
  const colors = buildThermalColors(cells, { step });
  if (colors.length !== attribute.array.length) return false;
  attribute.array.set(colors);
  attribute.needsUpdate = true;
  return true;
}

export function setThermalOpacity(object, opacity) {
  const mesh = object?.userData?.thermal?.mesh;
  if (mesh && mesh.material.opacity !== opacity) mesh.material.opacity = opacity;
}

export function disposeThermalObject(object) {
  const parts = object?.userData?.thermal;
  if (!parts) return;
  for (const part of [parts.mesh, parts.lines]) {
    part.geometry.dispose();
    part.material.dispose();
  }
  object.userData.thermal = null;
}

