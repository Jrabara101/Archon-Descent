// Sealed Sanctum (spec floor 10): the stairs stay sealed until four ward pillars break.
// Each pillar shields foes within 3 tiles. Odd breaks call a small wave; even breaks anger the rest.
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';

const WARD_RADIUS = 3;
const WARD_COOLDOWN = 3;

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function room(cx, cy, w, h) {
    const x = cx - (w >> 1), y = cy - (h >> 1);
    return { x, y, w, h, cx, cy };
}

function carveRoom(g, r) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g.map[y][x] = TILE.FLOOR;
}

function freeTileIn(g, r, near = null, maxDist = 99) {
    for (let i = 0; i < 60; i++) {
        const x = r.x + 1 + Math.floor(Math.random() * (r.w - 2)), y = r.y + 1 + Math.floor(Math.random() * (r.h - 2));
        if (g.map[y][x] !== TILE.FLOOR) continue;
        if (near && (cheb({ x, y }, near) > maxDist || cheb({ x, y }, near) === 0)) continue;
        if ((g.player.x === x && g.player.y === y) || (g.stairs.x === x && g.stairs.y === y)) continue;
        if (g.enemies.some(e => e.x === x && e.y === y) || g.chests.some(c => c.x === x && c.y === y)) continue;
        return { x, y };
    }
    return null;
}

export const sanctum = {
    id: 'sanctum',
    name: 'Sealed Sanctum',
    icon: '🔒',
    rule: 'The stairs stay sealed until all four ward pillars break. Each pillar shields nearby foes.',
    counter: 'Pick the order: each broken pillar either calls a small wave or angers the rest.',
    minDepth: 6,
    weight: 8,

    generate(g) {
        const W = g.mapWidth, H = g.mapHeight;
        const mid = { x: (W >> 1) + rnd(-2, 2), y: (H >> 1) + rnd(-2, 2) };
        const centre = room(mid.x, mid.y, rnd(9, 11), rnd(9, 11));
        const off = 17;
        const wards = [
            room(mid.x, mid.y - off, rnd(7, 9), rnd(7, 9)),
            room(mid.x + off, mid.y, rnd(7, 9), rnd(7, 9)),
            room(mid.x, mid.y + off, rnd(7, 9), rnd(7, 9)),
            room(mid.x - off, mid.y, rnd(7, 9), rnd(7, 9)),
        ];
        // The entry room sits in one corner, between two ward rooms.
        const corner = Math.floor(Math.random() * 4);
        const sx = corner === 0 || corner === 3 ? -1 : 1, sy = corner < 2 ? -1 : 1;
        const entry = room(mid.x + sx * off, mid.y + sy * off, 7, 7);
        const sideA = sy < 0 ? wards[0] : wards[2], sideB = sx > 0 ? wards[1] : wards[3];
        [centre, ...wards, entry].forEach(r => carveRoom(g, r));
        g.carveCorridor(entry.cx, entry.cy, sideA.cx, sideA.cy);
        g.carveCorridor(entry.cx, entry.cy, sideB.cx, sideB.cy);
        wards.forEach(r => g.carveCorridor(r.cx, r.cy, centre.cx, centre.cy));
        g.carveCorridor(wards[0].cx, wards[0].cy, wards[1].cx, wards[1].cy);
        g.carveCorridor(wards[2].cx, wards[2].cy, wards[3].cx, wards[3].cy);

        g.player.x = g.player.visualX = entry.cx; g.player.y = g.player.visualY = entry.cy;
        g.stairs = { x: centre.cx, y: centre.cy };
        g.map[centre.cy][centre.cx] = TILE.STAIRS;
        [centre, ...wards, entry].forEach(r => g.spawnTorchAt(r.x, r.y - 1));

        const pillarRooms = {};
        wards.forEach((r, i) => {
            g.map[r.cy][r.cx] = TILE.BREAKABLE;
            g.destructibles.push({ x: r.cx, y: r.cy, type: 'ward_pillar', hp: rnd(3, 4), id: i });
            pillarRooms[i] = { rx: r.x, ry: r.y, rw: r.w, rh: r.h };
            const anchor = { x: r.cx, y: r.cy };
            for (let k = rnd(2, 3); k > 0; k--) {
                const t = freeTileIn(g, r, anchor, WARD_RADIUS);
                if (!t) continue;
                g.spawnEnemy(t.x, t.y);
                const w = g.enemies[g.enemies.length - 1];
                if (w) { w.anchor = anchor; w.wardCharge = 1; w.wardCooldown = 0; }
            }
        });
        for (let k = rnd(0, 2); k > 0; k--) { const t = freeTileIn(g, centre); if (t) g.spawnEnemy(t.x, t.y); }
        if (Math.random() < 0.5) { const t = freeTileIn(g, entry); if (t) g.placeDestructible(t.x, t.y, 'barrel'); }

        g.floorState = { pillars: 4, broken: 0, rage: 0, sanctumChest: { x: centre.cx + 1, y: centre.cy }, pillarRooms };
    },

    // Foes within 3 tiles of a standing pillar recharge their ward.
    onTurn(g) {
        const pillars = g.destructibles.filter(d => d.type === 'ward_pillar');
        if (!pillars.length) return;
        for (const e of g.enemies) {
            if (e.dying || e.hp <= 0 || e.wardCharge) continue;
            if (!pillars.some(p => cheb(p, e) <= WARD_RADIUS)) continue;
            if ((e.wardCooldown || 0) > WARD_COOLDOWN) e.wardCooldown = WARD_COOLDOWN;
            e.wardCooldown = (e.wardCooldown || 0) - 1;
            if (e.wardCooldown <= 0) e.wardCharge = 1;
        }
    },

    // Wardens stray at most 3 tiles from their pillar unless they are already beside their target.
    enemyTurn(g, enemy, target) {
        if (!enemy.anchor || !g.destructibles.some(d => d.type === 'ward_pillar' && d.x === enemy.anchor.x && d.y === enemy.anchor.y)) return false;
        if (cheb(enemy, enemy.anchor) <= WARD_RADIUS || cheb(enemy, target) <= 1) return false;
        const blockers = g.enemies.filter(e => !e.dying && e !== enemy).concat(g.allies);
        const goal = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
            .map(([dx, dy]) => ({ x: enemy.anchor.x + dx, y: enemy.anchor.y + dy }))
            .find(p => g.map[p.y] && g.map[p.y][p.x] === TILE.FLOOR) || enemy.anchor;
        const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, enemy, goal, blockers, (x, y) => g.map[y][x] === TILE.VAULT_DOOR, undefined,
            { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y), tileCost: g.hazardPathCost(enemy) });
        const next = path[0];
        if (next && !(next.x === g.player.x && next.y === g.player.y)) {
            enemy.x = next.x; enemy.y = next.y;
            g.enterTile(enemy);
        }
        return true;
    },

    // Ward pillars soak 3-4 hits; the last one breaks the pillar.
    hitObject(g, d) {
        if (d.type !== 'ward_pillar') return false;
        d.hp = (d.hp || 1) - 1;
        g.spawnDamageNumber(d.x, d.y, d.hp > 0 ? `${d.hp}` : 'BREAK', '#7dd3fc');
        if (d.hp > 0) { g.logMessage(`The ward pillar cracks. (${d.hp} more)`, 'log-system'); return true; }
        g.destructibles.splice(g.destructibles.indexOf(d), 1);
        g.map[d.y][d.x] = TILE.FLOOR;
        breakWardPillar(g, d);
        return true;
    },

    onStairs(g) {
        const left = g.destructibles.filter(d => d.type === 'ward_pillar').length;
        return left > 0 ? `The stairs are sealed. Wards left: ${left}.` : null;
    },

    hud(g) {
        return `Seals ${g.floorState.broken || 0}/4`;
    },
};

// Called by the engine when a ward pillar's last hit lands.
export function breakWardPillar(g, d) {
    const s = g.floorState;
    s.broken = (s.broken || 0) + 1;
    const visible = g.fog[d.y] && g.fog[d.y][d.x] === 2;
    g.triggerCameraShake(10, 220);
    if (g.spawnShards) g.spawnShards(d.x, d.y, '#7dd3fc');
    if (s.broken % 2 === 1) {
        const r = s.pillarRooms && s.pillarRooms[d.id];
        if (r) g.spawnAmbush({ ...r, x: d.x, y: d.y, count: rnd(2, 3), spawned: false });
        g.logMessage(`A ward pillar shatters, and its guardians answer! (${s.broken}/4)`, 'log-combat-enemy');
    } else {
        s.rage = (s.rage || 0) + 1;
        for (const e of g.enemies) if (!e.dying && e.hp > 0) e.atk = Math.max(e.atk + 1, Math.round(e.atk * 1.1));
        g.logMessage(`A ward pillar shatters. The remaining foes grow furious! (${s.broken}/4)`, 'log-combat-enemy');
    }
    if (s.broken >= 4) {
        const c = s.sanctumChest;
        if (c && g.map[c.y] && g.map[c.y][c.x] !== TILE.WALL) {
            if (g.map[c.y][c.x] !== TILE.FLOOR) g.map[c.y][c.x] = TILE.FLOOR;
            g.chests.push({ x: c.x, y: c.y, opened: false, mimic: false, guaranteed: 'rare_plus' });
        }
        g.logMessage('The seal breaks. The stairs are open, and a sanctum chest appears.', 'log-loot');
    }
    if (!visible && g.drawMinimap) g.drawMinimap();
}
