import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Backpack, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight, Hourglass, Target, Plus, Minus, Crosshair, Move, Users, Compass, ArrowLeftRight, Zap, Crown, AlertTriangle } from 'lucide-react';
import { useStore } from '../bridge/store.js';
import { getEngine, useMeta } from '../bridge/engine.js';
import { Meter, ItemGlyph, GameIcon, SkillIcon, itemStatLine, formatTime } from './ui.jsx';
import { SKILL_ICON_ART, skillArtFor } from '../game/skillArt.js';
import { companionSkillArtFor } from '../game/companionSkillArt.js';
import { CLASS_INFO } from '../game/data.js';
import { ENCHANT_MAP } from '../game/anvilData.js';

const CD_RING = 2 * Math.PI * 19.5;
const HUD_COLLAPSED_KEY = 'archonDescent_hudCollapsed';
const STATUS_LABEL = { burn: '🔥 Burning', poison: '☠️ Poisoned', chill: '❄️ Chilled', stun: '💫 Stunned', immune: '✨ Immune', titan_wall: '🗿 Titan Wall', bone_armor: '🦴 Bone Armor', cursed: '🕸️ Cursed', bleed: '🩸 Bleeding', root: '🌱 Rooted', bubble: '🔵 Shield', blessed: '🌅 Blessed', tailwind: '💨 Tailwind', refraction: '🔮 Refraction' };

function LockGlyph() {
    return (
        <svg className="lock-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
    );
}

function PassiveSlot({ passive, cls, accent }) {
    const pulse = useStore(s => s.pulse.passive || 0);
    const [fired, setFired] = useState(false);
    useEffect(() => {
        if (!pulse) return;
        setFired(false);
        const raf = requestAnimationFrame(() => setFired(true));
        const t = setTimeout(() => setFired(false), 520);
        return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    }, [pulse]);
    if (!passive) return null;
    const art = skillArtFor(passive.id, cls, passive.name);
    const label = `Passive: ${passive.name}. ${passive.desc}`;
    return (
        <div className={`belt-slot belt-slot--passive svg-skill-slot skill-ready${passive.tier >= 5 ? ' skill-slot--t5' : ''}${fired ? ' skill-fired' : ''}`} data-slot="passive" style={{ '--skill-accent': accent }}
            role="img" aria-label={label} title={label}>
            <span className="hotkey" aria-hidden="true">P</span>
            <span className="icon svg-icon-host"><SkillIcon art={art} accent={accent} /></span>
        </div>
    );
}

function SkillSlot({ id, hotkey, art, accent, cd, onUse }) {
    const pulse = useStore(s => s.pulse[id] || 0);
    const [fired, setFired] = useState(false);
    useEffect(() => {
        if (!pulse) return;
        setFired(false);
        const raf = requestAnimationFrame(() => setFired(true));
        const t = setTimeout(() => setFired(false), 520);
        return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    }, [pulse]);
    const frac = cd.locked ? 1 : Math.max(0, Math.min(1, cd.cd / (cd.max || 1)));
    const cooling = !cd.locked && cd.cd > 0;
    const state = cd.locked ? 'skill-locked' : cooling ? 'skill-cooling' : 'skill-ready';
    if (!art) {
        const emptyLabel = cd.locked ? `Empty slot, key ${hotkey}, unlocks at level ${cd.unlock}` : `Empty slot, key ${hotkey}. Choose a third skill before your next run.`;
        return (
            <button className={`belt-slot belt-slot--empty${cd.locked ? ' skill-locked' : ''}`} data-slot={id} disabled aria-label={emptyLabel} title={emptyLabel}>
                <span className="hotkey" aria-hidden="true">{hotkey}</span>
                <span className="cooldown-overlay" aria-hidden="true">{cd.locked ? <><LockGlyph />Lv {cd.unlock}</> : 'Empty'}</span>
            </button>
        );
    }
    const label = `${art.name}, key ${hotkey}${cd.locked ? `, unlocks at level ${cd.unlock}` : cooling ? `, ready in ${cd.cd} turns` : ', ready'}`;
    return (
        <button className={`belt-slot svg-skill-slot ${state}${cd.tier >= 5 ? ' skill-slot--t5' : ''}${fired ? ' skill-fired' : ''}`} data-slot={id} style={{ '--skill-accent': accent }}
            onClick={onUse} aria-label={label} title={label} disabled={cd.locked}>
            <span className="hotkey" aria-hidden="true">{hotkey}</span>
            <span className="icon svg-icon-host"><SkillIcon art={art} accent={accent} /></span>
            <span className="cd-ring-wrap" aria-hidden="true">
                <svg className="cd-ring" viewBox="0 0 44 44">
                    <circle className="cd-ring-track" cx="22" cy="22" r="19.5" />
                    <circle className="cd-ring-fill" cx="22" cy="22" r="19.5" style={{ strokeDasharray: CD_RING, strokeDashoffset: CD_RING * (1 - frac) }} />
                </svg>
            </span>
            <span className="cooldown-overlay" aria-hidden="true">{cd.locked ? <><LockGlyph />Lv {cd.unlock}</> : cooling ? cd.cd : ''}</span>
        </button>
    );
}

function CompanionActionSlot({ id, hotkey, art, glyph, tag, accent, locked, unlockLevel, starved = false, cd, maxCd, ready, gaugePct, label, onUse }) {
    const pulse = useStore(s => s.pulse[id] || 0);
    const [fired, setFired] = useState(false);
    useEffect(() => {
        if (!pulse) return;
        setFired(false);
        const raf = requestAnimationFrame(() => setFired(true));
        const t = setTimeout(() => setFired(false), 520);
        return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    }, [pulse]);
    const isUlt = gaugePct !== undefined;
    const cooling = !locked && !isUlt && cd > 0;
    const frac = locked ? 1 : isUlt ? Math.max(0, Math.min(1, 1 - gaugePct / 100)) : Math.max(0, Math.min(1, cd / (maxCd || 1)));
    const state = locked ? 'skill-locked' : (isUlt ? (ready ? 'skill-ready comp-slot--ult-ready' : 'skill-cooling') : (cooling || starved ? 'skill-cooling' : 'skill-ready'));
    return (
        <button
            type="button"
            className={`belt-slot belt-slot--comp svg-skill-slot ${state}${fired ? ' skill-fired' : ''}`}
            data-slot={id}
            data-art={art ? art.id : undefined}
            style={{ '--skill-accent': accent }}
            onClick={onUse}
            aria-label={label}
            title={label}
            disabled={locked || (isUlt && !ready)}
        >
            <span className="hotkey" aria-hidden="true">{hotkey}</span>
            {art
                ? <span className="icon svg-icon-host comp-slot__art"><SkillIcon art={art} accent={accent} /></span>
                : <span className="comp-slot__glyph" aria-hidden="true">{glyph}</span>}
            <span className="comp-slot__tag" aria-hidden="true">{tag}</span>
            <span className="cd-ring-wrap" aria-hidden="true">
                <svg className="cd-ring" viewBox="0 0 44 44">
                    <circle className="cd-ring-track" cx="22" cy="22" r="19.5" />
                    <circle className="cd-ring-fill" cx="22" cy="22" r="19.5" style={{ strokeDasharray: CD_RING, strokeDashoffset: CD_RING * (1 - frac) }} />
                </svg>
            </span>
            <span className="cooldown-overlay" aria-hidden="true">
                {locked ? <><LockGlyph />Lv {unlockLevel}</> : isUlt ? (ready ? '' : `${Math.round(gaugePct)}%`) : (cooling ? cd : '')}
            </span>
        </button>
    );
}

function Belt({ hud }) {
    const engine = getEngine();
    if (!engine) return null;
    const kit = hud.leaderKit;
    if (kit) {
        const heroName = CLASS_INFO[hud.classType]?.name || 'Hero';
        const starved = s => kit.energy < s.energy;
        const labelOf = (s, key, locked, unlockLevel, cd) => `${s.name}, key ${key}${locked ? `, unlocks at level ${unlockLevel}` : cd > 0 ? `, ready in ${cd} turns` : starved(s) ? `, needs ${s.energy} Energy` : `, ready, ${s.energy} Energy`}. ${s.desc}`;
        const slot2Empty = kit.skill2Locked ? `Second skill slot, key 4, opens at level ${kit.skill2UnlockLevel}` : 'Second skill slot, key 4, empty. Choose a skill in the Menagerie before a run';
        const cost = s => <><Zap size={8} aria-hidden="true" />{s.energy}</>;
        const ultLabel = `${kit.ultimate.name}, key 5${kit.ultLocked ? `, unlocks at level ${kit.ultUnlockLevel}` : kit.ultReady ? ', ready' : `, ${Math.round(kit.gauge)}% bond gauge`}. ${kit.ultimate.desc}`;
        const passiveLabel = `Passive: ${kit.passive.name}. ${kit.passive.desc}`;
        const withId = (id) => { const a = companionSkillArtFor(id); return a ? { ...a, id } : null; };
        const passiveArt = withId(kit.passive.id);
        const ultArt = withId(kit.ultimate.id);
        return (
            <div className="belt belt--companion" data-belt-leader={kit.cid} role="toolbar" aria-label={`${kit.name} skills and potions`} style={{ '--cls': kit.color }}>
                <div className="belt__energy" role="meter" aria-label={`${kit.name}'s Energy`} aria-valuemin={0} aria-valuemax={kit.maxEnergy} aria-valuenow={kit.energy} title="Energy pays for skills. It comes back each turn, and faster when basic attacks land.">
                    <Zap size={12} aria-hidden="true" />
                    <span className="belt__energy-track" aria-hidden="true"><span style={{ width: `${100 * kit.energy / kit.maxEnergy}%` }} /></span>
                    <span className="num" aria-hidden="true">{kit.energy}</span>
                </div>
                <div className="belt-slot belt-slot--passive belt-slot--comp" data-slot="passive" style={{ '--skill-accent': kit.color }} role="img" aria-label={passiveLabel} title={passiveLabel}>
                    <span className="hotkey" aria-hidden="true">P</span>
                    {passiveArt
                        ? <span className="icon svg-icon-host comp-slot__art"><SkillIcon art={passiveArt} accent={kit.color} /></span>
                        : <span className="comp-slot__glyph" aria-hidden="true">{kit.icon}</span>}
                    <span className="comp-slot__tag" aria-hidden="true">PASSIVE</span>
                </div>
                <CompanionActionSlot
                    id="ability-1"
                    hotkey="1"
                    art={withId(kit.skill.id)}
                    glyph="✦"
                    tag={cost(kit.skill)}
                    starved={starved(kit.skill)}
                    accent={kit.color}
                    locked={kit.skillLocked}
                    unlockLevel={kit.skillUnlockLevel}
                    cd={kit.skillCd}
                    maxCd={kit.skill.cooldown || 1}
                    label={labelOf(kit.skill, 1, kit.skillLocked, kit.skillUnlockLevel, kit.skillCd)}
                    onUse={() => engine.canAct() && engine.useActiveLeaderSkill()}
                />
                {kit.skill2 && !kit.skill2Locked ? <CompanionActionSlot
                    id="ability-2"
                    hotkey="4"
                    art={withId(kit.skill2.id)}
                    glyph="✦"
                    tag={cost(kit.skill2)}
                    starved={starved(kit.skill2)}
                    accent={kit.color}
                    cd={kit.skill2Cd}
                    maxCd={kit.skill2.cooldown || 1}
                    label={labelOf(kit.skill2, 4, false, 0, kit.skill2Cd)}
                    onUse={() => engine.canAct() && engine.useActiveLeaderSkill(1)}
                /> : <button type="button" className={`belt-slot belt-slot--empty${kit.skill2Locked ? ' skill-locked' : ''}`} data-slot="ability-2" disabled aria-label={slot2Empty} title={slot2Empty}>
                    <span className="hotkey" aria-hidden="true">4</span>
                    <span className="cooldown-overlay" aria-hidden="true">{kit.skill2Locked ? <><LockGlyph />Lv {kit.skill2UnlockLevel}</> : 'Empty'}</span>
                </button>}
                <CompanionActionSlot
                    id="ability-ult"
                    hotkey="5"
                    art={ultArt}
                    glyph="★"
                    tag="ULT"
                    accent="#eab308"
                    locked={kit.ultLocked}
                    unlockLevel={kit.ultUnlockLevel}
                    ready={kit.ultReady}
                    gaugePct={kit.gauge}
                    label={ultLabel}
                    onUse={() => engine.canAct() && engine.useActiveLeaderUltimate()}
                />
                <button
                    type="button"
                    className="belt-slot belt-slot--hero-swap"
                    data-lead-hero="belt"
                    onClick={() => engine.setLeader('hero')}
                    aria-label={`Switch back to ${heroName} (V)`}
                    title={`Switch back to ${heroName} (V)`}
                >
                    <span className="hotkey" aria-hidden="true">V</span>
                    <ArrowLeftRight size={17} aria-hidden="true" />
                    <span className="comp-slot__tag" aria-hidden="true">HERO</span>
                </button>
                <span className="belt__gap" aria-hidden="true" />
                <button className="belt-slot belt-slot--potion belt-slot--hp" onClick={() => engine.canAct() && engine.usePotion('hp')} aria-label={`Health potion for ${kit.name}, key 2, ${hud.potions.hp} left`} disabled={hud.potions.hp <= 0}>
                    <span className="hotkey" aria-hidden="true">2</span><span className="potion" aria-hidden="true"><GameIcon iconKey="potion_hp" /></span><span className="count-badge num">{hud.potions.hp}</span>
                </button>
                <button className="belt-slot belt-slot--potion" onClick={() => engine.canAct() && engine.usePotion('mp')} aria-label={`Mana potion, key 3, ${hud.potions.mp} left`} disabled={hud.potions.mp <= 0}>
                    <span className="hotkey" aria-hidden="true">3</span><span className="potion" aria-hidden="true"><GameIcon iconKey="potion_mp" /></span><span className="count-badge num">{hud.potions.mp}</span>
                </button>
            </div>
        );
    }
    const set = SKILL_ICON_ART[hud.classType];
    if (!set) return null;
    // Belt order (spec 5.6): passive, then keys 1, 4, 6 and the Ultimate on 5
    const artOf = id => { const cd = hud.cooldowns[id]; return cd && cd.skill ? skillArtFor(cd.skill, hud.classType, cd.name) : null; };
    const slots = [
        { id: 'ability-1', hotkey: '1', use: () => engine.canAct() && engine.useActiveLeaderSkill() },
        { id: 'ability-2', hotkey: '4', use: () => engine.canAct() && engine.useSkill2() },
        { id: 'ability-3', hotkey: '6', use: () => engine.canAct() && engine.useSkill3() },
        { id: 'ability-ult', hotkey: '5', use: () => engine.canAct() && engine.useActiveLeaderUltimate() },
    ];
    return (
        <div className="belt" data-belt-leader="hero" role="toolbar" aria-label="Abilities and potions">
            <PassiveSlot passive={hud.passive} cls={hud.classType} accent={set.accent} />
            {slots.map(s => <SkillSlot key={s.id} id={s.id} hotkey={s.hotkey} art={artOf(s.id)} accent={set.accent} cd={hud.cooldowns[s.id]} onUse={s.use} />)}
            <span className="belt__gap" aria-hidden="true" />
            <button className="belt-slot belt-slot--potion belt-slot--hp" onClick={() => engine.canAct() && engine.usePotion('hp')} aria-label={`Health potion, key 2, ${hud.potions.hp} left`} disabled={hud.potions.hp <= 0}>
                <span className="hotkey" aria-hidden="true">2</span><span className="potion" aria-hidden="true"><GameIcon iconKey="potion_hp" /></span><span className="count-badge num">{hud.potions.hp}</span>
            </button>
            <button className="belt-slot belt-slot--potion" onClick={() => engine.canAct() && engine.usePotion('mp')} aria-label={`Mana potion, key 3, ${hud.potions.mp} left`} disabled={hud.potions.mp <= 0}>
                <span className="hotkey" aria-hidden="true">3</span><span className="potion" aria-hidden="true"><GameIcon iconKey="potion_mp" /></span><span className="count-badge num">{hud.potions.mp}</span>
            </button>
        </div>
    );
}

// Carried Merchant Camp consumables (keys B, T, R)
const PACK_ITEMS = [
    { id: 'bomb', name: 'Alchemist Bomb', icon: '💣', key: 'B', desc: 'Blasts foes within 2 tiles. Takes a turn.' },
    { id: 'teleport_scroll', name: 'Teleport Scroll', icon: '📜', key: 'T', desc: 'Blinks you and your party to a safe tile. Takes a turn.' },
    { id: 'revive_token', name: 'Revive Token', icon: '🕊️', key: 'R', desc: 'Revives a downed companion at half health. Free action.' },
];

function PackStrip({ hud }) {
    const engine = getEngine();
    const cons = hud.consumables || {};
    const owned = PACK_ITEMS.filter(p => (cons[p.id] || 0) > 0);
    if (!owned.length) return null;
    return (
        <div className={`pack-strip${hud.leaderKit ? ' pack-strip--raised' : ''}`} role="toolbar" aria-label="Carried supplies">
            {owned.map(p => (
                <button key={p.id} className="belt-slot pack-slot" data-pack={p.id}
                    onClick={() => engine.canAct() && engine.useConsumable(p.id)}
                    aria-label={`${p.name}, key ${p.key}, ${cons[p.id]} carried`} title={`${p.name} (${p.key}): ${p.desc}`}>
                    <span className="hotkey" aria-hidden="true">{p.key}</span>
                    <span className="potion" aria-hidden="true">{p.icon}</span>
                    <span className="count-badge num">{cons[p.id]}</span>
                </button>
            ))}
        </div>
    );
}

const LOYALTY_WORD = { devoted: 'Devoted', content: 'Content', sulking: 'Sulking' };

const COMPACT_PARTY_QUERY = '(max-width: 720px), (max-height: 520px) and (orientation: landscape)';

function useNarrowViewport() {
    const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia && window.matchMedia(COMPACT_PARTY_QUERY).matches);
    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia(COMPACT_PARTY_QUERY);
        const onChange = (e) => setNarrow(e.matches);
        setNarrow(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);
    return narrow;
}

function PartyChip({ c, cKey, isLeader }) {
    const engine = getEngine();
    const live = engine && engine.companions().find(x => x.cid === c.cid);
    const manual = !!(engine && engine.settings.manualCompanionUlt);
    const hpPct = Math.max(0, Math.min(100, Math.round((c.hp / (c.maxHp || 1)) * 100)));
    const gaugePct = Math.max(0, Math.min(100, c.gauge));
    const full = c.ultReady;
    const canFire = !!(full && manual && live);
    const canLead = !c.down;
    const actionHint = canFire
        ? `, tap to fire ultimate${cKey ? ' (C)' : ''}`
        : isLeader
            ? ', leading — tap to return to hero'
            : canLead
                ? ', tap to take control'
                : '';
    const label = `${c.name} Lv ${c.level}, ${c.down ? 'knocked down' : `${c.hp}/${c.maxHp} HP`}, ${LOYALTY_WORD[c.loyalty]}${actionHint}`;
    return (
        <li className="party__chip-item">
            <button
                type="button"
                data-cid={c.cid}
                data-lead-cid={c.cid}
                className={`party__chip${c.down ? ' party__chip--down' : ''}${c.loyalty === 'sulking' ? ' party__chip--sulking' : ''}${canFire ? ' party__chip--ready' : ''}${isLeader ? ' party__chip--leader' : ''}`}
                style={{ '--cls': c.color }}
                aria-label={label}
                aria-pressed={isLeader}
                aria-disabled={!canFire && !canLead}
                title={label}
                onClick={() => {
                    if (!engine) return;
                    if (canFire) {
                        if (engine.canAct()) engine.fireCompanionUltimate(live);
                    } else if (canLead) {
                        engine.setLeader(isLeader ? 'hero' : c.cid);
                    }
                }}
            >
                {c.loyalty === 'sulking' && <span className="party__sulk" role="img" aria-label="Sulking" title="Sulking">😾</span>}
                {cKey && canFire && <span className="party__chip-key" aria-hidden="true">(C)</span>}
                {isLeader && !(cKey && canFire) && <span className="party__chip-lead" aria-hidden="true">★</span>}
                <span className="party__chip-icon" aria-hidden="true">{c.down ? '💤' : c.icon}</span>
                <span className="party__chip-hp" aria-hidden="true"><span style={{ width: `${c.down ? 0 : hpPct}%` }} /></span>
                {!c.ultLocked && (
                    <span className={`party__chip-gauge${full ? ' party__chip-gauge--full' : ''}`} aria-hidden="true">
                        <span style={{ width: `${c.down ? 0 : gaugePct}%` }} />
                    </span>
                )}
            </button>
        </li>
    );
}

function PartyRow({ c, cKey, isLeader }) {
    const engine = getEngine();
    const live = engine && engine.companions().find(x => x.cid === c.cid);
    const manual = !!(engine && engine.settings.manualCompanionUlt);
    const gaugePct = Math.max(0, Math.min(100, c.gauge));
    const full = c.ultReady;
    return (
        <li className={`party__row${c.down ? ' party__row--down' : ''}${c.loyalty === 'sulking' ? ' party__row--sulking' : ''}${isLeader ? ' party__row--leader' : ''}`} style={{ '--cls': c.color }}>
            <div className="party__head">
                <button
                    type="button"
                    className={`party__name party__lead-btn${isLeader ? ' party__lead-btn--active' : ''}`}
                    data-lead-cid={c.cid}
                    disabled={c.down}
                    aria-pressed={isLeader}
                    aria-label={c.down ? `${c.name} is knocked down` : isLeader ? `${c.name} is leading — click to return to hero` : `Switch control to ${c.name}`}
                    title={c.down ? 'Knocked down' : isLeader ? 'Leading — click to return to hero' : `Take control of ${c.name} (V)`}
                    onClick={() => engine && !c.down && engine.setLeader(isLeader ? 'hero' : c.cid)}
                >
                    <span aria-hidden="true">{c.icon}</span> {c.name}
                    {isLeader && <span className="party__lead-tag" aria-label="Leading"><Crown size={11} aria-hidden="true" /></span>}
                </button>
                {c.loyalty === 'sulking' && <span className="party__sulk" role="img" aria-label="Sulking" title="Sulking">😾</span>}
                <span className="party__lvl num">Lv {c.level}</span>
                <span className={`party__loyalty party__loyalty--${c.loyalty}`} aria-label={`Loyalty: ${LOYALTY_WORD[c.loyalty]}`}>
                    <span className="party__loyalty-full">{LOYALTY_WORD[c.loyalty]}</span>
                    <span className="party__loyalty-short" aria-hidden="true">{LOYALTY_WORD[c.loyalty][0]}</span>
                </span>
            </div>
            {c.down
                ? <div className="party__down">💤 Knocked down</div>
                : <>
                    <Meter label="HP" value={c.hp} max={c.maxHp} tone="hp" compact />
                    {!c.ultLocked && (
                        <div className={`party__gauge${full ? ' party__gauge--full' : ''}`}>
                            <div className="meter__track" role="meter" aria-label={`${c.name} ultimate gauge`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={gaugePct}>
                                <div className="party__gauge-fill" style={{ width: `${gaugePct}%` }} />
                            </div>
                        </div>
                    )}
                    {full && manual && live && (
                        <button className="party__ult" onClick={() => engine.canAct() && engine.fireCompanionUltimate(live)}>
                            {cKey ? 'Ultimate ready (C)' : 'Ultimate ready'}
                        </button>
                    )}
                </>}
        </li>
    );
}

function Vitals({ hud }) {
    const engine = getEngine();
    const [collapsed, setCollapsed] = useState(() => {
        try { return localStorage.getItem(HUD_COLLAPSED_KEY) === '1'; } catch { return false; }
    });
    const toggleCollapsed = () => setCollapsed(prev => {
        const next = !prev;
        try { localStorage.setItem(HUD_COLLAPSED_KEY, next ? '1' : '0'); } catch { /* private mode */ }
        return next;
    });
    const party = hud.allies.filter(a => a.type === 'companion');
    const activeLeaderId = hud.activeLeaderId || 'hero';
    const heroLeading = activeLeaderId === 'hero';
    const narrow = useNarrowViewport();
    const useChips = narrow && party.length >= 3;
    // The C key fires the first ready companion (fireCompanionUltimate with no argument), so only that row/chip says (C)
    const cTarget = party.find(a => a.ultReady);
    return (
        <section className={`vitals${collapsed ? ' vitals--collapsed' : ''}${!heroLeading ? ' vitals--comp-lead' : ''}`} aria-label={`${CLASS_INFO[hud.classType].name}, level ${hud.lvl} status`} style={{ '--cls': hud.color }}>
            <div className="vitals__header">
                <button
                    type="button"
                    className="vitals__toggle"
                    data-vitals-toggle
                    aria-expanded={!collapsed}
                    aria-label={collapsed ? 'Expand health hub' : 'Collapse health hub'}
                    title={collapsed ? 'Expand XP, effects and party' : 'Collapse to minimal HP and MP'}
                    onClick={toggleCollapsed}
                />
                <div className="vitals__bars">
                    <Meter label="HP" value={hud.hp} max={hud.maxHp} tone="hp" compact />
                    <Meter label="MP" value={hud.mp} max={hud.maxMp} tone="mp" compact />
                </div>
                <span className="vitals__chevron" aria-hidden="true">
                    {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                </span>
            </div>
            {!heroLeading && (
                <button
                    type="button"
                    className="vitals__return-hero"
                    data-lead-hero="vitals"
                    onClick={() => engine && engine.setLeader('hero')}
                    aria-label={`Return control to ${CLASS_INFO[hud.classType].name} (V)`}
                    title={`Return control to ${CLASS_INFO[hud.classType].name} (V)`}
                >
                    <ArrowLeftRight size={12} aria-hidden="true" />
                    <span>Lead {CLASS_INFO[hud.classType].name}</span>
                    <span className="vitals__return-key" aria-hidden="true">V</span>
                </button>
            )}
            {!collapsed && (
                <>
                    <Meter label="XP" value={hud.xp} max={hud.xpNeeded} tone="xp" compact showText={false} />
                    {(hud.statuses.length > 0 || hud.haste > 0 || hud.battleCry > 0 || hud.keys > 0 || hud.luck > 0 || hud.noHealing) && (
                        <div className="vitals__chips">
                            {hud.statuses.map(s => <span key={s.type} className={`chip chip--${s.type}`}>{STATUS_LABEL[s.type] || s.type} {s.text ?? s.turns}</span>)}
                            {hud.haste > 0 && <span className="chip chip--haste">⚡ Haste {hud.haste}</span>}
                            {hud.battleCry > 0 && <span className="chip chip--buff">📯 Battle Cry {hud.battleCry}</span>}
                            {hud.keys > 0 && <span className="chip chip--gold">🗝️ ×{hud.keys}</span>}
                            {hud.luck > 0 && <span className="chip chip--luck" data-chip="luck">🍀 Luck {hud.luck}</span>}
                            {hud.noHealing && <span className="chip chip--curse" data-chip="no-healing" title="Blood Oath: you cannot heal HP">🩸 No Healing</span>}
                        </div>
                    )}
                    {party.length > 0 && (
                        <ul className={`party${useChips ? ' party--chips' : ''}`} aria-label="Party">
                            {party.map(c => useChips
                                ? <PartyChip key={c.cid} c={c} cKey={c === cTarget} isLeader={activeLeaderId === c.cid} />
                                : <PartyRow key={c.cid} c={c} cKey={c === cTarget} isLeader={activeLeaderId === c.cid} />)}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
}

function TopBar({ hud, onCharacter }) {
    const engine = getEngine();
    const [where, kind] = (hud.depthLabel || '').split(' - ');
    return (
        <header className="topbar">
            <div className="topbar__left">
                <div className="topbar__where">
                    <span className="topbar__depth">{where}</span>
                    {kind && <span className="topbar__biome">{kind.toLowerCase()}</span>}
                    <span className="topbar__time num" aria-label="Run time"><Hourglass size={13} aria-hidden="true" /> {formatTime(hud.timeMs)}</span>
                    {hud.bounty && (
                        <span className={`topbar__bounty${hud.bounty.failed ? ' topbar__bounty--failed' : ''}`} title={hud.bounty.desc}>
                            <Target size={13} aria-hidden="true" /> {hud.bounty.name}{hud.bounty.progress ? ` ${hud.bounty.progress}` : ''}{hud.bounty.failed ? ' · failed' : ''}
                        </span>
                    )}
                    {hud.floorChip && (
                        <span className={`topbar__floor${hud.floorChip.pulse ? ' topbar__floor--pulse' : ''}`} title={hud.floorChip.rule}>{hud.floorChip.text}</span>
                    )}
                </div>
                <Vitals hud={hud} />
            </div>
            <div className="topbar__actions">
                <span className="topbar__gold num" aria-label={`${hud.gold} gold`}><GameIcon iconKey="coin" /> {hud.gold}</span>
                <button className="icon-btn" onClick={onCharacter} aria-label="Character and inventory (I)" title="Character and inventory (I)"><Backpack size={20} /></button>
                <button className="icon-btn" onClick={() => engine && engine.togglePause()} aria-label="Pause (Esc)" title="Pause (Esc)"><Pause size={20} /></button>
            </div>
        </header>
    );
}

function PartyControls({ hud }) {
    const engine = getEngine();
    const party = (hud.allies || []).filter(a => a.type === 'companion');
    if (party.length === 0) return null;
    const standing = party.filter(c => !c.down).length;
    const isSearch = hud.partyMode === 'search';
    const heroName = CLASS_INFO[hud.classType]?.name || 'Hero';
    const leaderName = hud.leaderKit ? hud.leaderKit.name : heroName;
    return (
        <div className="party-controls" role="group" aria-label="Party leader and search mode">
            <button
                type="button"
                className={`party-ctrl-btn party-ctrl-btn--lead${hud.leaderKit ? ' party-ctrl-btn--active' : ''}`}
                data-leader-cycle
                disabled={standing === 0}
                onClick={() => engine && engine.cycleLeader()}
                aria-label={`Active leader: ${leaderName} — switch leader (V)`}
                title={`Switch leader (V) · Leading: ${leaderName}`}
            >
                <ArrowLeftRight size={14} aria-hidden="true" />
                <span className="party-ctrl__txt">{hud.leaderKit ? hud.leaderKit.icon : 'Lead'}</span>
            </button>
            <button
                type="button"
                className={`party-ctrl-btn party-ctrl-btn--mode${isSearch ? ' party-ctrl-btn--search' : ' party-ctrl-btn--active'}`}
                data-party-mode={hud.partyMode || 'follow'}
                aria-pressed={isSearch}
                disabled={standing === 0}
                onClick={() => engine && (hud.partyAlert ? engine.recallPartyFromAlert() : engine.togglePartyMode())}
                aria-label={isSearch ? 'Party mode: Search dungeon — click to Follow leader (G)' : 'Party mode: Follow leader — click to Search dungeon (G)'}
                title={isSearch ? 'Searching dungeon — click to Follow leader (G)' : 'Following leader — click to Search dungeon (G)'}
            >
                {isSearch ? <Compass size={14} aria-hidden="true" /> : <Users size={14} aria-hidden="true" />}
                <span className="party-ctrl__txt">{isSearch ? 'Search' : 'Follow'}</span>
            </button>
        </div>
    );
}

const ALERT_BADGE = {
    critical: 'CRITICAL HP',
    attacked: 'UNDER ATTACK',
    hazard: 'HAZARD',
    poi: 'DISCOVERY',
};

function PartyAlertBanner({ alert }) {
    const engine = getEngine();
    if (!alert) return null;
    const tone = alert.kind === 'critical' ? 'crit' : alert.kind === 'poi' ? 'poi' : 'danger';
    const badge = ALERT_BADGE[alert.kind] || 'ALERT';
    return (
        <aside
            className={`party-alert party-alert--${tone}`}
            role="alertdialog"
            aria-live="assertive"
            aria-label={alert.reason}
            style={{ '--cls': alert.color || '#38bdf8' }}
        >
            <div className="party-alert__head">
                <span className="party-alert__who">
                    <span aria-hidden="true">{alert.icon}</span>
                    <strong>{alert.memberName}</strong>
                </span>
                <span className={`party-alert__badge party-alert__badge--${tone}`}>
                    {tone !== 'poi' && <AlertTriangle size={12} aria-hidden="true" />}
                    {badge}
                </span>
                <span className="party-alert__hp num">{alert.hp}/{alert.maxHp} HP</span>
            </div>
            <p className="party-alert__msg">{alert.reason}</p>
            <div className="party-alert__actions">
                <button
                    type="button"
                    className="btn btn--primary party-alert__btn"
                    data-alert-switch
                    onClick={() => engine && engine.acceptPartyAlert()}
                >
                    <span>Switch to {alert.memberName}</span>
                    <span className="party-alert__key" aria-hidden="true">Enter</span>
                </button>
                <button
                    type="button"
                    className="btn party-alert__btn"
                    data-alert-dismiss
                    onClick={() => engine && engine.dismissPartyAlert()}
                >
                    <span>Keep leading</span>
                    <span className="party-alert__key" aria-hidden="true">Esc</span>
                </button>
                <button
                    type="button"
                    className="btn party-alert__btn party-alert__btn--follow"
                    data-alert-follow
                    onClick={() => engine && engine.recallPartyFromAlert()}
                >
                    <span>Follow</span>
                    <span className="party-alert__key" aria-hidden="true">G</span>
                </button>
            </div>
        </aside>
    );
}

function ZoomControls({ hud }) {
    const engine = getEngine();
    const focused = hud.cameraFocused !== false;
    const zoom = hud.zoom ?? 100;
    const min = hud.zoomMin ?? 15;
    const max = hud.zoomMax ?? 200;
    const isFit = !!hud.zoomIsFit;
    const targetName = hud.leaderKit ? hud.leaderKit.name : 'hero';
    const toggleLabel = Math.abs(zoom - 100) <= 5
        ? 'Zoom out to fit full dungeon floor'
        : `Reset dungeon zoom to 100% and focus ${targetName}`;
    return (
        <div className="zoom-controls" role="group" aria-label="Dungeon camera and zoom">
            <button
                type="button"
                className={`zoom-btn zoom-btn--focus${focused ? ' zoom-btn--active' : ''}`}
                data-camera-focus
                aria-pressed={focused}
                onClick={() => {
                    if (!engine) return;
                    if (hud.partyAlert) {
                        engine.dismissPartyAlert();
                        if (!engine.partyAlert) engine.focusCamera();
                    } else {
                        engine.toggleCameraFocus();
                    }
                }}
                aria-label={focused ? `Camera focused on ${targetName} — click to unfocus and pan (Z)` : `Camera unfocused — click to focus on ${targetName} (Z)`}
                title={focused ? 'Unfocus camera to pan (Z)' : `Focus camera on ${targetName} (Z)`}
            >
                {focused ? <Crosshair size={15} aria-hidden="true" /> : <Move size={15} aria-hidden="true" />}
            </button>
            <button
                type="button"
                className="zoom-btn zoom-btn--out"
                onClick={() => engine && engine.zoomBy(1 / 1.2)}
                disabled={zoom <= min}
                aria-label="Zoom out dungeon floor (-)"
                title="Zoom out (-)"
            >
                <Minus size={15} aria-hidden="true" />
            </button>
            <button
                type="button"
                className={`zoom-btn zoom-btn--reset num${isFit ? ' zoom-btn--active' : ''}`}
                onClick={() => engine && engine.toggleFloorZoom()}
                aria-label={toggleLabel}
                title={toggleLabel}
            >
                {zoom}%
            </button>
            <button
                type="button"
                className="zoom-btn zoom-btn--in"
                onClick={() => engine && engine.zoomBy(1.2)}
                disabled={zoom >= max}
                aria-label="Zoom in dungeon floor (+)"
                title="Zoom in (+)"
            >
                <Plus size={15} aria-hidden="true" />
            </button>
        </div>
    );
}

function LogFeed() {
    const log = useStore(s => s.log);
    const recent = log.slice(-4);
    return (
        <ol className="logfeed" aria-label="Recent events">
            {recent.map((l, i) => <li key={l.id} className={`logline ${l.cls}`} style={{ '--age': recent.length - 1 - i }}>{l.text}</li>)}
        </ol>
    );
}

function useTouchVisible() {
    const { settings } = useMeta();
    const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches, []);
    const pref = settings ? settings.touchControls || 'auto' : 'auto';
    return pref === 'on' || (pref === 'auto' && coarse);
}

// Hold-to-repeat movement pad for touch screens.
function TouchPad() {
    const timer = useRef(null);
    const stop = () => { clearInterval(timer.current); timer.current = null; };
    useEffect(() => stop, []);
    const press = (dx, dy) => e => {
        e.preventDefault();
        const engine = getEngine();
        if (!engine) return;
        const step = () => engine.canAct() && engine.executeTurn(dx, dy);
        step();
        stop();
        timer.current = setInterval(step, 190);
        if (navigator.vibrate) navigator.vibrate(8);
    };
    const btn = (dx, dy, label, Icon, cls, size = 26) => (
        <button className={`pad__btn ${cls}`} aria-label={label}
            onPointerDown={press(dx, dy)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
            onContextMenu={e => e.preventDefault()}>
            <Icon size={size} aria-hidden="true" />
        </button>
    );
    return (
        <div className="pad" aria-label="Movement">
            {btn(-1, -1, 'Move up-left', ArrowUpLeft, 'pad__diag pad__ul', 18)}
            {btn(0, -1, 'Move up', ChevronUp, 'pad__up')}
            {btn(1, -1, 'Move up-right', ArrowUpRight, 'pad__diag pad__ur', 18)}
            {btn(-1, 1, 'Move down-left', ArrowDownLeft, 'pad__diag pad__dl', 18)}
            {btn(1, 1, 'Move down-right', ArrowDownRight, 'pad__diag pad__dr', 18)}
            {btn(-1, 0, 'Move left', ChevronLeft, 'pad__left')}
            <button className="pad__btn pad__wait" aria-label="Wait a turn" onClick={() => { const e = getEngine(); if (e) e.waitTurn(); }}>
                <Hourglass size={18} aria-hidden="true" />
            </button>
            {btn(1, 0, 'Move right', ChevronRight, 'pad__right')}
            {btn(0, 1, 'Move down', ChevronDown, 'pad__down')}
        </div>
    );
}

function ItemDetail({ item, where, onClose }) {
    const engine = getEngine();
    if (!item || !engine) return null;
    const equipped = engine.equipped[item.type];
    const act = fn => { fn(); onClose(); };
    return (
        <div className="item-detail" role="region" aria-label={`${item.name} details`}>
            <div className="item-detail__head">
                <ItemGlyph item={item} size="lg" />
                <div>
                    <p className={`item-detail__name rarity-text-${item.rarity}${item.upgradeLevel > 0 ? ' item-detail__name--upgraded' : ''}`}>{item.name}</p>
                    <p className="item-detail__meta">{item.rarity} {item.type} · {itemStatLine(item)}</p>
                </div>
            </div>
            {item.lore && <p className="item-detail__lore">“{item.lore}”</p>}
            {item.weaponTrait && <p className="item-detail__trait">{item.weaponTrait === 'cleave' ? 'Cleave: attacks also hit enemies next to your target.' : 'Ricochet: attacks may chain to a second nearby enemy.'}</p>}
            {item.enchant && <p className="item-detail__trait">Enchanted: {ENCHANT_MAP[item.enchant] ? `${ENCHANT_MAP[item.enchant].icon} ${ENCHANT_MAP[item.enchant].name}` : item.enchant}</p>}
            {where.type === 'bag' && equipped && <p className="item-detail__cmp">Replaces {equipped.name} ({itemStatLine(equipped)})</p>}
            <div className="row">
                {where.type === 'bag' ? (
                    <>
                        <button className="btn btn--primary" onClick={() => act(() => engine.equipItem(where.index))}>Equip</button>
                        <button className="btn" onClick={() => act(() => engine.dropItemFromInventory(where.index))}>Drop</button>
                        <button className="btn btn--danger" onClick={() => act(() => engine.removeItemFromInventory(where.index))}>Destroy</button>
                    </>
                ) : (
                    <button className="btn" onClick={() => act(() => engine.unequipItem(where.slot))}>Unequip</button>
                )}
            </div>
        </div>
    );
}

function CharacterDrawer({ hud, onClose }) {
    const [sel, setSel] = useState(null);
    const ref = useRef(null);
    const log = useStore(s => s.log);
    useEffect(() => { if (ref.current) ref.current.focus(); }, []);
    useEffect(() => {
        const onKey = e => { if (e.key === 'Escape' || e.key === 'i' || e.key === 'I') { e.stopPropagation(); onClose(); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onClose]);
    const selItem = sel ? (sel.type === 'bag' ? hud.inventory[sel.index] : hud.equipped[sel.slot]) : null;
    return (
        <aside className="drawer" aria-label="Character and inventory" ref={ref} tabIndex={-1}>
            <header className="drawer__head">
                <h2>{CLASS_INFO[hud.classType].name} · level {hud.lvl} {hud.rank}</h2>
                <button className="icon-btn" onClick={onClose} aria-label="Close character panel"><X size={20} /></button>
            </header>
            <dl className="statgrid">
                <div><dt>ATK</dt><dd className="num">{hud.atk}</dd></div>
                <div><dt>DEF</dt><dd className="num">{hud.def}</dd></div>
                <div><dt>Crit</dt><dd className="num">{hud.crit}%</dd></div>
                <div><dt>Gold</dt><dd className="num">{hud.gold}</dd></div>
            </dl>

            <h3 className="drawer__label">Equipped</h3>
            <div className="gear">
                {['weapon', 'armor', 'shield', 'accessory'].map(slot => (
                    <button key={slot} className={`slot${sel && sel.slot === slot ? ' slot--sel' : ''}${hud.equipped[slot] && hud.equipped[slot].upgradeLevel > 0 ? ' slot--upgraded' : ''}`} aria-label={hud.equipped[slot] ? `${slot}: ${hud.equipped[slot].name}` : `${slot}: empty`}
                        onClick={() => hud.equipped[slot] && setSel({ type: 'gear', slot })}>
                        <ItemGlyph item={hud.equipped[slot]} />
                        <span className="slot__label">{slot}</span>
                    </button>
                ))}
            </div>

            <h3 className="drawer__label">Bag <span className="muted num">{hud.inventory.filter(Boolean).length}/{hud.inventory.length}</span></h3>
            <div className="bag">
                {hud.inventory.map((it, i) => (
                    <button key={i} className={`slot${sel && sel.type === 'bag' && sel.index === i ? ' slot--sel' : ''}${it && it.upgradeLevel > 0 ? ' slot--upgraded' : ''}`} disabled={!it}
                        aria-label={it ? `${it.name}, ${it.rarity} ${it.type}` : 'Empty slot'} onClick={() => it && setSel({ type: 'bag', index: i })}>
                        <ItemGlyph item={it} />
                    </button>
                ))}
            </div>
            {selItem && <ItemDetail item={selItem} where={sel} onClose={() => setSel(null)} />}

            <h3 className="drawer__label">Field Supplies</h3>
            <div className="field-supplies">
                {PACK_ITEMS.map(p => {
                    const n = (hud.consumables || {})[p.id] || 0;
                    return (
                        <button key={p.id} className="stock__item field-supplies__item" data-field-use={p.id} disabled={n <= 0}
                            onClick={() => { const engine = getEngine(); if (engine.canAct()) { engine.useConsumable(p.id); onClose(); } }}>
                            <span className="stock__icon" aria-hidden="true">{p.icon}</span>
                            <span className="stock__name">{p.name} <span className="muted">({p.key})</span><span className="stock__desc">{p.desc}</span></span>
                            <span className="stock__price num">×{n}</span>
                        </button>
                    );
                })}
            </div>

            {(hud.cursedItems || []).length > 0 && <>
                <h3 className="drawer__label">Cursed Pacts</h3>
                <ul className="taglist taglist--curse">{hud.cursedItems.map(c => <li key={c.id} data-pact-owned={c.id}><span aria-hidden="true">{c.icon}</span> {c.name}<span className="taglist__desc">Upside: {c.upside} Curse: {c.curse}</span></li>)}</ul>
            </>}

            <h3 className="drawer__label">Relics</h3>
            {hud.relics.length ? <ul className="taglist">{hud.relics.map(r => <li key={r.id} title={r.desc}><span aria-hidden="true">{r.icon}</span> {r.name}<span className="taglist__desc">{r.desc}</span></li>)}</ul> : <p className="muted">None yet. Bosses, elites, chests and shrines drop them.</p>}

            <h3 className="drawer__label">Talents</h3>
            {hud.talents.length ? <ul className="taglist">{hud.talents.map(t => <li key={t.id}><span aria-hidden="true">{t.icon}</span> {t.name}<span className="taglist__desc">{t.desc}</span></li>)}</ul> : <p className="muted">You choose one each time you level up.</p>}

            {hud.allies.some(a => a.type !== 'companion') && <>
                <h3 className="drawer__label">Companions</h3>
                <ul className="taglist">{hud.allies.filter(a => a.type !== 'companion').map((a, i) => <li key={i}><span aria-hidden="true">{a.icon}</span> {a.name}{a.turnsLeft !== undefined && <span className="taglist__desc">{a.turnsLeft} turns left</span>}</li>)}</ul>
            </>}

            {hud.mutators.length > 0 && <>
                <h3 className="drawer__label">Mutators</h3>
                <p className="chips">{hud.mutators.map(m => <span key={m.id} className="chip chip--epic">{m.icon} {m.name}</span>)}</p>
            </>}

            <h3 className="drawer__label">Chronicle</h3>
            <ol className="chronicle">{log.slice().reverse().map(l => <li key={l.id} className={`logline ${l.cls}`}>{l.text}</li>)}</ol>
        </aside>
    );
}

export default function Hud() {
    const hud = useStore(s => s.hud);
    const [drawer, setDrawer] = useState(false);
    const touch = useTouchVisible();
    const blocked = useStore(s => s.modals.length > 0);

    useEffect(() => {
        const onKey = e => {
            if ((e.key === 'i' || e.key === 'I' || e.key === 'Tab') && !drawer && !blocked) { e.preventDefault(); setDrawer(true); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [drawer, blocked]);

    if (!hud) return null;
    return (
        <div className={`hud${touch ? ' hud--touch' : ''}`}>
            <TopBar hud={hud} onCharacter={() => setDrawer(d => !d)} />
            <ZoomControls hud={hud} />
            <PartyControls hud={hud} />
            <LogFeed />
            {touch && <TouchPad />}
            <PackStrip hud={hud} />
            <Belt hud={hud} />
            {hud.partyAlert && <PartyAlertBanner alert={hud.partyAlert} />}
            {drawer && <CharacterDrawer hud={hud} onClose={() => setDrawer(false)} />}
        </div>
    );
}
