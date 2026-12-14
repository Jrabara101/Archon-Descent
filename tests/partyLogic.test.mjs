import test from 'node:test';
import assert from 'node:assert/strict';
import {
    PARTY_MODES,
    CRIT_HP_RATIO,
    CRIT_RESET_RATIO,
    FOLLOW_WARP_DIST,
    DANGER_PRIORITY_MIN,
    nextLeaderId,
    alertPriority,
    createAlertMemory,
    shouldQueueIncident,
    tickAlertMemory,
    dedupeAndSortAlerts,
    filterQueueOnDismiss,
    isRoamerPassableTile,
    pickRoamTarget,
} from '../src/game/partyLogic.js';

test('constants and nextLeaderId cycle cleanly across hero and standing companions', () => {
    assert.equal(PARTY_MODES.FOLLOW, 'follow');
    assert.equal(PARTY_MODES.SEARCH, 'search');
    assert.equal(CRIT_HP_RATIO, 0.35);
    assert.equal(CRIT_RESET_RATIO, 0.50);
    assert.equal(FOLLOW_WARP_DIST, 12);
    assert.equal(DANGER_PRIORITY_MIN, 75);

    assert.equal(nextLeaderId('hero', ['wolf', 'drake']), 'wolf');
    assert.equal(nextLeaderId('wolf', ['wolf', 'drake']), 'drake');
    assert.equal(nextLeaderId('drake', ['wolf', 'drake']), 'hero');
    assert.equal(nextLeaderId('hero', []), 'hero');
    assert.equal(nextLeaderId('missing', ['wolf']), 'hero');
});

test('alertPriority ranks Hero critical > Companion critical > Hero danger > Companion danger > POIs', () => {
    const heroCrit = alertPriority({ memberId: 'hero', kind: 'critical' });
    const compCrit = alertPriority({ memberId: 'wolf', kind: 'critical' });
    const heroAtk = alertPriority({ memberId: 'hero', kind: 'attacked' });
    const heroHaz = alertPriority({ memberId: 'hero', kind: 'hazard' });
    const compAtk = alertPriority({ memberId: 'wolf', kind: 'attacked' });
    const compHaz = alertPriority({ memberId: 'wolf', kind: 'hazard' });
    const stairs = alertPriority({ memberId: 'wolf', kind: 'poi', poiKind: 'stairs' });
    const captive = alertPriority({ memberId: 'wolf', kind: 'poi', poiKind: 'captive' });
    const shrine = alertPriority({ memberId: 'wolf', kind: 'poi', poiKind: 'shrine' });
    const chest = alertPriority({ memberId: 'wolf', kind: 'poi', poiKind: 'chest' });

    assert.equal(heroCrit, 110);
    assert.equal(compCrit, 100);
    assert.equal(heroAtk, 90);
    assert.equal(heroHaz, 85);
    assert.equal(compAtk, 80);
    assert.equal(compHaz, 75);
    assert.ok(heroCrit > compCrit && compCrit > heroAtk && heroAtk > heroHaz && heroHaz > compAtk && compAtk > compHaz);
    assert.ok(compHaz >= DANGER_PRIORITY_MIN && stairs < DANGER_PRIORITY_MIN);
    assert.ok(stairs > captive && captive > shrine && shrine > chest);
});

test('shouldQueueIncident and tickAlertMemory enforce Option 1 anti-spam and critical HP escalation', () => {
    let mem = createAlertMemory();
    const alertedPois = new Set();

    // First attack at 80% HP -> allowed, marks inCombat
    let res = shouldQueueIncident(mem, { kind: 'attacked', hp: 80, maxHp: 100, turnNo: 5, alertedPois });
    assert.equal(res.allow, true);
    assert.equal(res.effectiveKind, 'attacked');
    assert.equal(res.nextMemory.inCombat, true);
    mem = res.nextMemory;

    // Second attack at 60% HP during same fight -> suppressed
    res = shouldQueueIncident(mem, { kind: 'attacked', hp: 60, maxHp: 100, turnNo: 6, alertedPois });
    assert.equal(res.allow, false);
    mem = res.nextMemory;

    // Third attack dropping to 30% HP (<= 35%) -> escalates to critical and allowed
    res = shouldQueueIncident(mem, { kind: 'attacked', hp: 30, maxHp: 100, turnNo: 7, alertedPois });
    assert.equal(res.allow, true);
    assert.equal(res.effectiveKind, 'critical');
    assert.equal(res.nextMemory.critAlerted, true);
    mem = res.nextMemory;

    // Fourth attack at 20% HP while critAlerted -> suppressed
    res = shouldQueueIncident(mem, { kind: 'attacked', hp: 20, maxHp: 100, turnNo: 8, alertedPois });
    assert.equal(res.allow, false);

    // Healing above 50% resets critAlerted; 2 calm turns with no nearby enemy clears inCombat
    mem = tickAlertMemory(mem, { enemyNearby: false, hp: 60, maxHp: 100 });
    assert.equal(mem.critAlerted, false);
    assert.equal(mem.inCombat, true); // 1 calm turn not enough yet
    mem = tickAlertMemory(mem, { enemyNearby: false, hp: 60, maxHp: 100 });
    assert.equal(mem.inCombat, false);

    // Hazard throttling: same-member hazard within 2 turns suppressed unless critical HP
    res = shouldQueueIncident(mem, { kind: 'hazard', hp: 80, maxHp: 100, turnNo: 10, alertedPois });
    assert.equal(res.allow, true);
    assert.equal(res.effectiveKind, 'hazard');
    mem = res.nextMemory;
    res = shouldQueueIncident(mem, { kind: 'hazard', hp: 70, maxHp: 100, turnNo: 11, alertedPois });
    assert.equal(res.allow, false);
    res = shouldQueueIncident(mem, { kind: 'hazard', hp: 30, maxHp: 100, turnNo: 11, alertedPois });
    assert.equal(res.allow, true);
    assert.equal(res.effectiveKind, 'critical');

    // POI check respects alertedPois without mutating the Set
    res = shouldQueueIncident(mem, { kind: 'poi', hp: 90, maxHp: 100, turnNo: 12, poiKey: 'chest:4,5', alertedPois });
    assert.equal(res.allow, true);
    assert.equal(alertedPois.has('chest:4,5'), false, 'shouldQueueIncident must not prematurely mutate alertedPois');
    alertedPois.add('chest:4,5');
    res = shouldQueueIncident(mem, { kind: 'poi', hp: 90, maxHp: 100, turnNo: 13, poiKey: 'chest:4,5', alertedPois });
    assert.equal(res.allow, false);
});

test('dedupeAndSortAlerts and filterQueueOnDismiss keep highest per member and preserve danger alerts', () => {
    const queue = [
        { memberId: 'wolf', kind: 'poi', priority: 40, poiKey: 'chest:2,2' },
        { memberId: 'wolf', kind: 'attacked', priority: 80 },
        { memberId: 'hero', kind: 'attacked', priority: 90 },
        { memberId: 'drake', kind: 'poi', priority: 45, poiKey: 'stairs:8,8' },
    ];
    const sorted = dedupeAndSortAlerts(queue);
    assert.deepEqual(sorted.map(a => `${a.memberId}:${a.kind}`), ['hero:attacked', 'wolf:attacked', 'drake:poi']);

    const afterDismiss = filterQueueOnDismiss(sorted.slice(1)); // after popping hero:attacked
    assert.deepEqual(afterDismiss.map(a => `${a.memberId}:${a.kind}`), ['wolf:attacked']);
});

test('isRoamerPassableTile blocks unsafe or trapping tiles and accepts safe walkable ones', () => {
    for (const ok of [1, 3, 5, 7, 8, 12]) assert.equal(isRoamerPassableTile(ok), true, `tile ${ok} should be passable`);
    for (const bad of [0, 4, 6, 9, 10, 11, 13, 14, 15, undefined]) assert.equal(isRoamerPassableTile(bad), false, `tile ${bad} must be blocked`);
});

test('pickRoamTarget finds nearest unexplored frontier and spreads roamers apart', () => {
    const mapWidth = 20, mapHeight = 10;
    const map = Array.from({ length: mapHeight }, (_, y) =>
        Array.from({ length: mapWidth }, (_, x) => (x === 0 || y === 0 || x === mapWidth - 1 || y === mapHeight - 1 ? 0 : 1))
    );
    const fog = Array.from({ length: mapHeight }, () => Array(mapWidth).fill(0));
    // Reveal left pocket (x = 1..4, y = 1..8)
    for (let y = 1; y <= 8; y++) for (let x = 1; x <= 4; x++) fog[y][x] = 2;

    const target1 = pickRoamTarget({ x: 2, y: 2 }, { map, fog, mapWidth, mapHeight, claimedTargets: [] });
    assert.ok(target1 && target1.x === 5 && target1.y <= 3, `expected near frontier at x=5, got ${JSON.stringify(target1)}`);

    // Second roamer avoids tiles within Chebyshev distance 6 of target1 when another frontier exists
    const target2 = pickRoamTarget({ x: 2, y: 2 }, { map, fog, mapWidth, mapHeight, claimedTargets: [target1] });
    assert.ok(target2 && Math.max(Math.abs(target2.x - target1.x), Math.abs(target2.y - target1.y)) > 5, `expected spread frontier, got ${JSON.stringify(target2)}`);

    // Fully explored map returns null
    const allSeen = Array.from({ length: mapHeight }, () => Array(mapWidth).fill(2));
    assert.equal(pickRoamTarget({ x: 2, y: 2 }, { map, fog: allSeen, mapWidth, mapHeight, claimedTargets: [] }), null);
});
