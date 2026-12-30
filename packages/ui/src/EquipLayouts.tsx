/**
 * FOUR OTHER WAYS TO HOLD EQUIPMENT, for Casey to feel out (2026-12-30), behind the switch in equipLayoutConfig.ts.
 *
 *   sockets  round buttons set into the board's left gold frame, right beside your minions. One press each.
 *   belt     a slim bar under your minions with keys 1 to 7.
 *   minion   click a minion first: what you can use on it pops up above it. A small set stays at the old seat.
 *   pickup   one press puts an Equipment on your pointer. Click a minion to use it and the next one loads by itself.
 *
 * All of them use Equipment through equipItems.ts, and leave aiming to Recruit's one aim effect. THE ANCHOR: many effects
 * find the slot as `.equipslot .hpwrap` / `.heropowerbtn` / `.hpb-art`; exactly one element carries those names, the
 * selected Equipment's button.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EquipTip } from './EquipTip';
import { equipCarry } from './equipCarry';
import { fireEquipment, fireEquipmentOn, type EquipItem } from './equipItems';
import { isWorn, type EqLayout } from './equipLayoutConfig';
import { getEquipSlotConfig } from './equipSlotConfig';
import { escapeHasOwner } from './GameMenu';
import { PING_EQUIP } from './pings/pingKeys';
import { sfx } from './sfx';
import { rectToStage, stageHost, xToStage, yToStage } from './stage';
import { useGame } from './store';
import { renameTerms } from './terms';
import { EquipDrawers } from './EquipDrawers';
import { EquipWorn } from './EquipWorn';
import './equipLayouts.css';

export interface Props { items: EquipItem[]; selectedId: string; armed: boolean; live: boolean; children?: ReactNode }

const say = (it: EquipItem): string => `${it.name}: ${renameTerms(it.rule).replace(/\*\*/g, '')} ${it.cost} Gold.`;

export const Tip = ({ it }: { it: EquipItem }): JSX.Element => (
  <EquipTip name={it.name} gilded={it.gilded} rule={it.rule} next={it.next} uses={it.uses} shared={it.shared} amplified={it.amplified} tooDear={it.tooDear} />
);

const Art = ({ it }: { it: EquipItem }): JSX.Element => (it.art
  ? <img decoding="sync" src={it.art} alt="" draggable={false} />
  : <span className="hpb-glyph">⚒</span>);

/** One Equipment as one button: its picture, its cost, and a number only when it holds more than one charge. */
export function Token({ it, anchor, armed, live, k, style, on = 'press', onUse, onHover }: {
  it: EquipItem; anchor: boolean; armed: boolean; live: boolean; k?: number; style?: CSSProperties;
  /** What uses it: the press itself, a whole click, or nothing here (`none`: EquipWorn.tsx tells a click from a drag). */
  on?: 'press' | 'click' | 'none';
  onUse?: () => void; onHover: (id: string | null) => void;
}): JSX.Element {
  const state = armed ? 'armed' : it.ready ? 'ready' : it.uses === 0 ? 'spent' : 'waiting';
  const pic = <span className="eqt-pic"><Art it={it} /></span>;
  const use = (): void => { if (live && it.ready) (onUse ?? (() => fireEquipment(it)))(); };
  return (
    <button
      type="button" className={`eqt ${state}${it.amplified && it.uses > 0 ? ' amp' : ''}`} style={style} data-equip={it.id}
      aria-label={say(it)} aria-disabled={!it.ready}
      onPointerEnter={() => onHover(it.id)} onPointerLeave={() => onHover(null)}
      onPointerDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); if (on === 'press') use(); }}
      onClick={(e) => { if (on === 'click' && e.detail !== 0) use(); }}
      onKeyDown={(e) => { if (e.key === 'Enter') use(); }}
    >
      <span className="eqt-light" aria-hidden="true" />
      {anchor
        ? <span className="hpwrap" data-ping={PING_EQUIP}><span className="heropowerbtn" data-spec="equipment"><span className="hpb-art">{pic}</span></span></span>
        : pic}
      {it.uses > 0 && <span className={`eqt-cost${it.discounted ? ' less' : ''}${it.tooDear ? ' dear' : ''}`}><span className="costn">{it.cost}</span></span>}
      {it.uses > 1 && <span className={`eqt-uses${it.shared > 0 ? ' more' : ''}`}>×{it.uses}</span>}
      {k !== undefined && <span className="eqt-key" aria-hidden="true">{k}</span>}
    </button>
  );
}

// ── SOCKETS ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A socket under the pointer (or being aimed) grows to this, and its neighbours step aside by `SOCKET_ROOM` (u). */
export const SOCKET_BIG = 88;
const SOCKET_ROOM = 15;

/** Seat of socket `i` of `n` on the frame's left rail (u from the slot's seat), and its size. The first is the top one. */
export function socketSeat(i: number, n: number): { x: number; y: number; d: number } {
  const pitch = Math.min(66, 372 / n);
  return { x: 186, y: -72 + (i - (n - 1) / 2) * pitch, d: Math.min(56, pitch - 4) };
}

function Sockets({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const [hover, setHover] = useState<string | null>(null);
  const at = armed ? undefined : items.find((it) => it.id === hover);
  const seatOf = (it: EquipItem) => socketSeat(items.indexOf(it), items.length);
  const big = items.findIndex((it) => it.id === (armed ? selectedId : hover));
  return (
    <div className={`heropanel equipslot entering eqnew eqsockets${armed ? ' armed' : ''}`}>
      <div className="eq-box">
        {items.map((it, i) => {
          const s = seatOf(it);
          const y = s.y + (big < 0 ? 0 : Math.sign(i - big) * (items.length > 5 ? SOCKET_ROOM + 6 : SOCKET_ROOM));
          return <Token key={it.id} it={it} anchor={it.id === selectedId} armed={armed && it.id === selectedId} live={live} onHover={setHover} style={{ '--x': s.x, '--y': y, '--d': s.d, '--g': i === big ? SOCKET_BIG / s.d : 1, zIndex: i === big ? 3 : undefined } as CSSProperties} />;
        })}
      </div>
      {at && <div className="eq-at" style={{ '--x': seatOf(at).x + SOCKET_BIG / 2 + 14, '--y': seatOf(at).y } as CSSProperties}><Tip it={at} /></div>}
      {children}
    </div>
  );
}

// ── BELT ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const typing = (): boolean => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

function Belt({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const [hover, setHover] = useState<string | null>(null);
  const rows = useRef(items);
  rows.current = items;
  useEffect(() => {
    if (!live) return;
    const key = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || typing()) return;
      const it = /^[1-7]$/.test(e.key) ? rows.current[Number(e.key) - 1] : undefined;
      if (it) fireEquipment(it);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); };
  }, [live]);
  const x = (i: number): number => (i - (items.length - 1) / 2) * 66;
  const at = armed ? undefined : items.find((it) => it.id === hover);
  return (
    <div className={`heropanel equipslot entering eqnew eqbelt${armed ? ' armed' : ''}`}>
      <div className="eq-box">
        <span className="eqb-strap" aria-hidden="true" style={{ '--w': items.length * 66 + 8 } as CSSProperties} />
        {items.map((it, i) => (
          <Token key={it.id} it={it} anchor={it.id === selectedId} armed={armed && it.id === selectedId} live={live} k={i + 1} onHover={setHover} style={{ '--x': 806 + x(i), '--y': 192, '--d': 52 } as CSSProperties} />
        ))}
      </div>
      {at && <div className="eq-at up" style={{ '--x': 806 + x(items.indexOf(at)), '--y': 156 } as CSSProperties}><Tip it={at} /></div>}
      {children}
    </div>
  );
}

// ── MINION FIRST ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const MINIONS = '[data-zone="warband"] .row .card[data-uid], [data-zone="tavern"] .row .card[data-uid]';
export const CLICK_PX = 7;

function MinionFirst({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const [hover, setHover] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [seat, setSeat] = useState<{ x: number; y: number } | null>(null);
  const [popHover, setPopHover] = useState<string | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const rows = useRef(items);
  rows.current = items;
  const fits = uid === null ? [] : items.filter((it) => it.on(uid));

  useEffect(() => {
    if (!live) { setUid(null); return; }
    let from: { x: number; y: number; uid: string } | null = null;
    const down = (e: PointerEvent): void => {
      from = null;
      const t = e.target as HTMLElement;
      if (popRef.current?.contains(t)) return;
      const g = useGame.getState();
      const card = e.button === 0 && !g.equipArmed && !g.heroArmed && !g.run.pendingTarget ? t.closest?.<HTMLElement>(MINIONS) : null;
      if (card?.dataset.uid) from = { x: e.clientX, y: e.clientY, uid: card.dataset.uid };
      else setUid(null);
    };
    const up = (e: PointerEvent): void => {
      const f = from;
      from = null;
      if (!f) return;
      if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > CLICK_PX) { setUid(null); return; } // it was a drag
      if (rows.current.some((it) => it.on(f.uid))) { setPopHover(null); setUid((was) => (was === f.uid ? null : f.uid)); } else setUid(null);
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || !popRef.current || escapeHasOwner(useGame.getState())) return;
      e.stopImmediatePropagation();
      setUid(null);
    };
    const back = (): void => { setUid(null); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up);
    window.addEventListener('contextmenu', back);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('contextmenu', back);
      window.removeEventListener('keydown', key, true);
    };
  }, [live]);
  // Nothing left that fits it (or it is gone): put the row away.
  useEffect(() => { if (uid !== null && fits.length === 0) setUid(null); }, [uid, fits.length]);
  // Placed once per opening and again when the board changes under it, never per frame.
  useLayoutEffect(() => {
    if (uid === null) { setSeat(null); return; }
    const el = [...document.querySelectorAll<HTMLElement>(MINIONS)].find((c) => c.dataset.uid === uid);
    if (!el) { setSeat(null); return; }
    const r = rectToStage(el.getBoundingClientRect());
    setSeat({ x: r.left + r.width / 2, y: r.top });
  }, [uid, items]);

  const at = armed ? undefined : items.find((it) => it.id === hover);
  const popAt = fits.find((it) => it.id === popHover);
  const per = items.length > 4 ? 3 : 2;
  const xy = (i: number): { x: number; y: number } => {
    const row = Math.floor(i / per);
    const inRow = Math.min(per, items.length - row * per);
    return { x: ((i % per) - (inRow - 1) / 2) * 66, y: -6 - (Math.ceil(items.length / per) - 1 - row) * 66 };
  };
  return (
    <div className={`heropanel equipslot entering eqnew eqminion${armed ? ' armed' : ''}`}>
      <div className="eq-box">
        {items.map((it, i) => (
          <Token key={it.id} it={it} anchor={it.id === selectedId} armed={armed && it.id === selectedId} live={live} onHover={setHover} style={{ '--x': xy(i).x, '--y': xy(i).y, '--d': 56 } as CSSProperties} />
        ))}
        {items.some((it) => it.ready && it.aimed) && <span className="hplabel eq-word">Click a minion</span>}
      </div>
      {at && <div className="eq-at up" style={{ '--x': 0, '--y': xy(0).y - 38 } as CSSProperties}><Tip it={at} /></div>}
      {children}
      {seat && fits.length > 0 && createPortal(
        <div className="eqpop" ref={popRef} style={{ '--n': fits.length, left: seat.x, top: seat.y } as CSSProperties} role="group" aria-label="Use on this minion">
          <div className="eqpop-row">
            {fits.map((it) => (
              <Token key={it.id} it={it} anchor={false} armed={false} live={live} onHover={setPopHover} onUse={() => fireEquipmentOn(it, uid!)} style={{ '--d': 66 } as CSSProperties} />
            ))}
          </div>
          <div className="eqpop-say">{popAt ? <Tip it={popAt} /> : null}</div>
        </div>,
        stageHost(),
      )}
    </div>
  );
}

// ── PICK UP ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The next one to load after `id`, in held order, going round. `step` -1 goes back (the wheel). */
export function nextReady(items: readonly EquipItem[], id: string | null, step: 1 | -1 = 1): EquipItem | null {
  const n = items.length;
  const from = items.findIndex((it) => it.id === id);
  for (let i = 1; i <= n; i++) {
    const it = items[(((from < 0 ? (step === 1 ? -1 : 0) : from) + step * i) % n + n) % n]!;
    if (it.ready) return it;
  }
  return null;
}

function PickUp({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const [held, setHeld] = useState<string | null>(null);
  const [hover, setHover] = useState(false);
  const heldRef = useRef<string | null>(null);
  const usesWas = useRef(0);
  const tokenRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const rows = useRef(items);
  rows.current = items;

  const drop = useRef(() => {
    heldRef.current = null;
    equipCarry.on = false;
    setHeld(null);
  }).current;
  const load = useRef((it: EquipItem | null, quiet = false) => {
    if (!it) { drop(); return; }
    heldRef.current = it.id;
    usesWas.current = it.uses;
    equipCarry.on = true;
    setHeld(it.id);
    const g = useGame.getState();
    if (it.aimed) {
      if (quiet) {
        // Loading the next one is only a change of what you hold: no press spark, one soft click.
        sfx.equipmentSelect(getEquipSlotConfig().selectVolume);
        g.dispatch({ type: 'selectEquipment', equipmentId: it.id });
        if (!useGame.getState().equipArmed) useGame.getState().armEquipment();
      } else fireEquipment(it);
    } else {
      if (quiet) sfx.equipmentSelect(getEquipSlotConfig().selectVolume); else sfx.pulse();
      if (g.equipArmed) g.armEquipment();
    }
  }).current;

  const it = items.find((x) => x.id === held);
  const uses = it?.uses ?? 0;
  // After every change: used it? Load the next. Backed out (Escape, right click, a click on nothing)? Put it away.
  useEffect(() => {
    const id = heldRef.current;
    if (id === null) return;
    if (!live) { if (useGame.getState().equipArmed) useGame.getState().armEquipment(); drop(); return; }
    const now = rows.current.find((x) => x.id === id);
    if (!now) { drop(); return; }
    if (now.uses < usesWas.current) { load(now.ready ? now : nextReady(rows.current, id), true); return; }
    if (now.aimed && !useGame.getState().equipArmed) drop();
  }, [items, armed, live, uses, load, drop]);
  useEffect(() => () => { equipCarry.on = false; }, []);

  useEffect(() => {
    const move = (e: PointerEvent): void => { pointer.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); };
  }, []);
  useLayoutEffect(() => {
    if (held === null) return;
    let raf = 0;
    const paint = (): void => {
      raf = 0;
      if (tokenRef.current) tokenRef.current.style.transform = `translate(${xToStage(pointer.current.x)}px, ${yToStage(pointer.current.y)}px)`;
    };
    paint();
    const ask = (): void => { if (!raf) raf = requestAnimationFrame(paint); };
    const cur = (): EquipItem | undefined => rows.current.find((x) => x.id === heldRef.current);
    const wheel = (e: WheelEvent): void => {
      const n = nextReady(rows.current, heldRef.current, e.deltaY > 0 ? 1 : -1);
      if (n && n.id !== heldRef.current) load(n, true);
    };
    // One with no target is used by a click anywhere on the board.
    let pressed = false;
    const down = (e: PointerEvent): void => { if (e.button === 0) pressed = true; };
    const up = (e: PointerEvent): void => {
      const c = cur();
      if (!pressed || e.button !== 0 || !c || c.aimed) return;
      pressed = false;
      if ((e.target as HTMLElement).closest?.('.equipslot')) return;
      if ((e.target as HTMLElement).closest?.('.app') && !(e.target as HTMLElement).closest?.('button')) fireEquipment(c); else drop();
    };
    const back = (e: MouseEvent): void => { const c = cur(); if (!c || c.aimed) return; e.preventDefault(); e.stopPropagation(); drop(); };
    const key = (e: KeyboardEvent): void => {
      const c = cur();
      if (e.key !== 'Escape' || !c || c.aimed || escapeHasOwner(useGame.getState())) return; // an aimed one is Recruit's to cancel
      e.stopImmediatePropagation();
      drop();
    };
    window.addEventListener('pointermove', ask, { passive: true });
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up);
    window.addEventListener('contextmenu', back, true);
    window.addEventListener('keydown', key, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', ask);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('contextmenu', back, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [held, load, drop]);

  const ready = items.filter((x) => x.ready).length;
  const top = it ?? items.find((x) => x.id === selectedId && x.ready) ?? nextReady(items, null) ?? items.find((x) => x.id === selectedId) ?? items[0];
  if (!top) return <></>;
  const after = it ? nextReady(items, it.id) : null;
  const rest = Math.min(2, items.filter((x) => x.uses > 0 && x.id !== top.id).length);
  return (
    <div className={`heropanel equipslot entering eqnew eqpick${held !== null ? ' out armed' : ''}`}>
      <div className="eq-box">
        {Array.from({ length: rest }, (_, i) => <span key={i} className={`eqp-under u${i + 1}`} aria-hidden="true" />)}
        <Token
          it={top} anchor armed={false} live={live} style={{ '--x': 0, '--y': 0, '--d': 116 } as CSSProperties} onHover={(id) => setHover(id !== null)}
          onUse={() => { if (heldRef.current !== null) { if (useGame.getState().equipArmed) useGame.getState().armEquipment(); drop(); } else load(top); }}
        />
        <span className="hplabel eq-word">{ready === 0 ? 'All used' : ready === 1 ? top.name : `${ready} ready`}</span>
      </div>
      {hover && held === null && <div className="eq-at up" style={{ '--x': 0, '--y': -74 } as CSSProperties}><Tip it={top} /></div>}
      {children}
      {it && createPortal(
        <div className="eqp-hold" ref={tokenRef} aria-hidden="true">
          <span className="eqp-pin"><Art it={it} /></span>
          <span className="eqp-text"><b>{it.name}</b>{!it.aimed ? <i>Click the board</i> : null}</span>
          {after && after.id !== it.id && <span className="eqp-next"><Art it={after} /></span>}
        </div>,
        stageHost(),
      )}
    </div>
  );
}

export function EquipLayoutView({ layout, ...p }: Props & { layout: EqLayout }): JSX.Element | null {
  if (layout === 'sockets') return <Sockets {...p} />;
  if (layout === 'belt') return <Belt {...p} />;
  if (layout === 'minion') return <MinionFirst {...p} />;
  if (layout === 'pickup') return <PickUp {...p} />;
  if (layout === 'drawers') return <EquipDrawers {...p} />;
  if (isWorn(layout)) return <EquipWorn look={layout} {...p} />;
  return null;
}
