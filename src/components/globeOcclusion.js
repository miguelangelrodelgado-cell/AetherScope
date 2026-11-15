// Horizon occlusion of HTML markers.
// HTML markers (CSS2D overlays) are drawn above the WebGL canvas, so the depth
// test that hides the far side of the sphere does not apply to them. Each
// frame in which the camera moved, every marker is tested against the sphere:
// a surface point with unit normal n is visible from a camera at distance d
// (direction ĉ) when n·ĉ > R/d (it lies on the camera side of the horizon
// circle). Markers fade in over a narrow band above the horizon.
const HORIZON_FADE = 0.05; // in cos(angle): about 3° of arc near the limb
export function horizonFade(point, camera, radius) {
  const d = Math.hypot(camera.x, camera.y, camera.z);
  const r = Math.hypot(point.x, point.y, point.z) || radius;
  if (!d || d <= radius) return 1;
  const cos = (point.x * camera.x + point.y * camera.y + point.z * camera.z) / (r * d);
  return Math.max(0, Math.min(1, (cos - radius / d) / HORIZON_FADE));
}
