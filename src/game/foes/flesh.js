// Flesh Pits: they feed, reach and spit.
import { TILE } from '../terrain.js';
import { cheb, key } from './shared.js';
import { dragTo, holdsStill, partyOf } from '../guardians/shared.js';

const ACID_TURNS = 3;
const FEED = 0.03, FEED_CAP = 0.2; // on top of what the flesh gives everyone; the cap is over its whole life

// Drag everyone on the marked tiles in to `e`, and strike them.
export function dragIn(g, e, tiles, max, power) {
    const line = new Set(tiles.map(t => key(t.x, t.y))), struck = new Set();
    const prey = partyOf(g).filter(a => line.has(key(a.x, a.y))).sort((a, b) => cheb(a, e) - cheb(b, e));
    for (const a of prey) {
        dragTo(g, e, a, max);
        if (a.hp > 0) g.strikeWarning({ x: a.x, y: a.y, dmg: g.enemyAttackPower(e) * power, source: e.name }, struck);
        if (e.dying) return;
    }
    if (prey.length) g.logMessage(`${e.name} drags ${prey.includes(g.player) ? 'you' : prey[0].name} in!`, 'log-combat-enemy');
}

export const flesh = [
    {
        id: 'gorger', biome: 'flesh', weight: 55,
        base: { name: 'Gorger', icon: '🐗', color: '#f43f5e', ai: 'melee', hp: 70, atk: 16, def: 0, xp: 135 },
        onTick(g, e) {
            if (e.hp >= e.maxHp || g.map[e.y][e.x] !== TILE.FLESH) return;
            const heal = Math.min(e.maxHp - e.hp, Math.max(1, Math.round(e.maxHp * FEED)), Math.round(e.maxHp * FEED_CAP) - (e.fs.fed || 0));
            if (heal <= 0) return;
            e.hp += heal;
            e.fs.fed = (e.fs.fed || 0) + heal;
            g.spawnDamageNumber(e.x, e.y, `+${heal}`, '#34d399');
        },
    },
    {
        id: 'tendril', biome: 'flesh', weight: 25, every: 3,
        base: { name: 'Tendril', icon: '🦑', color: '#e879f9', ai: 'rooted', hp: 56, atk: 17, def: 0, xp: 130 },
        turn(g, e, target, dist) {
            if (dist >= 2 && dist <= 4 && !(e.fs.cd > 0) && g.hasClearLine(e.x, e.y, target.x, target.y)) {
                const line = g.traceLine(e.x, e.y, target.x, target.y);
                if (!line.some(t => g.map[t.y][t.x] === TILE.CHASM)) g.foeMark(e, line, { kind: 'pull' });
            }
            return holdsStill(g, e, target);
        },
        land(g, e, hit, tiles) { dragIn(g, e, tiles, 4, 0.9); },
    },
    {
        id: 'bile_spitter', biome: 'flesh', weight: 20,
        base: { name: 'Bile Spitter', icon: '🤮', color: '#bef264', ai: 'ranged', hp: 46, atk: 13, def: 0, xp: 130 },
        onShot(g, e, victim) {
            if (!g.zones) g.zones = [];
            g.zones = g.zones.filter(z => !(z.acid && z.x === victim.x && z.y === victim.y));
            g.zones.push({ x: victim.x, y: victim.y, r: 0, turns: ACID_TURNS, dmg: 0, acid: true, life: ACID_TURNS, born: g.player.turnNo || 0, source: e.name });
        },
    },
];
