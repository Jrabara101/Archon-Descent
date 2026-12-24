import { useState } from 'react';
import { resolveAccessCode } from '../game/accessCodes.js';

// Dev-build-only access code box at the bottom of the Archon Hub (rendered behind
// import.meta.env.DEV in Hub.jsx, so production builds drop it and the codes).
export default function HubAccessCode({ engine }) {
    const [code, setCode] = useState('');
    const [status, setStatus] = useState(null);

    const submit = (e) => {
        e.preventDefault();
        const reward = resolveAccessCode(code);
        if (!reward) {
            setStatus({ ok: false, text: 'Unknown code. Check the spelling and try again.' });
            return;
        }
        if (reward.toggle) {
            setStatus({ ok: true, text: `${reward.message}: ${engine.toggleDevFlag(reward.toggle) ? 'on' : 'off'}` });
        } else {
            engine.grantSouls(reward.souls);
            setStatus({ ok: true, text: reward.message });
        }
        setCode('');
    };

    return (
        <section className="hub-access" aria-labelledby="hub-access-h" data-access-code>
            <h2 id="hub-access-h" className="hub-access__title">Access code</h2>
            <p className="hub-access__hint">Developer build only. Players never see this box.</p>
            <form className="hub-access__form" onSubmit={submit}>
                <label className="sr-only" htmlFor="hub-access-input">Access code</label>
                <input
                    id="hub-access-input"
                    className="hub-access__input"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    maxLength={32}
                    placeholder="Enter a code"
                    value={code}
                    onChange={e => setCode(e.target.value)}
                />
                <button type="submit" className="btn btn--gold hub-access__btn" disabled={!code.trim()}>Redeem</button>
            </form>
            <p className={`hub-access__status${status ? (status.ok ? ' hub-access__status--ok' : ' hub-access__status--err') : ''}`} role="status" aria-live="polite">
                {status ? status.text : ''}
            </p>
        </section>
    );
}
