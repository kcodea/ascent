import { useEffect, useSyncExternalStore } from 'react';
import { rackRunes, heroSlotRuneId } from '../heroSlotRune';
import { badgeCenterOf } from '../runeTriggerFx';
import { useGame } from '../store';
import { breakSupported, forgeStage } from './stage';
import './runeforgeBreak.css';

/** Does this forge break through the board (else the plain dialog and its lock-in)? Turns false for good if the scene fails. */
export function useForgeBreak(): boolean {
  useSyncExternalStore(forgeStage.subscribe, forgeStage.snapshot, forgeStage.snapshot);
  return breakSupported();
}
/** A rune was just taken and the board is still rebuilding: anything the rune opens (a Discover) waits for the minions. */
export function useForgeBusy(): boolean {
  return useSyncExternalStore(forgeStage.subscribe, () => forgeStage.phase === 'picking', () => false);
}
let leaving = 0;
/** Load the scene as soon as there is an offer, let it go when there is none, and leave with the turn or the screen. */
export function useForgeStage(hasOffer: boolean, recruiting: boolean): void {
  useEffect(() => { if (hasOffer && recruiting) void forgeStage.prepare(); else if (!hasOffer) forgeStage.release(); }, [hasOffer, recruiting]);
  useEffect(() => { if (!recruiting) forgeStage.leave(); }, [recruiting]);
  // Deferred: React StrictMode unmounts and remounts in one task.
  useEffect(() => { window.clearTimeout(leaving); return () => { leaving = window.setTimeout(() => forgeStage.leave(), 40); }; }, []);
}
/**
 * Take rune `index` in the scene. `buy` puts the purchase through (now, on the press). The rack's new badge keeps its art back until
 * the mote slams into it. False when the scene cannot play it, with nothing done.
 */
export function pickInScene(index: number, runeId: string, buy: () => void): boolean {
  let occurrence = 0;
  const ok = forgeStage.pick(index, {
    target: () => badgeCenterOf(runeId, occurrence),
    onSlam: () => { if (useGame.getState().runeArrival?.runeId === runeId) useGame.getState().setRuneArrival(null); },
  });
  if (!ok) return false;
  buy();
  const run = useGame.getState().run;
  occurrence = Math.max(0, rackRunes(run.ownedRunes ?? [], heroSlotRuneId(run)).filter((r) => r === runeId).length - 1);
  useGame.getState().setRuneArrival({ runeId, occurrence, phase: 'pending', runKey: `${run.seed}:${run.heroId}` });
  return true;
}
