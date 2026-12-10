// ============================================================================
// --- SITE CONFIG, FAIR-PLAY PITCH & EXTERNAL LINKS ---
// ============================================================================
// Fill in your Ko-fi, itch.io, GitHub Sponsors, Discord, or GoatCounter site
// slug below (or via VITE_* build env vars) whenever those accounts are live.
// Any blank entry stays safely hidden / inactive in production builds.

export const FAIR_PLAY_PITCH = 'Free. Fair. No energy. No ads. Works offline.';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};

export const SITE_CONFIG = Object.freeze({
    playUrl: 'https://jrabara101.github.io/Archon-Descent/',
    apkUrl: 'https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk',
    repoUrl: 'https://github.com/Jrabara101/Archon-Descent',
    support: Object.freeze({
        kofi: String(env.VITE_KOFI_URL || '').trim(),
        itch: String(env.VITE_ITCH_URL || '').trim(),
        githubSponsors: String(env.VITE_SPONSORS_URL || '').trim(),
    }),
    community: Object.freeze({
        discord: String(env.VITE_DISCORD_URL || '').trim(),
    }),
    goatcounterSite: String(env.VITE_GOATCOUNTER_SITE || '').trim(),
});

const SUPPORT_META = [
    { id: 'kofi', label: 'Ko-fi', desc: 'Leave a tip or support future updates' },
    { id: 'itch', label: 'itch.io', desc: 'Pay-what-you-want web & Android builds' },
    { id: 'githubSponsors', label: 'GitHub Sponsors', desc: 'Back open-source development' },
];

export function normalizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
        return parsed.href;
    } catch {
        return '';
    }
}

export function getEffectiveSiteConfig(baseCfg = SITE_CONFIG) {
    const isDev = !!(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV);
    const override = (isDev && typeof window !== 'undefined' && window.__SITE_CONFIG_OVERRIDE__) || null;
    if (!override || typeof override !== 'object') return baseCfg;
    return {
        ...baseCfg,
        ...override,
        support: { ...(baseCfg.support || {}), ...(override.support || {}) },
        community: { ...(baseCfg.community || {}), ...(override.community || {}) },
    };
}

export function getSupportLinks(cfg = getEffectiveSiteConfig()) {
    const support = (cfg && cfg.support) || {};
    const out = [];
    for (const item of SUPPORT_META) {
        const url = normalizeHttpUrl(support[item.id]);
        if (url) out.push({ ...item, url });
    }
    return out;
}

export function hasSupportLinks(cfg = getEffectiveSiteConfig()) {
    return getSupportLinks(cfg).length > 0;
}

export function getCommunityLinks(cfg = getEffectiveSiteConfig()) {
    const community = (cfg && cfg.community) || {};
    const out = [];
    const discord = normalizeHttpUrl(community.discord);
    if (discord) out.push({ id: 'discord', label: 'Discord', url: discord });
    return out;
}
