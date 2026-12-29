// Stage 4B Task 7: random play on generated floors full of the new enemies. Usage: node tests/foeFuzz.mjs [url] [floors per biome]
import { openGame } from './arenaKit.mjs';
const N = Number(process.argv[3]) || 14;
const kits = await Promise.all([0, 1].map(() => openGame(process.argv[2])));
const { check, done } = kits[0];
const play = ({ page }, biomes) => page.evaluate(async ({ biomes, N }) => {
    const g = window.game, bad = [], met = new Set(); let turns = 0, built = 0; g.updateSettings({ storyMode: false, showHowToPlay: false });
    const level = [3, 7, 13, 18, 23, 27], note = s => { if (bad.length < 12) bad.push(s); };
    for (const biome of biomes) for (let n = 0; n < N; n++) {
        window.__floorIn(biome, level[window.__b.BIOMES[biome].tier]); const p = g.player, lv = g.level; g.allies = n % 3 ? [] : g.allies;
        const reach = () => g.reachableTileSet(p.x, p.y).has(`${g.stairs.x},${g.stairs.y}`), open = reach();
        const roots = new Map(g.enemies.filter(e => e.codexKey === 'tendril').map(e => [e, `${e.x},${e.y}`]));
        for (const k of ['drawMinimap', 'saveAutosave']) g[k] = () => {};
        // Every floor gets its named champion, beside a foe that is already there
        const host = g.enemies.find(e => !e.dying), spot = host && g.freeTileBeside(host.x, host.y); if (spot && !g.enemies.some(e => g.championRegistry().some(m => m.id === e.codexKey))) { g.spawnChampion(spot.x, spot.y); g.enemies[g.enemies.length - 1].aware = true; }
        // The generator itself (old code, old enemies too) sometimes stacks two or fills a crate: set those aside
        const seen = new Set(), sound = e => { const k = `${e.x},${e.y}`; if (seen.has(k) || [0, 4, 6, 9, 10].includes(g.map[e.y][e.x])) { built++; return false; } seen.add(k); return true; };
        g.enemies = g.enemies.filter(sound);
        for (let t = 0; t < 70 && g.level === lv; t++) {
            p.hp = p.maxHp; g.gameOverHandled = false; g.transition = null; if (g.ui.topModal()) g.ui.closeAllModals();
            if (t % 10 === 0) { const e = g.enemies.filter(k => !k.dying)[0], s = e && g.freeTileBeside(e.x, e.y); if (s && (!open || g.reachableTileSet(s.x, s.y).has(`${g.stairs.x},${g.stairs.y}`))) { /* never into a chamber that only a ladder leaves */  p.x = s.x; p.y = s.y; g.updateFOV(); } }
            if (t % 14 === 9) g.serializeRun();
            const foe = g.enemies.find(e => !e.dying && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1);
            const [dx, dy] = foe && Math.random() < 0.6 ? [foe.x - p.x, foe.y - p.y] : [Math.floor(Math.random() * 3) - 1, Math.floor(Math.random() * 3) - 1];
            if (g.stairs.x === p.x + dx && g.stairs.y === p.y + dy) continue;
            const was = p.turnNo; try { if (dx || dy) g.executeTurn(dx, dy); if (p.turnNo === was) g.postTurnSystems(); } catch (e) { note(`${biome} threw ${e.message}`); break; }
            turns++;
            const live = g.enemies.filter(e => !e.dying && e.hp > 0), at = new Map();
            for (const a of [p, ...live, ...g.allies.filter(a => !a.down)]) { const k = `${a.x},${a.y}`; if (at.has(k)) note(`${biome} two on ${k}: ${at.get(k)} & ${a.name || 'hero'} t${t} ${g.floorType}`); at.set(k, a.name || 'hero'); }
            for (const e of live) { met.add(e.codexKey); if ([undefined, 0, 4, 6, 9, 10].includes(g.map[e.y] && g.map[e.y][e.x])) note(`${biome} ${e.name} inside ${g.map[e.y][e.x]} t${t} ${g.floorType}`); }
            for (const m of g.telegraphs) if (m.owner && !live.some(e => e.fs && e.fs.id === m.owner && e.fs.move)) note(`${biome} mark without an owner`);
            const ids = live.filter(e => e.fs && e.fs.id).map(e => e.fs.id); if (new Set(ids).size !== ids.length) note(`${biome} shared id`);
            for (const e of live) if (e.fs && e.fs.move && !g.telegraphs.some(m => m.owner === e.fs.id)) note(`${biome} ${e.name} winds up unmarked`);
            for (const [e, k] of roots) if (!e.dying && `${e.x},${e.y}` !== k && g.map[e.y][e.x] !== 15) { note(`${biome} tendril moved`); roots.set(e, `${e.x},${e.y}`); }
        }
        if (g.level === lv && open && !g.floorType && !reach()) note(`${biome} stairs cut off`);
        for (const k of ['drawMinimap', 'saveAutosave']) delete g[k];
    }
    // The alternate guardians, in their real arenas, against a hero who wanders, hits and casts
    const cast = Object.keys((await import('/src/game/guardians/hollow.js')).ECHOES);
    for (const m of g.guardianRegistry().filter(k => k.alt && biomes.includes(k.biome))) for (let n = 0; n < 5; n++) {
        const b = window.__arenaOf(m), p = g.player, lv = g.level; for (const k of ['drawMinimap', 'saveAutosave', 'checkLevelUp']) g[k] = () => {};
        const ground = () => g.reachableTileSet(p.x, p.y).size, size = ground(); let trapped = 0;
        for (let t = 0; t < 140 && !b.dying && g.level === lv; t++) {
            p.hp = p.maxHp; g.gameOverHandled = false; g.transition = null; if (g.ui.topModal()) g.ui.closeAllModals();
            if (t === 50) b.phase = 2; if (t % 9 === 0) p.lastSkill = cast[Math.floor(Math.random() * cast.length)]; if (t % 23 === 7) g.applyStatus(b, 'stun', 1); if (t % 14 === 9) g.serializeRun();
            b.hp = Math.max(b.hp, Math.round(b.maxHp * 0.3));
            const dx = Math.floor(Math.random() * 3) - 1, dy = Math.floor(Math.random() * 3) - 1, was = p.turnNo;
            try { if (dx || dy) g.executeTurn(dx, dy); if (p.turnNo === was) g.postTurnSystems(); } catch (e) { note(`${m.id} threw ${e.message}`); break; }
            turns++; const live = g.enemies.filter(e => !e.dying && e.hp > 0), at = new Set();
            for (const a of [p, ...live, ...g.allies.filter(a => !a.down)]) { const k = `${a.x},${a.y}`; if (at.has(k)) note(`${m.id} two on ${k} t${t}: ${a.name || 'hero'}`); at.add(k); }
            for (const e of live) if ([undefined, 0, 4, 6, 9, 10].includes(g.map[e.y] && g.map[e.y][e.x])) note(`${m.id} ${e.name} inside ${g.map[e.y][e.x]} t${t}`);
            if (b.under && !b.gs.move) note(`${m.id} under water with no move`); if (live.filter(e => e.boundToBoss).length > 4) note(`${m.id} too many servants`);
            if (ground() < 9) trapped++;
        }
        if (trapped > 6) note(`${m.id} walled the hero in for ${trapped} turns`);
        b.under = false; b.hp = 0; g.checkEnemyDeaths(); if (g.telegraphs.some(t => t.kind) || g.enemies.some(e => e.boundToBoss && !e.dying && e.hp > 0) || g.destructibles.some(d => d.type === 'bones')) note(`${m.id} left something behind`);
        if (!g.reachableTileSet(p.x, p.y).has(`${g.stairs.x},${g.stairs.y}`)) note(`${m.id} stairs cut off`); met.add(m.id);
        for (const k of ['drawMinimap', 'saveAutosave', 'checkLevelUp']) delete g[k];
    }
    return { bad, met: [...met], turns, built };
}, { biomes, N });
const [a, b] = await Promise.all([play(kits[0], ['frostbound', 'fungal', 'hallowed', 'forges', 'catacombs']), play(kits[1], ['prism', 'storm', 'flesh', 'drowned', 'void'])]);
const met = new Set([...a.met, ...b.met]);
console.log(`  ${a.turns + b.turns} turns; ${a.built + b.built} enemies misplaced by the generator`);
check('no exceptions, stacked or walled-in actors, orphan marks, or blocked stairs', a.bad.length + b.bad.length === 0, [...a.bad, ...b.bad]);
check('all ten champions and four alternates were met', ['captain_osric', 'gorrund', 'hrima', 'old_undertow', 'bramblewife', 'sister_vesper', 'shattered_twin', 'thunderjaw', 'glutton_prince', 'herald_nothing', 'bone_bishop', 'anvil_king', 'leviathan', 'hollow_king'].every(k => met.has(k)), [...met]);
check('all twenty were met', ['ice_runner', 'hail_slinger', 'shiver_wisp', 'spore_shambler', 'myconid_mender', 'rootsnare', 'lantern_acolyte', 'penitent', 'censer_knight', 'shardling', 'mirror_wraith', 'facet_archer', 'spark_hound', 'stormcaller', 'rod_golem', 'gorger', 'tendril', 'bile_spitter', 'cinder_imp', 'bellows_smith'].every(k => met.has(k)), [...met]);
check('no page errors in the second page', kits[1].errors.length === 0, kits[1].errors.join(' | '));
await kits[1].browser.close();
await done();
