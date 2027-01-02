/**
 * THE DRAWERS (Casey 2026-12-30, with a drawing: tabs that slide out from under the board's left frame, the cost on the outer edge,
 * "kinda like this but only 4 slots maybe"). Out means you can use it. Too dear, it stays out and
 * turns grey. Used up, it goes grey and slides halfway in; an empty one is only its
 * edge. Slim at rest, bigger under the pointer, and used on a whole click, not the press (Casey 2027-01-02: "slightly smaller? they dont
 * have to be so chunky"). Who gets a drawer is `drawerSeats.ts`.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EMPTY_SEATING, seatDrawers, useEvictOrder, type Seating } from './drawerSeats';
import type { EquipItem } from './equipItems';
import { Tip, Token, type Props } from './EquipLayouts';
import { PING_EQUIP } from './pings/pingKeys';
import { useGame } from './store';

const SHUT_MS = 170; // a drawer closes on the old one before it opens on the new one

function Drawer({ i, it, armed, live, onHover }: { i: number; it: EquipItem | undefined; armed: boolean; live: boolean; onHover: (id: string | null) => void }): JSX.Element {
  const [shownId, setShownId] = useState<string | undefined>(undefined);
  const last = useRef<EquipItem | undefined>(it);
  const changing = shownId !== it?.id;
  useEffect(() => {
    if (!changing) return;
    const t = window.setTimeout(() => { setShownId(it?.id); }, shownId === undefined ? 20 : SHUT_MS);
    return () => { window.clearTimeout(t); };
  }, [changing, it?.id, shownId]);
  if (it && !changing) last.current = it;
  const show = changing ? (shownId === undefined ? it : last.current) : it;
  const state = !show ? 'empty' : changing ? 'shut' : it!.uses > 0 ? 'out' : 'used';
  return (
    <div className={`eqd ${state}${armed ? ' armed' : ''}`} data-drawer={i} style={{ '--i': i } as CSSProperties}>
      <div className="eqd-box">
        {show
          ? <Token it={show} anchor={false} armed={armed} live={live && show === it} on="click" onHover={onHover} />
          : <span className="eqd-blank" aria-hidden="true" />}
      </div>
    </div>
  );
}

export function EquipDrawers({ items, selectedId, armed, live, children }: Props): JSX.Element {
  const [hover, setHover] = useState<string | null>(null);
  const wave = useGame((s) => s.run.wave);
  const order = useEvictOrder();
  const seating = useRef<Seating>(EMPTY_SEATING);
  seating.current = seatDrawers(seating.current, items, wave, order); // the same input twice changes nothing
  const { slots, waiting } = seating.current;
  const byId = new Map(items.map((it) => [it.id, it]));
  const seated = slots.map((s) => (s ? byId.get(s.id) : undefined));
  const anchorAt = seated.findIndex((it) => it?.id === selectedId);
  const tipAt = armed ? -1 : seated.findIndex((it) => it !== undefined && it.id === hover);
  return (
    <div className={`heropanel equipslot entering eqnew eqdrawers${armed ? ' armed' : ''}`}>
      <div className="eq-box">
        <div className="eqd-rail">
          {seated.map((it, i) => (
            <Drawer key={i} i={i} it={it} armed={armed && it !== undefined && it.id === selectedId} live={live} onHover={setHover} />
          ))}
        </div>
        {/* The effects' anchor: over the picked drawer, never inside one, so it is there while a drawer changes. */}
        <span className="hpwrap eqw-anchor" data-ping={PING_EQUIP} aria-hidden="true" style={{ '--ay': drawerY(Math.max(0, anchorAt)) } as CSSProperties}><span className="heropowerbtn" data-spec="equipment"><span className="hpb-art" /></span></span>
        {waiting.length > 0 && <span className="eqd-wait">+{waiting.length} waiting</span>}
      </div>
      {tipAt >= 0 && <div className="eq-at" style={{ '--x': 212, '--y': drawerY(tipAt) } as CSSProperties}><Tip it={seated[tipAt]!} /></div>}
      {children}
    </div>
  );
}

/** Centre of drawer `i` (u from the slot's seat): four, evenly down the open stretch of the frame. */
export const drawerY = (i: number): number => -72 + (i - 1.5) * 70;
