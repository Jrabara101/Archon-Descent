// The Forges' two newcomers.
export const forge = [
    {
        id: 'cinder_imp', biome: 'forges', weight: 20,
        base: { name: 'Cinder Imp', icon: '😈', color: '#fb923c', ai: 'ranged', hp: 36, atk: 11, def: 1, xp: 42 },
        onShot(g, e, victim) {
            if (Math.random() < 0.25) g.applyStatus(victim, 'burn', 2, { source: e.name });
            g.igniteTile(victim.x, victim.y, e.name);
        },
    },
    {
        id: 'bellows_smith', biome: 'forges', weight: 15, aura: { reach: 3 },
        base: { name: 'Bellows Smith', icon: '⚒️', color: '#f59e0b', ai: 'support', hp: 56, atk: 13, def: 4, xp: 55 },
    },
];
