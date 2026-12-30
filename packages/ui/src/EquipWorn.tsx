/**
 * EQUIPMENT ON THE MINION THAT GIVES IT (Casey 2026-12-30: "how could it look if we did have it tied to the minion"). Five looks
 * of one idea, behind the switch in equipLayoutConfig.ts:
 *
 *   wornTop    a round badge on the top edge of the minion.
 *   wornCharm  the same badge hanging under it on a short cord.
 *   wornTag    a plate under the minion with the picture, the name and the cost.
 *   wornEmblem in place of the little Equip emblem at the foot of the minion (Casey: "replaces the equipment icon with their equipment").
 *   wornPress  the minion itself glows: click it to use its Equipment, drag it to move it as always.
 *
 * Each piece is a portal INSIDE the minion's own card, so it moves, shrinks and lifts with it for free. Equipment with no minion
 * (a rune's, or one whose minion was sold this turn) waits at the old seat. THE ANCHOR the effects look for stays in the status
 * bar and is moved over the piece that was pressed.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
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
  const pieces = wornPieces(items);
  const loose = items.filter((it) => it.from.length === 0);
  const piecesRef = useRef(pieces);
  piecesRef.current = pieces;

  // The cards on screen now. Read after every draw (a lookup, no measuring), kept only when one really changed.
  useLayoutEffect(() => {
    const next = new Map<string, HTMLElement>();
    for (const { uid } of pieces) { const el = boardCard(uid); if (el) next.set(uid, el); }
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
    const b = rectToStage(box.getBoundingClientRect()), r = rectToStage(el.getBoundingClientRect());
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

  // Glowing minion: a click (never a drag) on the minion uses what it gives.
  useEffect(() => {
    if (look !== 'wornPress' || !live) return;
    let start: { x: number; y: number; p: Piece } | null = null;
    const down = (e: PointerEvent): void => {
      start = null;
      const g = useGame.getState();
      if (e.button !== 0 || g.equipArmed || g.heroArmed || g.run.pendingTarget) return;
      const uid = (e.target as HTMLElement).closest?.<HTMLElement>(MINIONS)?.dataset.uid;
      const mine = piecesRef.current.filter((p) => p.uid === uid);
      const p = mine.find((q) => q.it.id === (e.target as HTMLElement).closest?.<HTMLElement>('.eqt')?.dataset.equip) ?? mine.find((q) => q.it.ready);
      if (p?.it.ready) start = { x: e.clientX, y: e.clientY, p };
    };
    const up = (e: PointerEvent): void => {
      const s = start;
      start = null;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) <= CLICK_PX) use(s.p);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up); };
  }, [look, live, use]);

  const byCard = new Map<string, Piece[]>();
  for (const p of pieces) byCard.set(p.uid, [...(byCard.get(p.uid) ?? []), p]);
  const isArmed = (p: Piece): boolean => armed && p.it.id === selectedId && (from === p.key || p.it.from.length < 2);
  return (
    <div className={`heropanel equipslot entering eqnew eqworn${armed ? ' armed' : ''}`}>
      <div className="eq-box" ref={boxRef}>
        {loose.map((it, i) => (
          <Token key={it.id} it={it} anchor={false} armed={armed && it.id === selectedId} live={live} onHover={(id) => over(it, id ? boxRef.current!.querySelector(`[data-equip="${it.id}"]`) : null)} style={{ '--x': (i % 2 - (Math.min(2, loose.length) - 1) / 2) * 74, '--y': 20 - Math.floor(i / 2) * 74, '--d': 66 } as CSSProperties} />
        ))}
        <span className="hpwrap eqw-anchor" ref={anchorRef} data-ping={PING_EQUIP} aria-hidden="true"><span className="heropowerbtn" data-spec="equipment"><span className="hpb-art" /></span></span>
      </div>
      {children}
      {[...byCard].map(([uid, mine]) => {
        const host = hosts.get(uid);
        return host ? createPortal(
          <span className={`eqw ${look}${mine.some((p) => p.it.ready) ? ' on' : ''}${mine.some(isArmed) ? ' aim' : ''}`}>
            {look === 'wornPress' && <span className="eqw-glow" aria-hidden="true" />}
            {mine.map((p) => (
              <span className="eqw-one" key={p.key}>
                {look === 'wornCharm' && <span className="eqw-cord" aria-hidden="true" />}
                <Token it={p.it} anchor={false} armed={isArmed(p)} live={live && look !== 'wornPress'} onUse={() => use(p)} onHover={(id) => over(p.it, id ? host : null)} />
                {look === 'wornTag' && <span className="eqw-name" aria-hidden="true">{p.it.name}</span>}
              </span>
            ))}
          </span>, host, uid) : null;
      })}
      {hover && !armed && createPortal(
        <div className={`eqw-at${hover.flip ? ' flip' : ''}`} style={{ left: hover.left, top: hover.top }}><Tip it={hover.it} /></div>, stageHost())}
    </div>
  );
}
