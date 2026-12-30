/**
 * TWO OTHER WAYS TO HOLD EQUIPMENT (Casey's picks from the concept page, 2026-12-30), behind the layout switch
 * (equipLayoutConfig.ts). Both stand on the slot's own seat, use Equipment through `fireEquipment`, and leave the aiming to
 * Recruit's one aim effect, so the rules about what may be aimed at stay in one place.
 *
 *   ToolHand  a small fan of cards. Drag one onto a minion (or onto the table when it needs no target), or press it.
 *   ToolRing  one satchel. Press it and flick to an Equipment, or click it open and click one.
 *
 * THE ANCHOR: many effects find the slot as `.equipslot .hpwrap` / `.heropowerbtn` / `.hpb-art`. Exactly one element
 * carries those names here: the selected card's picture, or the satchel.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { EquipTip } from './EquipTip';
import { equipCarry } from './equipCarry';
import { fireEquipment, type EquipItem } from './equipItems';
import { escapeHasOwner } from './GameMenu';
import { pixiFx } from './pixiFx';
import { PING_EQUIP } from './pings/pingKeys';
import { renameTerms } from './terms';
import { useGame } from './store';
import './equipLayouts.css';

interface Props { items: EquipItem[]; selectedId: string; armed: boolean; live: boolean; children?: React.ReactNode }

/** How long a card that ran out stays, so its own effects still have it to play on. */
const LINGER_MS = 620;
const DRAG_PX = 8;
/** An Equipment with no target fires when it is dropped this far from its seat (u). */
const TABLE_U = 150;

const say = (it: EquipItem): string => `${it.name}: ${renameTerms(it.rule).replace(/\*\*/g, '')} ${it.cost} Gold.`;
const stateOf = (it: EquipItem, armed: boolean): string => (armed ? ' armed' : it.ready ? ' ready' : it.uses === 0 ? ' spent' : ' waiting');

function Coin({ it }: { it: EquipItem }): JSX.Element {
  return <span className={`eq-coin${it.discounted ? ' less' : ''}${it.tooDear ? ' dear' : ''}`}>{it.cost}</span>;
}

/** One gem per charge: gold for its own, green for shared ones, all blue while the next use triggers twice. */
function Charges({ it }: { it: EquipItem }): JSX.Element {
  if (it.uses > 4) return <span className={`eq-gems num${it.amplified ? ' amp' : it.shared > 0 ? ' more' : ''}`}>{it.uses}</span>;
  return (
    <span className="eq-gems">
      {Array.from({ length: it.uses }, (_, i) => <i key={i} className={it.amplified ? 'amp' : i >= it.uses - it.shared ? 'more' : ''} />)}
    </span>
  );
}

const Tip = ({ it }: { it: EquipItem }): JSX.Element => (
  <EquipTip name={it.name} gilded={it.gilded} rule={it.rule} next={it.next} uses={it.uses} shared={it.shared} amplified={it.amplified} tooDear={it.tooDear} />
);

const Art = ({ it }: { it: EquipItem }): JSX.Element => (it.art
  ? <img decoding="sync" src={it.art} alt="" draggable={false} />
  : <span className="hpb-glyph">⚒</span>);

// ── TOOL HAND ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Where card `i` of `n` stands, in u from the seat's centre, and its tilt. */
export function handSeat(i: number, n: number): { x: number; y: number; r: number } {
  const o = i - (n - 1) / 2;
  const step = n > 1 ? Math.min(96, 190 / (n - 1)) : 0;
  return { x: o * step + (n > 3 ? 20 : 0), y: -30 + Math.abs(o) * (n > 5 ? 6 : 9), r: o * (n > 4 ? 4 : 7) };
}

export function ToolHand({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [, redraw] = useState(0);
  // A card that just ran out stays for LINGER_MS (fading where it is), then leaves the fan.
  const had = useRef(new Map<string, number>());
  const lingering = useRef(new Map<string, number>());
  const now = performance.now();
  for (const it of items) {
    if (it.uses > 0) lingering.current.delete(it.id);
    else if ((had.current.get(it.id) ?? 0) > 0 && !lingering.current.has(it.id)) lingering.current.set(it.id, now + LINGER_MS);
  }
  useEffect(() => {
    had.current = new Map(items.map((it) => [it.id, it.uses]));
    if (lingering.current.size === 0) return;
    const t = window.setTimeout(() => {
      const at = performance.now() + 20;
      for (const [id, until] of lingering.current) if (until <= at) lingering.current.delete(id);
      redraw((n) => n + 1);
    }, LINGER_MS);
    return () => { window.clearTimeout(t); };
  }, [items]);

  const fan = items.filter((it) => it.uses > 0);
  const shown = items.filter((it) => it.uses > 0 || lingering.current.has(it.id));
  const lastSeat = useRef(new Map<string, ReturnType<typeof handSeat>>());
  fan.forEach((it, i) => lastSeat.current.set(it.id, handSeat(i, fan.length)));

  // Set while a press is live; called to drop its listeners if the fan goes away under it.
  const endPress = useRef<(() => void) | null>(null);
  useEffect(() => () => { endPress.current?.(); }, []);

  const press = (e: RPointerEvent<HTMLButtonElement>, it: EquipItem): void => {
    e.stopPropagation();
    if (e.button !== 0 || !live || !it.ready || !boxRef.current) return;
    endPress.current?.();
    const card = e.currentTarget;
    // Measured once per press (screen px): the seat's centre, and how many px one u is.
    const box = boxRef.current.getBoundingClientRect();
    const k = box.width / 128;
    const seat = lastSeat.current.get(it.id) ?? { x: 0, y: 0, r: 0 };
    const mid = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const home = { x: mid.x + seat.x * k, y: mid.y + seat.y * k };
    const from = { x: e.clientX, y: e.clientY };
    let at = from;
    let carried = false;
    let raf = 0;
    // An aimed one arms on the press, so a drag to a minion and a press then a click are the same gesture (Recruit's aim effect).
    if (it.aimed) fireEquipment(it);
    const paint = (): void => {
      raf = 0;
      card.style.setProperty('--cx', String((at.x - mid.x) / k));
      card.style.setProperty('--cy', String((at.y - mid.y) / k));
    };
    const move = (m: PointerEvent): void => {
      at = { x: m.clientX, y: m.clientY };
      if (!carried) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < DRAG_PX) return;
        if (it.aimed && !useGame.getState().equipArmed) return; // the aim was refused or backed out of
        carried = true;
        equipCarry.on = true;
        pixiFx.clearAimLine();
        card.setAttribute('data-carry', '');
      }
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('contextmenu', stop, true);
      window.removeEventListener('keydown', key, true);
      if (raf) cancelAnimationFrame(raf);
      equipCarry.on = false;
      endPress.current = null;
      // After the drop has resolved: a card that was used up fades where it was let go, any other goes home.
      window.setTimeout(() => {
        if (lingering.current.has(it.id)) { card.setAttribute('data-dropped', ''); return; }
        card.removeAttribute('data-carry');
      }, 0);
    };
    const key = (k2: KeyboardEvent): void => { if (k2.key === 'Escape') stop(); };
    const up = (u: PointerEvent): void => {
      if (u.button !== 0) return;
      stop();
      if (it.aimed) return; // Recruit resolves or cancels the aim
      if (!carried || Math.hypot(u.clientX - home.x, u.clientY - home.y) > TABLE_U * k) fireEquipment(it);
    };
    endPress.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('contextmenu', stop, true);
    window.addEventListener('keydown', key, true);
  };

  const tip = armed ? undefined : fan.find((it) => it.id === hover);
  const anchorShown = shown.some((it) => it.id === selectedId);
  return (
    <div className={`heropanel equipslot entering eqalt eqhand${armed ? ' armed' : ''}`}>
      <div className="eq-box" ref={boxRef} onPointerLeave={() => setHover(null)}>
        {!anchorShown && <span className="hpwrap" data-ping={PING_EQUIP} aria-hidden="true"><span className="heropowerbtn"><span className="hpb-art" /></span></span>}
        {shown.map((it) => {
          const seat = lastSeat.current.get(it.id) ?? { x: 0, y: -30, r: 0 };
          // A crowded fan opens a little on both sides of the card you point at.
          const h = fan.findIndex((f) => f.id === hover);
          const part = fan.length > 3 && h >= 0 && !armed ? Math.sign(fan.indexOf(it) - h) * 24 : 0;
          const on = it.id === selectedId;
          const face = <span className="eqh-pic"><Art it={it} /></span>;
          return (
            <button
              key={it.id} type="button" data-equip={it.id}
              className={`eqh-card${stateOf(it, armed && on)}${it.amplified && it.uses > 0 ? ' amp' : ''}`}
              style={{ '--x': seat.x + part, '--y': seat.y, '--r': `${seat.r}deg` } as CSSProperties}
              aria-label={say(it)} aria-disabled={!it.ready}
              onPointerEnter={() => setHover(it.id)}
              onPointerDown={(e) => press(e, it)}
              onKeyDown={(e) => { if (e.key === 'Enter' && live) fireEquipment(it); }}
            >
              <span className="eqh-face">
                {on
                  ? <span className="hpwrap" data-ping={PING_EQUIP}><span className="heropowerbtn" data-spec="equipment"><span className="hpb-art">{face}</span></span></span>
                  : face}
                <span className="eqh-foot"><b>{it.name}</b><Charges it={it} /></span>
              </span>
              <Coin it={it} />
            </button>
          );
        })}
        {shown.length === 0 && <span className="hplabel eq-empty">All used</span>}
      </div>
      {tip && <Tip it={tip} />}
      {children}
    </div>
  );
}

// ── RING ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Where item `i` of `n` stands in the ring (u from the centre): the first at the top, then clockwise, always the same spot. */
export function ringSeat(i: number, n: number): { x: number; y: number } {
  const a = ((-90 + (i * 360) / n) * Math.PI) / 180;
  const r = n > 5 ? 118 : 122;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
const INNER_U = 52; // inside this the pointer is still on the satchel
const OUTER_U = 260; // past this a release lets the ring close

/** The item a flick points at: the nearest by direction, so a quick flick does not have to land on the picture. */
export function flickPick(dx: number, dy: number, n: number): number | null {
  const d = Math.hypot(dx, dy);
  if (n < 1 || d < INNER_U || d > OUTER_U) return null;
  const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + 0.25 + 1) % 1; // 0 at the top, clockwise
  return Math.round(turn * n) % n;
}

export function ToolRing({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const pressing = useRef(false); // the press that opened the ring is still down

  useEffect(() => { if (!live || armed) setOpen(false); }, [live, armed]);
  useEffect(() => {
    if (!open || !boxRef.current) { setHover(null); return; }
    // Measured once per opening: the ring does not move while it is open.
    const box = boxRef.current.getBoundingClientRect();
    const k = box.width / 128;
    const point = (e: PointerEvent): EquipItem | null => {
      const list = itemsRef.current;
      const i = flickPick((e.clientX - box.left - box.width / 2) / k, (e.clientY - box.top - box.height / 2) / k, list.length);
      return i === null ? null : list[i] ?? null;
    };
    const far = (e: PointerEvent): number => Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) / k;
    const close = (): void => { pressing.current = false; setOpen(false); };
    const move = (e: PointerEvent): void => { setHover(point(e)?.id ?? null); };
    const up = (e: PointerEvent): void => {
      if (!pressing.current) return;
      pressing.current = false;
      const it = point(e);
      if (it?.ready) { close(); fireEquipment(it); } else if (far(e) > OUTER_U) close();
      // Let go on the satchel, or on one that is used up: the ring stays open to click.
    };
    const down = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      if (boxRef.current?.contains(e.target as Node)) return; // an item or the satchel answers its own press
      close();
    };
    const back = (e: MouseEvent): void => { e.preventDefault(); e.stopPropagation(); close(); };
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || escapeHasOwner(useGame.getState())) return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', close);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('contextmenu', back, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', close);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('contextmenu', back, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const ready = items.filter((it) => it.ready).length;
  const charged = items.filter((it) => it.uses > 0).length;
  const aiming = armed ? items.find((it) => it.id === selectedId) : undefined;
  const faces = aiming ? [aiming] : items.slice(0, 4);
  const at = open ? items.find((it) => it.id === hover) : undefined;
  return (
    <div className={`heropanel equipslot entering eqalt eqring${armed ? ' armed' : ready > 0 ? ' ready' : charged === 0 ? ' spent' : ''}${open ? ' open' : ''}`}>
      <div className="eq-box" ref={boxRef}>
        {open && <span className="eqr-disc" aria-hidden="true" />}
        <span className="hpwrap" data-ping={PING_EQUIP}>
          <button
            type="button" className="heropowerbtn" data-spec="equipment" aria-expanded={open} disabled={!live}
            aria-label={aiming ? say(aiming) : `Equipment: ${ready} ready`}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button !== 0 || !live || armed) return;
              pressing.current = !open;
              setOpen(!open);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter' && live) setOpen(!open); }}
          >
            <span className="hpb-glow" aria-hidden="true" />
            <span className={`hpb-art eqr-faces n${faces.length}`} aria-hidden="true">
              {faces.map((it) => <span key={it.id} className={`eqr-face${it.uses === 0 ? ' out' : ''}`}><Art it={it} /></span>)}
            </span>
          </button>
        </span>
        {open && items.map((it, i) => {
          const s = ringSeat(i, items.length);
          return (
            <button
              key={it.id} type="button" data-equip={it.id}
              className={`eqr-item${stateOf(it, false)}${it.id === hover ? ' at' : ''}${it.amplified && it.uses > 0 ? ' amp' : ''}${items.length > 5 ? ' small' : ''}`}
              style={{ '--x': s.x, '--y': s.y } as CSSProperties} aria-label={say(it)} aria-disabled={!it.ready}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (e.button !== 0 || !it.ready) return;
                setOpen(false);
                fireEquipment(it);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter' && it.ready) { setOpen(false); fireEquipment(it); } }}
            >
              <span className="eqr-pic"><Art it={it} /></span>
              {it.uses > 0 && <><Coin it={it} /><Charges it={it} /></>}
            </button>
          );
        })}
        {open
          ? <span className="eqr-word" aria-hidden="true">{at ? at.name : 'Pick one'}</span>
          : <span className="hplabel eq-count">{aiming ? aiming.name : charged === 0 ? 'All used' : `${ready} ready`}</span>}
      </div>
      {at && <Tip it={at} />}
      {children}
    </div>
  );
}
