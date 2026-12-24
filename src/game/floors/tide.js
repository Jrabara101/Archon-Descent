// Rising Tide (spec floor 4): caverns with three height tiers. Every 10 turns the flood rises a tier.
// Flooded ground costs an extra turn; the deepest water hurts (water), burns (magma) or chills (ooze).
import { TILE, resistsTile } from '../terrain.js';

export const RISE_EVERY = 10;
export const MAX_LEVEL = 2;
export const SHIMMER = 2;        // turns of warning before a tier floods or turns deep
const DEEP_DAMAGE = 4;
const HIGH_SHARE = 0.1;          // the high tier is at least this share of the floor
const KIND_BY_BIOME = { catacombs: 'water', drowned: 'water', forges: 'magma', void: 'ooze',
    frostbound: 'water', fungal: 'ooze', hallowed: 'water', prism: 'ooze', storm: 'water', flesh: 'ooze' };
const KIND_WORD = { water: 'water', magma: 'magma', ooze: 'ooze' };
const KIND_STATUS = { magma: 'burn', ooze: 'chill' };
const COLORS = {
    water: ['rgba(56, 189, 248, 0.35)', 'rgba(56, 189, 248, 0.55)', '#38bdf8'],
    magma: ['rgba(249, 115, 22, 0.4)', 'rgba(249, 115, 22, 0.6)', '#f97316'],
    ooze: ['rgba(168, 85, 247, 0.35)', 'rgba(168, 85, 247, 0.55)', '#a855f7'],
};
const WALK_BLOCK = new Set([TILE.WALL, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL, TILE.CHASM]);
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function tierAt(s, x, y, W) {
    const c = s && s.heights ? s.heights[y * W + x] : undefined;
    return c === '0' ? 0 : c === '1' ? 1 : c === '2' ? 2 : -1;
}

export function floodAt(s, x, y, W) {
    const t = tierAt(s, x, y, W);
    if (t < 0 || t >= s.level) return 'none';
    return t < s.level - 1 ? 'deep' : 'shallow';
}

// A tile that floods (or turns deep) at the next rise, while that rise is SHIMMER turns away or less.
export function aboutToFlood(s, x, y, W) {
    if (!s || s.level >= MAX_LEVEL || s.risesIn > SHIMMER) return false;
    const t = tierAt(s, x, y, W);
    return t >= 0 && (t === s.level || t === s.level - 1);
}

function stepsFrom(g, sx, sy) {
    const d = new Map([[`${sx},${sy}`, 0]]);
    const q = [[sx, sy]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIRS8) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (d.has(k) || !g.map[ny] || g.map[ny][nx] === undefined || WALK_BLOCK.has(g.map[ny][nx])) continue;
            if (dx && dy && WALK_BLOCK.has(g.map[y][nx]) && WALK_BLOCK.has(g.map[ny][x])) continue;
            d.set(k, d.get(`${x},${y}`) + 1);
            q.push([nx, ny]);
        }
    }
    return d;
}

const occupied = (g, x, y) => (g.player.x === x && g.player.y === y) || g.enemies.some(e => e.x === x && e.y === y)
    || g.chests.some(c => c.x === x && c.y === y) || g.shrines.some(c => c.x === x && c.y === y)
    || g.itemsOnGround.some(c => c.x === x && c.y === y) || (g.captives || []).some(c => c.x === x && c.y === y);

// One attempt: caverns, stairs moved to the far end, tiers by walking distance from the stairs.
function tryGenerate(g) {
    g.generateCaverns();
    g.routeModifier = null;
    if (!g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`)) return null;
    const fromHero = stepsFrom(g, g.player.x, g.player.y);
    let far = null, farD = -1;
    for (const [k, d] of fromHero) {
        const [x, y] = k.split(',').map(Number);
        if (d > farD && (g.map[y][x] === TILE.FLOOR || g.map[y][x] === TILE.STAIRS) && !occupied(g, x, y)) { farD = d; far = { x, y }; }
    }
    if (!far || farD < 20) return null;
    g.map[g.stairs.y][g.stairs.x] = TILE.FLOOR;
    g.stairs = far; g.map[far.y][far.x] = TILE.STAIRS;
    const fromStairs = stepsFrom(g, far.x, far.y);
    const span = fromStairs.get(`${g.player.x},${g.player.y}`);
    if (!span) return null;
    const W = g.mapWidth;
    const h = new Array(W * g.mapHeight).fill('-');
    let floor = 0, high = 0;
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < W; x++) {
        if (g.map[y][x] === TILE.WALL) continue;
        const d = fromStairs.get(`${x},${y}`);
        const tier = d === undefined ? 0 : d <= span * 0.3 ? 2 : d <= span * 0.62 ? 1 : 0;
        h[y * W + x] = String(tier);
        floor++; if (tier === 2) high++;
    }
    return { heights: h.join(''), highShare: high / Math.max(1, floor) };
}

function deepDamage(g) {
    const s = g.floorState, W = g.mapWidth, status = KIND_STATUS[s.kind];
    const isDeep = a => a && floodAt(s, a.x, a.y, W) === 'deep';
    if (isDeep(g.player) && g.player.hp > 0) {
        g.lastAttacker = 'the flood';
        const dmg = g.damagePlayer(g.hazardDamage(DEEP_DAMAGE));
        if (status) g.applyStatus(g.player, status, 2);
        g.triggerHitFlash(g.player); g.resetGhostDelay(g.player);
        g.spawnDamageNumber(g.player.x, g.player.y, `-${dmg}`, COLORS[s.kind][2]);
        if (!s.deepWarned) { s.deepWarned = true; g.logMessage(`The deep ${KIND_WORD[s.kind]} drags at you! Get to higher ground.`, 'log-combat-enemy'); }
    }
    for (const c of g.companions ? g.companions() : []) {
        if (c.down || !isDeep(c)) continue;
        g.damageCompanion(c, g.terrainHazardDamage(DEEP_DAMAGE), 'the flood');
        if (status) g.applyStatus(c, status, 2);
    }
    for (const e of g.enemies) {
        if (e.dying || e.hp <= 0 || !isDeep(e) || resistsTile(e, TILE.CURRENT)) continue;
        const dmg = g.terrainHazardDamage(DEEP_DAMAGE);
        e.hp -= dmg;
        if (e.hp <= 0) e.killedBy = 'the flood';
        if (status) g.applyStatus(e, status, 2);
        g.triggerHitFlash(e); g.resetGhostDelay(e);
        g.spawnDamageNumber(e.x, e.y, `-${dmg}`, COLORS[s.kind][2]);
    }
}

export const tide = {
    id: 'tide',
    name: 'Rising Tide',
    icon: '🌊',
    rule: 'The flood rises one tier every 10 turns. Flooded ground is slow, and the deepest water hurts.',
    counter: 'Climb to high ground. The stairs are on the highest tier.',
    minDepth: 7,
    weight: 8,
    tierAt, floodAt, aboutToFlood,

    generate(g) {
        let best = null;
        for (let i = 0; i < 16; i++) {
            if (i > 0) g.clearFloorContents();
            const r = tryGenerate(g);
            if (r && r.highShare >= HIGH_SHARE) { best = r; break; }
            if (i === 15 && r) best = r;
        }
        if (!best) throw new Error('Rising Tide: no valid layout');
        g.floorState = { heights: best.heights, level: 0, risesIn: RISE_EVERY, kind: KIND_BY_BIOME[g.textures.currentBiome] || 'water' };
    },

    onTurn(g) {
        const s = g.floorState;
        s.risesIn--;
        if (s.level < MAX_LEVEL && s.risesIn === SHIMMER) g.logMessage(`The ${KIND_WORD[s.kind]} is rising! Low ground floods in ${SHIMMER} turns.`, 'log-combat-enemy');
        if (s.risesIn <= 0) {
            if (s.level < MAX_LEVEL) {
                s.level++;
                g.triggerCameraShake(5, 160);
                g.logMessage('The flood rises a tier!', 'log-combat-enemy');
                if (g.drawMinimap) g.drawMinimap();
            }
            s.risesIn = RISE_EVERY;
        }
        deepDamage(g);
    },

    stepCost(g, actor, x, y) {
        if (resistsTile(actor, TILE.CURRENT)) return 0;
        return floodAt(g.floorState, x, y, g.mapWidth) === 'none' ? 0 : 1;
    },

    // Land foes route around the flood when they can.
    pathCost(g, actor, x, y) {
        if (actor === g.player || actor.type || resistsTile(actor, TILE.CURRENT)) return 0;
        const f = floodAt(g.floorState, x, y, g.mapWidth);
        return f === 'deep' ? 10 : f === 'shallow' ? 4 : 0;
    },

    tileInfo(g, x, y) {
        if (g.map[y][x] !== TILE.FLOOR) return null;
        const f = floodAt(g.floorState, x, y, g.mapWidth);
        if (f === 'none') return null;
        const word = KIND_WORD[g.floorState.kind];
        return f === 'deep'
            ? { name: 'Flood (deep)', desc: `Deep ${word}: costs an extra turn and hurts anyone standing in it.` }
            : { name: 'Flood (shallow)', desc: `Shallow ${word}: costs an extra turn to cross.` };
    },

    hud(g) {
        const s = g.floorState;
        return s.level >= MAX_LEVEL ? 'Flood at its peak' : `Rises in ${s.risesIn}`;
    },

    // Tier shading, the flood itself (deep water also gets wave lines), and a dashed edge on tiles about to flood.
    renderOverlay(g, ctx, ox, oy, T) {
        const s = g.floorState, W = g.mapWidth, col = COLORS[s.kind] || COLORS.water;
        const still = g.settings && g.settings.reduceMotion;
        const x0 = Math.max(0, Math.floor(-ox / T)), y0 = Math.max(0, Math.floor(-oy / T));
        const x1 = Math.min(W - 1, Math.ceil((ctx.canvas.width - ox) / T)), y1 = Math.min(g.mapHeight - 1, Math.ceil((ctx.canvas.height - oy) / T));
        ctx.setLineDash([4, 3]);
        if (!still) ctx.lineDashOffset = -Date.now() * 0.01;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            if (!g.fog[y] || !g.fog[y][x]) continue;
            const tier = tierAt(s, x, y, W);
            if (tier < 0) continue;
            const px = x * T + ox, py = y * T + oy;
            if (tier < 2) { ctx.fillStyle = tier === 0 ? 'rgba(0, 0, 0, 0.18)' : 'rgba(0, 0, 0, 0.08)'; ctx.fillRect(px, py, T, T); }
            const f = floodAt(s, x, y, W);
            if (f !== 'none') {
                ctx.fillStyle = f === 'deep' ? col[1] : col[0];
                ctx.fillRect(px, py, T, T);
                if (f === 'deep') {
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = 1; ctx.setLineDash([]);
                    ctx.beginPath();
                    for (const k of [0.35, 0.7]) { ctx.moveTo(px + 3, py + T * k); ctx.quadraticCurveTo(px + T * 0.3, py + T * k - 3, px + T / 2, py + T * k); ctx.quadraticCurveTo(px + T * 0.7, py + T * k + 3, px + T - 3, py + T * k); }
                    ctx.stroke(); ctx.setLineDash([4, 3]);
                }
            }
            if (aboutToFlood(s, x, y, W)) { ctx.strokeStyle = col[2]; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, T - 4, T - 4); }
        }
        ctx.setLineDash([]);
    },

    minimapOverlay(g, ctx, scale) {
        const s = g.floorState, W = g.mapWidth, col = COLORS[s.kind] || COLORS.water;
        if (!s.level) return;
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < W; x++) {
            if (!g.fog[y][x]) continue;
            const f = floodAt(s, x, y, W);
            if (f === 'none') continue;
            ctx.fillStyle = f === 'deep' ? col[1] : col[0];
            ctx.fillRect(x * scale, y * scale, scale, scale);
        }
    },
};
