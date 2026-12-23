import { useRef, useState } from 'react';
import { useMeta } from '../bridge/engine.js';
import { PageShell, Pips, GameIcon, ROMAN } from '../components/ui.jsx';
import SkillGlyph from '../components/SkillGlyph.jsx';
import { HUB_UPGRADES, ALL_CLASSES, CLASS_INFO } from '../game/data.js';
import HubMenagerie from './HubMenagerie.jsx';
import HubArsenal from './HubArsenal.jsx';
import HubAccessCode from './HubAccessCode.jsx';
import { TierActions } from '../components/UpgradeAll.jsx';
import { SKILL_DB, MAX_TIER, skillsForClass, ownedTier, nextTierText } from '../game/skillData.js';

const TIER_COPY = [
    'The Hub is a cold room with one lit brazier.',
    'Banners hang where there were none. Others have heard you are still coming back.',
    'The Hub hums. Delvers you have never met leave offerings at the door.',
    'The Hub burns like a forge. Whatever waits at the bottom knows your name now.',
];
const KIND_LABEL = { passive: 'Passives', active: 'Skills', ultimate: 'Ultimate' };

function StatUpgrades({ meta, engine }) {
    return (
        <section className="hub-stats" aria-labelledby="hub-stats-h">
            <h2 id="hub-stats-h" className="hub-section__title">Stat Upgrades</h2>
            <div className="upgrade-list">
                {HUB_UPGRADES.map(u => {
                    const rank = meta[u.id] || 0;
                    const maxed = rank >= u.max;
                    const cost = engine.getHubUpgradeCost(u);
                    const affordable = meta.souls >= cost;
                    return (
                        <article key={u.id} data-upgrade={u.id} className={`upgrade${maxed ? ' upgrade--max' : ''}`}>
                            <span className="upgrade__icon" aria-hidden="true"><GameIcon glyph={u.icon} /></span>
                            <div className="upgrade__text">
                                <h3 className="upgrade__name">{u.name}</h3>
                                <p className="upgrade__desc">{u.desc}</p>
                                <Pips value={rank} max={u.max} label={`${u.name} rank`} />
                            </div>
                            <TierActions upgradeAll={{ engine, kind: 'stat', id: u.id, souls: meta.souls }}>
                                <button className="btn btn--gold" aria-disabled={maxed || !affordable} onClick={() => { if (!maxed && affordable) engine.buyHubUpgrade(u.id); }}>
                                    {maxed ? 'Maxed' : affordable ? `Buy · ${cost}` : `Need ${cost}`}
                                </button>
                            </TierActions>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

function SkillCard({ s, cls, meta, engine, onPreview, active }) {
    const tier = ownedTier(meta, s.id);
    const cost = engine.skillShopCost(s.id);
    const affordable = cost !== null && meta.souls >= cost;
    // aria-disabled (not disabled) keeps the button focusable: keyboard users can still reach and read
    // a skill they can't afford, and focus isn't dropped to <body> when a purchase empties the purse.
    const descId = `hub-next-${s.id}`;
    const next = nextTierText(s.id, tier);
    let action;
    if (tier >= MAX_TIER) action = <button className="btn btn--ghost" aria-disabled="true" aria-describedby={descId}>Max</button>;
    else if (tier <= 0) action = <button className="btn btn--gold" data-buy aria-disabled={!affordable} aria-describedby={descId} onClick={() => { if (affordable) engine.buySkill(s.id); }}>{affordable ? `Buy · ${cost}` : `Need ${cost}`}</button>;
    else action = <button className="btn btn--gold" data-upgrade-skill aria-disabled={!affordable} aria-describedby={descId} onClick={() => { if (affordable) engine.upgradeSkill(s.id); }}>{affordable ? `Upgrade · ${cost}` : `Need ${cost}`}</button>;
    return (
        <article className={`skill-card${tier <= 0 ? ' skill-card--locked' : ''}${tier >= MAX_TIER ? ' skill-card--max' : ''}${active ? ' skill-card--focus' : ''}`}
            data-skill={s.id} data-kind={s.kind} onMouseEnter={() => onPreview(s.id)} onFocus={() => onPreview(s.id)}>
            <SkillGlyph id={s.id} cls={cls} className="skill-card__icon" />
            <div className="skill-card__text">
                <h4 className="skill-card__name">{s.name}</h4>
                <p className="skill-card__desc">{s.desc}</p>
                <span className="skill-card__tier">
                    <Pips value={tier} max={MAX_TIER} label={`${s.name} tier`} />
                    <span className="muted">{tier > 0 ? `Tier ${ROMAN[tier]}` : 'Not owned'}</span>
                </span>
            </div>
            <span id={descId} className="sr-only">{next ? `${next}${cost !== null ? `, ${cost} souls` : ''}` : 'Fully upgraded'}</span>
            <TierActions upgradeAll={tier > 0 ? { engine, kind: 'skill', id: s.id, souls: meta.souls } : null}>{action}</TierActions>
        </article>
    );
}

function SkillShop({ meta, engine }) {
    const [cls, setCls] = useState('warrior');
    const [previewId, setPreviewId] = useState(null);
    const tabs = useRef({});
    const list = ['passive', 'active', 'ultimate'].map(kind => ({ kind, skills: skillsForClass(cls, kind) }));
    const shown = previewId && SKILL_DB[previewId] && SKILL_DB[previewId].cls === cls ? previewId : list[0].skills[0].id;
    const ps = SKILL_DB[shown];
    const pTier = ownedTier(meta, shown);
    const pCost = engine.skillShopCost(shown);

    // Arrow/Home/End keys move between class tabs (WAI-ARIA tabs pattern)
    const onTabKey = e => {
        const i = ALL_CLASSES.indexOf(cls);
        let next = null;
        if (e.key === 'ArrowRight') next = ALL_CLASSES[(i + 1) % ALL_CLASSES.length];
        else if (e.key === 'ArrowLeft') next = ALL_CLASSES[(i - 1 + ALL_CLASSES.length) % ALL_CLASSES.length];
        else if (e.key === 'Home') next = ALL_CLASSES[0];
        else if (e.key === 'End') next = ALL_CLASSES[ALL_CLASSES.length - 1];
        if (!next) return;
        e.preventDefault();
        setCls(next); setPreviewId(null);
        tabs.current[next] && tabs.current[next].focus();
    };

    return (
        <section className="hub-skills" aria-labelledby="hub-skills-h">
            <h2 id="hub-skills-h" className="hub-section__title">Skills</h2>
            <div className="hub-tabs" role="tablist" aria-label="Class" onKeyDown={onTabKey}>
                {ALL_CLASSES.map(c => (
                    <button key={c} role="tab" data-class={c} id={`hub-tab-${c}`} aria-selected={c === cls} aria-controls="hub-skill-panel"
                        tabIndex={c === cls ? 0 : -1} ref={el => { tabs.current[c] = el; }}
                        className={`hub-tab${c === cls ? ' hub-tab--on' : ''}`} onClick={() => { setCls(c); setPreviewId(null); }}>
                        {CLASS_INFO[c].name}
                    </button>
                ))}
            </div>
            <div className="hub-skills__body" id="hub-skill-panel" role="tabpanel" aria-labelledby={`hub-tab-${cls}`}>
                <div className="hub-skills__lists">
                    {list.map(({ kind, skills }) => (
                        <div key={kind} className="hub-skill-group">
                            <h3 className="hub-skill-group__title">{KIND_LABEL[kind]}</h3>
                            <div className="hub-skill-grid">
                                {skills.map(s => <SkillCard key={s.id} s={s} cls={cls} meta={meta} engine={engine} onPreview={setPreviewId} active={s.id === shown} />)}
                            </div>
                        </div>
                    ))}
                </div>
                <aside className="hub-preview" aria-label="Next tier preview">
                    <SkillGlyph id={shown} cls={cls} className="hub-preview__icon" />
                    <h3 className="hub-preview__name">{ps.name}</h3>
                    <p className="hub-preview__tier">{pTier > 0 ? `Tier ${ROMAN[pTier]} of V` : 'Not owned'}</p>
                    <p className="hub-preview__next">{nextTierText(shown, pTier) || 'Fully upgraded.'}</p>
                    {pCost !== null && <p className="hub-preview__cost"><span className="num">{pCost}</span> souls</p>}
                    <p className="hub-preview__t5 muted">Tier V: {ps.t5}</p>
                </aside>
            </div>
        </section>
    );
}

export default function Hub() {
    const { meta, engine } = useMeta();
    if (!engine) return null;
    const { tier, totalRank } = engine.getHubTier();

    return (
        <PageShell title="Archon Hub" className={`hub-page hub-tier-${tier}`}
            lede={TIER_COPY[tier]}
            aside={<div className="soul-count" aria-label={`${meta.souls} Archon Souls`}><span className="soul-count__n num">{meta.souls}</span><span className="soul-count__l">souls</span></div>}>
            <div className="hub-banners" aria-hidden="true">{Array.from({ length: Math.min(6, Math.floor(totalRank / 10)) }, (_, i) => <span key={i} className="hub-banner" style={{ '--i': i }} />)}</div>
            <StatUpgrades meta={meta} engine={engine} />
            <SkillShop meta={meta} engine={engine} />
            <HubMenagerie meta={meta} engine={engine} />
            <HubArsenal meta={meta} engine={engine} />
            {import.meta.env.DEV && <HubAccessCode engine={engine} />}
            <p className="page__note">Souls come from every run: 5 for each floor you reach, plus more for your level and gold. Each active mutator adds 15%. New skills and tiers apply from your next run.</p>
        </PageShell>
    );
}
