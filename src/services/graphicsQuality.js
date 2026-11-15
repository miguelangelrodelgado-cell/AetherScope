// Graphics quality levels. They change only how the planet is drawn (pixel
// density, secondary effects, smoothness of curved surfaces), never which or
// how many scientific data are shown.

export const QUALITY_LEVELS = ['high', 'balanced', 'light'];
export const QUALITY_PREFERENCES = ['auto', ...QUALITY_LEVELS];

export const QUALITY_PRESETS = {
  high: {
    maxPixelRatio: 2,
    bumpMap: true,          // relief shading of the globe texture
    atmosphere: true,
    pointResolution: 12,    // sides of each value cylinder
    thermalStep: 1.5,       // degrees between vertices of a thermal cell (curvature)
    blinking: true,         // blinking of critical alerts
    antialias: true
  },
  balanced: {
    maxPixelRatio: 1.5,
    bumpMap: false,
    atmosphere: true,
    pointResolution: 8,
    thermalStep: 2.5,
    blinking: true,
    antialias: true
  },
  light: {
    maxPixelRatio: 1,
    bumpMap: false,
    atmosphere: false,
    pointResolution: 6,
    thermalStep: 5,
    blinking: false,
    antialias: false
  }
};

const STORAGE_KEY = 'geoclimate:graphics-quality';
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;

/** Name of the WebGL renderer, when the browser exposes it. */
function webglRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { webgl: false, renderer: '' };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { webgl: true, renderer: String(renderer || '') };
  } catch {
    return { webgl: false, renderer: '' };
  }
}

/**
 * Level chosen from what the device reports. Conservative: unknown values do
 * not lower the level, a software renderer or few resources do.
 */
export function detectQuality(env = {}) {
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : {});
  const win = env.window ?? (typeof window !== 'undefined' ? window : {});
  const { webgl, renderer } = env.gpu ?? (typeof document !== 'undefined' ? webglRenderer() : { webgl: true, renderer: '' });
  const memory = Number(nav.deviceMemory) || null;       // GB (Chromium only)
  const cores = Number(nav.hardwareConcurrency) || null;
  const coarse = Boolean(win.matchMedia?.('(pointer: coarse)')?.matches);
  const small = Math.min(win.screen?.width ?? 1920, win.screen?.height ?? 1080) < 600;
  const phone = coarse && small;
  const reasons = [];
  let level = 'high';
  if (!webgl || SOFTWARE_RENDERER.test(renderer)) { level = 'light'; reasons.push('software'); }
  else if ((memory && memory <= 2) || (cores && cores <= 2)) { level = 'light'; reasons.push('few-resources'); }
  else if (phone && ((memory && memory <= 4) || (cores && cores <= 4))) { level = 'light'; reasons.push('modest-phone'); }
  else if (phone) { level = 'balanced'; reasons.push('phone'); }
  else if ((memory && memory <= 4) || (cores && cores <= 4)) { level = 'balanced'; reasons.push('medium-resources'); }
  return { level, reasons, renderer };
}

/** One level lower (used when the measured frame rate stays low). */
export function lowerLevel(level) {
  const index = QUALITY_LEVELS.indexOf(level);
  return QUALITY_LEVELS[Math.min(QUALITY_LEVELS.length - 1, index + 1)] ?? 'light';
}

export function readQualityPreference() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return QUALITY_PREFERENCES.includes(value) ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function storeQualityPreference(value) {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode: not remembered */ }
}

/** Pixel ratio for the renderer: never above the screen's, capped per level. */
export function pixelRatioFor(level, devicePixelRatio = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1) {
  return Math.min(devicePixelRatio, QUALITY_PRESETS[level]?.maxPixelRatio ?? 1);
}
