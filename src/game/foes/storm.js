// Storm Spire: it strikes where you stood.
import { cheb, dashTo, occupied, runThrough, stillOpen } from './shared.js';

export const storm = [
    {
        id: 'spark_hound', biome: 'storm', weight: 40, every: 3,
        base: { name: 'Spark Hound', icon: '🐕', color: '#fde047', ai: 'melee', hp: 56, atk: 17, def: 2, xp: 130 },
        turn(g, e, target, dist) {
            const run = dist < 2 || e.fs.cd > 0 ? null : runThrough(g, e, target, 5);
            return !!run && g.foeMark(e, run, { dmg: g.enemyAttackPower(e) * 1.7, dx: Math.sign(target.x - e.x), dy: Math.sign(target.y - e.y) });
        },
        land(g, e, hit, tiles) { dashTo(g, e, stillOpen(g, tiles).slice().reverse().find(t => !occupied(g, t.x, t.y, e))); },
    },
    {
        id: 'stormcaller', biome: 'storm', weight: 25, every: 3,
        base: { name: 'Stormcaller', icon: '🌩️', color: '#93c5fd', ai: 'support', hp: 50, atk: 16, def: 1, xp: 130 },
        turn(g, e, target, dist) {
            if (dist < 2 || dist > 6 || !g.hasClearLine(e.x, e.y, target.x, target.y)) return false;
            if (!(e.fs.cd > 0)) g.foeMark(e, [{ x: target.x, y: target.y }], { dmg: g.enemyAttackPower(e) * 2, kind: 'storm' });
            return true; // it holds its ground between bolts
        },
    },
    {
        id: 'rod_golem', biome: 'storm', weight: 35, every: 6,
        base: { name: 'Rod Golem', icon: '🗼', color: '#94a3b8', ai: 'melee', hp: 84, atk: 17, def: 5, xp: 150 },
        turn(g, e, target, dist) {
            if (dist > 2 || e.fs.cd > 0) return false;
            const around = [];
            for (let y = e.y - 2; y <= e.y + 2; y++) for (let x = e.x - 2; x <= e.x + 2; x++) {
                if (cheb({ x, y }, e) > 0 && g.hasClearLine(e.x, e.y, x, y)) around.push({ x, y });
            }
            if (!g.foeMark(e, around, { dmg: g.enemyAttackPower(e) * 2.4, turns: 2, kind: 'storm' })) return false;
            g.logMessage(`${e.name} hums with gathering lightning.`, 'log-combat-enemy');
            return true;
        },
    },
];
