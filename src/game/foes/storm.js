// Storm Spire: it strikes where you stood.
import { cheb, dashTo, occupied, runThrough } from './shared.js';

export const storm = [
    {
        id: 'spark_hound', biome: 'storm', weight: 40, every: 3,
        base: { name: 'Spark Hound', icon: '🐕', color: '#fde047', ai: 'melee', hp: 64, atk: 16, def: 3, xp: 130 },
        turn(g, e, target, dist) {
            const run = dist < 2 || e.fs.cd > 0 ? null : runThrough(g, e, target, 5);
            return !!run && g.foeMark(e, run, { dmg: g.enemyAttackPower(e) * 1.2, dx: Math.sign(target.x - e.x), dy: Math.sign(target.y - e.y) });
        },
        land(g, e, hit, tiles) { dashTo(g, e, tiles.slice().reverse().find(t => !occupied(g, t.x, t.y, e))); },
    },
    {
        id: 'stormcaller', biome: 'storm', weight: 30, every: 2,
        base: { name: 'Stormcaller', icon: '🌩️', color: '#93c5fd', ai: 'support', hp: 62, atk: 15, def: 2, xp: 130 },
        turn(g, e, target, dist) {
            if (dist < 2 || dist > 6 || !g.hasClearLine(e.x, e.y, target.x, target.y)) return false;
            if (!(e.fs.cd > 0)) g.foeMark(e, [{ x: target.x, y: target.y }], { dmg: g.enemyAttackPower(e) * 1.3, kind: 'storm' });
            return true; // it holds its ground between bolts
        },
    },
    {
        id: 'rod_golem', biome: 'storm', weight: 30, every: 5,
        base: { name: 'Rod Golem', icon: '🗼', color: '#94a3b8', ai: 'melee', hp: 92, atk: 17, def: 6, xp: 150 },
        turn(g, e, target, dist) {
            if (dist > 2 || e.fs.cd > 0) return false;
            const around = [];
            for (let y = e.y - 2; y <= e.y + 2; y++) for (let x = e.x - 2; x <= e.x + 2; x++) {
                if (cheb({ x, y }, e) > 0 && g.hasClearLine(e.x, e.y, x, y)) around.push({ x, y });
            }
            if (!g.foeMark(e, around, { dmg: g.enemyAttackPower(e) * 1.5, turns: 2, kind: 'storm' })) return false;
            g.logMessage(`${e.name} hums with gathering lightning.`, 'log-combat-enemy');
            return true;
        },
    },
];
