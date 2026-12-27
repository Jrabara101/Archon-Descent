// The Maw: drags you in and feeds on living flesh. Fire takes its floor away.
import { TILE } from '../terrain.js';
import { DIRS8, allCanStep, cheb, holdsStill, key, layTiles, moveTo, occupied, partyOf, pillars, solidAt } from './shared.js';

const REACH = 8;
const DRAG = [3, 5];          // tiles, by phase
const BITE_MULT = 1.5;
const FLESH_HEAL = 0.02, FLESH_CAP = 40, SPIT_SIZE = 6, SEEK = 3;
const BURNT_EXPOSED = 3;
const BARRELS = [6, 8, 1, 3]; // pillars, counted clockwise from the east: two beside the Maw, two by the entrance
const PATCH = 8;

const isFlesh = (g, x, y) => !!g.map[y] && g.map[y][x] === TILE.FLESH;
const inSight = (g, boss, a) => cheb(a, boss) <= REACH && g.hasClearLine(boss.x, boss.y, a.x, a.y);
const canHeal = (g, boss) => boss.hp < boss.maxHp && (boss.gs.healed || 0) < Math.floor(boss.maxHp * 0.3);

// The flesh joined to a tile, nearest first.
function patchAt(g, x, y, limit = 60) {
    if (!isFlesh(g, x, y)) return [];
    const seen = new Set([key(x, y)]), queue = [{ x, y }];
    for (let i = 0; i < queue.length && queue.length < limit; i++) for (const [dx, dy] of DIRS8) {
        const nx = queue[i].x + dx, ny = queue[i].y + dy, k = key(nx, ny);
        if (!seen.has(k) && isFlesh(g, nx, ny)) { seen.add(k); queue.push({ x: nx, y: ny }); }
    }
    return queue.map(t => key(t.x, t.y));
}

// Drag one actor along the line to the Maw. It stops before anything solid, a chasm or someone else.
function drag(g, boss, actor) {
    const from = { x: actor.x, y: actor.y }, passed = [];
    let at = from;
    for (const t of g.traceLine(from.x, from.y, boss.x, boss.y).slice(0, DRAG[boss.phase >= 2 ? 1 : 0])) {
        if (solidAt(g, t.x, t.y) || g.map[t.y][t.x] === TILE.CHASM || occupied(g, t.x, t.y, actor)) break;
        passed.push(at); at = t;
    }
    if (at === from) return;
    moveTo(g, actor, at.x, at.y);
    if (boss.phase >= 2) layTiles(g, boss, passed, TILE.FLESH, FLESH_CAP);
}

function spit(g, boss) {
    const around = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) around.push({ x: boss.x + dx, y: boss.y + dy });
    around.sort((a, b) => Math.hypot(a.x - boss.x, a.y - boss.y) - Math.hypot(b.x - boss.x, b.y - boss.y));
    const free = around.filter(t => g.map[t.y] && g.map[t.y][t.x] === TILE.FLOOR && !occupied(g, t.x, t.y, boss)).slice(0, SPIT_SIZE);
    if (layTiles(g, boss, free, TILE.FLESH, FLESH_CAP, boss)) g.logMessage(`${boss.name} retches living flesh onto the floor.`, 'log-combat-enemy');
}

export const maw = {
    id: 'the_maw', biome: 'flesh', name: 'The Maw', icon: '👄', color: '#fb7185',
    every: [6, 4],
    hint: 'The Maw feeds on the living floor. Set it alight!',

    // Four pillars are barrels; its flesh grows beside the two nearest it, so anyone can start the fire.
    arena(g, cx, cy) {
        const at = i => ({ x: Math.round(cx + Math.cos(i * Math.PI / 5) * 8.8), y: Math.round(cy + Math.sin(i * Math.PI / 5) * 8.8) });
        const ring = pillars(g, cx, cy);
        for (const i of BARRELS) { const p = at(i), d = ring.find(o => o.x === p.x && o.y === p.y); if (d) d.type = 'barrel'; }
        for (const i of BARRELS.slice(0, 2)) { const p = at(i); g.placeBlob(p.x, p.y + 1, TILE.FLESH, PATCH); }
        g.placeBlob(cx, cy - 11, TILE.FLESH, PATCH);
    },

    start(g, boss) {
        const prey = partyOf(g).filter(a => inSight(g, boss, a)).sort((a, b) => cheb(a, boss) - cheb(b, boss));
        if (!prey.length) return false;
        const lines = prey.map(a => g.traceLine(boss.x, boss.y, a.x, a.y));
        const marked = () => new Set(lines.flat().map(t => key(t.x, t.y)));
        while (lines.length > 1 && !allCanStep(g, marked())) lines.pop();
        for (const t of lines.flat()) g.warn(t.x, t.y, { kind: 'pull' });
        g.logMessage(`${boss.name} draws a long breath.`, 'log-combat-enemy');
        boss.gs.move = { line: [...marked()] };
        return true;
    },

    // The pull belongs to its marks: note the turn they come due.
    beforeStrike(g, boss) {
        if (g.telegraphs.some(t => t.kind === 'pull' && t.turnsLeft <= 1)) boss.gs.move.due = g.player.turnNo;
    },

    step(g, boss, target) {
        if (boss.gs.move.due !== g.player.turnNo) { // haste skipped its turn and the marks ran out: mark again
            for (const k of boss.gs.move.line) { const [x, y] = k.split(',').map(Number); g.warn(x, y, { kind: 'pull' }); }
            return holdsStill(g, boss, target);
        }
        const line = new Set(boss.gs.move.line), bitten = new Set();
        boss.gs.move = null;
        const prey = partyOf(g).filter(a => line.has(key(a.x, a.y)) && inSight(g, boss, a)).sort((a, b) => cheb(a, boss) - cheb(b, boss));
        for (const a of prey) {
            drag(g, boss, a);
            if (cheb(a, boss) <= 1) g.strikeWarning({ x: a.x, y: a.y, dmg: boss.atk * BITE_MULT, source: boss.name }, bitten);
        }
        if (prey.length) { g.logMessage(`${boss.name} drags ${prey.some(a => a === g.player) ? 'you' : prey[0].name} in!`, 'log-combat-enemy'); g.triggerCameraShake(8, 200); }
        if (boss.gs.n % 2 === 0) spit(g, boss);
        return true;
    },

    // Its floor feeds it, and burning that floor hurts it.
    onTurn(g, boss) {
        const gs = boss.gs;
        if (!gs) return;
        const burning = k => (g.zones || []).some(z => z.wildfire && key(z.x, z.y) === k);
        if ((gs.patch || []).some(burning)) {
            gs.patch = [];
            g.exposeGuardian(boss, BURNT_EXPOSED, 'The flesh shrivels in the fire.');
            return;
        }
        if (isFlesh(g, boss.x, boss.y) && canHeal(g, boss)) g.guardianHeal(boss, boss.maxHp * FLESH_HEAL);
        gs.patch = patchAt(g, boss.x, boss.y);
    },

    // Wounded, it keeps to flesh while that can still heal it.
    idle(g, boss, target) {
        if (!canHeal(g, boss) || cheb(boss, target) <= 1) return false;
        if (isFlesh(g, boss.x, boss.y)) return true;
        let near = null;
        for (let dy = -SEEK; dy <= SEEK; dy++) for (let dx = -SEEK; dx <= SEEK; dx++) {
            const t = { x: boss.x + dx, y: boss.y + dy };
            if (isFlesh(g, t.x, t.y) && !occupied(g, t.x, t.y, boss) && (!near || cheb(t, boss) < cheb(near, boss))) near = t;
        }
        if (!near) return false;
        const steps = DIRS8.map(([dx, dy]) => ({ x: boss.x + dx, y: boss.y + dy, dx, dy }))
            .filter(t => !solidAt(g, t.x, t.y) && g.map[t.y][t.x] !== TILE.CHASM && !occupied(g, t.x, t.y, boss) && cheb(t, near) < cheb(boss, near)
                && !(t.dx && t.dy && solidAt(g, t.x, boss.y) && solidAt(g, boss.x, t.y)))
            .sort((a, b) => Math.hypot(a.x - near.x, a.y - near.y) - Math.hypot(b.x - near.x, b.y - near.y));
        if (!steps.length) return false;
        boss.x = steps[0].x; boss.y = steps[0].y;
        return true;
    },
};
