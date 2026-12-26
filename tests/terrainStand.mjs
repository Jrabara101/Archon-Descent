// Stage 3 final review fixes: guardians and poison, archers and skills on new ground, falls off ice.
// Usage: node tests/terrainStand.mjs [url]   (default http://localhost:5174/)
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2]);

// 1. Guardians and their bound minions ignore poison clouds; everyone else is poisoned
const cloud = await page.evaluate(() => {
    const g = window.__map(['@......', '...U...', '.......']);
    const boss = window.__foe(12, 10, { isBoss: true }), minion = window.__foe(13, 10, { boundToBoss: true }), foe = window.__foe(14, 10);
    g.burstPuffcap(g.destructibles[0]); g.tickPoisonCloud(g.zones[0]);
    const sick = e => e.statuses.some(s => s.type === 'poison' || s.id === 'poison' || s.kind === 'poison');
    return { boss: sick(boss), minion: sick(minion), foe: sick(foe), raw: foe.statuses };
});
check('a poison cloud poisons a foe but not a guardian or its bound minion', cloud.foe && !cloud.boss && !cloud.minion, cloud);

// 2. An archer at close range always does something: it backs onto safe ground, or shoots when there is none
const archer = await page.evaluate(() => {
    const out = {};
    for (const ch of ['.', 'G', '~', 'O', 'R', 'F', 'I', 'B', 'Z']) {
        const rows = Array.from({ length: 9 }, () => ch.repeat(9)); rows[4] = `${ch.repeat(2)}@${ch.repeat(6)}`;
        const g = window.__map(rows); g.terrainClock = 0;
        const e = window.__foe(14, 14, { ai: 'ranged', codexKey: 'siren' });
        let shots = 0; const fly = g.flyShot; g.flyShot = (...a) => { shots++; };
        const at = [e.x, e.y]; window.__rand(0.5, () => g.processEnemyAI()); g.flyShot = fly;
        out[ch] = { moved: e.x !== at[0] || e.y !== at[1], shots };
    }
    // Against plain walls the old rule stands: a cornered archer holds
    const g = window.__map(['#####', '#@.e#'.replace('e', '.'), '#####']); const e = window.__foe(13, 11, { ai: 'ranged' });
    let shots = 0; const fly = g.flyShot; g.flyShot = () => { shots++; }; window.__rand(0.5, () => g.processEnemyAI()); g.flyShot = fly; out.cornered = { moved: e.x !== 13, shots };
    return out;
});
for (const ch of ['.', 'G', '~', 'O', 'R', 'F']) check(`an archer on '${ch}' backs away`, archer[ch].moved, archer[ch]);
for (const ch of ['I', 'B', 'Z']) check(`an archer on '${ch}' backs away or shoots`, archer[ch].moved || archer[ch].shots > 0, archer[ch]);
check('an archer cornered by plain walls behaves as before', !archer.cornered.moved && !archer.cornered.shots, archer.cornered);

// 3. Skills that need a tile to stand on accept the safe new ground, and still refuse walls, beams and ice
const skills = await page.evaluate(async () => {
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const out = {};
    for (const ch of ['.', 'G', '~', 'O', 'R', 'F', 'B', 'I']) {
        const rows = Array.from({ length: 9 }, () => ch.repeat(9)); rows[4] = `${ch.repeat(2)}@${ch.repeat(6)}`;
        let g = window.__map(rows);
        g.map[14][12] = g.map[14][13]; // the hero stands on it too
        const free = g.isFreeSpawnTile(15, 15);
        g.playerTraps = []; const snare = SKILL_ACTIONS.snare_trap.call(g, { power: 1 });
        const laid = g.playerTraps.length;
        const e = window.__foe(16, 14); g.foeVisible = () => true; const mark = SKILL_ACTIONS.death_mark.call(g, { power: 1 }); delete g.foeVisible;
        out[ch] = { free, snare: !!snare && laid === 1, mark: !!mark && Math.abs(g.player.x - e.x) + Math.abs(g.player.y - e.y) === 1 };
    }
    return out;
});
for (const ch of ['.', 'G', '~', 'O', 'R', 'F']) check(`skills work on '${ch}'`, skills[ch].free && skills[ch].snare && skills[ch].mark, skills[ch]);
for (const ch of ['B', 'I']) check(`skills do not pick '${ch}' to stand on`, !skills[ch].free && !skills[ch].mark, skills[ch]);

// 4. Falls off ice
const falls = await page.evaluate(() => {
    const out = {};
    // A hero who is following stops at the edge
    let g = window.__map(['..@IIX.', '.......']); let c = window.__wolf(10, 11); g.activeLeaderId = c.cid;
    let drops = 0; const drop = g.dropPartyToNextFloor; g.dropPartyToNextFloor = () => { drops++; return true; };
    g.player.x = 13; g.enterTile(g.player, { from: { x: 12, y: 10 } }); out.follower = { drops, at: window.__at(g.player) }; g.dropPartyToNextFloor = drop;
    // Foes get no turn while the hero falls
    const foesAct = lead => {
        g = window.__map(['.@IIX.', '......']); if (lead) { c = window.__wolf(11, 10); g.player.x = 10; g.activeLeaderId = c.cid; }
        window.__foe(12, 11); let turns = 0; const ai = g.processEnemyAI; g.processEnemyAI = () => { turns++; };
        window.__rand(0.5, () => (lead ? g.processCompanionAction(c, 12, 10) : g.processAction(12, 10)));
        g.processEnemyAI = ai; const r = { turns, falling: g.chasmFalling }; g.transition = null; g.chasmFalling = false; return r;
    };
    out.hero = foesAct(false); out.leader = foesAct(true);
    // A fallen companion comes back beside the leader, never on their tile, even inside a wide patch
    for (const ch of ['G', 'I']) {
        g = window.__map([ch.repeat(7), ch.repeat(7), ch.repeat(7), `${ch.repeat(3)}@${ch.repeat(3)}`, ch.repeat(7), ch.repeat(7), ch.repeat(7), '.......']);
        g.map[13][13] = ch === 'G' ? 20 : 19; c = window.__wolf(10, 10); g.fallIntoChasm(c, 10, 10, 'a fall');
        out['back' + ch] = { shared: c.x === g.player.x && c.y === g.player.y, tile: g.map[c.y][c.x] };
    }
    return out;
});
check('a hero who follows a companion stops at the edge', falls.follower.drops === 0 && falls.follower.at[0] === 4, falls.follower);
check('foes get no turn while the hero falls off the ice', falls.hero.falling && falls.hero.turns === 0, falls.hero);
check('foes get no turn while a leading companion falls', falls.leader.falling && falls.leader.turns === 0, falls.leader);
check('a fallen companion never shares the leader\'s tile', !falls.backG.shared && !falls.backI.shared && falls.backI.tile === 1, falls);
await done();
