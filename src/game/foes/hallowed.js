// Hallowed Ruin: the faithful who stayed.
import { cheb, friendsOf } from './shared.js';

const RING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

export const hallowed = [
    {
        id: 'lantern_acolyte', biome: 'hallowed', weight: 25, every: 3,
        base: { name: 'Lantern Acolyte', icon: '🏮', color: '#fde68a', ai: 'support', hp: 60, atk: 15, def: 3, xp: 130 },
        turn(g, e, target) {
            if (e.fs.cd > 0) return false;
            const friend = friendsOf(g, e, 5).filter(o => !o.wardCharge).sort((a, b) => cheb(a, target) - cheb(b, target))[0];
            if (!friend) return false;
            friend.wardCharge = 1;
            friend.warded = true;
            e.fs.cd = this.every;
            g.fxBeam(e.x, e.y, friend.x, friend.y, '#fde68a', 300);
            g.logMessage(`${e.name} shields ${friend.name} with light.`, 'log-combat-enemy');
            return true;
        },
    },
    {
        id: 'penitent', biome: 'hallowed', weight: 40,
        base: { name: 'Penitent', icon: '🙏', color: '#fca5a5', ai: 'melee', hp: 74, atk: 18, def: 3, xp: 130 },
        power: (g, e) => 1 + 1.25 * (1 - Math.max(0, e.hp) / e.maxHp),
    },
    {
        id: 'censer_knight', biome: 'hallowed', weight: 35, every: 3,
        base: { name: 'Censer Knight', icon: '⚱️', color: '#fcd34d', ai: 'melee', hp: 82, atk: 18, def: 6, xp: 145 },
        turn(g, e, target, dist) {
            if (dist > 1 || e.fs.cd > 0 || !g.hasClearLine(e.x, e.y, target.x, target.y)) return false;
            const at = RING.findIndex(([dx, dy]) => dx === target.x - e.x && dy === target.y - e.y);
            const arc = [-2, -1, 0, 1, 2].map(i => RING[(at + i + 8) % 8]).map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy }));
            return g.foeMark(e, arc, { dmg: g.enemyAttackPower(e) * 2.3, kind: 'light', burn: 2 });
        },
    },
];
