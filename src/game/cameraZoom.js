// Pure camera, focus, free-pan, and zoom math shared by core, renderer, and pointer input.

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

// Dead-center on the hero tile center (visualX + 0.5, visualY + 0.5), unclamped to map borders.
export function computeCameraTarget(visualX, visualY, viewWidth, viewHeight) {
    const vx = Number.isFinite(visualX) ? visualX : 0;
    const vy = Number.isFinite(visualY) ? visualY : 0;
    const vw = Number.isFinite(viewWidth) ? viewWidth : 0;
    const vh = Number.isFinite(viewHeight) ? viewHeight : 0;
    return {
        camX: vx + 0.5 - vw / 2,
        camY: vy + 0.5 - vh / 2,
    };
}

// Center the full map cleanly for full-floor overview mode (toggleFloorZoom).
export function computeFloorCenterCamera(viewWidth, viewHeight, mapWidth, mapHeight) {
    const vw = Number.isFinite(viewWidth) ? viewWidth : 0;
    const vh = Number.isFinite(viewHeight) ? viewHeight : 0;
    const mw = Number.isFinite(mapWidth) ? mapWidth : 0;
    const mh = Number.isFinite(mapHeight) ? mapHeight : 0;
    return {
        camX: (mw - vw) / 2,
        camY: (mh - vh) / 2,
    };
}

// Allow any tile [0..mapWidth] x [0..mapHeight] to be panned dead-center without drifting into empty void.
export function clampFreeCamera(camX, camY, viewWidth, viewHeight, mapWidth, mapHeight) {
    const vw = Number.isFinite(viewWidth) ? viewWidth : 0;
    const vh = Number.isFinite(viewHeight) ? viewHeight : 0;
    const mw = Number.isFinite(mapWidth) ? Math.max(0, mapWidth) : 0;
    const mh = Number.isFinite(mapHeight) ? Math.max(0, mapHeight) : 0;
    const cx = Number.isFinite(camX) ? camX : (mw - vw) / 2;
    const cy = Number.isFinite(camY) ? camY : (mh - vh) / 2;
    const minX = -vw / 2;
    const maxX = mw - vw / 2;
    const minY = -vh / 2;
    const maxY = mh - vh / 2;
    return {
        camX: Math.max(minX, Math.min(maxX, cx)),
        camY: Math.max(minY, Math.min(maxY, cy)),
    };
}

export function panCameraByPixels(camX, camY, dxPx, dyPx, { tileSize = 32, zoom = ZOOM_DEFAULT, viewWidth = 0, viewHeight = 0, mapWidth = 0, mapHeight = 0 } = {}) {
    const z = Number.isFinite(zoom) && zoom > 0 ? zoom : ZOOM_DEFAULT;
    const ts = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : 32;
    const dx = Number.isFinite(dxPx) ? dxPx : 0;
    const dy = Number.isFinite(dyPx) ? dyPx : 0;
    const scale = ts * z;
    return clampFreeCamera(camX - dx / scale, camY - dy / scale, viewWidth, viewHeight, mapWidth, mapHeight);
}

// Keep the inspected viewport center anchored when zooming or resizing while Unfocused.
export function zoomAnchoredCamera(camX, camY, oldViewWidth, oldViewHeight, newViewWidth, newViewHeight, mapWidth, mapHeight) {
    const oldW = Number.isFinite(oldViewWidth) ? oldViewWidth : 0;
    const oldH = Number.isFinite(oldViewHeight) ? oldViewHeight : 0;
    const newW = Number.isFinite(newViewWidth) ? newViewWidth : oldW;
    const newH = Number.isFinite(newViewHeight) ? newViewHeight : oldH;
    const cx = Number.isFinite(camX) ? camX : (mapWidth - oldW) / 2;
    const cy = Number.isFinite(camY) ? camY : (mapHeight - oldH) / 2;
    const centerX = cx + oldW / 2;
    const centerY = cy + oldH / 2;
    return clampFreeCamera(centerX - newW / 2, centerY - newH / 2, newW, newH, mapWidth, mapHeight);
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
