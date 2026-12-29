// Hollow King (Void): echoes the last skill you used. Feed him a gentle one and he has nothing to throw.
import { scaleMinion } from '../progression.js';
import { SKILL_DB } from '../skillData.js';
import { canEscape } from '../foes/shared.js';
import { DIRS8, bind, cheb, holdsStill, moveTo, servants, square, solidAt, steered } from './shared.js';

const EXPOSED_TURNS = 3, SERVANTS = 3, BOLT_REACH = 9;
const WRAITH = { hp: 30, atk: 8, def: 1, xp: 25 };

// What each hero skill becomes in his hands.
const KINDS = {
    bolt: ['fireball', 'drain_life', 'piercing_shot', 'multishot', 'chain_lightning', 'holy_strike', 'poison_blade', 'fan_of_knives', 'shield_slam', 'death_mark'],
    blast: ['frost_nova', 'meteor_storm', 'divine_judgment', 'titans_wrath', 'whirlwind', 'consecration', 'rain_of_arrows'],
    leap: ['shadowstep', 'charge', 'blink', 'disengage'],
    summon: ['raise_skeleton', 'army_of_the_dead'],
    empty: ['battle_cry', 'lay_on_hands', 'divine_shield', 'bone_armor', 'smoke_bomb', 'snare_trap', 'curse_of_weakness'],
};
export const ECHOES = Object.fromEntries(Object.entries(KINDS).flatMap(([kind, ids]) => ids.map(id => [id, kind])));

// Mark tiles if everyone the player steers can be clear of them in time.
function mark(g, boss, tiles, turns, mult) {
    const open = tiles.filter(t => !solidAt(g, t.x, t.y));
    if (!open.length || !steered(g).every(a => canEscape(g, a, open.map(t => ({ ...t, turnsLeft: turns }))))) return false;
    for (const t of open) g.warn(t.x, t.y, { dmg: g.markPower(boss) * mult, turns, source: boss.name, kind: 'void' });
    return true;
}

const ACTS = {
    bolt(g, boss, target) {
        const line = [];
        for (const t of g.traceLine(boss.x, boss.y, target.x, target.y, BOLT_REACH).slice(0, BOLT_REACH)) { if (g.blocksLine(t.x, t.y)) break; line.push(t); }
        return line.some(t => t.x === target.x && t.y === target.y) && mark(g, boss, line, 1, 1.5);
    },
    blast(g, boss, target) {
        return cheb(boss, target) <= 2 && mark(g, boss, square(boss, 2).filter(t => cheb(t, boss) > 0 && g.hasClearLine(boss.x, boss.y, t.x, t.y)), 2, 1.7);
    },
    leap(g, boss, target) {
        const spot = DIRS8.map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy })).filter(t => (t.x === boss.x && t.y === boss.y) || g.isFreeSpawnTile(t.x, t.y))
            .sort((a, b) => Math.hypot(a.x - boss.x, a.y - boss.y) - Math.hypot(b.x - boss.x, b.y - boss.y))[0];
        // Mark first, as if he stood there: no fair mark, no leap
        if (!spot || !mark(g, boss, square(spot, 1).filter(t => cheb(t, spot) > 0), 1, 1.5)) return false;
        if (spot.x !== boss.x || spot.y !== boss.y) moveTo(g, boss, spot.x, spot.y);
        return true;
    },
    summon(g, boss) {
        if (servants(g).length >= SERVANTS) return false;
        const spot = DIRS8.map(([dx, dy]) => ({ x: boss.x + dx, y: boss.y + dy })).find(t => g.isFreeSpawnTile(t.x, t.y));
        if (!spot) return false;
        bind(g, spot.x, spot.y, { name: 'Bound Wraith', icon: '👻', color: '#a855f7', codexKey: 'bound_wraith' }, scaleMinion(WRAITH, g.level));
        return true;
    },
    empty(g, boss) { g.exposeGuardian(boss, EXPOSED_TURNS, 'The echo is empty.'); return true; },
};

function echo(g, boss, target) {
    const id = g.player.lastSkill, name = id && SKILL_DB[id] ? SKILL_DB[id].name : null;
    if (!ACTS[ECHOES[id] || 'bolt'](g, boss, target)) return false;
    g.logMessage(name ? `${boss.name} echoes ${name}.` : `${boss.name} throws a shard of the dark.`, 'log-combat-enemy');
    return true;
}
const marked = g => g.telegraphs.some(t => t.kind === 'void' && !t.owner);

export const hollow = {
    id: 'hollow_king', biome: 'void', alt: true, name: 'Hollow King', icon: '👑', color: '#a78bfa',
    every: [6, 5],
    hint: 'The Hollow King echoes the last skill you used. Feed him a gentle one!',

    start(g, boss, target) {
        if (!echo(g, boss, target)) return false;
        if (marked(g)) boss.gs.move = { second: false };
        return true;
    },

    step(g, boss, target) {
        const m = boss.gs.move;
        if (marked(g)) return holdsStill(g, boss, target);
        if (boss.phase >= 2 && !m.second) {
            m.second = true;
            if (echo(g, boss, target) && marked(g)) return holdsStill(g, boss, target);
        }
        boss.gs.move = null;
        return holdsStill(g, boss, target);
    },
};
