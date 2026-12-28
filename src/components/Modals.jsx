import { STANDARD_ROUTES } from '../game/floors/index.js';
import { useEffect, useRef, useState } from 'react';
import { Camera, Home, RotateCcw, Flame, Play as PlayIcon, Settings as SettingsIcon, Star, LogOut, Skull, HelpCircle, Share2, Check, Package, Utensils, Sparkles, Tag, Shield, Swords, Heart, Plus } from 'lucide-react';
import { useStore, ui } from '../bridge/store.js';
import { getEngine } from '../bridge/engine.js';
import { Modal, ItemGlyph, GameIcon, ROMAN, itemStatLine, formatTime, depthCode } from './ui.jsx';
import SkillGlyph from './SkillGlyph.jsx';
import HowToPlayModal from './HowToPlayModal.jsx';
import SupportPrompt from './SupportPrompt.jsx';
import { SettingsBody } from '../pages/Settings.jsx';
import { CLASS_INFO, LORE_DB } from '../game/data.js';
import { BIOMES, guardianNames } from '../game/biomes.js';
import { BIOME_TEXTURES } from '../game/sprites.js';
import { ENCHANT_MAP } from '../game/anvilData.js';
import { formatDailyShare, copyShareText } from '../game/dailyShare.js';

function TalentDraft({ choices, lvl }) {
    const engine = getEngine();
    return (
        <Modal title={`Level ${lvl}: choose a talent`} tone="gold" wide>
            <div className="talents">
                {choices.map((c, i) => (
                    <button key={c.id} className={`talent${c.classTalent ? ' talent--class' : ''}`} onClick={() => engine.pickTalent(c.id)} data-autofocus={i === 0 ? true : undefined}>
                        <span className="talent__icon" aria-hidden="true">{c.icon}</span>
                        <span className="talent__name">{c.name}</span>
                        <span className="talent__desc">{c.desc}</span>
                        {c.classTalent && <span className="talent__tag">Class talent</span>}
                        {c.preset && <span className="talent__tag talent__tag--preset">In your saved build</span>}
                        {c.synergy && <span className="talent__syn">Combos with {c.synergy.icon} {c.synergy.name}{c.synergy.owned ? ' (owned)' : ''}</span>}
                    </button>
                ))}
            </div>
        </Modal>
    );
}

function ShopSection({ id, title, icon, hint, tone, actions, arrived = false, children }) {
    const titleId = `shop-sec-title-${id}`;
    return (
        <section
            className={`shop-sec shop-sec--${tone}${arrived ? ' shop-sec--arrived' : ''}`}
            data-shop-section={id}
            id={`shop-sec-${id}`}
            aria-labelledby={titleId}
            tabIndex={-1}
        >
            <header className="shop-sec__head">
                <div className="shop-sec__lead">
                    {icon && <span className="shop-sec__icon" aria-hidden="true">{icon}</span>}
                    <div className="shop-sec__titles">
                        <h3 id={titleId} className="shop-sec__title">{title}</h3>
                        {hint && <p className="shop-sec__hint">{hint}</p>}
                    </div>
                </div>
                {actions && <div className="shop-sec__actions">{actions}</div>}
            </header>
            {children}
        </section>
    );
}

function StockCard({ it, gold, onBuy, owned = 0, worn = false, forName = '' }) {
    const afford = gold >= it.price;
    const locked = !!(it.equipped || worn || it.disabled);
    const poor = !locked && !afford;
    const fullDesc = forName ? `${it.desc} For ${forName}.` : it.desc;
    return (
        <button
            type="button"
            className={`stock__item${(worn || it.equipped) ? ' stock__item--on' : ''}${poor ? ' stock__item--poor' : ''}`}
            data-stock={it.id}
            title={fullDesc}
            disabled={locked || !afford}
            onClick={() => onBuy(it.id)}
        >
            <span className="stock__top">
                <span className="stock__icon" aria-hidden="true"><GameIcon glyph={it.icon} /></span>
                <span className="stock__name">{it.name}</span>
                {owned > 0 && <span className="stock__owned num">×{owned} carried</span>}
            </span>
            <span className="stock__desc">{fullDesc}</span>
            <span className="stock__foot">
                {worn
                    ? <span className="stock__price stock__price--tag">Worn</span>
                    : it.equipped
                        ? <span className="stock__price stock__price--tag">Equipped</span>
                        : it.disabled
                            ? <span className="stock__price stock__price--blocked">{it.disabledLabel || 'Blocked'}</span>
                            : <span className="stock__price num"><GameIcon iconKey="coin" /> {it.price}</span>}
            </span>
        </button>
    );
}

const SLOT_LABEL = { weapon: 'Weapon', armor: 'Armour', shield: 'Off-hand', collar: 'Collar' };

// One big equipment slot: the worn item's icon with its name below, or a dashed empty frame.
// The full effect text lives in the tooltip and the accessible label.
function GearSlot({ slot, item, glowing = false, badge = null }) {
    const slotLabel = SLOT_LABEL[slot] || slot;
    if (item) {
        const tierLabel = item.tier ? (ROMAN[item.tier] || item.tier) : null;
        const head = tierLabel ? `${item.name} (Tier ${tierLabel})` : item.name;
        const tooltip = item.text ? `${head}: ${item.text}` : head;
        return (
            <div
                className={`shop-gear-slot shop-gear-slot--filled${glowing ? ' shop-gear-slot--glow' : ''}`}
                data-gear-slot={slot}
                data-gear-id={item.id}
                role="img"
                title={tooltip}
                aria-label={`${slotLabel}: ${item.name}${tierLabel ? `, Tier ${tierLabel}` : ''}.${item.text ? ` ${item.text}` : ''}`}
            >
                <span className="shop-gear-slot__box" aria-hidden="true">
                    <GameIcon glyph={item.icon} />
                    {badge && <span className="shop-gear-slot__badge">{badge}</span>}
                </span>
                <span className="shop-gear-slot__label">{item.name}</span>
            </div>
        );
    }
    return (
        <div
            className="shop-gear-slot shop-gear-slot--empty"
            data-gear-slot={slot}
            role="img"
            title={`Empty ${slotLabel.toLowerCase()} slot`}
            aria-label={`${slotLabel}: empty`}
        >
            <span className="shop-gear-slot__box" aria-hidden="true">
                <Plus size={20} />
            </span>
            <span className="shop-gear-slot__label">{slotLabel}</span>
        </div>
    );
}
const CompanionGearSlot = GearSlot;

const STAT_NAME = { atk: 'ATK', def: 'DEF', hp: 'Max HP', spd: 'SPD' };
function collarText(col) {
    const bits = Object.entries(col.stats || {}).map(([k, v]) => (k === 'crit' ? `+${v}% Crit` : `+${v} ${STAT_NAME[k] || k.toUpperCase()}`));
    if (col.gaugePct) bits.push(`+${col.gaugePct}% Bond Gauge`);
    const ench = col.enchant && ENCHANT_MAP[col.enchant];
    if (ench) bits.push(`${ench.name} enchant (${ench.effect})`);
    return bits.length ? `${bits.join(', ')}.` : '';
}

// A party companion's collar slot plus the button that makes it the next collar's wearer.
function CollarRow({ c, selected, onPick, glowing }) {
    const col = c.collar;
    const ench = col && col.enchant && ENCHANT_MAP[col.enchant];
    const item = col && col.id ? { id: col.id, name: col.name, icon: col.icon, text: collarText(col) } : null;
    return (
        <div className={`shop-collar-row${selected ? ' shop-collar-row--on' : ''}${c.down ? ' shop-collar-row--down' : ''}`} data-collar-row={c.cid}>
            <GearSlot slot="collar" item={item} glowing={glowing} badge={ench ? <GameIcon glyph={ench.icon} /> : null} />
            <button
                type="button"
                className="shop-collar-row__pick"
                data-collar-target={c.cid}
                aria-pressed={selected}
                onClick={() => onPick(c.cid)}
            >
                <span className="shop-gear-row__icon" aria-hidden="true"><GameIcon glyph={c.icon} /></span>
                <span className="shop-collar-row__text">
                    <span className="shop-gear-row__name">{c.name}</span>
                    <span className="shop-collar-row__state">{selected ? 'Next collar goes here' : (c.down ? 'Knocked down' : 'Choose')}</span>
                </span>
            </button>
        </div>
    );
}

// The hero's Armory row: Weapon and Off-hand slots, always shown, with this floor's arsenal offers.
function HeroGearRow({ hero, offers, gold, onBuy, filledSlot }) {
    return (
        <div className="shop-gear-row shop-gear-row--hero" data-hero-row={hero.cls || 'hero'}>
            <div className="shop-gear-row__head">
                <span className="shop-gear-row__icon" aria-hidden="true"><Swords size={16} /></span>
                <span className="shop-gear-row__name">{hero.name}</span>
                {offers.length > 0 && <span className="shop-gear-row__sale-label">For sale</span>}
            </div>
            <div className="shop-gear-row__body">
                <div className="shop-gear-slots" aria-label={`${hero.name} equipment slots`}>
                    <GearSlot slot="weapon" item={hero.equipped.weapon} glowing={filledSlot === 'hero:weapon'} />
                    <GearSlot slot="shield" item={hero.equipped.shield} glowing={filledSlot === 'hero:shield'} />
                </div>
                {offers.length > 0 ? (
                    <div className="shop-gear-row__sale">
                        <div className="stock">
                            {offers.map(it => <StockCard key={it.id} it={it} gold={gold} onBuy={onBuy} />)}
                        </div>
                    </div>
                ) : (
                    <p className="shop-gear-row__empty muted" data-armory-empty>
                        {hero.hasUnlocked ? 'No arsenal gear on offer this floor.' : `Unlock arsenal gear for ${hero.name} in the Hub's Arsenal.`}
                    </p>
                )}
            </div>
        </div>
    );
}

function CompanionGearRow({ row, gold, onBuy, filledSlot }) {
    const showSlots = row.hasUnlocked || !!(row.equipped?.weapon || row.equipped?.armor) || row.offers.length > 0;
    return (
        <div className="shop-gear-row" data-gear-row={row.cid}>
            <div className="shop-gear-row__head">
                <span className="shop-gear-row__icon" aria-hidden="true"><GameIcon glyph={row.icon} /></span>
                <span className="shop-gear-row__name">{row.name}</span>
                {showSlots && row.offers.length > 0 && <span className="shop-gear-row__sale-label">For sale</span>}
            </div>
            {showSlots ? (
                <div className="shop-gear-row__body">
                    <div className="shop-gear-slots" aria-label={`${row.name} equipment slots`}>
                        <CompanionGearSlot slot="weapon" item={row.equipped?.weapon} glowing={filledSlot === `${row.cid}:weapon`} />
                        <CompanionGearSlot slot="armor" item={row.equipped?.armor} glowing={filledSlot === `${row.cid}:armor`} />
                    </div>
                    {row.offers.length > 0 ? (
                        <div className={`shop-gear-row__sale${row.offers.length > 1 ? ' shop-gear-row__sale--multi' : ''}`}>
                            <div className="stock">
                                {row.offers.map(it => (
                                    <StockCard key={it.id} it={it} gold={gold} onBuy={onBuy} />
                                ))}
                            </div>
                        </div>
                    ) : (
                        <p className="shop-gear-row__empty muted">No gear on offer this floor.</p>
                    )}
                </div>
            ) : (
                <p className="shop-gear-row__empty muted" data-gear-empty>
                    Unlock gear for {row.name} in the Hub&apos;s Menagerie.
                </p>
            )}
        </div>
    );
}

function Shop({ bark }) {
    const engine = getEngine();
    const hud = useStore(s => s.hud);
    const [msg, setMsg] = useState(null);
    const [target, setTarget] = useState(null);
    const [arrivedSec, setArrivedSec] = useState(null);
    const [filledSlot, setFilledSlot] = useState(null);
    const barRef = useRef(null);
    const rerollRef = useRef(null);
    const arriveTimerRef = useRef(null);
    const glowTimerRef = useRef(null);
    const stock = engine.getShopStock();
    const gold = hud ? hud.gold : 0;
    const carried = (hud && hud.consumables) || {};
    const party = stock.party || [];
    const gearRows = stock.gearByCompanion || [];
    const treats = stock.beastmasterSupplies || [];
    const collars = stock.collars || [];
    const revives = stock.revives || [];
    const showTreats = treats.length > 0;
    const showCollars = collars.length > 0 && party.length > 0;
    const showRevive = revives.length > 0;
    const collarTarget = party.find(c => c.cid === target) || party.find(c => !c.down) || party[0] || null;

    const isReducedMotion = () => (
        (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        || (typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion'))
    );

    const glowSlot = key => {
        if (isReducedMotion()) return;
        if (glowTimerRef.current) clearTimeout(glowTimerRef.current);
        setFilledSlot(key);
        glowTimerRef.current = setTimeout(() => setFilledSlot(null), 650);
    };

    const buy = id => {
        const gearItem = (stock.gear || []).find(x => x.id === id);
        const armsItem = (stock.arsenal || []).find(x => x.id === id);
        const res = engine.buyShopItem(id);
        setMsg(res);
        if (res && res.ok && gearItem) glowSlot(`${gearItem.companion}:${gearItem.slot}`);
        else if (res && res.ok && armsItem) glowSlot(`hero:${armsItem.slot}`);
    };

    const buyCollar = id => {
        const cid = collarTarget && collarTarget.cid;
        const res = engine.buyShopItem(id, cid);
        setMsg(res);
        if (res && res.ok && cid) glowSlot(`${cid}:collar`);
    };

    useEffect(() => () => {
        if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
        if (glowTimerRef.current) clearTimeout(glowTimerRef.current);
    }, []);

    useEffect(() => {
        const FOCUSABLE = 'button:not([disabled]), [href], input:not([type="hidden"]), select, [tabindex]:not([tabindex="-1"])';
        const onKeyDown = e => {
            const modal = barRef.current?.closest('.shop-modal');
            if (!modal || !modal.contains(document.activeElement)) return;
            let dx = 0, dy = 0;
            if (e.key === 'ArrowLeft') dx = -1;
            else if (e.key === 'ArrowRight') dx = 1;
            else if (e.key === 'ArrowUp') dy = -1;
            else if (e.key === 'ArrowDown') dy = 1;
            else return;

            const items = [...modal.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
            const current = document.activeElement;
            if (!items.includes(current)) return;

            const a = current.getBoundingClientRect();
            const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
            let best = null, bestScore = Infinity;
            for (const el of items) {
                if (el === current) continue;
                const b = el.getBoundingClientRect();
                const bx = b.left + b.width / 2, by = b.top + b.height / 2;
                const ddx = bx - ax, ddy = by - ay;
                const along = dx !== 0 ? ddx * dx : ddy * dy;
                if (along <= 4) continue;
                const across = dx !== 0 ? Math.abs(ddy) : Math.abs(ddx);
                const score = along + across * 2;
                if (score < bestScore) { bestScore = score; best = el; }
            }
            if (best) {
                e.preventDefault();
                best.focus();
                best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);

    const jumpTo = id => {
        const el = document.getElementById(`shop-sec-${id}`);
        if (!el) return;
        const barH = barRef.current ? Math.ceil(barRef.current.getBoundingClientRect().height) : 0;
        const reduced = isReducedMotion();
        el.style.scrollMarginTop = `${barH + 8}px`;
        el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
        const firstCard = el.querySelector('.stock__item:not(:disabled)');
        (firstCard || el).focus({ preventScroll: true });
        if (!reduced) {
            if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
            setArrivedSec(id);
            arriveTimerRef.current = setTimeout(() => setArrivedSec(null), 360);
        }
    };

    const reroll = () => {
        setMsg(engine.rerollShop());
        requestAnimationFrame(() => {
            const btn = rerollRef.current;
            if (btn && !btn.disabled) {
                btn.focus({ preventScroll: true });
            } else {
                const sup = document.getElementById('shop-sec-supplies');
                const fallback = sup?.querySelector('.stock__item:not(:disabled)') || sup;
                if (fallback) fallback.focus({ preventScroll: true });
            }
        });
    };

    const shownSections = [
        { id: 'supplies', title: 'Supplies' },
        { id: 'food', title: 'Food' },
        ...(showTreats ? [{ id: 'treats', title: 'Beastmaster treats' }] : []),
        ...(showCollars ? [{ id: 'collars', title: 'Collars' }] : []),
        { id: 'gear', title: 'Companion gear' },
        { id: 'armory', title: 'Armory' },
        ...(showRevive ? [{ id: 'revive', title: 'Revive' }] : []),
    ];

    const renderGrid = items => (
        <div className="stock">
            {items.map(it => (
                <StockCard key={it.id} it={it} gold={gold} onBuy={buy} owned={carried[it.id] || 0} />
            ))}
        </div>
    );

    const rerollBtn = (
        <button
            ref={rerollRef}
            type="button"
            className="btn btn--ghost shop-sec__reroll"
            data-shop-reroll
            disabled={gold < stock.rerollCost}
            onClick={reroll}
            aria-label={`Reroll the shelves for ${stock.rerollCost} gold`}
        >
            Reroll <span className="num">{stock.rerollCost}g</span>
        </button>
    );

    return (
        <Modal
            title="Merchant camp"
            tone="epic"
            wide
            className="shop-modal"
            actions={<button className="btn" onClick={() => ui.closeModal('shop')}>Leave camp</button>}
        >
            <p className="modal__lede">“{bark}”</p>

            <div ref={barRef} className="shop-bar" data-shop-bar>
                <div className="shop-bar__top">
                    <p className="modal__gold num"><GameIcon iconKey="coin" /> {gold} gold</p>
                    {msg && <p className={`shop-bar__status ${msg.ok ? 'ok' : 'warn'}`} role="status">{msg.message}</p>}
                </div>
                <nav className="shop-jump" aria-label="Shop sections">
                    {shownSections.map(sec => (
                        <button
                            key={sec.id}
                            type="button"
                            className="btn btn--ghost shop-jump__chip"
                            data-shop-jump={sec.id}
                            onClick={() => jumpTo(sec.id)}
                        >
                            {sec.title}
                        </button>
                    ))}
                </nav>
            </div>

            <ShopSection
                id="supplies"
                title="Supplies"
                icon={<Package size={16} />}
                tone="cyan"
                arrived={arrivedSec === 'supplies'}
                hint={`Potions are always stocked. Four rotating shelves change every floor${stock.rerollCount > 0 ? ` (rerolled ${stock.rerollCount}×)` : ''}.`}
                actions={rerollBtn}
            >
                {renderGrid(stock.supplies)}
            </ShopSection>

            <ShopSection
                id="food"
                title="Food"
                icon={<Utensils size={16} />}
                tone="green"
                arrived={arrivedSec === 'food'}
                hint="Feeds your whole party. Favourites count double."
            >
                {stock.foods.length === 0 ? <p className="muted">Nothing on offer this floor.</p> : renderGrid(stock.foods)}
            </ShopSection>

            {showTreats && (
                <ShopSection
                    id="treats"
                    title="Beastmaster treats"
                    icon={<Sparkles size={16} />}
                    tone="violet"
                    arrived={arrivedSec === 'treats'}
                    hint="Snacks and boosts for your companions."
                >
                    {renderGrid(treats)}
                </ShopSection>
            )}

            {showCollars && (
                <ShopSection
                    id="collars"
                    title="Collars"
                    icon={<Tag size={16} />}
                    tone="violet"
                    arrived={arrivedSec === 'collars'}
                    hint="Choose who wears it, then buy. A new collar keeps the old one's Anvil enchant."
                >
                    <div className="shop-collar-rows" role="group" aria-label="Collar wearer">
                        {party.map(c => (
                            <CollarRow
                                key={c.cid}
                                c={c}
                                selected={!!(collarTarget && collarTarget.cid === c.cid)}
                                onPick={setTarget}
                                glowing={filledSlot === `${c.cid}:collar`}
                            />
                        ))}
                    </div>
                    <div className="stock">
                        {collars.map(it => {
                            const worn = !!(collarTarget && collarTarget.collar && collarTarget.collar.id === it.id && (!it.enchant || collarTarget.collar.enchant === it.enchant));
                            return (
                                <StockCard
                                    key={it.id}
                                    it={it}
                                    gold={gold}
                                    worn={worn}
                                    forName={collarTarget ? collarTarget.name : ''}
                                    onBuy={buyCollar}
                                />
                            );
                        })}
                    </div>
                </ShopSection>
            )}

            <ShopSection
                id="gear"
                title="Companion gear"
                icon={<Shield size={16} />}
                tone="violet"
                arrived={arrivedSec === 'gear'}
                hint="Weapons and armour for your party."
            >
                {gearRows.length > 0 ? (
                    <div className="shop-gear-rows">
                        {gearRows.map(row => (
                            <CompanionGearRow
                                key={row.cid}
                                row={row}
                                gold={gold}
                                onBuy={buy}
                                filledSlot={filledSlot}
                            />
                        ))}
                    </div>
                ) : (
                    <p className="muted">No companions in your party.</p>
                )}
            </ShopSection>

            <ShopSection
                id="armory"
                title="Armory"
                icon={<Swords size={16} />}
                tone="gold"
                arrived={arrivedSec === 'armory'}
                hint="Arsenal gear for your class. Buying equips it, and your old piece goes to your bag."
            >
                {stock.heroGear ? (
                    <div className="shop-gear-rows shop-gear-rows--hero">
                        <HeroGearRow hero={stock.heroGear} offers={stock.arsenal} gold={gold} onBuy={buy} filledSlot={filledSlot} />
                    </div>
                ) : (stock.arsenal.length === 0 ? <p className="muted">Nothing on offer this floor.</p> : renderGrid(stock.arsenal))}
            </ShopSection>

            {showRevive && (
                <ShopSection
                    id="revive"
                    title="Revive"
                    icon={<Heart size={16} />}
                    tone="red"
                    arrived={arrivedSec === 'revive'}
                    hint="Bring a fallen companion back."
                >
                    {renderGrid(revives)}
                </ShopSection>
            )}
        </Modal>
    );
}

function BlackMarket({ bark }) {
    const engine = getEngine();
    const hud = useStore(s => s.hud);
    const [msg, setMsg] = useState(null);
    const stock = engine.getBlackMarketStock();
    const gold = hud ? hud.gold : 0;
    return (
        <Modal title="Wandering black market" tone="crimson" wide
            actions={<>
                <span className="gold-readout">Gold: <strong className="num">{gold}</strong></span>
                <button className="btn" onClick={() => ui.closeModal('blackMarket')}>Walk away</button>
            </>}>
            <p className="modal__lede">“{bark}”</p>
            <p className="muted">Every pact lasts the rest of the run. There is no undoing a signature.</p>
            <div className="pacts">
                {stock.map(it => (
                    <article key={it.id} className={`pact${it.owned ? ' pact--owned' : ''}`} data-pact={it.id}>
                        <header className="pact__head">
                            <span className="pact__icon" aria-hidden="true">{it.icon}</span>
                            <span className="pact__name">{it.name}</span>
                        </header>
                        <p className="pact__upside"><strong>Upside</strong> {it.upside}</p>
                        <p className="pact__curse"><strong>Curse</strong> {it.curse}</p>
                        <button className="btn pact__buy" data-pact-buy={it.id}
                            disabled={it.owned || gold < it.price}
                            onClick={() => setMsg(engine.buyBlackMarketItem(it.id))}>
                            {it.owned ? 'Claimed' : <>Seal pact · <span className="num">{it.price}g</span></>}
                        </button>
                    </article>
                ))}
            </div>
            {stock.length === 0 && <p className="muted">The cloth is bare. You already carry every curse I sell.</p>}
            {msg && <p className={msg.ok ? 'ok' : 'warn'} role="status">{msg.message}</p>}
        </Modal>
    );
}

const ANVIL_TABS = [
    ['upgrade', 'Upgrade'],
    ['enchant', 'Enchant'],
    ['fuse', 'Fuse'],
    ['skill_swap', 'Skill Swap'],
    ['revive', 'Revive']
];

function Anvil() {
    const engine = getEngine();
    useStore(s => s.hud); // re-read options whenever gold, inventory or loadout changes
    const [tab, setTab] = useState('upgrade');
    const [target, setTarget] = useState('weapon');
    const [msg, setMsg] = useState(null);
    const tabRefs = useRef({});
    const opts = engine.getAnvilOptions();
    const gold = engine.player ? engine.player.gold : 0;
    const revives = opts.revives || engine.getRevives();

    const onTabKey = e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const ids = ANVIL_TABS.map(t => t[0]);
        const next = ids[(ids.indexOf(tab) + step + ids.length) % ids.length];
        setTab(next);
        tabRefs.current[next] && tabRefs.current[next].focus();
    };

    const activeCollar = target.startsWith('collar:')
        ? (opts.collars || []).find(c => c.cid === target.slice(7))
        : null;
    const activeEnchant = activeCollar ? activeCollar.enchant : (opts.weapon ? opts.weapon.enchant : null);
    const canEnchantTarget = activeCollar ? true : !!opts.weapon;

    return (
        <Modal title="Arcane anvil" tone="orange" wide
            actions={<>
                <span className="gold-readout">Gold: <strong className="num">{gold}</strong></span>
                <button className="btn" onClick={() => ui.closeModal('anvil')}>Leave the anvil</button>
            </>}>
            <div className="tabs anvil__tabs" role="tablist" aria-label="Anvil services" onKeyDown={onTabKey}>
                {ANVIL_TABS.map(([id, label]) => (
                    <button key={id} role="tab" data-anvil-tab={id} aria-selected={tab === id}
                        ref={el => { tabRefs.current[id] = el; }}
                        className={`tab${tab === id ? ' tab--on' : ''}`}
                        onClick={() => { setTab(id); setMsg(null); }}>
                        {id === 'revive' && revives.length > 0 ? `${label} (${revives.length})` : label}
                    </button>
                ))}
            </div>

            {tab === 'upgrade' && (
                <div role="tabpanel" aria-label="Upgrade weapon">
                    <h3 className="modal__section">Upgrade weapon</h3>
                    {opts.upgrade ? (
                        opts.upgrade.cost !== null ? (
                            <button className={`stock__item${opts.upgrade.level > 0 ? ' stock__item--upgraded' : ''}`}
                                data-anvil-upgrade disabled={gold < opts.upgrade.cost}
                                onClick={() => setMsg(engine.upgradeWeapon())}>
                                <span className="stock__icon" aria-hidden="true"><GameIcon glyph={opts.upgrade.icon} /></span>
                                <span className="stock__name">
                                    {opts.upgrade.name} → {opts.upgrade.nextName}
                                    <span className="stock__desc">+{opts.upgrade.bonus} ATK (level {opts.upgrade.level}/{opts.upgrade.max}). Also boosts Storm arcs.</span>
                                </span>
                                <span className="stock__price num">{opts.upgrade.cost}</span>
                            </button>
                        ) : (
                            <p className="muted">{opts.upgrade.name} is fully upgraded (+{opts.upgrade.max}).</p>
                        )
                    ) : <p className="muted">Equip a weapon to upgrade it.</p>}
                </div>
            )}

            {tab === 'enchant' && (
                <div role="tabpanel" aria-label="Enchant weapon or collar">
                    <h3 className="modal__section">Enchant {activeCollar ? `${activeCollar.name}'s collar` : (opts.weapon ? opts.weapon.name : 'your weapon')}</h3>
                    <div className="anvil__targets" role="group" aria-label="Enchant target">
                        <button type="button" data-enchant-target="weapon"
                            className={`btn anvil__target${target === 'weapon' ? ' btn--gold' : ' btn--ghost'}`}
                            aria-pressed={target === 'weapon'} onClick={() => setTarget('weapon')}>
                            Your weapon
                        </button>
                        {(opts.collars || []).map(c => (
                            <button key={c.cid} type="button" data-enchant-target={`collar:${c.cid}`}
                                className={`btn anvil__target${target === `collar:${c.cid}` ? ' btn--gold' : ' btn--ghost'}`}
                                aria-pressed={target === `collar:${c.cid}`} onClick={() => setTarget(`collar:${c.cid}`)}>
                                <GameIcon glyph={c.icon} /> {c.collarName ? `${c.name}'s ${c.collarName}` : `${c.name} collar`}{c.enchant ? ` · ${c.enchant}` : ''}
                            </button>
                        ))}
                    </div>
                    {canEnchantTarget ? (
                        <div className="stock">
                            {opts.enchants.map(e => {
                                const isOn = activeEnchant === e.id;
                                return (
                                    <button key={e.id} data-anvil-enchant={e.id}
                                        className={`stock__item${isOn ? ' stock__item--on' : ''}`}
                                        disabled={isOn || gold < e.cost}
                                        onClick={() => setMsg(activeCollar ? engine.enchantCompanionCollar(activeCollar.cid, e.id, e.cost) : engine.enchantWeapon(e.id, e.cost))}>
                                        <span className="stock__icon" aria-hidden="true">{e.icon}</span>
                                        <span className="stock__name">{e.name}<span className="stock__desc">{e.effect} (30% chance){isOn ? ' · active' : ''}</span></span>
                                        <span className="stock__price num">{e.cost}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ) : <p className="muted">Equip a weapon to enchant it.</p>}
                    <p className="muted anvil__reactions">Reactions: Ember+Rime = Shatter · Storm+Rime = Superconduct · Venom+Ember = Toxic Flare · Bloodletter+Void = Hemorrhage.</p>
                </div>
            )}

            {tab === 'fuse' && (
                <div role="tabpanel" aria-label="Fuse items">
                    <h3 className="modal__section">Fuse</h3>
                    {opts.fuse ? (
                        <button className="stock__item" data-anvil-fuse onClick={() => { engine.craftUpgrade(opts.fuse.from, opts.fuse.to); setMsg({ ok: true, message: `Fused 3 ${opts.fuse.from} items into a ${opts.fuse.to} item.` }); }}>
                            <span className="stock__icon" aria-hidden="true">⬆️</span>
                            <span className="stock__name">Fuse 3 {opts.fuse.from} items<span className="stock__desc">Get one random {opts.fuse.to} item.</span></span>
                            <span className="stock__price">Free</span>
                        </button>
                    ) : <p className="muted">Fusing needs three plain items of the same rarity in your bag.</p>}
                </div>
            )}

            {tab === 'skill_swap' && (
                <div role="tabpanel" aria-label="Swap equipped skills">
                    <h3 className="modal__section">Skill Swap <span className="muted num">· {opts.skillSwap.cost} gold per swap</span></h3>
                    <div className="anvil__swaps">
                        {opts.skillSwap.slots.map(sl => (
                            <div key={String(sl.slot)} className="anvil__swap-group">
                                <p className="anvil__swap-head">
                                    <strong>{sl.label}</strong>: {sl.currentName}
                                    {sl.locked && <span className="muted"> · unlocks at Lv {sl.unlock}</span>}
                                </p>
                                {!sl.locked && (sl.candidates.length > 0 ? (
                                    <div className="stock">
                                        {sl.candidates.map(cand => (
                                            <button key={cand.id} className="stock__item" data-anvil-swap={`${sl.slot}:${cand.id}`}
                                                disabled={gold < opts.skillSwap.cost}
                                                onClick={() => setMsg(engine.anvilSwapSkill(sl.slot, cand.id))}>
                                                <span className="stock__icon" aria-hidden="true"><SkillGlyph id={cand.id} cls={engine.player.classType} className="" /></span>
                                                <span className="stock__name">{cand.name}<span className="stock__desc">{cand.desc}</span></span>
                                                <span className="stock__price num">{opts.skillSwap.cost}</span>
                                            </button>
                                        ))}
                                    </div>
                                ) : <p className="muted">No other owned {sl.kind}s available.</p>)}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'revive' && (
                <div role="tabpanel" aria-label="Revive companions">
                    <h3 className="modal__section">Revive companions</h3>
                    {revives.length > 0 ? (
                        <div className="stock">
                            {revives.map(r => (
                                <button key={r.cid} className="stock__item" data-anvil-revive={r.cid} disabled={gold < r.price}
                                    onClick={() => setMsg(engine.reviveCompanion(r.cid))}>
                                    <span className="stock__icon" aria-hidden="true"><GameIcon glyph={r.icon} /></span>
                                    <span className="stock__name">Revive {r.name}<span className="stock__desc">Level {r.level}. Returns at half health.</span></span>
                                    <span className="stock__price num">{r.price}</span>
                                </button>
                            ))}
                        </div>
                    ) : <p className="muted">All companions are on their feet.</p>}
                </div>
            )}

            {msg && <p className={msg.ok ? 'ok' : 'warn'} role="status">{msg.message}</p>}
        </Modal>
    );
}

function Forge({ offer, current }) {
    const engine = getEngine();
    return (
        <Modal title="The forge offers a weapon" tone="orange"
            actions={<>
                <button className="btn btn--primary" onClick={() => engine.acceptForgeSwap()}>Take the weapon</button>
                <button className="btn" onClick={() => engine.declineForgeSwap()}>Walk away</button>
            </>}>
            <div className="compare">
                <div className="compare__col">
                    <p className="compare__label">Offered</p>
                    <ItemGlyph item={offer} size="lg" />
                    <p className="compare__name rarity-text-epic">{offer.name}</p>
                    <p className="compare__stat">{itemStatLine(offer)}</p>
                    <p className="compare__note">{offer.traitDesc}</p>
                    <p className="compare__note">Also: +20% damage dealt for the rest of this run.</p>
                </div>
                <div className="compare__col compare__col--muted">
                    <p className="compare__label">Current</p>
                    <ItemGlyph item={current} size="lg" />
                    <p className="compare__name">{current ? current.name : 'Nothing equipped'}</p>
                    {current && <p className="compare__stat">{itemStatLine(current)}</p>}
                    <p className="compare__note">Goes to your bag if there is room.</p>
                </div>
            </div>
        </Modal>
    );
}

function BiomeStep({ biomes }) {
    const engine = getEngine();
    return (
        <Modal title="Choose the road below" wide>
            <div className="routes routes--biomes">
                {biomes.map((id, i) => {
                    const b = BIOMES[id], tex = BIOME_TEXTURES[id] || BIOME_TEXTURES.catacombs;
                    return (
                        <button key={id} className="route route--biome" data-biome={id} data-autofocus={i === 0 ? true : undefined} onClick={() => engine.chooseBiome(id)}>
                            <span className="route__swatch" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${tex.floor[0]} 50%, ${tex.wall[1]} 50%)`, borderColor: tex.wall[2] }} />
                            <span className="route__name">{b.name}</span>
                            <span className="route__desc">{b.look}.</span>
                            <span className="route__desc">{b.hazardText}</span>
                            <span className="route__guardian">Guardian: {guardianNames(id)}</span>
                        </button>
                    );
                })}
            </div>
        </Modal>
    );
}

const DOUBLE_CLICK_MS = 300;

function Route({ nextLevel, offer, biomes, afterBiome }) {
    return biomes && biomes.length
        ? <BiomeStep key="biome" biomes={biomes} />
        : <FloorStep key="floor" nextLevel={nextLevel} offer={offer} afterBiome={afterBiome} />;
}

function FloorStep({ nextLevel, offer, afterBiome }) {
    const engine = getEngine();
    // The tail of a double click on a biome card must not pick a floor as well
    const [openedAt] = useState(() => performance.now());
    const choose = id => { if (!afterBiome || performance.now() - openedAt > DOUBLE_CLICK_MS) engine.chooseRoute(id); };
    const routes = offer && offer.length ? offer : STANDARD_ROUTES;
    return (
        <Modal title={`The way to ${depthCode(nextLevel)} splits`} wide>
            <div className="routes">
                {routes.map(r => (
                    <button key={r.id} className={`route${r.danger ? ' route--danger' : ''}${r.kind === 'floor' ? ' route--floor' : ''}`} onClick={() => choose(r.id)}>
                        <span className="route__icon" aria-hidden="true">{r.icon}</span>
                        <span className="route__name">{r.name}</span>
                        <span className="route__desc">{r.desc}</span>
                    </button>
                ))}
            </div>
        </Modal>
    );
}

function FloorIntro({ name, rule, counter }) {
    useEffect(() => {
        const onKey = e => { e.preventDefault(); e.stopPropagation(); ui.closeModal('floorIntro'); };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, []);
    return (
        <Modal title={name} tone="gold" className="floor-intro"
            actions={<button className="btn btn--primary" onClick={() => ui.closeModal('floorIntro')}>Got it</button>}>
            <p className="floor-intro__rule">{rule}</p>
            <p className="floor-intro__counter muted">{counter}</p>
        </Modal>
    );
}

function PauseMenu({ depth, classType, lvl, timeMs, canSave }) {
    const engine = getEngine();
    const [view, setView] = useState('menu');
    const [confirm, setConfirm] = useState(false);
    if (view === 'settings') {
        return (
            <Modal title="Settings" wide actions={<button className="btn btn--primary" onClick={() => setView('menu')}>Done</button>}>
                <SettingsBody inRun />
            </Modal>
        );
    }
    return (
        <Modal title="Paused">
            <p className="modal__lede">{depth} · {CLASS_INFO[classType].name} level {lvl} · {formatTime(timeMs)}</p>
            <div className="stack">
                <button className="btn btn--primary" data-autofocus onClick={() => engine.togglePause()}><PlayIcon size={16} aria-hidden="true" /> Resume</button>
                <button className="btn" onClick={() => ui.openModal('howToPlay', { preRun: false, classType })}><HelpCircle size={16} aria-hidden="true" /> How to play</button>
                <button className="btn" onClick={() => setView('settings')}><SettingsIcon size={16} aria-hidden="true" /> Settings</button>
                <button className="btn" onClick={() => engine.saveLoadoutPreset()} title="Future talent drafts for this class will favor this run's talents"><Star size={16} aria-hidden="true" /> Save build preset</button>
                <button className="btn" onClick={() => engine.returnToTitle()}><LogOut size={16} aria-hidden="true" /> {canSave ? 'Save and quit to title' : 'Quit to title'}</button>
                {!confirm
                    ? <button className="btn btn--danger" onClick={() => setConfirm(true)}><Skull size={16} aria-hidden="true" /> Abandon run</button>
                    : <div className="confirm">
                        <p>End this run now? You keep the souls it has earned so far.</p>
                        <div className="row">
                            <button className="btn btn--danger" onClick={() => engine.abandonRun()}>Abandon run</button>
                            <button className="btn" onClick={() => setConfirm(false)}>Keep playing</button>
                        </div>
                    </div>}
            </div>
            {!canSave && <p className="muted small">Boss Rush, Endless and Trial runs can't be resumed later.</p>}
        </Modal>
    );
}

function Death({ headline, souls, timeMs, kills, killer, timesKilled, daily, bestDiff, classType, lvl }) {
    const engine = getEngine();
    const [copied, setCopied] = useState(false);
    const copyTimer = useRef(null);
    useEffect(() => () => clearTimeout(copyTimer.current), []);

    const onCopyDaily = async () => {
        if (!daily || !daily.run) return;
        const ok = await copyShareText(formatDailyShare(daily.run));
        if (ok) {
            setCopied(true);
            clearTimeout(copyTimer.current);
            copyTimer.current = setTimeout(() => setCopied(false), 2000);
            ui.toast('Daily result copied to clipboard.');
        } else {
            ui.toast('Could not access clipboard.');
        }
    };

    const killLine = timesKilled > 1
        ? `${killer} has ended ${timesKilled} of your descents now. It is starting to recognize you.`
        : `Ended by ${killer}.`;
    return (
        <Modal title="Died in the dark" tone="red"
            actions={<>
                <button className="btn btn--primary" onClick={() => ui.navigate('classes')}><RotateCcw size={16} aria-hidden="true" /> Descend again</button>
                {daily && daily.run && (
                    <button className="btn" data-copy-daily onClick={onCopyDaily}>
                        {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />} {copied ? 'Copied!' : 'Copy daily result'}
                    </button>
                )}
                <button className="btn" onClick={() => engine.exportBuildCard()}><Camera size={16} aria-hidden="true" /> Save build card</button>
                <button className="btn btn--ghost" onClick={() => ui.navigate('title')}><Home size={16} aria-hidden="true" /> Title</button>
            </>}>
            <p className="death__headline">{headline}</p>
            <p className="death__souls num">+{souls} Archon Souls</p>
            <p className="modal__lede">{killLine}</p>
            <dl className="statgrid statgrid--3">
                <div><dt>Class</dt><dd>{CLASS_INFO[classType].name} {lvl}</dd></div>
                <div><dt>Kills</dt><dd className="num">{kills}</dd></div>
                <div><dt>Time</dt><dd className="num">{formatTime(timeMs)}</dd></div>
            </dl>
            {bestDiff && (
                <p className={bestDiff.delta > 0 ? 'ok' : 'muted'}>
                    {bestDiff.prev === 0 ? `Your first recorded ${CLASS_INFO[classType].name} descent.`
                        : bestDiff.delta > 0 ? `New ${CLASS_INFO[classType].name} record: ${bestDiff.delta} floor${bestDiff.delta > 1 ? 's' : ''} deeper than your best.`
                        : bestDiff.delta === 0 ? `Tied your ${CLASS_INFO[classType].name} best of ${depthCode(bestDiff.prev)}.`
                        : `${-bestDiff.delta} floor${bestDiff.delta < -1 ? 's' : ''} short of your ${CLASS_INFO[classType].name} best (${depthCode(bestDiff.prev)}).`}
                </p>
            )}
            {daily && <p className="ok">{daily.isNew ? `New daily best: ${depthCode(daily.depth)}.` : `Today's best stands at ${depthCode(daily.depth)}.`}</p>}
            <SupportPrompt variant="death" />
        </Modal>
    );
}

function BossRushVictory({ ascension, guardians = 4, souls, timeMs, classType, lvl }) {
    const engine = getEngine();
    return (
        <Modal title="Gauntlet cleared" tone="gold"
            actions={<>
                <button className="btn btn--primary" onClick={() => engine.ascendBossRush()}><Flame size={16} aria-hidden="true" /> Ascend to tier {ascension + 1}</button>
                <button className="btn" onClick={() => engine.exportBuildCard()}><Camera size={16} aria-hidden="true" /> Save build card</button>
                <button className="btn btn--ghost" onClick={() => ui.navigate('title')}><Home size={16} aria-hidden="true" /> Title</button>
            </>}>
            <p className="death__headline">{ascension > 0 ? `All guardians fallen at ascension tier ${ascension}.` : `All ${guardians} floor guardians have fallen.`}</p>
            <p className="death__souls num">+{souls} Archon Souls</p>
            <p className="modal__lede">{CLASS_INFO[classType].name} level {lvl} · {formatTime(timeMs)}. Ascending keeps your character and brings the guardians back stronger.</p>
        </Modal>
    );
}

function TrialVictory({ name, title, newTitle, timeMs }) {
    return (
        <Modal title="Trial cleared" tone="orange"
            actions={<button className="btn btn--primary" onClick={() => ui.navigate('modes')}>Back to modes</button>}>
            <p className="death__headline">{name} complete in {formatTime(timeMs)}.</p>
            <p className="death__souls">{newTitle ? `Title earned: “${title}”` : `You already hold “${title}”.`}</p>
        </Modal>
    );
}

function Epilogue({ guardian = 'Void Archon Prime' }) {
    const engine = getEngine();
    const close = () => ui.closeModal('epilogue');
    return (
        <Modal title="The descent ends" tone="gold"
            actions={<>
                <button className="btn btn--primary" onClick={close}>Keep descending</button>
                <button className="btn" onClick={() => { close(); engine.exportBuildCard(); }}><Camera size={16} aria-hidden="true" /> Save build card</button>
            </>}>
            <div className="epilogue">
                <p>The {guardian} comes apart like a held breath finally let go. Beneath it there is no throne and no master. Only more stairs, and the sound of something very large deciding whether you are worth noticing.</p>
                <p>{LORE_DB[LORE_DB.length - 1]}</p>
                <p>You could climb now. Nobody would blame you. The Descent keeps going either way.</p>
            </div>
        </Modal>
    );
}

function HowToPlayHost({ preRun = false, classType = 'warrior' }) {
    const engine = getEngine();
    return <HowToPlayModal preRun={preRun} classType={classType} onClose={() => (engine ? engine.closeHowToPlay() : ui.closeModal('howToPlay'))} />;
}

const MODALS = {
    talent: TalentDraft, shop: Shop, blackMarket: BlackMarket, anvil: Anvil, forge: Forge, route: Route,
    pause: PauseMenu, howToPlay: HowToPlayHost, death: Death, bossRushVictory: BossRushVictory, trialVictory: TrialVictory, epilogue: Epilogue, floorIntro: FloorIntro,
};

export default function ModalHost() {
    const modals = useStore(s => s.modals);
    // Only the top modal is interactive; earlier ones stay hidden underneath.
    const top = modals[modals.length - 1];
    if (!top) return null;
    const Cmp = MODALS[top.type];
    return Cmp ? <Cmp key={top.type} {...top.props} /> : null;
}
