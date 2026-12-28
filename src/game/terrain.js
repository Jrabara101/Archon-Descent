// Terrain rules shared by the player, companions and enemies (Stage 0, terrain groundwork).
// Pure data and rules up top; the game mixin (terrainMethods) below them.
import { sfx } from './audio.js';
import { hazardScale } from './progression.js';

export const TILE = {
    WALL: 0, FLOOR: 1, STAIRS: 3, BREAKABLE: 4, SPIKES: 5, VAULT_DOOR: 6, LAVA: 7, WEB: 8,
    SECRET: 9, CLASS_WALL: 10, CHASM: 11, SWITCH: 12, LADDER_DOWN: 13, LADDER_UP: 14, CURRENT: 15,
    CRACKED: 16, RIFT: 17, RAIL: 18,
    ICE: 19, GRASS: 20, SHALLOW: 21, OIL: 22, RUBBLE: 23, PLATE: 24, BEAM: 25, CHARGED: 26, FLESH: 27,
};

// Floor objects that sit on a breakable tile (4), for the inspect label and the Codex.
export const OBJECT_INFO = {
    puffcap: { name: 'Puffcap', desc: 'Bursts into a poison cloud when anything steps beside it.' },
    crystal: { name: 'Crystal', desc: 'Bounces arrows and fireballs around corners. Two hits break it.' },
    bones: { name: 'Bone pile', desc: 'The Bone Bishop raises it as a skeleton. One blow scatters it.' },
    thornvine: { name: 'Thornvine', desc: 'Blocks the way. Cut it twice or burn it.' },
    bloodbloom: { name: 'Bloodbloom', desc: 'Pick it to heal 20% of max HP.' },
    brazier: { name: 'Brazier', desc: 'Bump it to light it. Its light freezes the Watcher.' },
    bell: { name: 'Alarm bell', desc: 'A sentry that reaches it wakes the keep. Smash it (2 hits) to silence it.' },
    cart: { name: 'Ore cart', desc: 'Bump it from behind and it rolls along the rails, hurting everyone in its path.' },
    hunter_seal: { name: 'Hunter seal', desc: 'Touch it to weaken the Hunter.' },
    lever: { name: 'Lever', desc: 'Bump it to flip its junction.' },
    ore_vein: { name: 'Ore vein', desc: 'Hit it three times for gold.' },
    ward_pillar: { name: 'Ward pillar', desc: 'Shields foes within 3 tiles. Break all four to unseal the stairs.' },
};

// Tiles a shove can land an actor on (hazards included: pushing a foe into lava is fair play).
export const PUSH_LANDING = new Set([1, 5, 7, 8, 12, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]);

// What a tile is and does, for the inspect label and the Codex. Walls, plain floor, secret walls
// and class-locked walls have no entry: secret and class walls must pass for ordinary rock.
export const TERRAIN_INFO = {
    3: { name: 'Stairs', desc: 'Leads down to the next floor.' },
    4: { name: 'Crate or barrel', desc: 'Breakable. Barrels explode.' },
    5: { name: 'Spike trap', desc: 'Rises and falls on a timer. Hurts anyone standing on it when up.' },
    6: { name: 'Vault door', desc: 'Locked. Opens with a key or its floor switch.' },
    7: { name: 'Lava', desc: 'Burns anyone who crosses it.' },
    8: { name: 'Web', desc: 'Slows anyone caught in it. Burns away when fire touches it.' },
    11: { name: 'Chasm', desc: 'A drop to the next floor.' },
    12: { name: 'Floor switch', desc: 'Step on it to open the linked vault.' },
    13: { name: 'Ladder down', desc: 'Climbs down to a hidden chamber.' },
    14: { name: 'Ladder up', desc: 'Climbs back up to the main floor.' },
    15: { name: 'Water current', desc: 'Carries anyone along its arrows.' },
    16: { name: 'Cracked bridge', desc: 'Breaks into the chasm after two crossings.' },
    17: { name: 'Rift pad', desc: 'Step on it to arrive at the pad with the same mark.' },
    18: { name: 'Mine rail', desc: 'Ore carts roll along it. Arrows on a junction show where carts turn.' },
    19: { name: 'Slick ice', desc: 'Slides you onward until something stops you. Fire melts it.' },
    20: { name: 'Tall grass', desc: 'Hides whoever stands in it from more than 2 tiles away. Burns.' },
    21: { name: 'Shallow water', desc: 'Puts out anyone burning. Lightning runs through it.' },
    22: { name: 'Oil slick', desc: 'Any fire sets the whole slick alight at once.' },
    23: { name: 'Rubble', desc: 'Slow going: a step here costs an extra turn.' },
    24: { name: 'Arrow plate', desc: 'Fires a bolt from the wall at the first one in line.' },
    25: { name: 'Light beam', desc: 'Burns whoever stands in it while it is lit.' },
    26: { name: 'Charged tile', desc: 'Lightning strikes everyone on it every few turns.' },
    27: { name: 'Living flesh', desc: 'Heals the foes standing on it. Fire burns it away.' },
};

// The Codex terrain page: [key, info] pairs. The stage 3 terrain shows only while the switch is on.
export function codexTerrain(newTerrain = false) {
    const list = Object.entries(TERRAIN_INFO).filter(([t]) => newTerrain || Number(t) < TILE.ICE);
    return newTerrain ? [...list, ['crystal', OBJECT_INFO.crystal]] : list;
}

// Extra path cost, in tiles, for stepping onto a hazard. Currents cost nothing.
export const HAZARD_PATH_COST = { 5: 3, 7: 6, 8: 2, 19: 2, 23: 1, 24: 4, 25: 5, 26: 5 };

// Reaction tables later terrains plug into.
export const FLAMMABLE_TILES = new Set([TILE.WEB, TILE.FLESH, TILE.GRASS, TILE.OIL]);
export const BLAST_BREAKS = new Set([TILE.BREAKABLE, TILE.SECRET]);

// Ground anyone can safely be put on: plain floor and the harmless stage 3 terrain. Not for placing
// things while a floor is being built, which stays on plain floor.
export const STANDABLE = new Set([TILE.FLOOR, TILE.GRASS, TILE.SHALLOW, TILE.OIL, TILE.RUBBLE, TILE.FLESH]);

// Biome natives shrug off their own hazard.
export const HAZARD_RESIST = {
    7: ['fire_elemental', 'lava_orc', 'cinder_imp', 'bellows_smith', 'gorrund'],
    8: ['void_summoner', 'void_archon', 'void_spawn', 'hex_weaver', 'herald_nothing'],
    15: ['drowned_husk', 'siren', 'tide_leech', 'abyssal_angler', 'brine_spawn', 'old_undertow'],
    19: ['ice_runner', 'hail_slinger', 'shiver_wisp', 'hrima'],
    26: ['spark_hound', 'stormcaller', 'rod_golem', 'thunderjaw'],
};

const HAZARD_TILES = new Set([TILE.SPIKES, TILE.LAVA, TILE.WEB, TILE.CURRENT, TILE.ICE, TILE.BEAM, TILE.CHARGED, TILE.OIL]);

// Timed tiles, in turns. Every floor starts dark, and danger always follows its warning.
const PHASES = { beam: { off: 3, warn: 2, on: 3 }, charged: { off: 4, warn: 2, on: 1 } };

export function terrainPhase(kind, clock) {
    const p = PHASES[kind];
    const t = (clock || 0) % (p.off + p.warn + p.on);
    return t < p.off ? 'off' : t < p.off + p.warn ? 'warn' : 'on';
}

// Turns until the next strike; 0 while it is on.
export function turnsUntilOn(kind, clock) {
    let n = 0;
    while (terrainPhase(kind, (clock || 0) + n) !== 'on') n++;
    return n;
}

// "Lit now.", "Lights in 2 turns.", "Dark now." and the like, for the inspect label.
const PHASE_WORDS = { beam: ['Dark now.', 'Lights', 'Lit now.'], charged: ['Quiet now.', 'Arcs', 'Arcing now.'] };
const inTurns = n => `in ${n} turn${n === 1 ? '' : 's'}.`;

function phaseText(kind, clock) {
    const phase = terrainPhase(kind, clock), [off, verb, on] = PHASE_WORDS[kind];
    return phase === 'off' ? off : phase === 'on' ? on : `${verb} ${inTurns(turnsUntilOn(kind, clock))}`;
}

export function resistsTile(actor, tile) {
    if (!actor) return false;
    // Bosses and their bound arena minions ignore every hazard (arenas keep their difficulty)
    if ((actor.isBoss || actor.boundToBoss) && HAZARD_TILES.has(tile)) return true;
    const list = HAZARD_RESIST[tile];
    if (!list) return false;
    // Variants (Iron Guardian, Hex Weaver) keep the resistance of the native they were rolled from
    return list.includes(actor.codexKey) || (!!actor.nativeKey && list.includes(actor.nativeKey));
}

export function spikePhase(trap) {
    if (!trap || trap.active) return 'up';
    return trap.timer === 1 ? 'warn' : 'down';
}

export const isSpikeDangerous = trap => spikePhase(trap) !== 'down';

export const terrainMethods = {
    // A* tileCost for this actor: extra path cost for hazards it would actually suffer.
    hazardPathCost(actor) {
        const frostWalker = actor === this.player && Array.isArray(this.relics) && this.relics.includes('frost_walker');
        const floor = this.currentFloor && this.currentFloor();
        const floorCost = floor && floor.pathCost ? (x, y) => floor.pathCost(this, actor, x, y) || 0 : () => 0;
        // Foes (unless enraged) and companions keep clear of Puffcaps when another way exists
        const wary = actor !== this.player && !actor.enraged && !(this.hasStatus && this.hasStatus(actor, 'enrage'));
        const puffs = wary ? (this.destructibles || []).filter(d => d.type === 'puffcap') : [];
        const puffCost = (x, y) => (puffs.some(d => Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) <= 1) ? 3 : 0);
        // Water joined to charged tiles is as dangerous as they are
        const arc = terrainPhase('charged', this.terrainClock) !== 'off' && !resistsTile(actor, TILE.CHARGED) ? this.arcTiles() : null;
        const arcCost = (x, y) => (arc && arc.has(`${x},${y}`) && this.map[y][x] !== TILE.CHARGED ? HAZARD_PATH_COST[TILE.CHARGED] : 0);
        return (x, y) => floorCost(x, y) + puffCost(x, y) + arcCost(x, y) + this.tileHazardCost(actor, x, y, frostWalker);
    },

    tileHazardCost(actor, x, y, frostWalker) {
        const tile = this.map[y] && this.map[y][x];
        const cost = HAZARD_PATH_COST[tile];
        if (!cost) return 0;
        if (resistsTile(actor, tile)) return 0;
        if (frostWalker && (tile === TILE.SPIKES || tile === TILE.WEB)) return 0;
        if (tile === TILE.PLATE && !this.avoidsPlate(actor, x, y)) return 0;
        if (tile === TILE.BEAM && terrainPhase('beam', this.terrainClock) === 'off') return 0;
        if (tile === TILE.CHARGED && terrainPhase('charged', this.terrainClock) === 'off') return 0;
        if (tile === TILE.SPIKES && !isSpikeDangerous(this.trapStates && this.trapStates[`${x},${y}`])) return 0;
        return cost;
    },

    // Hazard damage to foes and companions: depth-scaled like the hero's, without the hero's
    // own Plague Censer curse (that curse should never help the player).
    terrainHazardDamage(base) {
        return Math.max(1, Math.round(base * hazardScale(this.level)));
    },

    // Apply the tile an actor has just moved onto: spikes, lava, webs and currents, for the
    // player, companions, other allies and enemies alike. Switches and ladders stay with the
    // movers that already handle them. A current ride applies the landing tile once.
    // `from` is the tile stepped (or shoved) off: ice carries the actor on in that direction.
    enterTile(actor, { fromCurrent = false, from = null } = {}) {
        if (!actor || actor.dying || actor.down || !this.map) return;
        const floor = this.currentFloor && this.currentFloor();
        if (floor && floor.onEnter && !fromCurrent) floor.onEnter(this, actor);
        if (!fromCurrent) this.burstPuffcapsBeside(actor);
        // Slow ground (flood): an enemy that wades in loses its next action
        if (floor && floor.stepCost && this.enemies && this.enemies.includes(actor) && floor.stepCost(this, actor, actor.x, actor.y)) {
            actor.diagDebt = (actor.diagDebt || 0) + 10;
        }
        if (actor.dying || actor.down || actor.hp <= 0) return;
        const x = actor.x, y = actor.y;
        const tile = this.map[y] && this.map[y][x];
        if (tile === TILE.ICE) {
            if (from && !(this.enemies.includes(actor) && resistsTile(actor, TILE.ICE) && !actor.isBoss)) this.slideOnIce(actor, Math.sign(x - from.x), Math.sign(y - from.y));
            return;
        }
        if (tile === TILE.SHALLOW) { this.douse(actor); return; }
        if (tile === TILE.PLATE) { this.triggerPlate(x, y); return; }
        if (tile === TILE.RUBBLE) { // slow ground: a foe loses its next action (heroes pay in floorWadeAt)
            if (this.enemies && this.enemies.includes(actor)) actor.diagDebt = (actor.diagDebt || 0) + 10;
            return;
        }
        if (tile === TILE.BEAM) {
            if (terrainPhase('beam', this.terrainClock) === 'on') this.timedHit(actor, 'beam');
            return;
        }
        if (tile !== TILE.SPIKES && tile !== TILE.LAVA && tile !== TILE.WEB && tile !== TILE.CURRENT) return;
        if (resistsTile(actor, tile)) return;
        if (tile === TILE.CURRENT) {
            if (fromCurrent) return;
            this.rideCurrentFor(actor);
            if (actor.x !== x || actor.y !== y) this.enterTile(actor, { fromCurrent: true });
            return;
        }
        // Spikes hurt only while up; the one-turn warning only steers pathing.
        if (tile === TILE.SPIKES && spikePhase(this.trapStates && this.trapStates[`${x},${y}`]) !== 'up') return;
        if (actor === this.player) { this.heroEnterHazard(tile, x, y); return; }
        if (this.enemies && this.enemies.includes(actor)) { this.enemyEnterHazard(actor, tile, x, y); return; }
        this.allyEnterHazard(actor, tile);
    },

    heroEnterHazard(tile, x, y) {
        const frost = Array.isArray(this.relics) && this.relics.includes('frost_walker');
        if (tile === TILE.SPIKES) {
            if (frost) { this.logMessage('Your charm turns the spikes aside.', 'log-system'); return; }
            this.lastAttacker = 'a spike trap';
            const dmg = this.damagePlayer(this.hazardDamage(5));
            this.triggerHitFlash(this.player); this.resetGhostDelay(this.player);
            this.logMessage('Stepped on spikes!', 'log-combat-enemy');
            sfx.playHurt();
            this.vibrate(40);
            this.spawnDamageNumber(x, y, `-${dmg}`, '#fb7185');
        } else if (tile === TILE.LAVA) {
            let base = this.hazardDamage(8);
            if (frost) base = Math.ceil(base / 2);
            this.lastAttacker = 'a lava pool';
            const dmg = this.damagePlayer(base);
            this.triggerHitFlash(this.player); this.resetGhostDelay(this.player);
            this.logMessage('The lava scorches you!', 'log-combat-enemy');
            sfx.playHurt();
            this.vibrate(60);
            this.spawnDamageNumber(x, y, `-${dmg}`, '#f97316');
        } else if (tile === TILE.WEB) {
            if (frost) { this.logMessage('The webs cannot grip your frost-touched boots.', 'log-system'); return; }
            if (!this.hasStatus(this.player, 'chill')) this.logMessage('Sticky webs cling to you, chilling your movement!', 'log-system');
            this.applyStatus(this.player, 'chill', 3);
        }
    },

    // Enemies take hazard damage straight (hazards ignore DEF, wards and marks); death is
    // reaped by the next checkEnemyDeaths, with killedBy naming the hazard.
    enemyEnterHazard(enemy, tile, x, y) {
        const seen = this.fog && this.fog[y] && this.fog[y][x] === 2;
        if (tile === TILE.WEB) {
            if (seen && !this.hasStatus(enemy, 'chill')) this.logMessage(`${enemy.name} is caught in sticky webs!`, 'log-system');
            this.applyStatus(enemy, 'chill', 3);
            return;
        }
        const spikes = tile === TILE.SPIKES;
        const dmg = this.terrainHazardDamage(spikes ? 5 : 8);
        enemy.hp -= dmg;
        if (enemy.hp <= 0) enemy.killedBy = spikes ? 'a spike trap' : 'a lava pool';
        this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
        this.spawnDamageNumber(x, y, `-${dmg}`, spikes ? '#fb7185' : '#f97316');
        if (seen) this.logMessage(spikes ? `${enemy.name} steps on spikes!` : `The lava scorches ${enemy.name}!`, 'log-combat-player');
    },

    // What a visible tile is and does, for the hover / long-press label. Null for walls, plain
    // floor, unexplored tiles, and secret or class walls (which must pass for rock).
    tileInfoAt(x, y) {
        if (!this.map || y < 0 || y >= this.mapHeight || x < 0 || x >= this.mapWidth) return null;
        if (!this.fog || !this.fog[y] || this.fog[y][x] === 0) return null;
        if ((this.zones || []).some(z => z.wildfire && Math.abs(z.x - x) <= z.r && Math.abs(z.y - y) <= z.r)) {
            return { name: 'Fire', desc: 'Burns anyone standing in it.' };
        }
        if ((this.zones || []).some(z => z.acid && z.x === x && z.y === y)) return { name: 'Acid', desc: 'Burns anyone in the party who stays in it.' };
        const infoFloor = this.currentFloor && this.currentFloor();
        const floorInfo = infoFloor && infoFloor.tileInfo && infoFloor.tileInfo(this, x, y);
        if (floorInfo) return floorInfo; // floor rules on a tile (crumbling floor, flood depth)
        const tile = this.map[y][x];
        if (tile === TILE.BREAKABLE) {
            const obj = (this.destructibles || []).find(d => d.x === x && d.y === y && OBJECT_INFO[d.type]);
            if (obj) return { ...OBJECT_INFO[obj.type] };
        }
        const info = TERRAIN_INFO[tile];
        if (!info || (tile === TILE.PLATE && !this.plateKnown(x, y))) return null; // an unseen plate passes for floor
        if (tile === TILE.SPIKES && this.fog[y][x] === 2) {
            const phase = spikePhase(this.trapStates && this.trapStates[`${x},${y}`]);
            const when = phase === 'up' ? 'Up now.' : phase === 'warn' ? 'Rising next turn.' : 'Down now.';
            return { name: info.name, desc: `${info.desc} ${when}` };
        }
        if (this.fog[y][x] === 2) {
            const now = tile === TILE.BEAM ? phaseText('beam', this.terrainClock)
                : tile === TILE.CHARGED ? phaseText('charged', this.terrainClock)
                    : tile === TILE.PLATE ? (this.terrainPlates[`${x},${y}`].cd > 0 ? `Ready ${inTurns(this.terrainPlates[`${x},${y}`].cd)}` : 'Ready now.') : '';
            if (now) return { name: info.name, desc: `${info.desc} ${now}` };
        }
        return { name: info.name, desc: info.desc };
    },

    // Fire meets a flammable tile (webs): it burns away into a wildfire patch, and the fire
    // reaches its neighbours next turn. Each web burns once, so a spread always ends.
    igniteTile(x, y, source = 'wildfire') {
        const tile = this.map && this.map[y] && this.map[y][x];
        if (this.meltIce(x, y)) return false; // heat on ice leaves water, not fire
        if (tile === TILE.SHALLOW) { this.raiseSteam(x, y); return false; } // water stops fire
        if (tile === TILE.OIL) return this.igniteOil(x, y, source);
        const plant = this.flammableObjectAt(x, y);
        if (!FLAMMABLE_TILES.has(tile) && !plant) return false;
        if (plant) {
            if (plant.type === 'puffcap') this.burstPuffcap(plant);
            else this.destructibles.splice(this.destructibles.indexOf(plant), 1);
        }
        this.map[y][x] = TILE.FLOOR;
        this.addWildfire(x, y, source);
        return true;
    },

    // A tile of spreading fire: it burns for 3 turns and reaches its neighbours on the next.
    addWildfire(x, y, source) {
        if (!this.zones) this.zones = [];
        this.zones.push({ x, y, r: 0, turns: 3, dmg: 0, burnFloor: true, wildfire: true, source });
        if (!this.pendingIgnites) this.pendingIgnites = [];
        // Lit during the turn's actions, fire waits out that turn's tick before spreading on
        const wait = this._wildfireTicking ? 0 : 1;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (dx || dy) this.pendingIgnites.push({ x: x + dx, y: y + dy, wait });
        }
        if (this.fog && this.fog[y] && this.fog[y][x] === 2 && this.spawnShards) this.spawnShards(x, y, '#f97316');
    },

    // Bumping a floor object. Returns true when handled here (plants, crystals), false for crates and barrels.
    hitFloorObject(d, by = this.player, { blast = !by } = {}) {
        const floor = this.currentFloor && this.currentFloor();
        if (floor && floor.hitObject && floor.hitObject(this, d, by)) return true;
        const who = !by ? 'The blast' : by === this.player ? 'You' : by.name; // no bumper: a barrel blast
        if (d.type === 'puffcap') { this.burstPuffcap(d); return true; }
        if (d.type === 'bones') { // the Bone Bishop's piles: one blow, and nothing inside
            this.destructibles.splice(this.destructibles.indexOf(d), 1);
            this.map[d.y][d.x] = TILE.FLOOR;
            this.spawnShards(d.x, d.y, '#e7e5e4');
            sfx.playHit();
            if (by === this.player) this.logMessage('You scatter the bones.', 'log-system');
            return true;
        }
        if (d.type === 'crystal') {
            d.hp = blast ? 0 : (d.hp || 1) - 1;
            sfx.playHit();
            if (d.hp > 0) { this.logMessage(`${who} crack${by === this.player ? '' : 's'} the crystal. One more hit.`, 'log-system'); return true; }
            this.destructibles.splice(this.destructibles.indexOf(d), 1);
            this.map[d.y][d.x] = TILE.FLOOR;
            if (this.spawnShards) this.spawnShards(d.x, d.y, '#a5f3fc');
            this.logMessage('The crystal shatters.', 'log-system');
            return true;
        }
        if (d.type === 'thornvine') {
            d.hp = (d.hp || 1) - 1;
            sfx.playHit();
            if (d.hp > 0) { this.logMessage(`${who} hack${by === this.player ? '' : 's'} at the Thornvine. One more cut.`, 'log-system'); return true; }
            this.destructibles.splice(this.destructibles.indexOf(d), 1);
            this.map[d.y][d.x] = TILE.FLOOR;
            if (this.spawnShards) this.spawnShards(d.x, d.y, '#4d7c0f');
            this.logMessage(`${who} cut${by === this.player ? '' : 's'} through the Thornvine.`, 'log-system');
            return true;
        }
        if (d.type === 'bloodbloom') {
            this.destructibles.splice(this.destructibles.indexOf(d), 1);
            this.map[d.y][d.x] = TILE.FLOOR;
            const target = by || this.player;
            const heal = Math.round((target.maxHp || 0) * 0.2);
            target.hp = Math.min(target.maxHp, target.hp + heal);
            if (this.spawnDamageNumber) this.spawnDamageNumber(target.x, target.y, `+${heal}`, '#34d399');
            sfx.playLoot();
            this.logMessage(`${who} pick${by === this.player ? '' : 's'} a Bloodbloom (+${heal} HP).`, 'log-loot');
            return true;
        }
        return false;
    },

    // A flammable floor object (Spore Garden plants) on a breakable tile, or null.
    flammableObjectAt(x, y) {
        if (!this.map || !this.map[y] || this.map[y][x] !== TILE.BREAKABLE) return null;
        return (this.destructibles || []).find(d => d.x === x && d.y === y && d.flammable) || null;
    },

    // A Puffcap bursts into a 3x3 poison cloud for 3 turns.
    burstPuffcap(d) {
        const i = this.destructibles.indexOf(d);
        if (i < 0) return;
        this.destructibles.splice(i, 1);
        this.map[d.y][d.x] = TILE.FLOOR;
        if (!this.zones) this.zones = [];
        this.zones.push({ x: d.x, y: d.y, r: 1, turns: 3, dmg: 0, poisonCloud: true, source: 'a Puffcap' });
        if (this.fog && this.fog[d.y] && this.fog[d.y][d.x] === 2) {
            this.logMessage('A Puffcap bursts into a poison cloud!', 'log-combat-enemy');
            if (this.spawnShards) this.spawnShards(d.x, d.y, '#84cc16');
        }
    },

    // Anything that ends a step next to a Puffcap bursts it.
    burstPuffcapsBeside(actor) {
        if (actor.isBoss) return; // guardians ignore hazards
        (this.destructibles || [])
            .filter(d => d.type === 'puffcap' && Math.max(Math.abs(d.x - actor.x), Math.abs(d.y - actor.y)) === 1)
            .forEach(d => this.burstPuffcap(d));
    },

    // Poison clouds poison everyone inside; the Sporeling feeds on them instead.
    tickPoisonCloud(z) {
        const inZone = a => a && !a.down && !a.dying && Math.max(Math.abs(a.x - z.x), Math.abs(a.y - z.y)) <= z.r;
        if (inZone(this.player)) this.applyStatus(this.player, 'poison', 3, { source: z.source });
        for (const a of this.allies || []) {
            if (!inZone(a)) continue;
            if (a.cid === 'sporeling') {
                const heal = Math.max(1, Math.round((a.maxHp || 1) * 0.05));
                a.hp = Math.min(a.maxHp || a.hp, (a.hp || 0) + heal);
                if (this.spawnDamageNumber) this.spawnDamageNumber(a.x, a.y, `+${heal}`, '#34d399');
            } else {
                this.applyStatus(a, 'poison', 3, { source: z.source });
            }
        }
        for (const e of this.enemies || []) {
            if (!inZone(e) || e.hp <= 0 || e.isBoss || e.boundToBoss) continue; // guardians ignore hazards
            this.applyStatus(e, 'poison', 3, { source: z.source });
            e.aware = true;
        }
    },

    // One ring of spread per turn: light everything queued last turn.
    tickWildfire() {
        const queue = this.pendingIgnites || [];
        this.pendingIgnites = [];
        this._wildfireTicking = true;
        try {
            for (const p of queue) {
                if (p.wait > 0) this.pendingIgnites.push({ x: p.x, y: p.y, wait: p.wait - 1 });
                else this.igniteTile(p.x, p.y);
            }
        } finally { this._wildfireTicking = false; }
    },

    // Burning actors set alight the flammable tile they stand on.
    igniteUnderBurningActors() {
        const actors = [this.player, ...(this.allies || []), ...(this.enemies || []).filter(e => !e.dying)];
        for (const a of actors) {
            if (!a || !a.statuses || !a.statuses.some(s => s.type === 'burn')) continue;
            if (this.map[a.y] && this.map[a.y][a.x] === TILE.SHALLOW) continue; // standing in water
            this.igniteTile(a.x, a.y);
        }
    },

    // Companions take hazard damage; pets, rescued and spectral allies are only slowed and carried.
    allyEnterHazard(ally, tile) {
        const isCompanion = ally.type === 'companion';
        if (tile === TILE.WEB) {
            if (!this.hasStatus(ally, 'chill')) this.logMessage(`${ally.name} tangles in sticky webs!`, 'log-system');
            this.applyStatus(ally, 'chill', 2);
            return;
        }
        if (!isCompanion) return;
        const spikes = tile === TILE.SPIKES;
        const dmg = this.damageCompanion(ally, this.terrainHazardDamage(spikes ? 5 : 8), spikes ? 'a spike trap' : 'a lava pool');
        if (dmg > 0) {
            this.logMessage(spikes ? `${ally.name} stepped on spikes for ${dmg}!` : `Lava scorches ${ally.name} for ${dmg}!`, 'log-combat-enemy');
            sfx.playHurt();
        }
    },
};
