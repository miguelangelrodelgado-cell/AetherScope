// Visual settings of the thermal layer, shared by the 3D globe and the 2D map
// so both look alike. Presentation only: values and colours of the scale come
// from src/science/thermalField.js and are not changed here.
export const THERMAL_STYLE = {
  // Fill opacity per state. 'on': the layer is the main content, but the
  // planet texture / map must stay readable underneath. 'both': the layer
  // goes to the background behind the risk symbols.
  opacity: { on: 0.42, both: 0.26 },
  // Thin, faint cell edges so the cells read as separate samples instead of
  // one solid coloured surface.
  stroke: 'rgba(6, 14, 18, 0.28)',
  // Height above the globe surface (fraction of the radius) and angular step
  // (degrees) used to bend each cell along the sphere: fine enough that the
  // cell never dips into the globe (no triangular artefacts).
  altitude: 0.005,
  curvatureResolution: 1.5
};
