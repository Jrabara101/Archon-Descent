import { useEffect, useRef, useState } from 'react';
import { Pips, GameIcon, SkillIcon, ROMAN } from '../components/ui.jsx';
import { COMPANION_DB, SKILL2_UNLOCK_LEVEL, companionLoadout, FOOD_DB, companionStats, bondHearts, bondPerkFor, BOND_THRESHOLDS, isEvolved, PARTY_SLOT_COSTS, MAX_PARTY_SLOTS, COMPANION_LEVEL_CAP } from '../game/companionData.js';
import { companionSkillArtFor } from '../game/companionSkillArt.js';
import { gearFor, gearTier } from '../game/companionGearData.js';
import { TIER_COSTS, MAX_TIER } from '../game/skillData.js';
import { TierActions } from '../components/UpgradeAll.jsx';

const MAX_SLOTS = MAX_PARTY_SLOTS;
const MAX_HEARTS = 5;

/** Shared Unlock / Upgrade / Max button. aria-disabled (not disabled) keeps it focusable, as SkillCard does. */
export function TierButton({ upgradeAll, ...props }) {
    // upgradeAll = { engine, kind, id }: adds the Upgrade all button once the item is owned
    if (!upgradeAll) return <TierButtonCore {...props} />;
    return (
        <TierActions upgradeAll={props.tier > 0 ? { ...upgradeAll, souls: props.souls } : null}>
            <TierButtonCore {...props} />
        </TierActions>
    );
}

function TierButtonCore({ tier, unlockCost, souls, onUnlock, onUpgrade, descId, attrs }) {
    if (tier >= MAX_TIER) return <button className="btn btn--ghost" aria-disabled="true" aria-describedby={descId}>Max</button>;
    const owned = tier > 0;
    const cost = owned ? TIER_COSTS[tier + 1] : unlockCost;
    const affordable = souls >= cost;
    const verb = owned ? 'Upgrade' : 'Unlock';
    return (
        <button className="btn btn--gold" {...attrs[owned ? 'upgrade' : 'unlock']} aria-disabled={!affordable} aria-describedby={descId}
            onClick={() => { if (affordable) (owned ? onUpgrade : onUnlock)(); }}>
            {affordable ? `${verb} · ${cost}` : `Need ${cost}`}
        </button>
    );
}

function nextText(item, tier) {
    if (tier >= MAX_TIER) return 'Fully upgraded';
    const t = item.tiers[tier]; // tier index of the next tier (tiers[] is zero-based)
    return t ? `${tier > 0 ? `Tier ${ROMAN[tier + 1]}` : 'Unlock'}: ${t.text}` : '';
}

function GearRow({ item, meta, engine }) {
    const tier = (meta.companionGear || {})[item.id] || 0;
    const descId = `menag-next-${item.id}`;
    const cost = tier > 0 ? TIER_COSTS[tier + 1] : item.unlockCost;
    const next = nextText(item, tier);
    return (
        <li className="gear-row" data-gear={item.id}>
            <span className="gear-row__icon" aria-hidden="true"><GameIcon glyph={item.icon} /></span>
            <div className="gear-row__text">
                <h5 className="gear-row__name">{item.name} <span className="muted">· {item.slot}</span></h5>
                <span className="skill-card__tier">
                    <Pips value={tier} max={MAX_TIER} label={`${item.name} tier`} />
                    <span className="muted">{tier > 0 ? `Tier ${ROMAN[tier]}` : 'Not owned'}</span>
                </span>
                <p className="gear-row__now">{tier > 0 ? gearTier(item, tier).text : 'Not owned.'}</p>
                {tier < MAX_TIER && <p className="gear-row__next muted">{next}</p>}
            </div>
            <span id={descId} className="sr-only">{tier < MAX_TIER ? `${next}, ${cost} souls` : next}</span>
            <TierButton tier={tier} unlockCost={item.unlockCost} souls={meta.souls} descId={descId}
                attrs={{ unlock: { 'data-unlock-gear': true }, upgrade: { 'data-upgrade-gear': true } }}
                onUnlock={() => engine.unlockGear(item.id)} onUpgrade={() => engine.upgradeGear(item.id)}
                upgradeAll={{ engine, kind: 'gear', id: item.id }} />
        </li>
    );
}

const Art = ({ id, color }) => <span className="companion-skill__icon"><SkillIcon art={companionSkillArtFor(id)} accent={color} /></span>;

function SkillRow({ c, s, st, meta, engine }) {
    const { owned, slots } = companionLoadout(c.id, st);
    const has = st.unlocked && owned.includes(s.id), affordable = meta.souls >= s.souls;
    const descId = `menag-skill-${s.id}`;
    // Buying replaces the button: keyboard focus moves on to the slot buttons that take its place
    const rowRef = useRef(null), bought = useRef(false);
    useEffect(() => {
        if (!has || !bought.current) return;
        bought.current = false;
        const next = rowRef.current && rowRef.current.querySelector('[data-comp-slot="2"]');
        if (next) next.focus();
    }, [has]);
    return (
        <li className="companion-skill" data-comp-skill={s.id} ref={rowRef}>
            <Art id={s.id} color={c.color} />
            <div className="companion-skill__text">
                <h5 className="companion-skill__name">{s.name}</h5>
                <p className="muted companion-skill__cost">{s.energy} Energy · {s.cooldown} turns{!s.souls ? ' · Signature' : has ? '' : ` · ${s.souls} Souls`}</p>
                <p id={descId}>{s.desc}</p>
            </div>
            {st.unlocked && !has && <button className="btn btn--gold" data-buy-comp-skill aria-disabled={!affordable} aria-describedby={descId} aria-label={affordable ? `Unlock ${s.name} for ${s.souls} Souls` : `${s.name}: need ${s.souls} Souls`}
                onClick={() => { if (affordable) { bought.current = true; engine.buyCompanionSkill(c.id, s.id); } }}>{affordable ? `Unlock · ${s.souls}` : `Need ${s.souls}`}</button>}
            {has && owned.length > 1 && <div className="companion-skill__slots" role="group" aria-label={`Slot for ${s.name}`}>
                {[0, 1].map(i => {
                    const on = slots[i] === s.id;
                    // Slot 1 is never empty: its own skill stays, and cannot leave while slot 2 has nothing to swap in
                    const fixed = slots[0] === s.id && (i === 0 || !slots[1]);
                    return <button key={i} className={`btn ${on ? 'btn--gold' : 'btn--ghost'}`} data-comp-slot={i + 1} aria-pressed={on} aria-disabled={fixed || undefined} aria-label={`${s.name} in slot ${i + 1}`}
                        onClick={() => { if (fixed) return; if (!on) engine.setCompanionSkill(c.id, i, s.id); else if (i === 1) engine.setCompanionSkill(c.id, 1, null); }}>Slot {i + 1}</button>;
                })}
            </div>}
        </li>
    );
}

function CompanionCard({ c, meta, engine }) {
    const st = engine.companionState(c.id);
    const [renaming, setRenaming] = useState(false);
    const [draft, setDraft] = useState(st.nickname || '');
    const inputRef = useRef(null);
    const renameBtnRef = useRef(null);
    const restoreFocusRef = useRef(false);
    const party = meta.party || [];
    const inParty = party.includes(c.id);
    const slots = meta.partySlots || 1;
    const full = !inParty && party.length >= slots;
    const evolved = isEvolved(st.tier);
    const baseName = evolved ? c.evolvedName : c.name;
    const hearts = bondHearts(st.bondXp);
    const perk = bondPerkFor(hearts);
    const nextXp = hearts < MAX_HEARTS ? BOND_THRESHOLDS[hearts] : null;
    const stats = companionStats(c.id, { level: 1, tier: Math.max(1, st.tier), bondHearts: hearts });
    const displayName = perk.canRename && st.nickname ? st.nickname : baseName;
    const food = FOOD_DB[c.favouriteFood];
    const descId = `menag-next-${c.id}`;
    const cost = st.unlocked ? TIER_COSTS[st.tier + 1] : c.unlockCost;
    const closeRename = (restoreFocus = true) => {
        restoreFocusRef.current = restoreFocus;
        setRenaming(false);
    };
    useEffect(() => {
        if (!renaming) {
            if (restoreFocusRef.current) {
                restoreFocusRef.current = false;
                renameBtnRef.current && renameBtnRef.current.focus();
            }
            return;
        }
        inputRef.current && inputRef.current.focus();
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setDraft(st.nickname || '');
                closeRename(true);
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [renaming, st.nickname]);
    const saveRename = (e) => {
        e.preventDefault();
        engine.renameCompanion(c.id, draft);
        closeRename(true);
    };
    return (
        <article className={`companion-card${st.unlocked ? '' : ' companion-card--locked'}${st.tier >= MAX_TIER ? ' companion-card--max' : ''}`} data-companion={c.id}>
            <header className="companion-card__head">
                <span className="companion-card__icon" aria-hidden="true"><GameIcon glyph={evolved ? c.evolvedIcon : c.icon} /></span>
                <div className="companion-card__title">
                    <h3 className="companion-card__name">{displayName}</h3>
                    <p className="muted">{c.role} · Max Lv {COMPANION_LEVEL_CAP}</p>
                </div>
            </header>
            <div className="skill-card__tier">
                <Pips value={st.tier} max={MAX_TIER} label={`${c.name} tier`} />
                <span className="muted">{st.unlocked ? `Tier ${ROMAN[st.tier]}` : 'Locked'}</span>
                {st.unlocked && <span className="bond" role="img" aria-label={`Bond: ${hearts} of ${MAX_HEARTS} hearts`}>
                    {Array.from({ length: MAX_HEARTS }, (_, i) => <span key={i} className={`bond__heart${i < hearts ? ' bond__heart--on' : ''}`}>{i < hearts ? '♥' : '♡'}</span>)}
                </span>}
            </div>
            {st.unlocked && (
                <p className="companion-card__bond muted" data-bond-perk>
                    <strong>{perk.name}</strong> ({hearts}♥): {perk.desc}
                    {nextXp !== null ? ` · Next ♥ at ${nextXp} XP (${st.bondXp}/${nextXp})` : ''}
                </p>
            )}
            {st.unlocked && perk.canRename && (
                renaming ? (
                    <form className="companion-rename" onSubmit={saveRename}>
                        <input ref={inputRef} className="companion-rename__input" type="text" maxLength={20} placeholder={baseName}
                            aria-label={`Nickname for ${baseName}`} value={draft} onChange={e => setDraft(e.target.value)} />
                        <button type="submit" className="btn btn--gold" data-rename-save>Save</button>
                        <button type="button" className="btn btn--ghost" onClick={() => { setDraft(st.nickname || ''); closeRename(true); }}>Cancel</button>
                    </form>
                ) : (
                    <button ref={renameBtnRef} type="button" className="btn btn--ghost companion-rename__btn" data-rename-companion
                        onClick={() => { setDraft(st.nickname || ''); setRenaming(true); }}>
                        {st.nickname ? 'Change nickname' : 'Rename (5♥)'}
                    </button>
                )
            )}
            <dl className="companion-stats" aria-label="Level 1 stats">
                {[['HP', stats.maxHp], ['ATK', stats.atk], ['DEF', stats.def], ['SPD', stats.spd], ['CRIT', `${stats.crit}%`]].map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>
                ))}
            </dl>
            <ul className="companion-abilities">
                {[['Passive', c.passive], ['Ultimate', c.ultimate]].map(([kind, a]) => (
                    <li key={a.id}><Art id={a.id} color={c.color} /><span><strong>{a.name}</strong> <span className="muted">{kind}.</span> {a.desc}</span></li>
                ))}
            </ul>
            <div className="companion-skills">
                <h4 className="companion-skills__title">Skills <span className="muted">· brings two, slot 2 opens at Lv {SKILL2_UNLOCK_LEVEL}</span></h4>
                <ul className="gear-list">{c.skills.map(s => <SkillRow key={s.id} c={c} s={s} st={st} meta={meta} engine={engine} />)}</ul>
            </div>
            <p className="muted companion-card__food">Favourite food: {food ? `${food.icon} ${food.name}` : c.favouriteFood}</p>
            <span id={descId} className="sr-only">{st.unlocked ? (st.tier >= MAX_TIER ? 'Fully upgraded' : `Upgrade to Tier ${ROMAN[st.tier + 1]}, ${cost} souls`) : `Unlock ${c.name}, ${cost} souls`}</span>
            <div className="companion-card__actions">
                <TierButton tier={st.tier} unlockCost={c.unlockCost} souls={meta.souls} descId={descId}
                    attrs={{ unlock: { 'data-unlock': true }, upgrade: { 'data-upgrade-companion': true } }}
                    onUnlock={() => engine.unlockCompanion(c.id)} onUpgrade={() => engine.upgradeCompanion(c.id)}
                    upgradeAll={{ engine, kind: 'companion', id: c.id }} />
                {st.unlocked && (
                    <button className={`btn ${inParty ? 'btn--gold' : 'btn--ghost'}`} data-party-toggle aria-pressed={inParty} aria-disabled={full}
                        onClick={() => { if (full) return; engine.setParty(inParty ? party.filter(id => id !== c.id) : [...party, c.id]); }}>
                        {inParty ? 'In party' : full ? 'Party full' : 'Add to party'}
                    </button>
                )}
            </div>
            <details className="companion-gear">
                <summary>Gear&nbsp;<span className="muted">({gearFor(c.id).length} items)</span></summary>
                <ul className="gear-list">{gearFor(c.id).map(item => <GearRow key={item.id} item={item} meta={meta} engine={engine} />)}</ul>
            </details>
        </article>
    );
}

const FILTERS = [['all', 'All'], ['owned', 'Owned'], ['locked', 'Locked']];

export default function HubMenagerie({ meta, engine }) {
    const [filter, setFilter] = useState('all');
    const roster = Object.values(COMPANION_DB);
    const by = { all: roster, owned: roster.filter(c => engine.companionState(c.id).unlocked), locked: roster.filter(c => !engine.companionState(c.id).unlocked) };
    const slots = meta.partySlots || 1;
    const nextSlot = slots + 1;
    const maxed = nextSlot > MAX_SLOTS;
    const cost = maxed ? null : PARTY_SLOT_COSTS[nextSlot];
    const affordable = !maxed && meta.souls >= cost;
    return (
        <section className="hub-menagerie" aria-labelledby="hub-menagerie-h">
            <h2 id="hub-menagerie-h" className="hub-section__title">Menagerie</h2>
            <div className="party-strip">
                <span className="party-strip__count">Party <span className="num">{(meta.party || []).length}</span>/{MAX_SLOTS} <span className="muted">· {slots} slot{slots > 1 ? 's' : ''} open</span></span>
                {maxed
                    ? <span className="muted" data-slots-maxed>All slots open</span>
                    : <button className="btn btn--gold" data-buy-slot aria-disabled={!affordable} onClick={() => { if (affordable) engine.buyPartySlot(); }}>
                        {affordable ? `Buy slot ${nextSlot} · ${cost}` : `Slot ${nextSlot}: need ${cost}`}
                    </button>}
            </div>
            <div className="menagerie-filter" role="group" aria-label="Show companions">
                {FILTERS.map(([id, label]) => (
                    <button key={id} type="button" className={`btn ${filter === id ? 'btn--gold' : 'btn--ghost'}`} data-menag-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                        {label} <span className="num">{by[id].length}</span>
                    </button>
                ))}
            </div>
            {by[filter].length === 0 && <p className="muted" data-menag-empty>{filter === 'owned' ? 'No companions yet.' : 'Every companion has joined you.'}</p>}
            <div className="menagerie-grid">
                {by[filter].map(c => <CompanionCard key={c.id} c={c} meta={meta} engine={engine} />)}
            </div>
        </section>
    );
}
