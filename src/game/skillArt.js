export const SKILL_ICON_ART = {
    warrior: {
        accent: '#ef4444',
        icons: [
            { name: 'Shield Slam', motion: 'slam', svg: `
                <path class="fx-fill" d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z"/>
                <path class="fx-stroke" d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z"/>
                <path class="fx-stroke fx-detail" d="M12 6.5v9M8 10h8"/>` },
            { name: 'Battle Cry', motion: 'cry', svg: `
                <path class="fx-fill" d="M4 9.5 11 6v12L4 14.5Z"/>
                <path class="fx-stroke" d="M4 9.5 11 6v12L4 14.5Z"/>
                <path class="fx-stroke fx-wave" d="M14 8.5c1.9 2 1.9 5 0 7"/>
                <path class="fx-stroke fx-wave fx-wave-2" d="M17 6c3.3 3.3 3.3 8.7 0 12"/>` },
            { name: 'Earthshatter', motion: 'quake', svg: `
                <path class="fx-fill" d="M12 2.5 14.6 9h6.6l-5.3 4 2 6.6L12 15.8 6.1 19.6l2-6.6L2.8 9h6.6Z"/>
                <path class="fx-stroke" d="M12 2.5 14.6 9h6.6l-5.3 4 2 6.6L12 15.8 6.1 19.6l2-6.6L2.8 9h6.6Z"/>` }
        ]
    },
    mage: {
        accent: '#a855f7',
        icons: [
            { name: 'Fireball', motion: 'flame', svg: `
                <path class="fx-fill" d="M12 2.5c3.4 3.4 5.6 6 5.6 9.4a5.6 5.6 0 1 1-11.2 0c0-2 .8-3.6 2.2-5.2.3 1.4 1 2.2 2 2.5-.5-2.6.1-4.8 1.4-6.7Z"/>
                <path class="fx-stroke" d="M12 2.5c3.4 3.4 5.6 6 5.6 9.4a5.6 5.6 0 1 1-11.2 0c0-2 .8-3.6 2.2-5.2.3 1.4 1 2.2 2 2.5-.5-2.6.1-4.8 1.4-6.7Z"/>
                <path class="fx-core" d="M12 12.4c1.5 1.6 2.3 2.8 2.3 4a2.3 2.3 0 1 1-4.6 0c0-1.2.8-2.4 2.3-4Z"/>` },
            { name: 'Frost Nova', motion: 'frost', svg: `
                <path class="fx-stroke fx-detail" d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17"/>
                <path class="fx-stroke fx-detail" d="M12 6.4 9.6 4M12 6.4 14.4 4M12 17.6 9.6 20M12 17.6l2.4 2.4"/>
                <circle class="fx-fill" cx="12" cy="12" r="2.6"/>` },
            { name: 'Meteor', motion: 'meteor', svg: `
                <circle class="fx-fill" cx="15" cy="9" r="5"/>
                <circle class="fx-stroke" cx="15" cy="9" r="5"/>
                <path class="fx-stroke fx-trail" d="M9.4 14.6 3 21M12 17l-3 3M6 12l-3 3"/>` }
        ]
    },
    rogue: {
        accent: '#34d399',
        icons: [
            { name: 'Shadowstep', motion: 'blink', svg: `
                <path class="fx-fill fx-ghost" d="M7 4.5c2.2 0 4 1.8 4 4v11H3v-11c0-2.2 1.8-4 4-4Z"/>
                <path class="fx-fill" d="M16 4.5c2.2 0 4 1.8 4 4v11h-8v-11c0-2.2 1.8-4 4-4Z"/>
                <path class="fx-stroke" d="M16 4.5c2.2 0 4 1.8 4 4v11h-8v-11c0-2.2 1.8-4 4-4Z"/>` },
            { name: 'Poison Blade', motion: 'drip', svg: `
                <path class="fx-fill" d="M13.5 2.5 17 6 8 20l-2.6-2.6Z"/>
                <path class="fx-stroke" d="M13.5 2.5 17 6 8 20l-2.6-2.6Z"/>
                <circle class="fx-core fx-drop" cx="18.5" cy="14" r="2.2"/>` },
            { name: 'Assassins Mark', motion: 'mark', svg: `
                <path class="fx-fill" d="M12 3.5c2.4 2.6 3.8 4.6 3.8 6.6a3.8 3.8 0 1 1-7.6 0c0-2 1.4-4 3.8-6.6Z"/>
                <path class="fx-stroke fx-detail" d="M7.5 15.5 12 20l4.5-4.5"/>
                <circle class="fx-core" cx="12" cy="10.4" r="1.4"/>` }
        ]
    },
    paladin: {
        accent: '#facc15',
        icons: [
            { name: 'Holy Strike', motion: 'holy', svg: `
                <path class="fx-fill" d="M10.6 2.5h2.8v6.2h6.1v2.8h-6.1V21.5h-2.8V11.5H4.5V8.7h6.1Z"/>
                <path class="fx-stroke" d="M10.6 2.5h2.8v6.2h6.1v2.8h-6.1V21.5h-2.8V11.5H4.5V8.7h6.1Z"/>
                <circle class="fx-halo" cx="12" cy="10" r="8.4"/>` },
            { name: 'Lay on Hands', motion: 'mend', svg: `
                <path class="fx-fill" d="M12 20.5C6.5 16.8 3.5 13.8 3.5 10.2A4.7 4.7 0 0 1 12 7.4a4.7 4.7 0 0 1 8.5 2.8c0 3.6-3 6.6-8.5 10.3Z"/>
                <path class="fx-stroke" d="M12 20.5C6.5 16.8 3.5 13.8 3.5 10.2A4.7 4.7 0 0 1 12 7.4a4.7 4.7 0 0 1 8.5 2.8c0 3.6-3 6.6-8.5 10.3Z"/>` },
            { name: 'Divine Judgment', motion: 'judge', svg: `
                <path class="fx-stroke fx-detail" d="M12 3v18M5 7h14M7.5 7 5 13h5ZM16.5 7 14 13h5Z"/>
                <circle class="fx-fill" cx="12" cy="3.6" r="1.8"/>` }
        ]
    },
    necromancer: {
        accent: '#a78bfa',
        icons: [
            { name: 'Raise Skeleton', motion: 'raise', svg: `
                <path class="fx-fill" d="M12 3a7 7 0 0 1 7 7v3.4l-2 1.2v3.2H7v-3.2l-2-1.2V10a7 7 0 0 1 7-7Z"/>
                <path class="fx-stroke" d="M12 3a7 7 0 0 1 7 7v3.4l-2 1.2v3.2H7v-3.2l-2-1.2V10a7 7 0 0 1 7-7Z"/>
                <circle class="fx-eye" cx="9.5" cy="10.5" r="1.7"/>
                <circle class="fx-eye fx-eye-2" cx="14.5" cy="10.5" r="1.7"/>` },
            { name: 'Drain Life', motion: 'drain', svg: `
                <path class="fx-fill" d="M12 2.8c3.6 4.3 5.6 7 5.6 9.5a5.6 5.6 0 1 1-11.2 0c0-2.5 2-5.2 5.6-9.5Z"/>
                <path class="fx-stroke" d="M12 2.8c3.6 4.3 5.6 7 5.6 9.5a5.6 5.6 0 1 1-11.2 0c0-2.5 2-5.2 5.6-9.5Z"/>
                <path class="fx-core fx-siphon" d="M12 8.5v7"/>` },
            { name: 'Grave Tide', motion: 'tide', svg: `
                <path class="fx-fill" d="M6 20V9.5a6 6 0 0 1 12 0V20Z"/>
                <path class="fx-stroke" d="M6 20V9.5a6 6 0 0 1 12 0V20Z"/>
                <path class="fx-stroke fx-detail" d="M9.5 20v-4M14.5 20v-4M12 20V14"/>` }
        ]
    },
    ranger: {
        accent: '#14b8a6',
        icons: [
            { name: 'Piercing Shot', motion: 'shot', svg: `
                <path class="fx-stroke fx-shaft" d="M3.5 20.5 20 4"/>
                <path class="fx-fill" d="M20.5 3.5 21 9l-5.5-.5Z"/>
                <path class="fx-stroke fx-detail" d="M4 15.5 8.5 20M7 13l4 4"/>` },
            { name: 'Snare Trap', motion: 'snap', svg: `
                <circle class="fx-stroke" cx="12" cy="12" r="7.5"/>
                <path class="fx-stroke fx-jaw" d="M12 4.5 9.5 9h5ZM12 19.5 9.5 15h5ZM4.5 12 9 9.5v5ZM19.5 12 15 9.5v5Z"/>
                <circle class="fx-core" cx="12" cy="12" r="1.8"/>` },
            { name: 'Arrow Storm', motion: 'storm', svg: `
                <path class="fx-stroke fx-rain" d="M5 3.5 5 13M12 2.5 12 13M19 3.5 19 13"/>
                <path class="fx-fill" d="M5 16.5 2.8 12h4.4ZM12 15.5 9.8 11h4.4ZM19 16.5 16.8 12h4.4Z"/>` }
        ]
    }
};

// --- Phase 3: icons for passives and the new actives. Simple shared motifs in the same
// stroke/fill style; bespoke art per skill arrives with the Phase 5 visual pass. ---
const MOTIFS = {
    spin: { motion: 'cry', svg: `
                <circle class="fx-fill" cx="12" cy="12" r="4"/>
                <path class="fx-stroke" d="M12 3a9 9 0 0 1 9 9M21 12a9 9 0 0 1-9 9M12 21a9 9 0 0 1-9-9M3 12a9 9 0 0 1 9-9"/>
                <path class="fx-stroke fx-detail" d="M19 9l2 3 2-3M5 15l-2-3-2 3"/>` },
    dash: { motion: 'slam', svg: `
                <path class="fx-fill" d="M13 5l8 7-8 7v-4H3V9h10Z"/>
                <path class="fx-stroke" d="M13 5l8 7-8 7v-4H3V9h10Z"/>` },
    bolt: { motion: 'flame', svg: `
                <path class="fx-fill" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.8Z"/>
                <path class="fx-stroke" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.8Z"/>` },
    blink: { motion: 'cry', svg: `
                <circle class="fx-stroke" cx="6" cy="12" r="3"/>
                <circle class="fx-fill" cx="18" cy="12" r="3"/>
                <circle class="fx-stroke" cx="18" cy="12" r="3"/>
                <path class="fx-stroke fx-wave" d="M9.5 12h5"/>` },
    knives: { motion: 'slam', svg: `
                <path class="fx-stroke" d="M12 12 4 4M12 12l8-8M12 12v9M12 12 3 15M12 12l9 3"/>
                <circle class="fx-fill" cx="12" cy="12" r="2.6"/>` },
    cloud: { motion: 'cry', svg: `
                <path class="fx-fill" d="M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 8.5a4.6 4.6 0 0 1 .5 9.5Z"/>
                <path class="fx-stroke" d="M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 8.5a4.6 4.6 0 0 1 .5 9.5Z"/>` },
    zone: { motion: 'quake', svg: `
                <rect class="fx-fill" x="4" y="4" width="16" height="16" rx="2"/>
                <rect class="fx-stroke" x="4" y="4" width="16" height="16" rx="2"/>
                <path class="fx-stroke fx-detail" d="M12 7v10M7 12h10"/>` },
    shield: { motion: 'slam', svg: `
                <path class="fx-fill" d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z"/>
                <path class="fx-stroke" d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z"/>` },
    curse: { motion: 'flame', svg: `
                <circle class="fx-stroke" cx="12" cy="12" r="8"/>
                <path class="fx-fill" d="M12 6l1.8 4.2L18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8Z"/>` },
    arrows: { motion: 'slam', svg: `
                <path class="fx-stroke" d="M3 20 19 4M3 13 14 2M10 21 21 10"/>
                <path class="fx-fill" d="M19 4l-4 .5 3.5 3.5ZM14 2l-3.5 1 2.5 2.5ZM21 10l-1 3.5-2.5-2.5Z"/>` },
    eye: { motion: 'cry', svg: `
                <path class="fx-fill" d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/>
                <path class="fx-stroke" d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/>
                <circle class="fx-core" cx="12" cy="12" r="2.6"/>` },
    heart: { motion: 'cry', svg: `
                <path class="fx-fill" d="M12 20s-8-5.2-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 14.8 12 20 12 20Z"/>
                <path class="fx-stroke" d="M12 20s-8-5.2-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 14.8 12 20 12 20Z"/>` },
    gem: { motion: 'flame', svg: `
                <path class="fx-fill" d="M12 2 20 9l-8 13L4 9Z"/>
                <path class="fx-stroke" d="M12 2 20 9l-8 13L4 9ZM4 9h16"/>` },
    skull: { motion: 'quake', svg: `
                <path class="fx-fill" d="M5 11a7 7 0 0 1 14 0v3l-2 1v4H7v-4l-2-1Z"/>
                <path class="fx-stroke" d="M5 11a7 7 0 0 1 14 0v3l-2 1v4H7v-4l-2-1Z"/>
                <circle class="fx-core" cx="9.5" cy="11.5" r="1.6"/><circle class="fx-core" cx="14.5" cy="11.5" r="1.6"/>` },
};

const NEW_SKILL_MOTIF = {
    whirlwind: 'spin', charge: 'dash', chain_lightning: 'bolt', blink: 'blink', fan_of_knives: 'knives', smoke_bomb: 'cloud',
    consecration: 'zone', divine_shield: 'shield', curse_of_weakness: 'curse', bone_armor: 'shield', disengage: 'dash', multishot: 'arrows',
    unbreakable: 'shield', bloodrage: 'heart', bulwark: 'shield', mana_shield: 'shield', elemental_attunement: 'gem', arcane_flow: 'gem',
    opportunist: 'eye', evasion: 'blink', cutpurse: 'gem', aura_of_light: 'heart', retribution: 'zone', devotion: 'heart',
    soul_harvest: 'skull', bone_lord: 'skull', corpse_blast: 'curse', eagle_eye: 'eye', kiting: 'dash', steady_aim: 'eye',
};

// Original class skills keep their existing art (slot order: skill 1, skill 2, ultimate)
const ORIGINAL_ART_INDEX = {
    shield_slam: 0, battle_cry: 1, titans_wrath: 2, fireball: 0, frost_nova: 1, meteor_storm: 2,
    shadowstep: 0, poison_blade: 1, death_mark: 2, holy_strike: 0, lay_on_hands: 1, divine_judgment: 2,
    raise_skeleton: 0, drain_life: 1, army_of_the_dead: 2, piercing_shot: 0, snare_trap: 1, rain_of_arrows: 2,
};

// Icon for any skill id: { name, motion, svg }. Needs the skill's class and display name.
export function skillArtFor(id, cls, name) {
    const set = SKILL_ICON_ART[cls];
    if (set && ORIGINAL_ART_INDEX[id] !== undefined) return set.icons[ORIGINAL_ART_INDEX[id]];
    const m = MOTIFS[NEW_SKILL_MOTIF[id]] || MOTIFS.gem;
    return { name: name || id, motion: m.motion, svg: m.svg };
}
