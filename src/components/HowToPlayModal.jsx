import { useMemo, useState } from 'react';
import { Monitor, Smartphone, Gamepad2, Swords, ShieldAlert, Backpack, Trophy } from 'lucide-react';
import { useMeta } from '../bridge/engine.js';
import { Modal, GameIcon } from './ui.jsx';
import { ALL_CLASSES, CLASS_INFO, PLAYER_COLORS } from '../game/data.js';
import { SKILL_ICON_ART } from '../game/skillArt.js';
import SkillGlyph from './SkillGlyph.jsx';
import {
    detectDefaultGuidePlatform,
    GUIDE_TABS,
    GUIDE_CONTROLS,
    CLASS_SKILL_GUIDES,
    CLASS_BASIC_ATTACKS,
    CLASS_STARTER_PASSIVE,
    GUIDE_HUB_NOTE,
    GUIDE_POTIONS,
    GUIDE_ENEMIES,
    GUIDE_INVENTORY,
    guideWin,
} from '../game/guideData.js';

const TAB_ICONS = {
    controls: Gamepad2,
    enemies: ShieldAlert,
    inventory: Backpack,
    win: Trophy,
};

function GuideSkillIcon({ classType, slotIndex }) {
    const set = SKILL_ICON_ART[classType];
    const art = set && set.icons[slotIndex];
    if (!art) return null;
    return (
        <span className="guide__skill-icon" style={{ '--skill-accent': set.accent }} aria-hidden="true">
            <svg className="skill-svg" viewBox="0 0 24 24" focusable="false">
                <g className={`skill-art skill-motion-${art.motion}`} dangerouslySetInnerHTML={{ __html: art.svg }} />
            </svg>
        </span>
    );
}

function ControlsTab({ platform, skillClass, onSelectClass }) {
    const controls = GUIDE_CONTROLS[platform] || GUIDE_CONTROLS.pc;
    const skills = CLASS_SKILL_GUIDES[skillClass] || CLASS_SKILL_GUIDES.warrior;
    const classInfo = CLASS_INFO[skillClass] || CLASS_INFO.warrior;

    return (
        <div className="guide__section">
            <div className="guide__block">
                <h3 className="guide__heading">
                    {platform === 'android' ? 'Android & Touch Controls' : 'PC & Website Controls'}
                </h3>
                <ul className="guide__controls">
                    {controls.map(row => (
                        <li key={row.action} className="guide__control-row">
                            <span className="guide__keys">
                                {row.keys.map(k => <kbd key={k} className="kbd">{k}</kbd>)}
                            </span>
                            <span className="guide__control-text">
                                <strong>{row.action}</strong>
                                {row.note && <span className="guide__note">{row.note}</span>}
                            </span>
                        </li>
                    ))}
                </ul>
                {platform === 'pc' && (
                    <div className="guide__gamepad">
                        <span className="guide__gamepad-label"><Gamepad2 size={14} aria-hidden="true" /> Gamepad:</span>
                        {GUIDE_CONTROLS.gamepad.map(g => (
                            <span key={g.action} className="guide__gamepad-item">
                                <kbd className="kbd kbd--sm">{g.keys.join(' / ')}</kbd> {g.action}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <div className="guide__block">
                <div className="guide__skills-head">
                    <h3 className="guide__heading">
                        Skills per Button · <span style={{ color: PLAYER_COLORS[skillClass] }}>{classInfo.name}</span>
                    </h3>
                    <div className="guide__classes" role="group" aria-label="Preview class skills">
                        {ALL_CLASSES.map(cls => (
                            <button
                                key={cls}
                                type="button"
                                className={`guide__cls-btn${cls === skillClass ? ' guide__cls-btn--on' : ''}`}
                                style={{ '--cls': PLAYER_COLORS[cls] }}
                                aria-pressed={cls === skillClass}
                                onClick={() => onSelectClass(cls)}
                            >
                                {CLASS_INFO[cls].name}
                            </button>
                        ))}
                    </div>
                </div>

                <p className="guide__note guide__basic-attack">
                    <strong>Basic attack:</strong> {CLASS_BASIC_ATTACKS[skillClass] || CLASS_BASIC_ATTACKS.default}
                </p>

                <ul className="guide__skills">
                    {skills.map(s => (
                        <li key={s.name} className="guide__skill">
                            <GuideSkillIcon classType={skillClass} slotIndex={s.slotIndex} />
                            <div className="guide__skill-info">
                                <div className="guide__skill-title">
                                    <kbd className="kbd kbd--key">{s.hotkey}</kbd>
                                    <strong>{s.name}</strong>
                                    {s.unlockLevel && <span className="chip chip--gold">Lv {s.unlockLevel} Ultimate</span>}
                                    <span className="guide__skill-meta num">
                                        {s.mpCost > 0 ? `${s.mpCost} MP` : 'No MP'} · {s.cooldown}t CD
                                    </span>
                                </div>
                                <p className="guide__skill-desc">{s.desc}</p>
                            </div>
                        </li>
                    ))}
                    {CLASS_STARTER_PASSIVE[skillClass] && (
                        <li className="guide__skill guide__skill--passive">
                            <span className="guide__skill-icon" style={{ '--skill-accent': (SKILL_ICON_ART[skillClass] || {}).accent }} aria-hidden="true">
                                <SkillGlyph id={CLASS_STARTER_PASSIVE[skillClass].id} cls={skillClass} className="" />
                            </span>
                            <div className="guide__skill-info">
                                <div className="guide__skill-title">
                                    <kbd className="kbd kbd--key">P</kbd>
                                    <strong>{CLASS_STARTER_PASSIVE[skillClass].name}</strong>
                                    <span className="guide__skill-meta">Starter passive · always on</span>
                                </div>
                                <p className="guide__skill-desc">{CLASS_STARTER_PASSIVE[skillClass].desc}</p>
                            </div>
                        </li>
                    )}
                </ul>
                <p className="guide__note guide__hub-note">{GUIDE_HUB_NOTE}</p>

                <ul className="guide__potions">
                    {GUIDE_POTIONS.map(p => (
                        <li key={p.name} className="guide__potion">
                            <span className="guide__potion-icon" aria-hidden="true"><GameIcon glyph={p.icon} /></span>
                            <div className="guide__skill-info">
                                <div className="guide__skill-title">
                                    <kbd className="kbd kbd--key">{platform === 'android' ? p.touchLabel : p.hotkey}</kbd>
                                    <strong>{p.name}</strong>
                                    <span className="chip chip--haste">Free action</span>
                                </div>
                                <p className="guide__skill-desc">{p.desc}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

function CardGrid({ cards, footer }) {
    return (
        <div className="guide__section">
            <div className="guide__cards">
                {cards.map(card => (
                    <article key={card.title} className="guide__card">
                        <h3 className="guide__card-title">
                            <span aria-hidden="true">{card.icon}</span> {card.title}
                        </h3>
                        <ul className="guide__points">
                            {card.points.map((pt, i) => <li key={i}>{pt}</li>)}
                        </ul>
                    </article>
                ))}
            </div>
            {footer}
        </div>
    );
}

function WinTab({ newBiomes }) {
    const win = guideWin(newBiomes);
    return (
        <div className="guide__section">
            <p className="guide__summary">{win.summary}</p>
            <ol className={`guide__biomes${newBiomes ? ' guide__biomes--tiers' : ''}`} aria-label={newBiomes ? 'Biomes by tier and their floor guardians' : 'Four biomes and floor guardians'}>
                {win.biomes.map((b, i) => (
                    <li key={b.id} className={`guide__biome guide__biome--${b.id}`}>
                        <span className="guide__biome-step num">{b.step || i + 1}</span>
                        <div>
                            <strong className="guide__biome-name">{b.name}</strong>
                            <span className="guide__biome-depths num">{b.depths}</span>
                            <p className="guide__biome-boss">Guardian: {b.guardian}</p>
                        </div>
                    </li>
                ))}
            </ol>
            <div className="guide__cards">
                {win.loops.map(card => (
                    <article key={card.title} className="guide__card">
                        <h3 className="guide__card-title">
                            <span aria-hidden="true">{card.icon}</span> {card.title}
                        </h3>
                        <ul className="guide__points">
                            {card.points.map((pt, i) => <li key={i}>{pt}</li>)}
                        </ul>
                    </article>
                ))}
            </div>
        </div>
    );
}

export default function HowToPlayModal({ preRun = false, classType = 'warrior', onClose }) {
    const { settings, engine } = useMeta();
    const initialPlatform = useMemo(() => {
        const isNative = typeof window !== 'undefined' && Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        const coarsePointer = typeof window !== 'undefined' && Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        return detectDefaultGuidePlatform({
            isNative,
            touchControls: settings ? settings.touchControls || 'auto' : 'auto',
            coarsePointer,
        });
    }, [settings]);

    const [tab, setTab] = useState('controls');
    const [platform, setPlatform] = useState(initialPlatform);
    const [skillClass, setSkillClass] = useState(ALL_CLASSES.includes(classType) ? classType : 'warrior');

    const neverShow = settings ? settings.showHowToPlay === false : false;
    const toggleNeverShow = checked => {
        if (engine) engine.updateSettings({ showHowToPlay: !checked });
    };

    const rarityStrip = (
        <div className="guide__rarities" aria-label="Gear rarity order">
            <span className="guide__rarities-label">Rarity ramp:</span>
            <span className="rarity-text-common">Common</span>
            <span className="muted" aria-hidden="true">→</span>
            <span className="rarity-text-rare">Rare</span>
            <span className="muted" aria-hidden="true">→</span>
            <span className="rarity-text-epic">Epic</span>
            <span className="muted" aria-hidden="true">→</span>
            <span className="rarity-text-legendary">Legendary &amp; Uniques</span>
        </div>
    );

    return (
        <Modal
            title="How to play"
            wide
            className="guide-modal"
            actions={
                <>
                    <label className="guide__check">
                        <input
                            type="checkbox"
                            checked={neverShow}
                            onChange={e => toggleNeverShow(e.target.checked)}
                        />
                        <span>Never show this again</span>
                    </label>
                    <button type="button" className="btn btn--primary" data-autofocus onClick={onClose}>
                        {preRun ? <><Swords size={16} aria-hidden="true" /> Begin descent</> : 'Close'}
                    </button>
                </>
            }
        >
            <div className="guide__top">
                <div className="guide__bar">
                    <div className="tabs guide__tabs" role="tablist" aria-label="How to play topics">
                        {GUIDE_TABS.map(t => {
                            const Icon = TAB_ICONS[t.id];
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === t.id}
                                    className={`tab${tab === t.id ? ' tab--on' : ''}`}
                                    onClick={() => setTab(t.id)}
                                >
                                    {Icon && <Icon size={15} aria-hidden="true" />} {t.label}
                                </button>
                            );
                        })}
                    </div>

                    {tab === 'controls' && (
                        <div className="guide__platform" role="group" aria-label="Control scheme platform">
                            <button
                                type="button"
                                className={`guide__plat-btn${platform === 'pc' ? ' guide__plat-btn--on' : ''}`}
                                aria-pressed={platform === 'pc'}
                                onClick={() => setPlatform('pc')}
                            >
                                <Monitor size={14} aria-hidden="true" /> PC / Web
                            </button>
                            <button
                                type="button"
                                className={`guide__plat-btn${platform === 'android' ? ' guide__plat-btn--on' : ''}`}
                                aria-pressed={platform === 'android'}
                                onClick={() => setPlatform('android')}
                            >
                                <Smartphone size={14} aria-hidden="true" /> Android / Touch
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="guide__panel" role="tabpanel">
                {tab === 'controls' && (
                    <ControlsTab platform={platform} skillClass={skillClass} onSelectClass={setSkillClass} />
                )}
                {tab === 'enemies' && <CardGrid cards={GUIDE_ENEMIES} />}
                {tab === 'inventory' && <CardGrid cards={GUIDE_INVENTORY} footer={rarityStrip} />}
                {tab === 'win' && <WinTab newBiomes={!!(engine && engine.newBiomesOn && engine.newBiomesOn())} />}
            </div>
        </Modal>
    );
}
