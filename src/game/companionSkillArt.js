// ============================================================================
// --- COMPANION SKILL ART. Belt icons for every companion passive, skill and ultimate,
// shown on the belt, in the Menagerie and in the Codex. Same 24x24 line-art language as the
// hero icons in skillArt.js: an accent-filled body (fx-fill), a white outline
// (fx-stroke) and one animated accent that a .skill-motion-* rule in fx.css drives.
// Pure data: { name, motion, svg } keyed by skill id from companionData.js.
// ============================================================================

import { COMPANION_WILD_ART } from './companionWildArt.js';

export const COMPANION_SKILL_ART = {
    ...COMPANION_WILD_ART,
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

    // --- Spirit Wolf: more skills and passive ---
    pack_instinct: { name: 'Pack Instinct', motion: 'cry', svg: `
                <path class="fx-fill" d="M2.5 9 4 4.5l2.6 2.3h2.8L12 4.5 13.5 9 11 14.5 8 17l-3-2.5Z"/>
                <path class="fx-stroke" d="M2.5 9 4 4.5l2.6 2.3h2.8L12 4.5 13.5 9 11 14.5 8 17l-3-2.5Z"/>
                <path class="fx-fill" d="M12.5 13l1.2-3.4 2 1.7h2.2l2-1.7L21.2 13l-2 4.3L17 19.3l-2.4-2Z"/>
                <path class="fx-stroke" d="M12.5 13l1.2-3.4 2 1.7h2.2l2-1.7L21.2 13l-2 4.3L17 19.3l-2.4-2Z"/>
                <circle class="fx-core" cx="6.2" cy="10.2" r="0.8"/>
                <circle class="fx-core" cx="9.8" cy="10.2" r="0.8"/>
                <circle class="fx-core" cx="15.6" cy="13.8" r="0.7"/>
                <circle class="fx-core" cx="18.4" cy="13.8" r="0.7"/>` },
    rend: { name: 'Rend', motion: 'drip', svg: `
                <path class="fx-fill" d="M3 4h18l-2.2 6.5L16.6 6l-2.3 7L12 6l-2.3 7L7.4 6l-2.2 4.5Z"/>
                <path class="fx-stroke" d="M3 4h18l-2.2 6.5L16.6 6l-2.3 7L12 6l-2.3 7L7.4 6l-2.2 4.5Z"/>
                <path class="fx-fill" d="M12 14.5c1.7 2 2.6 3.3 2.6 4.5a2.6 2.6 0 0 1-5.2 0c0-1.2.9-2.5 2.6-4.5Z"/>
                <path class="fx-stroke" d="M12 14.5c1.7 2 2.6 3.3 2.6 4.5a2.6 2.6 0 0 1-5.2 0c0-1.2.9-2.5 2.6-4.5Z"/>
                <path class="fx-stroke fx-detail" d="M5.5 15l-1.5 4M18.5 15l1.5 4"/>` },
    blood_scent: { name: 'Blood Scent', motion: 'mark', svg: `
                <circle class="fx-halo" cx="12" cy="12" r="8"/>
                <path class="fx-fill" d="M12 5.5c2.8 3.6 4.2 5.8 4.2 8a4.2 4.2 0 0 1-8.4 0c0-2.2 1.4-4.4 4.2-8Z"/>
                <path class="fx-stroke" d="M12 5.5c2.8 3.6 4.2 5.8 4.2 8a4.2 4.2 0 0 1-8.4 0c0-2.2 1.4-4.4 4.2-8Z"/>
                <path class="fx-stroke" d="M12 1.5v2.2M12 20.3v2.2M1.5 12h2.2M20.3 12h2.2"/>
                <circle class="fx-core" cx="13.2" cy="14.5" r="1"/>` },

    // --- Ember Hatchling: more skills and passive ---
    hoard: { name: 'Hoard', motion: 'holy', svg: `
                <path class="fx-fill" d="M2.5 20c1.5-5 5-8 9.5-8s8 3 9.5 8Z"/>
                <path class="fx-stroke" d="M2.5 20c1.5-5 5-8 9.5-8s8 3 9.5 8Z"/>
                <circle class="fx-core" cx="8" cy="16.8" r="1.7"/>
                <circle class="fx-core" cx="13" cy="15" r="1.7"/>
                <circle class="fx-core" cx="16.6" cy="17.6" r="1.5"/>
                <path class="fx-fill" d="M12 3l2.6 3-2.6 3.5L9.4 6Z"/>
                <path class="fx-stroke" d="M12 3l2.6 3-2.6 3.5L9.4 6Z"/>
                <path class="fx-stroke fx-detail" d="M5.5 6.5v3M4 8h3M18.5 5.5v3M17 7h3"/>` },
    tail_sweep: { name: 'Tail Sweep', motion: 'tide', svg: `
                <path class="fx-fill" d="M3 6c7-3.5 16-.5 17.5 7.5l1.5 4.5-5-1.5C16.5 11.5 11 8.5 4 10.5Z"/>
                <path class="fx-stroke" d="M3 6c7-3.5 16-.5 17.5 7.5l1.5 4.5-5-1.5C16.5 11.5 11 8.5 4 10.5Z"/>
                <path class="fx-stroke fx-detail" d="M8.5 6.2l.5 2.9M13 7.2l-1 2.9M16.8 10l-2.2 2"/>
                <path class="fx-stroke fx-detail" d="M3 14.5c4-1 7 .2 9 3M4 18.5c2-.5 3.6 0 5 1.5"/>` },
    molten_scales: { name: 'Molten Scales', motion: 'flame', svg: `
                <path class="fx-fill" d="M4 5h8v5.5c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-stroke" d="M4 5h8v5.5c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-fill" d="M12 5h8v5.5c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-stroke" d="M12 5h8v5.5c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-fill" d="M8 11.5h8V16c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-stroke" d="M8 11.5h8V16c0 2.6-1.7 4-4 5-2.3-1-4-2.4-4-5Z"/>
                <path class="fx-core" d="M12 13.5c1.2 1.3 1.7 2.1 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.9.5-1.7 1.7-3Z"/>` },

    // --- Bulwark Golem: more skills and passive ---
    stoneskin: { name: 'Stoneskin', motion: 'slam', svg: `
                <path class="fx-fill" d="M6 5l6-2 6 2 3 6-3 7-6 3-6-3-3-7Z"/>
                <path class="fx-stroke" d="M6 5l6-2 6 2 3 6-3 7-6 3-6-3-3-7Z"/>
                <path class="fx-stroke fx-detail" d="M6 5l6 6 6-6M12 11v10M12 11l-9 0M12 11h9"/>` },
    ground_slam: { name: 'Ground Slam', motion: 'quake', svg: `
                <path class="fx-fill" d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v6l-2.5 3H9l-2.5-3V4A1.5 1.5 0 0 1 8 2.5Z"/>
                <path class="fx-stroke" d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v6l-2.5 3H9l-2.5-3V4A1.5 1.5 0 0 1 8 2.5Z"/>
                <path class="fx-stroke fx-detail" d="M9.2 2.8v4M12 2.8v4M14.8 2.8v4"/>
                <path class="fx-stroke" d="M2 17.5h5l2-2 1.5 4 2-3 2 3 1.5-4 1.5 2H22"/>
                <path class="fx-stroke fx-detail" d="M5 21.5l1.5-1.8M19 21.5l-1.5-1.8"/>` },
    stone_ward: { name: 'Stone Ward', motion: 'holy', svg: `
                <path class="fx-fill" d="M12 3l8 3v6c0 4.5-3.4 7.5-8 9.5C7.4 19.5 4 16.5 4 12V6Z"/>
                <path class="fx-stroke" d="M12 3l8 3v6c0 4.5-3.4 7.5-8 9.5C7.4 19.5 4 16.5 4 12V6Z"/>
                <path class="fx-stroke fx-detail" d="M4 10h16M8 5v5M16 5v5M12 10v5M5.5 15h13"/>
                <path class="fx-stroke" d="M12 16.5v3.5M10.3 18.2h3.4"/>` },

    // --- Lantern Wisp: more skills and passive ---
    glimmer: { name: 'Glimmer', motion: 'holy', svg: `
                <path class="fx-fill" d="M12 3c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8Z"/>
                <path class="fx-stroke" d="M12 3c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8Z"/>
                <circle class="fx-core" cx="12" cy="11" r="1.5"/>
                <path class="fx-stroke fx-detail" d="M19 17v4M17 19h4M5 3.5v3M3.5 5h3"/>` },
    dazzle: { name: 'Dazzle', motion: 'storm', svg: `
                <path class="fx-fill" d="M2.5 12C5 8 8.3 6 12 6s7 2 9.5 6c-2.5 4-5.8 6-9.5 6s-7-2-9.5-6Z"/>
                <path class="fx-stroke" d="M2.5 12C5 8 8.3 6 12 6s7 2 9.5 6c-2.5 4-5.8 6-9.5 6s-7-2-9.5-6Z"/>
                <circle class="fx-core" cx="12" cy="12" r="2.6"/>
                <path class="fx-stroke" d="M4.5 20.5l15-17"/>
                <path class="fx-stroke fx-detail" d="M12 1.5v2M6 3l1 1.8M18 21l-1-1.8M12 20.5v2"/>` },
    kindle: { name: 'Kindle', motion: 'flame', svg: `
                <path class="fx-fill" d="M12 2.5c3.5 4 5.5 6.5 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.3-5 .4 1.3 1 2 1.9 2.4C10.5 6.8 11 4.8 12 2.5Z"/>
                <path class="fx-stroke" d="M12 2.5c3.5 4 5.5 6.5 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.3-5 .4 1.3 1 2 1.9 2.4C10.5 6.8 11 4.8 12 2.5Z"/>
                <circle class="fx-core" cx="12" cy="13" r="1.7"/>
                <path class="fx-stroke fx-detail" d="M5 20.5h14M8 18.5l8 3.5M16 18.5l-8 3.5"/>` },

    // --- Nyx: more skills and passive ---
    pilfer: { name: 'Pilfer', motion: 'snap', svg: `
                <path class="fx-fill" d="M8 8.5h8c2.5 2.5 4 5.2 4 8 0 3-2 4.5-8 4.5s-8-1.5-8-4.5c0-2.8 1.5-5.5 4-8Z"/>
                <path class="fx-stroke" d="M8 8.5h8c2.5 2.5 4 5.2 4 8 0 3-2 4.5-8 4.5s-8-1.5-8-4.5c0-2.8 1.5-5.5 4-8Z"/>
                <path class="fx-fill" d="M8.5 8.5 7 4l3 1.5L12 3l2 2.5L17 4l-1.5 4.5Z"/>
                <path class="fx-stroke" d="M8.5 8.5 7 4l3 1.5L12 3l2 2.5L17 4l-1.5 4.5Z"/>
                <path class="fx-stroke fx-detail" d="M9 13.5l1.3 3.5M12 13l.3 4M15 13.5l-.7 3.5"/>` },
    shadow_strike: { name: 'Shadow Strike', motion: 'blink', svg: `
                <path class="fx-fill fx-ghost" opacity="0.3" d="M2.5 21 9 10.5l2.5 1.5L5 22Z"/>
                <path class="fx-fill" d="M20.5 2.5 19 9l-7.5 8-3-3L16 6Z"/>
                <path class="fx-stroke" d="M20.5 2.5 19 9l-7.5 8-3-3L16 6Z"/>
                <path class="fx-stroke" d="M7 12.5l5 5M9 15.5 5.5 19"/>
                <path class="fx-stroke fx-detail" d="M3 6h5M2.5 9.5H6"/>` },
    cutpurse: { name: 'Cutpurse', motion: 'snap', svg: `
                <path class="fx-fill" d="M4 12h8c1.8 1.8 2.7 3.6 2.7 5.5 0 2.4-1.7 3.5-6.7 3.5s-6.7-1.1-6.7-3.5C1.3 15.6 2.2 13.8 4 12Z"/>
                <path class="fx-stroke" d="M4 12h8c1.8 1.8 2.7 3.6 2.7 5.5 0 2.4-1.7 3.5-6.7 3.5s-6.7-1.1-6.7-3.5C1.3 15.6 2.2 13.8 4 12Z"/>
                <path class="fx-stroke fx-detail" d="M4 9.5h8M5 12l-.8-2.5M11 12l.8-2.5"/>
                <path class="fx-fill" d="M12.5 7.5 20.5 2l1.5 1.5-6.5 7Z"/>
                <path class="fx-stroke" d="M12.5 7.5 20.5 2l1.5 1.5-6.5 7Z"/>
                <circle class="fx-core" cx="18" cy="14" r="1.6"/>
                <circle class="fx-core" cx="20.5" cy="18" r="1.3"/>` },

    // --- Seraph Moth: more skills and passive ---
    purify: { name: 'Purify', motion: 'drip', svg: `
                <path class="fx-fill" d="M12 2.5c4 5 6.5 8.3 6.5 12a6.5 6.5 0 0 1-13 0c0-3.7 2.5-7 6.5-12Z"/>
                <path class="fx-stroke" d="M12 2.5c4 5 6.5 8.3 6.5 12a6.5 6.5 0 0 1-13 0c0-3.7 2.5-7 6.5-12Z"/>
                <path class="fx-stroke" d="M12 10.5v7M8.5 14h7"/>` },
    cleansing_breeze: { name: 'Cleansing Breeze', motion: 'tide', svg: `
                <path class="fx-stroke" d="M2.5 9h11.5a3 3 0 1 0-3-3M2.5 13h16a3 3 0 1 1-3 3M2.5 17h7a2.3 2.3 0 1 1-2.3 2.3"/>
                <path class="fx-fill" d="M18.5 3l1 2.5L22 6.5l-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1Z"/>
                <path class="fx-stroke" d="M18.5 3l1 2.5L22 6.5l-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1Z"/>
                <circle class="fx-core" cx="5.5" cy="5.5" r="0.9"/>` },
    silk_ward: { name: 'Silk Ward', motion: 'mend', svg: `
                <path class="fx-fill" d="M12 2.5c4 2.5 6 5.7 6 9.5s-2 7-6 9.5c-4-2.5-6-5.7-6-9.5s2-7 6-9.5Z"/>
                <path class="fx-stroke" d="M12 2.5c4 2.5 6 5.7 6 9.5s-2 7-6 9.5c-4-2.5-6-5.7-6-9.5s2-7 6-9.5Z"/>
                <path class="fx-stroke fx-detail" d="M7 7.5c3 1.8 7 1.8 10 0M6 12c3.5 2 8.5 2 12 0M7 16.5c3 1.8 7 1.8 10 0"/>
                <path class="fx-stroke fx-detail" d="M3 4.5l2 1.5M21 4.5l-2 1.5M3 19.5 5 18M21 19.5 19 18"/>` },

    // --- Corvus: more skills and passive ---
    omen: { name: 'Omen', motion: 'judge', svg: `
                <path class="fx-fill" d="M12 4c4 0 7 2.6 7 6.5 0 2.5-1.2 4.2-3 5.3V19H8v-3.2c-1.8-1.1-3-2.8-3-5.3C5 6.6 8 4 12 4Z"/>
                <path class="fx-stroke" d="M12 4c4 0 7 2.6 7 6.5 0 2.5-1.2 4.2-3 5.3V19H8v-3.2c-1.8-1.1-3-2.8-3-5.3C5 6.6 8 4 12 4Z"/>
                <circle class="fx-core" cx="9.2" cy="11" r="1.5"/>
                <circle class="fx-core" cx="14.8" cy="11" r="1.5"/>
                <path class="fx-stroke fx-detail" d="M12 13.5v1.5M10.5 19v-2M13.5 19v-2"/>
                <path class="fx-stroke fx-detail" d="M2 3l2.5 2M22 3l-2.5 2M12 .8v1.4"/>` },
    feather_volley: { name: 'Feather Volley', motion: 'shot', svg: `
                <path class="fx-fill" d="M3 9C6 4.5 11 2.5 16 3c-1 5-4.5 8-10 8.5Z"/>
                <path class="fx-stroke" d="M3 9C6 4.5 11 2.5 16 3c-1 5-4.5 8-10 8.5Z"/>
                <path class="fx-fill" d="M8.5 18c2.5-4.5 7-7 12.5-7-1 5-4.5 8.5-9.8 9.5Z"/>
                <path class="fx-stroke" d="M8.5 18c2.5-4.5 7-7 12.5-7-1 5-4.5 8.5-9.8 9.5Z"/>
                <path class="fx-stroke fx-detail" d="M2 12.5 13 5M7 21.5 18 13.5"/>` },
    grave_chill: { name: 'Grave Chill', motion: 'frost', svg: `
                <path class="fx-fill" d="M6 21V9.5a6 6 0 0 1 12 0V21Z"/>
                <path class="fx-stroke" d="M6 21V9.5a6 6 0 0 1 12 0V21Z"/>
                <path class="fx-stroke" d="M12 7v9M8.2 9.3l7.6 4.4M15.8 9.3l-7.6 4.4"/>
                <path class="fx-stroke fx-detail" d="M3 21h18"/>` },

    // --- Chompers: more skills and passive ---
    deep_pockets: { name: 'Deep Pockets', motion: 'holy', svg: `
                <path class="fx-fill" d="M4 8h16l-1 10.5A2.5 2.5 0 0 1 16.5 21h-9A2.5 2.5 0 0 1 5 18.5Z"/>
                <path class="fx-stroke" d="M4 8h16l-1 10.5A2.5 2.5 0 0 1 16.5 21h-9A2.5 2.5 0 0 1 5 18.5Z"/>
                <path class="fx-stroke" d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2"/>
                <path class="fx-stroke fx-detail" d="M8 12h8v4.5H8Z"/>
                <circle class="fx-core" cx="12" cy="14.2" r="1.2"/>` },
    chomp: { name: 'Chomp', motion: 'snap', svg: `
                <path class="fx-fill" d="M3 11V7c0-2 1.5-3.5 3.5-3.5h11C19.5 3.5 21 5 21 7v4l-3-2.5-3 2.5-3-2.5L9 11 6 8.5Z"/>
                <path class="fx-stroke" d="M3 11V7c0-2 1.5-3.5 3.5-3.5h11C19.5 3.5 21 5 21 7v4l-3-2.5-3 2.5-3-2.5L9 11 6 8.5Z"/>
                <path class="fx-fill" d="M3 14l3 2.5L9 14l3 2.5 3-2.5 3 2.5 3-2.5v3.5c0 1.7-1.5 3-3.5 3h-11C4.5 20.5 3 19.2 3 17.5Z"/>
                <path class="fx-stroke" d="M3 14l3 2.5L9 14l3 2.5 3-2.5 3 2.5 3-2.5v3.5c0 1.7-1.5 3-3.5 3h-11C4.5 20.5 3 19.2 3 17.5Z"/>
                <circle class="fx-core" cx="8" cy="6.2" r="0.9"/>
                <circle class="fx-core" cx="16" cy="6.2" r="0.9"/>` },
    lid_lock: { name: 'Lid Lock', motion: 'slam', svg: `
                <path class="fx-fill" d="M3 11c0-4 2-6.5 5-6.5h8c3 0 5 2.5 5 6.5v8.5H3Z"/>
                <path class="fx-stroke" d="M3 11c0-4 2-6.5 5-6.5h8c3 0 5 2.5 5 6.5v8.5H3Z"/>
                <path class="fx-stroke fx-detail" d="M3 11h18M7 4.8V11M17 4.8V11"/>
                <path class="fx-core" d="M10 10h4v5h-4Z"/>
                <path class="fx-stroke fx-detail" d="M1 6l1.5 1M23 6l-1.5 1M12 .8v1.7"/>` },

    // --- Sporeling: more skills and passive ---
    rot_cloud: { name: 'Rot Cloud', motion: 'drain', svg: `
                <path class="fx-fill" d="M6.5 17a4 4 0 0 1-.5-8 6 6 0 0 1 11.5-1A4.5 4.5 0 0 1 17.5 17Z"/>
                <path class="fx-stroke" d="M6.5 17a4 4 0 0 1-.5-8 6 6 0 0 1 11.5-1A4.5 4.5 0 0 1 17.5 17Z"/>
                <circle class="fx-core" cx="9.5" cy="11.8" r="1.2"/>
                <circle class="fx-core" cx="14.5" cy="11.8" r="1.2"/>
                <path class="fx-stroke fx-detail" d="M11 14.8h2"/>
                <path class="fx-siphon" d="M8 19v2.5M12 19v3M16 19v2.5"/>` },
    spore_puff: { name: 'Spore Puff', motion: 'cry', svg: `
                <path class="fx-fill" d="M5 14a7 6.5 0 0 1 14 0c0 1-1 1.5-2 1.5H7c-1 0-2-.5-2-1.5Z"/>
                <path class="fx-stroke" d="M5 14a7 6.5 0 0 1 14 0c0 1-1 1.5-2 1.5H7c-1 0-2-.5-2-1.5Z"/>
                <path class="fx-stroke" d="M10 15.5V20h4v-4.5"/>
                <circle class="fx-core" cx="9.5" cy="11.5" r="1.1"/>
                <circle class="fx-core" cx="14" cy="10.8" r="1.3"/>
                <path class="fx-stroke fx-wave" d="M12 5V2.5"/>
                <path class="fx-stroke fx-wave fx-wave-2" d="M5.5 7 3.5 5M18.5 7l2-2"/>` },
    nutrient_spores: { name: 'Nutrient Spores', motion: 'mend', svg: `
                <path class="fx-fill" d="M12 20.5C6.5 16.5 3.5 13.3 3.5 9.5A4.5 4.5 0 0 1 12 7.5a4.5 4.5 0 0 1 8.5 2c0 3.8-3 7-8.5 11Z"/>
                <path class="fx-stroke" d="M12 20.5C6.5 16.5 3.5 13.3 3.5 9.5A4.5 4.5 0 0 1 12 7.5a4.5 4.5 0 0 1 8.5 2c0 3.8-3 7-8.5 11Z"/>
                <path class="fx-core" d="M8.5 12.5a3.5 3 0 0 1 7 0ZM11 12.5v3h2v-3"/>
                <circle class="fx-core" cx="5" cy="4" r="0.9"/>
                <circle class="fx-core" cx="19" cy="4" r="0.9"/>` },
};

// Icon for a companion passive, skill or ultimate id, or null when there is none.
export function companionSkillArtFor(id) {
    return COMPANION_SKILL_ART[id] || null;
}
