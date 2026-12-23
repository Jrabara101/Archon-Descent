// ============================================================================
// --- A* PATHFINDING ALGORITHM ---
// ============================================================================

const DIRS_4 = [1, 0, -1, 0, 0, 1, 0, -1];
const DIRS_8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];
const DEFAULT_MAX_NODES = 1500;
const INF = 0x3fffffff;

export class AStar {
    // isBlocked(x, y), when given, rules out extra tiles along the way (never the end tile).
    // maxExpanded caps how many nodes are popped so unreachable targets never stall a frame.
    // options: { allowDiagonal?: boolean, isCornerSolid?: (x, y) => boolean,
    //            tileCost?: (x, y) => number }  tileCost = extra cost, in tiles, to step onto (x, y);
    //            never applied to the end tile. Only adds cost, so the heuristic stays admissible.
    static findPath(map, width, height, start, end, avoidEnemies = [], isBlocked = null, maxExpanded = DEFAULT_MAX_NODES, options = null) {
        // A costed search can spend its node budget detouring; if it finds nothing, fall back to
        // the plain search so an actor never freezes just because hazards are in the way.
        if (options && typeof options.tileCost === 'function') {
            const costed = AStar.search(map, width, height, start, end, avoidEnemies, isBlocked, maxExpanded, options);
            if (costed.length > 0) return costed;
            return AStar.search(map, width, height, start, end, avoidEnemies, isBlocked, maxExpanded, { ...options, tileCost: null });
        }
        return AStar.search(map, width, height, start, end, avoidEnemies, isBlocked, maxExpanded, options);
    }

    static search(map, width, height, start, end, avoidEnemies, isBlocked, maxExpanded, options) {
        if (start.x === end.x && start.y === end.y) return [];
        if (start.x < 0 || start.x >= width || start.y < 0 || start.y >= height) return [];
        if (end.x < 0 || end.x >= width || end.y < 0 || end.y >= height) return [];
        const endTile = map[end.y][end.x];
        if (endTile === 0 || endTile === 4 || endTile === 9 || endTile === 10) return [];

        const allowDiagonal = !!(options && options.allowDiagonal);
        const isCornerSolid = options && options.isCornerSolid;
        const tileCost = options && typeof options.tileCost === 'function' ? options.tileCost : null;
        const dirs = allowDiagonal ? DIRS_8 : DIRS_4;
        const stepCard = allowDiagonal ? 10 : 1;
        const stepDiag = 14;

        const cornerSolid = (x, y) => {
            if (x < 0 || x >= width || y < 0 || y >= height) return true;
            const t = map[y][x];
            if (t === 0 || t === 4 || t === 6 || t === 9 || t === 10) return true;
            return !!(isCornerSolid && isCornerSolid(x, y));
        };

        const size = width * height;
        const startIdx = start.y * width + start.x;
        const endIdx = end.y * width + end.x;

        // Pre-index avoided entities into a flat mask (O(1) lookup, never blocks the end tile).
        let avoidMask = null;
        if (avoidEnemies && avoidEnemies.length > 0) {
            avoidMask = new Uint8Array(size);
            for (let i = 0; i < avoidEnemies.length; i++) {
                const e = avoidEnemies[i];
                if (e.x === end.x && e.y === end.y) continue;
                if (e.x >= 0 && e.x < width && e.y >= 0 && e.y < height) {
                    avoidMask[e.y * width + e.x] = 1;
                }
            }
        }

        // Fast reject: if every neighbor of end is unwalkable/blocked/avoided (and not start),
        // no path can enter end.
        let canReachEnd = false;
        for (let d = 0; d < dirs.length; d += 2) {
            const dx = dirs[d], dy = dirs[d + 1];
            const nx = end.x + dx, ny = end.y + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (dx !== 0 && dy !== 0 && cornerSolid(end.x + dx, end.y) && cornerSolid(end.x, end.y + dy)) continue;
            const nIdx = ny * width + nx;
            if (nIdx === startIdx) { canReachEnd = true; break; }
            const t = map[ny][nx];
            if (t === 0 || t === 4 || t === 9 || t === 10 || t === 11) continue; // chasm: never walked through
            if (avoidMask && avoidMask[nIdx]) continue;
            if (isBlocked && isBlocked(nx, ny)) continue;
            canReachEnd = true;
            break;
        }
        if (!canReachEnd) return [];

        const gScore = new Int32Array(size);
        gScore.fill(INF);
        const parent = new Int32Array(size);
        parent.fill(-1);
        const closed = new Uint8Array(size);

        // Binary min-heap storing (nodeIdx, fScore) in parallel arrays.
        const heapNode = [];
        const heapF = [];
        const push = (node, f) => {
            let i = heapNode.length;
            heapNode.push(node);
            heapF.push(f);
            while (i > 0) {
                const p = (i - 1) >> 1;
                if (heapF[p] <= f) break;
                heapNode[i] = heapNode[p];
                heapF[i] = heapF[p];
                i = p;
            }
            heapNode[i] = node;
            heapF[i] = f;
        };
        const pop = () => {
            const top = heapNode[0];
            const lastNode = heapNode.pop();
            const lastF = heapF.pop();
            const len = heapNode.length;
            if (len > 0) {
                let i = 0;
                while (true) {
                    const l = (i << 1) + 1;
                    const r = l + 1;
                    let smallest = i;
                    let smallestF = lastF;
                    if (l < len && heapF[l] < smallestF) { smallest = l; smallestF = heapF[l]; }
                    if (r < len && heapF[r] < smallestF) { smallest = r; }
                    if (smallest === i) break;
                    heapNode[i] = heapNode[smallest];
                    heapF[i] = heapF[smallest];
                    i = smallest;
                }
                heapNode[i] = lastNode;
                heapF[i] = lastF;
            }
            return top;
        };

        const heur = (x, y) => {
            const adx = Math.abs(x - end.x), ady = Math.abs(y - end.y);
            return allowDiagonal ? (10 * (adx + ady) - 6 * (adx < ady ? adx : ady)) : (adx + ady);
        };

        gScore[startIdx] = 0;
        push(startIdx, heur(start.x, start.y));

        let expanded = 0;
        while (heapNode.length > 0) {
            const current = pop();
            if (closed[current]) continue;
            if (current === endIdx) {
                const path = [];
                let curr = current;
                while (curr !== startIdx && curr !== -1) {
                    path.push({ x: curr % width, y: (curr / width) | 0 });
                    curr = parent[curr];
                }
                return path.reverse();
            }
            closed[current] = 1;
            if (++expanded > maxExpanded) return [];

            const cx = current % width;
            const cy = (current / width) | 0;
            const curG = gScore[current];

            for (let d = 0; d < dirs.length; d += 2) {
                const dx = dirs[d], dy = dirs[d + 1];
                const nx = cx + dx;
                const ny = cy + dy;
                if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
                const nIdx = ny * width + nx;
                if (closed[nIdx]) continue;
                const tile = map[ny][nx];
                if (tile === 0 || tile === 4 || tile === 9 || tile === 10) continue; // Wall, Destructible, Secret, Class-Locked
                if (tile === 11 && nIdx !== endIdx) continue; // Chasm: only ever a deliberate destination
                if (dx !== 0 && dy !== 0 && cornerSolid(cx + dx, cy) && cornerSolid(cx, cy + dy)) continue;
                if (nIdx !== endIdx) {
                    if (avoidMask && avoidMask[nIdx]) continue;
                    if (isBlocked && isBlocked(nx, ny)) continue;
                }
                let nextG = curG + (dx !== 0 && dy !== 0 ? stepDiag : stepCard);
                if (tileCost && nIdx !== endIdx) {
                    const extra = tileCost(nx, ny);
                    if (extra > 0) nextG += Math.round(extra * stepCard);
                }
                if (nextG < gScore[nIdx]) {
                    gScore[nIdx] = nextG;
                    parent[nIdx] = current;
                    push(nIdx, nextG + heur(nx, ny));
                }
            }
        }
        return [];
    }

    static heuristic(a, b) {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }
}
