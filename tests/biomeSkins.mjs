// Stage 3 Task 4: six new looks, music, and the stand-in enemies and guardians.
// Usage: node tests/biomeSkins.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const J = JSON.stringify;
const NEW = ['frostbound', 'fungal', 'hallowed', 'prism', 'storm', 'flesh'];

await page.evaluate(async () => {
    window.__b = await import('/src/game/biomes.js');
    // A path that passes through `id`, at a level inside its tier
    window.__in = (id, offset) => {
        const g = window.game, { BIOMES, TIERS } = window.__b, tier = BIOMES[id].tier;
        g.meta.devNewBiomes = true; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.biomePath = TIERS.map((t, i) => (i === tier ? id : t[0]));
        g.level = tier * 5 + offset; g.generateLevel(); g.ui.closeAllModals(); return g;
    };
});

const looks = await page.evaluate(() => {
    const g = window.game; const out = {};
    for (const id of window.__b.ALL_BIOMES) { g.textures.setBiome(id); out[id] = [g.textures.floorCanvas.toDataURL(), g.textures.wallCanvas.toDataURL()]; }
    return out;
});
const floors = Object.values(looks).map(l => l[0]), walls = Object.values(looks).map(l => l[1]);
check('all ten floors look different', new Set(floors).size === 10, String(new Set(floors).size));
check('all ten walls look different', new Set(walls).size === 10, String(new Set(walls).size));

const cfg = await page.evaluate(async () => { const { music } = await import('/src/game/audio.js'); return music.configs; });
const BPM = { frostbound: 60, fungal: 70, hallowed: 66, prism: 76, storm: 100, flesh: 84 };
check('each new biome has its own music', NEW.every(id => cfg[id] && cfg[id].bpm === BPM[id] && cfg[id].pad.length === 3 && cfg[id].notes.length === 4 && cfg[id].filter && cfg[id].padLevel && cfg[id].padType && cfg[id].pulseType)
    && new Set(Object.values(cfg).map(c => J(c.notes))).size === 10, J(Object.keys(cfg)));

const rosters = await page.evaluate(ids => {
    const R = { catacombs: ['goblin_scout', 'skeleton_archer', 'savage_orc'], forges: ['fire_elemental', 'lava_orc'], drowned: ['abyssal_angler', 'siren', 'tide_leech', 'drowned_husk'], void: ['void_summoner', 'void_archon'] };
    return ids.map(id => { const g = window.__in(id, 1); g.enemies = []; for (let i = 0; i < 200; i++) g.spawnEnemy(1, 1); const seen = [...new Set(g.enemies.map(e => e.nativeKey))]; const want = R[window.__b.BIOMES[id].roster]; return { id, ok: seen.every(k => want.includes(k)) && seen.length === want.length, seen }; });
}, NEW);
check('200 spawns in each new biome use only its stand-in roster', rosters.every(r => r.ok), J(rosters));

const KIN = { catacombs: 'bone_colossus', forges: 'molten_behemoth', drowned: 'tidemother' };
const bosses = await page.evaluate(ids => ids.map(id => {
    const logs = []; const g = window.game; const orig = g.logMessage; g.logMessage = function (m, c) { logs.push(m); return orig.call(this, m, c); };
    window.__in(id, 5); g.logMessage = orig;
    const b = g.enemies.find(e => e.isBoss); const other = window.__b.TIERS[window.__b.BIOMES[id].tier].find(x => x !== id);
    const twin = window.__in(other, 5).enemies.find(e => e.isBoss);
    return { id, key: b.codexKey, name: b.name, hp: b.maxHp, atk: b.atk, twinHp: twin.maxHp, twinAtk: twin.atk, kin: window.__b.BIOMES[id].guardianKin, log: logs.find(l => /has not woken/.test(l)) };
}), NEW);
check('each new biome borrows its kin\'s guardian, never the Void Archon Prime', bosses.every(b => b.key === KIN[b.kin]), J(bosses));
check('the log says whose gate it is', bosses.find(b => b.id === 'flesh').log === 'The Maw has not woken. Bone Colossus holds the gate.' && bosses.find(b => b.id === 'frostbound').log === 'The Rime Warden has not woken. Molten Behemoth holds the gate.', J(bosses.map(b => b.log)));
check('both guardians of a tier are equally strong', bosses.every(b => b.hp === b.twinHp && b.atk === b.twinAtk), J(bosses));

// The epilogue belongs to the last guardian
const epi = await page.evaluate(async () => {
    const g = window.game; let opened = 0; const orig = g.openEpilogue; g.openEpilogue = () => { opened++; };
    const kill = (id, offset) => { window.__in(id, offset); g.meta.stats.bossesDefeated = []; const b = g.enemies.find(e => e.isBoss); g.recordBossKill(b.codexKey); return b.codexKey; };
    g.settings.storyMode = true;
    const k20 = kill('prism', 5); await new Promise(r => setTimeout(r, 2700)); const at20 = opened;
    const k30 = kill('void', 5); g.recordBossKill('void_archon_prime'); await new Promise(r => setTimeout(r, 2700)); const at30 = opened;
    const level = g.level; g.openEpilogue = orig;
    return { k20, at20, k30, at30, level };
});
check('no epilogue at B20 on a branching path; B30 opens it once', epi.at20 === 0 && epi.k30 === 'void_archon_prime' && epi.at30 === 1 && epi.level === 30, J(epi));

const special = await page.evaluate(() => {
    const g = window.game; const out = {};
    const LIQ = { catacombs: 'water', forges: 'magma', drowned: 'water', void: 'ooze', frostbound: 'water', fungal: 'ooze', hallowed: 'water', prism: 'ooze', storm: 'water', flesh: 'ooze' };
    for (const id of window.__b.ALL_BIOMES) {
        window.__in(id, (window.__b.BIOMES[id].tier * 5 + 2) % 4 ? 2 : 3); g.pendingFloorType = 'tide'; g.generateLevel(); g.ui.closeAllModals();
        const tide = g.floorType === 'tide' && g.floorState.kind === LIQ[id];
        g.pendingFloorType = 'hunt'; g.generateLevel(); g.ui.closeAllModals();
        const hunt = g.floorType === 'hunt'; g.player.hp = g.player.maxHp = 1e6;
        for (let i = 0; i < 40 && !g.enemies.some(e => e.hunter); i++) g.currentFloor().onTurn(g);
        const h = g.enemies.find(e => e.hunter);
        out[id] = { tide, hunt, hunter: h && h.name };
    }
    return out;
});
const names = Object.values(special).map(s => s.hunter);
check('Rising Tide and The Hunt work in all ten biomes, each with its own liquid and Hunter', Object.values(special).every(s => s.tide && s.hunt && s.hunter) && new Set(names).size === 10, J(special));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
