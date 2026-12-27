// Rime Warden: freezes the floor, then charges down the ice.
export const rime = {
    id: 'rime_warden', biome: 'frostbound', name: 'Rime Warden', icon: '🧊', color: '#7dd3fc',
    every: [6, 4],
    hint: 'The Rime Warden lines up a charge. Get a pillar behind you!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
