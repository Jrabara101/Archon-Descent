import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heart, X, ExternalLink } from 'lucide-react';
import { Modal } from './ui.jsx';
import { FAIR_PLAY_PITCH, getSupportLinks } from '../game/siteConfig.js';

export const SUPPORT_DISMISSED_KEY = 'archonDescent_supportDismissed';

export function isSupportDismissed() {
    try {
        return localStorage.getItem(SUPPORT_DISMISSED_KEY) === '1';
    } catch {
        return false;
    }
}

export function dismissSupportPrompt() {
    try {
        localStorage.setItem(SUPPORT_DISMISSED_KEY, '1');
    } catch {}
}

function SupportModal({ links, onClose }) {
    useEffect(() => {
        const onKey = e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [onClose]);

    const dialog = (
        <Modal
            title="Support the Archon"
            tone="gold"
            actions={<button type="button" className="btn btn--primary" data-autofocus onClick={onClose}>Close</button>}
        >
            <div className="support-modal" data-support-modal>
                <p className="modal__lede">{FAIR_PLAY_PITCH}</p>
                <p className="muted small">Archon's Descent stays completely free to play. If you're enjoying the descent, tips and pay-what-you-want support help fund future updates.</p>
                <div className="support-modal__links">
                    {links.map(link => (
                        <a
                            key={link.id}
                            className="btn support-modal__link"
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            <span>
                                <strong>{link.label}</strong>
                                <span className="support-modal__desc">{link.desc}</span>
                            </span>
                            <ExternalLink size={16} aria-hidden="true" />
                        </a>
                    ))}
                </div>
            </div>
        </Modal>
    );

    return typeof document !== 'undefined' && document.body ? createPortal(dialog, document.body) : dialog;
}

export default function SupportPrompt({ variant = 'title', onDismissed }) {
    const [dismissed, setDismissed] = useState(() => isSupportDismissed());
    const [open, setOpen] = useState(false);
    const triggerRef = useRef(null);
    const wasOpenRef = useRef(false);
    const links = getSupportLinks();

    useEffect(() => {
        if (wasOpenRef.current && !open && triggerRef.current) {
            triggerRef.current.focus();
        }
        wasOpenRef.current = open;
    }, [open]);

    if (!links.length || dismissed) return null;

    const onDismiss = () => {
        dismissSupportPrompt();
        setDismissed(true);
        setOpen(false);
        if (onDismissed) onDismissed();
    };

    const single = links.length === 1 ? links[0] : null;

    return (
        <>
            <span className={`support-prompt support-prompt--${variant}`} data-support-prompt={variant}>
                {single ? (
                    <a
                        ref={triggerRef}
                        className="support-prompt__action"
                        href={single.url}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <Heart size={14} aria-hidden="true" /> Support the Archon
                    </a>
                ) : (
                    <button
                        ref={triggerRef}
                        type="button"
                        className="support-prompt__action"
                        onClick={() => setOpen(true)}
                    >
                        <Heart size={14} aria-hidden="true" /> Support the Archon
                    </button>
                )}
                <button
                    type="button"
                    className="support-prompt__dismiss"
                    data-support-dismiss
                    aria-label="Dismiss support prompt"
                    title="Dismiss"
                    onClick={onDismiss}
                >
                    <X size={14} aria-hidden="true" />
                </button>
            </span>
            {open && !single && <SupportModal links={links} onClose={() => setOpen(false)} />}
        </>
    );
}
