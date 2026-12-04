import { SKILL_DB } from '../game/skillData.js';
import { SKILL_ICON_ART, skillArtFor } from '../game/skillArt.js';

// A skill's icon, the same art as the HUD belt. Shared by the loadout step and the Archon Hub.
export default function SkillGlyph({ id, cls, className = 'loadout-card__icon' }) {
    const s = SKILL_DB[id];
    const art = skillArtFor(id, cls, s.name);
    const accent = (SKILL_ICON_ART[cls] || {}).accent;
    return (
        <svg className={`skill-svg ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ '--skill-accent': accent }}>
            <g className="skill-art" dangerouslySetInnerHTML={{ __html: art.svg }} />
        </svg>
    );
}
