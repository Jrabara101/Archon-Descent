import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal, ROMAN } from './ui.jsx';
import { ui } from '../bridge/store.js';

const num = v => Number(v).toLocaleString('en-US');
const levelName = (unit, lv) => (unit === 'rank' ? `rank ${lv}` : `Tier ${ROMAN[lv]}`);

/**
 * "Upgrade all" for one owned Hub item: buys every remaining tier it can afford in one go,
 * after a confirmation. Shown only when two or more tiers are left; with one left, Upgrade does it.
 */
export function UpgradeAllButton({ engine, kind, id, souls }) {
    const [plan, setPlan] = useState(null); // snapshot shown in the confirmation
    const btnRef = useRef(null);
    const hostRef = useRef(null);
    const live = engine.upgradeAllPlan(kind, id);
    if (!live || live.remaining < 2) return null;

    const canBuyMany = live.steps >= 2;
    const all = live.steps === live.remaining;
    const label = !canBuyMany ? `All · need ${num(live.fullCost)}`
        : all ? `Upgrade all · ${num(live.cost)}`
            : `Up to ${levelName(live.unit, live.to)} · ${num(live.cost)}`;

    const restoreFocus = () => requestAnimationFrame(() => {
        if (btnRef.current && btnRef.current.isConnected) btnRef.current.focus({ preventScroll: true });
        else if (hostRef.current) { const b = hostRef.current.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
    });
    const close = () => { setPlan(null); restoreFocus(); };
    const confirm = () => {
        hostRef.current = btnRef.current && btnRef.current.parentElement;
        const done = engine.upgradeAll(kind, id);
        setPlan(null);
        if (done) ui.toast(`${done.name} upgraded to ${levelName(done.unit, done.to)}.`);
        restoreFocus();
    };

    return (
        <>
            <button ref={btnRef} type="button" className="btn btn--gold btn--all" data-upgrade-all={`${kind}:${id}`}
                aria-disabled={!canBuyMany} aria-haspopup="dialog"
                aria-label={`${label} souls, ${live.name}`}
                onClick={() => { if (canBuyMany) setPlan(live); }}>
                {label}
            </button>
            {plan && createPortal(
                <UpgradeAllConfirm plan={plan} souls={souls} onCancel={close} onConfirm={confirm} />,
                document.getElementById('root') || document.body,
            )}
        </>
    );
}

function UpgradeAllConfirm({ plan, souls, onCancel, onConfirm }) {
    const boxRef = useRef(null);
    // Escape cancels this dialog only (the Hub page would otherwise take it as "Back"),
    // and Tab stays inside the dialog while it is open.
    useEffect(() => {
        const onKey = e => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onCancel(); return; }
            if (e.key !== 'Tab' || !boxRef.current) return;
            const btns = [...boxRef.current.querySelectorAll('button')];
            if (!btns.length) return;
            const first = btns[0], last = btns[btns.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onCancel]);

    const partial = plan.to < plan.max;
    return (
        <div ref={boxRef} className="upgrade-all-layer" data-upgrade-all-dialog>
            <Modal title="Upgrade all?" tone="gold" className="upgrade-all-modal"
                actions={<>
                    <button type="button" className="btn btn--gold" data-upgrade-all-confirm onClick={onConfirm}>Upgrade all</button>
                    <button type="button" className="btn btn--ghost" data-upgrade-all-cancel data-autofocus onClick={onCancel}>Cancel</button>
                </>}>
                <p className="upgrade-all__name">{plan.name}</p>
                <p className="upgrade-all__path">
                    <span>{levelName(plan.unit, plan.from)}</span>
                    <span className="upgrade-all__arrow" aria-label="to">→</span>
                    <span className="upgrade-all__to">{levelName(plan.unit, plan.to)}</span>
                </p>
                <p>Costs <strong className="num">{num(plan.cost)}</strong> souls. You'll have <span className="num">{num(souls - plan.cost)}</span> left.</p>
                {partial && <p className="muted">That's as far as your souls go. {levelName(plan.unit, plan.max)} needs another {num(plan.fullCost - plan.cost)}.</p>}
            </Modal>
        </div>
    );
}

/** Upgrade button plus Upgrade all, side by side. */
export function TierActions({ children, upgradeAll }) {
    return (
        <div className="tier-actions">
            {children}
            {upgradeAll && <UpgradeAllButton {...upgradeAll} />}
        </div>
    );
}
