import test from 'node:test';
import assert from 'node:assert/strict';
import { AStar } from '../src/game/astar.js';

// 7x3 open room with lava (7) in the centre of the middle row.
const map = [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 7, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
];

test('without tileCost the path goes straight through the costly tile', () => {
    const p = AStar.findPath(map, 7, 3, { x: 0, y: 1 }, { x: 6, y: 1 });
    assert.ok(p.some(s => s.x === 3 && s.y === 1));
});

test('with tileCost the path detours around it when a detour exists', () => {
    const cost = (x, y) => (map[y][x] === 7 ? 6 : 0);
    const p = AStar.findPath(map, 7, 3, { x: 0, y: 1 }, { x: 6, y: 1 }, [], null, undefined, { allowDiagonal: true, tileCost: cost });
    assert.ok(!p.some(s => s.x === 3 && s.y === 1));
    assert.deepEqual(p.at(-1), { x: 6, y: 1 });
});

test('with tileCost it still crosses when no detour exists', () => {
    const p = AStar.findPath([[1, 1, 1, 7, 1, 1, 1]], 7, 1, { x: 0, y: 0 }, { x: 6, y: 0 }, [], null, undefined, { tileCost: (x) => (x === 3 ? 6 : 0) });
    assert.equal(p.length, 6);
});

test('the end tile is never penalised', () => {
    // With a penalty on the end tile, a 4-dir path of length 2 is still found and stays length 2.
    const p = AStar.findPath([[1, 1, 7], [1, 1, 1]], 3, 2, { x: 0, y: 0 }, { x: 2, y: 0 }, [], null, undefined, { tileCost: (x, y) => (x === 2 && y === 0 ? 99 : 0) });
    assert.deepEqual(p, [{ x: 1, y: 0 }, { x: 2, y: 0 }]);
});

test('a costed search that runs out of budget falls back to the plain path', () => {
    // 60x60 open map with a lava wall across x=30 except a far gap at y=59; target straight across.
    const W = 60, H = 60;
    const big = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 30 && y !== 59 ? 7 : 1)));
    const cost = (x, y) => (big[y][x] === 7 ? 6 : 0);
    const plain = AStar.findPath(big, W, H, { x: 5, y: 5 }, { x: 55, y: 5 }, [], null, 300, { allowDiagonal: true });
    assert.ok(plain.length > 0, 'plain search fits the budget');
    const p = AStar.findPath(big, W, H, { x: 5, y: 5 }, { x: 55, y: 5 }, [], null, 300, { allowDiagonal: true, tileCost: cost });
    assert.ok(p.length > 0, 'costed search still returns a path');
});
