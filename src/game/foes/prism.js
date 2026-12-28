// Prism Deep: things that come apart, and things that throw it back.
import { DIRS8 } from './shared.js';

export const prism = [
    {
        id: 'shardling', biome: 'prism', weight: 40,
        base: { name: 'Shardling', icon: '🔷', color: '#818cf8', ai: 'melee', hp: 62, atk: 15, def: 3, xp: 110 },
        onDeath(g, e) {
            const spots = [[0, 0], ...DIRS8].map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy })).filter(t => g.isFreeSpawnTile(t.x, t.y)).slice(0, 2);
            const hp = Math.max(1, Math.round(e.maxHp * 0.35));
            for (const { x, y } of spots) g.enemies.push({
                ...e, x, y, visualX: e.x, visualY: e.y, name: 'Splinter', hp, maxHp: hp, ghostHp: hp, atk: Math.max(1, Math.round(e.atk * 0.6)),
                xpReward: Math.round(e.xpReward * 0.2), statuses: [], affixes: [], elite: false, isChampion: false, wardCharge: 0, warded: false,
                dying: false, deathTimer: 0, combatTurns: 0, killedBy: undefined, killedByType: undefined, noDrop: true, small: true, fs: {},
            });
            if (spots.length) g.logMessage(`${e.name} splits apart!`, 'log-combat-enemy');
        },
    },
    {
        id: 'mirror_wraith', biome: 'prism', weight: 30,
        base: { name: 'Mirror Wraith', icon: '🪞', color: '#c4b5fd', ai: 'melee', hp: 74, atk: 16, def: 4, xp: 140 },
        onTick(g, e) {
            e.fs.t = ((e.fs.t || 0) + 1) % 5;
            const glint = e.fs.t >= 3;
            const seen = g.fog[e.y] && g.fog[e.y][e.x] === 2;
            if (glint && !e.fs.glint && seen && g.glintTold !== g.level) { g.glintTold = g.level; g.logMessage(`${e.name} glints: attacks from afar will come back at you.`, 'log-system'); }
            e.fs.glint = glint;
        },
    },
    {
        id: 'facet_archer', biome: 'prism', weight: 30, trueBounce: true,
        base: { name: 'Facet Archer', icon: '🏹', color: '#67e8f9', ai: 'ranged', hp: 50, atk: 14, def: 1, xp: 130 },
    },
];
