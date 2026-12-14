import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ZOOM_DEFAULT,
    ZOOM_MAX,
    ZOOM_MIN_FLOOR,
    ZOOM_MIN_CAP,
    computeMinZoom,
    clampZoom,
    computeViewTiles,
    computeCameraTarget,
    computeFloorCenterCamera,
    clampFreeCamera,
    panCameraByPixels,
    zoomAnchoredCamera,
    screenToTile,
    pinchZoomValue,
} from '../src/game/cameraZoom.js';

test('computeMinZoom fits a 60x60 floor with margin and stays within [0.15, 0.5]', () => {
    assert.equal(ZOOM_DEFAULT, 1);
    assert.equal(ZOOM_MAX, 2);
    assert.equal(ZOOM_MIN_FLOOR, 0.15);
    assert.equal(ZOOM_MIN_CAP, 0.5);

    const desk = computeMinZoom(1280, 800, 60, 60, 32);
    assert.ok(Math.abs(desk - (800 / 1920) * 0.94) < 1e-6, `desktop minZoom=${desk}`);

    const phonePortrait = computeMinZoom(360, 740, 60, 60, 32);
    assert.ok(Math.abs(phonePortrait - (360 / 1920) * 0.94) < 1e-6, `portrait minZoom=${phonePortrait}`);

    const phoneLandscape = computeMinZoom(800, 360, 60, 60, 32);
    assert.ok(Math.abs(phoneLandscape - (360 / 1920) * 0.94) < 1e-6, `landscape minZoom=${phoneLandscape}`);

    assert.equal(computeMinZoom(100, 100, 60, 60, 32), ZOOM_MIN_FLOOR);
    assert.equal(computeMinZoom(3840, 2160, 60, 60, 32), ZOOM_MIN_CAP);
    assert.equal(computeMinZoom(0, 0, 60, 60, 32), ZOOM_MIN_FLOOR);
});

test('clampZoom enforces [minZoom, maxZoom] and handles non-finite inputs', () => {
    assert.equal(clampZoom(0.1, 0.25, 2), 0.25);
    assert.equal(clampZoom(3.5, 0.25, 2), 2);
    assert.equal(clampZoom(1.25, 0.25, 2), 1.25);
    assert.equal(clampZoom(NaN, 0.25, 2), 1);
    assert.equal(clampZoom(Infinity, 0.25, 2), 1);
});

test('computeViewTiles scales visible tile span inversely with zoom', () => {
    assert.deepEqual(computeViewTiles(1280, 800, 32, 1), { viewWidth: 40, viewHeight: 25 });
    assert.deepEqual(computeViewTiles(1280, 800, 32, 2), { viewWidth: 20, viewHeight: 12.5 });
    assert.deepEqual(computeViewTiles(1280, 800, 32, 0.5), { viewWidth: 80, viewHeight: 50 });
});

test('computeCameraTarget always dead-centers the hero tile (unclamped across corners and 1080p+/4K screens)', () => {
    // Center of 60x60 floor on 1280x800 (40x25 view): hero tile center (30.5, 30.5)
    assert.deepEqual(computeCameraTarget(30, 30, 40, 25), { camX: 10.5, camY: 18 });
    // Top-left corner room (1, 1): unclamped negative cam keeps hero dead-center clear of left HUD
    assert.deepEqual(computeCameraTarget(1, 1, 40, 25), { camX: -18.5, camY: -11 });
    // Bottom-right corner (58, 58): unclamped keeps hero dead-center clear of minimap/belt
    assert.deepEqual(computeCameraTarget(58, 58, 40, 25), { camX: 38.5, camY: 46 });
    // 1440p monitor (viewWidth=80 > mapWidth=60): still dead-centers hero with zero mid-zoom jump
    assert.deepEqual(computeCameraTarget(2, 2, 80, 45), { camX: -37.5, camY: -20 });
});

test('computeFloorCenterCamera centers the entire map cleanly for full-floor overview', () => {
    assert.deepEqual(computeFloorCenterCamera(80, 65, 60, 60), { camX: -10, camY: -2.5 });
    assert.deepEqual(computeFloorCenterCamera(40, 25, 60, 60), { camX: 10, camY: 17.5 });
});

test('clampFreeCamera bounds pan so every floor tile can reach viewport center without locking wide screens', () => {
    // Normal 40x25 viewport on 60x60 map -> camX in [-20, 40], camY in [-12.5, 47.5]
    assert.deepEqual(clampFreeCamera(-50, -50, 40, 25, 60, 60), { camX: -20, camY: -12.5 });
    assert.deepEqual(clampFreeCamera(99, 99, 40, 25, 60, 60), { camX: 40, camY: 47.5 });
    assert.deepEqual(clampFreeCamera(5, 10, 40, 25, 60, 60), { camX: 5, camY: 10 });

    // Wide 1440p/4K viewport (80x65 > 60x60): camX in [-40, 20], camY in [-32.5, 27.5] — both map center & corners stay valid
    assert.deepEqual(clampFreeCamera(-10, -2.5, 80, 65, 60, 60), { camX: -10, camY: -2.5 });
    assert.deepEqual(clampFreeCamera(-37.5, -20, 80, 65, 60, 60), { camX: -37.5, camY: -20 });
    assert.deepEqual(clampFreeCamera(-100, 100, 80, 65, 60, 60), { camX: -40, camY: 27.5 });
});

test('panCameraByPixels converts grab-and-drag pixel deltas at any zoom and clamps to floor bounds', () => {
    // Dragging +64px right, -32px up at zoom=2 (64px/tile) pulls cam left by 1 tile and down by 0.5 tile
    assert.deepEqual(
        panCameraByPixels(10, 10, 64, -32, { tileSize: 32, zoom: 2, viewWidth: 20, viewHeight: 12.5, mapWidth: 60, mapHeight: 60 }),
        { camX: 9, camY: 10.5 }
    );
    // Extreme drag clamps cleanly
    assert.deepEqual(
        panCameraByPixels(10, 10, 99999, 99999, { tileSize: 32, zoom: 1, viewWidth: 40, viewHeight: 25, mapWidth: 60, mapHeight: 60 }),
        { camX: -20, camY: -12.5 }
    );
});

test('zoomAnchoredCamera preserves inspected world center across zoom changes while Unfocused', () => {
    // Old view: cam (10, 15) + half(40, 25) = center (30, 27.5)
    // New 2x view (20, 12.5) -> cam = (30 - 10, 27.5 - 6.25) = (20, 21.25)
    assert.deepEqual(
        zoomAnchoredCamera(10, 15, 40, 25, 20, 12.5, 60, 60),
        { camX: 20, camY: 21.25 }
    );
    // Clamps safely if zooming out from far corner
    assert.deepEqual(
        zoomAnchoredCamera(-20, -12.5, 40, 25, 80, 50, 60, 60),
        { camX: -40, camY: -25 }
    );
});

test('screenToTile maps pointer coordinates accurately across zoom levels and centered cameras', () => {
    const rect = { left: 0, top: 0, width: 1280, height: 800 };

    assert.deepEqual(
        screenToTile({ clientX: 320, clientY: 160, rect, canvasW: 1280, canvasH: 800, camX: 10, camY: 17.5, tileSize: 32, zoom: 1, mapWidth: 60, mapHeight: 60 }),
        { x: 20, y: 22 }
    );
    assert.deepEqual(
        screenToTile({ clientX: 64, clientY: 128, rect, canvasW: 1280, canvasH: 800, camX: 20, camY: 20, tileSize: 32, zoom: 2, mapWidth: 60, mapHeight: 60 }),
        { x: 21, y: 22 }
    );
    assert.deepEqual(
        screenToTile({ clientX: 640, clientY: 400, rect, canvasW: 1280, canvasH: 800, camX: -20, camY: -1.25, tileSize: 32, zoom: 0.4, mapWidth: 60, mapHeight: 60 }),
        { x: 30, y: 30 }
    );
    assert.equal(
        screenToTile({ clientX: 10, clientY: 400, rect, canvasW: 1280, canvasH: 800, camX: -20, camY: -1.25, tileSize: 32, zoom: 0.4, mapWidth: 60, mapHeight: 60 }),
        null
    );
});

test('pinchZoomValue scales proportionally and clamps safely', () => {
    assert.equal(pinchZoomValue(1, 100, 150, 0.2, 2), 1.5);
    assert.equal(pinchZoomValue(1, 100, 300, 0.2, 2), 2);
    assert.equal(pinchZoomValue(1, 100, 10, 0.2, 2), 0.2);
    assert.equal(pinchZoomValue(1.2, 0, 100, 0.2, 2), 1.2);
});
