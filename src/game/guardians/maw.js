// The Maw: pulls you in and feeds on living flesh.
export const maw = {
    id: 'the_maw', biome: 'flesh', name: 'The Maw', icon: '👄', color: '#fb7185',
    every: [6, 4],
    hint: 'The Maw feeds on the living floor. Set it alight!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
