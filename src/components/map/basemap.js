// Shared OpenStreetMap raster basemap for every MapLibre view (regional map
// and world map), so the cartographic service is defined only once.
// "dark" only changes how MapLibre paints the pixels (inverted luminance,
// hue restored); it does not change the tiles, the provider or the attribution.
export const BASEMAP_PAINT = {
  dark: { 'raster-brightness-min': 0.86, 'raster-brightness-max': 0.04, 'raster-hue-rotate': 180, 'raster-saturation': -0.35, 'raster-contrast': 0.08 },
  original: { 'raster-brightness-min': 0, 'raster-brightness-max': 1, 'raster-hue-rotate': 0, 'raster-saturation': 0, 'raster-contrast': 0 }
};

export const OSM_STYLE = {
  version: 8,
  sources: {
    openstreetmap: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
    }
  },
  layers: [{ id: 'osm-raster', type: 'raster', source: 'openstreetmap', paint: BASEMAP_PAINT.dark }]
};

export function osmStyle(basemap = 'dark') {
  return { ...OSM_STYLE, layers: [{ ...OSM_STYLE.layers[0], paint: BASEMAP_PAINT[basemap] ?? BASEMAP_PAINT.dark }] };
}

export function applyBasemap(map, basemap) {
  if (!map.getLayer('osm-raster')) return;
  Object.entries(BASEMAP_PAINT[basemap] ?? BASEMAP_PAINT.dark)
    .forEach(([property, value]) => map.setPaintProperty('osm-raster', property, value));
}

// Camera equivalence between the 3D globe (altitude in globe radii) and the
// 2D map (zoom). At altitude 2.5 the globe shows the whole planet, which is
// about the zoom at which the world fits the width of the view.
// The fit uses the width, or 1.7 × the height in wide, short views, so the
// inhabited latitudes stay visible.
const GLOBE_FULL_ALTITUDE = 2.5;
export const MIN_MAP_ZOOM = -1;
const fitZoom = (width, height = width) => Math.log2(Math.max(Math.min(width, height * 1.7), 200) / 512);
export const altitudeToZoom = (altitude, width, height) =>
  Math.max(MIN_MAP_ZOOM, Math.min(18, fitZoom(width, height) + 1.5 * Math.log2(GLOBE_FULL_ALTITUDE / Math.max(altitude, 0.05))));
export const zoomToAltitude = (zoom, width, height) =>
  Math.max(0.1, Math.min(4, GLOBE_FULL_ALTITUDE / 2 ** ((zoom - fitZoom(width, height)) / 1.5)));
// Web Mercator cannot draw latitudes beyond this value.
export const MERCATOR_MAX_LAT = 85.0511;
