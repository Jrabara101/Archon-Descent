// Measures real spawned floors so progression.js FLOOR_MODEL matches the game.
// Run against the dev server: node tests/measureFloors.mjs [url]
// Reports mean enemy count, mean pre-depth base stats (non-elites) and elite share per depth.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

const depths = [2, 3, 6, 7, 9, 11, 13, 14, 17, 18, 22, 23];
const rows = await page.evaluate((depths) => {
    const g = window.game;
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    const out = [];
    for (const d of depths) {
        let count = 0, elites = 0, n = 0; const sum = { hp: 0, atk: 0, def: 0, xp: 0 };
        for (let i = 0; i < 10; i++) {
            g.level = d; g.generateLevel(); g.ui.closeAllModals(); g.transition = null;
            const es = g.enemies.filter(e => !e.isBoss && !e.boundToBoss);
            count += es.length;
            es.forEach(e => {
                if (e.elite) { elites++; return; }
                // Undo the pre-overhaul depth growth (+5 hp, +2 atk, +1 def, +5 xp per depth).
                // Only valid on a pre-overhaul build (e.g. commit c14f475); later builds expose
                // ENEMY_TYPE_BASES directly.
                sum.hp += e.maxHp - 5 * d;
                sum.atk += e.atk - 2 * d;
                sum.def += e.def - d;
                sum.xp += e.xpReward - 5 * d;
                n++;
            });
        }
        out.push({ depth: d, enemies: +(count / 10).toFixed(1), eliteShare: +(elites / Math.max(1, count)).toFixed(2),
            baseHp: Math.round(sum.hp / n), baseAtk: Math.round(sum.atk / n), baseDef: Math.round(sum.def / n), baseXp: Math.round(sum.xp / n) });
    }
    return out;
}, depths);
console.table(rows);
await browser.close();
