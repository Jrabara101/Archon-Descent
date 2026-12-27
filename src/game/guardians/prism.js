// Prism Tyrant: bounces shots off its crystals.
export const prism = {
    id: 'prism_tyrant', biome: 'prism', name: 'Prism Tyrant', icon: '💎', color: '#a5f3fc',
    every: [5, 4],
    hint: 'The Prism Tyrant aims through its crystals. Shatter them!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
