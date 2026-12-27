// Storm Herald: charges the floor in a pattern.
export const storm = {
    id: 'storm_herald', biome: 'storm', name: 'Storm Herald', icon: '🌩️', color: '#facc15',
    every: [7, 5],
    hint: 'The Storm Herald charges the floor. Find a tile without a mark, then strike!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
