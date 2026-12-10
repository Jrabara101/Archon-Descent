// ============================================================================
// --- WORDLE-STYLE DAILY CHALLENGE SHARE FORMATTER & CLIPBOARD HELPER ---
// ============================================================================
import { CLASS_INFO } from './data.js';
import { SITE_CONFIG } from './siteConfig.js';

export const DAILY_EPOCH_UTC = Date.UTC(2026, 7, 13); // 2026-08-13 (Daily Challenge launch)

export function dailyNumber(dateKey) {
    if (typeof dateKey !== 'string') return 1;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
    if (!m) return 1;
    const dayUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isFinite(dayUtc)) return 1;
    return Math.max(1, Math.floor((dayUtc - DAILY_EPOCH_UTC) / 86400000) + 1);
}

export function formatShareTime(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '';
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = String(totalSec % 60).padStart(2, '0');
    return `${min}:${sec}`;
}

export function formatDailyShare({
    dateKey = '',
    classType = 'warrior',
    lvl = null,
    depth = 1,
    timeMs = 0,
    killer = '',
    url = SITE_CONFIG.playUrl,
} = {}) {
    const edition = dailyNumber(dateKey);
    const dateSuffix = typeof dateKey === 'string' && dateKey.trim() ? ` (${dateKey.trim()})` : '';
    const rawCls = String(classType || 'warrior');
    const clsName = (CLASS_INFO[rawCls] && CLASS_INFO[rawCls].name)
        || (rawCls.charAt(0).toUpperCase() + rawCls.slice(1));
    const lvlNum = Number(lvl);
    const heroPart = Number.isFinite(lvlNum) && lvlNum > 0 ? `⚔️ ${clsName} Lv${Math.floor(lvlNum)}` : `⚔️ ${clsName}`;
    const depthNum = Math.max(1, Math.floor(Number(depth) || 1));
    const depthPart = `B${String(depthNum).padStart(2, '0')}`;

    const parts = [heroPart, depthPart];
    const cleanKiller = typeof killer === 'string' ? killer.trim() : '';
    if (cleanKiller) parts.push(`💀 ${cleanKiller}`);
    const cleanTime = formatShareTime(timeMs);
    if (cleanTime) parts.push(`🕒 ${cleanTime}`);

    const lines = [
        `Archon's Descent Daily #${edition}${dateSuffix}`,
        parts.join(' · '),
    ];
    if (typeof url === 'string' && url.trim()) lines.push(url.trim());
    return lines.join('\n');
}

export async function copyShareText(
    text,
    {
        navigatorObj = typeof navigator !== 'undefined' ? navigator : null,
        documentObj = typeof document !== 'undefined' ? document : null,
    } = {}
) {
    const str = String(text ?? '');
    if (navigatorObj && navigatorObj.clipboard && typeof navigatorObj.clipboard.writeText === 'function') {
        try {
            await navigatorObj.clipboard.writeText(str);
            return true;
        } catch {
            // Fall through to legacy textarea copy fallback
        }
    }
    if (documentObj && documentObj.body && typeof documentObj.createElement === 'function' && typeof documentObj.execCommand === 'function') {
        let ta = null;
        try {
            ta = documentObj.createElement('textarea');
            ta.value = str;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            ta.style.pointerEvents = 'none';
            documentObj.body.appendChild(ta);
            ta.select();
            return !!documentObj.execCommand('copy');
        } catch {
            return false;
        } finally {
            if (ta) {
                try {
                    if (typeof ta.remove === 'function') ta.remove();
                    else if (documentObj.body.removeChild) documentObj.body.removeChild(ta);
                } catch {}
            }
        }
    }
    return false;
}
