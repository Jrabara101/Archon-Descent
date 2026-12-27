// Mother Mycelia: grows puffcaps and eats them to heal.
export const mycelia = {
    id: 'mother_mycelia', biome: 'fungal', name: 'Mother Mycelia', icon: '🍄', color: '#84cc16',
    every: [7, 5],
    hint: 'Mother Mycelia is about to feed. Burst her puffcaps!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
