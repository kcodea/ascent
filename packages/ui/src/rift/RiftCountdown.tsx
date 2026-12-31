import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { onStageChange, stageHost } from '../stage';
import { turnClock, useTurnClockRunning } from '../turnClock';
import { dropRift, onRiftState, playRift, prepareRift, riftReady, warmRift, type RiftInput } from './riftStage';

/** How long the rift takes to leave when it is not covered by the gate (ms). */
const LEAVE_MS = 200;
/** The crack rips open at 0:21, a second before the gem starts to seal it. */
const RIFT_FROM_S = 21;

export interface RiftCountdownProps {
  inCombat: boolean;
  /** The run says combat but the falling gate has not covered the Shop yet. */
  shopHeld: boolean;
  /** A full-screen surface hides the game. */
  covered: boolean;
  /** Versus: this player is waiting on the others, so the countdown on screen is over for them. */
  waiting: boolean;
  /** End Turn was pressed and its End of Turn effects are playing. */
  ending: boolean;
  /** This turn's clock, in whole seconds from its start. */
  turnLength: number;
}

const builtRift = (): boolean => riftReady();
/** Whether the rift (true) or the crystal fuse (false) shows this countdown. Never changes while one is on screen. */
export function useRiftMode(busy: boolean): boolean {
  const ready = useSyncExternalStore(onRiftState, builtRift, () => false), mode = useRef(ready);
  if (!busy || !ready) mode.current = ready;
  return mode.current;
}

/**
 * THE FAILING SEAL (R-RIFT-01): the last seconds of a Shop turn. A rift rips open across the board at 0:21, the End Turn
 * gem's beam seals it left to right until 0:06, and on each of the last five ticks it tears open again, until it bursts
 * open at 0:00 and stays open for the fight. Ending the turn early tears it open from wherever it is. Everything is
 * drawn by riftStage.ts; this only says when it is on the page.
 */
export const RiftCountdown = memo(function RiftCountdown({ on, inCombat, shopHeld, covered, waiting, ending, turnLength }: RiftCountdownProps & { on: boolean }) {
  const running = useTurnClockRunning();
  const near = useSyncExternalStore(turnClock.subscribe, () => turnClock.get() <= RIFT_FROM_S, () => false);
  const dead = useSyncExternalStore(turnClock.subscribe, () => turnClock.get() <= 0, () => false);
  // A turn seen in the Shop: loading straight into a fight never opens a rift.
  const shopSeen = useRef(false);
  if (covered) shopSeen.current = false; else if (!inCombat) shopSeen.current = true;
  const ended = ending || (shopHeld && shopSeen.current);
  const shown = on && !covered && (ended || (!inCombat && near && !waiting));
  const input: RiftInput = { held: !running && !dead, ended, turnLength };
  const latest = useRef(input);
  latest.current = input;
  const [mounted, setMounted] = useState(shown);
  const underRef = useRef<HTMLDivElement>(null), overRef = useRef<HTMLDivElement>(null), play = useRef<ReturnType<typeof playRift>>(null);
  useEffect(() => { void warmRift(); return dropRift; }, []);
  // Each Shop turn, well before 0:21, so its first frame costs no more than the rest. A resized window gets it again.
  useEffect(() => {
    if (!on || inCombat || covered) return;
    const ready = (): void => { void prepareRift(); }, id = window.setTimeout(ready, 1200);
    const off = onStageChange(ready);
    return () => { window.clearTimeout(id); off(); };
  }, [on, inCombat, covered]);
  // Leaving: a short fade in the Shop, at once under the gate or a menu.
  const cut = covered || inCombat;
  useEffect(() => {
    if (shown) { setMounted(true); return; }
    const t = window.setTimeout(() => setMounted(false), cut ? 0 : LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [shown, cut]);
  const here = shown || (mounted && !cut);
  useLayoutEffect(() => {
    if (!here || !underRef.current || !overRef.current) return;
    play.current = playRift({ under: underRef.current, over: overRef.current }, latest.current);
    return () => { play.current?.stop(); play.current = null; };
  }, [here]);
  useLayoutEffect(() => { if (play.current && shown) play.current.input = latest.current; });
  if (!here) return null;
  const cls = shown ? '' : ' leaving';
  return (
    <>
      <div className={`rift-host${cls}`} ref={underRef} aria-hidden="true" />
      {createPortal(<div className={`rift-host rift-host--over${cls}`} ref={overRef} aria-hidden="true" />, stageHost())}
    </>
  );
});
