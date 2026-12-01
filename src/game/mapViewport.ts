// Pure Google Maps-style Viewport Projection, Zoom/Pan Camera, Scale Bar & POI Search Math.
// Zero DOM dependencies so every transformation & clamp is unit-tested deterministically.

export type MapLayerStyle = 'default' | 'terrain' | 'satellite';

export interface MapViewportState {
  /** World X coordinate at the center of the map canvas */
  centerX: number;
  /** World Z coordinate at the center of the map canvas */
  centerZ: number;
  /** Zoom factor: 1.0 fits the full 10 km x 10 km world; up to 14.0 street-level zoom */
  zoom: number;
}

export const MAP_MIN_ZOOM = 0.85;
export const MAP_MAX_ZOOM = 26.0;
export const MAP_WORLD_HALF = 12000;
export const MAP_WORLD_SIZE = MAP_WORLD_HALF * 2; // 24,000 m (~15 miles x 15 miles)

export function createInitialMapViewport(focusX = 0, focusZ = 0, zoom = 1.65): MapViewportState {
  return clampMapViewport({ centerX: focusX, centerZ: focusZ, zoom });
}

export function clampMapViewport(vp: MapViewportState): MapViewportState {
  const zoom = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, vp.zoom));
  // Allow panning freely across the 10 km world while keeping the island/continent on screen
  const maxPan = MAP_WORLD_HALF * 1.02;
  const centerX = Math.max(-maxPan, Math.min(maxPan, vp.centerX));
  const centerZ = Math.max(-maxPan, Math.min(maxPan, vp.centerZ));
  return { centerX, centerZ, zoom };
}

/** Pixels per world meter on a canvas of size (width, height) at viewport zoom. */
export function pixelsPerMeter(width: number, height: number, zoom: number): number {
  const basePx = Math.min(Math.max(1, width), Math.max(1, height));
  return (basePx / MAP_WORLD_SIZE) * zoom;
}

/** Projects a world (x, z) coordinate into canvas pixel coordinates (px, py). */
export function worldToScreen(
  vp: MapViewportState,
  width: number,
  height: number,
  worldX: number,
  worldZ: number,
): [number, number] {
  const ppm = pixelsPerMeter(width, height, vp.zoom);
  const px = width * 0.5 + (worldX - vp.centerX) * ppm;
  const py = height * 0.5 + (worldZ - vp.centerZ) * ppm;
  return [px, py];
}

/** Unprojects a canvas pixel coordinate (px, py) back into world (x, z) meters. */
export function screenToWorld(
  vp: MapViewportState,
  width: number,
  height: number,
  px: number,
  py: number,
): [number, number] {
  const ppm = pixelsPerMeter(width, height, vp.zoom);
  const worldX = vp.centerX + (px - width * 0.5) / ppm;
  const worldZ = vp.centerZ + (py - height * 0.5) / ppm;
  return [worldX, worldZ];
}

/**
 * Zooms smoothly around an anchor screen point (cursorX, cursorY) so the exact world
 * location under the mouse cursor stays pinned during mousewheel / button zoom.
 */
export function zoomMapAtPoint(
  vp: MapViewportState,
  width: number,
  height: number,
  cursorX: number,
  cursorY: number,
  zoomFactor: number,
): MapViewportState {
  const [anchorX, anchorZ] = screenToWorld(vp, width, height, cursorX, cursorY);
  const nextZoom = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, vp.zoom * zoomFactor));
  const nextPpm = pixelsPerMeter(width, height, nextZoom);
  const nextCenterX = anchorX - (cursorX - width * 0.5) / nextPpm;
  const nextCenterZ = anchorZ - (cursorY - height * 0.5) / nextPpm;
  return clampMapViewport({ centerX: nextCenterX, centerZ: nextCenterZ, zoom: nextZoom });
}

/** Pans the viewport by a screen pixel drag delta (dxPx, dyPx). */
export function panMapByPixels(
  vp: MapViewportState,
  width: number,
  height: number,
  dxPx: number,
  dyPx: number,
): MapViewportState {
  const ppm = pixelsPerMeter(width, height, vp.zoom);
  return clampMapViewport({
    centerX: vp.centerX - dxPx / ppm,
    centerZ: vp.centerZ - dyPx / ppm,
    zoom: vp.zoom,
  });
}

export interface MapScaleBar {
  meters: number;
  label: string;
  widthPx: number;
}

const NICE_SCALE_METERS = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

/** Computes a clean Google Maps metric scale bar (e.g., "500 m", "1 km", "2 km"). */
export function computeScaleBar(width: number, height: number, zoom: number, targetPx = 110): MapScaleBar {
  const ppm = pixelsPerMeter(width, height, zoom);
  const rawMeters = targetPx / Math.max(1e-6, ppm);
  let best = NICE_SCALE_METERS[0];
  let bestDiff = Infinity;
  for (const m of NICE_SCALE_METERS) {
    const diff = Math.abs(m - rawMeters);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = m;
    }
  }
  return {
    meters: best,
    label: best >= 1000 ? `${best / 1000} km` : `${best} m`,
    widthPx: Math.max(36, Math.round(best * ppm)),
  };
}
