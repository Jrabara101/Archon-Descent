import test from 'node:test';
import assert from 'node:assert/strict';
import { ENCHANT_MAP } from '../src/game/anvilData.js';
import {
    STAPLE_SUPPLIES,
    ROTATING_SUPPLIES,
    SUPPLY_MAP,
    BEASTMASTER_SUPPLIES,
    BEASTMASTER_SUPPLY_MAP,
    COLLAR_ITEMS,
    COLLAR_MAP,
    BLACK_MARKET_ITEMS,
    BLACK_MARKET_MAP,
    LUCK_DURATION,
    rerollCost,
    treatXp,
    shopRng,
    pickSeeded,
    pickSupplies,
    pickCollars,
    pickBlackMarket
} from '../src/game/merchantData.js';

test('supplies catalogs cover potions, bomb, teleport scroll, elixir of luck, food, treat and mystery gear', () => {
    assert.deepEqual(STAPLE_SUPPLIES.map(s => s.id), ['pot_hp', 'pot_mp']);
    const rotIds = ROTATING_SUPPLIES.map(s => s.id);
    for (const id of ['bomb', 'teleport_scroll', 'elixir_luck', 'treat', 'spiced_jerky', 'gear']) {
        assert.ok(rotIds.includes(id), `missing rotating supply ${id}`);
        assert.ok(SUPPLY_MAP[id], `missing SUPPLY_MAP entry ${id}`);
        assert.ok(SUPPLY_MAP[id].price > 0 && SUPPLY_MAP[id].icon && SUPPLY_MAP[id].desc);
    }
    assert.equal(LUCK_DURATION, 30);
});

test('pickSupplies returns 6 deterministic seeded slots with both staple potions and 4 unique rotating items', () => {
    const a = pickSupplies(12345, 4, 0);
    const b = pickSupplies(12345, 4, 0);
    assert.deepEqual(a, b);
    assert.equal(a.length, 6);
    assert.equal(a[0], 'pot_hp');
    assert.equal(a[1], 'pot_mp');
    assert.equal(new Set(a).size, 6);

    // Different floors or rerolls produce valid rotating sets and eventually vary
    const sets = new Set([0, 1, 2, 3, 4].map(r => pickSupplies(12345, 4, r).join(',')));
    assert.ok(sets.size >= 3, 'rerolls should vary rotating supplies');
});

test('rerollCost rises per reroll and caps cleanly', () => {
    assert.equal(rerollCost(0), 25);
    assert.equal(rerollCost(1), 50);
    assert.equal(rerollCost(2), 75);
    assert.equal(rerollCost(3), 100);
    assert.equal(rerollCost(5), 150);
    assert.equal(rerollCost(99), 150);
    assert.equal(rerollCost(-2), 25);
});

test('treatXp scales across Lv 1..50 and never returns NaN or Infinity', () => {
    const lv1 = treatXp(1);
    const lv5 = treatXp(5);
    const lv15 = treatXp(15);
    const lv50 = treatXp(50);
    assert.ok(Number.isFinite(lv1) && lv1 >= 35);
    assert.ok(Number.isFinite(lv5) && lv5 > lv1);
    assert.ok(Number.isFinite(lv15) && lv15 > lv5);
    assert.ok(Number.isFinite(lv50) && lv50 >= lv15);
    assert.ok(treatXp(10, 0.65) > treatXp(10, 0.55));
});

test('Beastmaster supplies include Revive Token and Beastmaster Treat', () => {
    const ids = BEASTMASTER_SUPPLIES.map(s => s.id);
    assert.deepEqual(ids, ['revive_token', 'beast_treat']);
    for (const s of BEASTMASTER_SUPPLIES) {
        assert.equal(BEASTMASTER_SUPPLY_MAP[s.id], s);
        assert.ok(s.price > 0 && s.icon && s.desc);
    }
});

test('Beastmaster collars are well-formed and pre-enchanted collars reference valid Anvil enchants', () => {
    assert.equal(COLLAR_ITEMS.length, 8);
    const seen = new Set();
    for (const c of COLLAR_ITEMS) {
        assert.ok(!seen.has(c.id), `duplicate collar ${c.id}`);
        seen.add(c.id);
        assert.equal(COLLAR_MAP[c.id], c);
        assert.ok(c.price > 0 && c.icon && c.name && c.desc);
        if (c.enchant) {
            assert.ok(ENCHANT_MAP[c.enchant], `invalid enchant ${c.enchant} on ${c.id}`);
            assert.ok((c.procBonus || 0) > 0);
        } else {
            assert.ok(c.stats || c.gaugePct, `collar ${c.id} has no bonus`);
        }
    }
    const pickedA = pickCollars(777, 4, 0, 2);
    const pickedB = pickCollars(777, 4, 0, 2);
    assert.deepEqual(pickedA, pickedB);
    assert.equal(pickedA.length, 2);
    assert.equal(new Set(pickedA).size, 2);
});

test('Wandering Black Market defines 6 cursed bargains with upside and real cost, excluding owned ids', () => {
    assert.equal(BLACK_MARKET_ITEMS.length, 6);
    assert.ok(BLACK_MARKET_MAP.blood_oath, 'Blood Oath signature bargain exists');
    const ids = new Set();
    for (const item of BLACK_MARKET_ITEMS) {
        assert.ok(!ids.has(item.id));
        ids.add(item.id);
        assert.equal(BLACK_MARKET_MAP[item.id], item);
        assert.ok(item.name && item.icon && item.price > 0);
        assert.ok(item.upside && item.upside.length >= 6);
        assert.ok(item.curse && item.curse.length >= 6);
    }

    const offer1 = pickBlackMarket(999, 6, [], 3);
    const offer2 = pickBlackMarket(999, 6, [], 3);
    assert.deepEqual(offer1, offer2);
    assert.equal(offer1.length, 3);

    const owned = offer1.slice(0, 2);
    const remaining = pickBlackMarket(999, 6, owned, 3);
    assert.equal(remaining.length, 3);
    for (const id of owned) assert.ok(!remaining.includes(id));

    const allOwned = BLACK_MARKET_ITEMS.map(i => i.id);
    assert.deepEqual(pickBlackMarket(999, 6, allOwned, 3), []);
});

test('pickSeeded does not mutate input array and shopRng stays in [0, 1)', () => {
    const src = ['a', 'b', 'c', 'd'];
    const rng = shopRng(42, 4, 1);
    for (let i = 0; i < 20; i++) {
        const v = rng();
        assert.ok(v >= 0 && v < 1);
    }
    const picked = pickSeeded(src, 2, shopRng(42, 4, 1));
    assert.deepEqual(src, ['a', 'b', 'c', 'd']);
    assert.equal(picked.length, 2);
});
