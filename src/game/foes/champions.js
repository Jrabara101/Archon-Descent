// The ten named champions (spec: 2026-12-28-stage4c-champions-golive-design.md): one per biome, found by foeOf like
// any enemy of the new biomes. `tip` is what the warning toast tells the player. Their numbers come from the biome's
// average enemy, so `base` holds only looks and behaviour. `atk` multiplies its attack: above an ordinary champion's
// 1.5, because a named one is never swift and gives up turns to moves you can walk out of.
import { TILE } from '../terrain.js';
import { DIRS8, canLay, cheb, dashTo, occupied, roomy, stillOpen } from './shared.js';
import { lineOut } from '../guardians/shared.js';
import { rootAll } from './fungal.js';
import { dragIn } from './flesh.js';

const block = (at, r) => { const out = []; for (let y = at.y - r; y <= at.y + r; y++) for (let x = at.x - r; x <= at.x + r; x++) out.push({ x, y }); return out; };
const ring = (at, r) => block(at, r).filter(t => cheb(t, at) === r);
const sees = (g, e, target) => g.hasClearLine(e.x, e.y, target.x, target.y);
const ready = (g, e, target, dist, reach) => !(e.fs.cd > 0) && dist <= reach && sees(g, e, target);
const say = (g, text) => { g.logMessage(text, 'log-combat-enemy'); return true; };

// Hrima: a run at whoever she faces, and three tiles past them.
function runAt(g, e, target) {
    const reach = cheb(e, target) + 3, line = stillOpen(g, g.traceLine(e.x, e.y, target.x, target.y, reach).slice(0, reach));
    return line.some(t => t.x === target.x && t.y === target.y) && g.foeMark(e, line, { dmg: g.enemyAttackPower(e) * 1.2, dx: Math.sign(target.x - e.x), dy: Math.sign(target.y - e.y) });
}

const bolt = (g, e, target) => g.foeMark(e, [{ x: target.x, y: target.y }], { dmg: g.enemyAttackPower(e) * 1.3, kind: 'storm' });
const prey = (g, e) => g.pickEnemyTarget(e) || g.player;
const SPENT = 2; // turns; the first is the one the last bolt lands in
const MEAL = 0.08, FED = 0.24;

export const CHAMPIONS = [
    {
        id: 'captain_osric', biome: 'catacombs', every: 4, atk: 1.7, tip: 'Spikes rise in a cross. Step diagonally!',
        base: { name: 'Captain Osric', icon: '🪖', color: '#cbd5e1', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 5)) return false;
            const cross = [{ x: target.x, y: target.y }];
            for (const [dx, dy] of DIRS8.slice(0, 4)) cross.push(...lineOut(g, target.x, target.y, dx, dy, 2).tiles);
            return g.foeMark(e, cross, { dmg: g.enemyAttackPower(e) * 1.3, kind: 'spike' }) && say(g, `${e.name} drives his spear into the floor.`);
        },
    },
    {
        id: 'gorrund', biome: 'forges', every: 5, atk: 1.7, tip: 'He hurls burning slag. Walk out of the blast!',
        base: { name: 'Gorrund the Slagmaster', icon: '🧌', color: '#fb923c', ai: 'melee' },
        turn(g, e, target, dist) {
            return ready(g, e, target, dist, 6) && g.foeMark(e, block(target, 1), { dmg: g.enemyAttackPower(e) * 1.3, turns: 2, kind: 'slag', burn: 2 }) && say(g, `${e.name} heaves a ladle of slag!`);
        },
    },
    {
        id: 'hrima', biome: 'frostbound', every: 6, atk: 1.6, tip: 'She charges twice. Sidestep, then sidestep again!',
        base: { name: 'Hrima Twice-Running', icon: '🦌', color: '#7dd3fc', ai: 'melee' },
        turn(g, e, target, dist) {
            if (dist < 2 || !ready(g, e, target, dist, 7) || !runAt(g, e, target)) return false;
            e.fs.again = true;
            return true;
        },
        land(g, e, hit, marked) {
            const tiles = stillOpen(g, marked), stop = tiles.findIndex(t => occupied(g, t.x, t.y, e)), run = stop < 0 ? tiles : tiles.slice(0, stop);
            const from = { x: e.x, y: e.y };
            dashTo(g, e, run[run.length - 1]);
            for (const t of [from, ...run.slice(0, -1)]) if (canLay(g, t.x, t.y) && roomy(g, t.x, t.y)) g.map[t.y][t.x] = TILE.ICE;
            if (!e.fs.again || e.dying || g.hasStatus(e, 'stun')) return;
            e.fs.again = false;
            if (runAt(g, e, prey(g, e))) say(g, `${e.name} wheels round for another charge!`);
        },
    },
    {
        id: 'old_undertow', biome: 'drowned', every: 5, atk: 1.8, tip: 'It drags in whoever stands on the line. Step off!',
        base: { name: 'Old Undertow', icon: '🦑', color: '#2dd4bf', ai: 'melee' },
        turn(g, e, target, dist) {
            if (dist < 2 || !ready(g, e, target, dist, 6)) return false;
            const line = g.traceLine(e.x, e.y, target.x, target.y);
            return !line.some(t => g.map[t.y][t.x] === TILE.CHASM) && g.foeMark(e, line, { kind: 'pull' }) && say(g, `The water draws back toward ${e.name}.`);
        },
        land(g, e, hit, tiles) { dragIn(g, e, tiles, 6, 1.4); },
    },
    {
        id: 'bramblewife', biome: 'fungal', every: 6, atk: 2.1, tip: 'Roots close around you. Stand still!',
        base: { name: 'Bramblewife', icon: '🥀', color: '#a3e635', ai: 'melee' },
        turn(g, e, target, dist) {
            return ready(g, e, target, dist, 6) && g.foeMark(e, ring(target, 1), { dmg: g.enemyAttackPower(e) * 1.4, kind: 'root' }) && say(g, target === g.player ? 'Thorns stir all around you. Do not move!' : `Thorns stir all around ${target.name}. Step off them!`);
        },
        land(g, e, hit) { rootAll(g, hit); },
    },
    {
        id: 'sister_vesper', biome: 'hallowed', every: 6, atk: 1.9, tip: 'Eight rays burn out from her. Stand between them!',
        base: { name: 'Sister Vesper', icon: '🕯️', color: '#fde68a', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 5)) return false;
            const rays = DIRS8.flatMap(([dx, dy]) => lineOut(g, e.x, e.y, dx, dy, 6).tiles);
            return g.foeMark(e, rays, { dmg: g.enemyAttackPower(e) * 1.2, turns: 2, kind: 'light', burn: 1 }) && say(g, `${e.name} lifts her candle. Light gathers.`);
        },
    },
    {
        id: 'shattered_twin', biome: 'prism', every: 5, atk: 2.1, tip: 'It bursts, then appears behind you. Shots bounce off while it gathers!',
        base: { name: 'The Shattered Twin', icon: '🪩', color: '#c4b5fd', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 5) || !g.foeMark(e, ring(e, 1), { dmg: g.enemyAttackPower(e) * 1.6, kind: 'shard' })) return false;
            e.fs.glint = true;
            return say(g, `${e.name} cracks with light.`);
        },
        land(g, e) {
            const target = prey(g, e);
            if (cheb(e, target) > 8) return;
            const spot = DIRS8.map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy })).filter(t => g.isFreeSpawnTile(t.x, t.y) && sees(g, target, t))
                .sort((a, b) => Math.hypot(b.x - e.x, b.y - e.y) - Math.hypot(a.x - e.x, a.y - e.y))[0];
            if (!spot) return;
            g.spawnShards(e.x, e.y, '#c4b5fd');
            dashTo(g, e, spot);
        },
    },
    {
        id: 'thunderjaw', biome: 'storm', every: 7, atk: 2.1, tip: 'Three bolts follow you. Keep moving, then strike!',
        base: { name: 'Thunderjaw', icon: '🐊', color: '#facc15', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 6) || !bolt(g, e, target)) return false;
            e.fs.bolts = 1;
            return say(g, `${e.name} roars, and the sky answers.`);
        },
        land(g, e) {
            if (e.fs.bolts < 3 && bolt(g, e, prey(g, e))) { e.fs.bolts++; return; }
            e.fs.bolts = 0;
            g.applyStatus(e, 'stun', SPENT);
            g.logMessage(`${e.name} is spent. Strike now!`, 'log-combat-player');
        },
    },
    {
        id: 'glutton_prince', biome: 'flesh', every: 6, atk: 2.4, tip: 'It bites everything in front of it. Get beside it!',
        base: { name: 'The Glutton Prince', icon: '🐽', color: '#fb7185', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 2)) return false;
            const front = { x: e.x + Math.sign(target.x - e.x) * 2, y: e.y + Math.sign(target.y - e.y) * 2 };
            return g.foeMark(e, block(front, 1), { dmg: g.enemyAttackPower(e) * 1.5, kind: 'bite' }) && say(g, `${e.name} opens wide.`);
        },
        land(g, e, hit) {
            const got = Math.min(e.maxHp - e.hp, Math.round(e.maxHp * MEAL) * hit.size, Math.round(e.maxHp * FED) - (e.fs.fed || 0));
            if (got <= 0) return;
            e.hp += got;
            e.fs.fed = (e.fs.fed || 0) + got;
            g.spawnDamageNumber(e.x, e.y, `+${got}`, '#34d399');
        },
    },
    {
        id: 'herald_nothing', biome: 'void', every: 8, atk: 2, tip: 'First the ring, then its middle. Stay in, then get out!',
        base: { name: 'Herald of Nothing', icon: '🕳️', color: '#a78bfa', ai: 'melee' },
        turn(g, e, target, dist) {
            if (!ready(g, e, target, dist, 6) || !g.foeMark(e, ring(target, 2), { dmg: g.enemyAttackPower(e) * 1.15, kind: 'void' })) return false;
            e.fs.at = { x: target.x, y: target.y };
            return say(g, `${e.name} draws a circle around ${target === g.player ? 'you' : target.name}.`);
        },
        land(g, e) {
            const at = e.fs.at;
            e.fs.at = null;
            if (at && g.foeMark(e, block(at, 1), { dmg: g.enemyAttackPower(e) * 1.15, turns: 2, kind: 'void' })) say(g, 'The circle begins to close!');
        },
    },
];
