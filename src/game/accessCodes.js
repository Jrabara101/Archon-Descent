// ============================================================================
// --- ACCESS CODES (dev builds only). Typed into the Archon Hub to skip the grind
// while testing. Only the dev-only AccessCode panel in Hub.jsx imports this file,
// so production builds never contain the codes. Add a code as a lowercase key.
// ============================================================================

export const ACCESS_CODES = {
    allin: { souls: 9999, message: 'Access granted: +9,999 souls.' },
    tenbiomes: { toggle: 'devNewBiomes', message: 'New biomes' }, // the branching ten-biome path (stage 3)
};

// The reward for a typed code (any case, spaces trimmed), or null for an unknown code.
export function resolveAccessCode(input) {
    if (typeof input !== 'string') return null;
    const key = input.trim().toLowerCase();
    return (key && Object.prototype.hasOwnProperty.call(ACCESS_CODES, key)) ? ACCESS_CODES[key] : null;
}
