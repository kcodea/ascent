/**
 * THE EVOLVE'S SWAP HOLD, combat side (QUEST minion keyword, owner direction 2026-11-29).
 *
 * The evolve is a flip: the card must stay its OLD form through the shake, the lift and the first half of the flip,
 * and become the new one at the edge-on instant. In combat the engine's `ascend` lands at the START of its beat (the
 * frame fold), so `Unit` keeps showing the old identity when it sees its card become a Quest form, and registers
 * here for the swap. The evolve beat's cue (`useCombatReplay` `onQuestEvolve`) CLAIMS the uid as it starts the flip
 * and RELEASES it at the edge.
 *
 * It can never stick: a hold nobody claims (a seek, a Skip that ran past the cue, a headless render) releases
 * itself after `UNCLAIMED_MS`; a claimed one is released by `playEvolve`, whose cancel and wall-clock end both
 * deliver the swap; and `releaseAllEvolveSwaps` (End Combat) drops every one. Display only: the engine, the frame
 * and the stats are never held, only which card face is drawn.
 */
const UNCLAIMED_MS = 150;

interface Waiter { release: () => void; timer: ReturnType<typeof setTimeout> | null }
const waiting = new Map<string, Waiter>();

/** `Unit`: I am holding my old face; call `release` when the flip is edge-on. Returns the unregister. */
export function awaitEvolveSwap(uid: string, release: () => void): () => void {
  const prev = waiting.get(uid);
  if (prev?.timer) clearTimeout(prev.timer);
  const w: Waiter = { release, timer: setTimeout(() => releaseEvolveSwap(uid), UNCLAIMED_MS) };
  waiting.set(uid, w);
  return () => {
    if (waiting.get(uid) !== w) return;
    if (w.timer) clearTimeout(w.timer);
    waiting.delete(uid);
  };
}

/** The evolve beat is playing the flip on `uid`: it will release the hold itself. False when nothing is held. */
export function claimEvolveSwap(uid: string): boolean {
  const w = waiting.get(uid);
  if (!w) return false;
  if (w.timer) { clearTimeout(w.timer); w.timer = null; }
  return true;
}

/** Show the new form now. Safe when nothing is held. */
export function releaseEvolveSwap(uid: string): void {
  const w = waiting.get(uid);
  if (!w) return;
  if (w.timer) clearTimeout(w.timer);
  waiting.delete(uid);
  w.release();
}

/** Every hold, now (End Combat, a test). */
export function releaseAllEvolveSwaps(): void {
  for (const uid of [...waiting.keys()]) releaseEvolveSwap(uid);
}

/** How many units are holding their old face (tests). */
export function evolveSwapsHeld(): number {
  return waiting.size;
}
