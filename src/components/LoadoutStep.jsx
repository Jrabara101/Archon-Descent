import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Swords } from 'lucide-react';
import { Modal } from './ui.jsx';
import { SKILL_DB, skillsForClass, sanitizeLoadout } from '../game/skillData.js';
import { SKILL_ICON_ART, skillArtFor } from '../game/skillArt.js';
import { CLASS_INFO } from '../game/data.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const SLOT_KEYS = ['1', '4', '6'];

function SkillGlyph({ id, cls }) {
    const s = SKILL_DB[id];
    const art = skillArtFor(id, cls, s.name);
    const accent = (SKILL_ICON_ART[cls] || {}).accent;
    return (
        <svg className="skill-svg loadout-card__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ '--skill-accent': accent }}>
            <g className="skill-art" dangerouslySetInnerHTML={{ __html: art.svg }} />
        </svg>
    );
}

// Pre-run step (spec 5.6): pick 1 passive and up to 3 actives from the skills this profile owns.
// The pick is remembered per class and locked for the run.
export default function LoadoutStep({ cls, engine, onBegin, onBack }) {
    const owned = engine.getOwnedSkills();
    const initial = useMemo(() => sanitizeLoadout(cls, (engine.meta.lastLoadout || {})[cls] || null, owned), [cls]);
    const [passive, setPassive] = useState(initial.passive);
    const [actives, setActives] = useState(initial.actives.filter(Boolean));
    const passives = skillsForClass(cls, 'passive').filter(s => owned[s.id] > 0);
    const activeList = skillsForClass(cls, 'active').filter(s => owned[s.id] > 0);
    const ult = SKILL_DB[initial.ultimate];

    useEffect(() => {
        const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); onBack(); } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onBack]);

    const toggle = id => setActives(cur => cur.includes(id) ? cur.filter(x => x !== id) : cur.length >= 3 ? cur : [...cur, id]);
    const begin = () => {
        engine.setLastLoadout(cls, { passive, actives });
        onBegin();
    };
    const tierOf = id => ROMAN[owned[id] || 1];

    return (
        <Modal title={`${CLASS_INFO[cls].name} loadout`} wide className="loadout-step"
            actions={<>
                <button className="btn btn--ghost" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
                <button className="btn btn--primary" data-begin data-autofocus onClick={begin} disabled={!actives.length} title={actives.length ? undefined : 'Pick at least one skill'}><Swords size={16} aria-hidden="true" /> Begin</button>
            </>}>
            <p className="modal__lede">Choose 1 passive and up to 3 skills. Your picks stay fixed for this run.</p>

            <h3 className="loadout-step__head">Passive <span className="muted">· always on</span></h3>
            <div className="loadout-step__grid" role="radiogroup" aria-label="Passive">
                {passives.map(s => (
                    <button key={s.id} data-skill={s.id} role="radio" aria-checked={passive === s.id}
                        className={`loadout-card${passive === s.id ? ' loadout-card--on' : ''}`} onClick={() => setPassive(s.id)}>
                        <SkillGlyph id={s.id} cls={cls} />
                        <span className="loadout-card__text">
                            <span className="loadout-card__name">{s.name} <span className="loadout-card__tier">Tier {tierOf(s.id)}</span></span>
                            <span className="loadout-card__desc">{s.desc}</span>
                        </span>
                    </button>
                ))}
            </div>

            <h3 className="loadout-step__head">Skills <span className="muted">· {actives.length}/3 · keys 1, 4 and 6 (key 6 unlocks at level 7)</span></h3>
            <div className="loadout-step__grid" role="group" aria-label="Skills">
                {activeList.map(s => {
                    const slot = actives.indexOf(s.id);
                    const on = slot >= 0;
                    return (
                        <button key={s.id} data-skill={s.id} aria-pressed={on}
                            className={`loadout-card${on ? ' loadout-card--on' : ''}`} onClick={() => toggle(s.id)}
                            disabled={!on && actives.length >= 3}>
                            <SkillGlyph id={s.id} cls={cls} />
                            <span className="loadout-card__text">
                                <span className="loadout-card__name">{s.name} <span className="loadout-card__tier">Tier {tierOf(s.id)}</span></span>
                                <span className="loadout-card__desc">{s.desc} <span className="muted">Cooldown {s.cooldown}{s.mp ? ` · ${s.mp} MP` : ''}</span></span>
                            </span>
                            {on && <span className="loadout-card__key" aria-label={`key ${SLOT_KEYS[slot]}`}>{SLOT_KEYS[slot]}</span>}
                        </button>
                    );
                })}
            </div>

            {ult && <p className="loadout-step__ult"><span className="loadout-card__key">5</span> Ultimate: <strong>{ult.name}</strong> <span className="muted">· unlocks at level 10</span></p>}
        </Modal>
    );
}
