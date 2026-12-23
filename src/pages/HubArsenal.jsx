import { useRef, useState } from 'react';
import { Pips, GameIcon, ROMAN } from '../components/ui.jsx';
import { ALL_CLASSES, CLASS_INFO } from '../game/data.js';
import { arsenalFor } from '../game/arsenalData.js';
import { TIER_COSTS, MAX_TIER } from '../game/skillData.js';
import { TierButton } from './HubMenagerie.jsx';

function ArsenalRow({ item, meta, engine }) {
    const tier = (meta.arsenal || {})[item.id] || 0;
    const descId = `arsenal-next-${item.id}`;
    const cost = tier > 0 ? TIER_COSTS[tier + 1] : item.unlockCost;
    const next = tier >= MAX_TIER ? 'Fully upgraded' : `${tier > 0 ? `Tier ${ROMAN[tier + 1]}` : 'Unlock'}: ${item.tiers[tier].text}`;
    return (
        <article className={`upgrade arsenal-row${tier >= MAX_TIER ? ' upgrade--max' : ''}`} data-arsenal={item.id}>
            <span className="upgrade__icon" aria-hidden="true"><GameIcon glyph={item.icon} /></span>
            <div className="upgrade__text">
                <h4 className="upgrade__name">{item.name} <span className="muted">· {item.slot}</span></h4>
                <span className="skill-card__tier">
                    <Pips value={tier} max={MAX_TIER} label={`${item.name} tier`} />
                    <span className="muted">{tier > 0 ? `Tier ${ROMAN[tier]}` : 'Not owned'}</span>
                </span>
                <ol className="tier-ladder">
                    {item.tiers.map((t, i) => <li key={i} className={i + 1 === tier ? 'tier-ladder__now' : i + 1 < tier ? 'tier-ladder__done' : ''}><span className="muted">{ROMAN[i + 1]}</span> {t.text}</li>)}
                </ol>
            </div>
            <span id={descId} className="sr-only">{tier < MAX_TIER ? `${next}, ${cost} souls` : next}</span>
            <TierButton tier={tier} unlockCost={item.unlockCost} souls={meta.souls} descId={descId}
                attrs={{ unlock: { 'data-unlock-arsenal': true }, upgrade: { 'data-upgrade-arsenal': true } }}
                onUnlock={() => engine.unlockArsenal(item.id)} onUpgrade={() => engine.upgradeArsenal(item.id)}
                upgradeAll={{ engine, kind: 'arsenal', id: item.id }} />
        </article>
    );
}

export default function HubArsenal({ meta, engine }) {
    const [cls, setCls] = useState('warrior');
    const tabs = useRef({});
    const items = arsenalFor(cls);

    // Arrow keys move between class tabs (WAI-ARIA tabs pattern), as in the skill shop
    const onTabKey = e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = ALL_CLASSES[(ALL_CLASSES.indexOf(cls) + step + ALL_CLASSES.length) % ALL_CLASSES.length];
        setCls(next);
        tabs.current[next] && tabs.current[next].focus();
    };

    return (
        <section className="hub-arsenal" aria-labelledby="hub-arsenal-h">
            <h2 id="hub-arsenal-h" className="hub-section__title">Arsenal</h2>
            <div className="hub-tabs" role="tablist" aria-label="Arsenal class" onKeyDown={onTabKey}>
                {ALL_CLASSES.map(c => (
                    <button key={c} role="tab" data-class={c} id={`arsenal-tab-${c}`} aria-selected={c === cls} aria-controls="arsenal-panel"
                        tabIndex={c === cls ? 0 : -1} ref={el => { tabs.current[c] = el; }}
                        className={`hub-tab${c === cls ? ' hub-tab--on' : ''}`} onClick={() => setCls(c)}>
                        {CLASS_INFO[c].name}
                    </button>
                ))}
            </div>
            <div id="arsenal-panel" role="tabpanel" aria-labelledby={`arsenal-tab-${cls}`}>
                {items.length === 0
                    ? <p className="muted arsenal-soon">Coming soon: {CLASS_INFO[cls].name} arsenal.</p>
                    : <div className="upgrade-list arsenal-list">{items.map(it => <ArsenalRow key={it.id} item={it} meta={meta} engine={engine} />)}</div>}
            </div>
        </section>
    );
}
