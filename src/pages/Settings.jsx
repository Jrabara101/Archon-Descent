import { useRef, useState } from 'react';
import { Download, Upload, ExternalLink } from 'lucide-react';
import { useMeta } from '../bridge/engine.js';
import { PageShell } from '../components/ui.jsx';
import { GAME_VERSION } from '../game/data.js';
import { FAIR_PLAY_PITCH, SITE_CONFIG, getSupportLinks, getCommunityLinks } from '../game/siteConfig.js';

function Range({ id, label, value, onChange, min = 0, max = 100, step = 5, format = v => `${v}%` }) {
    return (
        <div className="setting">
            <label htmlFor={id} className="setting__label">{label}</label>
            <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
            <output htmlFor={id} className="setting__value num">{format(value)}</output>
        </div>
    );
}

function Toggle({ id, label, hint, checked, onChange }) {
    return (
        <div className="setting setting--toggle">
            <label htmlFor={id} className="setting__label">{label}{hint && <span className="setting__hint">{hint}</span>}</label>
            <input id={id} type="checkbox" role="switch" className="switch" checked={!!checked} onChange={e => onChange(e.target.checked)} />
        </div>
    );
}

const CONTROLS = [
    ['Move', 'WASD / arrow keys, tap a tile, D-pad'],
    ['Diagonal', 'Press two together (W+D), or numpad 7 9 1 3'],
    ['Wait a turn', 'Space'],
    ['Class abilities', '1, 4 and 5 (ultimate)'],
    ['Health / mana potion', '2 or Q / 3 or E'],
    ['Camera & zoom', 'Z focus/unfocus (drag to pan) · + / - / 0 or wheel to zoom'],
    ['Party leader & mode', 'V switch active leader · G toggle Follow / Search dungeon'],
    ['Pause', 'Esc or P, Start on a gamepad'],
    ['Gamepad', 'A ability · Y second ability · RB ultimate · B/X potions'],
];

export function SettingsBody({ inRun = false }) {
    const { settings, engine } = useMeta();
    const fileRef = useRef(null);
    const [status, setStatus] = useState(null);
    if (!engine) return null;
    const set = patch => engine.updateSettings(patch);
    const supportLinks = getSupportLinks();
    const communityLinks = getCommunityLinks();

    const onImport = async e => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        setStatus(await engine.importSaveData(file));
    };

    return (
            <div className={`settings-grid${inRun ? ' settings-grid--compact' : ''}`}>
                <section className="panel">
                    <h2 className="panel__title">Sound</h2>
                    <Range id="set-sfx" label="Effects volume" value={Math.round(settings.sfx * 100)} onChange={v => set({ sfx: v / 100 })} />
                    <Range id="set-music" label="Music volume" value={Math.round(settings.music * 100)} onChange={v => set({ music: v / 100 })} />
                </section>

                <section className="panel">
                    <h2 className="panel__title">Display</h2>
                    <Range id="set-shake" label="Screen shake" value={Math.round(settings.shake * 100)} onChange={v => set({ shake: v / 100 })} />
                    <Range id="set-uiscale" label="Interface size" min={80} max={130} step={10} value={Math.round((settings.uiScale || 1) * 100)} onChange={v => set({ uiScale: v / 100 })} />
                    <Toggle id="set-colorblind" label="Colorblind-safe rarity colors" checked={settings.colorblind} onChange={v => set({ colorblind: v })} />
                    <Toggle id="set-motion" label="Reduce motion" hint="Turns off menu animations, screen shake and hit-stop, and softens dashes." checked={settings.reduceMotion} onChange={v => set({ reduceMotion: v })} />
                    <Toggle id="set-vibration" label="Vibration" hint="Short buzzes on phones when you step on spikes or lava, or fall." checked={settings.vibration !== false} onChange={v => set({ vibration: v })} />
                </section>

                <section className="panel">
                    <h2 className="panel__title">Gameplay</h2>
                    <Toggle id="set-story" label="Story mode" hint="Lore beats as you descend, and an ending." checked={settings.storyMode} onChange={v => set({ storyMode: v })} />
                    <Toggle id="set-tips" label="First-time tips" checked={settings.showTutorialTips} onChange={v => set({ showTutorialTips: v })} />
                    <Toggle id="set-manual-ult" label="Let me call companion ultimates" hint="Companion ultimates wait for you (C key or the party button) instead of firing when the gauge fills." checked={settings.manualCompanionUlt} onChange={v => set({ manualCompanionUlt: v })} />
                    <Toggle id="set-guide" label="Pre-run guide" hint="Show the How to Play briefing before each new descent." checked={settings.showHowToPlay !== false} onChange={v => set({ showHowToPlay: v })} />
                    <div className="setting">
                        <label htmlFor="set-touch" className="setting__label">Touch controls</label>
                        <select id="set-touch" value={settings.touchControls || 'auto'} onChange={e => set({ touchControls: e.target.value })}>
                            <option value="auto">Show on touch screens</option>
                            <option value="on">Always show</option>
                            <option value="off">Never show</option>
                        </select>
                    </div>
                </section>

                {!inRun && <section className="panel">
                    <h2 className="panel__title">Save data</h2>
                    <p className="panel__text">Export your souls, unlocks and history to a file, or load one from another device.</p>
                    <div className="row">
                        <button className="btn" onClick={() => engine.exportSaveData()}><Download size={16} aria-hidden="true" /> Export save</button>
                        <button className="btn" onClick={() => fileRef.current && fileRef.current.click()}><Upload size={16} aria-hidden="true" /> Import save</button>
                        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
                    </div>
                    {status && <p className={status.ok ? 'ok' : 'warn'} role="status">{status.message}</p>}
                </section>}

                {!inRun && <section className="panel" data-about-panel>
                    <h2 className="panel__title">About &amp; privacy</h2>
                    <p className="panel__text"><strong>Archon's Descent v{GAME_VERSION}</strong> — {FAIR_PLAY_PITCH}</p>
                    <p className="panel__text">Zero cookies, zero tracking profiles, zero ads. When enabled on the web, the game sends only anonymous counters (page visits, runs started or ended, and depth brackets) to GoatCounter. Never sent offline or in the Android app.</p>
                    <Toggle id="set-analytics" label="Anonymous usage stats" hint="Counts page visits, runs and depth reached with zero cookies. Off automatically offline and in the Android app." checked={settings.analytics !== false} onChange={v => set({ analytics: v })} />
                    <div className="about-links">
                        {supportLinks.map(l => (
                            <a key={l.id} className="btn" href={l.url} target="_blank" rel="noopener noreferrer">{l.label} <ExternalLink size={14} aria-hidden="true" /></a>
                        ))}
                        {communityLinks.map(l => (
                            <a key={l.id} className="btn" href={l.url} target="_blank" rel="noopener noreferrer">{l.label} <ExternalLink size={14} aria-hidden="true" /></a>
                        ))}
                        <a className="btn btn--ghost" href={SITE_CONFIG.repoUrl} target="_blank" rel="noopener noreferrer">GitHub <ExternalLink size={14} aria-hidden="true" /></a>
                    </div>
                </section>}

                <section className="panel panel--wide">
                    <h2 className="panel__title">Controls</h2>
                    <dl className="controls">
                        {CONTROLS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                    </dl>
                </section>
            </div>
    );
}

export default function Settings() {
    return (
        <PageShell title="Settings" className="settings-page">
            <SettingsBody />
        </PageShell>
    );
}
