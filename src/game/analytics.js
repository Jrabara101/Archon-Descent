// ============================================================================
// --- COOKIELESS, ZERO-SCRIPT ANALYTICS BEACON (GOATCOUNTER) ---
// ============================================================================
// Sends strictly 4 anonymous counters (page_view, run_start, run_end, depth)
// only when a valid GoatCounter site slug is configured, analytics is enabled
// in Settings, the game is online on a public http(s) host, and NOT running
// inside the native Capacitor Android app.

import { getEffectiveSiteConfig } from './siteConfig.js';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/i;

export function depthBucket(depth, mode = 'normal') {
    const prefix = mode === 'endless' ? 'W' : 'B';
    const n = Math.max(1, Math.floor(Number(depth) || 1));
    if (n <= 5) return `${prefix}01-05`;
    if (n <= 10) return `${prefix}06-10`;
    if (n <= 15) return `${prefix}11-15`;
    if (n <= 20) return `${prefix}16-20`;
    return `${prefix}21+`;
}

export function isLocalHost(hostname) {
    const h = String(hostname || '').trim().toLowerCase();
    if (!h) return true;
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.local');
}

export function isValidGoatCounterSite(site) {
    return typeof site === 'string' && SLUG_RE.test(site.trim());
}

export function shouldSendAnalytics({ site, enabled, hostname, protocol, online, isNative } = {}) {
    if (!isValidGoatCounterSite(site)) return false;
    if (enabled === false) return false;
    if (isNative === true) return false;
    if (online === false) return false;
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    if (isLocalHost(hostname)) return false;
    return true;
}

export function buildGoatCounterUrl(site, { path, title = '', isEvent = false }) {
    const slug = String(site).trim().toLowerCase();
    const params = `p=${encodeURIComponent(path)}&t=${encodeURIComponent(title)}${isEvent ? '&e=true' : ''}`;
    return `https://${slug}.goatcounter.com/count?${params}`;
}

function readBrowserEnv() {
    if (typeof window === 'undefined' || !window.location) {
        return { hostname: '', protocol: '', online: false, isNative: false };
    }
    const isNative = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    return {
        hostname: window.location.hostname || '',
        protocol: window.location.protocol || '',
        online,
        isNative,
    };
}

export function sendAnalyticsPing(payload, { settings = null, cfg = null, env = null, fetchImpl = null } = {}) {
    const config = cfg || getEffectiveSiteConfig();
    const runtime = env || readBrowserEnv();
    const enabled = !settings || settings.analytics !== false;
    const site = config ? config.goatcounterSite : '';
    if (!shouldSendAnalytics({ site, enabled, ...runtime })) return false;

    const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!doFetch) return false;

    const url = buildGoatCounterUrl(site, payload);
    try {
        const res = doFetch(url, { method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' });
        if (res && typeof res.catch === 'function') res.catch(() => {});
        return true;
    } catch {
        return false;
    }
}

export function trackPageView(routeName, settings = null, opts = {}) {
    const clean = String(routeName || 'title').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'title';
    return sendAnalyticsPing({ path: `/${clean}`, title: clean, isEvent: false }, { settings, ...opts });
}

export function trackRunStart({ mode = 'normal', classType = 'warrior' } = {}, settings = null, opts = {}) {
    const m = String(mode || 'normal').toLowerCase();
    const c = String(classType || 'warrior').toLowerCase();
    return sendAnalyticsPing(
        { path: `event/run-start/${m}/${c}`, title: `Run start: ${m} (${c})`, isEvent: true },
        { settings, ...opts }
    );
}

export function trackRunEnd({ mode = 'normal', classType = 'warrior', outcome = 'death' } = {}, settings = null, opts = {}) {
    const m = String(mode || 'normal').toLowerCase();
    const c = String(classType || 'warrior').toLowerCase();
    const o = String(outcome || 'death').toLowerCase();
    return sendAnalyticsPing(
        { path: `event/run-end/${m}/${c}/${o}`, title: `Run end: ${m} (${c}, ${o})`, isEvent: true },
        { settings, ...opts }
    );
}

export function trackDepthReached({ mode = 'normal', depth = 1 } = {}, settings = null, opts = {}) {
    const m = String(mode || 'normal').toLowerCase();
    const bucket = depthBucket(depth, m);
    return sendAnalyticsPing(
        { path: `event/depth/${m}/${bucket}`, title: `Depth: ${m} ${bucket}`, isEvent: true },
        { settings, ...opts }
    );
}
