import { itemIconKey } from './iconArt.js';
import { TILE, spikePhase, terrainPhase } from './terrain.js';
import { COMPANION_DB, isEvolved } from './companionData.js';
import { computeViewTiles, computeCameraTarget, clampFreeCamera, zoomAnchoredCamera } from './cameraZoom.js';



// One glyph per rift-pad pair, so pairs read by shape as well as colour.
function drawRiftShape(ctx, shape, cx, cy, r) {
    ctx.beginPath();
    const poly = (n, rot = -Math.PI / 2, rr = r) => { for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n; i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); };
    switch (shape) {
        case 'diamond': poly(4); break;
        case 'triangle': poly(3); break;
        case 'square': poly(4, Math.PI / 4); break;
        case 'hex': poly(6); break;
        case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); break;
        case 'cross': ctx.rect(cx - r, cy - r * 0.3, r * 2, r * 0.6); ctx.rect(cx - r * 0.3, cy - r, r * 0.6, r * 2); break;
        case 'plus': ctx.rect(cx - r * 0.8, cy - r * 0.18, r * 1.6, r * 0.36); ctx.rect(cx - r * 0.18, cy - r * 0.8, r * 0.36, r * 1.6); break;
        case 'bar': ctx.rect(cx - r, cy - r * 0.3, r * 2, r * 0.6); break;
        case 'ring': ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2, true); break;
        case 'chevron': ctx.moveTo(cx - r, cy - r * 0.6); ctx.lineTo(cx, cy + r * 0.4); ctx.lineTo(cx + r, cy - r * 0.6); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); break;
        case 'moon': ctx.arc(cx, cy, r, Math.PI * 0.3, Math.PI * 1.7); ctx.arc(cx + r * 0.45, cy, r * 0.75, Math.PI * 1.6, Math.PI * 0.4, true); ctx.closePath(); break;
        default: ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    ctx.fill('evenodd');
}

export const renderMethods = {
    // [old] 
    render(dt = 1000 / 60) {
        if (!this.player) return;
        const step60 = dt / (1000 / 60);
        this.ctx.save(); this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        let shakeX = 0, shakeY = 0;
        if (this.cameraShake.duration > 0) {
            shakeX = (Math.random()-0.5)*this.cameraShake.intensity;
            shakeY = (Math.random()-0.5)*this.cameraShake.intensity;
            this.cameraShake.duration -= dt;
        }
        const targetZoom = this.targetZoom || 1;
        const prevZoom = this.zoom === undefined ? targetZoom : this.zoom;
        if ((this.calmMotion && this.calmMotion()) || Math.abs(targetZoom - prevZoom) < 0.001 || (step60 === 0 && this.paused)) {
            this.zoom = targetZoom;
        } else if (step60 > 0) {
            const zoomLerp = 1 - Math.pow(1 - 0.22, step60);
            this.zoom = prevZoom + (targetZoom - prevZoom) * zoomLerp;
        }
        const zoom = this.zoom || 1;
        const prevView = computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, prevZoom);
        const view = computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, zoom);
        this.viewWidth = view.viewWidth;
        this.viewHeight = view.viewHeight;
        const zoomingNow = Math.abs(zoom - prevZoom) > 1e-4;
        const focusActor = (this.getActiveLeader && this.getActiveLeader()) || this.player;
        if (this.cameraFocused !== false) {
            const { camX: targetCamX, camY: targetCamY } = computeCameraTarget(
                focusActor.visualX, focusActor.visualY, this.viewWidth, this.viewHeight
            );
            const camLerp = 1 - Math.pow(1 - 0.15, step60);
            const snapCam = this.camX === null || this._snapCameraNextFrame || zoomingNow || (this.calmMotion && this.calmMotion()) || (step60 === 0 && this.paused);
            this.camX = snapCam ? targetCamX : this.camX + (targetCamX - this.camX) * camLerp;
            this.camY = snapCam ? targetCamY : this.camY + (targetCamY - this.camY) * camLerp;
        } else {
            if (this.freeCamX === null || this.freeCamY === null) {
                const seed = (this.camX !== null && this.camY !== null)
                    ? { camX: this.camX, camY: this.camY }
                    : computeCameraTarget(focusActor.visualX, focusActor.visualY, prevView.viewWidth, prevView.viewHeight);
                this.freeCamX = seed.camX;
                this.freeCamY = seed.camY;
            }
            const nextFree = zoomingNow
                ? zoomAnchoredCamera(
                    this.freeCamX, this.freeCamY,
                    prevView.viewWidth, prevView.viewHeight,
                    this.viewWidth, this.viewHeight,
                    this.mapWidth, this.mapHeight
                )
                : clampFreeCamera(
                    this.freeCamX, this.freeCamY,
                    this.viewWidth, this.viewHeight,
                    this.mapWidth, this.mapHeight
                );
            this.freeCamX = nextFree.camX;
            this.freeCamY = nextFree.camY;
            this.camX = this.freeCamX;
            this.camY = this.freeCamY;
        }
        this._snapCameraNextFrame = false;
        const camX = this.camX, camY = this.camY;
        const ox = -camX * this.tileSize; const oy = -camY * this.tileSize;
        this.ctx.translate(shakeX, shakeY);
        this.ctx.scale(zoom, zoom);
        this.ctx.imageSmoothingEnabled = false;
        this.syncSkillFXCamera(ox, oy, zoom, shakeX, shakeY);
        const startX = Math.max(0, Math.floor(camX)); const endX = Math.min(this.mapWidth, Math.ceil(camX + this.viewWidth));
        const startY = Math.max(0, Math.floor(camY)); const endY = Math.min(this.mapHeight, Math.ceil(camY + this.viewHeight));

        const artFloor = this.currentFloor && this.currentFloor();
        const drawTileHook = artFloor && artFloor.drawTile; // floors with their own tiles and objects (Old Mine Rails)
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                if (this.fog[y][x] === 0) {
                    this.ctx.fillStyle = '#0b0f19'; this.ctx.fillRect(x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    continue;
                }
                const tile = this.map[y][x]; const variant = this.tileVariants[y][x];
                if (drawTileHook && artFloor.drawTile(this, this.ctx, tile, x, y, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, variant)) {
                    // drawn by the floor
                } else if (tile === 1 || tile === 5) { // Floor or Spikes
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*this.tileSize, 0, this.tileSize, this.tileSize, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    if (tile === 5) { // Draw Spikes - up, retracted, or retracted with a rising warning
                        const phase = spikePhase(this.trapStates[`${x},${y}`]);
                        const active = phase === 'up';
                        this.ctx.fillStyle = active ? '#94a3b8' : '#475569';
                        const inset = active ? 12 : 14, size = active ? 8 : 4;
                        this.ctx.fillRect(x*this.tileSize+ox+inset, y*this.tileSize+oy+inset, size, size);
                        if (phase === 'warn') this.drawSpikeWarning(x*this.tileSize+ox, y*this.tileSize+oy);
                    }
                } else if (tile === 0 || tile === 9 || tile === 10) { // Secret and class-locked walls look like ordinary rock
                    this.ctx.drawImage(this.textures.wallCanvas, (variant%3)*this.tileSize, 0, this.tileSize, this.tileSize, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    if (tile === 9 && this.secretWalls.some(w => w.x === x && w.y === y && w.revealed)) { // Lantern Wisp's flare shows the crack
                        const px = x*this.tileSize+ox, py = y*this.tileSize+oy, T = this.tileSize;
                        this.ctx.save();
                        this.ctx.strokeStyle = '#f6c453'; this.ctx.lineWidth = 2; this.ctx.globalAlpha = 0.85;
                        this.ctx.beginPath();
                        this.ctx.moveTo(px + T*0.5, py + T*0.12); this.ctx.lineTo(px + T*0.4, py + T*0.38); this.ctx.lineTo(px + T*0.6, py + T*0.55);
                        this.ctx.lineTo(px + T*0.45, py + T*0.88);
                        this.ctx.stroke();
                        this.ctx.restore();
                    }
                } else if (tile === 3) { // Stairs
                    this.ctx.fillStyle = '#1e293b'; this.ctx.fillRect(x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = '#38bdf8'; this.ctx.strokeRect(x*this.tileSize+ox+4, y*this.tileSize+oy+4, this.tileSize-8, this.tileSize-8);
                    this.ctx.fillStyle = '#38bdf8'; this.ctx.font = '10px "Outfit"'; this.ctx.fillText('DOWN', x*this.tileSize+ox+6, y*this.tileSize+oy+20);
                } else if (tile === 4 && this.drawFloorObject(x, y, ox, oy, variant)) { // Plants and other floor objects
                    // drawn by drawFloorObject
                } else if (tile === 4) { // Destructible Crate or volatile Barrel
                    const isBarrel = this.destructibles.some(d => d.x === x && d.y === y && d.type === 'barrel');
                    this.ctx.drawImage(this.textures.floorCanvas, 0, 0, this.tileSize, this.tileSize, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = isBarrel ? '#7f1d1d' : '#92400e'; this.ctx.fillRect(x*this.tileSize+ox+4, y*this.tileSize+oy+4, this.tileSize-8, this.tileSize-8);
                    this.ctx.strokeStyle = isBarrel ? '#f97316' : '#78350f'; this.ctx.strokeRect(x*this.tileSize+ox+4, y*this.tileSize+oy+4, this.tileSize-8, this.tileSize-8);
                    if (isBarrel) {
                        this.ctx.font = '14px serif'; this.ctx.fillText('💥', x*this.tileSize+ox+8, y*this.tileSize+oy+22);
                    } else {
                        this.ctx.beginPath(); this.ctx.moveTo(x*this.tileSize+ox+4, y*this.tileSize+oy+4); this.ctx.lineTo(x*this.tileSize+ox+this.tileSize-4, y*this.tileSize+oy+this.tileSize-4); this.ctx.stroke();
                    }
                } else if (tile === 6) { // Locked vault door
                    this.ctx.drawImage(this.textures.wallCanvas, (variant%3)*this.tileSize, 0, this.tileSize, this.tileSize, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = '#eab308'; this.ctx.fillRect(x*this.tileSize+ox+13, y*this.tileSize+oy+10, 6, 12);
                    this.ctx.strokeStyle = '#eab308'; this.ctx.lineWidth = 2;
                    this.ctx.beginPath(); this.ctx.arc(x*this.tileSize+ox+16, y*this.tileSize+oy+8, 5, Math.PI, 0); this.ctx.stroke();
                    this.ctx.lineWidth = 1;
                } else if (tile === 7) { // Lava pool - deals damage while crossing
                    const pulse = 0.55 + Math.sin(Date.now()*0.004 + x*3+y*2)*0.15;
                    this.ctx.fillStyle = `rgba(249, 115, 22, ${pulse})`;
                    this.ctx.fillRect(x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = '#7c2d12';
                    this.ctx.fillRect(x*this.tileSize+ox+5, y*this.tileSize+oy+5, this.tileSize-10, this.tileSize-10);
                } else if (tile === 8) { // Web - chills movement
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*this.tileSize, 0, this.tileSize, this.tileSize, x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)'; this.ctx.lineWidth = 1;
                    this.ctx.beginPath();
                    this.ctx.moveTo(x*this.tileSize+ox, y*this.tileSize+oy); this.ctx.lineTo(x*this.tileSize+ox+this.tileSize, y*this.tileSize+oy+this.tileSize);
                    this.ctx.moveTo(x*this.tileSize+ox+this.tileSize, y*this.tileSize+oy); this.ctx.lineTo(x*this.tileSize+ox, y*this.tileSize+oy+this.tileSize);
                    this.ctx.stroke();
                } else if (tile === 15) { // Drowned Depths current: chevrons drift downstream
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy;
                    const cur = this.currents && this.currents[`${x},${y}`];
                    this.ctx.fillStyle = '#0b4b4f'; this.ctx.fillRect(px, py, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = `rgba(45, 212, 191, ${0.18 + Math.sin(Date.now()*0.004 + x + y)*0.06})`;
                    this.ctx.fillRect(px, py, this.tileSize, this.tileSize);
                    if (cur) {
                        const phase = ((Date.now() * 0.03) % this.tileSize);
                        this.ctx.save();
                        this.ctx.beginPath(); this.ctx.rect(px, py, this.tileSize, this.tileSize); this.ctx.clip();
                        this.ctx.translate(px + this.tileSize/2, py + this.tileSize/2);
                        this.ctx.rotate(Math.atan2(cur.dy, cur.dx));
                        this.ctx.strokeStyle = 'rgba(153, 246, 228, 0.55)'; this.ctx.lineWidth = 2;
                        for (let k = -1; k <= 1; k++) {
                            const cx = -this.tileSize/2 + phase + k * (this.tileSize/2);
                            this.ctx.beginPath(); this.ctx.moveTo(cx - 4, -5); this.ctx.lineTo(cx + 1, 0); this.ctx.lineTo(cx - 4, 5); this.ctx.stroke();
                        }
                        this.ctx.restore();
                        this.ctx.lineWidth = 1;
                    }
                } else if (tile >= TILE.ICE && tile <= TILE.FLESH) { // Stage 3 terrain
                    this.drawNewTerrain(tile, x, y, x*this.tileSize+ox, y*this.tileSize+oy, variant);
                } else if (tile === 11) { // Chasm - a one-way drop to the next floor
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy;
                    this.ctx.fillStyle = '#020309'; this.ctx.fillRect(px, py, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)'; this.ctx.strokeRect(px+3, py+3, this.tileSize-6, this.tileSize-6);
                } else if (tile === 16) { // Cracked bridge: hairline cracks, more of them once it has been crossed
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy, T = this.tileSize;
                    const left = this.floorState && this.floorState.cracks ? this.floorState.cracks[`${x},${y}`] : 2;
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*T, 0, T, T, px, py, T, T);
                    this.ctx.save();
                    this.ctx.strokeStyle = 'rgba(15, 10, 8, 0.85)'; this.ctx.lineWidth = 1.5;
                    this.ctx.beginPath();
                    this.ctx.moveTo(px + T*0.15, py + T*0.3); this.ctx.lineTo(px + T*0.45, py + T*0.45); this.ctx.lineTo(px + T*0.55, py + T*0.8);
                    this.ctx.moveTo(px + T*0.45, py + T*0.45); this.ctx.lineTo(px + T*0.85, py + T*0.35);
                    if (left !== undefined && left < 2) {
                        this.ctx.moveTo(px + T*0.2, py + T*0.85); this.ctx.lineTo(px + T*0.5, py + T*0.62); this.ctx.lineTo(px + T*0.9, py + T*0.75);
                        this.ctx.moveTo(px + T*0.6, py + T*0.1); this.ctx.lineTo(px + T*0.55, py + T*0.42);
                    }
                    this.ctx.stroke();
                    this.ctx.restore();
                } else if (tile === 17) { // Rift pad: a ring in its pair's colour with the pair's shape inside
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy, T = this.tileSize;
                    const pad = this.floorState && this.floorState.pads ? this.floorState.pads[`${x},${y}`] : null;
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*T, 0, T, T, px, py, T, T);
                    const color = pad ? pad.color : '#94a3b8';
                    const warn = pad && pad.pair === this.floorState.unstable && this.floorState.reshuffleIn <= 2;
                    const still = this.settings && this.settings.reduceMotion;
                    this.ctx.save();
                    this.ctx.globalAlpha = warn && !still ? 0.5 + 0.5 * Math.abs(Math.sin(Date.now() * 0.01)) : 1;
                    this.ctx.strokeStyle = color; this.ctx.lineWidth = warn ? 3 : 2;
                    this.ctx.setLineDash(warn ? [3, 3] : []);
                    this.ctx.beginPath(); this.ctx.arc(px + T/2, py + T/2, T * 0.42, 0, Math.PI * 2); this.ctx.stroke();
                    this.ctx.setLineDash([]);
                    this.ctx.fillStyle = color;
                    drawRiftShape(this.ctx, pad ? pad.shape : 'circle', px + T/2, py + T/2, T * 0.22);
                    if (pad && pad.oneWay) { this.ctx.fillStyle = '#0f172a'; this.ctx.fillRect(px + T * 0.42, py + T * 0.78, T * 0.16, T * 0.1); }
                    this.ctx.restore();
                } else if (tile === 12) { // Mirror-vault floor switch
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy;
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*this.tileSize, 0, this.tileSize, this.tileSize, px, py, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = '#f59e0b'; this.ctx.fillRect(px+10, py+10, this.tileSize-20, this.tileSize-20);
                    this.ctx.strokeStyle = '#78350f'; this.ctx.strokeRect(px+10, py+10, this.tileSize-20, this.tileSize-20);
                } else if (tile === 13 || tile === 14) { // Ladder down to / up from a shaft chamber
                    const px = x*this.tileSize+ox, py = y*this.tileSize+oy;
                    this.ctx.drawImage(this.textures.floorCanvas, (variant%4)*this.tileSize, 0, this.tileSize, this.tileSize, px, py, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = tile === 13 ? '#a16207' : '#38bdf8'; this.ctx.lineWidth = 2;
                    this.ctx.beginPath();
                    this.ctx.moveTo(px+10, py+4); this.ctx.lineTo(px+10, py+28); this.ctx.moveTo(px+22, py+4); this.ctx.lineTo(px+22, py+28);
                    for (let r = 8; r < 28; r += 6) { this.ctx.moveTo(px+10, py+r); this.ctx.lineTo(px+22, py+r); }
                    this.ctx.stroke(); this.ctx.lineWidth = 1;
                }
            }
        }

        this.renderArcWater(ox, oy);
        this.renderLaunchers(ox, oy);
        this.renderAmbientMotes(ox, oy, startX, endX, startY, endY);

        this.renderFieldEffects(ox, oy);
        this.renderFloorOverlay(ox, oy);
        this.renderRangerAim(ox, oy);

        // Telegraphs - pulsing fill with a shrinking border to count down the strike
        this.telegraphs.forEach(t => {
            if (t.kind) { if (this.fog[t.y][t.x] > 0) this.drawWarning(t, ox, oy); return; }
            if(this.fog[t.y][t.x]>0) {
                if (t.spawnTime === undefined) t.spawnTime = Date.now();
                const pulse = 0.25 + Math.sin(Date.now()*0.012)*0.15;
                this.ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
                if (t.thin) {
                    // Charge telegraphs only threaten their exact tile, so only mark that tile
                    this.ctx.fillRect(t.x*this.tileSize+ox, t.y*this.tileSize+oy, this.tileSize, this.tileSize);
                    const elapsed = Math.min(1, (Date.now()-t.spawnTime)/700);
                    this.ctx.strokeStyle = `rgba(248, 113, 113, ${0.8-elapsed*0.5})`; this.ctx.lineWidth = 2;
                    this.ctx.strokeRect(t.x*this.tileSize+ox+2, t.y*this.tileSize+oy+2, this.tileSize-4, this.tileSize-4);
                    this.ctx.lineWidth = 1;
                } else {
                    for(let dy=-1; dy<=1; dy++) {
                        for(let dx=-1; dx<=1; dx++) {
                            this.ctx.fillRect((t.x+dx)*this.tileSize+ox, (t.y+dy)*this.tileSize+oy, this.tileSize, this.tileSize);
                        }
                    }
                    const elapsed = Math.min(1, (Date.now()-t.spawnTime)/700);
                    const inset = elapsed * this.tileSize * 1.4;
                    this.ctx.strokeStyle = `rgba(248, 113, 113, ${0.8-elapsed*0.5})`; this.ctx.lineWidth = 2;
                    this.ctx.strokeRect((t.x-1)*this.tileSize+ox+inset, (t.y-1)*this.tileSize+oy+inset, this.tileSize*3-inset*2, this.tileSize*3-inset*2);
                    this.ctx.lineWidth = 1;
                }
            }
        });

        // Shrines
        this.shrines.forEach(s => {
            if (s.x >= startX && s.x < endX && s.y >= startY && s.y < endY && this.fog[s.y][s.x] > 0) {
                this.ctx.font = '24px serif'; this.ctx.fillText(s.icon, s.x*this.tileSize+ox+4, s.y*this.tileSize+oy+24);
            }
        });

        this.playerTraps.forEach(t => {
            if (t.x >= startX && t.x < endX && t.y >= startY && t.y < endY && this.fog[t.y][t.x] === 2) {
                this.ctx.globalAlpha = 0.75;
                const trapSpr = this.iconSprites && this.iconSprites.get('trap');
                if (trapSpr) this.ctx.drawImage(trapSpr, t.x*this.tileSize+ox+6, t.y*this.tileSize+oy+6, 20, 20);
                else { this.ctx.font = '16px serif'; this.ctx.fillText('🪤', t.x*this.tileSize+ox+8, t.y*this.tileSize+oy+22); }
                this.ctx.globalAlpha = 1;
            }
        });

        this.chests.forEach(chest => {
            if (chest.x >= startX && chest.x < endX && chest.y >= startY && chest.y < endY && this.fog[chest.y][chest.x] > 0) {
                const cx = chest.x * this.tileSize + ox; const cy = chest.y * this.tileSize + oy;
                this.ctx.fillStyle = chest.opened ? '#475569' : '#b45309'; this.ctx.fillRect(cx+6, cy+8, 20, 16);
                this.ctx.fillStyle = '#f59e0b'; this.ctx.fillRect(cx+10, cy+8, 2, 16); this.ctx.fillRect(cx+20, cy+8, 2, 16);
            }
        });

        this.captives.forEach(c => {
            if (!c.rescued && c.x >= startX && c.x < endX && c.y >= startY && c.y < endY && this.fog[c.y][c.x] > 0) {
                this.ctx.font = '20px serif'; this.ctx.fillText(c.icon, c.x*this.tileSize+ox+6, c.y*this.tileSize+oy+24);
            }
        });


        this.itemsOnGround.forEach(item => {
            if (item.x >= startX && item.x < endX && item.y >= startY && item.y < endY && this.fog[item.y][item.x] > 0) {
                let bobY;
                if (item.popVz !== undefined && (item.popZ > 0.5 || item.popVz !== 0)) bobY = -(item.popZ || 0);
                else bobY = -Math.abs(Math.sin(Date.now()*0.0025 + item.x*13 + item.y*7)) * 3;
                this.ctx.shadowBlur = 8; this.ctx.shadowColor = item.isGold ? '#facc15' : item.isRelic ? '#f0abfc' : this.getRarityColor(item.rarity);
                const itemSpr = this.iconSprites && this.iconSprites.get(item.isGold ? 'coin' : itemIconKey(item));
                if (itemSpr) this.ctx.drawImage(itemSpr, item.x*this.tileSize+ox+6, item.y*this.tileSize+oy+6+bobY, 20, 20);
                else { this.ctx.font = '16px serif'; this.ctx.fillText(item.icon, item.x*this.tileSize+ox+8, item.y*this.tileSize+oy+22+bobY); }
                this.ctx.shadowBlur = 0;
            }
        });

        if (this.player.path.length > 0) {
            this.ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)'; this.ctx.lineWidth = 3; this.ctx.beginPath();
            this.ctx.moveTo(this.player.visualX * this.tileSize + 16 + ox, this.player.visualY * this.tileSize + 16 + oy);
            this.player.path.forEach(step => this.ctx.lineTo(step.x * this.tileSize + 16 + ox, step.y * this.tileSize + 16 + oy));
            this.ctx.stroke(); this.ctx.lineWidth = 1;
        }

        // A guardian under water: a dark shape on its tile, so nobody takes that tile for free floor
        for (const e of this.enemies) if (e.under && !e.dying && this.fog[e.y][e.x] === 2) {
            const cx = e.x * this.tileSize + 16 + ox, cy = e.y * this.tileSize + 16 + oy;
            this.ctx.fillStyle = 'rgba(2, 6, 23, 0.6)'; this.ctx.beginPath(); this.ctx.ellipse(cx, cy, 14, 8, 0, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(125, 211, 252, 0.7)'; this.ctx.lineWidth = 1.5; this.ctx.beginPath(); this.ctx.ellipse(cx, cy, 14, 8, 0, 0, Math.PI * 2); this.ctx.stroke();
        }

        this.enemies.forEach(enemy => {
            if (enemy.x >= startX && enemy.x < endX && enemy.y >= startY && enemy.y < endY && this.foeVisible(enemy)) {
                const ex = enemy.visualX * this.tileSize + ox + (enemy.knockX||0);
                const ey = enemy.visualY * this.tileSize + oy + (enemy.knockY||0);
                const radius = enemy.isBoss ? 15 : enemy.small ? 7 : 10;
                const distMoving = Math.hypot(enemy.x-enemy.visualX, enemy.y-enemy.visualY);
                const bob = distMoving > 0.02 ? -Math.sin(Math.PI*(1-Math.min(1,distMoving)))*4 : 0;
                const breathe = distMoving <= 0.02 ? 1 + Math.sin(Date.now()*0.0018 + enemy.x*3+enemy.y*5)*0.05 : 1;
                // Death: swell and flash white (anticipation), then collapse as it pops
                let deathScaleX = 1, deathScaleY = 1, deathAlpha = 1, deathWhite = 0;
                if (enemy.dying && enemy.isBoss) {
                    if (enemy.detonated) return; // blown apart: only the explosion remains
                    // Lit fuse: swell, shudder, and strobe white/red faster and faster
                    const f = Math.min(1, (1 - enemy.deathTimer) / 0.62);
                    const strobe = Math.sin(Date.now() * (0.012 + f * 0.06)) > 0;
                    deathScaleX = deathScaleY = 1 + f * 0.45 + (strobe ? 0.04 : 0);
                    deathWhite = strobe ? 0.5 + f * 0.45 : 0;
                } else if (enemy.dying) {
                    const t = 1 - Math.max(0, enemy.deathTimer);
                    if (t < 0.35) { const k = t / 0.35; deathScaleX = 1 + 0.35 * k; deathScaleY = 1 + 0.2 * k; deathWhite = k; }
                    else { const k = 1 - (t - 0.35) / 0.65; deathScaleX = 1.35 * k * k; deathScaleY = 1.2 * k; deathAlpha = k; deathWhite = 1; }
                }

                this.ctx.save();
                this.ctx.globalAlpha = deathAlpha;
                const fuseJitter = enemy.dying && enemy.isBoss ? (1 - enemy.deathTimer) * 6 : 0;
                this.ctx.translate(ex+16 + (Math.random()-0.5)*fuseJitter, ey+16+bob + (Math.random()-0.5)*fuseJitter);
                if (enemy.dying && enemy.isBoss) {
                    // Hot red core glow that grows as the fuse burns down
                    const g = this.ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
                    g.addColorStop(0, `rgba(254,240,138,${0.2 + (1 - enemy.deathTimer) * 0.6})`);
                    g.addColorStop(0.5, `rgba(239,68,68,${(1 - enemy.deathTimer) * 0.45})`);
                    g.addColorStop(1, 'rgba(239,68,68,0)');
                    this.ctx.fillStyle = g; this.ctx.beginPath(); this.ctx.arc(0, 0, 40, 0, Math.PI * 2); this.ctx.fill();
                }
                this.ctx.scale(deathScaleX, deathScaleY*breathe);
                if (enemy.isBoss) { this.ctx.shadowBlur = 14; this.ctx.shadowColor = enemy.color; }
                this.ctx.fillStyle = enemy.color; this.ctx.beginPath(); this.ctx.arc(0, 0, radius, 0, Math.PI*2); this.ctx.fill();
                if (enemy.hitFlash > 0 || deathWhite > 0) {
                    this.ctx.fillStyle = `rgba(255,255,255,${Math.max(enemy.hitFlash || 0, deathWhite * 0.85)})`;
                    this.ctx.beginPath(); this.ctx.arc(0, 0, radius, 0, Math.PI*2); this.ctx.fill();
                }
                this.ctx.shadowBlur = 0;
                if (enemy.elite) {
                    this.ctx.strokeStyle = '#eab308'; this.ctx.lineWidth = 2;
                    this.ctx.shadowBlur = 10; this.ctx.shadowColor = '#eab308';
                    this.ctx.beginPath(); this.ctx.arc(0, 0, radius + 4, 0, Math.PI*2); this.ctx.stroke();
                    this.ctx.shadowBlur = 0; this.ctx.lineWidth = 1;
                }
                this.ctx.font = enemy.isBoss ? '20px "Outfit"' : enemy.hunter ? '18px "Outfit"' : '14px "Outfit"'; this.ctx.textAlign = 'center'; this.ctx.fillText(enemy.icon, 0, 5); // the Hunter at 1.25x
                this.ctx.restore();

                if (!enemy.dying) this.drawFoeCues(enemy, ex, ey, radius);
                if (!enemy.dying && enemy.exposed > 0) {
                    this.ctx.strokeStyle = '#facc15'; this.ctx.lineWidth = 2; this.ctx.setLineDash([4, 3]);
                    this.ctx.beginPath(); this.ctx.arc(ex + 16, ey + 16, radius + 5, 0, Math.PI * 2); this.ctx.stroke();
                    this.ctx.setLineDash([]); this.ctx.lineWidth = 1;
                }
                if (!enemy.dying) {
                    const nowA = this.fxNow();
                    if (enemy.aware !== false && enemy._wasAware === false && !(enemy.alertUntil > nowA)) enemy.alertUntil = nowA + 900;
                    enemy._wasAware = enemy.aware !== false;
                    if (enemy.keepState === 'alarm' || (enemy.aware !== false && enemy.alertUntil > nowA)) {
                        this.ctx.font = '12px serif';
                        this.ctx.fillText('❗', ex+24, ey-2);
                    }
                    if (enemy.aware === false && !(enemy.patrol && !enemy.asleep && enemy.keepState === 'patrol')) {
                        // Searching (and suspicious sentries) show ❓ (spec 5.12); idle ones sleep; patrols show nothing
                        const asks = enemy.search || enemy.keepState === 'suspicious';
                        this.ctx.font = asks ? '12px serif' : '10px serif';
                        this.ctx.fillText(asks ? '❓' : '💤', ex+24, ey-2);
                    }

                    // Status visuals: circling stars for stun, icons for DOTs/chill
                    if (enemy.statuses && enemy.statuses.length > 0) {
                        let iconOffset = 0;
                        enemy.statuses.forEach(st => {
                            if (st.type === 'stun') {
                                for (let s = 0; s < 3; s++) {
                                    const ang = Date.now()*0.006 + (s/3)*Math.PI*2;
                                    this.ctx.font = '10px serif';
                                    this.ctx.fillText('⭐', ex+16+Math.cos(ang)*14, ey-6+Math.sin(ang)*6);
                                }
                            } else {
                                const icon = st.type === 'burn' ? '🔥' : st.type === 'poison' ? '☠️' : st.type === 'bleed' ? '🩸' : st.type === 'chill' ? '❄️' : st.type === 'cursed' ? '🕸️'
                                    : st.type === 'blind' ? '🌫️' : st.type === 'marked' ? '🎯' : st.type === 'taunted' ? '😤' : '';
                                if (icon) {
                                    this.ctx.font = '10px serif';
                                    this.ctx.fillText(icon, ex+10+iconOffset, ey-8);
                                    iconOffset += 10;
                                }
                            }
                        });
                    }

                    if (enemy.isBoss || enemy.hp < enemy.maxHp) {
                        if (enemy.ghostHp === undefined) enemy.ghostHp = enemy.hp;
                        const barWidth = enemy.isBoss ? 28 : 20;
                        this.ctx.fillStyle = 'rgba(0,0,0,0.5)'; this.ctx.fillRect(ex+16-barWidth/2, ey-6, barWidth, 4);
                        this.ctx.fillStyle = '#fde047'; this.ctx.fillRect(ex+16-barWidth/2, ey-6, barWidth * Math.max(0, enemy.ghostHp/enemy.maxHp), 4);
                        this.ctx.fillStyle = '#fb7185'; this.ctx.fillRect(ex+16-barWidth/2, ey-6, barWidth * Math.max(0, enemy.hp/enemy.maxHp), 4);
                    }
                }
                this.ctx.textAlign = 'left'; // Reset
            }
        });

        this.allies.forEach(a => {
            if (a.x >= startX && a.x < endX && a.y >= startY && a.y < endY && this.fog[a.y][a.x] === 2) {
                const ax = a.visualX * this.tileSize + ox + (a.knockX||0);
                const ay = a.visualY * this.tileSize + oy + (a.knockY||0);
                const distMoving = Math.hypot(a.x-a.visualX, a.y-a.visualY);
                const bob = distMoving > 0.02 ? -Math.sin(Math.PI*(1-Math.min(1,distMoving)))*4 : 0;
                const breathe = distMoving <= 0.02 ? 1 + Math.sin(Date.now()*0.0018 + a.x*3+a.y*5)*0.05 : 1;

                const isComp = a.type === 'companion';
                const compDown = isComp && a.down;
                const isRisen = !isComp && !!a.risen;
                const isMini = isRisen && /Mini$/i.test(a.name || '');
                const scale = isMini ? 0.7 : 1;
                const evolved = isComp && (a.wyrmTurns > 0 || isEvolved(this.companionState(a.cid).tier || 1));
                const glyph = isComp && evolved ? (COMPANION_DB[a.cid].evolvedIcon || a.icon) : a.icon;
                const discColor = compDown ? '#6b7280' : isRisen ? '#4ade80' : a.color;
                this.ctx.save();
                this.ctx.translate(ax+16, ay+16+bob);
                this.ctx.scale(scale, scale * breathe);
                this.ctx.shadowBlur = compDown ? 0 : 8; this.ctx.shadowColor = discColor;
                this.ctx.fillStyle = discColor; this.ctx.globalAlpha = compDown ? 0.4 : 0.85;
                this.ctx.beginPath(); this.ctx.arc(0, 0, 9, 0, Math.PI*2); this.ctx.fill();
                if (evolved && !compDown) {
                    this.ctx.globalAlpha = 0.9; this.ctx.shadowBlur = 0;
                    this.ctx.strokeStyle = '#facc15'; this.ctx.lineWidth = 1.5;
                    this.ctx.beginPath(); this.ctx.arc(0, 0, 10.5, 0, Math.PI*2); this.ctx.stroke();
                }
                if (isComp && !compDown && this.activeLeaderId === a.cid) {
                    this.ctx.globalAlpha = 0.95; this.ctx.shadowBlur = 8; this.ctx.shadowColor = '#38bdf8';
                    this.ctx.strokeStyle = '#38bdf8'; this.ctx.lineWidth = 2;
                    this.ctx.beginPath(); this.ctx.arc(0, 0, 13, 0, Math.PI*2); this.ctx.stroke();
                }
                this.ctx.globalAlpha = 1; this.ctx.shadowBlur = 0;
                if (a.hitFlash > 0) {
                    this.ctx.fillStyle = `rgba(255,255,255,${a.hitFlash})`;
                    this.ctx.beginPath(); this.ctx.arc(0, 0, 9, 0, Math.PI*2); this.ctx.fill();
                }
                if (compDown) this.ctx.globalAlpha = 0.4;
                this.ctx.font = '13px "Outfit"'; this.ctx.textAlign = 'center'; this.ctx.fillText(glyph, 0, 4);
                if (isRisen) {
                    this.ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
                    this.ctx.beginPath(); this.ctx.arc(0, 0, 9, 0, Math.PI*2); this.ctx.fill();
                }
                this.ctx.textAlign = 'left';
                this.ctx.restore();
                if (isComp) {
                    // 20px HP bar under the sprite; downed companions get a sleeping glyph instead of a full bar
                    const bx = ax + 6, by = ay + 28 + bob;
                    this.ctx.save();
                    this.ctx.globalAlpha = compDown ? 0.4 : 1;
                    this.ctx.fillStyle = 'rgba(0,0,0,0.6)'; this.ctx.fillRect(bx, by, 20, 4);
                    this.ctx.fillStyle = compDown ? '#9ca3af' : '#4ade80';
                    this.ctx.fillRect(bx, by, 20 * Math.max(0, Math.min(1, a.hp / (a.maxHp || 1))), 4);
                    this.ctx.restore();
                    if (compDown) { this.ctx.font = '11px serif'; this.ctx.textAlign = 'center'; this.ctx.fillText('💤', ax+16, ay+2+bob); this.ctx.textAlign = 'left'; }
                }
            }
        });

        const distMovingP = Math.hypot(this.player.x-this.player.visualX, this.player.y-this.player.visualY);
        const bobP = distMovingP > 0.02 ? -Math.sin(Math.PI*(1-Math.min(1,distMovingP)))*4 : 0;
        const breatheP = distMovingP <= 0.02 ? 1 + Math.sin(Date.now()*0.0018)*0.05 : 1;
        const px = this.player.visualX * this.tileSize + ox + (this.player.knockX||0);
        const py = this.player.visualY * this.tileSize + oy + (this.player.knockY||0);
        const playerColor = this.getPlayerRenderColor();
        const hasStandingParty = this.companions && this.companions().some(c => !c.down);
        if (hasStandingParty && (!this.activeLeaderId || this.activeLeaderId === 'hero')) {
            this.ctx.save();
            this.ctx.globalAlpha = 0.65;
            this.ctx.strokeStyle = '#38bdf8';
            this.ctx.lineWidth = 1.75;
            this.ctx.beginPath();
            this.ctx.arc(px + 16, py + 16 + bobP, 14, 0, Math.PI * 2);
            this.ctx.stroke();
            this.ctx.restore();
        }
        // Power-state tell: 6+ relics wraps the player in a layered aura
        if (this.relics.length >= 6) {
            const t = Date.now() * 0.003;
            for (let ring = 0; ring < 2; ring++) {
                this.ctx.save();
                this.ctx.globalAlpha = 0.28 - ring * 0.1;
                this.ctx.strokeStyle = ring === 0 ? playerColor : '#eab308';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.arc(px+16, py+16+bobP, 15 + ring * 5 + Math.sin(t + ring) * 1.5, 0, Math.PI*2);
                this.ctx.stroke();
                this.ctx.restore();
            }
        }
        if (!(this.playerDeathAnim && this.playerDeathAnim.dissolved)) {
        const sheet = this.playerSprites.getSheet(playerColor);
        const walking = distMovingP > 0.02;
        const frameIdx = walking ? Math.floor(Date.now() / 140) % 2 : Math.floor(Date.now() / 450) % 2;
        const frame = sheet[this.player.facing || 'down'][frameIdx];
        this.ctx.save();
        this.ctx.translate(px+16, py+16+bobP);
        this.ctx.globalAlpha = this.heroAlpha(); // half-visible inside smoke
        const squash = this.player.squashUntil > this.fxNow() ? 0.82 : 1;
        this.ctx.scale(2 - squash, breatheP * squash);
        const dyingFlash = !!this.playerDeathAnim;
        this.ctx.drawImage(dyingFlash || this.player.hitFlash > 0.3 ? this.playerSprites.getFlashFrame(frame) : frame, -16, -16);
        this.ctx.restore();
        }

        if (this.player.statuses && this.player.statuses.length > 0) {
            let iconOffset = 0;
            this.player.statuses.forEach(st => {
                const icon = st.type === 'burn' ? '🔥' : st.type === 'poison' ? '☠️' : st.type === 'bleed' ? '🩸' : st.type === 'chill' ? '❄️' : st.type === 'cursed' ? '🕸️' : st.type === 'root' ? '🌱' : '';
                if (icon) { this.ctx.font = '10px serif'; this.ctx.fillText(icon, px+10+iconOffset, py-8); iconOffset += 10; }
            });
        }
        if (this.player.hasteTurns > 0) { this.ctx.font = '10px serif'; this.ctx.fillText('⚡', px+16, py-18); }
        this.renderHeroShields(px + 16, py + 16 + bobP);

        this.renderLightingOverlay(ox, oy, startX, endX, startY, endY, step60, shakeX, shakeY);
        this.renderWatcherMarker(ox, oy);

        const screenParticles = [];
        this.particles.forEach(p => {
            if (p.screenSpace) { screenParticles.push(p); return; }
            const rx = p.x + ox;
            const ry = (p.y - (p.z||0)) + oy;
            if (p.type === 'screenflash') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life * 0.75;
                this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            } else if (p.type === 'fireball') {
                const g = this.ctx.createRadialGradient(rx, ry, 0, rx, ry, p.r);
                g.addColorStop(0, 'rgba(255,251,235,1)');
                g.addColorStop(0.3, 'rgba(253,224,71,0.95)');
                g.addColorStop(0.65, 'rgba(249,115,22,0.8)');
                g.addColorStop(1, 'rgba(127,29,29,0)');
                this.ctx.fillStyle = g; this.ctx.globalAlpha = Math.min(1, p.life * 1.3);
                this.ctx.beginPath(); this.ctx.arc(rx, ry, p.r, 0, Math.PI * 2); this.ctx.fill();
            } else if (p.type === 'fragment' || p.type === 'droplet') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
                this.ctx.fillRect(rx, ry, p.size, p.size);
            } else if (p.type === 'puff') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life * 0.6;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, p.size, 0, Math.PI * 2); this.ctx.fill();
            } else if (p.type === 'splat') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = Math.min(0.55, p.life * 0.7);
                this.ctx.beginPath(); this.ctx.ellipse(rx, ry, p.r, p.r * p.squash, 0, 0, Math.PI * 2); this.ctx.fill();
            } else if (p.type === 'ring') {
                this.ctx.strokeStyle = p.color; this.ctx.globalAlpha = p.life * 0.8; this.ctx.lineWidth = 3 * p.life + 0.5;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, p.r, 0, Math.PI * 2); this.ctx.stroke();
                this.ctx.lineWidth = 1;
            } else if (p.type === 'flash') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life * 0.7;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, p.r * (1.2 - p.life * 0.2), 0, Math.PI * 2); this.ctx.fill();
            } else if (p.type === 'bone') {
                this.ctx.save(); this.ctx.translate(rx, ry); this.ctx.rotate(p.rot || 0);
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = Math.min(1, p.life * 1.5);
                this.ctx.fillRect(-3, -1, 6, 2); this.ctx.beginPath(); this.ctx.arc(-3, 0, 1.5, 0, Math.PI * 2); this.ctx.arc(3, 0, 1.5, 0, Math.PI * 2); this.ctx.fill();
                this.ctx.restore();
            } else if (p.type === 'dust' || p.type === 'trail' || p.type === 'sparkle') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life;
                if (p.rot !== undefined) {
                    this.ctx.save(); this.ctx.translate(rx, ry); this.ctx.rotate(p.rot);
                    this.ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size);
                    this.ctx.restore();
                } else {
                    this.ctx.fillRect(rx, ry, p.size, p.size);
                }
            } else if (p.type === 'projectile') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, 6, 0, Math.PI*2); this.ctx.fill();
            } else if (p.type === 'arrow') {
                const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx), len = 14;
                this.ctx.strokeStyle = p.color; this.ctx.globalAlpha = 1; this.ctx.lineWidth = 2.5;
                this.ctx.beginPath(); this.ctx.moveTo(rx - Math.cos(ang) * len, ry - Math.sin(ang) * len); this.ctx.lineTo(rx, ry); this.ctx.stroke();
                this.ctx.fillStyle = '#ccfbf1';
                this.ctx.beginPath(); this.ctx.moveTo(rx + Math.cos(ang) * 4, ry + Math.sin(ang) * 4);
                this.ctx.lineTo(rx + Math.cos(ang + 2.5) * 5, ry + Math.sin(ang + 2.5) * 5); this.ctx.lineTo(rx + Math.cos(ang - 2.5) * 5, ry + Math.sin(ang - 2.5) * 5);
                this.ctx.closePath(); this.ctx.fill(); this.ctx.lineWidth = 1;
            } else if (p.type === 'puff') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = Math.max(0, p.life) * 0.45;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, p.r, 0, Math.PI * 2); this.ctx.fill();
            } else if (p.type === 'converge') {
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, 3, 0, Math.PI*2); this.ctx.fill();
            } else if (p.type === 'swipe') {
                this.ctx.strokeStyle = p.color; this.ctx.globalAlpha = p.life; this.ctx.lineWidth = 3;
                this.ctx.beginPath(); this.ctx.arc(rx, ry, 18, p.angle - 0.9, p.angle + 0.9); this.ctx.stroke();
                this.ctx.lineWidth = 1;
            } else if (p.type === 'text') {
                const size = Math.round(12 * (p.scale || 1));
                this.ctx.font = `800 ${size}px "Press Start 2P", sans-serif`; this.ctx.textAlign = 'center';
                this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life; this.ctx.fillText(p.text, rx, ry);
            }
        });
        this.ctx.globalAlpha = 1.0; this.ctx.textAlign = 'left'; this.ctx.restore();

        if (screenParticles.length > 0) {
            this.ctx.save();
            screenParticles.forEach(p => {
                if (p.type === 'screenflash') {
                    this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life * 0.75;
                    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
                } else {
                    this.ctx.fillStyle = p.color; this.ctx.globalAlpha = p.life;
                    this.ctx.fillRect(p.x, p.y, p.size || 2, p.size || 2);
                }
            });
            this.ctx.globalAlpha = 1.0;
            this.ctx.restore();
        }

        this.renderTileInfo();
        this.renderTransition();
        this.renderLevelUpCinematic();
    },

    // Hover (mouse) or long-press (touch) label: what the tile is and does. Drawn in screen
    // space so it stays readable at any zoom, and kept inside the canvas.
    renderTileInfo() {
        let at = null;
        if (this.inspectTile) {
            if (Date.now() > this.inspectTile.until) this.inspectTile = null;
            else at = this.inspectTile;
        }
        if (!at && this.hoverTile) at = this.hoverTile;
        if (!at || this.transition || (this.ui && this.ui.isBlocking && this.ui.isBlocking())) return;
        const info = this.tileInfoAt(at.x, at.y);
        if (!info) return;
        const ctx = this.ctx, z = this.zoom || 1, T = this.tileSize;
        const tileX = (at.x - this.camX) * T * z, tileY = (at.y - this.camY) * T * z;
        const pad = 8, maxW = Math.min(260, this.canvas.width - 16);
        ctx.save();
        ctx.font = 'bold 13px system-ui, sans-serif';
        const words = info.desc.split(' '), lines = [];
        ctx.font = '12px system-ui, sans-serif';
        let line = '';
        for (const w of words) {
            const next = line ? `${line} ${w}` : w;
            if (ctx.measureText(next).width > maxW - pad * 2 && line) { lines.push(line); line = w; } else line = next;
        }
        if (line) lines.push(line);
        ctx.font = 'bold 13px system-ui, sans-serif';
        let w = ctx.measureText(info.name).width;
        ctx.font = '12px system-ui, sans-serif';
        for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
        const boxW = Math.ceil(w) + pad * 2, boxH = 20 + lines.length * 16 + pad;
        let bx = tileX + (T * z) / 2 - boxW / 2, by = tileY - boxH - 6;
        if (by < 4) by = tileY + T * z + 6;
        bx = Math.max(4, Math.min(this.canvas.width - boxW - 4, bx));
        by = Math.max(4, Math.min(this.canvas.height - boxH - 4, by));
        ctx.fillStyle = 'rgba(8, 11, 20, 0.92)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, boxW, boxH, 6); else ctx.rect(bx, by, boxW, boxH);
        ctx.fill(); ctx.stroke();
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = '#f1f5f9';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillText(info.name, bx + pad, by + pad);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '12px system-ui, sans-serif';
        lines.forEach((l, i) => ctx.fillText(l, bx + pad, by + pad + 18 + i * 16));
        ctx.restore();
    },

    // [old] 
    // Terrain particles: embers over lava, glints on currents, a shimmer on webs. None with Reduce Motion.
    spawnTerrainParticles(startX, endX, startY, endY) {
        if (this.settings && this.settings.reduceMotion) return;
        if (this.particles.length > 260) return;
        const T = this.tileSize;
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                if (this.fog[y][x] !== 2) continue;
                const t = this.map[y][x];
                if (t === 7 && Math.random() < 0.02) {
                    this.particles.push({ x: x * T + Math.random() * T, y: y * T + T * 0.7, vx: (Math.random() - 0.5) * 0.6, vy: -Math.random() * 1.2 - 0.4, life: 1, decay: 0.03, color: Math.random() < 0.5 ? '#fb923c' : '#fde047', size: Math.random() * 2 + 1, type: 'dust', ember: true });
                } else if (t === 15 && Math.random() < 0.01) {
                    this.particles.push({ x: x * T + Math.random() * T, y: y * T + Math.random() * T, vx: 0, vy: 0, life: 1, decay: 0.05, color: '#99f6e4', size: 1.5, type: 'dust', glint: true });
                } else if (t === 8 && Math.random() < 0.006) {
                    this.particles.push({ x: x * T + Math.random() * T, y: y * T + Math.random() * T, vx: 0, vy: 0.05, life: 1, decay: 0.04, color: '#ddd6fe', size: 1.2, type: 'dust', strand: true });
                }
            }
        }
    },

    renderAmbientMotes(ox, oy, startX, endX, startY, endY) {
        this.spawnTerrainParticles(startX, endX, startY, endY);
        this.ctx.save();
        this.ambientMotes.forEach(m => {
            const tx = Math.floor(m.x/this.tileSize), ty = Math.floor(m.y/this.tileSize);
            if (tx < startX || tx >= endX || ty < startY || ty >= endY) return;
            if (this.fog[ty] && this.fog[ty][tx] === 2) {
                const alpha = Math.max(0, 0.15 + Math.sin(Date.now()*0.001 + m.phase)*0.08);
                this.ctx.globalAlpha = alpha;
                this.ctx.fillStyle = '#cbd5e1';
                this.ctx.beginPath(); this.ctx.arc(m.x+ox, m.y+oy, m.size, 0, Math.PI*2); this.ctx.fill();
            }
        });
        this.ctx.globalAlpha = 1; this.ctx.restore();
    },

    // [old] 
    renderTransition() {
        if (!this.transition) return;
        const t = this.transition;
        const maxR = Math.hypot(this.canvas.width, this.canvas.height) * 0.6;
        const r = t.phase === 'out' ? maxR * (1 - t.progress) : maxR * t.progress;
        this.ctx.save();
        this.ctx.fillStyle = '#000';
        this.ctx.beginPath();
        this.ctx.rect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.arc(t.cx, t.cy, Math.max(0, r), 0, Math.PI*2, true);
        this.ctx.fill('evenodd');
        this.ctx.restore();
    },

    // [old] 
    renderLevelUpCinematic() {
        if (!this.levelUpAnim) return;
        const a = this.levelUpAnim;
        const cx = this.canvas.width/2, cy = this.canvas.height/2;
        this.ctx.save();
        if (a.phase === 'zoom') {
            const p = Math.min(1, a.timer/300);
            const scale = 0.5 + p*1.2;
            const alpha = a.timer < 400 ? 1 : Math.max(0, 1 - (a.timer-400)/100);
            this.ctx.globalAlpha = alpha;
            this.ctx.translate(cx, cy); this.ctx.scale(scale, scale);
            this.ctx.font = '800 32px "Press Start 2P", sans-serif';
            this.ctx.textAlign = 'center'; this.ctx.fillStyle = '#eab308';
            this.ctx.shadowBlur = 20; this.ctx.shadowColor = '#eab308';
            this.ctx.fillText('LEVEL UP!', 0, 0);
        }
        this.ctx.restore();
    },

    // [old] 
    renderLightingOverlay(ox, oy, startX, endX, startY, endY, step60 = 1, shakeX = 0, shakeY = 0) {
        const lctx = this.lightCanvas.getContext('2d');
        const z = this.zoom || 1;
        lctx.fillStyle = 'rgba(7, 10, 18, 0.90)'; lctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        lctx.globalCompositeOperation = 'destination-out';
        
        const leader = (this.getActiveLeader && this.getActiveLeader()) || this.player;
        const pVisualX = (leader.visualX * this.tileSize + this.tileSize / 2 + ox) * z + shakeX;
        const pVisualY = (leader.visualY * this.tileSize + this.tileSize / 2 + oy) * z + shakeY;
        const flicker = 1.0 + Math.sin(Date.now() * 0.008) * 0.03;
        const baseFov = this.getFovRadius();
        const playerLightRadius = Math.max(1, (baseFov * this.tileSize) * flicker * z);
        const punchLight = (cx, cy, radiusPx) => {
            const grad = lctx.createRadialGradient(cx, cy, Math.min(radiusPx * 0.5, 10 * z), cx, cy, radiusPx);
            grad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
            grad.addColorStop(0.3, 'rgba(0, 0, 0, 0.8)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
            lctx.fillStyle = grad;
            lctx.beginPath();
            lctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
            lctx.fill();
        };
        punchLight(pVisualX, pVisualY, playerLightRadius);

        // Secondary lights for separated standing party members & any active incident alert (keeps dark-floor roam/alerts legible)
        const secRadius = Math.max(1, (Math.max(3, Math.min(5, baseFov)) * this.tileSize) * flicker * z);
        const litPoints = [{ x: leader.x, y: leader.y }];
        const standing = this.getStandingParty ? this.getStandingParty() : [];
        for (const m of standing) {
            if (m === leader) continue;
            if (Math.max(Math.abs(m.x - leader.x), Math.abs(m.y - leader.y)) <= 2) continue;
            const mx = (m.visualX * this.tileSize + this.tileSize / 2 + ox) * z + shakeX;
            const my = (m.visualY * this.tileSize + this.tileSize / 2 + oy) * z + shakeY;
            punchLight(mx, my, secRadius);
            litPoints.push({ x: m.x, y: m.y });
        }
        if (this.partyAlert && Number.isFinite(this.partyAlert.x) && Number.isFinite(this.partyAlert.y)) {
            const ax = this.partyAlert.x, ay = this.partyAlert.y;
            if (!litPoints.some(pt => Math.max(Math.abs(pt.x - ax), Math.abs(pt.y - ay)) <= 2)) {
                const lx = (ax * this.tileSize + this.tileSize / 2 + ox) * z + shakeX;
                const ly = (ay * this.tileSize + this.tileSize / 2 + oy) * z + shakeY;
                punchLight(lx, ly, secRadius);
            }
        }

        // Lava glows: each visible lava tile punches a small warm light (stepping into darkness it still reads).
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                if (this.map[y][x] !== 7 || this.fog[y][x] !== 2) continue;
                const lx = (x * this.tileSize + this.tileSize / 2 + ox) * z + shakeX;
                const ly = (y * this.tileSize + this.tileSize / 2 + oy) * z + shakeY;
                punchLight(lx, ly, 44 * z);
            }
        }
        const emberChance = 1 - Math.pow(1 - 0.1, step60);
        this.torches.forEach(t => {
            if (t.x >= startX && t.x < endX && t.y >= startY && t.y < endY && this.fog[t.y][t.x] === 2) {
                const tx = (t.x * this.tileSize + 16 + ox) * z + shakeX;
                const ty = (t.y * this.tileSize + 16 + oy) * z + shakeY;
                if (Math.random() < emberChance) this.particles.push({x:t.x*this.tileSize+16+(Math.random()-0.5)*8,y:t.y*this.tileSize+16,vx:(Math.random()-0.5)*1.5,vy:-Math.random()*2-0.5,life:1,decay:0.05,color:'#fb923c',size:Math.random()*3+1,type:'dust'});
                const torchR = Math.max(1, 90 * (1.0 + Math.sin(Date.now() * 0.012 + t.flickerPhase) * 0.05) * z);
                const torchGrad = lctx.createRadialGradient(tx, ty, Math.min(torchR * 0.5, 5 * z), tx, ty, torchR);
                torchGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)'); torchGrad.addColorStop(0.4, 'rgba(0, 0, 0, 0.7)'); torchGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
                lctx.fillStyle = torchGrad; lctx.beginPath(); lctx.arc(tx, ty, Math.max(1, 100 * z), 0, Math.PI * 2); lctx.fill();
            }
        });
        
        this.ctx.save();
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.drawImage(this.lightCanvas, 0, 0);
        this.ctx.restore();
        this.ctx.fillStyle = 'rgba(7, 10, 18, 0.5)';
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                if (this.fog[y][x] === 1) this.ctx.fillRect(x*this.tileSize+ox, y*this.tileSize+oy, this.tileSize, this.tileSize);
            }
        }
    },

    // The stage 3 terrain. Shape as well as colour tells the tiles apart.
    drawNewTerrain(tile, x, y, px, py, variant) {
        const ctx = this.ctx, T = this.tileSize;
        ctx.drawImage(this.textures.floorCanvas, (variant % 4) * T, 0, T, T, px, py, T, T);
        ctx.save();
        if (tile === TILE.ICE) { // pale sheet with two diagonal glints
            ctx.fillStyle = 'rgba(186, 230, 253, 0.55)'; ctx.fillRect(px, py, T, T);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px + T * 0.2, py + T * 0.55); ctx.lineTo(px + T * 0.5, py + T * 0.25);
            ctx.moveTo(px + T * 0.5, py + T * 0.75); ctx.lineTo(px + T * 0.7, py + T * 0.55);
            ctx.stroke();
        } else if (tile === TILE.SHALLOW) { // thin water with two ripples
            ctx.fillStyle = 'rgba(56, 189, 248, 0.28)'; ctx.fillRect(px, py, T, T);
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.5)'; ctx.lineWidth = 1;
            ctx.beginPath();
            for (const k of [0.35, 0.7]) { ctx.moveTo(px + T * 0.2, py + T * k); ctx.quadraticCurveTo(px + T * 0.5, py + T * k - 4, px + T * 0.8, py + T * k); }
            ctx.stroke();
        } else if (tile === TILE.GRASS) { // tall blades, some in seed
            for (let i = 0; i < 9; i++) {
                const bx = px + T * (0.08 + i * 0.105), lean = ((variant + i * 7) % 5 - 2) * 1.6, top = py + T * (0.12 + ((variant + i * 3) % 4) * 0.07);
                ctx.strokeStyle = i % 2 ? '#4d7c0f' : '#84a83a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(bx, py + T - 1); ctx.quadraticCurveTo(bx, py + T * 0.5, bx + lean, top); ctx.stroke();
            }
        } else if (tile === TILE.OIL) { // a black slick with a coloured sheen
            ctx.fillStyle = 'rgba(8, 6, 12, 0.85)'; ctx.fillRect(px, py, T, T);
            ctx.lineWidth = 1.5;
            for (const [c, k] of [['rgba(192, 132, 252, 0.55)', 0.3], ['rgba(45, 212, 191, 0.5)', 0.2]]) { ctx.strokeStyle = c; ctx.beginPath(); ctx.ellipse(px + T * 0.5, py + T * 0.5, T * k, T * k * 0.5, 0.5, 0, Math.PI * 1.4); ctx.stroke(); }
        } else if (tile === TILE.RUBBLE) { // broken stones
            for (const [sx, sy, sr, c] of [[0.28, 0.35, 0.16, '#78716c'], [0.66, 0.3, 0.13, '#a8a29e'], [0.5, 0.66, 0.2, '#57534e'], [0.82, 0.7, 0.11, '#78716c'], [0.18, 0.76, 0.1, '#a8a29e']]) {
                ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(px + T * (sx - sr), py + T * (sy + sr * 0.6)); ctx.lineTo(px + T * (sx - sr * 0.4), py + T * (sy - sr * 0.8)); ctx.lineTo(px + T * (sx + sr * 0.7), py + T * (sy - sr * 0.5)); ctx.lineTo(px + T * (sx + sr), py + T * (sy + sr * 0.7)); ctx.closePath(); ctx.fill();
            }
        } else if (tile === TILE.PLATE && this.plateKnown(x, y)) { // a faint square, with an arrow showing where the bolt flies
            const p = this.terrainPlates[`${x},${y}`];
            ctx.strokeStyle = p.cd > 0 ? 'rgba(148, 163, 184, 0.35)' : 'rgba(252, 165, 165, 0.75)'; ctx.lineWidth = 1.5;
            ctx.strokeRect(px + T * 0.18, py + T * 0.18, T * 0.64, T * 0.64);
            ctx.translate(px + T / 2, py + T / 2); ctx.rotate(Math.atan2(p.dy, p.dx));
            ctx.beginPath(); ctx.moveTo(-T * 0.18, 0); ctx.lineTo(T * 0.18, 0); ctx.lineTo(T * 0.06, -T * 0.1); ctx.moveTo(T * 0.18, 0); ctx.lineTo(T * 0.06, T * 0.1); ctx.stroke();
        } else if (tile === TILE.BEAM) { // a pale strip; dashed when about to light, bright when lit
            this.drawPhase(terrainPhase('beam', this.terrainClock), px, py, '253, 230, 138');
        } else if (tile === TILE.CHARGED) { // an iron plate with a bolt
            const phase = terrainPhase('charged', this.terrainClock);
            ctx.fillStyle = 'rgba(30, 41, 59, 0.75)'; ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
            this.drawPhase(phase, px, py, '147, 197, 253');
            if (phase !== 'on') this.drawBolt(px, py, '#60a5fa');
        } else if (tile === TILE.FLESH) { // wet red mass with two veins, slowly pulsing
            const still = this.settings && this.settings.reduceMotion;
            ctx.fillStyle = `rgba(159, 18, 57, ${0.55 + (still ? 0 : Math.sin(Date.now() * 0.003 + x + y) * 0.12)})`; ctx.fillRect(px, py, T, T);
            ctx.strokeStyle = 'rgba(253, 164, 175, 0.7)'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(px, py + T * 0.3); ctx.quadraticCurveTo(px + T * 0.5, py + T * 0.6, px + T, py + T * 0.25);
            ctx.moveTo(px + T * 0.25, py + T); ctx.quadraticCurveTo(px + T * 0.4, py + T * 0.6, px + T * 0.8, py + T * 0.85); ctx.stroke();
        }
        ctx.restore();
    },

    // Timed tiles: a faint outline when dark, dashed when about to strike, filled with a cross when striking.
    drawPhase(phase, px, py, rgb) {
        const ctx = this.ctx, T = this.tileSize;
        if (phase === 'on') {
            ctx.fillStyle = `rgba(${rgb}, 0.75)`; ctx.fillRect(px, py, T, T);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'; ctx.fillRect(px + T * 0.42, py + T * 0.15, T * 0.16, T * 0.7); ctx.fillRect(px + T * 0.15, py + T * 0.42, T * 0.7, T * 0.16);
            return;
        }
        const warn = phase === 'warn';
        ctx.strokeStyle = `rgba(${rgb}, ${warn ? 1 : 0.35})`; ctx.lineWidth = warn ? 2.5 : 1;
        ctx.setLineDash(warn ? [5, 4] : []);
        ctx.strokeRect(px + 3, py + 3, T - 6, T - 6);
        ctx.setLineDash([]);
    },

    // A guardian's mark: red ground, a shape per move, and a count when it is more than a turn away.
    drawWarning(t, ox, oy) {
        const ctx = this.ctx, T = this.tileSize, px = t.x * T + ox, py = t.y * T + oy, m = T / 2;
        const calm = this.settings && this.settings.reduceMotion;
        ctx.save();
        if (t.dmg > 0 || t.kind === 'pull') { ctx.fillStyle = `rgba(239, 68, 68, ${(t.turnsLeft > 1 ? 0.18 : 0.32) + (calm ? 0 : Math.sin(Date.now() * 0.012) * 0.08)})`; ctx.fillRect(px + 1, py + 1, T - 2, T - 2); }
        const color = { charge: '#e0f2fe', light: '#fde68a', shard: '#a5f3fc', storm: '#facc15', pull: '#fda4af', spore: '#bef264', root: '#a3e635', spike: '#e2e8f0', slag: '#fdba74', bite: '#fda4af', void: '#c4b5fd', ripple: '#7dd3fc' }[t.kind] || '#fecaca';
        if (t.kind === 'bones') { // the count sits on a dark badge: bone-white on a skull cannot be read
            ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.setLineDash(t.turnsLeft > 1 ? [4, 4] : []); ctx.strokeRect(px + 1, py + 1, T - 2, T - 2); ctx.setLineDash([]);
            ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(px + T - 6, py + 6, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 13px "Outfit"'; ctx.textAlign = 'center'; ctx.fillText(String(t.turnsLeft), px + T - 6, py + 11);
            ctx.restore();
            return;
        }
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
        if (t.dmg > 0 || t.kind === 'pull') { ctx.setLineDash(t.turnsLeft > 1 ? [4, 4] : []); ctx.strokeRect(px + 2, py + 2, T - 4, T - 4); ctx.setLineDash([]); }
        ctx.beginPath();
        if (t.turnsLeft > 1) { ctx.font = 'bold 14px "Outfit"'; ctx.textAlign = 'center'; ctx.fillText(String(t.turnsLeft), px + m, py + m + 5); }
        else if (t.kind === 'charge') { ctx.translate(px + m, py + m); ctx.rotate(Math.atan2(t.dy || 0, t.dx === undefined ? 1 : t.dx)); ctx.translate(-px - m, -py - m); ctx.moveTo(px + m - 6, py + m - 6); ctx.lineTo(px + m, py + m); ctx.lineTo(px + m - 6, py + m + 6); ctx.moveTo(px + m + 1, py + m - 6); ctx.lineTo(px + m + 7, py + m); ctx.lineTo(px + m + 1, py + m + 6); }
        else if (t.kind === 'light') { ctx.moveTo(px + m, py + 7); ctx.lineTo(px + m, py + T - 7); ctx.moveTo(px + 9, py + m); ctx.lineTo(px + T - 9, py + m); }
        else if (t.kind === 'shard') { ctx.moveTo(px + m, py + 8); ctx.lineTo(px + T - 10, py + m); ctx.lineTo(px + m, py + T - 8); ctx.lineTo(px + 10, py + m); ctx.closePath(); }
        else if (t.kind === 'storm') { ctx.moveTo(px + m + 3, py + 7); ctx.lineTo(px + m - 4, py + m + 1); ctx.lineTo(px + m + 4, py + m + 1); ctx.lineTo(px + m - 3, py + T - 7); }
        else if (t.kind === 'spore') { ctx.arc(px + m, py + m, T * 0.28, 0, Math.PI * 2); ctx.moveTo(px + m + 3, py + m); ctx.arc(px + m, py + m, 3, 0, Math.PI * 2); }
        else if (t.kind === 'root') { for (const s of [-1, 0, 1]) { ctx.moveTo(px + m, py + T - 8); ctx.quadraticCurveTo(px + m + s * 9, py + m + 2, px + m + s * 6, py + 9); } }
        else if (t.kind === 'spike') { for (const s of [-7, 0, 7]) { ctx.moveTo(px + m + s - 3, py + T - 9); ctx.lineTo(px + m + s, py + 9); ctx.lineTo(px + m + s + 3, py + T - 9); } }
        else if (t.kind === 'slag') { ctx.moveTo(px + m, py + 7); ctx.quadraticCurveTo(px + m + 9, py + m + 2, px + m, py + T - 8); ctx.quadraticCurveTo(px + m - 9, py + m + 2, px + m, py + 7); }
        else if (t.kind === 'bite') { for (const [a, b] of [[8, 14], [T - 8, T - 14]]) { ctx.moveTo(px + 7, py + a); ctx.lineTo(px + 11, py + b); ctx.lineTo(px + m, py + a); ctx.lineTo(px + T - 11, py + b); ctx.lineTo(px + T - 7, py + a); } }
        else if (t.kind === 'ripple') { for (const q of [4, 9]) { ctx.moveTo(px + m + q, py + m); ctx.arc(px + m, py + m, q, 0, Math.PI * 2); } }
        else if (t.kind === 'void') { ctx.arc(px + m, py + m, 8, 0.6, Math.PI * 1.7); }
        else { ctx.arc(px + m, py + m, 4, 0, Math.PI * 2); }
        ctx.stroke();
        ctx.restore();
    },

    // What an enemy of the new biomes is up to: a mirror's shine, a lent ward, a Smith's drive.
    drawFoeCues(e, ex, ey, radius) {
        const ctx = this.ctx, cx = ex + 16, cy = ey + 16;
        if (e.fs && e.fs.glint) {
            const r = radius + 6;
            ctx.strokeStyle = '#ecfeff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath();
            ctx.moveTo(cx - 5, cy + 3); ctx.lineTo(cx + 3, cy - 5); ctx.stroke(); ctx.lineWidth = 1;
        }
        if (e.warded && e.wardCharge > 0) {
            ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
        }
        if (!e.isBoss && this.foeDriven(e)) {
            ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2;
            ctx.beginPath(); for (const d of [0, 5]) { ctx.moveTo(ex + 1, ey + 30 - d); ctx.lineTo(ex + 5, ey + 26 - d); ctx.lineTo(ex + 9, ey + 30 - d); }
            ctx.stroke(); ctx.lineWidth = 1;
        }
    },

    drawAcid(z, ox, oy) {
        const ctx = this.ctx, T = this.tileSize, px = z.x * T + ox, py = z.y * T + oy;
        ctx.save();
        ctx.globalAlpha = z.turns > 1 ? 0.6 : 0.35;
        ctx.fillStyle = '#65a30d'; ctx.beginPath(); ctx.ellipse(px + T / 2, py + T * 0.55, T * 0.42, T * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#d9f99d'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const [x, y, r] of [[0.35, 0.5, 3], [0.6, 0.42, 2], [0.62, 0.66, 3]]) { ctx.moveTo(px + T * x + r, py + T * y); ctx.arc(px + T * x, py + T * y, r, 0, Math.PI * 2); }
        ctx.stroke(); ctx.restore();
    },

    drawBolt(px, py, color) {
        const ctx = this.ctx, T = this.tileSize;
        ctx.strokeStyle = color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px + T * 0.58, py + T * 0.2); ctx.lineTo(px + T * 0.4, py + T * 0.52); ctx.lineTo(px + T * 0.6, py + T * 0.5); ctx.lineTo(px + T * 0.42, py + T * 0.82); ctx.stroke();
    },

    // The wall slot a known arrow plate fires from.
    renderLaunchers(ox, oy) {
        const T = this.tileSize, ctx = this.ctx;
        for (const p of Object.values(this.terrainPlates || {})) {
            if (!p.seen || !this.fog[p.ly] || this.fog[p.ly][p.lx] === 0) continue;
            const cx = p.lx * T + ox + T * (0.5 + p.dx * 0.32), cy = p.ly * T + oy + T * (0.5 + p.dy * 0.32);
            ctx.fillStyle = '#0b0f19'; ctx.fillRect(cx - 5, cy - 5, 10, 10);
            ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1; ctx.strokeRect(cx - 5, cy - 5, 10, 10);
        }
    },

    // Water joined to charged tiles carries the same warning as they do.
    renderArcWater(ox, oy) {
        const phase = terrainPhase('charged', this.terrainClock);
        if (phase === 'off') return;
        const c = this._arcArt, now = Date.now(); // redone once a turn, or twice a second when the floor changes mid-turn
        if (!c || c.map !== this.map || c.clock !== this.terrainClock || now - c.at > 500) this._arcArt = { map: this.map, clock: this.terrainClock, at: now, tiles: [...this.arcTiles()].map(k => k.split(',').map(Number)) };
        this.ctx.save();
        for (const [x, y] of this._arcArt.tiles) {
            if (this.map[y][x] === TILE.CHARGED || !this.fog[y] || this.fog[y][x] !== 2) continue;
            this.drawPhase(phase, x * this.tileSize + ox, y * this.tileSize + oy, '147, 197, 253');
        }
        this.ctx.restore();
    },

    // One minimap tile. Hazards differ in shape as well as colour, so they read without colour vision.
    drawMinimapTile(ctx, t, f, px, py, scale) {
        const s = Math.ceil(scale), base = f === 2 ? '#64748b' : '#334155';
        if (t === 11) { // chasm: black with a grey rim
            ctx.fillStyle = '#020617'; ctx.fillRect(px, py, s, s);
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
            return;
        }
        if (t === 6) { ctx.fillStyle = '#eab308'; ctx.fillRect(px, py, s, s); return; }
        if (t === 7) { ctx.fillStyle = '#ea580c'; ctx.fillRect(px, py, s, s); return; } // lava: solid orange
        ctx.fillStyle = base; ctx.fillRect(px, py, s, s);
        if (t === 5) { // spikes: a small cross
            ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(px + 1, py + 1); ctx.lineTo(px + s - 1, py + s - 1); ctx.moveTo(px + s - 1, py + 1); ctx.lineTo(px + 1, py + s - 1); ctx.stroke();
        } else if (t === 8) { // web: a violet dot
            ctx.fillStyle = '#a78bfa'; ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2, Math.max(1, s * 0.3), 0, Math.PI * 2); ctx.fill();
        } else if (t === 15) { // current: a teal bar
            ctx.fillStyle = '#14b8a6'; ctx.fillRect(px, py + s * 0.3, s, Math.max(1, s * 0.4));
        } else if (t === 16) { // cracked bridge: dashed
            ctx.fillStyle = '#a16207'; ctx.fillRect(px, py, Math.max(1, s / 2), Math.max(1, s / 2)); ctx.fillRect(px + s / 2, py + s / 2, Math.max(1, s / 2), Math.max(1, s / 2));
        } else if (t >= TILE.ICE && t <= TILE.FLESH) {
            this.drawMinimapTerrain(ctx, t, px, py, s, scale);
        } else if (t === 4) { // floor objects
            const d = this.destructibles.find(o => o.x === Math.round(px / scale) && o.y === Math.round(py / scale));
            if (d && d.type === 'brazier') { ctx.fillStyle = d.lit ? '#facc15' : '#78716c'; ctx.fillRect(px, py, s, s); }
            else if (d && d.type === 'crystal') { ctx.fillStyle = '#a5f3fc'; ctx.beginPath(); ctx.moveTo(px + s / 2, py); ctx.lineTo(px + s, py + s); ctx.lineTo(px, py + s); ctx.closePath(); ctx.fill(); }
            else if (d && d.type === 'ward_pillar') { ctx.fillStyle = '#ef4444'; ctx.fillRect(px, py, s, s); }
        }
    },

    // Stage 3 terrain on the minimap: a colour and a mark each.
    drawMinimapTerrain(ctx, t, px, py, s, scale) {
        const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(px + s * x, py + s * y, Math.max(1, s * w), Math.max(1, s * h)); };
        if (t === TILE.ICE) { box('#bae6fd', 0, 0, 1, 1); box('#ffffff', 0.35, 0.35, 0.3, 0.3); }
        else if (t === TILE.GRASS) { box('#65a30d', 0.1, 0, 0.25, 1); box('#65a30d', 0.6, 0, 0.25, 1); }
        else if (t === TILE.SHALLOW) { box('#0ea5e9', 0, 0.15, 1, 0.25); box('#0ea5e9', 0, 0.6, 1, 0.25); }
        else if (t === TILE.OIL) { box('#0c0a12', 0, 0, 1, 1); box('#a78bfa', 0.55, 0.15, 0.3, 0.3); }
        else if (t === TILE.RUBBLE) { box('#a8a29e', 0.05, 0.55, 0.4, 0.4); box('#a8a29e', 0.55, 0.1, 0.4, 0.4); }
        else if (t === TILE.BEAM) { box('#fde68a', 0.35, 0, 0.3, 1); }
        else if (t === TILE.CHARGED) { box('#1e3a8a', 0, 0, 1, 1); box('#93c5fd', 0.35, 0.1, 0.3, 0.8); }
        else if (t === TILE.FLESH) { box('#be123c', 0, 0, 1, 1); box('#fda4af', 0.1, 0.4, 0.8, 0.2); }
        else if (t === TILE.PLATE && this.plateKnown(Math.round(px / scale), Math.round(py / scale))) { ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1); }
    },

    // Lantern Labyrinth: an eye on the rim of your light, pointing at the hidden Watcher.
    renderWatcherMarker(ox, oy) {
        const w = this.watcherWarning;
        if (!w || this.floorType !== 'labyrinth') return;
        const ctx = this.ctx, T = this.tileSize;
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const lx = (leader.visualX ?? leader.x) * T + ox + T / 2, ly = (leader.visualY ?? leader.y) * T + oy + T / 2;
        const dx = (w.x - leader.x), dy = (w.y - leader.y);
        const len = Math.hypot(dx, dy) || 1;
        // the Watcher is always within 6 tiles, so the eye sits on the rim of your light, facing it
        const rim = T * 3.5;
        const mx = lx + dx / len * rim, my = ly + dy / len * rim;
        const still = this.settings && this.settings.reduceMotion;
        const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(Date.now() * 0.012);
        ctx.save();
        ctx.translate(mx, my);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath(); ctx.arc(0, 0, T * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, T * 0.36, T * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, 0, T * 0.1, 0, Math.PI * 2); ctx.fill();
        // a small arrow on the rim, pointing at the Watcher
        const a = Math.atan2(dy / len, dx / len);
        ctx.rotate(a);
        ctx.fillStyle = '#fca5a5';
        ctx.beginPath(); ctx.moveTo(T * 0.72, 0); ctx.lineTo(T * 0.56, -T * 0.12); ctx.lineTo(T * 0.56, T * 0.12); ctx.closePath(); ctx.fill();
        ctx.restore();
    },

    // Floor-type overlays drawn over the map: ward links (Sealed Sanctum).
    renderFloorOverlay(ox, oy) {
        if (!this.floorType) return;
        const ctx = this.ctx, T = this.tileSize;
        const overlayFloor = this.currentFloor && this.currentFloor();
        if (overlayFloor && overlayFloor.renderOverlay) { // a floor's own art (cracks, floods, sight cones, cart paths)
            ctx.save(); overlayFloor.renderOverlay(this, ctx, ox, oy, T); ctx.restore();
        }
        const watcher = this.enemies.find(e => e.watcher && !e.dying && this.fog[e.y] && this.fog[e.y][e.x] === 2);
        if (watcher) { // a pale halo: it is held still while you look at it
            const wx = (watcher.visualX ?? watcher.x) * T + ox + T / 2, wy = (watcher.visualY ?? watcher.y) * T + oy + T / 2;
            const glow = ctx.createRadialGradient(wx, wy, T * 0.2, wx, wy, T * 0.9);
            glow.addColorStop(0, 'rgba(226, 232, 240, 0.35)'); glow.addColorStop(1, 'rgba(226, 232, 240, 0)');
            ctx.save(); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(wx, wy, T * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        const pillars = this.destructibles.filter(d => d.type === 'ward_pillar' && this.fog[d.y] && this.fog[d.y][d.x] === 2);
        if (pillars.length) {
            ctx.save();
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
            if (!(this.settings && this.settings.reduceMotion)) ctx.lineDashOffset = -Date.now() * 0.02;
            for (const p of pillars) {
                for (const e of this.enemies) {
                    if (e.dying || Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) > 3 || !this.fog[e.y] || this.fog[e.y][e.x] !== 2) continue;
                    ctx.beginPath();
                    ctx.moveTo(p.x * T + ox + T / 2, p.y * T + oy + T * 0.4);
                    ctx.lineTo((e.visualX ?? e.x) * T + ox + T / 2, (e.visualY ?? e.y) * T + oy + T / 2);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }
    },

    // Floor objects on a breakable tile that are not crates or barrels. Returns false for those.
    drawFloorObject(x, y, ox, oy, variant) {
        const d = this.destructibles.find(o => o.x === x && o.y === y);
        if (!d || (d.type !== 'puffcap' && d.type !== 'thornvine' && d.type !== 'bloodbloom' && d.type !== 'ward_pillar' && d.type !== 'brazier' && d.type !== 'bell' && d.type !== 'crystal' && d.type !== 'bones')) return false;
        const ctx = this.ctx, T = this.tileSize, px = x * T + ox, py = y * T + oy;
        ctx.drawImage(this.textures.floorCanvas, (variant % 4) * T, 0, T, T, px, py, T, T);
        ctx.save();
        if (d.type === 'bones') { // a skull on two crossed bones
            ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = T * 0.09; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(px + T * 0.18, py + T * 0.6); ctx.lineTo(px + T * 0.82, py + T * 0.86); ctx.moveTo(px + T * 0.82, py + T * 0.6); ctx.lineTo(px + T * 0.18, py + T * 0.86); ctx.stroke();
            ctx.fillStyle = '#f5f5f4'; ctx.beginPath(); ctx.arc(px + T * 0.5, py + T * 0.42, T * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(px + T * 0.4, py + T * 0.54, T * 0.2, T * 0.12);
            ctx.fillStyle = '#1c1917'; ctx.beginPath(); ctx.arc(px + T * 0.43, py + T * 0.42, T * 0.05, 0, Math.PI * 2); ctx.arc(px + T * 0.57, py + T * 0.42, T * 0.05, 0, Math.PI * 2); ctx.fill();
        } else if (d.type === 'bell') { // a bronze bell hung from a beam; a dent once struck
            ctx.fillStyle = '#57534e'; ctx.fillRect(px + T * 0.18, py + T * 0.12, T * 0.64, T * 0.08);
            ctx.fillStyle = '#b45309';
            ctx.beginPath(); ctx.moveTo(px + T * 0.5, py + T * 0.2);
            ctx.quadraticCurveTo(px + T * 0.28, py + T * 0.24, px + T * 0.28, py + T * 0.55);
            ctx.lineTo(px + T * 0.2, py + T * 0.74); ctx.lineTo(px + T * 0.8, py + T * 0.74); ctx.lineTo(px + T * 0.72, py + T * 0.55);
            ctx.quadraticCurveTo(px + T * 0.72, py + T * 0.24, px + T * 0.5, py + T * 0.2); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(px + T * 0.5, py + T * 0.8, T * 0.07, 0, Math.PI * 2); ctx.fill();
            if (d.hp < 2) { ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px + T * 0.4, py + T * 0.36); ctx.lineTo(px + T * 0.5, py + T * 0.5); ctx.lineTo(px + T * 0.44, py + T * 0.62); ctx.stroke(); }
        } else if (d.type === 'brazier') { // an iron bowl on legs; a flame once lit, cold ash before
            ctx.strokeStyle = '#57534e'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(px + T * 0.3, py + T * 0.9); ctx.lineTo(px + T * 0.42, py + T * 0.6); ctx.moveTo(px + T * 0.7, py + T * 0.9); ctx.lineTo(px + T * 0.58, py + T * 0.6); ctx.stroke();
            ctx.fillStyle = '#44403c';
            ctx.beginPath(); ctx.moveTo(px + T * 0.2, py + T * 0.5); ctx.lineTo(px + T * 0.8, py + T * 0.5); ctx.lineTo(px + T * 0.66, py + T * 0.66); ctx.lineTo(px + T * 0.34, py + T * 0.66); ctx.closePath(); ctx.fill();
            if (d.lit) {
                const f = this.settings && this.settings.reduceMotion ? 0 : Math.sin(Date.now() * 0.02 + x) * T * 0.04;
                ctx.fillStyle = '#f97316';
                ctx.beginPath(); ctx.moveTo(px + T * 0.28, py + T * 0.5); ctx.quadraticCurveTo(px + T * 0.5 + f, py + T * 0.05, px + T * 0.72, py + T * 0.5); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#fde68a';
                ctx.beginPath(); ctx.moveTo(px + T * 0.4, py + T * 0.5); ctx.quadraticCurveTo(px + T * 0.5 - f, py + T * 0.22, px + T * 0.6, py + T * 0.5); ctx.closePath(); ctx.fill();
            } else {
                ctx.fillStyle = '#78716c'; ctx.fillRect(px + T * 0.32, py + T * 0.46, T * 0.36, T * 0.05);
            }
        } else if (d.type === 'ward_pillar') { // a carved obelisk with a glowing rune; cracks show damage taken
            ctx.fillStyle = '#334155'; ctx.fillRect(px + T * 0.3, py + T * 0.12, T * 0.4, T * 0.78);
            ctx.fillStyle = '#475569'; ctx.fillRect(px + T * 0.22, py + T * 0.8, T * 0.56, T * 0.12);
            ctx.fillStyle = `rgba(125, 211, 252, ${0.65 + 0.25 * Math.sin(Date.now() * 0.004)})`;
            ctx.beginPath(); ctx.moveTo(px + T / 2, py + T * 0.28); ctx.lineTo(px + T * 0.6, py + T * 0.45); ctx.lineTo(px + T / 2, py + T * 0.62); ctx.lineTo(px + T * 0.4, py + T * 0.45); ctx.closePath(); ctx.fill();
            if (d.hp < 3) { ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px + T * 0.33, py + T * 0.2); ctx.lineTo(px + T * 0.45, py + T * 0.38); ctx.lineTo(px + T * 0.38, py + T * 0.55); ctx.stroke(); }
            if (d.hp < 2) { ctx.beginPath(); ctx.moveTo(px + T * 0.67, py + T * 0.6); ctx.lineTo(px + T * 0.55, py + T * 0.72); ctx.lineTo(px + T * 0.62, py + T * 0.86); ctx.stroke(); }
        } else if (d.type === 'crystal') { // three shards; a dark crack once hit
            for (const [bx, top, w, c] of [[0.3, 0.38, 0.12, '#7c3aed'], [0.7, 0.32, 0.12, '#0e7490'], [0.5, 0.1, 0.17, '#a5f3fc']]) {
                ctx.fillStyle = c;
                ctx.beginPath(); ctx.moveTo(px + T * bx, py + T * top); ctx.lineTo(px + T * (bx + w), py + T * (top + 0.2)); ctx.lineTo(px + T * (bx + w * 0.7), py + T * 0.88);
                ctx.lineTo(px + T * (bx - w * 0.7), py + T * 0.88); ctx.lineTo(px + T * (bx - w), py + T * (top + 0.2)); ctx.closePath(); ctx.fill();
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(px + T * 0.46, py + T * 0.28); ctx.lineTo(px + T * 0.46, py + T * 0.7); ctx.stroke();
            if (d.hp < 2) { ctx.strokeStyle = '#1e1b4b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + T * 0.36, py + T * 0.36); ctx.lineTo(px + T * 0.56, py + T * 0.5); ctx.lineTo(px + T * 0.42, py + T * 0.66); ctx.stroke(); }
        } else if (d.type === 'puffcap') { // a domed cap with pale spots
            const swell = this.settings && this.settings.reduceMotion ? 0 : Math.sin(Date.now() * 0.003 + x + y) * 1.2;
            ctx.fillStyle = '#e7e5c6'; ctx.fillRect(px + T * 0.44, py + T * 0.5, T * 0.12, T * 0.32);
            ctx.fillStyle = '#65a30d';
            ctx.beginPath(); ctx.ellipse(px + T / 2, py + T * 0.5, T * 0.32 + swell, T * 0.22 + swell * 0.6, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#ecfccb';
            for (const [sx, sy] of [[0.38, 0.42], [0.55, 0.36], [0.64, 0.46]]) { ctx.beginPath(); ctx.arc(px + T * sx, py + T * sy, 1.8, 0, Math.PI * 2); ctx.fill(); }
        } else if (d.type === 'thornvine') { // tangled stems with thorns; thinner once cut
            ctx.strokeStyle = d.hp < 2 ? '#3f6212' : '#4d7c0f'; ctx.lineWidth = d.hp < 2 ? 1.5 : 2.5;
            ctx.beginPath();
            ctx.moveTo(px + 3, py + T - 4); ctx.quadraticCurveTo(px + T * 0.4, py + T * 0.2, px + T - 3, py + T * 0.35);
            ctx.moveTo(px + 4, py + T * 0.3); ctx.quadraticCurveTo(px + T * 0.6, py + T * 0.9, px + T - 4, py + T - 3);
            ctx.stroke();
            ctx.fillStyle = '#d9f99d';
            for (const [tx, ty] of [[0.3, 0.55], [0.55, 0.32], [0.7, 0.7], [0.45, 0.75]]) {
                ctx.beginPath(); ctx.moveTo(px + T * tx, py + T * ty - 3); ctx.lineTo(px + T * tx + 2, py + T * ty + 1); ctx.lineTo(px + T * tx - 2, py + T * ty + 1); ctx.closePath(); ctx.fill();
            }
        } else { // bloodbloom: a five-petal red flower
            ctx.fillStyle = '#16a34a'; ctx.fillRect(px + T * 0.47, py + T * 0.5, T * 0.06, T * 0.36);
            ctx.fillStyle = '#e11d48';
            for (let k = 0; k < 5; k++) {
                const a = k * Math.PI * 2 / 5 - Math.PI / 2;
                ctx.beginPath(); ctx.arc(px + T / 2 + Math.cos(a) * T * 0.14, py + T * 0.42 + Math.sin(a) * T * 0.14, T * 0.1, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(px + T / 2, py + T * 0.42, T * 0.07, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        return true;
    },

    drawMinimap() {
        if (!this.mmCtx || !this.player || !this.map.length) return;
        const ctx = this.mmCtx;
        const size = this.minimapCanvas.width;
        const scale = size / Math.max(this.mapWidth, this.mapHeight);
        ctx.fillStyle = '#05070e';
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < this.mapHeight; y++) {
            for (let x = 0; x < this.mapWidth; x++) {
                const f = this.fog[y][x];
                if (f === 0) continue;
                const t = this.map[y][x];
                if (t === 0 || t === 9 || t === 10) continue;
                this.drawMinimapTile(ctx, t, f, x * scale, y * scale, scale);
            }
        }
        this.shrines.forEach(s => { if (this.fog[s.y][s.x] > 0) { ctx.fillStyle = s.type === 'black_market' ? '#f43f5e' : '#a855f7'; ctx.fillRect(s.x * scale - 1, s.y * scale - 1, scale + 2, scale + 2); } });
        this.enemies.forEach(e => {
            if (!e.dying && this.foeVisible(e)) { ctx.fillStyle = e.isBoss ? '#f97316' : '#fb7185'; ctx.fillRect(e.x * scale, e.y * scale, scale + 1, scale + 1); }
        });
        if (this.stairs && this.stairs.x >= 0 && this.fog[this.stairs.y][this.stairs.x] > 0) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(this.stairs.x * scale - 1, this.stairs.y * scale - 1, scale + 2, scale + 2);
        }
        if (this.floorState && this.floorState.pads) { // Rift Isles: pads, and found links as dotted lines
            const pads = this.floorState.pads, found = this.floorState.found || [];
            ctx.save(); ctx.setLineDash([2, 2]); ctx.lineWidth = 1;
            for (const [k, p] of Object.entries(pads)) {
                const [x, y] = k.split(',').map(Number);
                if (!this.fog[y] || this.fog[y][x] === 0) continue;
                ctx.fillStyle = p.color; ctx.fillRect(x * scale - 1, y * scale - 1, scale + 2, scale + 2);
                if (found.includes(p.pair)) {
                    const [tx, ty] = p.to.split(',').map(Number);
                    ctx.strokeStyle = p.color; ctx.beginPath(); ctx.moveTo(x * scale + scale / 2, y * scale + scale / 2); ctx.lineTo(tx * scale + scale / 2, ty * scale + scale / 2); ctx.stroke();
                }
            }
            ctx.restore();
        }
        const mmFloor = this.currentFloor && this.currentFloor();
        if (mmFloor && mmFloor.minimapOverlay) { ctx.save(); mmFloor.minimapOverlay(this, ctx, scale); ctx.restore(); }
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(this.player.x * scale - 1, this.player.y * scale - 1, scale + 2, scale + 2);
    },

    // [old] 
    // Divine Shield: a slowly turning gold bubble. Bone Armor: six orbiting bones and a bone-white bar.
    renderHeroShields(cx, cy) {
        const p = this.player, ctx = this.ctx, t = performance.now();
        if (p.immuneTurns > 0) {
            ctx.save();
            ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.55;
            ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 0.9; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -t * 0.02;
            ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
        if (p.boneShield > 0) {
            ctx.save(); ctx.fillStyle = '#e7e5e4';
            for (let i = 0; i < 6; i++) {
                const a = t * 0.002 + i * Math.PI / 3;
                ctx.save(); ctx.translate(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18 * 0.8); ctx.rotate(a);
                ctx.fillRect(-3, -1, 6, 2); ctx.beginPath(); ctx.arc(-3, 0, 1.6, 0, Math.PI * 2); ctx.arc(3, 0, 1.6, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
            const w = 24, frac = Math.max(0, Math.min(1, p.boneShield / (p.boneShieldMax || p.boneShield)));
            ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - w / 2, cy - 22, w, 3);
            ctx.fillStyle = '#e7e5e4'; ctx.fillRect(cx - w / 2, cy - 22, w * frac, 3);
            ctx.restore();
        }
    },

    triggerCameraShake(intensity, duration) {
        const scale = this.settings ? this.settings.shake : 1;
        if (scale <= 0 || this.calmMotion()) return; // Reduce Motion: no screen shake (spec 5.11)
        this.cameraShake.intensity = intensity * scale * ((this.fxMods && this.fxMods.shakeMul) || 1); // Tier IV+: harder
        this.cameraShake.duration = duration;
    },

    // Ranger aim overlay (spec 5.11): while hovering the map (or just after a tap shot), a faint teal
    // outline on tiles in range with a clear line, and a crosshair on every enemy you can hit.
    // Smoke clouds (grey haze) and holy zones, drawn over the floor
    renderFieldEffects(ox, oy) {
        const T = this.tileSize, ctx = this.ctx;
        const clouds = this.smokeClouds || [], zones = this.zones || [];
        if (!clouds.length && !zones.length) return;
        ctx.save();
        const t = Date.now() * 0.002;
        zones.forEach(z => {
            if (z.sanctuary) {
                // Sanctuary: soft gold over the tiles it covers (a Chebyshev square), only where they are in view
                ctx.fillStyle = `rgba(253, 224, 71, ${0.1 + 0.04 * Math.sin(t * 2)})`; ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
                let lit = 0;
                for (let y = z.y - z.r; y <= z.y + z.r; y++) for (let x = z.x - z.r; x <= z.x + z.r; x++) {
                    if (!this.fog[y] || this.fog[y][x] !== 2) continue;
                    ctx.fillRect(x * T + ox, y * T + oy, T, T); lit++;
                }
                if (lit > 0 && this.fog[z.y] && this.fog[z.y][z.x] === 2) ctx.strokeRect((z.x - z.r) * T + ox + 0.5, (z.y - z.r) * T + oy + 0.5, (z.r * 2 + 1) * T - 1, (z.r * 2 + 1) * T - 1);
                return;
            }
            if (z.acid) { if (this.fog[z.y] && this.fog[z.y][z.x] > 0) this.drawAcid(z, ox, oy); return; }
            if (z.poisonCloud) {
                // Poison cloud: sickly green with drifting bubbles, so it reads without colour too
                for (let y = z.y - z.r; y <= z.y + z.r; y++) for (let x = z.x - z.r; x <= z.x + z.r; x++) {
                    if (!this.fog[y] || this.fog[y][x] !== 2) continue;
                    ctx.fillStyle = `rgba(132, 204, 22, ${0.22 + 0.06 * Math.sin(t * 2 + x + y)})`;
                    ctx.fillRect(x * T + ox, y * T + oy, T, T);
                    ctx.strokeStyle = 'rgba(217, 249, 157, 0.7)';
                    for (let k = 0; k < 3; k++) {
                        const bx = x * T + ox + T * (0.25 + 0.25 * k), by = y * T + oy + T * (0.7 - ((t * 0.3 + k * 0.33 + (x + y) * 0.1) % 1) * 0.5);
                        ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2); ctx.stroke();
                    }
                }
                return;
            }
            ctx.fillStyle = z.burnFloor ? `rgba(249, 115, 22, ${0.3 + 0.1 * Math.sin(t * 3)})` : `rgba(250, 204, 21, ${0.12 + 0.05 * Math.sin(t * 2)})`; ctx.strokeStyle = z.burnFloor ? 'rgba(251, 146, 60, 0.7)' : 'rgba(253, 230, 138, 0.45)';
            for (let y = z.y - z.r; y <= z.y + z.r; y++) for (let x = z.x - z.r; x <= z.x + z.r; x++) {
                if (!this.fog[y] || this.fog[y][x] !== 2) continue;
                ctx.fillRect(x * T + ox, y * T + oy, T, T);
            }
            ctx.strokeRect((z.x - z.r) * T + ox + 0.5, (z.y - z.r) * T + oy + 0.5, (z.r * 2 + 1) * T - 1, (z.r * 2 + 1) * T - 1);
        });
        clouds.forEach(c => {
            for (let y = c.y - 1; y <= c.y + 1; y++) for (let x = c.x - 1; x <= c.x + 1; x++) {
                if (!this.fog[y] || this.fog[y][x] !== 2) continue;
                const a = 0.28 + 0.08 * Math.sin(t + x * 1.7 + y * 2.3);
                ctx.fillStyle = `rgba(156, 163, 175, ${a})`;
                ctx.beginPath(); ctx.arc((x + 0.5) * T + ox, (y + 0.5) * T + oy, T * 0.62, 0, Math.PI * 2); ctx.fill();
            }
        });
        ctx.restore();
    },

    // Spikes rising next turn: four corner ticks (a shape, not just a colour), pulsing unless Reduce Motion is on.
    drawSpikeWarning(px, py) {
        const T = this.tileSize, ctx = this.ctx;
        const calm = !!(this.settings && this.settings.reduceMotion);
        const pulse = calm ? 1 : 0.55 + 0.45 * Math.sin(this.fxNow() / 140);
        const m = 3, L = Math.max(5, Math.round(T * 0.22));
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [cx, cy, sx, sy] of [[px + m, py + m, 1, 1], [px + T - m, py + m, -1, 1], [px + m, py + T - m, 1, -1], [px + T - m, py + T - m, -1, -1]]) {
            ctx.moveTo(cx, cy + sy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * L, cy);
        }
        ctx.stroke();
        ctx.restore();
    },

    renderRangerAim(ox, oy) {
        const p = this.player;
        if (!p || p.classType !== 'ranger' || p.hp <= 0) return;
        if (!this.hoverTile && !(this.aimFlashUntil && Date.now() < this.aimFlashUntil)) return;
        const T = this.tileSize, R = this.getShotRange(), ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = 'rgba(45, 212, 191, 0.12)'; ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)'; ctx.lineWidth = 1;
        for (let y = p.y - R; y <= p.y + R; y++) {
            for (let x = p.x - R; x <= p.x + R; x++) {
                if (y < 0 || y >= this.mapHeight || x < 0 || x >= this.mapWidth) continue;
                if (x === p.x && y === p.y) continue;
                if (this.map[y][x] === 0 || this.fog[y][x] !== 2) continue;
                if (!this.hasClearLine(p.x, p.y, x, y)) continue;
                ctx.fillRect(x * T + ox, y * T + oy, T, T);
                ctx.strokeRect(x * T + ox + 0.5, y * T + oy + 0.5, T - 1, T - 1);
            }
        }
        ctx.strokeStyle = '#5eead4'; ctx.lineWidth = 2;
        for (const e of this.getShootTargets()) {
            const cx = (e.visualX + 0.5) * T + ox, cy = (e.visualY + 0.5) * T + oy, r = T * 0.35;
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - r - 4, cy); ctx.lineTo(cx - r + 3, cy); ctx.moveTo(cx + r - 3, cy); ctx.lineTo(cx + r + 4, cy);
            ctx.moveTo(cx, cy - r - 4); ctx.lineTo(cx, cy - r + 3); ctx.moveTo(cx, cy + r - 3); ctx.lineTo(cx, cy + r + 4);
            ctx.stroke();
        }
        ctx.restore();
    },

    // [old] 
    triggerHitFlash(entity) { entity.hitFlash = 1; if (entity.aware === false) { entity.aware = true; if (entity !== this.player) entity.alertUntil = this.fxNow() + 900; } if (entity.search) delete entity.search; },

    // [old] 
    triggerKnockback(entity, fromX, fromY, strength = 5) {
        const dx = entity.x - fromX, dy = entity.y - fromY;
        const dist = Math.hypot(dx, dy) || 1;
        entity.knockX = (dx / dist) * strength;
        entity.knockY = (dy / dist) * strength;
    },

    // [old] 
    resetGhostDelay(entity) { entity.ghostDelay = 300; },

    // [old] 
    updateEntityAnim(e, dt = 1000 / 60) {
        const s = dt / (1000 / 60);
        if (e.ghostHp === undefined) e.ghostHp = e.hp;
        e.hitFlash = Math.max(0, (e.hitFlash || 0) - 0.08 * s);
        const damp = Math.pow(0.8, s);
        e.knockX = (e.knockX || 0) * damp; if (Math.abs(e.knockX) < 0.05) e.knockX = 0;
        e.knockY = (e.knockY || 0) * damp; if (Math.abs(e.knockY) < 0.05) e.knockY = 0;
        if (e.ghostHp > e.hp) {
            e.ghostDelay = (e.ghostDelay || 0) - dt;
            if (e.ghostDelay <= 0) e.ghostHp = Math.max(e.hp, e.ghostHp - e.maxHp * 0.025 * s);
        } else {
            e.ghostHp = e.hp;
        }
    },

    // [old] 
    spawnBloodParticles(x, y, color) { for(let i=0;i<8;i++) this.particles.push({x:(x+0.5)*this.tileSize,y:(y+0.5)*this.tileSize,vx:(Math.random()-0.5)*5,vy:(Math.random()-0.5)*5,z:1,vz:Math.random()*2,gravity:0.18,bounce:0.3,friction:0.9,life:1,decay:0.04+Math.random()*0.08,color,size:Math.random()*3+2,type:'dust'}); },

    // [old] 
    spawnGoldSparkles(x, y) { for(let i=0;i<12;i++) this.particles.push({x:(x+0.5)*this.tileSize,y:(y+0.5)*this.tileSize,vx:(Math.random()-0.5)*3,vy:(Math.random()-0.7)*4,life:1,decay:0.03+Math.random()*0.05,color:'#fef08a',size:Math.random()*4+1,type:'dust'}); },

    // [old] 
    spawnLevelUpParticles() { for(let i=0;i<40;i++) this.particles.push({x:(this.player.x+0.5)*this.tileSize,y:(this.player.y+0.5)*this.tileSize,vx:(Math.random()-0.5)*6,vy:-Math.random()*5-2,life:1.2,decay:0.03,color:'#eab308',size:Math.random()*4+2,type:'dust'}); },

    // [old] 
    spawnDamageNumber(x, y, text, color) { if (text === '-0') return; /* a fully blocked hit shows IMMUNE or nothing */ this.particles.push({x:(x+0.5)*this.tileSize+(Math.random()-0.5)*10,y:y*this.tileSize,vx:(Math.random()-0.5)*1.4,vy:-1.4,life:1,decay:0.025,color,text,type:'text',scale:1.8}); },

    // [old] 
    spawnSparks(x, y) {
        for (let i = 0; i < 10; i++) {
            const angle = Math.random() * Math.PI * 2; const spd = 2 + Math.random() * 3;
            this.particles.push({ x: (x+0.5)*this.tileSize, y: (y+0.5)*this.tileSize, vx: Math.cos(angle)*spd, vy: Math.sin(angle)*spd, z: 2, vz: Math.random()*2, gravity: 0.25, bounce: 0.5, friction: 0.94, life: 0.6, decay: 0.05, color: '#fef9c3', size: Math.random()*2+1, type: 'dust' });
        }
    },

    // [old] 
    spawnShards(x, y, color) {
        const cx = (x+0.5)*this.tileSize, cy = (y+0.5)*this.tileSize;
        for (let i = 0; i < 10; i++) {
            const angle = Math.random() * Math.PI * 2; const spd = 1 + Math.random() * 3;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(angle)*spd, vy: Math.sin(angle)*spd, z: 2, vz: Math.random()*2+1, gravity: 0.2, bounce: 0.35, friction: 0.92, life: 1, decay: 0.025, color, size: Math.random()*3+2, rot: Math.random()*Math.PI, rotSpeed: (Math.random()-0.5)*0.3, type: 'dust' });
        }
    },

    // [old] 
    spawnDeathBurst(enemy) {
        const cx = (enemy.x+0.5)*this.tileSize, cy = (enemy.y+0.5)*this.tileSize;
        for (let i = 0; i < 20; i++) {
            const angle = Math.random() * Math.PI * 2; const spd = 1 + Math.random() * 4;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(angle)*spd, vy: Math.sin(angle)*spd, z: 0, vz: Math.random()*3+1, gravity: 0.15, bounce: 0.4, friction: 0.9, life: 1, decay: 0.02+Math.random()*0.02, color: enemy.color, size: Math.random()*3+2, type: 'dust' });
        }
    },

    // Ranger shot (spec 5.11): a teal streak at ~25 ms per tile with a fading trail; sparks on arrival.
    // Visual only: the hit was already resolved when the shot was taken.
    spawnArrowShot(fromX, fromY, toX, toY) {
        const T = this.tileSize, tiles = Math.max(1, Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY)));
        this.particles.push({ type: 'arrow', x: (fromX + 0.5) * T, y: (fromY + 0.5) * T, sx: (fromX + 0.5) * T, sy: (fromY + 0.5) * T,
            tx: (toX + 0.5) * T, ty: (toY + 0.5) * T, hitX: toX, hitY: toY, t: 0, dur: 25 * tiles, life: 1, color: '#2dd4bf' });
    },

    // Point-blank shot: a short puff at the target, no flight
    spawnPointBlankPuff(x, y) {
        this.particles.push({ type: 'puff', x: (x + 0.5) * this.tileSize, y: (y + 0.5) * this.tileSize, r: 4, vr: 1.6, life: 0.8, decay: 0.08, color: '#99f6e4' });
    },

    // [old] 
    spawnAttackSwipe(fromX, fromY, toX, toY) {
        const angle = Math.atan2(toY - fromY, toX - fromX);
        const cx = (fromX + (toX-fromX)*0.6 + 0.5) * this.tileSize;
        const cy = (fromY + (toY-fromY)*0.6 + 0.5) * this.tileSize;
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.15, color: '#e2e8f0', type: 'swipe', angle });
    },

    // [old] 
    spawnCastWindup(caster) {
        const tx = (caster.x+0.5)*this.tileSize, ty = (caster.y+0.5)*this.tileSize;
        for (let i = 0; i < 10; i++) {
            const angle = Math.random() * Math.PI * 2; const dist = 30 + Math.random() * 20;
            this.particles.push({ x: tx+Math.cos(angle)*dist, y: ty+Math.sin(angle)*dist, tx, ty, life: 1, decay: 0.05, color: '#f97316', type: 'converge', speed: 3 });
        }
    },

    // [old] 
    spawnFootstepDust(x, y) {
        for (let i = 0; i < 3; i++) {
            this.particles.push({ x: (x+0.5)*this.tileSize+(Math.random()-0.5)*10, y: (y+0.7)*this.tileSize, vx: (Math.random()-0.5)*0.6, vy: -0.2-Math.random()*0.2, life: 0.6, decay: 0.06+Math.random()*0.05, color: 'rgba(210,210,220,0.5)', size: Math.random()*2+1, type: 'dust' });
        }
    },

    // [old] 
    spawnLevelUpShatter() {
        const cx = this.canvas.width/2, cy = this.canvas.height/2;
        for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2; const spd = 2 + Math.random() * 6;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(angle)*spd, vy: Math.sin(angle)*spd, life: 1, decay: 0.03, color: '#eab308', size: Math.random()*3+2, type: 'dust', friction: 0.96, screenSpace: true });
        }
    },

    // Boss bomb detonation. Everything is impulse-driven: each piece gets one initial velocity
    // kick outward, then gravity/drag/wall-bounces take over (no scripted paths).
    spawnBossExplosion(enemy) {
        const ts = this.tileSize;
        const cx = (enemy.visualX + 0.5) * ts, cy = (enemy.visualY + 0.5) * ts;
        const color = enemy.color || '#f97316';

        // Radial impulse on what's already flying (like an Area applying impulses to bodies in range)
        const R = ts * 5;
        this.particles.forEach(p => {
            if (p.screenSpace || p.vx === undefined) return;
            const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
            if (d > 0 && d < R) { const k = (1 - d / R) * 6; p.vx += (dx / d) * k; p.vy += (dy / d) * k; }
        });

        this.particles.push({ x: 0, y: 0, life: 1, decay: 0.07, color: '#fffbeb', type: 'screenflash', screenSpace: true });
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.03, type: 'fireball', r: 10, vr: 7 });
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.028, color: '#fde68a', type: 'ring', r: 12, vr: 7 });
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.02, color, type: 'ring', r: 6, vr: 4.5 });
        this.particles.push({ x: cx, y: cy + 4, life: 1, decay: 0.0025, color: '#0b0b0f', type: 'splat', r: ts * 1.3, squash: 0.6 });

        // Heavy debris chunks: tumble, bounce on the floor (z) and off walls (x/y)
        for (let i = 0; i < 34; i++) {
            const a = Math.random() * Math.PI * 2, spd = 3 + Math.random() * 6;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, z: 10, vz: 3 + Math.random() * 5,
                gravity: 0.35, bounce: 0.45, friction: 0.95, collide: true, restitution: 0.55,
                life: 1.4, decay: 0.012 + Math.random() * 0.01, color: i % 4 === 0 ? '#1f2937' : color, size: Math.random() * 4 + 3,
                rot: Math.random() * Math.PI, rotSpeed: (Math.random() - 0.5) * 0.5, type: 'dust' });
        }
        // Embers: light and fast, they rise then drift down
        for (let i = 0; i < 40; i++) {
            const a = Math.random() * Math.PI * 2, spd = 2 + Math.random() * 7;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, z: 6, vz: 4 + Math.random() * 6,
                gravity: 0.18, bounce: 0.2, friction: 0.9, collide: true, restitution: 0.4,
                life: 1.2, decay: 0.015 + Math.random() * 0.02, color: ['#fef08a', '#fdba74', '#f97316', '#ef4444'][i % 4], size: Math.random() * 2 + 1, type: 'dust' });
        }
        // Smoke: billows outward, slows, grows, and fades
        for (let i = 0; i < 16; i++) {
            const a = Math.random() * Math.PI * 2, spd = 0.6 + Math.random() * 1.6;
            this.particles.push({ x: cx + Math.cos(a) * 8, y: cy + Math.sin(a) * 8, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.3,
                friction: 0.95, life: 1.3, decay: 0.012 + Math.random() * 0.008, color: 'rgba(55,48,63,0.6)', size: 6 + Math.random() * 6, type: 'puff' });
        }
    },

    // Which enemies burst wet (flesh, slime, water, magma) vs. pop dry (bone, iron, spirit)
    deathStyleFor(enemy) {
        const wet = ['goblin_scout', 'savage_orc', 'lava_orc', 'fire_elemental', 'drowned_husk', 'mimic', 'void_spawn', 'molten_behemoth'];
        return wet.includes(enemy.codexKey) ? 'splash' : 'pop';
    },

    // Enemy death "pop" moment: impulse-driven debris that collides with walls, a shock ring,
    // and (for wet deaths) droplets that leave splats where they land.
    spawnEnemyDeathFx(enemy) {
        const ts = this.tileSize;
        const cx = (enemy.visualX + 0.5) * ts, cy = (enemy.visualY + 0.5) * ts;
        const big = !!(enemy.isBoss || enemy.isChampion);
        const style = this.deathStyleFor(enemy);
        const color = enemy.color || '#e2e8f0';
        const mult = big ? 2 : (enemy.elite ? 1.4 : 1);

        this.particles.push({ x: cx, y: cy, life: 1, decay: big ? 0.035 : 0.07, color, type: 'ring', r: 6, vr: big ? 3.2 : 2.2 });
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.12, color: '#ffffff', type: 'flash', r: big ? 26 : 16 });

        if (style === 'splash') {
            const n = Math.round(18 * mult);
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, spd = 1.2 + Math.random() * 3.2 * (big ? 1.4 : 1);
                this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, z: 4, vz: 2 + Math.random() * 3.5,
                    gravity: 0.32, bounce: 0, friction: 0.93, collide: true, restitution: 0.25, splat: true,
                    life: 1, decay: 0.012, color, size: Math.random() * 3 + 2, type: 'droplet' });
            }
        } else {
            const n = Math.round(14 * mult);
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, spd = 2 + Math.random() * 4 * (big ? 1.3 : 1);
                this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, z: 6, vz: 1 + Math.random() * 3,
                    gravity: 0.28, bounce: 0.45, friction: 0.92, collide: true, restitution: 0.6,
                    life: 1, decay: 0.02 + Math.random() * 0.02, color: i % 3 === 0 ? '#f8fafc' : color, size: Math.random() * 3 + 2,
                    rot: Math.random() * Math.PI, rotSpeed: (Math.random() - 0.5) * 0.4, type: 'dust' });
            }
            for (let i = 0; i < 6 * mult; i++) {
                const a = Math.random() * Math.PI * 2, spd = 0.3 + Math.random() * 0.6;
                this.particles.push({ x: cx + (Math.random() - 0.5) * 10, y: cy + (Math.random() - 0.5) * 10, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.4,
                    life: 0.9, decay: 0.03, color: 'rgba(226,232,240,0.55)', size: Math.random() * 4 + 3, type: 'puff' });
            }
        }
    },

    // Player death: the sprite breaks into its own pixels, which drift upward and fade,
    // dissolving top-down. Each block is a particle with a start delay and a buoyant impulse.
    spawnPlayerDissolve() {
        const ts = this.tileSize;
        const sheet = this.playerSprites.getSheet(this.getPlayerRenderColor());
        const frame = sheet[this.player.facing || 'down'][0];
        const left = this.player.visualX * ts + (this.player.knockX || 0);
        const top = this.player.visualY * ts + (this.player.knockY || 0);
        let data = null;
        try { data = frame.getContext('2d').getImageData(0, 0, frame.width, frame.height).data; } catch (e) { data = null; }
        const block = 3, sx = ts / frame.width, sy = ts / frame.height;
        const cx = left + ts / 2, cy = top + ts / 2;
        for (let by = 0; by < frame.height; by += block) {
            for (let bx = 0; bx < frame.width; bx += block) {
                let color = this.getPlayerRenderColor();
                if (data) {
                    const i = ((Math.min(frame.height - 1, by + 1)) * frame.width + Math.min(frame.width - 1, bx + 1)) * 4;
                    if (data[i + 3] < 60) continue;
                    color = `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`;
                }
                const px = left + bx * sx, py = top + by * sy;
                const out = Math.atan2(py - cy, px - cx);
                this.particles.push({ x: px, y: py, vx: Math.cos(out) * 0.4 + (Math.random() - 0.5) * 0.3, vy: -0.2 - Math.random() * 0.3,
                    lift: 0.035 + Math.random() * 0.03, sway: Math.random() * Math.PI * 2,
                    delay: Math.floor((by / frame.height) * 45 + Math.random() * 10),
                    life: 1, decay: 0.011 + Math.random() * 0.008, color, size: block * sx, type: 'fragment' });
            }
        }
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.025, color: '#fb7185', type: 'ring', r: 8, vr: 2.6 });
        this.particles.push({ x: cx, y: cy, life: 1, decay: 0.06, color: '#ffffff', type: 'flash', r: 30 });
    },

    // Axis-separated tile collision for debris: moving into a wall tile reflects and damps
    // that velocity component (restitution), so bursts bounce off walls instead of passing through.
    collideParticleWithWalls(p, s = 1) {
        const ts = this.tileSize;
        const solid = (wx, wy) => {
            const row = this.map[Math.floor(wy / ts)];
            const tile = row ? row[Math.floor(wx / ts)] : undefined;
            return tile === undefined || tile === 0;
        };
        const r = p.restitution !== undefined ? p.restitution : 0.5;
        const nx = p.x + (p.vx || 0) * s;
        if (solid(nx, p.y)) p.vx = -(p.vx || 0) * r; else p.x = nx;
        const ny = p.y + (p.vy || 0) * s;
        if (solid(p.x, ny)) p.vy = -(p.vy || 0) * r; else p.y = ny;
    },

    // [old] 
    startLevelTransition(onMidpoint) {
        this.transition = { phase: 'out', progress: 0, cx: this.canvas.width/2, cy: this.canvas.height/2, onMidpoint };
    },

    // [old] 
    updateParticles(dt = 1000 / 60) {
        const s = dt / (1000 / 60);
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            if (p.type === 'projectile') {
                const dx = p.tx - p.x; const dy = p.ty - p.y;
                const dist = Math.hypot(dx, dy);
                p.trailTimer = (p.trailTimer || 0) - s;
                if (p.trailTimer <= 0) {
                    this.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.6, decay: 0.07, color: p.color, size: 3, type: 'trail' });
                    p.trailTimer = 2;
                }
                const step = 8 * s;
                if (dist < Math.max(5, step)) { p.life = 0; if(p.cb) p.cb(); }
                else { p.x += (dx/dist)*step; p.y += (dy/dist)*step; }
            } else if (p.type === 'arrow') {
                p.t += dt;
                const k = Math.min(1, p.t / p.dur);
                p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k;
                this.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.5, decay: 0.09, color: p.color, size: 2, type: 'trail' });
                if (k >= 1) { p.life = 0; this.spawnSparks(p.hitX, p.hitY); }
            } else if (p.type === 'puff') {
                p.r += p.vr * s; p.vr *= Math.pow(0.9, s); p.life -= p.decay * s;
            } else if (p.type === 'converge') {
                const dx = p.tx - p.x, dy = p.ty - p.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 2) { const step = Math.min(dist, p.speed * s); p.x += (dx/dist)*step; p.y += (dy/dist)*step; }
                p.life -= p.decay * s;
            } else if (p.type === 'text') {
                p.x += p.vx * s; p.y += p.vy * s; p.vy += 0.015 * s; p.life -= p.decay * s;
                p.scale = p.scale !== undefined ? Math.max(1, p.scale - 0.06 * s) : 1;
            } else if (p.type === 'fireball') {
                p.r += p.vr * s; p.vr *= Math.pow(0.86, s); p.life -= p.decay * s;
            } else if (p.type === 'swipe' || p.type === 'flash' || p.type === 'splat' || p.type === 'screenflash') {
                p.life -= p.decay * s;
            } else if (p.type === 'ring') {
                p.r += p.vr * s; p.vr *= Math.pow(0.94, s); p.life -= p.decay * s;
            } else if (p.type === 'fragment') {
                if (p.delay > 0) { p.delay -= s; continue; }
                p.sway += 0.12 * s;
                p.vy -= p.lift * s;                   // buoyant: the soul rises
                p.vx = p.vx * Math.pow(0.97, s) + Math.sin(p.sway) * 0.05 * s;
                p.x += p.vx * s; p.y += p.vy * s;
                p.size = Math.max(0.5, p.size * Math.pow(0.992, s));
                p.life -= p.decay * s;
            } else {
                if (p.collide) this.collideParticleWithWalls(p, s);
                else { p.x += (p.vx || 0) * s; p.y += (p.vy || 0) * s; }
                if (p.gravity) {
                    p.vz = (p.vz || 0) - p.gravity * s;
                    p.z = (p.z || 0) + p.vz * s;
                    if (p.z < 0) {
                        if (p.splat) {
                            // Droplet hits the floor: leave a splat decal in its place
                            this.particles.push({ x: p.x, y: p.y, life: 1, decay: 0.006, color: p.color, type: 'splat', r: p.size * (0.9 + Math.random() * 0.8), squash: 0.5 + Math.random() * 0.2 });
                            p.life = 0;
                        }
                        p.z = 0; p.vz *= -(p.bounce || 0); if (Math.abs(p.vz) < 0.3) p.vz = 0;
                    }
                }
                if (p.type === 'puff') p.size += 0.15 * s;
                if (p.friction) { const f = Math.pow(p.friction, s); p.vx *= f; p.vy *= f; }
                else if (p.type === 'dust') { p.vy += 0.08 * s; }
                if (p.rot !== undefined) p.rot += (p.rotSpeed || 0) * s;
                p.life -= p.decay * s;
            }
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    },
};
