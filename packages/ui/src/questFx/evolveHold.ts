/**
 * THE EVOLVE'S HOLDS, combat side (QUEST minion keyword, owner direction 2026-11-29 and 2026-11-30).
 *
 * The evolve is a flip: the card must stay its OLD form through the shake, the lift and the first half of the flip,
 * and become the new one at the edge-on instant. In combat the engine's `ascend` lands at the START of its beat (the
 * frame fold), so `Unit` keeps showing the old identity when it sees its card become a Quest form, and registers
 * here. Two stages, one registration:
 *   swap   the new FACE (card, name, tribe, text, stats' colours) shows at the edge-on instant;
 *   land   the new form's KEYWORDS (the Ward dome, the Taunt frame, Flurry, Cleave, ...) show when the new minion
 *          lands (owner 2026-11-30: "dont grant it the ward etc until the new minion plops down").
 * The evolve beat's cue (`useCombatReplay` `onQuestEvolve`) CLAIMS the uid as it starts the flip, releases the swap at
 * the edge and the rest at the landing.
 *
 * It can never stick: a hold nobody claims (a seek, a Skip that ran past the cue, a headless render) releases both
 * stages after `UNCLAIMED_MS`; a claimed one is released by `playEvolve`, whose cancel and wall-clock end both deliver
 * the swap and the landing; and `releaseAllEvolveSwaps` (End Combat) drops every one. Display only: the engine, the
 * frame and the stats are never held, only which card face and which keywords are drawn.
 */
const UNCLAIMED_MS = 150;

export interface EvolveRelease {
  /** Show the new face (the flip is edge-on). */
  swap: () => void;
  /** Show the new form's keywords too (the minion has landed). Implies the swap. */
  land: () => void;
}
interface Waiter { r: EvolveRelease; swapped: boolean; timer: ReturnType<typeof setTimeout> | null }
const waiting = new Map<string, Waiter>();

/** `Unit`: I am holding my old face (and the new form's keywords); call back as the flip goes on. Returns the unregister. */
export function awaitEvolveSwap(uid: string, release: EvolveRelease): () => void {
  const prev = waiting.get(uid);
  if (prev?.timer) clearTimeout(prev.timer);
  const w: Waiter = { r: release, swapped: false, timer: setTimeout(() => releaseEvolveHold(uid), UNCLAIMED_MS) };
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

/** Show the new face now (the keywords stay held until `releaseEvolveHold`). Safe when nothing is held. */
export function releaseEvolveSwap(uid: string): void {
  const w = waiting.get(uid);
  if (!w || w.swapped) return;
  w.swapped = true;
  w.r.swap();
}

/** The minion has landed: the new face and its keywords, now, and the hold ends. Safe when nothing is held. */
export function releaseEvolveHold(uid: string): void {
  const w = waiting.get(uid);
  if (!w) return;
  if (w.timer) clearTimeout(w.timer);
  waiting.delete(uid);
  w.r.land();
}

/** Every hold, now (End Combat, a test). */
export function releaseAllEvolveSwaps(): void {
  for (const uid of [...waiting.keys()]) releaseEvolveHold(uid);
}

/** How many units are holding their old face or the new form's keywords (tests). */
export function evolveSwapsHeld(): number {
  return waiting.size;
}

/**
 * The keywords an evolve ADDED, to hold until the landing: what the new body has that the old one did not draw.
 * Pure. `before` is what the old form was drawing (its keyword list, and in combat its live Ward); `after` the new.
 */
export function evolveAddedKeywords<K extends string>(before: readonly K[], after: readonly K[]): K[] {
  return after.filter((k) => !before.includes(k));
}
