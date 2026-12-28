// Fungal Hollows: growth, healing and grasping roots.
import { TILE } from '../terrain.js';
import { canLay, friendsOf, roomy } from './shared.js';

const MEND = 0.25;

// Roots hold the hero for a turn; companions only stumble.
export function rootAll(g, hit) {
    for (const a of hit) {
        if (a.hp <= 0 || a.down) continue;
        if (a !== g.player) { g.applyStatus(a, 'chill', 2); continue; }
        if (a.immuneTurns > 0 || g.isPlayerImmune()) continue;
        g.applyStatus(a, 'root', 1);
        g.logMessage('Roots hold you fast! You can still fight.', 'log-combat-enemy');
    }
}

export const fungal = [
    {
        id: 'spore_shambler', biome: 'fungal', weight: 40,
        base: { name: 'Spore Shambler', icon: '🍄', color: '#a3e635', ai: 'melee', hp: 72, atk: 17, def: 5, xp: 86 },
        onDeath(g, e) {
            if (!canLay(g, e.x, e.y) || !roomy(g, e.x, e.y)) return; // a cap in a corridor would plug it
            g.map[e.y][e.x] = TILE.BREAKABLE;
            g.destructibles.push({ x: e.x, y: e.y, hp: 1, type: 'puffcap', flammable: true });
            g.logMessage(`A puffcap swells where ${e.name} fell.`, 'log-combat-enemy');
        },
    },
    {
        id: 'myconid_mender', biome: 'fungal', weight: 25, every: 3,
        base: { name: 'Myconid Mender', icon: '🌿', color: '#4ade80', ai: 'support', hp: 46, atk: 13, def: 2, xp: 90 },
        turn(g, e) {
            if (e.fs.cd > 0) return false;
            const hurt = friendsOf(g, e, 4).filter(o => o.hp < o.maxHp * 0.9).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
            if (!hurt) return false;
            const heal = Math.min(hurt.maxHp - hurt.hp, Math.round(hurt.maxHp * MEND));
            hurt.hp += heal;
            e.fs.cd = this.every;
            g.fxBeam(e.x, e.y, hurt.x, hurt.y, '#4ade80', 300);
            g.spawnDamageNumber(hurt.x, hurt.y, `+${heal}`, '#34d399');
            g.logMessage(`${e.name} mends ${hurt.name}.`, 'log-combat-enemy');
            return true;
        },
    },
    {
        id: 'rootsnare', biome: 'fungal', weight: 35, every: 4,
        base: { name: 'Rootsnare', icon: '🌱', color: '#65a30d', ai: 'melee', hp: 62, atk: 17, def: 4, xp: 84 },
        turn(g, e, target, dist) {
            if (e.fs.cd > 0 || dist > 5 || !g.hasClearLine(e.x, e.y, target.x, target.y)) return false;
            return g.foeMark(e, [{ x: target.x, y: target.y }], { dmg: g.enemyAttackPower(e) * 1.4, kind: 'root' });
        },
        land(g, e, hit) { rootAll(g, hit); },
    },
];
