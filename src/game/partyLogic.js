// ============================================================================
// --- PURE PARTY CONTROL, ROAM FRONTIER & SMART INCIDENT ALERT LOGIC ---
// Side-effect-free helpers for Leader cycling, Search frontier selection,
// and Option 1 anti-spam incident alert prioritization.
// ============================================================================

export const PARTY_MODES = Object.freeze({ FOLLOW: 'follow', SEARCH: 'search' });
export const CRIT_HP_RATIO = 0.35;
export const CRIT_RESET_RATIO = 0.50;
export const FOLLOW_WARP_DIST = 12;
export const DANGER_PRIORITY_MIN = 75;

const POI_PRIORITY = Object.freeze({
    stairs: 45,
    captive: 44,
    shrine: 42,
    chest: 40,
});

// Tiles an AI Search roamer may step through (never walls, crates, locked doors,
// secret/class walls, chasms, vertical shaft ladders, or currents).
const ROAMER_PASSABLE = new Set([1, 3, 5, 7, 8, 12, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27]);

export function isRoamerPassableTile(tile) {
    return ROAMER_PASSABLE.has(tile);
}

// Cycles 'hero' -> standingCids[0] -> ... -> standingCids[n-1] -> 'hero'.
export function nextLeaderId(currentId, standingCids = []) {
    const order = ['hero', ...(Array.isArray(standingCids) ? standingCids.filter(Boolean) : [])];
    if (order.length <= 1) return 'hero';
    const idx = order.indexOf(currentId);
    if (idx === -1) return 'hero';
    return order[(idx + 1) % order.length];
}

export function alertPriority({ memberId = 'hero', kind = 'poi', poiKind = 'chest' } = {}) {
    const isHero = memberId === 'hero';
    if (kind === 'critical') return isHero ? 110 : 100;
    if (kind === 'attacked') return isHero ? 90 : 80;
    if (kind === 'hazard') return isHero ? 85 : 75;
    if (kind === 'poi') return POI_PRIORITY[poiKind] ?? 40;
    return 0;
}

export function createAlertMemory() {
    return {
        inCombat: false,
        calmTurns: 0,
        critAlerted: false,
        lastHazardTurn: -99,
    };
}

// Evaluates Option 1 smart anti-spam rules without mutating memory or alertedPois.
export function shouldQueueIncident(memory, { kind, hp = 1, maxHp = 1, turnNo = 0, poiKey = null, alertedPois = null } = {}) {
    const prev = { ...createAlertMemory(), ...(memory || {}) };
    const ratio = maxHp > 0 ? hp / maxHp : 1;
    const isCritical = ratio <= CRIT_HP_RATIO && hp > 0;

    if (kind === 'poi') {
        if (!poiKey || (alertedPois && alertedPois.has(poiKey))) {
            return { allow: false, effectiveKind: 'poi', nextMemory: prev };
        }
        return { allow: true, effectiveKind: 'poi', nextMemory: prev };
    }

    if (kind === 'critical') {
        if (prev.critAlerted) return { allow: false, effectiveKind: 'critical', nextMemory: prev };
        return {
            allow: true,
            effectiveKind: 'critical',
            nextMemory: { ...prev, inCombat: true, calmTurns: 0, critAlerted: true },
        };
    }

    if (kind === 'attacked') {
        if (isCritical && !prev.critAlerted) {
            return {
                allow: true,
                effectiveKind: 'critical',
                nextMemory: { ...prev, inCombat: true, calmTurns: 0, critAlerted: true },
            };
        }
        if (prev.inCombat) {
            return { allow: false, effectiveKind: 'attacked', nextMemory: { ...prev, calmTurns: 0 } };
        }
        return {
            allow: true,
            effectiveKind: 'attacked',
            nextMemory: { ...prev, inCombat: true, calmTurns: 0 },
        };
    }

    if (kind === 'hazard') {
        if (isCritical && !prev.critAlerted) {
            return {
                allow: true,
                effectiveKind: 'critical',
                nextMemory: { ...prev, critAlerted: true, lastHazardTurn: turnNo },
            };
        }
        if (turnNo - prev.lastHazardTurn < 2) {
            return { allow: false, effectiveKind: 'hazard', nextMemory: prev };
        }
        return {
            allow: true,
            effectiveKind: 'hazard',
            nextMemory: { ...prev, lastHazardTurn: turnNo },
        };
    }

    return { allow: false, effectiveKind: kind, nextMemory: prev };
}

export function tickAlertMemory(memory, { enemyNearby = false, hp = 1, maxHp = 1 } = {}) {
    const next = { ...createAlertMemory(), ...(memory || {}) };
    const ratio = maxHp > 0 ? hp / maxHp : 1;
    if (ratio > CRIT_RESET_RATIO) next.critAlerted = false;
    if (enemyNearby) {
        next.calmTurns = 0;
    } else if (next.inCombat) {
        next.calmTurns += 1;
        if (next.calmTurns >= 2) {
            next.inCombat = false;
            next.calmTurns = 0;
        }
    }
    return next;
}

// Keeps the highest-priority alert per memberId and sorts descending by priority.
export function dedupeAndSortAlerts(queue = []) {
    const bestByMember = new Map();
    for (const item of queue) {
        if (!item || !item.memberId) continue;
        const existing = bestByMember.get(item.memberId);
        if (!existing || (item.priority || 0) > (existing.priority || 0)) {
            bestByMember.set(item.memberId, item);
        }
    }
    return [...bestByMember.values()].sort((a, b) => (b.priority || 0) - (a.priority || 0));
}

// On Keep leading (dismiss), preserve remaining danger alerts (>= 75) and drop unshown POIs.
export function filterQueueOnDismiss(queue = []) {
    return (queue || []).filter(item => item && (item.priority || 0) >= DANGER_PRIORITY_MIN);
}

const BFS_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

// BFS over roamer-passable tiles to find the nearest reachable unexplored tile (fog === 0),
// preferring targets > 5 Chebyshev tiles away from other roamers' claimed targets.
export function pickRoamTarget(actor, { map, fog, mapWidth, mapHeight, claimedTargets = [] } = {}) {
    if (!actor || !map || !fog || !mapWidth || !mapHeight) return null;
    const sx = Math.max(0, Math.min(mapWidth - 1, actor.x));
    const sy = Math.max(0, Math.min(mapHeight - 1, actor.y));
    const visited = new Uint8Array(mapWidth * mapHeight);
    const qx = [sx];
    const qy = [sy];
    visited[sy * mapWidth + sx] = 1;

    const claims = (claimedTargets || []).filter(Boolean);
    const isNearClaim = (x, y) => claims.some(c => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) <= 5);
    let fallback = null;

    for (let head = 0; head < qx.length; head++) {
        const cx = qx[head];
        const cy = qy[head];
        for (let d = 0; d < BFS_DIRS.length; d++) {
            const nx = cx + BFS_DIRS[d][0];
            const ny = cy + BFS_DIRS[d][1];
            if (nx < 0 || nx >= mapWidth || ny < 0 || ny >= mapHeight) continue;
            const idx = ny * mapWidth + nx;
            if (visited[idx]) continue;
            if (!isRoamerPassableTile(map[ny]?.[nx])) continue;
            // Avoid squeezing diagonally between two impassable walls
            if (BFS_DIRS[d][0] !== 0 && BFS_DIRS[d][1] !== 0) {
                if (!isRoamerPassableTile(map[cy]?.[nx]) && !isRoamerPassableTile(map[ny]?.[cx])) continue;
            }
            visited[idx] = 1;
            if (fog[ny]?.[nx] === 0) {
                if (!isNearClaim(nx, ny)) return { x: nx, y: ny };
                if (!fallback) fallback = { x: nx, y: ny };
            }
            qx.push(nx);
            qy.push(ny);
        }
    }
    return fallback;
}
