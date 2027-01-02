/**
 * EQUIPMENT ON THE MINION THAT GIVES IT (Casey 2026-12-30: "how could it look if we did have it tied to the minion"). Six looks
 * of one idea, behind the switch in equipLayoutConfig.ts:
 *
 *   wornTop    a round badge on the top edge of the minion.
 *   wornCharm  the same badge hanging under it on a short cord.
 *   wornTag    a plate under the minion with the picture, the name and the cost.
 *   wornEmblem in place of the little Equip emblem at the foot of the minion (Casey: "replaces the equipment icon with their equipment").
 *   wornDrawer wornEmblem, and a sold minion's Equipment slides out of the board's left rail as a drawer (Casey 2027-01-02: "What if we
 *              have the equipment on the minion but if it's sold it goes to the drawer?").
 *   wornPress  the minion itself glows: click it to use its Equipment, drag it to move it as always.
 *
 * Each piece is a portal INSIDE the minion's own card, so it moves, shrinks and lifts with it for free. Equipment with no minion
 * (a rune's, or one whose minion was sold this turn) waits at the old seat. THE ANCHOR the effects look for stays in the status
 * bar and is moved over the piece that was pressed.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useDragSlice } from './dragStore';
import { equipCarry } from './equipCarry';
import { fireEquipment, type EquipItem } from './equipItems';
import type { EqLayout } from './equipLayoutConfig';
import { CLICK_PX, MINIONS, Tip, Token, type Props } from './EquipLayouts';
import { PING_EQUIP } from './pings/pingKeys';
import { rectToStage, stageHost, stageViewport } from './stage';
import { useGame } from './store';

const boardCard = (uid: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] .row .card[data-uid]')].find((c) => c.dataset.uid === uid);

interface Piece { it: EquipItem; uid: string; key: string }
/** One piece per minion that gives it. The copies share one count, so the last ones go dark first as it is spent. */
export function wornPieces(items: readonly EquipItem[]): Piece[] {
  return items.flatMap((it) => it.from.map((uid, i) => {
    const last = i === it.from.length - 1;
    const uses = last ? Math.max(0, it.uses - i) : Math.min(1, Math.max(0, it.uses - i));
    return { uid, key: `${it.id}:${uid}`, it: { ...it, uses, ready: it.ready && uses > 0 } };
  }));
}

export function EquipWorn({ look, items, selectedId, armed, live, children }: Props & { look: EqLayout }): JSX.Element {
  const [hover, setHover] = useState<{ it: EquipItem; left: number; top: number; flip: boolean } | null>(null);
  const [hosts, setHosts] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const [from, setFrom] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  /** The minion in the hand: its floating copy wears the piece too. */
  const heldUid = useDragSlice((d) => (d.drag?.active && d.drag.source === 'board' ? d.drag.uid : null));
  const [heldHost, setHeldHost] = useState<HTMLElement | null>(null);
  const pieces = wornPieces(items);
  // In the order they lost their minion, so a new drawer never moves the ones already out.
  const order = useRef<readonly string[]>([]);
  const free = items.filter((it) => it.from.length === 0);
  order.current = [...order.current.filter((id) => free.some((it) => it.id === id)), ...free.map((it) => it.id).filter((id) => !order.current.includes(id))];
  const loose = order.current.map((id) => free.find((it) => it.id === id)!);
  const drawers = look === 'wornDrawer';
  const pitch = Math.min(70, 310 / Math.max(1, loose.length)); // u between drawers: past four they close up, so all of them always fit
  const piecesRef = useRef(pieces);
  piecesRef.current = pieces;

  // The cards on screen now. Read after every draw (a lookup, no measuring), kept only when one really changed.
  useLayoutEffect(() => {
    const next = new Map<string, HTMLElement>();
    for (const { uid } of pieces) { const el = boardCard(uid); if (el) next.set(uid, el); }
    const held = heldUid === null ? null : document.querySelector<HTMLElement>('.dragcard .card');
    if (held !== heldHost) setHeldHost(held);
    if (next.size !== hosts.size || [...next].some(([uid, el]) => hosts.get(uid) !== el)) setHosts(next);
  });
  // The effects' anchor goes over the pressed piece: once per pick, never per frame.
  useLayoutEffect(() => {
    const box = boxRef.current, a = anchorRef.current;
    if (!box || !a) return;
    const mine = piecesRef.current.filter((p) => p.it.id === selectedId);
    const p = mine.find((q) => q.key === from) ?? mine[0];
    const el = p ? boardCard(p.uid)?.querySelector(`[data-equip="${p.it.id}"]`) : box.querySelector(`[data-equip="${selectedId}"]`);
    if (!el) { a.style.transform = ''; return; }
    const at = el.closest('.eqd') ?? el; // a drawer's own place, not where its tab is while it slides
    const b = rectToStage(box.getBoundingClientRect()), r = rectToStage(at.getBoundingClientRect());
    a.style.transform = `translate(${r.left + r.width / 2 - b.left - b.width / 2}px, ${r.top + r.height / 2 - b.top - b.height / 2}px)`;
  }, [selectedId, armed, from, hosts, look]);

  const use = useRef((p: Piece) => { setFrom(p.key); setHover(null); fireEquipment(p.it); }).current;
  const over = (it: EquipItem, el: HTMLElement | null): void => {
    if (!el) { setHover(null); return; }
    const r = rectToStage(el.getBoundingClientRect());
    const flip = r.right > stageViewport().w * 0.72;
    setHover({ it, left: flip ? r.left - 14 : r.right + 14, top: r.top + r.height / 2, flip });
  };

  useEffect(() => { equipCarry.quiet = armed; return () => { equipCarry.quiet = false; }; }, [armed]);

  // A CLICK USES IT, A DRAG MOVES THE MINION (Casey: "only activate on release from a click. If you down press and move mouse it
  // should default to a drag"). The piece hands its press on to the card under it, so the board's own drag starts as if the
  // minion had been pressed; the release uses the Equipment only if the pointer never went further than a hand's wobble.
  useEffect(() => {
    let start: { x: number; y: number; p: Piece | undefined; slop: number } | null = null;
    let relaying = false;
    const down = (e: PointerEvent): void => {
      if (relaying) return;
      start = null;
      const g = useGame.getState();
      if (e.button !== 0 || g.equipArmed || g.heroArmed || g.run.pendingTarget) return;
      const t = e.target as HTMLElement;
      const host = t.closest?.<HTMLElement>(MINIONS);
      const id = t.closest?.<HTMLElement>('.eqt')?.dataset.equip;
      if (!host || (!id && look !== 'wornPress')) return;
      const mine = piecesRef.current.filter((q) => q.uid === host.dataset.uid);
      const p = mine.find((q) => q.it.id === id) ?? mine.find((q) => q.it.ready);
      start = { x: e.clientX, y: e.clientY, p: live && p?.it.ready ? p : undefined, slop: e.pointerType === 'touch' ? 12 : CLICK_PX };
      if (!id) return; // the card itself was pressed, and already has the event
      relaying = true;
      host.dispatchEvent(new (window.PointerEvent ?? MouseEvent)('pointerdown', {
        bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: e.clientX, clientY: e.clientY,
        pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary,
      }));
      relaying = false;
    };
    const move = (e: PointerEvent): void => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > start.slop) { start = null; setHover(null); }
    };
    const up = (e: PointerEvent): void => { move(e); const p = start?.p; start = null; if (p) window.setTimeout(() => { use(p); }); }; // after the drag's own release, which would disarm it
    const drop = (): void => { start = null; };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', drop);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', drop);
    };
  }, [look, live, use]);

  const byCard = new Map<string, Piece[]>();
  for (const p of pieces) byCard.set(p.uid, [...(byCard.get(p.uid) ?? []), p]);
  const isArmed = (p: Piece): boolean => armed && p.it.id === selectedId && (from === p.key || p.it.from.length < 2);
  const wear = (mine: Piece[], host: HTMLElement): JSX.Element => (
    <span className={`eqw ${drawers ? 'wornEmblem' : look}${mine.some((p) => p.it.ready) ? ' on' : ''}${mine.some(isArmed) ? ' aim' : ''}`}>
      {look === 'wornPress' && <span className="eqw-glow" aria-hidden="true" />}
      {mine.map((p) => (
        <span className="eqw-one" key={p.key}>
          {look === 'wornCharm' && <span className="eqw-cord" aria-hidden="true" />}
          <Token it={p.it} anchor={false} armed={isArmed(p)} live={live} on="none" onUse={() => use(p)} onHover={(id) => over(p.it, id ? host : null)} />
          {look === 'wornTag' && <span className="eqw-name" aria-hidden="true">{p.it.name}</span>}
        </span>
      ))}
    </span>
  );
  return (
    <div className={`heropanel equipslot entering eqnew eqworn${armed ? ' armed' : ''}`}>
      <div className="eq-box" ref={boxRef}>
        {drawers && (
          <div className="eqd-rail">
            {loose.map((it, i) => (
              <div key={it.id} className={`eqd loose ${it.uses > 0 ? 'out' : 'used'}${armed && it.id === selectedId ? ' armed' : ''}`} style={{ '--cy': 33 - i * pitch, '--h': pitch - 8 } as CSSProperties}>
                <div className="eqd-box">
                  <Token it={it} anchor={false} armed={armed && it.id === selectedId} live={live} on="click" onHover={(id) => over(it, id ? boxRef.current!.querySelector(`[data-equip="${it.id}"]`) : null)} />
                </div>
              </div>
            ))}
          </div>
        )}
        {!drawers && loose.map((it, i) => (
          <Token key={it.id} it={it} anchor={false} armed={armed && it.id === selectedId} live={live} on="click" onHover={(id) => over(it, id ? boxRef.current!.querySelector(`[data-equip="${it.id}"]`) : null)} style={{ '--x': (i % 2 - (Math.min(2, loose.length) - 1) / 2) * 74, '--y': 20 - Math.floor(i / 2) * 74, '--d': 66 } as CSSProperties} />
        ))}
        <span className="hpwrap eqw-anchor" ref={anchorRef} data-ping={PING_EQUIP} aria-hidden="true"><span className="heropowerbtn" data-spec="equipment"><span className="hpb-art" /></span></span>
      </div>
      {children}
      {[...byCard].map(([uid, mine]) => (hosts.get(uid) ? createPortal(wear(mine, hosts.get(uid)!), hosts.get(uid)!, uid) : null))}
      {heldHost && heldUid !== null && byCard.has(heldUid) && createPortal(wear(byCard.get(heldUid)!, heldHost), heldHost, 'held')}
      {hover && !armed && createPortal(
        <div className={`eqw-at${hover.flip ? ' flip' : ''}`} style={{ left: hover.left, top: hover.top }}><Tip it={hover.it} /></div>, stageHost())}
    </div>
  );
}
