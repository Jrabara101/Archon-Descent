// Pure camera & zoom math shared by core, renderer, and pointer input.

export const ZOOM_DEFAULT = 1;
export const ZOOM_MAX = 2;
export const ZOOM_MIN_FLOOR = 0.15;
export const ZOOM_MIN_CAP = 0.5;
const FIT_MARGIN = 0.94;

export function computeMinZoom(canvasW, canvasH, mapW, mapH, tileSize) {
    if (!(canvasW > 0) || !(canvasH > 0) || !(mapW > 0) || !(mapH > 0) || !(tileSize > 0)) {
        return ZOOM_MIN_FLOOR;
    }
    const fit = Math.min(canvasW / (mapW * tileSize), canvasH / (mapH * tileSize)) * FIT_MARGIN;
    return Math.max(ZOOM_MIN_FLOOR, Math.min(ZOOM_MIN_CAP, fit));
}

export function clampZoom(value, minZoom = ZOOM_MIN_FLOOR, maxZoom = ZOOM_MAX) {
    const lo = Number.isFinite(minZoom) ? minZoom : ZOOM_MIN_FLOOR;
    const hi = Number.isFinite(maxZoom) ? Math.max(lo, maxZoom) : ZOOM_MAX;
    const v = Number.isFinite(value) ? value : ZOOM_DEFAULT;
    return Math.max(lo, Math.min(hi, v));
}

export function computeViewTiles(canvasW, canvasH, tileSize, zoom = ZOOM_DEFAULT) {
    const z = Number.isFinite(zoom) && zoom > 0 ? zoom : ZOOM_DEFAULT;
    const ts = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : 32;
    return {
        viewWidth: canvasW / (ts * z),
        viewHeight: canvasH / (ts * z),
    };
}

export function computeCameraTarget(visualX, visualY, viewWidth, viewHeight, mapWidth, mapHeight) {
    const camX = viewWidth >= mapWidth
        ? (mapWidth - viewWidth) / 2
        : Math.max(0, Math.min(visualX - viewWidth / 2, mapWidth - viewWidth));
    const camY = viewHeight >= mapHeight
        ? (mapHeight - viewHeight) / 2
        : Math.max(0, Math.min(visualY - viewHeight / 2, mapHeight - viewHeight));
    return { camX, camY };
}

export function screenToTile({ clientX, clientY, rect, canvasW, canvasH, camX, camY, tileSize, zoom = ZOOM_DEFAULT, mapWidth, mapHeight }) {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    const z = Number.isFinite(zoom) && zoom > 0 ? zoom : ZOOM_DEFAULT;
    const mouseX = (clientX - rect.left) * (canvasW / rect.width);
    const mouseY = (clientY - rect.top) * (canvasH / rect.height);
    const cx = camX === null || camX === undefined ? 0 : camX;
    const cy = camY === null || camY === undefined ? 0 : camY;
    const x = Math.floor((mouseX / z) / tileSize + cx);
    const y = Math.floor((mouseY / z) / tileSize + cy);
    if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) return null;
    return { x, y };
}

export function pinchZoomValue(startZoom, startDist, currentDist, minZoom = ZOOM_MIN_FLOOR, maxZoom = ZOOM_MAX) {
    if (!(startDist > 0) || !(currentDist > 0)) return clampZoom(startZoom, minZoom, maxZoom);
    return clampZoom(startZoom * (currentDist / startDist), minZoom, maxZoom);
}
