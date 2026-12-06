// Prints the simulated progression: pace level by depth and hits-to-kill per class.
// Usage: node scripts/sim-progression.mjs
import {
    levelStats, computeHit, scaleEnemy, ELITE_MULT, BOSS_MULT, gearStatBonus, paceLevelAtDepth, FLOOR_MODEL, CLASS_GROWTH,
} from '../src/game/progression.js';

const hits = (atk, def, hp) => Math.ceil(hp / computeHit(atk, def, { variance: false }));
const rows = [];
for (const depth of [1, 3, 5, 10, 15, 20, 30, 40, 50]) {
    const lvl = paceLevelAtDepth(depth);
    const e = scaleEnemy(FLOOR_MODEL.avgBase(depth), depth);
    const g = gearStatBonus(depth, 1.5);
    const row = { depth, lvl, enemy: `${e.hp}/${e.atk}/${e.def}` };
    for (const cls of Object.keys(CLASS_GROWTH)) {
        const s = levelStats(cls, lvl);
        const atk = s.atk + g, def = s.def + g;
        // "you→enemy / enemy→you" for normal, elite, guardian
        row[cls] = [
            `${hits(atk, e.def, e.hp)}/${hits(e.atk, def, s.maxHp)}`,
            `${hits(atk, e.def, e.hp * ELITE_MULT.hp)}/${hits(e.atk * ELITE_MULT.atk, def, s.maxHp)}`,
            `${hits(atk, e.def * BOSS_MULT.def, e.hp * BOSS_MULT.hp)}/${hits(e.atk * BOSS_MULT.atk, def, s.maxHp)}`,
        ].join(' ');
    }
    rows.push(row);
}
console.log('Cells: normal  elite  guardian, each "your hits to kill / its hits to kill you". Enemy = HP/ATK/DEF.');
console.table(rows);
