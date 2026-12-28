// Sentry Keep (spec floor 5): a walled fort. Sentries patrol fixed loops and show their sight cones;
// sleepers doze in the halls. A sentry that sees you turns suspicious, then runs to ring an alarm bell,
// which wakes the keep and calls a wave. The keep vault holds an epic if no bell ever rang ("Unseen").
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';
import { sfx } from '../audio.js';

export const SIGHT = 5;
const BELL_HP = 2;
const WAVE = 3;
export const KEEP_LO = 15, KEEP_HI = 45; // the keep's outer wall ring
const LOOP_LO = 12, LOOP_HI = 48;        // the yard patrol loop, 3 tiles outside the wall
const HALL = i => [16 + 10 * i, 24 + 10 * i]; // three halls per side, 9 tiles each, 1-tile walls between

const PATH_NODES = 4000; // routes around the keep wall outrun A*'s default budget

// Walking distance (4-way, ignoring actors) from a sentry to every tile it can reach.
function walkDist(g, from) {
    const d = new Map([[`${from.x},${from.y}`, 0]]), q = [[from.x, from.y]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIRS4) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (d.has(k) || !g.map[ny]) continue;
            const t = g.map[ny][nx];
            if (t !== TILE.FLOOR && t !== TILE.STAIRS) continue;
            d.set(k, d.get(`${x},${y}`) + 1); q.push([nx, ny]);
        }
    }
    return d;
}

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// What a sentry on watch can see: a forward cone, SIGHT tiles deep, with a clear line.
export function sightTiles(g, e) {
    if (!e || e.dying || e.hp <= 0 || e.keepRole !== 'sentry' || e.asleep) return [];
    if (e.keepState !== 'patrol' && e.keepState !== 'suspicious') return [];
    const [fx, fy] = e.facing || [0, 1];
    const out = [];
    for (let dy = -SIGHT; dy <= SIGHT; dy++) for (let dx = -SIGHT; dx <= SIGHT; dx++) {
        const f = dx * fx + dy * fy, lat = Math.abs(dx * fy - dy * fx);
        if (f < 1 || lat > f) continue;
        const x = e.x + dx, y = e.y + dy;
        if (!g.map[y] || g.map[y][x] === undefined || g.map[y][x] === TILE.WALL || g.map[y][x] === TILE.BREAKABLE) continue;
        if (!g.hasClearLine(e.x, e.y, x, y)) continue;
        out.push({ x, y });
    }
    return out;
}

const facingOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);

// The party member a sentry notices (in its cone, or right beside it), or null. Smoke hides the hero.
function spotted(g, e) {
    const party = g.getStandingParty ? g.getStandingParty() : [g.player];
    const cone = sightTiles(g, e);
    for (const m of party) {
        if (!m || m.down) continue;
        if (m === g.player && g.playerInSmoke && g.playerInSmoke()) continue;
        if (g.actorHidden && g.actorHidden(m, e)) continue;
        if (cheb(m, e) <= 1 || cone.some(t => t.x === m.x && t.y === m.y)) return m;
    }
    return null;
}

function pathStep(g, e, goal) {
    const blockers = g.enemies.filter(o => !o.dying && o !== e).concat(g.allies, [g.player]); // never path through the hero
    const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, e, goal, blockers, (x, y) => g.map[y][x] === TILE.VAULT_DOOR, PATH_NODES,
        { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y), tileCost: g.hazardPathCost(e) });
    const next = path[0];
    if (!next) return false;
    const x0 = e.x, y0 = e.y;
    if (!g.floorEnemyStep(e, next)) return false;
    e.facing = facingOf(e.x - x0, e.y - y0);
    return true;
}

function raiseAlarm(g, e) {
    e.keepState = 'alarm';
    e.aware = true;
    delete e.search;
    if (g.fog[e.y] && g.fog[e.y][e.x] === 2) g.logMessage(`${e.name} runs for the alarm bell!`, 'log-combat-enemy');
}

// Free floor tiles within a few steps of a spot, nearest first.
function openTilesNear(g, from, maxSteps) {
    const seen = new Set([`${from.x},${from.y}`]), out = [];
    let ring = [[from.x, from.y]];
    for (let d = 0; d < maxSteps && ring.length; d++) {
        const next = [];
        for (const [x, y] of ring) for (const [dx, dy] of DIRS4) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (seen.has(k) || !g.map[ny] || g.map[ny][nx] !== TILE.FLOOR) continue;
            seen.add(k); next.push([nx, ny]);
            if (!(g.player.x === nx && g.player.y === ny) && !g.enemies.some(e => !e.dying && e.x === nx && e.y === ny) && !g.allies.some(a => a.x === nx && a.y === ny)) out.push({ x: nx, y: ny });
        }
        ring = next;
    }
    return out;
}

export function ringBell(g, bell) {
    const s = g.floorState;
    if (s.rung) return false;
    s.rung = true;
    for (const e of g.enemies) {
        if (e.dying) continue;
        e.aware = true; e.asleep = false;
        if (e.keepRole) e.keepState = 'fight';
        delete e.search;
    }
    const vault = g.chests.find(c => s.vault && c.x === s.vault.x && c.y === s.vault.y);
    if (vault) delete vault.guaranteed;
    const spots = openTilesNear(g, bell, 7);
    const count = WAVE + Math.floor(g.level / 6);
    for (let i = 0; i < count && spots.length; i++) {
        const [t] = spots.splice(Math.floor(Math.random() * Math.min(spots.length, 12)), 1);
        g.spawnEnemy(t.x, t.y);
        const w = g.enemies[g.enemies.length - 1];
        if (w) w.aware = true;
    }
    g.triggerCameraShake(8, 220);
    sfx.playHurt();
    g.logMessage('The alarm bell rings! The whole keep wakes.', 'log-combat-enemy');
    if (g.emitHud) g.emitHud();
    return true;
}

function freeTile(g, x, y) {
    return g.map[y] && g.map[y][x] === TILE.FLOOR && !(g.player.x === x && g.player.y === y)
        && !(g.stairs && g.stairs.x === x && g.stairs.y === y) && !g.enemies.some(e => e.x === x && e.y === y)
        && !g.chests.some(c => c.x === x && c.y === y) && !g.destructibles.some(d => d.x === x && d.y === y);
}

function randomIn(g, [x0, x1], [y0, y1], ok = () => true) {
    for (let i = 0; i < 60; i++) {
        const x = rnd(x0, x1), y = rnd(y0, y1);
        if (freeTile(g, x, y) && ok(x, y)) return { x, y };
    }
    return null;
}

function tryGenerate(g) {
    const W = g.mapWidth, H = g.mapHeight;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.map[y][x] = (x >= 3 && x <= 56 && y >= 3 && y <= 56) ? TILE.FLOOR : TILE.WALL;
    for (let k = KEEP_LO; k <= KEEP_HI; k++) { g.map[KEEP_LO][k] = g.map[KEEP_HI][k] = g.map[k][KEEP_LO] = g.map[k][KEEP_HI] = TILE.WALL; }
    for (const w of [25, 35]) for (let k = KEEP_LO; k <= KEEP_HI; k++) { g.map[w][k] = TILE.WALL; g.map[k][w] = TILE.WALL; }

    // Doors: a random spanning tree over the 3x3 halls, plus one or two extra.
    const id = (i, j) => j * 3 + i;
    const edges = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { if (i < 2) edges.push([id(i, j), id(i + 1, j)]); if (j < 2) edges.push([id(i, j), id(i, j + 1)]); }
    shuffle(edges);
    const parent = [...Array(9).keys()], find = a => (parent[a] === a ? a : (parent[a] = find(parent[a])));
    const doors = [], extra = [];
    for (const [a, b] of edges) { if (find(a) !== find(b)) { parent[find(a)] = find(b); doors.push([a, b]); } else extra.push([a, b]); }
    doors.push(...extra.slice(0, rnd(1, 2)));
    const adj = Array.from({ length: 9 }, () => []);
    for (const [a, b] of doors) {
        adj[a].push(b); adj[b].push(a);
        const ai = a % 3, aj = Math.floor(a / 3), bi = b % 3, bj = Math.floor(b / 3);
        if (aj === bj) { const [y0, y1] = HALL(aj); g.map[rnd(y0 + 1, y1 - 1)][25 + 10 * Math.min(ai, bi)] = TILE.FLOOR; }
        else { const [x0, x1] = HALL(ai); g.map[25 + 10 * Math.min(aj, bj)][rnd(x0 + 1, x1 - 1)] = TILE.FLOOR; }
    }

    // The gate, in the middle of one side, opening into that side's middle hall.
    const side = rnd(0, 3); // 0 N, 1 E, 2 S, 3 W
    const gate = [{ x: 30, y: KEEP_LO }, { x: KEEP_HI, y: 30 }, { x: 30, y: KEEP_HI }, { x: KEEP_LO, y: 30 }][side];
    const out = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    g.map[gate.y][gate.x] = TILE.FLOOR;
    const gateHall = [id(1, 0), id(2, 1), id(1, 2), id(0, 1)][side];
    const start = { x: gate.x + out[0] * 10, y: gate.y + out[1] * 10 };
    g.player.x = g.player.visualX = start.x; g.player.y = g.player.visualY = start.y;

    // Hops from the gate hall: the stairs in the farthest hall, the vault in another far one.
    const hops = Array(9).fill(Infinity); hops[gateHall] = 0;
    const q = [gateHall];
    while (q.length) { const h = q.shift(); for (const n of adj[h]) if (hops[n] === Infinity) { hops[n] = hops[h] + 1; q.push(n); } }
    const byHops = shuffle([...Array(9).keys()]).sort((a, b) => hops[b] - hops[a]);
    const centre = h => ({ x: 20 + 10 * (h % 3), y: 20 + 10 * Math.floor(h / 3) });
    const stairsHall = byHops[0], vaultHall = byHops[1];
    g.stairs = centre(stairsHall); g.map[g.stairs.y][g.stairs.x] = TILE.STAIRS;
    const vault = centre(vaultHall);
    g.chests.push({ x: vault.x, y: vault.y, opened: false, mimic: false, guaranteed: 'epic' });
    for (const h of [gateHall, stairsHall, vaultHall]) g.spawnTorchAt(HALL(h % 3)[0], HALL(Math.floor(h / 3))[0] - 1);

    // Yard cover: 2x2 rocks, clear of the keep wall, the patrol loop and the start.
    for (let n = rnd(10, 16), tries = 0; n > 0 && tries < 200; tries++) {
        const x = rnd(4, 54), y = rnd(4, 54);
        const box = { x0: x - 1, y0: y - 1, x1: x + 2, y1: y + 2 };
        if (box.x1 >= LOOP_LO - 1 && box.x0 <= LOOP_HI + 1 && box.y1 >= LOOP_LO - 1 && box.y0 <= LOOP_HI + 1) continue;
        if (cheb({ x, y }, start) <= 3) continue;
        for (let yy = y; yy <= y + 1; yy++) for (let xx = x; xx <= x + 1; xx++) g.map[yy][xx] = TILE.WALL;
        n--;
    }

    // Bells: one in the yard near the gate, one or two in the halls.
    const bells = [];
    const yardBell = { x: gate.x + out[0] * 4 + (out[0] ? 0 : 3), y: gate.y + out[1] * 4 + (out[1] ? 0 : 3) };
    if (!freeTile(g, yardBell.x, yardBell.y)) return false;
    bells.push(yardBell);
    for (const h of shuffle([...Array(9).keys()].filter(h => h !== stairsHall)).slice(0, rnd(1, 2))) {
        const t = randomIn(g, HALL(h % 3), HALL(Math.floor(h / 3)), (x, y) => cheb({ x, y }, centre(h)) >= 2);
        if (t) bells.push(t);
    }
    for (const b of bells) { g.map[b.y][b.x] = TILE.BREAKABLE; g.destructibles.push({ x: b.x, y: b.y, type: 'bell', hp: BELL_HP }); }

    // Sentries: two on the yard loop (opposite corners, walking clockwise), one or two between halls.
    const corners = [{ x: LOOP_LO, y: LOOP_LO }, { x: LOOP_HI, y: LOOP_LO }, { x: LOOP_HI, y: LOOP_HI }, { x: LOOP_LO, y: LOOP_HI }];
    const first = rnd(0, 3);
    const sentry = (x, y, patrol) => {
        g.spawnEnemy(x, y);
        let e = g.enemies[g.enemies.length - 1];
        while (e && e.ai === 'rooted') { g.enemies.pop(); g.spawnEnemy(x, y); e = g.enemies[g.enemies.length - 1]; } // a sentry has to walk
        if (!e || e.x !== x || e.y !== y) return null;
        Object.assign(e, { keepRole: 'sentry', keepState: 'patrol', patrol, patrolIdx: 0, aware: false });
        e.facing = facingOf(patrol[0].x - x, patrol[0].y - y);
        if (!e.facing[0] && !e.facing[1]) e.facing = [0, 1];
        return e;
    };
    for (const k of [first, (first + 2) % 4]) {
        const c = corners[k];
        const loop = [1, 2, 3, 4].map(i => corners[(k + i) % 4]);
        if (!freeTile(g, c.x, c.y) || !sentry(c.x, c.y, loop)) return false;
    }
    const linked = shuffle(doors.slice()).slice(0, rnd(1, 2));
    for (const [a, b] of linked) {
        const ca = centre(a), cb = centre(b);
        const t = randomIn(g, [ca.x - 2, ca.x + 2], [ca.y - 2, ca.y + 2]);
        if (t) sentry(t.x, t.y, [cb, ca]);
    }
    // Sleepers doze in the halls.
    const halls = shuffle([...Array(9).keys()].filter(h => h !== gateHall));
    for (let n = rnd(2, 5) + (g.level > 6 ? 1 : 0), i = 0; n > 0 && i < 40; i++) {
        const h = halls[i % halls.length];
        const t = randomIn(g, HALL(h % 3), HALL(Math.floor(h / 3)));
        if (!t) continue;
        g.spawnEnemy(t.x, t.y);
        const e = g.enemies[g.enemies.length - 1];
        Object.assign(e, { keepRole: 'sleeper', asleep: true, aware: false });
        n--;
    }

    // Checks: the stairs, the vault and every bell reachable; sentries away from bells; the start unseen.
    const reach = g.reachableTileSet(start.x, start.y);
    if (!reach.has(`${g.stairs.x},${g.stairs.y}`) || !reach.has(`${vault.x},${vault.y}`)) return false;
    if (!bells.every(b => DIRS4.some(([dx, dy]) => reach.has(`${b.x + dx},${b.y + dy}`)))) return false;
    const sentries = g.enemies.filter(e => e.keepRole === 'sentry');
    if (sentries.length < 2 || g.enemies.filter(e => e.keepRole === 'sleeper').length < 2) return false;
    if (sentries.some(e => bells.some(b => cheb(b, e) < 3))) return false;
    if (sentries.some(e => cheb(e, start) <= 1 || sightTiles(g, e).some(t => t.x === start.x && t.y === start.y))) return false;
    g.floorState = { rung: false, vault };
    return true;
}

export const keep = {
    id: 'keep',
    name: 'Sentry Keep',
    icon: '🏰',
    rule: 'Sentries patrol and sleepers doze. A sentry that sees you runs to ring an alarm bell.',
    counter: 'Stay out of their sight cones, strike sleepers first, or smash the bells.',
    minDepth: 3,
    weight: 10,
    sightTiles,

    generate(g) {
        for (let i = 0; i < 30; i++) {
            if (i > 0) g.clearFloorContents();
            if (tryGenerate(g)) return;
        }
        throw new Error('Sentry Keep: no valid layout');
    },

    // Sleepers sleep; sentries walk their loops, turn suspicious when they see someone, then raise the alarm.
    unawareTurn(g, e) {
        if (!e.keepRole) return false;
        if (e.keepRole !== 'sentry' || e.asleep) return true;
        const seen = spotted(g, e);
        if (e.keepState === 'suspicious') {
            if (seen) raiseAlarm(g, e);
            else e.keepState = 'patrol';
            return true;
        }
        if (seen) {
            e.keepState = 'suspicious';
            e.facing = facingOf(seen.x - e.x, seen.y - e.y);
            if (g.fog[e.y] && g.fog[e.y][e.x] === 2) g.logMessage(`${e.name} spots something...`, 'log-system');
            return true;
        }
        const loop = e.patrol || [];
        if (!loop.length) return true;
        if (e.x === loop[e.patrolIdx].x && e.y === loop[e.patrolIdx].y) e.patrolIdx = (e.patrolIdx + 1) % loop.length;
        if (!pathStep(g, e, loop[e.patrolIdx])) e.patrolIdx = (e.patrolIdx + 1) % loop.length;
        return true;
    },

    // An alarmed sentry runs for the nearest bell and rings it; with no bell left (or rung), it fights.
    enemyTurn(g, e) {
        if (e.keepRole !== 'sentry') return false;
        if (e.keepState === 'patrol' || e.keepState === 'suspicious') raiseAlarm(g, e); // hit, or noticed some other way
        if (e.keepState === 'alarm' && e.ai === 'rooted') e.keepState = 'fight';
        if (e.keepState !== 'alarm') return false;
        const bells = g.destructibles.filter(d => d.type === 'bell');
        if (g.floorState.rung || !bells.length) { e.keepState = 'fight'; return false; }
        const beside = bells.find(b => cheb(b, e) <= 1);
        if (beside) { ringBell(g, beside); return true; }
        // The nearest bell by walking distance (a bell behind the keep wall is far, however close it looks)
        const dist = walkDist(g, e);
        let goal = null, best = Infinity;
        for (const b of bells) for (const [dx, dy] of DIRS4) {
            const d = dist.get(`${b.x + dx},${b.y + dy}`);
            if (d !== undefined && d < best) { best = d; goal = { x: b.x + dx, y: b.y + dy }; }
        }
        if (!goal) { e.keepState = 'fight'; return false; } // no bell it can reach: fight instead
        pathStep(g, e, goal);
        return true;
    },

    // Bells take two hits to smash.
    hitObject(g, d) {
        if (d.type !== 'bell') return false;
        d.hp = (d.hp || 1) - 1;
        sfx.playHit();
        g.spawnDamageNumber(d.x, d.y, d.hp > 0 ? `${d.hp}` : 'SMASH', '#fbbf24');
        if (d.hp > 0) { g.logMessage('The bell dents. One more hit.', 'log-system'); return true; }
        g.destructibles.splice(g.destructibles.indexOf(d), 1);
        g.map[d.y][d.x] = TILE.FLOOR;
        if (g.spawnShards) g.spawnShards(d.x, d.y, '#b45309');
        g.logMessage('The bell is smashed. It will never ring.', 'log-system');
        return true;
    },

    hud(g) {
        return g.floorState.rung ? 'Alarm raised' : 'Unseen';
    },

    // Sight cones of the sentries you can see: amber, stronger with an eye-dot when suspicious.
    renderOverlay(g, ctx, ox, oy, T) {
        for (const e of g.enemies) {
            if (e.keepRole !== 'sentry' || !g.fog[e.y] || g.fog[e.y][e.x] !== 2) continue;
            const sus = e.keepState === 'suspicious';
            for (const t of sightTiles(g, e)) {
                if (!g.fog[t.y][t.x]) continue;
                const px = t.x * T + ox, py = t.y * T + oy;
                ctx.fillStyle = sus ? 'rgba(251, 191, 36, 0.28)' : 'rgba(251, 191, 36, 0.16)';
                ctx.fillRect(px, py, T, T);
                if (sus) { ctx.fillStyle = 'rgba(120, 53, 15, 0.7)'; ctx.beginPath(); ctx.arc(px + T / 2, py + T / 2, 2, 0, Math.PI * 2); ctx.fill(); }
            }
        }
    },

    minimapOverlay(g, ctx, scale) {
        ctx.fillStyle = '#fbbf24';
        for (const d of g.destructibles) if (d.type === 'bell' && g.fog[d.y] && g.fog[d.y][d.x]) ctx.fillRect(d.x * scale - 1, d.y * scale - 1, scale + 2, scale + 2);
    },
};
