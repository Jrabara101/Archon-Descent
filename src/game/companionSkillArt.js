// ============================================================================
// --- COMPANION SKILL ART. Belt icons for each companion's skill and ultimate,
// shown when the companion leads the party. Same 24x24 line-art language as the
// hero icons in skillArt.js: an accent-filled body (fx-fill), a white outline
// (fx-stroke) and one animated accent that a .skill-motion-* rule in fx.css drives.
// Pure data: { name, motion, svg } keyed by skill id from companionData.js.
// ============================================================================

export const COMPANION_SKILL_ART = {
    // --- Spirit Wolf ---
    pounce: { name: 'Pounce', motion: 'blink', svg: `
                <path class="fx-fill fx-ghost" opacity="0.3" d="M3.5 9.6c0-1.5 1.1-2.6 2.5-2.6s2.5 1.1 2.5 2.6c0 1.2-1.1 1.9-2.5 1.9s-2.5-.7-2.5-1.9Z"/>
                <path class="fx-fill" d="M10.5 17.3c0-2.3 1.8-4.1 4-4.1s4 1.8 4 4.1c0 1.8-1.8 2.7-4 2.7s-4-.9-4-2.7Z"/>
                <path class="fx-stroke" d="M10.5 17.3c0-2.3 1.8-4.1 4-4.1s4 1.8 4 4.1c0 1.8-1.8 2.7-4 2.7s-4-.9-4-2.7Z"/>
                <circle class="fx-fill" cx="10.4" cy="11.8" r="1.3"/><circle class="fx-fill" cx="13" cy="9.9" r="1.3"/>
                <circle class="fx-fill" cx="16.1" cy="9.9" r="1.3"/><circle class="fx-fill" cx="18.7" cy="11.8" r="1.3"/>
                <path class="fx-stroke fx-detail" d="M3 15.5l4.5-2M4.5 19.5l4.5-2"/>` },
    alpha_howl: { name: 'Alpha Howl', motion: 'cry', svg: `
                <path class="fx-fill" d="M5 21c0-5 1-8 3-10L7 4.5l3.6 4c1.4-.9 2.8-1.5 4.2-2L19 3l-.8 4.6c-1 2-2.9 3.5-4.4 4 1.5 2.6 2 5.8 1.6 9.4Z"/>
                <path class="fx-stroke" d="M5 21c0-5 1-8 3-10L7 4.5l3.6 4c1.4-.9 2.8-1.5 4.2-2L19 3l-.8 4.6c-1 2-2.9 3.5-4.4 4 1.5 2.6 2 5.8 1.6 9.4Z"/>
                <circle class="fx-core" cx="12" cy="9.8" r="0.9"/>
                <path class="fx-stroke fx-detail" d="M9 15.5c1.2.6 2.6.7 4 .2"/>
                <path class="fx-stroke fx-wave" d="M20.4 6.2c1.2-.8 1.6-2.1 1.3-3.4"/>
                <path class="fx-stroke fx-wave fx-wave-2" d="M21 9.2c2.1-1.3 2.9-3.6 2.4-5.9"/>` },

    // --- Ember Hatchling / Drake ---
    cinder_breath: { name: 'Cinder Breath', motion: 'flame', svg: `
                <path class="fx-fill" d="M3 12 20 5c1.7 2.3 2.5 4.6 2.5 7s-.8 4.7-2.5 7Z"/>
                <path class="fx-stroke" d="M3 12 20 5c1.7 2.3 2.5 4.6 2.5 7s-.8 4.7-2.5 7Z"/>
                <path class="fx-core" d="M8.5 12c2.2-1.4 4.8-2.3 7.5-2.5-1 1-1 2 0 3-2.7-.2-5.3-1.1-7.5-.5Z"/>
                <path class="fx-stroke fx-detail" d="M14 7.4l.8 1.6M17.5 15.6l.9-1.5"/>` },
    wyrmfire: { name: 'Wyrmfire', motion: 'meteor', svg: `
                <path class="fx-fill" d="M3 17.5 12 3.5l1.2 5L17 5.8l.6 5L21 10l-2 6.5Z"/>
                <path class="fx-stroke" d="M3 17.5 12 3.5l1.2 5L17 5.8l.6 5L21 10l-2 6.5Z"/>
                <path class="fx-stroke fx-detail" d="M12 3.5 9.8 16.8M17 5.8l-3.4 11.4M21 10l-4.4 7"/>
                <path class="fx-stroke fx-trail" d="M4 20.5h16"/>` },

    // --- Bulwark Golem ---
    intercept: { name: 'Intercept', motion: 'slam', svg: `
                <path class="fx-fill" d="M4 6.2 12 3l8 3.2-1 8.8-7 6-7-6Z"/>
                <path class="fx-stroke" d="M4 6.2 12 3l8 3.2-1 8.8-7 6-7-6Z"/>
                <path class="fx-stroke fx-detail" d="M7.4 8.2l1.8 2.8-.9 2.6M16.8 8.4l-1.4 2.4 1.3 2.9"/>
                <rect class="fx-core" x="11" y="7" width="2" height="6.4" rx="1"/>
                <circle class="fx-core" cx="12" cy="16.2" r="1.2"/>` },
    titan_wall: { name: 'Titan Wall', motion: 'quake', svg: `
                <path class="fx-fill" d="M3 20V5h3v3h3V5h3v3h3V5h3v3h3v12Z"/>
                <path class="fx-stroke" d="M3 20V5h3v3h3V5h3v3h3V5h3v3h3v12Z"/>
                <path class="fx-stroke fx-detail" d="M3 12h18M3 16h18M7.5 8v4M14.5 8v4M5 12v4M11 12v4M17 12v4M8 16v4M14 16v4"/>` },

    // --- Lantern Wisp ---
    flare: { name: 'Flare', motion: 'holy', svg: `
                <circle class="fx-halo" cx="12" cy="10" r="8.5"/>
                <path class="fx-fill" d="M8.4 8.5h7.2l-1 9.5H9.4Z"/>
                <path class="fx-stroke" d="M8.4 8.5h7.2l-1 9.5H9.4ZM9.6 8.5a2.4 2.4 0 0 1 4.8 0M9 20.5h6"/>
                <path class="fx-core" d="M12 10.6c1.2 1.3 1.8 2.3 1.8 3.3a1.8 1.8 0 0 1-3.6 0c0-1 .6-2 1.8-3.3Z"/>` },
    soulbloom: { name: 'Soulbloom', motion: 'mend', svg: `
                <path class="fx-fill" d="M12 12C9.5 9.5 9.5 5 12 3c2.5 2 2.5 6.5 0 9ZM12 12c2.5-2.5 7-2.5 9 0-2 2.5-6.5 2.5-9 0ZM12 12c2.5 2.5 2.5 7 0 9-2.5-2-2.5-6.5 0-9ZM12 12c-2.5 2.5-7 2.5-9 0 2-2.5 6.5-2.5 9 0Z"/>
                <path class="fx-stroke" d="M12 12C9.5 9.5 9.5 5 12 3c2.5 2 2.5 6.5 0 9ZM12 12c2.5-2.5 7-2.5 9 0-2 2.5-6.5 2.5-9 0ZM12 12c2.5 2.5 2.5 7 0 9-2.5-2-2.5-6.5 0-9ZM12 12c-2.5 2.5-7 2.5-9 0 2-2.5 6.5-2.5 9 0Z"/>
                <circle class="fx-core" cx="12" cy="12" r="1.8"/>
                <circle class="fx-core" cx="5.5" cy="5.5" r="0.9"/><circle class="fx-core" cx="18.5" cy="18.5" r="0.9"/>` },

    // --- Nyx ---
    shadow_swap: { name: 'Shadow Swap', motion: 'blink', svg: `
                <path class="fx-fill fx-ghost" opacity="0.3" d="M4 20v-4.5a3.2 3.2 0 0 1 6.4 0V20Z"/>
                <path class="fx-fill" d="M15.5 3.5a8.5 8.5 0 1 0 5 15.2 7 7 0 0 1-5-15.2Z"/>
                <path class="fx-stroke" d="M15.5 3.5a8.5 8.5 0 1 0 5 15.2 7 7 0 0 1-5-15.2Z"/>
                <path class="fx-stroke fx-detail" d="M3 7.5h8l-2.2-2.2M21 11h-6l2.2 2.2"/>` },
    nine_shadows: { name: 'Nine Shadows', motion: 'raise', svg: `
                <path class="fx-fill" d="M5 20.5V8l3.5 3h7L19 8v12.5Z"/>
                <path class="fx-stroke" d="M5 20.5V8l3.5 3h7L19 8v12.5Z"/>
                <ellipse class="fx-eye" cx="9.5" cy="15" rx="1.4" ry="0.9"/><ellipse class="fx-eye" cx="14.5" cy="15" rx="1.4" ry="0.9"/>
                <ellipse class="fx-eye fx-eye-2" cx="3.5" cy="4" rx="1" ry="0.6"/><ellipse class="fx-eye fx-eye-2" cx="6.3" cy="4" rx="1" ry="0.6"/>
                <ellipse class="fx-eye fx-eye-2" cx="17.7" cy="3.5" rx="1" ry="0.6"/><ellipse class="fx-eye fx-eye-2" cx="20.5" cy="3.5" rx="1" ry="0.6"/>` },

    // --- Moth ---
    mending_dust: { name: 'Mending Dust', motion: 'drip', svg: `
                <path class="fx-fill" d="M12 9.5C9.6 4.5 3.6 3.6 3 7.6c-.5 3.4 3.4 5 9 3.6ZM12 9.5c2.4-5 8.4-5.9 9-1.9.5 3.4-3.4 5-9 3.6ZM12 11.6c-1.8 2.5-5.6 3.8-6.1 1.8M12 11.6c1.8 2.5 5.6 3.8 6.1 1.8"/>
                <path class="fx-stroke" d="M12 9.5C9.6 4.5 3.6 3.6 3 7.6c-.5 3.4 3.4 5 9 3.6ZM12 9.5c2.4-5 8.4-5.9 9-1.9.5 3.4-3.4 5-9 3.6ZM12 7v7.5"/>
                <circle class="fx-core fx-drop" cx="8.8" cy="17.4" r="0.9"/><circle class="fx-core fx-drop" cx="12" cy="19.6" r="0.9"/>
                <circle class="fx-core fx-drop" cx="15.2" cy="17.4" r="0.9"/>` },
    sanctuary: { name: 'Sanctuary', motion: 'holy', svg: `
                <circle class="fx-halo" cx="12" cy="10" r="9.5"/>
                <path class="fx-fill" d="M3 19a9 9 0 0 1 18 0Z"/>
                <path class="fx-stroke" d="M3 19a9 9 0 0 1 18 0ZM2 19h20"/>
                <path class="fx-core" d="M12 17.2s-3.2-2-3.2-4a1.7 1.7 0 0 1 3.2-.9 1.7 1.7 0 0 1 3.2.9c0 2-3.2 4-3.2 4Z"/>` },

    // --- Corvus ---
    peck: { name: 'Peck', motion: 'shot', svg: `
                <path class="fx-fill" d="M4 13c0-4 3-7 7-7 2.5 0 4.3 1.2 5.3 3L21 11l-4.8 1.5c-.6 3.2-3 5.5-6.2 5.5C6.6 18 4 15.8 4 13Z"/>
                <path class="fx-stroke" d="M4 13c0-4 3-7 7-7 2.5 0 4.3 1.2 5.3 3L21 11l-4.8 1.5c-.6 3.2-3 5.5-6.2 5.5C6.6 18 4 15.8 4 13Z"/>
                <circle class="fx-core" cx="11.6" cy="10.4" r="1.1"/>
                <path class="fx-stroke fx-shaft" d="M22 14.5 17 20"/>` },
    murder_of_crows: { name: 'Murder of Crows', motion: 'storm', svg: `
                <path class="fx-fill" d="M2 7c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2C5.2 7.7 3.6 7 2 7ZM13 4.5c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2-1.3-1.5-2.9-2.2-4.5-2.2ZM7.5 12c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2-1.3-1.5-2.9-2.2-4.5-2.2Z"/>
                <path class="fx-stroke" d="M2 7c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2C5.2 7.7 3.6 7 2 7ZM13 4.5c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2-1.3-1.5-2.9-2.2-4.5-2.2ZM7.5 12c1.6-1.6 3.2-1.6 4.5 0 1.3-1.6 2.9-1.6 4.5 0-1.6 0-3.2.7-4.5 2.2-1.3-1.5-2.9-2.2-4.5-2.2Z"/>
                <path class="fx-stroke fx-rain" d="M5 13v8M12 16.5v5M19 10v11"/>` },

    // --- Chompers ---
    devour: { name: 'Devour', motion: 'snap', svg: `
                <path class="fx-fill" d="M3 11a9 8 0 0 1 18 0Z"/>
                <path class="fx-stroke" d="M3 11a9 8 0 0 1 18 0Z"/>
                <path class="fx-core" d="M6 11l1.5 2.5L9 11ZM10.5 11l1.5 2.5 1.5-2.5ZM15 11l1.5 2.5L18 11Z"/>
                <g class="fx-jaw">
                    <path class="fx-fill" d="M4 14h16c-.8 4-4.2 6.5-8 6.5S4.8 18 4 14Z"/>
                    <path class="fx-stroke" d="M4 14h16c-.8 4-4.2 6.5-8 6.5S4.8 18 4 14Z"/>
                    <path class="fx-core" d="M7.5 14l1.2-2 1.2 2ZM14.1 14l1.2-2 1.2 2Z"/>
                </g>` },
    jackpot: { name: 'Jackpot', motion: 'mark', svg: `
                <circle class="fx-fill" cx="12" cy="12" r="8.5"/>
                <circle class="fx-stroke" cx="12" cy="12" r="8.5"/>
                <circle class="fx-stroke fx-detail" cx="12" cy="12" r="6.2"/>
                <path class="fx-core" d="M12 7.6l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4Z"/>` },

    // --- Sporeling ---
    bloom: { name: 'Bloom', motion: 'tide', svg: `
                <path class="fx-fill" d="M3.5 12.5a8.5 7 0 0 1 17 0Z"/>
                <path class="fx-stroke" d="M3.5 12.5a8.5 7 0 0 1 17 0ZM10 12.5v6a2 2 0 0 0 4 0v-6"/>
                <circle class="fx-core" cx="8.5" cy="9.5" r="1.1"/><circle class="fx-core" cx="13.8" cy="8" r="1.3"/><circle class="fx-core" cx="16.4" cy="10.6" r="0.9"/>
                <circle class="fx-stroke fx-detail" cx="4.5" cy="3.8" r="0.9"/><circle class="fx-stroke fx-detail" cx="19.5" cy="4.2" r="0.9"/>
                <circle class="fx-stroke fx-detail" cx="12" cy="1.8" r="0.8"/>` },
    fungal_bloom: { name: 'Fungal Bloom', motion: 'drain', svg: `
                <path class="fx-fill" d="M7 11.5a5 4.5 0 0 1 10 0ZM2.5 16.5a3.2 3 0 0 1 6.4 0ZM15.1 16.5a3.2 3 0 0 1 6.4 0Z"/>
                <path class="fx-stroke" d="M7 11.5a5 4.5 0 0 1 10 0ZM2.5 16.5a3.2 3 0 0 1 6.4 0ZM15.1 16.5a3.2 3 0 0 1 6.4 0ZM11 11.5V21M13 11.5V21M5.7 16.5V21M18.3 16.5V21M2 21h20"/>
                <path class="fx-siphon" d="M12 5V1M5.7 11.5V7M18.3 11.5V7"/>` },
};

// Icon for a companion skill or ultimate id, or null when there is none.
export function companionSkillArtFor(id) {
    return COMPANION_SKILL_ART[id] || null;
}
