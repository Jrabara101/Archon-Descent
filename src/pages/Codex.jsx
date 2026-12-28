import { useRef } from 'react';
import { ui } from '../bridge/store.js';
import { useMeta } from '../bridge/engine.js';
import { PageShell, GameIcon, SkillIcon, Pips, ROMAN, artUrl, FOE_ART, formatTime, depthCode } from '../components/ui.jsx';
import { BESTIARY_DB, LORE_DB, LORE_CHAPTER_NAMES, LORE_CHAPTER_OF, CLASS_INFO, ALL_CLASSES } from '../game/data.js';
import { COMPANION_DB, FOOD_DB, bondHearts, bondPerkFor, isEvolved, COMPANION_LEVEL_CAP } from '../game/companionData.js';
import { companionSkillArtFor } from '../game/companionSkillArt.js';
import { gearFor } from '../game/companionGearData.js';
import { arsenalFor, ARSENAL_DB } from '../game/arsenalData.js';
import { ENCHANTS, REACTIONS } from '../game/anvilData.js';
import { BLACK_MARKET_ITEMS, COLLAR_ITEMS, ROTATING_SUPPLIES, BEASTMASTER_SUPPLIES } from '../game/merchantData.js';
import { MAX_TIER } from '../game/skillData.js';
import { codexTerrain } from '../game/terrain.js';

const TABS = [
    { id: 'bestiary', label: 'Bestiary' },
    { id: 'terrain', label: 'Terrain' },
    { id: 'companions', label: 'Companions' },
    { id: 'arsenal', label: 'Arsenal & Forge' },
    { id: 'market', label: 'Black Market' },
    { id: 'lore', label: 'Lore' },
    { id: 'achievements', label: 'Achievements' },
    { id: 'history', label: 'Run history' },
];

const REACTION_DESC = {
    shatter: { pair: 'Ember + Rime', desc: 'Clears Chill for a burst of ice-shatter damage.' },
    superconduct: { pair: 'Storm + Rime', desc: 'Stuns the target and arcs lightning within 2 tiles.' },
    toxic_flare: { pair: 'Venom + Ember', desc: 'Detonates Poison in a 2-tile blast and spreads Burn.' },
    hemorrhage: { pair: 'Bloodletter + Void', desc: 'Doubles Bleed duration and triggers heavy haemorrhage damage.' }
};

const TERRAIN_REACTIONS = [
    'Fire spreads along webs, one tile further each turn.',
    'Explosions break crates and secret walls, and set webs alight.',
    'Currents carry anyone, foes included.',
];

const NEW_TERRAIN_REACTIONS = [
    'Fire burns tall grass and living flesh, and melts ice into shallow water.',
    'Oil goes up all at once, and only once.',
    'Water stops fire in a cloud of steam that hides you like smoke.',
    'Lightning from charged tiles runs through any water joined to them.',
    'Explosions clear rubble and shatter crystals.',
];

function TerrainCodex({ meta, engine }) {
    const tiles = codexTerrain();
    const reactions = [...TERRAIN_REACTIONS, ...NEW_TERRAIN_REACTIONS];
    const floors = engine && engine.floorRegistry ? engine.floorRegistry() : [];
    const seen = (meta && meta.floorsSeen) || [];
    return (
        <>
            <h3 className="codex-section__title">Floor Atlas</h3>
            <p className="codex__progress">{floors.filter(f => seen.includes(f.id)).length} of {floors.length} floor types found.</p>
            <div className="codex-grid codex-grid--compact">
                {floors.map(f => {
                    const found = seen.includes(f.id);
                    return (
                        <article key={f.id} className="codex-card" data-codex-floor={f.id}>
                            <header className="codex-card__head">
                                <div className="codex-card__title"><h4>{found ? f.name : '???'}</h4></div>
                            </header>
                            {found
                                ? <><p>{f.rule}</p><p className="muted">{f.counter}</p></>
                                : <p className="muted">Not yet found. From B{String(f.minDepth).padStart(2, '0')}.</p>}
                        </article>
                    );
                })}
            </div>
            <h3 className="codex-section__title">Terrain</h3>
            <p className="codex__progress">Hazards hurt everyone who steps on them, foes and companions included. Hover or long-press a tile in a run to see what it does.</p>
            <div className="codex-grid codex-grid--compact">
                {tiles.map(([tile, info]) => (
                    <article key={tile} className="codex-card" data-codex-terrain={tile}>
                        <header className="codex-card__head">
                            <div className="codex-card__title"><h4>{info.name}</h4></div>
                        </header>
                        <p className="muted">{info.desc}</p>
                    </article>
                ))}
            </div>
            <h3 className="codex-section__title">Reactions</h3>
            <ul className="codex-list">
                {reactions.map(line => <li key={line}>{line}</li>)}
            </ul>
            <h3 className="codex-section__title">Who ignores what</h3>
            <p className="muted">Lava Orcs and Fire Elementals ignore lava. Void foes and Hex Weavers ignore webs. Drowned foes are not carried by currents. Bosses ignore all hazards.</p>
        </>
    );
}

function Bestiary({ meta }) {
    const keys = Object.keys(BESTIARY_DB);
    const known = keys.filter(k => (meta.bestiary || {})[k] > 0).length;
    return (
        <>
            <p className="codex__progress">{known} of {keys.length} creatures recorded. Defeat one to learn what it is.</p>
            <div className="bestiary">
                {keys.map(k => {
                    const e = BESTIARY_DB[k];
                    const kills = (meta.bestiary || {})[k] || 0;
                    const seen = kills > 0;
                    return (
                        <article key={k} className={`beast${seen ? '' : ' beast--unknown'}`}>
                            <div className="beast__art">
                                {FOE_ART.has(k)
                                    ? <img src={artUrl(`foe-${k}`, true)} alt="" loading="lazy" />
                                    : <span className="beast__emoji" aria-hidden="true">{seen ? e.icon : '?'}</span>}
                            </div>
                            <div className="beast__text">
                                <h3 className="beast__name">{seen ? e.name : 'Unknown creature'}</h3>
                                {seen && <p className="beast__kills num">Slain {kills}×</p>}
                                <p className="beast__lore">{seen ? e.lore : 'Nothing is known about this creature yet.'}</p>
                            </div>
                        </article>
                    );
                })}
            </div>
        </>
    );
}

function CompanionsCodex({ meta, engine }) {
    const list = Object.values(COMPANION_DB);
    const unlockedCount = list.filter(c => engine.companionState(c.id).unlocked).length;
    const totalGear = list.reduce((s, c) => s + gearFor(c.id).length, 0);
    const ownedGear = Object.values(meta.companionGear || {}).filter(t => t > 0).length;
    return (
        <>
            <p className="codex__progress">
                {unlockedCount} of {list.length} companions unlocked · {ownedGear} of {totalGear} Beastmaster gear pieces owned. Max in-run level: {COMPANION_LEVEL_CAP}.
            </p>
            <div className="codex-grid">
                {list.map(c => {
                    const st = engine.companionState(c.id);
                    const hearts = bondHearts(st.bondXp);
                    const perk = bondPerkFor(hearts);
                    const evolved = st.unlocked && isEvolved(st.tier);
                    const displayName = st.unlocked && perk.canRename && st.nickname
                        ? `${st.nickname} (${c.name})`
                        : (evolved ? `${c.evolvedName} (${c.name})` : c.name);
                    const food = FOOD_DB[c.favouriteFood];
                    const cGear = gearFor(c.id);
                    const ownedForC = cGear.filter(g => ((meta.companionGear || {})[g.id] || 0) > 0).length;
                    return (
                        <article key={c.id} className={`codex-card${st.unlocked ? '' : ' codex-card--locked'}`} data-codex-companion={c.id}>
                            <header className="codex-card__head">
                                <span className="codex-card__icon" aria-hidden="true"><GameIcon glyph={evolved ? c.evolvedIcon : c.icon} /></span>
                                <div className="codex-card__title">
                                    <h3>{displayName}</h3>
                                    <p className="muted">{c.role} · {c.personality}</p>
                                </div>
                                <span className={`codex-badge${st.unlocked ? ' codex-badge--gold' : ''}`}>
                                    {st.unlocked ? `Tier ${ROMAN[st.tier]}` : `${c.unlockCost} souls`}
                                </span>
                            </header>
                            <dl className="companion-stats" aria-label={`${c.name} base stats`}>
                                {[['HP', c.base.hp], ['ATK', c.base.atk], ['DEF', c.base.def], ['SPD', c.base.spd], ['CRIT', `${c.base.crit}%`]].map(([k, v]) => (
                                    <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>
                                ))}
                            </dl>
                            <ul className="codex-card__list">
                                {[[c.passive, 'Passive'], ...c.skills.map(s => [s, `${s.souls ? 'Skill' : 'Signature skill'}, ${s.energy} Energy`]), [c.ultimate, 'Ultimate, Lv 6']].map(([a, kind]) => (
                                    <li key={a.id} className="codex-skill"><span className="companion-skill__icon"><SkillIcon art={companionSkillArtFor(a.id)} accent={c.color} /></span><span><strong>{a.name}</strong> ({kind}): {a.desc}</span></li>
                                ))}
                                <li><strong>Tier III Evolution:</strong> {c.evolvedName} · <strong>Tier V:</strong> {c.ultimate.t5Desc}</li>
                            </ul>
                            <p className="codex-card__foot muted">
                                Favourite: {food ? `${food.icon} ${food.name}` : c.favouriteFood} · Gear {ownedForC}/{cGear.length}
                                {st.unlocked ? ` · Bond ${hearts}/5♥ (${perk.name})` : ''}
                            </p>
                        </article>
                    );
                })}
            </div>
        </>
    );
}

function ArsenalCodex({ meta }) {
    const ownedMap = meta.arsenal || {};
    const allItems = Object.values(ARSENAL_DB);
    const unlockedCount = allItems.filter(a => (ownedMap[a.id] || 0) > 0).length;
    const seenReactions = new Set((meta.stats && meta.stats.reactionsSeen) || []);
    const reactionList = Object.values(REACTIONS);
    return (
        <>
            <p className="codex__progress">
                {unlockedCount} of {allItems.length} Class Arsenal items unlocked · {seenReactions.size} of {reactionList.length} Element Reactions triggered.
            </p>

            <h3 className="codex-section__title">Element Reactions (Arcane Anvil &amp; Companion Collars)</h3>
            <div className="codex-grid codex-grid--compact">
                {reactionList.map(r => {
                    const seen = seenReactions.has(r.id);
                    const info = REACTION_DESC[r.id] || { pair: r.pair.join(' + '), desc: '' };
                    return (
                        <article key={r.id} className={`codex-card${seen ? ' codex-card--done' : ''}`} data-codex-reaction={r.id}>
                            <header className="codex-card__head">
                                <div className="codex-card__title">
                                    <h4 style={{ color: r.color }}>{r.name}</h4>
                                    <p className="muted">{info.pair}</p>
                                </div>
                                <span className={`codex-badge${seen ? ' codex-badge--done' : ''}`}>{seen ? 'Triggered' : 'Undiscovered'}</span>
                            </header>
                            <p className="muted">{info.desc}</p>
                        </article>
                    );
                })}
            </div>

            <h3 className="codex-section__title">Arcane Anvil Enchants (8 Elements)</h3>
            <div className="codex-grid codex-grid--compact">
                {ENCHANTS.map(e => (
                    <article key={e.id} className="codex-card" data-codex-enchant={e.id}>
                        <header className="codex-card__head">
                            <span className="codex-card__icon" aria-hidden="true">{e.icon}</span>
                            <div className="codex-card__title">
                                <h4>{e.name}</h4>
                                <p className="muted num">{e.cost}g · 30% on hit</p>
                            </div>
                        </header>
                        <p className="muted">{e.effect}</p>
                    </article>
                ))}
            </div>

            <h3 className="codex-section__title">Class Arsenals (30 Items · Depth-Scaled Past B04)</h3>
            {ALL_CLASSES.map(cls => {
                const items = arsenalFor(cls);
                const clsOwned = items.filter(a => (ownedMap[a.id] || 0) > 0).length;
                return (
                    <section key={cls} className="codex-class-group" data-codex-class={cls}>
                        <h4 className="codex-class-group__head">
                            {CLASS_INFO[cls].name} <span className="muted num">({clsOwned}/{items.length} unlocked)</span>
                        </h4>
                        <div className="codex-grid codex-grid--compact">
                            {items.map(a => {
                                const tier = ownedMap[a.id] || 0;
                                return (
                                    <article key={a.id} className={`codex-card${tier > 0 ? '' : ' codex-card--locked'}`} data-codex-arsenal={a.id}>
                                        <header className="codex-card__head">
                                            <span className="codex-card__icon" aria-hidden="true"><GameIcon glyph={a.icon} /></span>
                                            <div className="codex-card__title">
                                                <h5>{a.name}</h5>
                                                <p className="muted">{a.slot === 'shield' ? 'Off-hand' : 'Main-hand'}</p>
                                            </div>
                                            <span className={`codex-badge${tier >= MAX_TIER ? ' codex-badge--gold' : tier > 0 ? ' codex-badge--done' : ''}`}>
                                                {tier > 0 ? `Tier ${ROMAN[tier]}` : `${a.unlockCost} souls`}
                                            </span>
                                        </header>
                                        <span className="skill-card__tier">
                                            <Pips value={tier} max={MAX_TIER} label={`${a.name} tier`} />
                                        </span>
                                        <ul className="codex-card__list">
                                            <li><strong>T I / II:</strong> {a.tiers[0].text} / {a.tiers[1].text}</li>
                                            <li><strong>T III:</strong> {a.tiers[2].text}</li>
                                            <li><strong>T IV:</strong> {a.tiers[3].text}</li>
                                            <li><strong>T V:</strong> {a.tiers[4].text}</li>
                                        </ul>
                                    </article>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </>
    );
}

function BlackMarketCodex({ meta }) {
    const sealed = (meta.stats && meta.stats.pactsSealed) || {};
    const braved = BLACK_MARKET_ITEMS.filter(b => (sealed[b.id] || 0) > 0).length;
    const supplies = [...ROTATING_SUPPLIES, ...BEASTMASTER_SUPPLIES];
    return (
        <>
            <p className="codex__progress">
                {braved} of {BLACK_MARKET_ITEMS.length} Wandering Black Market pacts braved · {COLLAR_ITEMS.length} Beastmaster Collars catalogued.
            </p>

            <h3 className="codex-section__title">Wandering Black Market — Cursed Pacts (🎭)</h3>
            <p className="muted codex-section__note">Appears rarely on 25% of Merchant Camps and 12% of deeper floors (B03+). Every pact lasts the rest of the run.</p>
            <div className="codex-grid codex-grid--compact">
                {BLACK_MARKET_ITEMS.map(item => {
                    const count = sealed[item.id] || 0;
                    return (
                        <article key={item.id} className={`codex-card${count > 0 ? ' codex-card--done' : ''}`} data-codex-pact={item.id}>
                            <header className="codex-card__head">
                                <span className="codex-card__icon" aria-hidden="true">{item.icon}</span>
                                <div className="codex-card__title">
                                    <h4>{item.name}</h4>
                                    <p className="muted num">{item.price} gold</p>
                                </div>
                                <span className={`codex-badge${count > 0 ? ' codex-badge--crimson' : ''}`}>
                                    {count > 0 ? `Sealed ${count}×` : 'Untested'}
                                </span>
                            </header>
                            <p className="codex-curse__up"><strong>Upside:</strong> {item.upside}</p>
                            <p className="codex-curse__down"><strong>Curse:</strong> {item.curse}</p>
                        </article>
                    );
                })}
            </div>

            <h3 className="codex-section__title">Beastmaster Collars ({COLLAR_ITEMS.length})</h3>
            <div className="codex-grid codex-grid--compact">
                {COLLAR_ITEMS.map(col => (
                    <article key={col.id} className="codex-card" data-codex-collar={col.id}>
                        <header className="codex-card__head">
                            <span className="codex-card__icon" aria-hidden="true">{col.icon}</span>
                            <div className="codex-card__title">
                                <h4>{col.name}</h4>
                                <p className="muted num">{col.price} gold</p>
                            </div>
                        </header>
                        <p className="muted">{col.desc}</p>
                    </article>
                ))}
            </div>

            <h3 className="codex-section__title">Merchant Camp v2 — Field Supplies</h3>
            <div className="codex-grid codex-grid--compact">
                {supplies.map(s => (
                    <article key={s.id} className="codex-card" data-codex-supply={s.id}>
                        <header className="codex-card__head">
                            <span className="codex-card__icon" aria-hidden="true"><GameIcon glyph={s.icon} /></span>
                            <div className="codex-card__title">
                                <h4>{s.name}</h4>
                                <p className="muted num">{s.price} gold</p>
                            </div>
                        </header>
                        <p className="muted">{s.desc}</p>
                    </article>
                ))}
            </div>
        </>
    );
}

function Lore({ meta }) {
    const found = new Set(meta.lore || []);
    return (
        <>
            <p className="codex__progress">{found.size} of {LORE_DB.length} scraps recovered. Watch for 📜 on hostile floors.</p>
            {LORE_CHAPTER_NAMES.map((name, ci) => {
                const pages = LORE_DB.map((t, i) => ({ t, i })).filter(({ i }) => LORE_CHAPTER_OF[i].chapter === ci + 1);
                return (
                    <section key={name} className="lore-chapter">
                        <h3 className="lore-chapter__name">{name}</h3>
                        {pages.map(({ t, i }) => found.has(i)
                            ? <blockquote key={i} className="lore-page">{t}</blockquote>
                            : <p key={i} className="lore-page lore-page--missing">A missing page.</p>)}
                    </section>
                );
            })}
        </>
    );
}

function Achievements({ engine }) {
    const list = engine.getAchievementStatus();
    const done = list.filter(a => a.unlockedAt).length;
    return (
        <>
            <p className="codex__progress">{done} of {list.length} unlocked.</p>
            <ul className="achievements">
                {list.map(a => (
                    <li key={a.id} className={`achievement${a.unlockedAt ? ' achievement--done' : ''}`} data-achievement={a.id}>
                        <span className="achievement__icon" aria-hidden="true">{a.unlockedAt ? a.icon : '🔒'}</span>
                        <span className="achievement__name">{a.name}</span>
                        <span className="achievement__desc">{a.desc}</span>
                        <span className="achievement__date">{a.unlockedAt ? new Date(a.unlockedAt).toLocaleDateString() : ''}</span>
                    </li>
                ))}
            </ul>
        </>
    );
}

const MODE_LABEL = { normal: 'Descent', daily: 'Daily', bossrush: 'Boss Rush', endless: 'Endless', trial: 'Trial' };

function History({ meta }) {
    const runs = meta.runHistory || [];
    if (runs.length === 0) {
        return (
            <div className="empty">
                <p>No descents recorded yet. Your last 30 runs will appear here.</p>
                <button className="btn btn--primary" onClick={() => ui.navigate('classes')}>Start a descent</button>
            </div>
        );
    }
    const totalKills = runs.reduce((s, r) => s + (r.kills || 0), 0);
    const depthRuns = runs.filter(r => !r.mode || r.mode === 'normal' || r.mode === 'daily');
    const best = depthRuns.reduce((a, r) => (!a || r.depth > a.depth ? r : a), null);
    return (
        <>
            <p className="codex__progress">
                {runs.length} recent runs, {totalKills} kills.{best ? ` Deepest: ${depthCode(best.depth)} as ${CLASS_INFO[best.cls] ? CLASS_INFO[best.cls].name : best.cls}.` : ''}
            </p>
            <div className="table-wrap">
                <table className="history">
                    <thead><tr><th scope="col">Result</th><th scope="col">Class</th><th scope="col">Mode</th><th scope="col">Level</th><th scope="col">Kills</th><th scope="col">Time</th><th scope="col">Ended by</th><th scope="col">Date</th></tr></thead>
                    <tbody>
                        {runs.map((r, i) => {
                            const result = r.mode === 'bossrush' ? 'Cleared' : r.mode === 'endless' ? `Wave ${r.depth}` : r.mode === 'trial' ? (r.depth ? depthCode(r.depth) : 'Cleared') : depthCode(r.depth);
                            return (
                                <tr key={i}>
                                    <td className="num history__depth">{result}</td>
                                    <td>{CLASS_INFO[r.cls] ? CLASS_INFO[r.cls].name : r.cls}</td>
                                    <td>{MODE_LABEL[r.mode] || 'Descent'}</td>
                                    <td className="num">{r.lvl}</td>
                                    <td className="num">{r.kills}</td>
                                    <td className="num">{r.ms ? formatTime(r.ms) : '—'}</td>
                                    <td>{r.killer || '—'}</td>
                                    <td>{new Date(r.d).toLocaleDateString()}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </>
    );
}

export default function Codex({ params }) {
    const { meta, engine } = useMeta();
    const tabRefs = useRef({});
    const tab = TABS.some(t => t.id === (params && params.tab)) ? params.tab : 'bestiary';
    if (!engine) return null;

    const onTabKey = e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const ids = TABS.map(t => t.id);
        const next = ids[(ids.indexOf(tab) + step + ids.length) % ids.length];
        ui.navigate('codex', { tab: next });
        tabRefs.current[next] && tabRefs.current[next].focus();
    };

    const activeLabel = (TABS.find(t => t.id === tab) || TABS[0]).label;

    return (
        <PageShell title="Codex" className="codex-page">
            <div className="tabs codex-tabs" role="tablist" aria-label="Codex sections" onKeyDown={onTabKey}>
                {TABS.map(t => (
                    <button key={t.id} id={`codex-tab-${t.id}`} role="tab" data-codex-tab={t.id}
                        aria-selected={tab === t.id} aria-controls="codex-panel"
                        tabIndex={tab === t.id ? 0 : -1}
                        ref={el => { tabRefs.current[t.id] = el; }}
                        className={`tab${tab === t.id ? ' tab--on' : ''}`}
                        onClick={() => ui.navigate('codex', { tab: t.id })}>{t.label}</button>
                ))}
            </div>
            <div id="codex-panel" className="codex__body" role="tabpanel" aria-labelledby={`codex-tab-${tab}`}>
                <h2 className="sr-only">{activeLabel}</h2>
                {tab === 'bestiary' && <Bestiary meta={meta} engine={engine} />}
                {tab === 'terrain' && <TerrainCodex meta={meta} engine={engine} />}
                {tab === 'companions' && <CompanionsCodex meta={meta} engine={engine} />}
                {tab === 'arsenal' && <ArsenalCodex meta={meta} />}
                {tab === 'market' && <BlackMarketCodex meta={meta} />}
                {tab === 'lore' && <Lore meta={meta} />}
                {tab === 'achievements' && <Achievements engine={engine} />}
                {tab === 'history' && <History meta={meta} />}
            </div>
        </PageShell>
    );
}
