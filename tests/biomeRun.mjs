// Stage 3 Task 9: two whole branching runs, B01 to B31, taking the first biome at every fork and then the
// second, with some random play on every floor. Usage: node tests/biomeRun.mjs [url]
import { openGame } from './arenaKit.mjs';

const kits = await Promise.all([0, 1].map(() => openGame(process.argv[2])));
const { check, done } = kits[0];

async function run({ page }, pick) {
    await page.evaluate(() => {
        const g = window.game; g.meta.devNewBiomes = true; g.updateSettings({ storyMode: false, showHowToPlay: false }); g.startGame('ranger'); g.ui.closeAllModals(); g.transition = null;
        // No level-ups: they would reset the huge HP mid-turn and open the talent picker over the route choice
        g.checkLevelUp = () => {};
        const refresh = g.refreshPlayerStats; g.refreshPlayerStats = function (...a) { const r = refresh.apply(this, a); this.player.hp = this.player.maxHp = 1e6; return r; };
        window.__play = turns => {
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]; const level = g.level;
            for (let i = 0; i < turns && g.level === level && !g.transition; i++) {
                g.player.hp = g.player.maxHp = 1e6; g.player.mp = 999; g.companions().forEach(c => { c.hp = c.maxHp = 1e6; });
                if (g.ui.topModal()) g.ui.closeAllModals();
                const r = Math.random();
                if (r < 0.12) { g.player.skillCooldown = 0; g.useSkill(); } else if (r < 0.24) g.shootNearest();
                else { const d = dirs[Math.floor(Math.random() * 8)]; g.executeTurn(d[0], d[1]); }
                if (!g.map[g.player.y] || [0, 4, 6, 9, 10].includes(g.map[g.player.y][g.player.x])) throw new Error(`hero inside tile ${g.map[g.player.y] && g.map[g.player.y][g.player.x]} on B${g.level}`);
            }
        };
        window.__leave = () => {
            g.ui.closeAllModals(); g.enemies = []; // the guardian too
            g.destructibles.filter(d => d.type === 'ward_pillar').forEach(d => { for (let i = 0; i < 6 && g.destructibles.includes(d); i++) g.breakDestructibleAt(d.x, d.y); });
            g.enemies = []; g.descendStairsAt(g.stairs.x, g.stairs.y);
        };
    });
    const log = [];
    for (let guard = 0; guard < 60; guard++) {
        await page.waitForFunction(() => !window.game.transition, null, { timeout: 15000 });
        const at = await page.evaluate(() => { const g = window.game; g.ui.closeAllModals(); return { level: g.level, biome: g.textures.currentBiome, floor: g.floorType, over: !!g.gameOverHandled }; });
        log.push(at);
        if (at.level >= 31 || at.over) break;
        await page.evaluate(() => window.__play(45));
        await page.waitForFunction(() => !window.game.transition, null, { timeout: 15000 });
        if (await page.evaluate(L => window.game.level !== L, at.level)) continue; // fell down a chasm
        await page.evaluate(() => window.__leave());
        await page.waitForTimeout(60);
        if (await page.evaluate(() => { const t = window.game.ui.topModal(); return !!(t && t.type === 'route' && t.props.biomes); })) {
            await page.locator('.route[data-biome]').nth(pick).click();
            await page.waitForTimeout(400); // the floor step ignores the tail of a double click
        }
        if (await page.evaluate(() => { const t = window.game.ui.topModal(); return !!(t && t.type === 'route'); })) await page.locator('.route').first().click();
        await page.waitForFunction(L => window.game.level > L, at.level, { timeout: 15000 }).catch(async () => {
            throw new Error('stuck: ' + JSON.stringify(await page.evaluate(() => { const g = window.game, t = g.ui.topModal(); return { level: g.level, floor: g.floorType, biome: g.textures.currentBiome, path: g.biomePath, top: t && t.type, props: t && Object.keys(t.props || {}), transition: g.transition && g.transition.phase, stairs: g.stairs, seal: g.currentFloor()?.onStairs?.(g), foes: g.enemies.length, arena: g.isBossArena, over: g.gameOverHandled, state: g.state, log: [...document.querySelectorAll('.log-system')].slice(-3).map(e => e.textContent) }; })));
        });
    }
    return { log, path: await page.evaluate(() => window.game.biomePath.slice()) };
}

const [a, b] = await Promise.all([run(kits[0], 0), run(kits[1], 1)]);
const want = [['catacombs', 'forges', 'drowned', 'hallowed', 'storm', 'void'], ['catacombs', 'frostbound', 'fungal', 'prism', 'flesh', 'void']];
[a, b].forEach((r, i) => {
    const name = i ? 'second' : 'first', last = r.log[r.log.length - 1];
    check(`a run taking the ${name} biome at every fork reaches B31`, last.level >= 31 && !last.over, last);
    check(`the ${name} run follows its path all the way`, JSON.stringify(r.path) === JSON.stringify(want[i]) && r.log.every(l => l.biome === want[i][Math.min(5, Math.floor((l.level - 1) / 5))]), r);
    console.log(`  ${r.log.map(l => l.floor || '-').join(' ')}`);
});
check('no page errors in the second run', kits[1].errors.length === 0, kits[1].errors.join(' | '));
await kits[1].browser.close();
await done();
