// Spore Garden (spec floor 9): overgrown caverns full of chain reactions.
// Puffcaps burst into poison clouds, Thornvines block until cut or burned, Bloodblooms heal. Fire spreads along plants.
import { TILE } from '../terrain.js';

export const PLANT_HP = { puffcap: 1, thornvine: 2, bloodbloom: 1 };
const NEAR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

function freeFloor(g, x, y) {
    return g.map[y] && g.map[y][x] === TILE.FLOOR
        && !(g.player.x === x && g.player.y === y) && !(g.stairs && g.stairs.x === x && g.stairs.y === y)
        && !g.enemies.some(e => e.x === x && e.y === y) && !g.chests.some(c => c.x === x && c.y === y)
        && !(g.shrines || []).some(s => s.x === x && s.y === y) && !(g.itemsOnGround || []).some(i => i.x === x && i.y === y)
        && !(g.captives || []).some(c => c.x === x && c.y === y);
}

function plant(g, x, y, type) {
    g.map[y][x] = TILE.BREAKABLE;
    const d = { x, y, type, hp: PLANT_HP[type], flammable: true };
    g.destructibles.push(d);
    return d;
}

function unplant(g, d) {
    const i = g.destructibles.indexOf(d);
    if (i >= 0) g.destructibles.splice(i, 1);
    g.map[d.y][d.x] = TILE.FLOOR;
}

function stairsReachable(g) {
    return g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`);
}

function randomFloorTile(g, avoidStart = 0) {
    for (let i = 0; i < 200; i++) {
        const x = 1 + Math.floor(Math.random() * (g.mapWidth - 2)), y = 1 + Math.floor(Math.random() * (g.mapHeight - 2));
        if (!freeFloor(g, x, y)) continue;
        if (avoidStart && Math.max(Math.abs(x - g.player.x), Math.abs(y - g.player.y)) <= avoidStart) continue;
        return { x, y };
    }
    return null;
}

// Place a plant only if the stairs stay reachable with every plant counted as a wall.
function tryPlant(g, x, y, type) {
    const d = plant(g, x, y, type);
    if (stairsReachable(g)) return d;
    unplant(g, d);
    return null;
}

export const spores = {
    id: 'spores',
    name: 'Spore Garden',
    icon: '🍄',
    rule: 'Puffcaps burst into poison clouds when anything steps beside them. Fire spreads along the plants.',
    counter: 'Lure foes past Puffcaps, or burn a patch clear.',
    minDepth: 3,
    weight: 10,

    generate(g) {
        // A few cavern layouts leave the stairs behind a shrine or crate: re-roll those.
        for (let attempt = 0; attempt < 12; attempt++) {
            if (attempt > 0) g.clearFloorContents();
            g.generateCaverns();
            if (stairsReachable(g)) break;
        }
        g.routeModifier = null;
        const puffs = rnd(8, 14);
        for (let n = 0, tries = 0; n < puffs && tries < 400; tries++) {
            const t = randomFloorTile(g, 2);
            if (t && tryPlant(g, t.x, t.y, 'puffcap')) n++;
        }
        const clumps = rnd(6, 10);
        for (let n = 0, tries = 0; n < clumps && tries < 300; tries++) {
            const t = randomFloorTile(g, 2);
            if (!t || !tryPlant(g, t.x, t.y, 'thornvine')) continue;
            n++;
            let { x, y } = t;
            for (let k = rnd(1, 3); k > 0; k--) {
                const [dx, dy] = NEAR8[Math.floor(Math.random() * 4)];
                if (!freeFloor(g, x + dx, y + dy)) break;
                if (!tryPlant(g, x + dx, y + dy, 'thornvine')) break;
                x += dx; y += dy;
            }
        }
        for (let n = 0, tries = 0; n < 3 && tries < 300; tries++) {
            const t = randomFloorTile(g, 1);
            if (t && tryPlant(g, t.x, t.y, 'bloodbloom')) n++;
        }
    },

    // Anything that ends a step next to a Puffcap bursts it.
    onEnter(g, actor) {
        const near = g.destructibles.filter(d => d.type === 'puffcap' && Math.max(Math.abs(d.x - actor.x), Math.abs(d.y - actor.y)) === 1);
        near.forEach(d => g.burstPuffcap(d));
    },

    // Foes (unless enraged) and companions avoid the tiles around Puffcaps when another way exists.
    pathCost(g, actor, x, y) {
        if (actor === g.player || actor.enraged || (g.hasStatus && g.hasStatus(actor, 'enrage'))) return 0;
        return g.destructibles.some(d => d.type === 'puffcap' && Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) <= 1) ? 3 : 0;
    },

    hud(g) {
        return `Bloodblooms ${g.destructibles.filter(d => d.type === 'bloodbloom').length}`;
    },
};
