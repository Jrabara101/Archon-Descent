// ============================================================================
// --- A* PATHFINDING ALGORITHM ---
// ============================================================================

const DIRS = [1, 0, -1, 0, 0, 1, 0, -1];
const DEFAULT_MAX_NODES = 1500;
const INF = 0x3fffffff;

export class AStar {
    // isBlocked(x, y), when given, rules out extra tiles along the way (never the end tile).
    // maxExpanded caps how many nodes are popped so unreachable targets never stall a frame.
    static findPath(map, width, height, start, end, avoidEnemies = [], isBlocked = null, maxExpanded = DEFAULT_MAX_NODES) {
        if (start.x === end.x && start.y === end.y) return [];
        if (start.x < 0 || start.x >= width || start.y < 0 || start.y >= height) return [];
        if (end.x < 0 || end.x >= width || end.y < 0 || end.y >= height) return [];
        const endTile = map[end.y][end.x];
        if (endTile === 0 || endTile === 4 || endTile === 9 || endTile === 10) return [];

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
        for (let d = 0; d < 8; d += 2) {
            const nx = end.x + DIRS[d], ny = end.y + DIRS[d + 1];
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const nIdx = ny * width + nx;
            if (nIdx === startIdx) { canReachEnd = true; break; }
            const t = map[ny][nx];
            if (t === 0 || t === 4 || t === 9 || t === 10) continue;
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

        gScore[startIdx] = 0;
        push(startIdx, Math.abs(start.x - end.x) + Math.abs(start.y - end.y));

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
            const nextG = gScore[current] + 1;

            for (let d = 0; d < 8; d += 2) {
                const nx = cx + DIRS[d];
                const ny = cy + DIRS[d + 1];
                if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
                const nIdx = ny * width + nx;
                if (closed[nIdx]) continue;
                const tile = map[ny][nx];
                if (tile === 0 || tile === 4 || tile === 9 || tile === 10) continue; // Wall, Destructible, Secret, Class-Locked
                if (nIdx !== endIdx) {
                    if (avoidMask && avoidMask[nIdx]) continue;
                    if (isBlocked && isBlocked(nx, ny)) continue;
                }
                if (nextG < gScore[nIdx]) {
                    gScore[nIdx] = nextG;
                    parent[nIdx] = current;
                    push(nIdx, nextG + Math.abs(nx - end.x) + Math.abs(ny - end.y));
                }
            }
        }
        return [];
    }

    static heuristic(a, b) {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }
}
