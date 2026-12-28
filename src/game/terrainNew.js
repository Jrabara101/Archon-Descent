// Stage 3 terrain: slick ice and the walk planner that knows about slides, timed tiles (light beams,
// charged tiles), living flesh, crystals that bounce shots, and the general terrain any biome can have
// (tall grass, shallow water, oil, rubble, arrow plates).
// Tiles and shared rules live in terrain.js; this mixin holds what the new tiles do.
import { sfx } from './audio.js';
import { shuffled } from './data.js';
import { TILE, FLAMMABLE_TILES, resistsTile, terrainPhase } from './terrain.js';

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const DIRS4 = DIRS8.slice(0, 4);

export const ICE_PATCHES = [4, 7];      // per floor
export const ICE_PATCH_SIZE = [6, 12];  // tiles
export const ARENA_ICE_SIZE = [3, 5];
export const BEAM_LENGTH = [4, 8];
export const FLESH_HEAL = 0.04;         // share of max HP a foe regains each turn on flesh
export const BOUNCE_MULT = 0.75;        // a shot off a crystal
export const ENEMY_BOUNCE_RANGE = 7;    // the longest bounce an archer tries, through the crystal
export const CRYSTAL_SIGHT = 4;         // tiles a crystal in view shows round its corner
export const GRASS_SIGHT = 2;           // anyone in tall grass is seen from this close
export const PLATE_RESET = 5;           // turns before an arrow plate fires again
const PLATE_REACH = [3, 8];             // tiles from the launcher to its plate
export const NEW_HAZARD_CHANCE = 0.5;   // a trap spot in a new biome's arena is its own hazard
const SLIDE_LIMIT = 60;

// The hazard rolled at a trap spot in the four old biomes. These chances are the ones the game always had.
const OLD_HAZARD = {
    forges: { room: 0.5, cavern: 0.4 },
    void: { room: 0.5, cavern: 0.4 },
    drowned: { room: 0.7, cavern: 0.6 },
};
// Never slid onto: solid tiles, the stairs, and tiles that act only when stepped on
const SLIDE_STOPS = new Set([TILE.WALL, TILE.STAIRS, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL, TILE.SWITCH, TILE.LADDER_DOWN, TILE.LADDER_UP]);
const WALK_BLOCK = new Set([TILE.WALL, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL]);

const rnd = ([lo, hi]) => lo + Math.floor(Math.random() * (hi - lo + 1));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const PUFFCAP = { type: 'puffcap', hp: 1, flammable: true };
const CRYSTAL = { type: 'crystal', hp: 2 };
const dropObject = props => (g, x, y) => { g.map[y][x] = TILE.BREAKABLE; g.destructibles.push({ x, y, ...props }); };
const dropBlob = (tile, size) => (g, x, y) => g.placeBlob(x, y, tile, rnd(size));

// One trap spot of a guardian's arena in each new biome
const ARENA_HAZARD = {
    frostbound: dropBlob(TILE.ICE, ARENA_ICE_SIZE),
    storm: dropBlob(TILE.CHARGED, [3, 5]),
    flesh: dropBlob(TILE.FLESH, [3, 5]),
    hallowed: (g, x, y) => g.placeBeam(x, y, [3, 5]),
    fungal: dropObject(PUFFCAP),
    prism: dropObject(CRYSTAL),
};

export const terrainNewMethods = {
    // ---------------------------------------------------------------- placement

    // One trap spot, themed to the biome. where: 'room' | 'cavern' | 'arena'. The old biomes keep
    // their exact chances and Math.random calls, so seeded floors never change.
    placeBiomeHazard(x, y, where = 'room') {
        const biome = this.textures.currentBiome;
        const arena = where === 'arena';
        const odds = OLD_HAZARD[biome];
        if (odds && (arena || Math.random() < odds[where])) {
            if (biome === 'forges') { if (arena) this.map[y][x] = TILE.LAVA; else this.placeLavaPatch(x, y); }
            else if (biome === 'void') { if (arena) this.map[y][x] = TILE.WEB; else this.placeWebPatch(x, y); }
            else if (arena) this.placeCurrent(x, y, 2);
            else this.placeCurrent(x, y);
            return;
        }
        if (arena && ARENA_HAZARD[biome] && Math.random() < NEW_HAZARD_CHANCE) { ARENA_HAZARD[biome](this, x, y); return; }
        this.placeSpike(x, y);
    },

    // The biome's own hazard, spread over a finished floor. Does nothing in the old biomes.
    placeBiomeFeatures(rooms = null) {
        const biome = this.textures.currentBiome;
        if (biome === 'frostbound') this.scatterBlobs(TILE.ICE, rnd(ICE_PATCHES), ICE_PATCH_SIZE, rooms);
        else if (biome === 'storm') this.scatterBlobs(TILE.CHARGED, rnd([4, 7]), [5, 9], rooms);
        else if (biome === 'flesh') this.scatterBlobs(TILE.FLESH, rnd([4, 7]), [6, 10], rooms);
        else if (biome === 'hallowed') this.scatterBeams(rnd([4, 7]), rooms);
        else if (biome === 'fungal' && this.floorType !== 'spores') this.scatterObjects(PUFFCAP, rnd([5, 8]), rooms); // the Spore Garden plants its own
        else if (biome === 'prism') this.scatterObjects(CRYSTAL, rnd([4, 7]), rooms);
    },

    // Put an object on a breakable tile, but only if the stairs stay reachable with it counted as a wall.
    tryPlaceObject(x, y, props) {
        const d = { x, y, ...props };
        this.map[y][x] = TILE.BREAKABLE;
        this.destructibles.push(d);
        if (this.reachableTileSet(this.player.x, this.player.y).has(`${this.stairs.x},${this.stairs.y}`)) return d;
        this.destructibles.pop();
        this.map[y][x] = TILE.FLOOR;
        return null;
    },

    // General terrain: 1-3 patches of random kinds on a standard floor, in any biome.
    scatterTerrain() {
        const kinds = [TILE.GRASS, TILE.SHALLOW, TILE.OIL, TILE.RUBBLE, TILE.PLATE];
        for (let n = rnd([1, 3]), tries = 0; n > 0 && tries < 60; tries++) {
            const at = this.randomOpenGround();
            if (!at) return;
            const kind = kinds[Math.floor(Math.random() * kinds.length)];
            if (kind === TILE.PLATE) { if (this.placePlate(at.x, at.y)) n--; continue; }
            // Grass may grow round a foe: that is where it lies in wait
            const cells = this.placeBlob(at.x, at.y, kind, rnd([5, 10]), null, { foes: kind !== TILE.GRASS });
            if (cells.length >= 5) n--;
            else cells.forEach(c => { this.map[c.y][c.x] = TILE.FLOOR; });
        }
    },

    // An arrow plate in open floor, with a launcher in the wall in line with it.
    placePlate(x, y) {
        const open = DIRS8.filter(([dx, dy]) => this.map[y + dy] && this.map[y + dy][x + dx] === TILE.FLOOR).length;
        if (open < 6) return false; // rooms only
        for (const i of shuffled([0, 1, 2, 3])) {
            const [dx, dy] = DIRS4[i];
            let k = 1;
            while (k <= PLATE_REACH[1] && this.map[y - dy * k] && !this.blocksLine(x - dx * k, y - dy * k)) k++;
            if (k < PLATE_REACH[0] || k > PLATE_REACH[1] || !this.map[y - dy * k] || this.map[y - dy * k][x - dx * k] !== TILE.WALL) continue;
            this.map[y][x] = TILE.PLATE;
            this.terrainPlates[`${x},${y}`] = { lx: x - dx * k, ly: y - dy * k, dx, dy, cd: 0, seen: false };
            return true;
        }
        return false;
    },

    scatterObjects(props, count, rooms = null) {
        for (let n = 0, tries = 0; n < count && tries < 40; tries++) {
            const at = this.randomOpenGround(rooms);
            if (at && cheb(at, this.player) > 2 && this.tryPlaceObject(at.x, at.y, props)) n++;
        }
    },

    // A straight line of beam tiles through (x, y). Lays nothing when there is no room for the shortest one.
    placeBeam(x, y, [lo, hi] = BEAM_LENGTH, bounds = null) {
        const inside = (cx, cy) => !bounds || (cx >= bounds.x && cx < bounds.x + bounds.w && cy >= bounds.y && cy < bounds.y + bounds.h);
        const want = rnd([lo, hi]);
        const [dx, dy] = Math.random() < 0.5 ? [1, 0] : [0, 1];
        const line = [];
        for (const s of [1, -1]) {
            for (let i = s === 1 ? 0 : 1; line.length < want; i++) {
                const cx = x + dx * i * s, cy = y + dy * i * s;
                if (!inside(cx, cy) || !this.isOpenGround(cx, cy)) break;
                line.push([cx, cy]);
            }
        }
        if (line.length < lo) return false;
        line.forEach(([cx, cy]) => { this.map[cy][cx] = TILE.BEAM; });
        return true;
    },

    scatterBeams(count, rooms = null) {
        for (let n = 0, tries = 0; n < count && tries < 40; tries++) {
            const at = this.randomOpenGround(rooms);
            if (at && this.placeBeam(at.x, at.y, BEAM_LENGTH, at.room)) n++;
        }
    },

    // Plain, empty floor that nothing stands on or waits at, away from the start and the stairs.
    isOpenGround(x, y, { foes = true } = {}) { // foes: a living foe counts as in the way
        if (!this.map[y] || this.map[y][x] !== TILE.FLOOR) return false;
        const p = { x, y };
        if (cheb(p, this.player) <= 1 || (this.stairs && cheb(p, this.stairs) <= 1)) return false;
        const at = o => o.x === x && o.y === y;
        return ![foes ? this.enemies : null, this.chests, this.shrines, this.itemsOnGround, this.captives, this.ambushTriggers, this.hordeTriggers].some(l => (l || []).some(at));
    },

    // Grow a patch of `tile` over open ground from (x, y). Returns the tiles it covers.
    placeBlob(x, y, tile, size, bounds = null, open = {}) {
        const inside = (cx, cy) => !bounds || (cx >= bounds.x && cx < bounds.x + bounds.w && cy >= bounds.y && cy < bounds.y + bounds.h);
        const cells = [];
        const edge = [[x, y]];
        while (edge.length && cells.length < size) {
            const [cx, cy] = edge.splice(Math.floor(Math.random() * edge.length), 1)[0];
            if (!inside(cx, cy) || !this.isOpenGround(cx, cy, open)) continue;
            this.map[cy][cx] = tile;
            cells.push({ x: cx, y: cy });
            for (const [dx, dy] of DIRS4) edge.push([cx + dx, cy + dy]);
        }
        return cells;
    },

    // An open spot in a random room (dungeons) or anywhere on the floor (caverns), or null.
    randomOpenGround(rooms = null) {
        for (let i = 0; i < 120; i++) {
            const r = rooms && rooms.length ? rooms[Math.floor(Math.random() * rooms.length)] : { x: 1, y: 1, w: this.mapWidth - 2, h: this.mapHeight - 2 };
            const x = r.x + Math.floor(Math.random() * r.w), y = r.y + Math.floor(Math.random() * r.h);
            if (this.isOpenGround(x, y)) return { x, y, room: rooms ? r : null };
        }
        return null;
    },

    scatterBlobs(tile, count, size, rooms = null) {
        for (let i = 0; i < count; i++) {
            const at = this.randomOpenGround(rooms);
            if (at) this.placeBlob(at.x, at.y, tile, rnd(size), at.room);
        }
    },

    // ---------------------------------------------------------------- slick ice

    slideBlocked(actor, x, y) {
        const t = this.map[y] && this.map[y][x];
        if (t === undefined || SLIDE_STOPS.has(t)) return true;
        const at = o => o !== actor && o.x === x && o.y === y;
        return (actor !== this.player && this.player.x === x && this.player.y === y)
            || (this.stairs && at(this.stairs))
            || this.enemies.some(e => !e.dying && at(e)) || (this.allies || []).some(at)
            || this.chests.some(c => !c.opened && at(c)) || this.shrines.some(at)
            || (this.captives || []).some(c => !c.rescued && at(c));
    },

    // Carry an actor standing on ice onward until something stops it or it is one tile past the ice.
    // Returns whether it moved. The tile it ends on applies as usual; an edge is a fall.
    slideOnIce(actor, dx, dy) {
        if ((!dx && !dy) || resistsTile(actor, TILE.ICE)) return false;
        const isHero = actor === this.player;
        const isEnemy = this.enemies.includes(actor);
        let moved = 0;
        while (this.map[actor.y][actor.x] === TILE.ICE && moved < SLIDE_LIMIT) {
            const nx = actor.x + dx, ny = actor.y + dy;
            if (this.slideBlocked(actor, nx, ny)) break;
            if (dx && dy && this.isDiagonalCornerSolid(nx, actor.y) && this.isDiagonalCornerSolid(actor.x, ny)) break;
            if (this.map[ny][nx] === TILE.CHASM) {
                const leads = !isEnemy && actor === ((this.getActiveLeader && this.getActiveLeader()) || this.player);
                if (isHero && !leads) break; // a hero who is only following never takes the party down
                actor.path = [];
                if (leads) this.dropPartyToNextFloor(isHero ? 'You slide off the edge!' : `${actor.name} slides off the edge!`, { fallDamage: isHero });
                else this.fallIntoChasm(actor, nx, ny, 'a slide off the edge');
                return true;
            }
            actor.x = nx; actor.y = ny;
            moved++;
            if (!isEnemy && (isHero || actor.type === 'companion') && this.pickupAllAt) this.pickupAllAt(nx, ny);
        }
        if (!moved) return false;
        this.spawnFootstepDust(actor.x, actor.y);
        if (isHero) this.logMessage('You slide across the ice!', 'log-system');
        else if (!isEnemy || (this.fog[actor.y] && this.fog[actor.y][actor.x] === 2)) this.logMessage(`${actor.name} slides across the ice!`, 'log-system');
        if (isEnemy) this.checkPlayerTrapTrigger(actor);
        this.enterTile(actor); // no `from`: the landing tile applies once and never starts a new slide
        if (!isEnemy && actor === ((this.getActiveLeader && this.getActiveLeader()) || this.player)) this.freeFromIce(actor);
        return true;
    },

    // Heat turns ice to shallow water.
    meltIce(x, y) {
        if (!this.map[y] || this.map[y][x] !== TILE.ICE) return false;
        this.map[y][x] = TILE.SHALLOW;
        return true;
    },

    // solid: shrines and objects, never walked onto. pause: closed chests and captives, which stop a
    // slide but can be opened (or freed) and then walked over.
    walkBlockers() {
        const keys = (...lists) => new Set(lists.flatMap(l => l || []).map(o => `${o.x},${o.y}`));
        return {
            solid: keys(this.shrines, this.destructibles),
            pause: keys((this.chests || []).filter(c => !c.opened), (this.captives || []).filter(c => !c.rescued)),
        };
    },

    // Where one step from (x, y) toward (dx, dy) ends, with real slide rules and nobody in the way.
    // Null when the step is not possible or drops off the floor.
    slideStep(x, y, dx, dy, blockers) {
        const solid = (cx, cy) => { const t = this.map[cy] && this.map[cy][cx]; return t === undefined || WALK_BLOCK.has(t) || blockers.solid.has(`${cx},${cy}`); };
        const pauses = (cx, cy) => blockers.pause.has(`${cx},${cy}`);
        const pinched = (cx, cy) => dx && dy && solid(cx + dx, cy) && solid(cx, cy + dy);
        const nx = x + dx, ny = y + dy;
        if (solid(nx, ny) || pinched(x, y) || this.map[ny][nx] === TILE.CHASM) return null;
        if (pauses(nx, ny)) return { x: nx, y: ny };
        let cx = nx, cy = ny;
        for (let i = 0; i < SLIDE_LIMIT && this.map[cy][cx] === TILE.ICE; i++) {
            const tx = cx + dx, ty = cy + dy;
            if (solid(tx, ty) || pauses(tx, ty) || SLIDE_STOPS.has(this.map[ty][tx]) || pinched(cx, cy)) break;
            if (this.map[ty][tx] === TILE.CHASM) return null;
            cx = tx; cy = ty;
        }
        return { x: cx, y: cy };
    },

    // Every tile a walker can come to rest on from `from`, and the moves between them.
    slideGraph(from) {
        const blockers = this.walkBlockers();
        const start = `${from.x},${from.y}`;
        const stops = new Set([start]), back = new Map();
        const queue = [{ x: from.x, y: from.y }];
        const stairs = this.stairs ? `${this.stairs.x},${this.stairs.y}` : null;
        for (let i = 0; i < queue.length; i++) {
            const c = queue[i], ck = `${c.x},${c.y}`;
            if (ck === stairs) continue; // the stairs leave the floor
            for (const [dx, dy] of DIRS8) {
                const s = this.slideStep(c.x, c.y, dx, dy, blockers);
                if (!s) continue;
                const k = `${s.x},${s.y}`;
                if (!back.has(k)) back.set(k, []);
                back.get(k).push(ck);
                if (!stops.has(k)) { stops.add(k); queue.push(s); }
            }
        }
        return { stops, back, stairs };
    },

    slideReachable(from) {
        return this.slideGraph(from).stops;
    },

    // Stops reachable from `from` that have no way on to the stairs, or null when all is well.
    iceTraps(from) {
        const { stops, back, stairs } = this.slideGraph(from);
        const good = new Set(stops.has(stairs) ? [stairs] : []);
        const queue = [...good];
        while (queue.length) for (const p of back.get(queue.pop()) || []) if (!good.has(p)) { good.add(p); queue.push(p); }
        const bad = [...stops].filter(k => !good.has(k));
        return bad.length ? bad.map(k => { const [x, y] = k.split(',').map(Number); return { x, y }; }) : null;
    },

    icePatches() {
        const seen = new Set(), out = [];
        for (let y = 0; y < this.mapHeight; y++) for (let x = 0; x < this.mapWidth; x++) {
            if (this.map[y][x] !== TILE.ICE || seen.has(`${x},${y}`)) continue;
            const patch = [], stack = [[x, y]];
            seen.add(`${x},${y}`);
            while (stack.length) {
                const [cx, cy] = stack.pop();
                patch.push({ x: cx, y: cy });
                for (const [dx, dy] of DIRS8) {
                    const k = `${cx + dx},${cy + dy}`;
                    if (!seen.has(k) && this.map[cy + dy] && this.map[cy + dy][cx + dx] === TILE.ICE) { seen.add(k); stack.push([cx + dx, cy + dy]); }
                }
            }
            out.push(patch);
        }
        return out;
    },

    // Remove ice patches, nearest to the trouble first, until every place a walker from `from` can stop
    // has a way to the stairs. Leaves the ice alone when it is not what blocks the way. Returns patches removed.
    clearIceTraps(from, into) {
        if (!this.stairs || this.stairs.x < 0) return 0;
        const patches = this.icePatches();
        if (!patches.length) return 0;
        const walk = this.reachableTileSet(from.x, from.y);
        if (!walk.has(`${this.stairs.x},${this.stairs.y}`)) return 0;
        let removed = 0;
        for (let bad = this.iceTraps(from); bad && patches.length; bad = this.iceTraps(from)) {
            const gap = patch => Math.min(...patch.map(c => Math.min(...bad.map(b => cheb(b, c)))));
            const gaps = patches.map(gap);
            const [patch] = patches.splice(gaps.indexOf(Math.min(...gaps)), 1);
            patch.forEach(c => { this.map[c.y][c.x] = into; });
            removed++;
        }
        return removed;
    },

    // Last step of generation: nothing new beside the start or the stairs, and no way to be trapped by ice.
    settleTerrain() {
        for (const p of [this.player, this.stairs]) {
            if (!p || p.x < 0) continue;
            for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) {
                if (!this.map[y] || !(this.map[y][x] >= TILE.ICE)) continue;
                this.map[y][x] = TILE.FLOOR;
                delete this.terrainPlates[`${x},${y}`];
            }
        }
        if (this.isBossArena) { // arenas place their hazards before the hero and the stairs
            this.destructibles = this.destructibles.filter(d => {
                if ((d.type !== 'puffcap' && d.type !== 'crystal') || (cheb(d, this.player) > 1 && cheb(d, this.stairs) > 1)) return true;
                if (this.map[d.y][d.x] === TILE.BREAKABLE) this.map[d.y][d.x] = TILE.FLOOR;
                return false;
            });
        }
        this.clearIceTraps(this.player, TILE.FLOOR);
    },

    // The floor can change under the ice (a smashed crate no longer stops a slide). Never leave the party stuck.
    freeFromIce(leader) {
        if (this.clearIceTraps(leader, TILE.SHALLOW)) this.logMessage('The ice cracks and melts away around you.', 'log-system');
    },

    // ---------------------------------------------------------------- timed tiles and flesh

    // End of a turn: the clock moves on, lit beams and live charged tiles strike everyone on them,
    // and flesh feeds the foes standing on it.
    tickTerrain() {
        this.terrainClock = (this.terrainClock || 0) + 1;
        const actors = [this.player, ...(this.allies || []), ...(this.enemies || [])].filter(a => a && !a.dying && !a.down && a.hp > 0);
        const hitNow = this._timedHits || new Set(); // already struck by stepping in this turn
        this._timedHits = null;
        if (terrainPhase('beam', this.terrainClock) === 'on') {
            actors.forEach(a => { if (this.map[a.y][a.x] === TILE.BEAM && !hitNow.has(a)) this.timedHit(a, 'beam'); });
        }
        if (terrainPhase('charged', this.terrainClock) === 'on') {
            const arc = this.arcTiles();
            actors.forEach(a => { if (arc.has(`${a.x},${a.y}`)) this.timedHit(a, 'charged'); });
        }
        this._timedHits = null;
        for (const p of Object.values(this.terrainPlates || {})) if (p.cd > 0) p.cd--;
        for (const e of this.enemies || []) {
            if (e.dying || e.hp <= 0 || e.isBoss || e.hp >= e.maxHp || this.map[e.y][e.x] !== TILE.FLESH) continue;
            const heal = Math.min(e.maxHp - e.hp, Math.max(1, Math.round(e.maxHp * FLESH_HEAL)));
            e.hp += heal;
            this.spawnDamageNumber(e.x, e.y, `+${heal}`, '#34d399');
        }
        this.checkEnemyDeaths();
    },

    // A beam (7, and a 2-turn burn) or an arc (9) strikes one actor. Guardians shrug both off.
    timedHit(actor, kind) {
        const beam = kind === 'beam';
        if (resistsTile(actor, beam ? TILE.BEAM : TILE.CHARGED)) return;
        if (!this._timedHits) this._timedHits = new Set();
        if (this._timedHits.has(actor)) return; // a fast foe can step in twice in one turn
        this._timedHits.add(actor);
        this.terrainStrike(actor, beam
            ? { base: 7, source: 'a light beam', color: '#fde68a', what: 'The light', verb: 'burns', burn: 2 }
            : { base: 9, source: 'a lightning arc', color: '#93c5fd', what: 'Lightning', verb: 'jolts' });
    },

    // Terrain damage to one actor, scaled with depth like every hazard. Pets and rescued allies come to no harm.
    terrainStrike(actor, { base, source, color, what, verb, burn = 0 }) {
        const seen = this.fog[actor.y] && this.fog[actor.y][actor.x] === 2;
        if (actor === this.player) {
            this.lastAttacker = source;
            const dmg = this.damagePlayer(this.hazardDamage(base));
            this.triggerHitFlash(actor); this.resetGhostDelay(actor);
            this.spawnDamageNumber(actor.x, actor.y, `-${dmg}`, color);
            this.logMessage(`${what} ${verb} you!`, 'log-combat-enemy');
            sfx.playHurt(); this.vibrate(50);
        } else if (this.enemies.includes(actor)) {
            const dmg = this.terrainHazardDamage(base);
            actor.hp -= dmg;
            if (actor.hp <= 0) actor.killedBy = source;
            this.triggerHitFlash(actor); this.resetGhostDelay(actor);
            this.spawnDamageNumber(actor.x, actor.y, `-${dmg}`, color);
            if (seen) this.logMessage(`${what} ${verb} ${actor.name}!`, 'log-combat-player');
        } else {
            if (actor.type !== 'companion') return;
            const dmg = this.damageCompanion(actor, this.terrainHazardDamage(base), source);
            if (dmg > 0) this.logMessage(`${what} ${verb} ${actor.name} for ${dmg}!`, 'log-combat-enemy');
        }
        if (burn && actor.hp > 0) this.applyStatus(actor, 'burn', burn, { source });
    },

    // Every tile a charged cluster's arc runs through: the clusters, and the water joined to them.
    arcTiles() {
        const wet = t => t === TILE.CHARGED || t === TILE.SHALLOW || t === TILE.CURRENT;
        const seen = new Set(), stack = [];
        for (let y = 0; y < this.mapHeight; y++) for (let x = 0; x < this.mapWidth; x++) {
            if (this.map[y][x] === TILE.CHARGED) { seen.add(`${x},${y}`); stack.push([x, y]); }
        }
        while (stack.length) {
            const [x, y] = stack.pop();
            for (const [dx, dy] of DIRS8) {
                const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
                if (seen.has(k) || !this.map[ny] || !wet(this.map[ny][nx])) continue;
                seen.add(k); stack.push([nx, ny]);
            }
        }
        return seen;
    },

    // ---------------------------------------------------------------- tall grass

    // Can viewer not see actor? Tall grass hides whoever stands in it from beyond 2 tiles, except
    // guardians, foes already in the fight, and anyone who attacked in the last 2 turns.
    actorHidden(actor, viewer) {
        if (!actor || !viewer || !this.map[actor.y] || this.map[actor.y][actor.x] !== TILE.GRASS) return false;
        if (actor.isBoss || (actor.revealedUntil || 0) > (this.terrainClock || 0)) return false;
        if (actor.aware && this.enemies.includes(actor)) return false;
        return cheb(actor, viewer) > GRASS_SIGHT;
    },

    // A foe on a lit tile that the party can actually make out.
    foeVisible(e) {
        const lit = this.fog[e.y] ? this.fog[e.y][e.x] : 0;
        if (e.under) return false;
        if (e.isBoss && lit === 1 && this.behindCaps(e)) return true;
        if (lit !== 2) return false;
        if (this.map[e.y][e.x] !== TILE.GRASS) return true;
        const party = this.getStandingParty ? this.getStandingParty() : [this.player];
        return !party.length || party.some(m => !this.actorHidden(e, m));
    },

    // Only puffcaps stand between someone in the party and this foe: they are too low to hide a guardian.
    behindCaps(e) {
        const cap = t => this.destructibles.some(d => d.type === 'puffcap' && d.x === t.x && d.y === t.y);
        const party = this.getStandingParty ? this.getStandingParty() : [this.player];
        return party.some(m => this.traceLine(m.x, m.y, e.x, e.y).every(t => !this.blocksLine(t.x, t.y) || cap(t)));
    },

    revealActor(actor) {
        if (actor) actor.revealedUntil = (this.terrainClock || 0) + 2;
    },

    // A chasing foe that can no longer see anyone goes looking where it last saw them.
    loseInGrass(enemy) {
        if (!enemy.aware || enemy.isBoss || enemy.boundToBoss || this.map[this.player.y][this.player.x] !== TILE.GRASS) return false;
        const party = this.getStandingParty ? this.getStandingParty() : [this.player];
        if (!party.length || !party.every(m => this.actorHidden(m, enemy))) return false;
        enemy.aware = false;
        enemy.search = { x: this.player.x, y: this.player.y, wait: 2 };
        if (this.foeVisible(enemy)) this.logMessage(`${enemy.name} loses sight of you.`, 'log-system');
        return true;
    },

    // ---------------------------------------------------------------- water and oil

    // Water puts out anyone burning.
    douse(actor) {
        if (!actor.statuses || !actor.statuses.some(s => s.type === 'burn')) return;
        actor.statuses = actor.statuses.filter(s => s.type !== 'burn');
        if (this.fog[actor.y] && this.fog[actor.y][actor.x] === 2) this.logMessage(actor === this.player ? 'The water puts out the flames.' : `The water puts out the flames on ${actor.name}.`, 'log-system');
    },

    // Fire on water: a cloud of steam that hides like smoke for 2 turns.
    raiseSteam(x, y) {
        if (!this.smokeClouds) this.smokeClouds = [];
        const old = this.smokeClouds.find(c => c.x === x && c.y === y);
        if (old) old.turns = Math.max(old.turns, 2);
        else this.smokeClouds.push({ x, y, turns: 2 });
    },

    // Oil goes up all at once: the whole connected slick, and everyone on it.
    igniteOil(x, y, source = 'wildfire') {
        const cells = [], stack = [[x, y]];
        while (stack.length) {
            const [cx, cy] = stack.pop();
            if (!this.map[cy] || this.map[cy][cx] !== TILE.OIL) continue;
            this.map[cy][cx] = TILE.FLOOR; // spent: a slick burns once
            cells.push({ x: cx, y: cy });
            for (const [dx, dy] of DIRS8) stack.push([cx + dx, cy + dy]);
        }
        if (!cells.length) return false;
        const on = new Set(cells.map(c => `${c.x},${c.y}`));
        [this.player, ...(this.allies || []), ...this.enemies]
            .filter(a => a && !a.dying && !a.down && a.hp > 0 && on.has(`${a.x},${a.y}`) && !resistsTile(a, TILE.OIL))
            .forEach(a => this.terrainStrike(a, { base: 6, source: 'burning oil', color: '#fb923c', what: 'Burning oil', verb: 'sears', burn: 3 }));
        cells.forEach(c => this.addWildfire(c.x, c.y, source));
        this.checkEnemyDeaths();
        return true;
    },

    // A blast reaching one tile: lights what burns, clears rubble, steams water.
    blastTerrain(x, y, source) {
        const t = this.map[y] && this.map[y][x];
        if (t === TILE.RUBBLE) { this.map[y][x] = TILE.FLOOR; this.spawnShards(x, y, '#78716c'); return true; }
        if (t !== TILE.ICE && t !== TILE.SHALLOW && !FLAMMABLE_TILES.has(t) && !this.flammableObjectAt(x, y)) return false;
        this.igniteTile(x, y, source);
        return true;
    },

    // ---------------------------------------------------------------- arrow plates

    plateKnown(x, y) {
        const p = this.terrainPlates && this.terrainPlates[`${x},${y}`];
        return !!(p && p.seen);
    },

    // Awake foes know where the plates are; the party knows only those it has seen. A spent plate is safe.
    avoidsPlate(actor, x, y) {
        const p = this.terrainPlates && this.terrainPlates[`${x},${y}`];
        if (!p || p.cd > 0) return false;
        return this.enemies.includes(actor) || (actor && actor.codexKey) ? actor.aware !== false : p.seen;
    },

    // The party spots plates within 2 tiles, and remembers them.
    notePlates() {
        const plates = Object.entries(this.terrainPlates || {}).filter(([, p]) => !p.seen);
        if (!plates.length) return;
        const party = this.getStandingParty ? this.getStandingParty() : [this.player];
        for (const [k, p] of plates) {
            const [x, y] = k.split(',').map(Number);
            if (this.fog[y][x] === 2 && party.some(m => cheb(m, { x, y }) <= GRASS_SIGHT)) p.seen = true;
        }
    },

    // A step on the plate fires the launcher: the first actor along the line takes the bolt.
    triggerPlate(x, y) {
        const p = this.terrainPlates && this.terrainPlates[`${x},${y}`];
        if (!p || p.cd > 0) return;
        p.cd = PLATE_RESET;
        const seen = this.fog[y][x] === 2;
        if (seen) p.seen = true;
        const actors = [this.player, ...(this.allies || []), ...this.enemies].filter(a => a && !a.dying && !a.down && a.hp > 0);
        let cx = p.lx, cy = p.ly, hit = null;
        for (let i = 0; i < 14 && !hit; i++) {
            if (this.blocksLine(cx + p.dx, cy + p.dy)) break;
            cx += p.dx; cy += p.dy;
            hit = actors.find(a => a.x === cx && a.y === cy) || null;
        }
        if (seen) { this.spawnArrowShot(p.lx, p.ly, cx, cy); this.logMessage('Click. A bolt flies from the wall!', 'log-combat-enemy'); sfx.playHit(); }
        if (hit) this.terrainStrike(hit, { base: 10, source: 'an arrow trap', color: '#fca5a5', what: 'The bolt', verb: 'hits' });
        this.checkEnemyDeaths();
    },

    // ---------------------------------------------------------------- crystals

    crystals() {
        return (this.destructibles || []).filter(d => d.type === 'crystal');
    },

    // How a shot gets from one tile to another: straight (clear), off one crystal (via), or not at all.
    // range counts the whole flight, through the crystal.
    shotPath(from, to, range) {
        if (cheb(from, to) <= range && this.hasClearLine(from.x, from.y, to.x, to.y)) return { clear: true, via: null };
        let via = null, best = Infinity;
        for (const c of this.crystals()) {
            const d = cheb(from, c) + cheb(c, to);
            if (d > range || d >= best) continue;
            if (!this.hasClearLine(from.x, from.y, c.x, c.y) || !this.hasClearLine(c.x, c.y, to.x, to.y)) continue;
            best = d; via = { x: c.x, y: c.y };
        }
        return { clear: false, via };
    },

    // Send a projectile from tile to tile, turning at the crystal when it bounces. cb runs on arrival.
    // Coordinates are in tiles (visual positions are fine).
    flyShot(from, to, via, color, cb) {
        const T = this.tileSize;
        const leg = (a, b, done) => this.particles.push({ x: a.x * T, y: a.y * T, tx: b.x * T, ty: b.y * T, life: 1, decay: 0.1, type: 'projectile', color, trailTimer: 0, cb: done });
        if (via) leg(from, via, () => { this.spawnSparks(via.x, via.y); leg(via, to, cb); });
        else leg(from, to, cb);
    },

    // A crystal in view shows a little of what lies round its corner.
    reflectSight() {
        const lit = this.crystals().filter(c => this.fog[c.y] && this.fog[c.y][c.x] === 2);
        lit.forEach(c => this.castFovFrom(c.x, c.y, CRYSTAL_SIGHT, 72));
    },

    // ---------------------------------------------------------------- walking over ice

    // A tap-to-walk route over a floor with ice: the tiles to step onto, one per turn, using real slides.
    // Goes to the stop nearest the goal when nobody can stop on the goal itself.
    planWalk(actor, goal) {
        const goalKey = `${goal.x},${goal.y}`;
        const { solid, pause } = this.walkBlockers();
        const blockers = { solid: new Set([...solid, ...pause]), pause: new Set() };
        blockers.solid.delete(goalKey); // the goal may be a chest or shrine: walk up and bump it
        actor.pathSlides = true;
        const cost = this.hazardPathCost(actor);
        const start = `${actor.x},${actor.y}`;
        const best = new Map([[start, { x: actor.x, y: actor.y, g: 0, prev: null, step: null }]]);
        const open = [start], closed = new Set();
        const goalSolid = WALK_BLOCK.has(this.map[goal.y][goal.x]);
        let end = null, near = best.get(start), nearGap = cheb(actor, goal);
        while (open.length) {
            let bi = 0;
            for (let i = 1; i < open.length; i++) if (best.get(open[i]).g < best.get(open[bi]).g) bi = i;
            const k = open.splice(bi, 1)[0];
            if (closed.has(k)) continue;
            closed.add(k);
            const c = best.get(k);
            const gap = cheb(c, goal);
            if (gap < nearGap) { nearGap = gap; near = c; }
            if (k === goalKey) { end = c; break; }
            for (const [dx, dy] of DIRS8) {
                const sx = c.x + dx, sy = c.y + dy;
                // The goal may be something to open or smash: walk up to it and bump it
                const s = goalSolid && sx === goal.x && sy === goal.y ? { x: sx, y: sy } : this.slideStep(c.x, c.y, dx, dy, blockers);
                if (!s) continue;
                if (`${s.x},${s.y}` !== goalKey && this.stairs && s.x === this.stairs.x && s.y === this.stairs.y) continue; // never take the stairs by accident
                const nk = `${s.x},${s.y}`;
                const g = c.g + (dx && dy ? 1.4 : 1) + (nk === goalKey ? 0 : cost(s.x, s.y));
                if (closed.has(nk) || (best.has(nk) && best.get(nk).g <= g)) continue;
                best.set(nk, { ...s, g, prev: c, step: { x: sx, y: sy } });
                open.push(nk);
            }
        }
        const path = [];
        for (let c = end || near; c.prev; c = c.prev) path.push(c.step);
        return path.reverse();
    },

    hasIce() {
        return !!this.map && this.map.some(row => row.includes(TILE.ICE));
    },
};
