// Old Mine Rails (spec floor 6): straight rail lines through an old mine. Bump an ore cart from behind
// and it rolls until something stops it, hurting and shoving everyone in its path. Levers flip the
// junctions where lines cross. Foes shove carts too, after a 2-turn wind-up you can see coming.
import { TILE, PUSH_LANDING } from '../terrain.js';
import { sfx } from '../audio.js';
import { shuffled } from '../data.js';

export const CART_STEPS = 60;
export const WINDUP = 2;
export const VEIN_HITS = 3;
const CART_ENEMY_DMG = 14, CART_ALLY_DMG = 10;
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const NEAR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const ARROW = { '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' };

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const objAt = (g, x, y) => g.destructibles.find(d => d.x === x && d.y === y);
const isRail = (g, x, y) => !!(g.map[y] && g.map[y][x] === TILE.RAIL);
// Rail or something sitting on rail (a cart, a barrel), for drawing the track under it.
const railish = (g, x, y) => isRail(g, x, y) || !!(g.map[y] && g.map[y][x] === TILE.BREAKABLE && (objAt(g, x, y) || {}).under === TILE.RAIL);

function actorAt(g, x, y) {
    if (g.player.x === x && g.player.y === y && g.player.hp > 0) return g.player;
    return g.enemies.find(e => !e.dying && e.x === x && e.y === y)
        || (g.allies || []).find(a => !a.down && a.x === x && a.y === y) || null;
}

function stairsReachable(g) {
    return g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`);
}

// The tiles a cart passes rolling from where it stands, in order (its own tile excluded), and why it stops.
export function cartPath(g, cart, dx, dy) {
    const junctions = (g.floorState && g.floorState.junctions) || {};
    const path = [];
    let x = cart.x, y = cart.y, dir = [dx, dy];
    for (;;) {
        if (path.length >= CART_STEPS) return { path, stop: 'limit' };
        const nx = x + dir[0], ny = y + dir[1];
        const d = g.map[ny] && g.map[ny][nx] === TILE.BREAKABLE ? objAt(g, nx, ny) : null;
        if (d && d.type === 'cart' && d !== cart) return { path, stop: 'cart' }; // on a loop it may pass its own start
        if (d && d.type === 'barrel' && d.under === TILE.RAIL) return { path, stop: 'barrel', barrel: { x: nx, y: ny } };
        if (!isRail(g, nx, ny) && !(nx === cart.x && ny === cart.y)) {
            const t = g.map[ny] && g.map[ny][nx];
            return { path, stop: t === undefined || t === TILE.WALL ? 'wall' : 'end' };
        }
        path.push({ x: nx, y: ny });
        x = nx; y = ny;
        const j = junctions[`${x},${y}`];
        if (j) {
            const out = j.exits[j.exit];
            if (out && !(out[0] === -dir[0] && out[1] === -dir[1])) dir = out; // an exit pointing back: carry straight on
        }
    }
}

// Shove an actor one tile to either side of the cart's travel. False when neither side is free.
function shoveAside(g, a, dx, dy) {
    const sides = dx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
    if (Math.random() < 0.5) sides.reverse();
    for (const [sx, sy] of sides) {
        if (a !== g.player) {
            const r = g.pushActor(a, sx, sy, 'an ore cart');
            if (r === 'moved' || r === 'fell') return true;
            continue;
        }
        const nx = a.x + sx, ny = a.y + sy, t = g.map[ny] && g.map[ny][nx];
        if (!PUSH_LANDING.has(t) && t !== TILE.RAIL) continue;
        if (actorAt(g, nx, ny)) continue;
        const from = { x: a.x, y: a.y };
        a.x = nx; a.y = ny;
        if (g.enterTile) g.enterTile(a, { from });
        return true;
    }
    return false;
}

function hitActor(g, a) {
    if (a === g.player) {
        g.lastAttacker = 'an ore cart';
        const dmg = g.damagePlayer(g.hazardDamage(CART_ALLY_DMG));
        g.triggerHitFlash(g.player); g.resetGhostDelay(g.player);
        g.spawnDamageNumber(a.x, a.y, `-${dmg}`, '#fb7185');
        g.logMessage(`An ore cart slams into you for ${dmg}!`, 'log-combat-enemy');
    } else if (a.type === 'companion') {
        const dmg = g.damageCompanion(a, g.terrainHazardDamage(CART_ALLY_DMG), 'an ore cart');
        if (dmg > 0) g.spawnDamageNumber(a.x, a.y, `-${dmg}`, '#fb7185');
    } else {
        const dmg = g.terrainHazardDamage(CART_ENEMY_DMG);
        a.hp -= dmg;
        if (a.hp <= 0) a.killedBy = 'an ore cart';
        g.triggerHitFlash(a); g.resetGhostDelay(a);
        g.spawnDamageNumber(a.x, a.y, `-${dmg}`, '#fbbf24');
    }
}

export function rollCart(g, cart, dx, dy) {
    const { path, stop, barrel } = cartPath(g, cart, dx, dy);
    let cx = cart.x, cy = cart.y, blocked = false;
    for (const p of path) {
        const a = actorAt(g, p.x, p.y);
        if (a) {
            hitActor(g, a);
            const crushed = a !== g.player && a.type !== 'companion' && a.hp <= 0;
            if (!crushed && !shoveAside(g, a, p.x - cx, p.y - cy)) { blocked = true; break; }
        }
        g.map[cy][cx] = cart.under;
        cx = p.x; cy = p.y;
        g.map[cy][cx] = TILE.BREAKABLE;
        cart.x = cx; cart.y = cy;
    }
    if (path.length) {
        g.triggerCameraShake(6, 160);
        sfx.playHit();
    }
    if (!blocked && stop === 'barrel' && barrel) g.breakDestructibleAt(barrel.x, barrel.y, null);
    g.checkEnemyDeaths();
    if (g.player.hp <= 0) g.handleGameOver();
    return path.length;
}

// Tiles on the paths of carts a foe is winding up to shove, for the warning line and for foes to dodge.
export function telegraph(g) {
    const out = [];
    for (const c of g.destructibles) {
        if (c.type !== 'cart' || !c.windup || !c.dir) continue;
        for (const t of cartPath(g, c, c.dir[0], c.dir[1]).path) out.push({ ...t, cart: c });
    }
    return out;
}

// Lay one straight line of rail. Crossing a perpendicular line is allowed; anything else that is
// not rock or floor, and the start, stairs, chests and shrines, rule the line out.
function layLine(g, lines, want = null) {
    for (let tries = 0; tries < 80; tries++) {
        let axis, c, s, len;
        if (want) {
            ({ axis } = want);
            const other = want.cross;
            c = rnd(other.s + 2, other.s + other.len - 2);
            len = rnd(14, 30);
            s = Math.max(3, Math.min(56 - len, other.c - rnd(2, len - 2)));
        } else {
            axis = Math.random() < 0.5 ? 'h' : 'v';
            c = rnd(4, 55); len = rnd(14, 30); s = rnd(3, 56 - len);
        }
        const tiles = [];
        let ok = true;
        for (let i = 0; i <= len && ok; i++) {
            const x = axis === 'h' ? s + i : c, y = axis === 'h' ? c : s + i;
            const t = g.map[y][x];
            const crossing = t === TILE.RAIL && lines.some(l => l.axis !== axis && (axis === 'h' ? l.c === x : l.c === y));
            if (!(t === TILE.WALL || t === TILE.FLOOR || crossing)) ok = false;
            else if ((g.player.x === x && g.player.y === y) || (g.stairs.x === x && g.stairs.y === y)) ok = false;
            else if (g.chests.some(o => o.x === x && o.y === y) || (g.shrines || []).some(o => o.x === x && o.y === y)) ok = false;
            else if ((g.captives || []).some(o => o.x === x && o.y === y)) ok = false;
            // no rail running alongside another one
            else if (!crossing && DIRS4.some(([dx, dy]) => isRail(g, x + dx, y + dy) && !lines.some(l => l.axis !== axis && (axis === 'h' ? l.c === x + dx : l.c === y + dy)))) ok = false;
            tiles.push({ x, y });
        }
        if (!ok) continue;
        for (const t of tiles) g.map[t.y][t.x] = TILE.RAIL;
        const line = { axis, c, s, len };
        lines.push(line);
        return line;
    }
    return null;
}

function freeRail(g, x, y) {
    return isRail(g, x, y) && !actorAt(g, x, y) && !(g.itemsOnGround || []).some(i => i.x === x && i.y === y)
        && !(g.floorState.junctions[`${x},${y}`]) && cheb({ x, y }, g.player) > 2;
}

// The stairs reachable, and every lever beside reachable ground.
function staysOpen(g) {
    const reach = g.reachableTileSet(g.player.x, g.player.y);
    if (!reach.has(`${g.stairs.x},${g.stairs.y}`)) return false;
    return g.destructibles.every(d => d.type !== 'lever' || DIRS4.some(([dx, dy]) => reach.has(`${d.x + dx},${d.y + dy}`)));
}

function tryPlace(g, x, y, obj) {
    g.map[y][x] = TILE.BREAKABLE;
    g.destructibles.push(obj);
    if (staysOpen(g)) return true;
    g.destructibles.splice(g.destructibles.indexOf(obj), 1);
    g.map[y][x] = obj.under !== undefined ? obj.under : TILE.FLOOR;
    return false;
}

function tryGenerate(g) {
    g.generateDungeon();
    g.routeModifier = null;
    if (!stairsReachable(g)) return false;
    g.floorState = { junctions: {}, lines: 0 };
    const lines = [];
    const first = layLine(g, lines);
    if (!first || !layLine(g, lines, { axis: first.axis === 'h' ? 'v' : 'h', cross: first })) return false;
    for (let n = rnd(1, 3); n > 0; n--) layLine(g, lines);
    if (lines.length < 3) return false;
    g.floorState.lines = lines.length;

    // Junctions where lines cross, each with a lever beside it.
    for (const h of lines.filter(l => l.axis === 'h')) for (const v of lines.filter(l => l.axis === 'v')) {
        const x = v.c, y = h.c;
        if (x < h.s || x > h.s + h.len || y < v.s || y > v.s + v.len) continue;
        const exits = DIRS4.filter(([dx, dy]) => isRail(g, x + dx, y + dy));
        const key = `${x},${y}`;
        g.floorState.junctions[key] = { exits, exit: rnd(0, exits.length - 1) };
        let placed = false;
        for (const [dx, dy] of shuffled(NEAR8)) {
            const lx = x + dx, ly = y + dy, t = g.map[ly] && g.map[ly][lx];
            if (lx < 1 || ly < 1 || lx > 58 || ly > 58 || (t !== TILE.FLOOR && t !== TILE.WALL) || objAt(g, lx, ly) || actorAt(g, lx, ly)) continue;
            if (g.chests.some(o => o.x === lx && o.y === ly) || (g.stairs.x === lx && g.stairs.y === ly)) continue;
            const lever = { x: lx, y: ly, type: 'lever', junction: key, onWall: t === TILE.WALL, under: t };
            if (tryPlace(g, lx, ly, lever)) { placed = true; break; }
        }
        if (!placed) delete g.floorState.junctions[key];
    }
    if (!Object.keys(g.floorState.junctions).length) return false;

    // Carts and barrels on the rails.
    const rails = [];
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (isRail(g, x, y)) rails.push({ x, y });
    const place = (count, type) => {
        let n = 0;
        for (let tries = 0; n < count && tries < 120; tries++) {
            const r = rails[Math.floor(Math.random() * rails.length)];
            if (!freeRail(g, r.x, r.y)) continue;
            if (tryPlace(g, r.x, r.y, { x: r.x, y: r.y, type, under: TILE.RAIL })) n++;
        }
        return n;
    };
    if (place(rnd(3, 5), 'cart') < 3) return false;
    place(rnd(0, 2), 'barrel');

    // Ore veins in the rock beside open ground.
    const reach = g.reachableTileSet(g.player.x, g.player.y);
    const veins = [];
    for (let y = 1; y < g.mapHeight - 1; y++) for (let x = 1; x < g.mapWidth - 1; x++) {
        if (g.map[y][x] === TILE.WALL && DIRS4.some(([dx, dy]) => reach.has(`${x + dx},${y + dy}`))) veins.push({ x, y });
    }
    let n = 0;
    for (let want = rnd(3, 6); n < want && veins.length; ) {
        const [v] = veins.splice(Math.floor(Math.random() * veins.length), 1);
        if (NEAR8.some(([dx, dy]) => (objAt(g, v.x + dx, v.y + dy) || {}).type === 'ore_vein')) continue;
        g.map[v.y][v.x] = TILE.BREAKABLE;
        g.destructibles.push({ x: v.x, y: v.y, type: 'ore_vein', hp: VEIN_HITS, under: TILE.WALL });
        n++;
    }
    return n >= 3;
}

// Rails and sleepers along the axes of the neighbouring track, and a junction's exit arrow.
function drawTrack(g, ctx, x, y, px, py, T) {
    const h = railish(g, x - 1, y) || railish(g, x + 1, y), v = railish(g, x, y - 1) || railish(g, x, y + 1);
    const axes = h || v ? [h && 'h', v && 'v'].filter(Boolean) : ['h'];
    for (const a of axes) {
        ctx.fillStyle = '#5b3a1e';
        for (let k = 0; k < 3; k++) {
            const o = T * (0.17 + k * 0.33);
            if (a === 'h') ctx.fillRect(px + o - 2, py + T * 0.2, 4, T * 0.6); else ctx.fillRect(px + T * 0.2, py + o - 2, T * 0.6, 4);
        }
        ctx.fillStyle = '#9ca3af';
        if (a === 'h') { ctx.fillRect(px, py + T * 0.3, T, 2); ctx.fillRect(px, py + T * 0.68, T, 2); }
        else { ctx.fillRect(px + T * 0.3, py, 2, T); ctx.fillRect(px + T * 0.68, py, 2, T); }
    }
    const j = g.floorState && g.floorState.junctions && g.floorState.junctions[`${x},${y}`];
    if (j && j.exits[j.exit]) {
        const [dx, dy] = j.exits[j.exit], cx = px + T / 2, cy = py + T / 2, r = T * 0.3;
        ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + dx * r, cy + dy * r);
        ctx.lineTo(cx - dx * r * 0.4 + dy * r * 0.6, cy - dy * r * 0.4 + dx * r * 0.6);
        ctx.lineTo(cx - dx * r * 0.4 - dy * r * 0.6, cy - dy * r * 0.4 - dx * r * 0.6);
        ctx.closePath(); ctx.fill(); ctx.stroke();
    }
}

export const rails = {
    id: 'rails',
    name: 'Old Mine Rails',
    icon: '⛏️',
    rule: 'Bump an ore cart from behind and it rolls until it hits something, hurting everyone in its path.',
    counter: 'Line carts up on foes. Levers flip junctions. Ore veins pay out after 3 hits.',
    minDepth: 3,
    weight: 8,
    cartPath, rollCart, telegraph,

    generate(g) {
        for (let i = 0; i < 40; i++) {
            if (i > 0) g.clearFloorContents();
            if (tryGenerate(g)) return;
        }
        throw new Error('Old Mine Rails: no valid layout');
    },

    // Carts, levers and ore veins. Blasts (no bumper) leave all three alone.
    hitObject(g, d, by) {
        if (d.type !== 'cart' && d.type !== 'lever' && d.type !== 'ore_vein') return false;
        if (!by) return true;
        if (d.type === 'cart') {
            if (cheb(by, d) > 1) return true;
            const dx = Math.sign(d.x - by.x), dy = Math.sign(d.y - by.y);
            if ((dx && dy) || !isRail(g, d.x + dx, d.y + dy)) {
                // A stuck cart may never seal the floor: with no way round to the stairs, heave it off the rails
                if (!g.reachableTileSet(by.x, by.y).has(`${g.stairs.x},${g.stairs.y}`)) {
                    g.destructibles.splice(g.destructibles.indexOf(d), 1);
                    g.map[d.y][d.x] = d.under;
                    sfx.playHit();
                    g.logMessage('You heave the stuck cart off the rails.', 'log-system');
                    return true;
                }
                g.logMessage("The cart won't roll that way.", 'log-system');
                return true;
            }
            g.logMessage('The ore cart rumbles down the rails!', 'log-system');
            rollCart(g, d, dx, dy);
            return true;
        }
        if (d.type === 'lever') {
            const j = g.floorState.junctions[d.junction];
            if (!j) return true;
            j.exit = (j.exit + 1) % j.exits.length;
            sfx.playHit();
            g.logMessage(`The junction now sends carts ${ARROW[j.exits[j.exit].join(',')]}.`, 'log-system');
            return true;
        }
        d.hp = (d.hp || 1) - 1;
        sfx.playHit();
        if (g.spawnShards) g.spawnShards(d.x, d.y, '#facc15');
        if (d.hp > 0) { g.logMessage(`The ore vein cracks. ${d.hp === 1 ? 'One more hit.' : `${d.hp} more hits.`}`, 'log-system'); return true; }
        g.destructibles.splice(g.destructibles.indexOf(d), 1);
        g.map[d.y][d.x] = TILE.FLOOR;
        g.dropGoldAt(d.x, d.y, 20 + g.level * 6);
        g.logMessage('The ore vein gives up its gold.', 'log-loot');
        return true;
    },

    // Foes step off a winding cart's path, and shove a cart lined up on the party after a wind-up.
    enemyTurn(g, e) {
        if (!e.aware) return false;
        const tele = telegraph(g);
        const onPath = (x, y) => tele.some(t => t.x === x && t.y === y);
        if (onPath(e.x, e.y)) {
            for (const [dx, dy] of NEAR8) {
                const x = e.x + dx, y = e.y + dy, t = g.map[y] && g.map[y][x];
                if ((t !== TILE.FLOOR && t !== TILE.RAIL) || onPath(x, y) || actorAt(g, x, y)) continue;
                if (g.floorEnemyStep(e, { x, y })) return true;
            }
            return false;
        }
        if (e.isBoss) return false;
        for (const c of g.destructibles) {
            if (c.type !== 'cart' || c.windup || Math.abs(c.x - e.x) + Math.abs(c.y - e.y) !== 1) continue;
            const dx = c.x - e.x, dy = c.y - e.y;
            if (!isRail(g, c.x + dx, c.y + dy)) continue;
            const party = g.getStandingParty ? g.getStandingParty() : [g.player];
            const { path } = cartPath(g, c, dx, dy);
            if (!path.some(p => party.some(m => m && !m.down && m.x === p.x && m.y === p.y))) continue;
            if (Math.random() >= 0.5) continue;
            c.windup = WINDUP; c.dir = [dx, dy];
            if (g.fog[e.y] && g.fog[e.y][e.x] === 2) g.logMessage(`${e.name} shoves an ore cart!`, 'log-combat-enemy');
            return true;
        }
        return false;
    },

    onTurn(g) {
        for (const c of g.destructibles.filter(d => d.type === 'cart' && d.windup)) {
            c.windup--;
            if (c.windup > 0) continue;
            const [dx, dy] = c.dir || [0, 0];
            delete c.windup; delete c.dir;
            if (g.fog[c.y] && g.fog[c.y][c.x]) g.logMessage('An ore cart thunders down the rails!', 'log-combat-enemy');
            rollCart(g, c, dx, dy);
        }
    },

    hud(g) {
        return `Carts ${g.destructibles.filter(d => d.type === 'cart').length}`;
    },

    // Track, carts, levers and ore veins. False for anything else, which the engine draws.
    drawTile(g, ctx, tile, x, y, px, py, T, variant) {
        const floorBg = () => ctx.drawImage(g.textures.floorCanvas, (variant % 4) * T, 0, T, T, px, py, T, T);
        const wallBg = () => ctx.drawImage(g.textures.wallCanvas, (variant % 3) * T, 0, T, T, px, py, T, T);
        if (tile === TILE.RAIL) { floorBg(); drawTrack(g, ctx, x, y, px, py, T); return true; }
        if (tile !== TILE.BREAKABLE) return false;
        const d = objAt(g, x, y);
        if (!d || (d.type !== 'cart' && d.type !== 'lever' && d.type !== 'ore_vein')) return false;
        ctx.save();
        if (d.type === 'cart') { // an iron tub of ore on two wheels
            floorBg(); drawTrack(g, ctx, x, y, px, py, T);
            ctx.fillStyle = '#44403c'; ctx.fillRect(px + T * 0.16, py + T * 0.26, T * 0.68, T * 0.42);
            ctx.strokeStyle = '#a8a29e'; ctx.lineWidth = 1.5; ctx.strokeRect(px + T * 0.16, py + T * 0.26, T * 0.68, T * 0.42);
            ctx.fillStyle = '#facc15';
            for (const [ax, ay] of [[0.32, 0.3], [0.5, 0.26], [0.66, 0.31]]) { ctx.beginPath(); ctx.arc(px + T * ax, py + T * ay, T * 0.07, 0, Math.PI * 2); ctx.fill(); }
            ctx.fillStyle = '#1c1917';
            for (const ax of [0.3, 0.7]) { ctx.beginPath(); ctx.arc(px + T * ax, py + T * 0.74, T * 0.09, 0, Math.PI * 2); ctx.fill(); }
            if (d.windup) { ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, T - 4, T - 4); }
        } else if (d.type === 'lever') { // a stick in a base, leaning toward the way its junction sends carts
            if (d.onWall) wallBg(); else floorBg();
            const j = g.floorState.junctions[d.junction];
            const ang = j ? (j.exit / Math.max(1, j.exits.length - 1) - 0.5) * 1.2 : 0;
            ctx.fillStyle = '#57534e'; ctx.fillRect(px + T * 0.3, py + T * 0.68, T * 0.4, T * 0.14);
            ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 3; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(px + T / 2, py + T * 0.7);
            ctx.lineTo(px + T / 2 + Math.sin(ang) * T * 0.38, py + T * 0.7 - Math.cos(ang) * T * 0.38); ctx.stroke();
            ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(px + T / 2 + Math.sin(ang) * T * 0.38, py + T * 0.7 - Math.cos(ang) * T * 0.38, T * 0.08, 0, Math.PI * 2); ctx.fill();
        } else { // ore vein: rock with gold flecks, cracked once struck
            wallBg();
            ctx.fillStyle = '#facc15';
            for (const [ax, ay, r] of [[0.3, 0.35, 0.07], [0.62, 0.28, 0.05], [0.5, 0.62, 0.08], [0.25, 0.72, 0.04], [0.75, 0.66, 0.05]]) {
                ctx.beginPath(); ctx.arc(px + T * ax, py + T * ay, T * r, 0, Math.PI * 2); ctx.fill();
            }
            if (d.hp < VEIN_HITS) {
                ctx.strokeStyle = '#0c0a09'; ctx.lineWidth = 1.5; ctx.beginPath();
                ctx.moveTo(px + T * 0.2, py + T * 0.2); ctx.lineTo(px + T * 0.45, py + T * 0.48); ctx.lineTo(px + T * 0.4, py + T * 0.8);
                if (d.hp < VEIN_HITS - 1) { ctx.moveTo(px + T * 0.45, py + T * 0.48); ctx.lineTo(px + T * 0.82, py + T * 0.4); }
                ctx.stroke();
            }
        }
        ctx.restore();
        return true;
    },

    // A winding cart's path: a dashed red line with an arrowhead where it will stop.
    renderOverlay(g, ctx, ox, oy, T) {
        const still = g.settings && g.settings.reduceMotion;
        for (const c of g.destructibles) {
            if (c.type !== 'cart' || !c.windup || !c.dir) continue;
            const { path } = cartPath(g, c, c.dir[0], c.dir[1]);
            if (!path.length) continue;
            ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
            ctx.lineDashOffset = still ? 0 : -Date.now() * 0.02;
            ctx.beginPath(); ctx.moveTo(c.x * T + ox + T / 2, c.y * T + oy + T / 2);
            for (const p of path) ctx.lineTo(p.x * T + ox + T / 2, p.y * T + oy + T / 2);
            ctx.stroke(); ctx.setLineDash([]);
            const end = path[path.length - 1], prev = path.length > 1 ? path[path.length - 2] : c;
            const dx = Math.sign(end.x - prev.x), dy = Math.sign(end.y - prev.y);
            const ex = end.x * T + ox + T / 2, ey = end.y * T + oy + T / 2, r = T * 0.32;
            ctx.fillStyle = '#ef4444'; ctx.beginPath();
            ctx.moveTo(ex + dx * r, ey + dy * r);
            ctx.lineTo(ex - dx * r * 0.3 + dy * r * 0.7, ey - dy * r * 0.3 + dx * r * 0.7);
            ctx.lineTo(ex - dx * r * 0.3 - dy * r * 0.7, ey - dy * r * 0.3 - dx * r * 0.7);
            ctx.closePath(); ctx.fill();
        }
    },

    minimapOverlay(g, ctx, scale) {
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) {
            if (!g.fog[y][x] || !railish(g, x, y)) continue;
            const cart = objAt(g, x, y);
            ctx.fillStyle = cart && cart.type === 'cart' ? '#facc15' : '#92400e';
            ctx.fillRect(x * scale, y * scale, scale, scale);
        }
    },
};
