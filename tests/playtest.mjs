// Phase 1 Task 8: scripted playtest. Each class fights real generated floors at depths 1-12 with the
// real combat round, earning real XP. Reports level by depth, damage per enemy hit, hits to kill.
// Not pass/fail by itself: prints a table to compare with the balance targets. Dev server :5173, or GAME_URL.
import { chromium } from 'playwright-core';
import { paceLevelAtDepth, gearStatBonus } from '../src/game/progression.js';
const GEAR = process.argv.includes('--no-gear') ? null : Array.from({ length: 13 }, (_, d) => gearStatBonus(d, 1.5));

const shotDir = process.argv[2] || '.';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.env.GAME_URL || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

const CLASSES = ['warrior', 'mage', 'rogue', 'paladin', 'necromancer', 'ranger'];
const rows = [];
for (const cls of CLASSES) {
    const r = await page.evaluate(({ cls, GEAR }) => {
        const g = window.game;
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        const p = g.player; const out = { cls, lvlAt: {}, hitsToKill: {}, dmgTaken: {}, deaths: 0 };
        let taken = [];
        const origDmg = g.damagePlayer.bind(g);
        g.damagePlayer = (d) => { taken.push(d); return origDmg(d); };
        try {
            for (let depth = 1; depth <= 12; depth++) {
                g.level = depth; g.generateLevel(); g.ui.closeAllModals(); g.transition = null;
                if (GEAR) { // gear found by this depth, as the balance sim models it (rarity mult 1.5)
                    for (const slot of ['weapon', 'armor', 'shield']) g.equipped[slot] = { id: 'pt_' + slot, name: 'Playtest ' + slot, type: slot, rarity: 'rare', statBonus: GEAR[depth], icon: '' };
                    g.refreshPlayerStats();
                }
                // Special floors (rest, merchant, guardian arenas) have no normal enemies, so every depth fights
                // 9 enemies from the real spawner (~11 per floor x 0.85 kill share), elites included as rolled.
                const hits = []; taken = [];
                for (let i = 0; i < 9; i++) {
                    g.enemies = g.enemies.filter(e => !e.dying && !e.isBoss);
                    g.spawnEnemy(p.x + 1, p.y);
                    const foe = g.enemies[g.enemies.length - 1];
                    g.enemies = [foe];
                    p.hp = p.maxHp; p.mp = p.maxMp;
                    foe.aware = true; foe.combatTurns = 0;
                    let n = 0;
                    while (!foe.dying && foe.hp > 0 && n < 60) {
                        g.combatRound(0); n++;
                        g.checkEnemyDeaths && g.checkEnemyDeaths();
                        if (!foe.dying && foe.hp > 0) { foe.x = p.x + 1; foe.y = p.y; g.runEnemyAction(foe); }
                        if (p.hp <= 0) { out.deaths++; (out.deathAt = out.deathAt || []).push(depth + (foe.elite ? 'E' : '') + ':' + foe.codexKey); p.hp = p.maxHp; }
                        g.ui.closeAllModals(); g.transition = null; g.paused = false; g.gameOverHandled = false;
                    }
                    hits.push(n);
                }
                hits.sort((a, b) => a - b);
                out.hitsToKill[depth] = hits.length ? hits[Math.floor(hits.length / 2)] : null;
                const t = taken.slice().sort((a, b) => a - b);
                out.dmgTaken[depth] = t.length ? t[Math.floor(t.length / 2)] : 0;
                out.lvlAt[depth] = p.lvl;
                out.maxHpAt = out.maxHpAt || {}; out.maxHpAt[depth] = p.maxHp;
            }
        } finally { g.damagePlayer = origDmg; }
        return out;
    }, { cls, GEAR });
    if (cls === 'warrior') {
        await page.evaluate(() => { const g = window.game; g.ui.closeAllModals(); g.emitHud(); });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${shotDir}/playtest-hud-d12-warrior.png` });
    }
    rows.push(r);
}

console.log('class        | L@d5 (pace) | L@d10 (pace) | L@d12 | HtK d1/d5/d10/d12 | dmg/hit d5/d10/d12 (maxHp d12) | deaths');
for (const r of rows) {
    console.log(`${r.cls.padEnd(12)} | ${String(r.lvlAt[5]).padStart(4)} (${paceLevelAtDepth(5)})  | ${String(r.lvlAt[10]).padStart(5)} (${paceLevelAtDepth(10)})  | ${String(r.lvlAt[12]).padStart(5)} | ${[1, 5, 10, 12].map(d => r.hitsToKill[d]).join('/').padEnd(17)} | ${[5, 10, 12].map(d => r.dmgTaken[d]).join('/')} (${r.maxHpAt[12]}) | ${r.deaths}`);
}
for (const r of rows) console.log(r.cls, 'deaths at', (r.deathAt || []).join(' '));
console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors');
await browser.close();
