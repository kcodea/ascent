/**
 * SMART REFRESHES, the WARBLE version (Mike's idea, 2026-12-22): "like the normal shop appears then briefly it goes
 * SD:FIEWPEWIP as everything warbles and refracts as the new minions emerge in their place".
 *
 * ROUND 2. Round 1 bent the whole row through one strong lens (owner: "the worst thing ive ever seen ... tune this back
 * tenfold"). Mike: "reference the effects from the shop buff edge effect and the dragon tribe refraction bubble". So the light runs
 * along the Shop's rim (`shopStir/edgeLight.ts`, in pearl blue) and the Dragons' clear bubble rolls out through each card
 * (`tribeBuff/looks/emerge.ts`), from the middle card outward; the ordinary card fades off the real one as its bubble passes. Only
 * the thin rings bend anything, by at most 10 px, and every card can be read throughout.
 *
 * A trial beside the approved look (`helpfulRefreshFx.ts`), which stays the default. DEV only: Dev menu, "Helpful Refresh:
 * warble". The engine has already decided the row; `helpfulRefresh.was` holds the offers it changed, as they were drawn. The row
 * shows those until `RW_SWAP_MS`, then the real cards with copies of the ordinary ones over them until the bubble gets there.
 *
 * It never blocks a click. The cards carry the real offers' uids the whole time, and a press anywhere takes the copies away and
 * shows the real row before anything else handles that press.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { HelpfulRefreshState } from '@game/sim';
import { canPlayDefs, playDef } from './fx/playDef';
import { centreOf, nodeOf } from './fx/runeCastFlourish';
import { HR_COMET_AUTHORED_MS, HR_FLIGHT_MS, HR_LAUNCH_MS, HR_RUNE_ID, planSweep, readRow } from './helpfulRefreshFx';
import { warbles } from './refreshWarbleSwitch';
import { sfx } from './sfx';
import { snapshotOutgoing } from './shopDeal';
import { lightEdge } from './shopStir/edgeLight';
import { boardArt } from './shopStir/fightFx';
import { askTribe } from './tribeBuff/tribeFx';

/** After the click: the streak reaches the row, the real cards go in under their copies and the rim lights up. */
export const RW_SWAP_MS = HR_LAUNCH_MS + HR_FLIGHT_MS;
/** How long a copy takes to fade once its bubble starts. */
export const RW_FADE_MS = 120;
/** Nothing of the old row is left by now, however wide the row. */
export const RW_END_MS = RW_SWAP_MS + 400;

/** Copies of the changed cards, lying over the real ones; each fades `after` ms from now. */
function cover(row: HTMLElement, changed: readonly string[]): { fade: (uid: string, after: number) => void; remove: () => void } {
  const kept = [...row.querySelectorAll<HTMLElement>(':scope > .card[data-uid]')].map((c) => c.dataset.uid!);
  const had = new Set(row.querySelectorAll('.shopdeal-ghost'));
  const copies = snapshotOutgoing(row, RW_END_MS - RW_SWAP_MS);
  // `snapshotOutgoing` appends one copy for each card, in the row's order.
  const made = [...row.querySelectorAll<HTMLElement>('.shopdeal-ghost')].filter((g) => !had.has(g));
  const of = new Map(kept.map((uid, i) => [uid, made[i]] as const));
  for (const g of made) g.style.animation = 'none';
  copies.removeFor(kept.filter((u) => !changed.includes(u)));
  return {
    fade: (uid, after) => { of.get(uid)?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: RW_FADE_MS, delay: after, easing: 'ease-out', fill: 'forwards' }); },
    remove: copies.remove,
  };
}

function play(row: HTMLElement, changed: readonly string[], swap: () => void): { drop: () => void; stop: () => void } {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const stops: (() => void)[] = [];
  const t0 = performance.now();
  const at = (ms: number, fn: () => void): void => { timers.push(setTimeout(fn, Math.max(0, t0 + ms - performance.now()))); };
  const camera = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const keepStop = (stop: (() => void) | null): void => { if (stop) stops.push(stop); };
  const fx = canPlayDefs();
  const node = centreOf(nodeOf(HR_RUNE_ID));
  let pressed = false, covers: ReturnType<typeof cover> | null = null;
  if (node && fx) keepStop(playDef('smart-refresh-wake', { source: node, target: node, cursor: node, camera }));
  at(HR_LAUNCH_MS, () => {
    const plan = planSweep(readRow(row), node ?? { x: 0, y: 0 });
    if (!plan) return;
    sfx.helpfulRefresh();
    if (node && fx) keepStop(playDef('smart-refresh-comet', { source: node, target: plan.a, cursor: node, camera }, { scale: plan.cards[0]!.scale, speed: HR_COMET_AUTHORED_MS / HR_FLIGHT_MS }));
  });
  at(RW_SWAP_MS, () => {
    if (!pressed) covers = cover(row, changed);
    swap(); // the real row is on the page, under the copies
    const board = boardArt(true);
    if (board) lightEdge(board, 1, true);
    const cards = readRow(row);
    if (cards.length === 0) return;
    const mid = { uid: null, el: null, x: (Math.min(...cards.map((c) => c.x)) + Math.max(...cards.map((c) => c.x))) / 2, y: cards[0]!.y };
    for (const c of cards) {
      if (!changed.includes(c.uid)) continue;
      const el = row.querySelector(`:scope > .card[data-uid="${CSS.escape(c.uid)}"]`);
      const hit = askTribe({ look: 'emerge', from: mid, to: { uid: c.uid, el, x: c.x, y: c.y }, shop: true, quiet: true });
      covers?.fade(c.uid, hit ?? 0);
    }
  });
  return {
    drop: () => { pressed = true; covers?.remove(); },
    stop: () => { timers.forEach(clearTimeout); covers?.remove(); stops.forEach((s) => s()); },
  };
}

/** True while the row should still show the offers as they were drawn (`helpful.was`). The count it mounted with never plays. */
export function useRefreshWarble(helpful: HelpfulRefreshState | undefined, rowRef: RefObject<HTMLElement>): boolean {
  const n = helpful?.shown?.n ?? 0;
  const [settled, setSettled] = useState(n);
  const cancel = useRef<(() => void) | null>(null);
  const changed = useRef<readonly string[]>([]);
  changed.current = helpful?.was?.map((o) => o.uid) ?? [];
  const showing = n > settled && warbles(helpful);
  const settle = useCallback(() => setSettled(n), [n]);
  useLayoutEffect(() => {
    if (!showing || !rowRef.current) return;
    const row = rowRef.current;
    cancel.current?.();
    const p = play(row, changed.current, () => flushSync(settle));
    const press = (): void => { p.drop(); flushSync(settle); };
    window.addEventListener('pointerdown', press, true);
    const over = setTimeout(() => window.removeEventListener('pointerdown', press, true), RW_END_MS); // the copies outlive the swap
    cancel.current = () => { clearTimeout(over); window.removeEventListener('pointerdown', press, true); p.stop(); };
  }, [showing, settle, rowRef]);
  // A Refresh the approved look plays (or an ordinary one) counts as seen, so turning the switch on later plays nothing old.
  useEffect(() => { if (n !== settled && !warbles(helpful)) setSettled(n); }, [n, settled, helpful]);
  useEffect(() => () => cancel.current?.(), []);
  return showing;
}
