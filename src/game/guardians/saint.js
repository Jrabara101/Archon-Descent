// The Fallen Saint: sweeps beams across the room.
export const saint = {
    id: 'fallen_saint', biome: 'hallowed', name: 'The Fallen Saint', icon: '😇', color: '#fde68a',
    every: [7, 5],
    hint: 'The Fallen Saint\'s light turns. Step into the gaps!',
    start() { return false; },
    step(g, boss) { boss.gs.move = null; return true; },
};
