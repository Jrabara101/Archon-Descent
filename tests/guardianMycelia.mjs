// Stage 4A Task 3: Mother Mycelia. Usage: node tests/guardianMycelia.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(() => {
    const out = {}; const ID = 'mother_mycelia'; let g, b, p;
    const at = { boss: [20, 20], hero: [27, 20], hp: 6000 };
    const caps = () => g.destructibles.filter(d => d.type === 'puffcap');
    const near = d => Math.max(Math.abs(d.x - b.x), Math.abs(d.y - b.y));
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); out.mark = { marks: window.__marks().length, caps: caps().length, zero: g.telegraphs.every(t => t.dmg === 0) };
    window.__turn(1); out.sprout = { n: caps().length, reach: caps().every(d => near(d) <= 3) };
    window.__turn(1); const gather = window.__marks().length; window.__turn(1); out.gather = { marks: gather, hp: b.hp, at: [b.x, b.y] };
    window.__turn(1); out.feed = { hp: b.hp, caps: caps().length, clouds: g.zones.length, exposed: b.exposed || 0, over: !b.gs.move, cd: b.gs.cd };
    // Burst all but one, then all
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(3); caps().slice(1).forEach(d => g.burstPuffcap(d)); g.zones = []; window.__turn(2); out.one = b.hp;
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(3); caps().slice().forEach(d => g.burstPuffcap(d)); g.zones = []; window.__turn(2); out.none = { hp: b.hp, exposed: b.exposed };
    // Who bursts a cap: not her, but a hero's step, an arrow and a companion
    const one = (cls = 'warrior') => { ({ g, b, p } = window.__duel(ID, { ...at, cls, cd: 99 })); g.placeDestructible(24, 20, 'puffcap'); };
    one(); window.__put(b, 23, 20); g.enterTile(b); out.her = caps().length;
    one(); window.__put(p, 25, 20); g.enterTile(p); out.step = caps().length;
    one(); const w = window.__wolf(25, 21); g.enterTile(w); out.wolf = caps().length;
    one('ranger'); g.breakDestructibleAt(24, 20, p); out.bump = caps().length;
    // Phase 2: caps round the target, with a way out, six at most however long the fight
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 4000, phase: 2 })); window.__turn(2);
    const ring = caps().filter(d => Math.max(Math.abs(d.x - p.x), Math.abs(d.y - p.y)) === 2); out.ring = { n: ring.length, total: caps().length, out: g.reachableTileSet(p.x, p.y).has('12,12') };
    out.max = 0; for (let i = 0; i < 60; i++) { window.__put(p, 13 + (i * 5) % 15, 13 + (i * 7) % 15); if (p.x === b.x && p.y === b.y) p.x++; window.__turn(1, (i % 9) / 10); g.zones = []; out.max = Math.max(out.max, caps().length); }
    // Left alone she never heals more than 30%
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 5100 })); let healed = 0; for (let i = 0; i < 90; i++) { const was = b.hp; window.__turn(1); healed += Math.max(0, b.hp - was); b.hp = 5100; } out.cap = healed;
    // Saved while gathering
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(3); b = window.__reload(); window.__turn(2); out.save = { hp: b.hp, caps: caps().length };
    return out;
});
check('turn 1 only marks three spots', r.mark.marks === 3 && r.mark.caps === 0 && r.mark.zero, r.mark);
check('turn 2 they sprout within her reach', r.sprout.n === 3 && r.sprout.reach, r.sprout);
check('she gathers for two turns without moving or healing', r.gather.marks === 3 && r.gather.hp === 6000 && J(r.gather.at) === J([20, 20]), r.gather);
check('she eats all three for 4% each, with no poison cloud', r.feed.hp === 7200 && r.feed.caps === 0 && r.feed.clouds === 0 && !r.feed.exposed && r.feed.over && r.feed.cd === 7, r.feed);
check('one cap left heals 4%', r.one === 6400, r.one);
check('no caps left: no healing, exposed 3', r.none.hp === 6000 && r.none.exposed === 3, r.none);
check('she never bursts a cap; the hero, a companion and a blow do', r.her === 1 && r.step === 0 && r.wolf === 0 && r.bump === 0, r);
check('phase 2 rings the target and leaves a way out', r.ring.n >= 3 && r.ring.total <= 6 && r.ring.out, r.ring);
check('never more than six of her caps', r.max > 0 && r.max <= 6, r.max);
check('left alone she heals 30% at most over the fight', r.cap === 3000, r.cap);
check('saved while gathering: she still feeds', r.save.hp === 7200 && r.save.caps === 0, r.save);
await done();
