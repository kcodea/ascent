/**
 * SMART REFRESHES, the WARBLE version (Mike's idea, 2026-12-22): "like the normal shop appears then briefly it goes
 * SD:FIEWPEWIP as everything warbles and refracts as the new minions emerge in their place".
 *
 * A trial beside the approved look (`helpfulRefreshFx.ts`), which stays the default. DEV only: Dev menu, "Helpful Refresh:
 * warble". The engine has already decided the row; `helpfulRefresh.was` holds the offers it changed, as they were drawn.
 * The row shows those for under half a second, then the real ones, under a lens that bends the whole row.
 *
 * It never blocks a click. The cards carry the real offers' uids the whole time, and the first press anywhere on the row
 * shows the real row before anything else handles that press.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { HelpfulRefreshState } from '@game/sim';
import { canPlayDefs, playDef } from './fx/playDef';
import { centreOf, nodeOf } from './fx/runeCastFlourish';
import { openWarble } from './glassLens';
import { HR_COMET_AUTHORED_MS, HR_FLIGHT_MS, HR_LAUNCH_MS, HR_RUNE_ID, keepPlay, planSweep, readRow } from './helpfulRefreshFx';
import { warbles } from './refreshWarbleSwitch';
import { sfx } from './sfx';

/** After the click: the streak reaches the row and the bending starts, the real minions show, all is still. */
export const RW_START_MS = HR_LAUNCH_MS + HR_FLIGHT_MS;
export const RW_SWAP_MS = RW_START_MS + 80;
export const RW_END_MS = RW_SWAP_MS + 230;
/** The bend holds this long over the swap, so the frame that draws the new row is never a flat one. */
const HOLD_MS = 40;
/** The hardest bend, as a share of a card's width, and how many times it swings back. */
const BEND = 0.17;
const SWINGS = 2.25;

/** How far the picture is bent at `ms` after the click, -1..1: builds to its hardest exactly at the swap, then rings out. */
export function warbleAt(ms: number): number {
  if (ms <= RW_START_MS || ms >= RW_END_MS) return 0;
  if (ms <= RW_SWAP_MS) { const u = (ms - RW_START_MS) / (RW_SWAP_MS - RW_START_MS); return u * u * Math.cos((1 - u) * Math.PI); }
  const u = Math.max(0, (ms - RW_SWAP_MS - HOLD_MS) / (RW_END_MS - RW_SWAP_MS - HOLD_MS));
  return (1 - u) ** 2 * Math.cos(u * SWINGS * Math.PI * 2);
}

function play(row: HTMLElement, t0: number, swap: () => void): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const stops: (() => void)[] = [];
  const at = (ms: number, fn: () => void): void => { timers.push(setTimeout(fn, Math.max(0, t0 + ms - performance.now()))); };
  const camera = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const keepStop = (stop: (() => void) | null): void => { if (stop) stops.push(stop); };
  const fx = canPlayDefs();
  const node = centreOf(nodeOf(HR_RUNE_ID));
  if (node && fx) keepStop(playDef('smart-refresh-wake', { source: node, target: node, cursor: node, camera }));
  let raf = 0;
  let plan: ReturnType<typeof planSweep> = null;
  at(HR_LAUNCH_MS, () => {
    plan = planSweep(readRow(row), node ?? { x: 0, y: 0 });
    if (!plan) return;
    const scale = plan.cards[0]!.scale;
    sfx.helpfulRefresh();
    if (node && fx) keepStop(playDef('smart-refresh-comet', { source: node, target: plan.a, cursor: node, camera }, { scale, speed: HR_COMET_AUTHORED_MS / HR_FLIGHT_MS }));
    // The lens is made while the streak flies, flat, so building it costs nothing at the moment it bends.
    const w = plan.w;
    const left = Math.min(plan.a.x, plan.b.x) - w * 0.5, right = Math.max(plan.a.x, plan.b.x) + w * 0.5;
    const lens = openWarble({ left, top: plan.a.y - w * 1.15, width: right - left, height: w * 2.3, waves: [Math.max(3, (right - left) / w * 0.6), 1.3], dispersion: 0.22 });
    if (lens) {
      stops.push(lens.close);
      const tick = (): void => {
        const ms = performance.now() - t0;
        if (ms >= RW_END_MS) { lens.close(); return; }
        lens.set(warbleAt(ms) * BEND * w);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
  });
  at(RW_SWAP_MS, () => {
    swap(); // the real row is on the page before its sparks fly
    if (fx) for (const c of plan?.cards ?? []) {
      if (!row.querySelector(`:scope > .card[data-uid="${CSS.escape(c.uid)}"]`)) continue; // bought in the meantime
      keepStop(playDef('smart-refresh-glow', { source: c.at, target: c.at, cursor: c.at, camera }, { scale: c.scale, onDone: keepPlay, uids: { source: c.uid, target: c.uid } }));
      keepStop(playDef('smart-refresh-touch', { source: c.at, target: c.at, cursor: c.at, camera }, { scale: c.scale, uids: { source: c.uid, target: c.uid } }));
    }
  });
  return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf); stops.forEach((s) => s()); };
}

/** True while the row should still show the offers as they were drawn (`helpful.was`). The count it mounted with never plays. */
export function useRefreshWarble(helpful: HelpfulRefreshState | undefined, rowRef: RefObject<HTMLElement>): boolean {
  const n = helpful?.shown?.n ?? 0;
  const [settled, setSettled] = useState(n);
  const cancel = useRef<(() => void) | null>(null);
  const showing = n > settled && warbles(helpful);
  const settle = useCallback(() => setSettled(n), [n]);
  useLayoutEffect(() => {
    if (!showing || !rowRef.current) return;
    const row = rowRef.current;
    cancel.current?.();
    cancel.current = play(row, performance.now(), () => flushSync(settle));
    const press = (): void => { flushSync(settle); };
    window.addEventListener('pointerdown', press, true);
    return () => window.removeEventListener('pointerdown', press, true);
  }, [showing, settle, rowRef]);
  // A Refresh the approved look plays (or an ordinary one) counts as seen, so turning the switch on later plays nothing old.
  useEffect(() => { if (n !== settled && !warbles(helpful)) setSettled(n); }, [n, settled, helpful]);
  useEffect(() => () => cancel.current?.(), []);
  return showing;
}
