/**
 * HARLAN'S BUYOUT IS A SHOP REFRESH, and looks like one (R-FX-BUYOUT-REFRESH-01). Owner 2026-12-29: "Make sure Harlan's hero power
 * shows a normal shop refresh animation too" and "For the ancient that his refresh shows all of your type, copy the helpful
 * refreshes animation but fire it from his hero power".
 *
 * The hero power button lives in the StatusBar and the Shop row in Recruit, so Recruit offers its deal here while it is on
 * screen and the button fires through it. Presentation only: the power itself always runs.
 */
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type { HeroPower } from '@game/sim';
import { sendThreads } from './helpfulRefreshFx';
import { useGame } from './store';

type Runner = (button: Element, fire: () => void) => void;
let runner: Runner | null = null;

/** Use an untargeted hero power: a Buyout goes through the Shop's refresh deal, any other power just fires. */
export function fireHeroPower(kind: HeroPower['kind'], button: Element, fire: () => void): void {
  if (kind === 'buyout' && runner) runner(button, fire);
  else fire();
}

/** True when the use between these two moments filled the new Shop with one type (Harlan with the Ancient of Bonds). */
const filledWithType = (procsBefore: number): boolean => {
  const a = useGame.getState().run.ancients;
  return a?.picked === 'bonds' && (a.procs ?? 0) > procsBefore;
};

/** Recruit's half. Returns whether the row now landing came with the threads (it lands without dust, as a helpful Refresh does). */
export function useBuyoutRefresh(deal: (roll: () => void) => void, rowRef: RefObject<HTMLElement>): MutableRefObject<boolean> {
  const magic = useRef(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    const mine: Runner = (button, fire) => {
      cancel.current?.();
      cancel.current = null;
      const procs = useGame.getState().run.ancients?.procs ?? 0;
      deal(() => { fire(); magic.current = filledWithType(procs); });
      if (magic.current && rowRef.current) cancel.current = sendThreads(rowRef.current, null, undefined, button);
    };
    runner = mine;
    return () => { if (runner === mine) runner = null; cancel.current?.(); };
  }, [deal, rowRef]);
  return magic;
}
