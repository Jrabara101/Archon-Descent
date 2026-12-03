// --- ITEM / COIN ICON ART ---
// Self-drawn SVG replacements for the emoji glyphs used by gold, potions and gear.
// Emoji depend on the device's emoji font: newer ones (🪙 🪄 🪤 …, Emoji 13) render as "[]"
// on Android 7-10 WebViews and some OEM fonts. These icons render identically everywhere.
// All colours are inline attributes (no classes, no ids) so the same markup works inline in
// React and as a standalone data-URL image rasterized onto the game canvas.

const OUT = '#0f172a';

const flask = (liquid, shine) => `
    <rect x="9.6" y="2" width="4.8" height="2.6" rx="0.8" fill="#a16207" stroke="${OUT}" stroke-width="0.9"/>
    <path d="M9.8 4.6h4.4v3.6a6.8 6.8 0 1 1-4.4 0Z" fill="#e2e8f0" fill-opacity="0.35" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M5.25 15a6.8 6.8 0 0 0 13.5 0Z" fill="${liquid}"/>
    <path d="M5.25 15h13.5" stroke="${shine}" stroke-width="0.9"/>
    <path d="M9.8 4.6h4.4v3.6a6.8 6.8 0 1 1-4.4 0Z" fill="none" stroke="#e2e8f0" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M8 13.2a4.6 4.6 0 0 1 1.9-2.9" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>
    <circle cx="14.4" cy="17.6" r="0.9" fill="${shine}"/>`;

// Diagonal "held weapon" helpers: handle from bottom-left toward top-right.
const line = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const outlined = (d, color, w) => line(d, OUT, w + 1.6) + line(d, color, w);

export const ICON_SVG = {
    coin: `
        <circle cx="12" cy="12.6" r="9.4" fill="#92400e" stroke="${OUT}" stroke-width="1.2"/>
        <circle cx="12" cy="11.6" r="8.8" fill="#facc15" stroke="${OUT}" stroke-width="1.2"/>
        <circle cx="12" cy="11.6" r="6.3" fill="none" stroke="#ca8a04" stroke-width="1.3"/>
        <path d="M12 7.4l1.3 2.7 3 .4-2.2 2 .6 2.9L12 14l-2.7 1.4.6-2.9-2.2-2 3-.4Z" fill="#fef9c3" stroke="#a16207" stroke-width="0.7" stroke-linejoin="round"/>
        <path d="M6.6 8.4a6.6 6.6 0 0 1 3.6-3.1" fill="none" stroke="#fffbeb" stroke-width="1.2" stroke-linecap="round"/>`,
    potion_hp: flask('#ef4444', '#fca5a5'),
    potion_mp: flask('#3b82f6', '#93c5fd'),
    gem: `
        <path d="M7 4h10l4 5-9 11L3 9Z" fill="#22d3ee" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M3 9h18M8.5 9 12 20l3.5-11M7 4l1.5 5L12 4l3.5 5L17 4" fill="none" stroke="#0e7490" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M8.2 5.4 7 8" stroke="#ecfeff" stroke-width="1" stroke-linecap="round"/>`,
    sword: outlined('M20 4 9.6 14.4', '#e2e8f0', 2.6) + line('M19.4 4.6 10.6 13.4', '#ffffff', 0.7)
        + outlined('M6.8 11.8l5.4 5.4', '#ca8a04', 2.2) + outlined('M8.4 15.6 4.8 19.2', '#78350f', 2.4)
        + `<circle cx="4.2" cy="19.8" r="1.7" fill="#facc15" stroke="${OUT}" stroke-width="0.9"/>`,
    dagger: outlined('M18.5 5.5 11.6 12.4', '#e2e8f0', 2.6) + line('M18 6 12.4 11.6', '#ffffff', 0.7)
        + outlined('M8.8 10.6l4.6 4.6', '#94a3b8', 2) + outlined('M10.4 14.6 6.6 18.4', '#3f2a14', 2.4)
        + `<circle cx="6" cy="19" r="1.5" fill="#94a3b8" stroke="${OUT}" stroke-width="0.9"/>`,
    staff: outlined('M4.6 20.4 15.2 9.8', '#92400e', 2.2)
        + `<circle cx="17.2" cy="6.8" r="3.6" fill="#a855f7" stroke="${OUT}" stroke-width="1.3"/>
        <circle cx="16.1" cy="5.7" r="1.1" fill="#f3e8ff"/>
        <path d="M21 2.2v2.6M19.7 3.5h2.6M5.5 4.5v2M4.5 5.5h2" stroke="#e9d5ff" stroke-width="1" stroke-linecap="round"/>`,
    mace: outlined('M4.6 20.4 12.4 12.6', '#78350f', 2.4)
        + `<path d="M15.2 3.4v3M15.2 15.6v-3M9.1 9.5h3M21.3 9.5h-3M10.9 5.2l2.1 2.1M19.5 13.8l-2.1-2.1M19.5 5.2l-2.1 2.1" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M15.2 3.4v3M15.2 15.6v-3M9.1 9.5h3M21.3 9.5h-3M10.9 5.2l2.1 2.1M19.5 13.8l-2.1-2.1M19.5 5.2l-2.1 2.1" stroke="#cbd5e1" stroke-width="1.2" stroke-linecap="round"/>
        <circle cx="15.2" cy="9.5" r="4" fill="#94a3b8" stroke="${OUT}" stroke-width="1.3"/>
        <circle cx="14" cy="8.3" r="1.1" fill="#f1f5f9"/>`,
    scepter: outlined('M5 19 14 10', '#e7e5e4', 2.2)
        + `<circle cx="4.4" cy="19.6" r="1.6" fill="#e7e5e4" stroke="${OUT}" stroke-width="0.9"/>
        <path d="M16.4 3.2a4.4 4.4 0 0 1 4.4 4.4c0 1.5-.7 2.6-1.8 3.3v1.6h-5.2v-1.6a3.9 3.9 0 0 1-1.8-3.3 4.4 4.4 0 0 1 4.4-4.4Z" fill="#f5f5f4" stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="14.9" cy="7.6" r="1.1" fill="#16a34a"/><circle cx="17.9" cy="7.6" r="1.1" fill="#16a34a"/>
        <path d="M15.4 10.6v1.9M17.4 10.6v1.9" stroke="${OUT}" stroke-width="0.7"/>`,
    bow: line('M5.5 3.5C14 3.5 20.5 10 20.5 18.5', OUT, 3.8) + line('M5.5 3.5C14 3.5 20.5 10 20.5 18.5', '#b45309', 2.2)
        + line('M5.5 3.5 20.5 18.5', '#e5e7eb', 0.8)
        + outlined('M3.6 20.4 14 10', '#cbd5e1', 1.3)
        + `<path d="M16.2 7.8 12.4 9l2.6 2.6Z" fill="#e2e8f0" stroke="${OUT}" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M3 18.6l1.6 1.6M4.2 17.4l1.6 1.6" stroke="#ef4444" stroke-width="1.2" stroke-linecap="round"/>`,
    trident: outlined('M12 10.5V22', '#a16207', 2.2)
        + line('M6.8 3.6V8a5.2 5.2 0 0 0 10.4 0V3.6M12 2.4v10', OUT, 3.6)
        + line('M6.8 3.6V8a5.2 5.2 0 0 0 10.4 0V3.6M12 2.4v10', '#22d3ee', 1.8)
        + `<path d="M5.6 4.6 6.8 1.8 8 4.6ZM10.8 3.4 12 .6l1.2 2.8ZM16 4.6l1.2-2.8 1.2 2.8Z" fill="#a5f3fc" stroke="${OUT}" stroke-width="0.7" stroke-linejoin="round"/>`,
    blade_fire: outlined('M20 4 9.6 14.4', '#fb923c', 2.6) + line('M19.4 4.6 10.6 13.4', '#fef08a', 0.8)
        + outlined('M6.8 11.8l5.4 5.4', '#7f1d1d', 2.2) + outlined('M8.4 15.6 4.8 19.2', '#292524', 2.4)
        + `<path d="M17 2.5c1 1.2 1.8 2.3 1.2 3.6M21.5 7c-1.2-1-2.3-1.8-3.6-1.2" stroke="#f97316" stroke-width="1.1" fill="none" stroke-linecap="round"/>
        <circle cx="4.2" cy="19.8" r="1.7" fill="#ef4444" stroke="${OUT}" stroke-width="0.9"/>`,
    shield: `
        <path d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z" fill="#b45309" stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M12 4.4 18.3 6.6v4.9c0 3.7-2.5 6.9-6.3 8.1-3.8-1.2-6.3-4.4-6.3-8.1V6.6Z" fill="none" stroke="#92400e" stroke-width="0.9"/>
        <path d="M12 3v18.2M4.2 10.2h15.6" stroke="#94a3b8" stroke-width="1.8"/>
        <circle cx="12" cy="10.2" r="2.3" fill="#cbd5e1" stroke="${OUT}" stroke-width="1"/>`,
    aegis: `
        <path d="M12 2.6 20 5.4v6.1c0 4.7-3.2 8.6-8 9.9-4.8-1.3-8-5.2-8-9.9V5.4Z" fill="#e2e8f0" stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M12 4.4 18.3 6.6v4.9c0 3.7-2.5 6.9-6.3 8.1-3.8-1.2-6.3-4.4-6.3-8.1V6.6Z" fill="none" stroke="#ca8a04" stroke-width="1.1"/>
        <circle cx="12" cy="10.8" r="2.6" fill="#facc15" stroke="#a16207" stroke-width="0.8"/>
        <path d="M12 5.8v1.6M12 14.2v1.6M7 10.8h1.6M15.4 10.8H17M8.5 7.3l1.1 1.1M14.4 13.2l1.1 1.1M15.5 7.3l-1.1 1.1M9.6 13.2l-1.1 1.1" stroke="#ca8a04" stroke-width="1" stroke-linecap="round"/>`,
    armor: `
        <path d="M8 3 3.6 5.6 5.4 10.4l2-.8V20.4h9.2V9.6l2 .8 1.8-4.8L16 3c-.7 1.6-2.2 2.6-4 2.6S8.7 4.6 8 3Z" fill="#94a3b8" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M12 5.6v14.8M7.4 13h9.2M7.4 16.6h9.2" stroke="#475569" stroke-width="0.9"/>
        <path d="M9 6.8c-.4 1.8-.4 3.6 0 5.2" stroke="#e2e8f0" stroke-width="1" fill="none" stroke-linecap="round"/>`,
    cloak: `
        <path d="M12 2.8c-2.1 0-3.2 1.3-3.7 2.7L4.4 20.6c2.5 1 5 1.3 7.6 1.3s5.1-.3 7.6-1.3L15.7 5.5C15.2 4.1 14.1 2.8 12 2.8Z" fill="#15803d" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M12 7.5v13.8M9.4 8.6l-2.6 11.6M14.6 8.6l2.6 11.6" stroke="#14532d" stroke-width="0.9"/>
        <circle cx="12" cy="6.6" r="1.6" fill="#facc15" stroke="${OUT}" stroke-width="0.8"/>`,
    ring: `
        <circle cx="12" cy="14.2" r="6.4" fill="none" stroke="${OUT}" stroke-width="4"/>
        <circle cx="12" cy="14.2" r="6.4" fill="none" stroke="#facc15" stroke-width="2.2"/>
        <path d="M8.2 10.2a5 5 0 0 1 2-1.6" stroke="#fef9c3" stroke-width="0.9" fill="none" stroke-linecap="round"/>
        <path d="M12 2.2 15.2 5.6 12 9 8.8 5.6Z" fill="#a855f7" stroke="${OUT}" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="M10.6 4.6 12 3.2" stroke="#f3e8ff" stroke-width="0.8" stroke-linecap="round"/>`,
    trap: `
        <ellipse cx="12" cy="16.4" rx="9" ry="3.2" fill="#334155" stroke="${OUT}" stroke-width="1.2"/>
        <path d="M3.6 15.6 5.2 9.4l1.6 3.2 1.5-4.4 1.6 4.4L12 7.4l2.1 5.2 1.6-4.4 1.5 4.4 1.6-3.2 1.6 6.2" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M3.6 15.6 5.2 9.4l1.6 3.2 1.5-4.4 1.6 4.4L12 7.4l2.1 5.2 1.6-4.4 1.5 4.4 1.6-3.2 1.6 6.2" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-linejoin="round"/>
        <circle cx="12" cy="16.6" r="1.8" fill="#64748b" stroke="${OUT}" stroke-width="0.8"/>`
};

// Emoji glyph (variation selector stripped) -> icon key.
const GLYPH_TO_ICON = {
    '🪙': 'coin', '💰': 'coin',
    '🍎': 'potion_hp', '🧪': 'potion_mp', '💎': 'gem',
    '🗡': 'sword', '🔪': 'dagger', '🪄': 'staff', '🔨': 'mace', '🦴': 'scepter', '🏹': 'bow', '🔱': 'trident',
    '🛡': 'shield', '🔰': 'aegis', '👕': 'armor', '🧥': 'cloak', '💍': 'ring', '🪤': 'trap'
};

/** Returns the icon key for an emoji glyph, or null when the glyph has no SVG replacement. */
export function iconKeyFor(glyph) {
    if (!glyph || typeof glyph !== 'string') return null;
    return GLYPH_TO_ICON[glyph.replace(/️/g, '')] || null;
}

/** Item icon key: unique Cinderheart uses the fire blade instead of a plain flame. */
export function itemIconKey(item) {
    if (!item) return null;
    if (item.uniqueId === 'cinderheart') return 'blade_fire';
    return iconKeyFor(item.icon);
}

export function iconSvgDocument(key, px = 48) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 24 24">${ICON_SVG[key]}</svg>`;
}

/**
 * Rasterizes each SVG icon once into an offscreen canvas and caches it, so the render loop only
 * does drawImage. get() returns null until the image has decoded; callers fall back to the emoji.
 */
export class IconSpriteCache {
    constructor(px = 48) {
        this.px = px;
        this.cache = new Map();
        this.pending = new Set();
        Object.keys(ICON_SVG).forEach(k => this.load(k));
    }

    load(key) {
        if (this.cache.has(key) || this.pending.has(key) || !ICON_SVG[key] || typeof Image === 'undefined') return;
        this.pending.add(key);
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = c.height = this.px;
            c.getContext('2d').drawImage(img, 0, 0, this.px, this.px);
            this.cache.set(key, c);
            this.pending.delete(key);
        };
        img.onerror = () => { this.pending.delete(key); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvgDocument(key, this.px));
    }

    get(key) {
        if (!key) return null;
        const c = this.cache.get(key);
        if (!c) this.load(key);
        return c || null;
    }
}
