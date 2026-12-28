/** Playing the hero power's and the Equipment slot's effects from the game (R-FX-POWER-LOOKS-01). The looks: `powerLooks.ts`. */
import { useEffect, useRef } from 'react';
import { unitSelector } from '../fx/combatAnchors';
import { canPlayDefs, playDef } from '../fx/playDef';
import { playLook } from './moveFx';
import { EQUIP_CLICK_MS } from './powerLooks';

interface Point { x: number; y: number }
export const middleOf = (el: Element): Point => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const SLOT_BUTTON = '.statusbar .equipslot:not(.leaving) .heropowerbtn';

/**
 * A pick lands: a ribbon leaves the button that was armed and runs into the minion. Gold from a hero power, the slot's own fire from an
 * Equipment. `at`: where it was clicked, for when the card cannot be found.
 */
export function playPowerSent(button: Element, uid: string, at: Point, equipment: boolean): void {
  const card = document.querySelector(unitSelector(uid));
  if (playLook('hero-power-target', { to: [{ ...(card ? middleOf(card) : at), card }], from: middleOf(button), ...(equipment ? { colour: 'fire' as const } : {}) })) return;
  playDef('hero-power-target', { source: at, target: at, cursor: at }, { uids: { target: uid } });
}

/** How long until the click of a press made at `pressedAt` (`performance.now()`): what follows a press waits for it. */
export const untilClick = (pressedAt: number, now: number): number => Math.max(0, pressedAt + EQUIP_CLICK_MS - now);

/**
 * THE EQUIPMENT IS BACK (Mike: "used up" must not look like it is gone for good). Its picture stays, greyed, while it is used up; the
 * first time the player can see it with a charge again, a soft gold light runs over it. `seen`: the Shop is up, with no curtain over it.
 */
export function useEquipmentBackFx(uses: number, held: boolean, seen: boolean, run: unknown): void {
  const empty = useRef(false), of = useRef(run);
  useEffect(() => {
    if (of.current !== run) { of.current = run; empty.current = false; }
    if (!held) { empty.current = false; return; }
    if (!seen) return;
    if (uses === 0) { empty.current = true; return; }
    if (!empty.current) return;
    empty.current = false;
    const el = canPlayDefs() ? document.querySelector(SLOT_BUTTON) : null;
    if (el) playLook('equipment-back', { to: [middleOf(el)] });
  }, [uses, held, seen, run]);
}
