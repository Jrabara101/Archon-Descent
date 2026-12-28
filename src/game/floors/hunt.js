// The Hunt (spec floor 10): a horn sounds on arrival; 15 turns later a Hunter enters and tracks the
// party by scent. Three seals weaken it. Killing it yields a legendary. The stairs are always open.
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';
import { sfx } from '../audio.js';

export const HORN_TURNS = 15;
export const SCENT_LEN = 30;
export const SEAL_MULT = 0.75;
export const HP_MULT = 4;
export const ATK_MULT = 1.6;
export const LUNGE_CHANCE = 0.35;
const SIGHT = 8;
const MIN_SPAWN_DIST = 8;
const SEAL_SPREAD = 8;
const SKINS = {
    catacombs: { name: 'Bone Huntsman', icon: '💀', color: '#e5e7eb' },
    forges: { name: 'Forge Ravager', icon: '🐗', color: '#f97316' },
    drowned: { name: 'Drowned Stalker', icon: '🦈', color: '#2dd4bf' },
    void: { name: 'Void Hound', icon: '🐺', color: '#a855f7' },
    frostbound: { name: 'Rime Stalker', icon: '🐺', color: '#7dd3fc' },
    fungal: { name: 'Spore Stalker', icon: '🍄', color: '#84cc16' },
    hallowed: { name: 'Fallen Inquisitor', icon: '🗡️', color: '#fde68a' },
    prism: { name: 'Shard Hound', icon: '💎', color: '#a5f3fc' },
    storm: { name: 'Storm Hound', icon: '⚡', color: '#facc15' },
    flesh: { name: 'Gore Hound', icon: '🩸', color: '#fda4af' },
};
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const NEAR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const SOLID = new Set([TILE.WALL, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL]);

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const leaderOf = g => (g.getActiveLeader && g.getActiveLeader()) || g.player;
export const hunterOf = g => g.enemies.find(e => e.hunter && !e.dying && e.hp > 0) || null;

function stepsFrom(g, from) {
    const d = new Map([[`${from.x},${from.y}`, 0]]), q = [[from.x, from.y]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIRS4) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (d.has(k) || !g.map[ny] || g.map[ny][nx] === undefined || SOLID.has(g.map[ny][nx]) || g.map[ny][nx] === TILE.CHASM) continue;
            d.set(k, d.get(`${x},${y}`) + 1); q.push([nx, ny]);
        }
    }
    return d;
}

function occupied(g, x, y) {
    return (g.player.x === x && g.player.y === y) || g.enemies.some(e => !e.dying && e.x === x && e.y === y)
        || (g.allies || []).some(a => a.x === x && a.y === y) || g.chests.some(c => c.x === x && c.y === y)
        || (g.shrines || []).some(c => c.x === x && c.y === y) || (g.itemsOnGround || []).some(c => c.x === x && c.y === y)
        || (g.captives || []).some(c => c.x === x && c.y === y) || (g.stairs && g.stairs.x === x && g.stairs.y === y);
}

// Three seals in open ground, each 8+ steps from the start, spread out farthest-first.
function placeSeals(g) {
    const steps = stepsFrom(g, g.player);
    const cands = [];
    for (const [k, d] of steps) {
        if (d < SEAL_SPREAD) continue;
        const [x, y] = k.split(',').map(Number);
        if (g.map[y][x] !== TILE.FLOOR || occupied(g, x, y)) continue;
        if (!NEAR8.every(([dx, dy]) => g.map[y + dy] && g.map[y + dy][x + dx] === TILE.FLOOR)) continue; // a room, not a corridor
        cands.push({ x, y });
    }
    const chosen = [];
    const anchors = [{ x: g.player.x, y: g.player.y }];
    while (chosen.length < 3 && cands.length) {
        let best = -1, bestScore = -1;
        for (let i = 0; i < cands.length; i++) {
            const c = cands[i];
            const score = Math.min(...anchors.concat(chosen).map(a => cheb(a, c))) + Math.random() * 3;
            if (score > bestScore) { bestScore = score; best = i; }
        }
        const [c] = cands.splice(best, 1);
        if (chosen.some(o => cheb(o, c) < SEAL_SPREAD)) return false;
        g.map[c.y][c.x] = TILE.BREAKABLE;
        const seal = { x: c.x, y: c.y, type: 'hunter_seal' };
        g.destructibles.push(seal);
        if (!g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`)) {
            g.destructibles.pop(); g.map[c.y][c.x] = TILE.FLOOR; continue;
        }
        chosen.push(c);
    }
    return chosen.length === 3;
}

function spawnHunter(g) {
    const s = g.floorState, leader = leaderOf(g);
    let spot = null;
    const e0 = s.entry;
    if (e0 && cheb(e0, leader) >= MIN_SPAWN_DIST && g.map[e0.y][e0.x] === TILE.FLOOR && !occupied(g, e0.x, e0.y)) spot = e0;
    if (!spot) {
        let far = -1;
        for (const [k, d] of stepsFrom(g, leader)) {
            const [x, y] = k.split(',').map(Number);
            if (d > far && g.map[y][x] === TILE.FLOOR && !occupied(g, x, y)) { far = d; spot = { x, y }; }
        }
    }
    if (!spot) return null;
    let e = null;
    for (let i = 0; i < 10; i++) { // a plain foe to build on, never an elite
        g.spawnEnemy(spot.x, spot.y);
        e = g.enemies[g.enemies.length - 1];
        if (!e.elite) break;
        g.enemies.pop(); e = null;
    }
    if (!e) { g.spawnEnemy(spot.x, spot.y); e = g.enemies[g.enemies.length - 1]; }
    const skin = SKINS[g.textures.currentBiome] || SKINS.catacombs;
    const weak = Math.pow(SEAL_MULT, s.seals);
    const hp = Math.round(e.hp * HP_MULT * weak);
    Object.assign(e, {
        ...skin, ai: ['rooted', 'support'].includes(e.ai) ? 'melee' : e.ai, x: spot.x, y: spot.y, visualX: spot.x, visualY: spot.y,
        hp, maxHp: hp, ghostHp: hp, atk: Math.round(e.atk * ATK_MULT * weak), def: e.def + 3, xpReward: e.xpReward * 4,
        elite: false, affixes: [], wardCharge: 0, aware: true, hunter: true, noDrop: true, codexKey: null, // no Bestiary entry until Stage 4: an unknown key would count toward Cartographer of Horrors
    });
    s.spawned = true;
    g.triggerCameraShake(10, 240);
    sfx.playHurt();
    g.logMessage(`${e.name} has entered the floor!`, 'log-combat-enemy');
    return e;
}

// Where to head without sight of the party: the scent tile after the newest one within reach.
function scentGoal(s, h) {
    const trail = s.scent || [];
    for (let i = trail.length - 1; i >= 0; i--) {
        if (cheb(trail[i], h) <= 1) return trail[Math.min(i + 1, trail.length - 1)];
    }
    let best = null;
    for (const t of trail) if (!best || cheb(t, h) < cheb(best, h)) best = t;
    return best;
}

export const hunt = {
    id: 'hunt',
    name: 'The Hunt',
    icon: '🐺',
    rule: 'A horn sounds. In 15 turns the Hunter enters. Killing it yields a legendary item.',
    counter: 'Touch the three seals to weaken it, or run: the stairs are always open.',
    minDepth: 7,
    weight: 6,
    oncePerBiome: true,
    noBlackMarket: true,
    spawnHunter,

    generate(g) {
        let ok = false;
        for (let i = 0; i < 30 && !ok; i++) {
            if (i > 0) g.clearFloorContents();
            g.generateDungeon();
            g.routeModifier = null;
            ok = g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`) && placeSeals(g);
        }
        if (!ok) throw new Error('The Hunt: no valid layout');
        g.floorState = { hornIn: HORN_TURNS, entry: { x: g.player.x, y: g.player.y }, scent: [], seals: 0, spawned: false, slain: false };
        g.logMessage(`A hunting horn sounds. Something will come for you in ${HORN_TURNS} turns.`, 'log-combat-enemy');
    },

    onTurn(g) {
        const s = g.floorState, leader = leaderOf(g);
        const last = s.scent[s.scent.length - 1];
        if (!last || last.x !== leader.x || last.y !== leader.y) s.scent.push({ x: leader.x, y: leader.y });
        if (s.scent.length > SCENT_LEN) s.scent.splice(0, s.scent.length - SCENT_LEN);
        if (s.spawned) return;
        s.hornIn--;
        if (s.hornIn === 2) g.logMessage('The horn sounds again. The Hunter is near.', 'log-combat-enemy');
        if (s.hornIn <= 0) spawnHunter(g);
    },

    // The Hunter: lunges from two tiles, closes by sight, otherwise follows the scent; crates don't stop it.
    enemyTurn(g, e, target) {
        if (!e.hunter) return false;
        const tgt = target || g.player;
        const d = cheb(e, tgt);
        if (d <= 1) return false;
        const sees = d <= SIGHT && g.hasClearLine(e.x, e.y, tgt.x, tgt.y);
        if (sees && d === 2 && Math.random() < LUNGE_CHANCE) {
            g.telegraphs.push({ x: tgt.x, y: tgt.y, turnsLeft: 1, dmg: e.atk * 1.5, spawnTime: Date.now(), thin: true, source: e.name });
            if (g.fog[e.y] && g.fog[e.y][e.x] === 2) g.logMessage(`${e.name} crouches to lunge!`, 'log-combat-enemy');
            return true;
        }
        const goal = sees ? tgt : scentGoal(g.floorState, e);
        if (!goal || (goal.x === e.x && goal.y === e.y)) return true;
        // Crates and barrels count as open ground: it smashes through them
        const map = g.map.map(row => row.map(t => (t === TILE.BREAKABLE ? TILE.FLOOR : t)));
        const isSeal = (x, y) => g.destructibles.some(o => o.x === x && o.y === y && o.type !== 'crate' && o.type !== 'barrel'); // seals and other floor objects stay solid
        const blockers = g.enemies.filter(o => !o.dying && o !== e).concat(g.allies);
        const path = AStar.findPath(map, g.mapWidth, g.mapHeight, e, goal, blockers, (x, y) => g.map[y][x] === TILE.VAULT_DOOR || isSeal(x, y), 4000,
            { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y) });
        const next = path[0];
        if (!next) return true;
        if (g.map[next.y][next.x] === TILE.BREAKABLE) { g.breakDestructibleAt(next.x, next.y, e); return true; }
        g.floorEnemyStep(e, next);
        return true;
    },

    // Seals: any party member touching one breaks it and weakens the Hunter.
    hitObject(g, d, by) {
        if (d.type !== 'hunter_seal') return false;
        if (!by || cheb(by, d) > 1) return true;
        const s = g.floorState;
        g.destructibles.splice(g.destructibles.indexOf(d), 1);
        g.map[d.y][d.x] = TILE.FLOOR;
        s.seals++;
        const h = hunterOf(g);
        if (h) {
            h.hp = Math.max(1, Math.round(h.hp * SEAL_MULT));
            h.maxHp = Math.max(1, Math.round(h.maxHp * SEAL_MULT));
            h.ghostHp = Math.min(h.ghostHp || h.hp, h.maxHp);
            h.atk = Math.max(1, Math.round(h.atk * SEAL_MULT));
        }
        sfx.playMagic();
        if (g.spawnShards) g.spawnShards(d.x, d.y, '#dc2626');
        g.logMessage(`The seal breaks. The Hunter weakens. (${s.seals}/3)`, 'log-loot');
        return true;
    },

    onEnemyDeath(g, e) {
        if (!e.hunter) return;
        const s = g.floorState;
        s.slain = true;
        const item = g.generateProceduralItem('legendary');
        if (!g.addItemToInventory(item)) {
            item.x = e.x; item.y = e.y; item.popZ = 0; item.popVz = 5;
            g.itemsOnGround.push(item);
        }
        sfx.playLevelUp();
        g.logMessage(`The Hunter falls. Its trophy: ${item.name}!`, 'log-loot');
    },

    hud(g) {
        const s = g.floorState;
        if (!s.spawned) return `Horn: ${s.hornIn}`;
        const h = hunterOf(g);
        if (!h || s.slain) return 'Hunter slain';
        return `Hunter: ${cheb(h, leaderOf(g))} tiles`;
    },

    hudPulse(g) {
        const s = g.floorState;
        return !!(s.spawned && !s.slain && hunterOf(g));
    },

    // Seals: a ringed stone disc with a rune. Anything else is the engine's.
    drawTile(g, ctx, tile, x, y, px, py, T, variant) {
        if (tile !== TILE.BREAKABLE) return false;
        const d = g.destructibles.find(o => o.x === x && o.y === y);
        if (!d || d.type !== 'hunter_seal') return false;
        ctx.drawImage(g.textures.floorCanvas, (variant % 4) * T, 0, T, T, px, py, T, T);
        ctx.save();
        ctx.fillStyle = '#44403c'; ctx.beginPath(); ctx.arc(px + T / 2, py + T / 2, T * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px + T / 2, py + T / 2, T * 0.3, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 2; ctx.beginPath(); // the rune: an arrow through a bar
        ctx.moveTo(px + T * 0.5, py + T * 0.32); ctx.lineTo(px + T * 0.5, py + T * 0.68);
        ctx.moveTo(px + T * 0.38, py + T * 0.44); ctx.lineTo(px + T * 0.5, py + T * 0.32); ctx.lineTo(px + T * 0.62, py + T * 0.44);
        ctx.moveTo(px + T * 0.36, py + T * 0.58); ctx.lineTo(px + T * 0.64, py + T * 0.58);
        ctx.stroke();
        ctx.restore();
        return true;
    },

    // The Hunter's aura: a dark red ring, pulsing unless Reduce Motion is on.
    renderOverlay(g, ctx, ox, oy, T) {
        const h = hunterOf(g);
        if (!h || !g.fog[h.y] || g.fog[h.y][h.x] !== 2) return;
        const still = g.settings && g.settings.reduceMotion;
        const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(Date.now() * 0.006);
        const cx = (h.visualX ?? h.x) * T + ox + T / 2, cy = (h.visualY ?? h.y) * T + oy + T / 2;
        ctx.strokeStyle = `rgba(153, 27, 27, ${0.55 + 0.35 * pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, T * (0.62 + 0.08 * pulse), 0, Math.PI * 2); ctx.stroke();
    },

    minimapOverlay(g, ctx, scale) {
        ctx.fillStyle = '#dc2626';
        for (const d of g.destructibles) if (d.type === 'hunter_seal' && g.fog[d.y] && g.fog[d.y][d.x]) ctx.fillRect(d.x * scale - 1, d.y * scale - 1, scale + 2, scale + 2);
    },
};
