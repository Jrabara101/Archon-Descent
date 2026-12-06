// Phase 4: Arcane Anvil rework (Upgrade +1..+5, 8 Enchants, Companion Collars, 4 Element Reactions, Skill Swap, Tabbed UI).
import { chromium } from 'playwright-core';

const URL = process.argv[2] || 'http://localhost:5175/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    window.__arena = (cls = 'warrior', party = ['wolf']) => {
        g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier: 1, bondXp: 0 }, drake: { unlocked: true, tier: 1, bondXp: 0 } };
        g.meta.partySlots = Math.max(g.meta.partySlots || 1, party.length);
        g.meta.party = party.slice();
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        const cx = Math.floor(g.mapWidth / 2), cy = Math.floor(g.mapHeight / 2);
        for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) {
            g.map[y][x] = 1; g.fog[y][x] = 2;
        }
        // Wall border at cx + 5 for Gale wall-slam test
        for (let y = cy - 6; y <= cy + 6; y++) g.map[y][cx + 5] = 0;
        g.enemies = []; g.itemsOnGround = []; g.traps = []; g.playerTraps = []; g.zones = [];
        g.player.x = cx; g.player.y = cy; g.player.visualX = cx; g.player.visualY = cy;
        g.player.gold = 2000; g.relics = []; g.talents = [];
        g.placeCompanionsNearPlayer(g.companions());
        return { cx, cy };
    };
    window.__foe = (x, y, extra = {}) => {
        const e = {
            x, y, visualX: x, visualY: y, name: 'Dummy', codexKey: 'goblin_scout',
            hp: 200, maxHp: 200, atk: 10, def: 0, xpReward: 10, icon: '👺', color: '#84cc16',
            ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 200, ghostDelay: 0, dying: false, deathTimer: 0,
            ...extra
        };
        g.enemies.push(e);
        return e;
    };
});

// ---------- Task 2.1: Weapon +1..+5 upgrades & save roundtrip ----------
let r = await run(() => {
    const g = window.game; window.__arena('warrior');
    const w = g.equipped.weapon;
    const baseName = w.name, baseStat = w.statBonus;
    const costs = [];
    for (let i = 0; i < 5; i++) {
        const before = g.player.gold;
        const res = g.upgradeWeapon();
        costs.push({ ok: res && res.ok, spent: before - g.player.gold, lv: w.upgradeLevel, stat: w.statBonus, name: w.name });
    }
    const over = g.upgradeWeapon();
    g.saveAutosave();
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    const rw = g.equipped.weapon;
    return { baseName, baseStat, costs, overOk: over && over.ok, resumed: { lv: rw.upgradeLevel, stat: rw.statBonus, name: rw.name } };
});
check('Weapon upgrades +1..+5: rising gold (50,90,140,200,275), +3 ATK each, suffix, cap at +5, survives save',
    r.costs.every(c => c.ok)
    && JSON.stringify(r.costs.map(c => c.spent)) === '[50,90,140,200,275]'
    && r.costs[4].lv === 5 && r.costs[4].stat === r.baseStat + 15
    && r.costs[4].name === `${r.baseName} +5`
    && !r.overOk
    && r.resumed.lv === 5 && r.resumed.stat === r.baseStat + 15 && r.resumed.name === `${r.baseName} +5`,
    JSON.stringify(r));

// ---------- Task 2.2: All 5 new enchants (Storm, Bloodletter, Radiant, Void, Gale) ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena('warrior', []);
    const rnd = Math.random; Math.random = () => 0.1; // guaranteed enchant proc (< 0.3)
    try {
        // Storm: arcs to 1 + upgradeLevel nearby foes within 3 tiles
        g.enchantWeapon('storm', 90);
        const t0 = window.__foe(cx + 1, cy);
        const a1 = window.__foe(cx + 2, cy), a2 = window.__foe(cx + 2, cy + 1), a3 = window.__foe(cx + 2, cy - 1);
        g.combatRound(0, false, {});
        const storm0 = { shock: g.hasStatus(t0, 'shock'), arcs: [a1, a2, a3].filter(e => e.hp < e.maxHp).length };

        g.upgradeWeapon(); g.upgradeWeapon(); // +2 -> 1 + 2 = 3 arcs
        g.enemies = [];
        const t2 = window.__foe(cx + 1, cy);
        const b1 = window.__foe(cx + 2, cy), b2 = window.__foe(cx + 2, cy + 1), b3 = window.__foe(cx + 2, cy - 1);
        g.combatRound(0, false, {});
        const storm2 = { arcs: [b1, b2, b3].filter(e => e.hp < e.maxHp).length };

        // Radiant: 4% maxHp on normal foe, 8% maxHp on undead
        g.enchantWeapon('radiant', 90);
        g.enemies = []; g.player.hp = 50;
        window.__foe(cx + 1, cy, { codexKey: 'goblin_scout' });
        g.combatRound(0, false, {});
        const radNorm = g.player.hp - 50;
        g.enemies = []; g.player.hp = 50;
        window.__foe(cx + 1, cy, { codexKey: 'skeleton_archer' });
        g.combatRound(0, false, {});
        const radUndead = g.player.hp - 50;

        // Void: applies cursed
        g.enchantWeapon('void', 90);
        g.enemies = [];
        const tv = window.__foe(cx + 1, cy);
        g.combatRound(0, false, {});
        const voidCursed = g.hasStatus(tv, 'cursed');

        // Gale: open floor shoves 1 tile; wall slam stuns 1 turn; boss never shoved
        g.enchantWeapon('gale', 90);
        g.enemies = [];
        const tgOpen = window.__foe(cx + 1, cy);
        g.combatRound(0, false, {});
        const galeOpenX = tgOpen.x;

        g.enemies = [];
        g.player.x = cx + 3; g.player.y = cy;
        const tgWall = window.__foe(cx + 4, cy); // wall is at cx + 5
        g.combatRound(0, false, {});
        const galeWall = { x: tgWall.x, stunned: g.hasStatus(tgWall, 'stun') };

        g.enemies = [];
        g.player.x = cx; g.player.y = cy;
        const tgBoss = window.__foe(cx + 1, cy, { isBoss: true, hp: 500, maxHp: 500 });
        g.combatRound(0, false, {});
        const galeBossX = tgBoss.x;

        return { storm0, storm2, radNorm, radUndead, voidCursed, galeOpenX, wantOpenX: cx + 2, galeWall, wantWallX: cx + 4, galeBossX, wantBossX: cx + 1 };
    } finally { Math.random = rnd; }
});
check('New enchants: Storm arcs (1 -> 3 at +2), Radiant double vs undead, Void curses, Gale shoves/wall-stuns/spares boss',
    r.storm0.shock && r.storm0.arcs === 1 && r.storm2.arcs === 3
    && r.radNorm > 0 && r.radUndead >= r.radNorm * 2 - 1
    && r.voidCursed
    && r.galeOpenX === r.wantOpenX
    && r.galeWall.x === r.wantWallX && r.galeWall.stunned
    && r.galeBossX === r.wantBossX,
    JSON.stringify(r));

// ---------- Task 2.3: Bloodletter bleed-on-move & lethal bleed prevents swift 2nd action ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena('warrior', []);
    const rnd = Math.random; Math.random = () => 0.1;
    try {
        g.enchantWeapon('bloodletter', 90);
        const e = window.__foe(cx + 1, cy, { hp: 200, maxHp: 200 });
        g.combatRound(0, false, {});
        const bled = g.hasStatus(e, 'bleed');
        // Move foe 3 tiles away so it walks toward player; compare HP after moving
        e.x = cx + 3; e.y = cy;
        const hpBeforeMove = e.hp;
        g.processEnemyAI(false); // tickStatuses=false isolates movement bleed from turn bleed
        const moveBleedLost = hpBeforeMove - e.hp;

        // Swift foe at 1 HP with bleed 2 tiles away: steps next to player -> dies from move bleed -> does NOT attack player!
        g.enemies = []; g.player.hp = g.player.maxHp;
        const pHp0 = g.player.hp;
        const sw = window.__foe(cx + 2, cy, { hp: 1, maxHp: 200, affixes: ['swift'], statuses: [{ type: 'bleed', turns: 4 }] });
        g.processEnemyAI(false);
        return { bled, moveBleedLost, swiftDead: sw.dying && sw.hp <= 0, playerUnhurt: g.player.hp === pHp0 };
    } finally { Math.random = rnd; }
});
check('Bloodletter: applies bleed, extra damage when target moves, lethal move-bleed stops swift follow-up attack',
    r.bled && r.moveBleedLost > 0 && r.swiftDead && r.playerUnhurt, JSON.stringify(r));

// ---------- Task 2.4: Companion collar enchant, save/resume, downed guard & all 4 Element Reactions ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena('warrior', ['wolf']);
    const wolf = g.companions()[0];
    const collarRes = g.enchantCompanionCollar('wolf', 'frost', 75);
    g.saveAutosave();
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    const rw = g.companions()[0];
    const collarSaved = rw.gear && rw.gear.collar && rw.gear.collar.enchant === 'frost';

    // Cross-character Shatter: Player Ember weapon burns foe -> Wolf Rime collar chills -> Shatter burst + chill cleared!
    g.enchantWeapon('fire', 75);
    g.enemies = [];
    const sx = g.player.x, sy = g.player.y;
    rw.x = sx + 1; rw.y = sy + 1;
    const eShat = window.__foe(sx + 1, sy, { hp: 400, maxHp: 400 });
    const rnd = Math.random; Math.random = () => 0.1;
    try {
        g.combatRound(0, false, {}); // applies burn
        const burnedFirst = g.hasStatus(eShat, 'burn');
        const hpBeforeWolf = eShat.hp;
        g.companionAttack(rw, eShat); // collar applies chill -> triggers Shatter!
        const shatterDmg = hpBeforeWolf - eShat.hp;
        const chillCleared = !g.hasStatus(eShat, 'chill');

        // Downed wolf never procs collar
        rw.down = true;
        const eDown = window.__foe(sx - 1, sy, { hp: 200, maxHp: 200 });
        g.companionTurn(rw);
        const downedClean = !g.hasStatus(eDown, 'chill');
        rw.down = false;

        // Direct checks of all 4 reactions (including reverse order & Toxic Flare non-recursion)
        g.enemies = [];
        const eSup = window.__foe(sx + 2, sy, { hp: 300, maxHp: 300 });
        const eSupN = window.__foe(sx + 3, sy, { hp: 300, maxHp: 300 });
        g.applyStatus(eSup, 'chill', 3);
        g.applyStatus(eSup, 'shock', 3); // Superconduct!
        const superOk = g.hasStatus(eSup, 'stun') && !g.hasStatus(eSup, 'shock') && eSupN.hp < 300;

        g.enemies = [];
        const eTox = window.__foe(sx + 2, sy, { hp: 300, maxHp: 300 });
        const eToxN = window.__foe(sx + 3, sy, { hp: 300, maxHp: 300, statuses: [{ type: 'poison', turns: 4 }] });
        g.applyStatus(eTox, 'burn', 3);
        g.applyStatus(eTox, 'poison', 3); // Toxic Flare onto poisoned neighbour (must not infinitely recurse!)
        const toxicOk = !g.hasStatus(eTox, 'poison') && eToxN.hp < 300 && g.hasStatus(eToxN, 'burn');

        g.enemies = [];
        const eHem = window.__foe(sx + 2, sy, { hp: 300, maxHp: 300 });
        g.applyStatus(eHem, 'bleed', 3);
        g.applyStatus(eHem, 'cursed', 4); // Hemorrhage!
        const bleedObj = eHem.statuses.find(s => s.type === 'bleed');
        const hemOk = !g.hasStatus(eHem, 'cursed') && eHem.hp < 300 && bleedObj && bleedObj.turns >= 6;

        return { collarOk: collarRes && collarRes.ok, collarSaved, burnedFirst, shatterDmg, wolfAtk: rw.atk, chillCleared, downedClean, superOk, toxicOk, hemOk };
    } finally { Math.random = rnd; }
});
check('Companion collar persists & cross-triggers Shatter with player; all 4 reactions work safely',
    r.collarOk && r.collarSaved && r.burnedFirst && r.shatterDmg > r.wolfAtk * 2 && r.chillCleared && r.downedClean && r.superOk && r.toxicOk && r.hemOk,
    JSON.stringify(r));

// ---------- Task 3: Mid-run Anvil Skill Swap ----------
r = await run(() => {
    const g = window.game; window.__arena('warrior', ['wolf']);
    g.meta.skills = { ...g.meta.skills, whirlwind: 1, charge: 1, bloodrage: 1, fireball: 1 };
    g.player.lvl = 1; g.player.gold = 500;
    const opt0 = g.getAnvilOptions().skillSwap;
    const cost0 = opt0 && opt0.cost;
    // Refusals: unowned, wrong class, duplicate active, locked slot 2 at Lv 1, short gold
    const badUnowned = g.anvilSwapSkill('passive', 'bulwark');
    const badClass = g.anvilSwapSkill(0, 'fireball');
    const badDup = g.anvilSwapSkill(0, g.loadout.actives[1]);
    const badLocked = g.anvilSwapSkill(2, 'whirlwind');
    const goldAfterBad = g.player.gold;

    // Valid active swap (slot 0 -> whirlwind, costs 60g) + cooldown clamp
    g.player.skillCooldown = 99;
    const swapAct = g.anvilSwapSkill(0, 'whirlwind');
    const cost1 = g.getAnvilOptions().skillSwap.cost;
    const cdClamped = g.player.skillCooldown <= g.player.maxSkillCooldown;

    // Valid passive swap (passive -> bloodrage, costs 100g) + save/resume persistence of skillSwapCount
    const swapPas = g.anvilSwapSkill('passive', 'bloodrage');
    const cost2 = g.getAnvilOptions().skillSwap.cost;
    g.saveAutosave();
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    const resumedCount = g.skillSwapCount;
    const resumedActive0 = g.loadout.actives[0];
    const resumedPassive = g.loadout.passive;

    // Short gold refusal
    g.player.gold = 10;
    const badGold = g.anvilSwapSkill(0, 'charge');

    return {
        cost0, cost1, cost2,
        badAll: !badUnowned.ok && !badClass.ok && !badDup.ok && !badLocked.ok && !badGold.ok,
        goldAfterBad,
        swapOk: swapAct.ok && swapPas.ok,
        cdClamped,
        resumedCount, resumedActive0, resumedPassive
    };
});
check('Anvil Skill Swap: rising fee (60->100->140), validates ownership/class/dup/lock/gold, clamps cd, saves',
    r.cost0 === 60 && r.cost1 === 100 && r.cost2 === 140
    && r.badAll && r.goldAfterBad === 500 && r.swapOk && r.cdClamped
    && r.resumedCount === 2 && r.resumedActive0 === 'whirlwind' && r.resumedPassive === 'bloodrage',
    JSON.stringify(r));

// ---------- Task 4: Five-tab Arcane Anvil Modal UI + mobile/landscape layout ----------
r = await run(async () => {
    const g = window.game; window.__arena('warrior', ['wolf']);
    g.meta.skills = { ...g.meta.skills, whirlwind: 1, bloodrage: 1 };
    g.player.gold = 1000;
    g.knockDownCompanion(g.companions()[0], 'test');
    g.openAnvil();
    await new Promise(res => setTimeout(res, 200));
    const tabs = [...document.querySelectorAll('[data-anvil-tab]')].map(b => b.getAttribute('data-anvil-tab'));
    return { tabs };
});
check('Anvil modal renders all 5 tabs (upgrade, enchant, fuse, skill_swap, revive)',
    JSON.stringify(r.tabs) === '["upgrade","enchant","fuse","skill_swap","revive"]', JSON.stringify(r));

// Upgrade tab click upgrades weapon
await page.click('[data-anvil-tab="upgrade"]', { timeout: 3000 });
await page.click('[data-anvil-upgrade]', { timeout: 3000 });
r = await run(() => ({ lv: window.game.equipped.weapon.upgradeLevel, name: window.game.equipped.weapon.name }));
check('Anvil Upgrade tab upgrades equipped weapon to +1 via click', r.lv === 1 && /\+1$/.test(r.name), JSON.stringify(r));

// Enchant tab: lists 8 enchants + switches to Wolf collar
await page.click('[data-anvil-tab="enchant"]', { timeout: 3000 });
await page.waitForTimeout(100);
r = await run(() => ({
    enchantCount: document.querySelectorAll('[data-anvil-enchant]').length,
    targets: [...document.querySelectorAll('[data-enchant-target]')].map(b => b.getAttribute('data-enchant-target'))
}));
check('Anvil Enchant tab shows all 8 enchants and weapon + companion collar targets',
    r.enchantCount === 8 && r.targets.includes('weapon') && r.targets.includes('collar:wolf'), JSON.stringify(r));

await page.click('[data-enchant-target="collar:wolf"]', { timeout: 3000 });
await page.click('[data-anvil-enchant="storm"]', { timeout: 3000 });
r = await run(() => {
    const w = window.game.companions().find(c => c.cid === 'wolf');
    return w && w.gear && w.gear.collar && w.gear.collar.enchant;
});
check('Anvil Enchant tab enchants companion collar via click', r === 'storm', String(r));

// Skill Swap tab click swaps active skill
await page.click('[data-anvil-tab="skill_swap"]', { timeout: 3000 });
await page.waitForTimeout(100);
await page.click('[data-anvil-swap="0:whirlwind"]', { timeout: 3000 });
r = await run(() => window.game.loadout.actives[0]);
check('Anvil Skill Swap tab swaps active skill via click', r === 'whirlwind', String(r));

// Revive tab revives downed companion
await page.click('[data-anvil-tab="revive"]', { timeout: 3000 });
await page.waitForTimeout(100);
r = await run(() => [...document.querySelectorAll('h3')].map(h => h.textContent.trim()));
check('Anvil Revive tab shows Revive companions heading', r.includes('Revive companions'), JSON.stringify(r));

// Mobile 360x740 & Landscape 800x360: no horizontal overflow and >=44px tab tap targets
for (const [w, h] of [[360, 740], [800, 360]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(120);
    const m = await run(() => {
        const tabs = [...document.querySelectorAll('[data-anvil-tab]')];
        return {
            sw: document.documentElement.scrollWidth,
            cw: document.documentElement.clientWidth,
            minTabH: tabs.length ? Math.min(...tabs.map(b => Math.round(b.getBoundingClientRect().height))) : 0
        };
    });
    check(`Anvil modal fits ${w}x${h} without horizontal overflow and >=44px tabs`,
        m.sw <= m.cw + 1 && m.minTabH >= 44, JSON.stringify(m));
}
await page.setViewportSize({ width: 1280, height: 800 });
await run(() => window.game.ui.closeAllModals());

// ---------- Final review Important #1-#4 TDD regressions ----------
r = await run(() => {
    const g = window.game; window.__arena('warrior', []);
    g.meta.skills = { ...g.meta.skills, whirlwind: 4 }; // Tier IV -> -1 cd (7 -> 6)
    g.player.gold = 500;
    g.anvilSwapSkill(0, 'whirlwind');
    return { tier: g.skillTier('whirlwind'), maxCd: g.player.maxSkillCooldown };
});
check('FIX Important #1: Skill Swap preserves Hub Tiers II-V and Tier III cooldown cut',
    r.tier === 4 && r.maxCd === 6, JSON.stringify(r));

r = await run(async () => {
    const g = window.game; window.__arena('warrior', []);
    g.meta.skills = { ...g.meta.skills, whirlwind: 2 };
    g.player.gold = 500;
    g.openAnvil();
    await new Promise(res => setTimeout(res, 150));
    document.querySelector('[data-anvil-tab="skill_swap"]').click();
    await new Promise(res => setTimeout(res, 150));
    const btn = document.querySelector('[data-anvil-swap="0:whirlwind"]');
    const icon = btn && btn.querySelector('.stock__icon');
    const nameEl = btn && btn.querySelector('.stock__name');
    const nameW = nameEl ? Math.round(nameEl.getBoundingClientRect().width) : 0;
    g.ui.closeAllModals();
    return { hasIcon: !!icon, nameW };
});
check('FIX Important #2: Skill Swap button includes .stock__icon and wide .stock__name column',
    r.hasIcon && r.nameW >= 140, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const { cx, cy } = window.__arena('necromancer', []);
    const eCurse = window.__foe(cx + 2, cy, { hp: 5, maxHp: 200, statuses: [{ type: 'bleed', turns: 4 }] });
    SKILL_ACTIONS.curse_of_weakness.call(g, { power: 1, t5: false });
    const curseReaped = eCurse.dying;

    const { cx: rx, cy: ry } = window.__arena('ranger', []);
    const eDis = window.__foe(rx + 1, ry, { hp: 5, maxHp: 200, statuses: [{ type: 'burn', turns: 3 }] });
    SKILL_ACTIONS.disengage.call(g, { power: 1, t5: false });
    const disengageReaped = eDis.dying;

    const { cx: wx, cy: wy } = window.__arena('warrior', ['wolf']);
    const wolf = g.companions()[0];
    wolf.x = wx + 1; wolf.y = wy;
    g.enchantCompanionCollar('wolf', 'frost', 75);
    const eCol = window.__foe(wx + 2, wy, { hp: 5, maxHp: 200, statuses: [{ type: 'burn', turns: 3 }] });
    const rnd = Math.random; Math.random = () => 0.1;
    try { g.companionAttack(wolf, eCol); } finally { Math.random = rnd; }
    const collarReaped = eCol.dying;

    // Non-companion spectral wolf must not attack an enemy already at hp <= 0 (dying: false)
    g.enemies = [];
    const corpse = window.__foe(wx + 2, wy, { hp: 0, maxHp: 100, dying: false });
    const spec = { x: wx + 1, y: wy, visualX: wx + 1, visualY: wy, type: 'summon', spectral: true, name: 'Spectral Wolf', icon: '🐺', color: '#94a3b8', atk: 10, turnsLeft: 5, hitFlash: 0, knockX: 0, knockY: 0 };
    g.allies = [spec];
    g.updateAllies();
    const specNoFarm = spec.turnsLeft === 4; // decremented 5->4, NOT extended back to 5!
    return { curseReaped, disengageReaped, collarReaped, specNoFarm, specTurns: spec.turnsLeft };
});
check('FIX Important #3: reaction/collar kills reaped immediately; summons ignore hp<=0 enemies',
    r.curseReaped && r.disengageReaped && r.collarReaped && r.specNoFarm, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena('warrior', []);
    const rnd = Math.random; Math.random = () => 0.1;
    try {
        g.enchantWeapon('gale', 90);
        // Snare trap on open shove tile cx + 2
        g.playerTraps = [{ x: cx + 2, y: cy, dmg: 35 }];
        const eTrap = window.__foe(cx + 1, cy, { hp: 200, maxHp: 200 });
        g.combatRound(0, false, {});
        const trapTriggered = eTrap.x === cx + 2 && g.playerTraps.length === 0 && g.hasStatus(eTrap, 'stun');

        // Secret wall (tile 9) at cx + 2 triggers Gale wall-slam stun
        g.enemies = []; g.playerTraps = [];
        g.map[cy][cx + 2] = 9;
        const eSecret = window.__foe(cx + 1, cy, { hp: 200, maxHp: 200 });
        g.combatRound(0, false, {});
        const secretSlam = eSecret.x === cx + 1 && g.hasStatus(eSecret, 'stun');
        g.map[cy][cx + 2] = 1;
        return { trapTriggered, secretSlam };
    } finally { Math.random = rnd; }
});
check('FIX Important #4: Gale triggers Snare Traps on shove and wall-slams blocksLine walls (secret/locked)',
    r.trapTriggered && r.secretSlam, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
