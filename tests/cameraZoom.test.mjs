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
    screenToTile,
    pinchZoomValue,
} from '../src/game/cameraZoom.js';

test('computeMinZoom fits a 60x60 floor with margin and stays within [0.15, 0.5]', () => {
    assert.equal(ZOOM_DEFAULT, 1);
    assert.equal(ZOOM_MAX, 2);
    assert.equal(ZOOM_MIN_FLOOR, 0.15);
    assert.equal(ZOOM_MIN_CAP, 0.5);

    // 60 * 32 = 1920px floor
    const desk = computeMinZoom(1280, 800, 60, 60, 32);
    assert.ok(Math.abs(desk - (800 / 1920) * 0.94) < 1e-6, `desktop minZoom=${desk}`);

    const phonePortrait = computeMinZoom(360, 740, 60, 60, 32);
    assert.ok(Math.abs(phonePortrait - (360 / 1920) * 0.94) < 1e-6, `portrait minZoom=${phonePortrait}`);

    const phoneLandscape = computeMinZoom(800, 360, 60, 60, 32);
    assert.ok(Math.abs(phoneLandscape - (360 / 1920) * 0.94) < 1e-6, `landscape minZoom=${phoneLandscape}`);

    // Tiny canvas floors at ZOOM_MIN_FLOOR
    assert.equal(computeMinZoom(100, 100, 60, 60, 32), ZOOM_MIN_FLOOR);

    // Huge 4K canvas caps at ZOOM_MIN_CAP
    assert.equal(computeMinZoom(3840, 2160, 60, 60, 32), ZOOM_MIN_CAP);

    // Invalid dimensions fall back safely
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

test('computeCameraTarget centers the map when view exceeds map bounds and clamps otherwise', () => {
    // Normal zoomed view (40x25 inside 60x60)
    assert.deepEqual(computeCameraTarget(30, 30, 40, 25, 60, 60), { camX: 10, camY: 17.5 });
    // Clamped to top-left corner
    assert.deepEqual(computeCameraTarget(2, 2, 40, 25, 60, 60), { camX: 0, camY: 0 });
    // Clamped to bottom-right corner
    assert.deepEqual(computeCameraTarget(59, 59, 40, 25, 60, 60), { camX: 20, camY: 35 });
    // Zoomed out so full 60x60 floor fits inside 80x65 tile view: both axes center cleanly
    assert.deepEqual(computeCameraTarget(5, 55, 80, 65, 60, 60), { camX: -10, camY: -2.5 });
    // Mixed axis: X fits entire map (centered), Y still scrolls around hero
    assert.deepEqual(computeCameraTarget(5, 30, 80, 40, 60, 60), { camX: -10, camY: 10 });
});

test('screenToTile maps pointer coordinates accurately across zoom levels and centered cameras', () => {
    const rect = { left: 0, top: 0, width: 1280, height: 800 };

    // 1x zoom, cam at (10, 17.5): pixel (320, 160) -> tile (10 + 10, 17.5 + 5) = (20, 22)
    assert.deepEqual(
        screenToTile({ clientX: 320, clientY: 160, rect, canvasW: 1280, canvasH: 800, camX: 10, camY: 17.5, tileSize: 32, zoom: 1, mapWidth: 60, mapHeight: 60 }),
        { x: 20, y: 22 }
    );

    // 2x zoom, cam at (20, 20): pixel (64, 128) -> world px (32, 64) -> +1, +2 tiles = (21, 22)
    assert.deepEqual(
        screenToTile({ clientX: 64, clientY: 128, rect, canvasW: 1280, canvasH: 800, camX: 20, camY: 20, tileSize: 32, zoom: 2, mapWidth: 60, mapHeight: 60 }),
        { x: 21, y: 22 }
    );

    // Zoomed out 0.4x with centered negative camX (-20, -1.25): center of screen (640, 400) -> world px (1600, 1000) -> tiles (50 - 20, 31.25 - 1.25) = (30, 30)
    assert.deepEqual(
        screenToTile({ clientX: 640, clientY: 400, rect, canvasW: 1280, canvasH: 800, camX: -20, camY: -1.25, tileSize: 32, zoom: 0.4, mapWidth: 60, mapHeight: 60 }),
        { x: 30, y: 30 }
    );

    // Click in dark margin outside centered map returns null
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
