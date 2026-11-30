import { canPlayDefs, ensureDefsReady, playDef } from './fx/playDef';
import { QUEST_FX, QUEST_MARK } from './questFxConfig';
import { combatHeld } from './combatHold';
import { onCombatHardStop } from './combatHardStop';
import { pointToStage, stageHost, toStage } from './stage';
import { sfx } from './sfx';
import { artFor } from './art';
import { decodeAhead } from './decodeAhead';

/**
 * QUEST (minion keyword): the two moments, played the SAME way in the Shop and in combat, on either side
 * (owner direction 2026-11-29).
 *
 *   QUEST COMPLETE  an exclamation point pops in over the minion, holds a beat, then BURSTS into sparks and a puff of
 *                   dust and is gone. Nothing else: the mark is the signal.
 *   EVOLVE          on the card itself: shake, lift, flip over. At the edge-on instant the card becomes its new form;
 *                   as the new face comes round, sparks and one ring go out, and it lands back down.
 *
 * The mark is a glyph in the game's display font (no exclamation art exists in the repo; never a code-drawn shape).
 * The card's motion is ONE Web Animation on the card element, transform only and additive, so it never writes an
 * inline style: cancelling it (a Skip, End Combat, an unmount) IS the restore, and a card can never be left lifted,
 * mirrored or hidden. Sparks, dust and the ring are committed defs (`fx/defs/minion-*.json`) through `playDef`.
 *
 * The caller measures the card ONCE and passes the box (screen px). Nothing here reads layout per frame.
 */
export interface QuestFxBox { cx: number; cy: number; w: number; h: number }

/** The defs are authored against a board tile this wide (screen px); the effects size from the tile they are on. */
const QUEST_REF_TILE_W = 128;
const fxScale = (w: number): number => (Number.isFinite(w) && w > 0 ? Math.max(0.5, Math.min(2.5, w / QUEST_REF_TILE_W)) : 1);
const rate = (speed: number | undefined): number => (speed !== undefined && Number.isFinite(speed) && speed > 0 ? speed : 1);

/**
 * Play a def, or, when defs cannot play yet, ask for them again. The def primitives are one lazily fetched chunk that
 * `Game.tsx` requests once on mount; if that one fetch fails, nothing else re-requests it and every authored def
 * stays dark for the session (seen 2026-11-29: a whole capture session with the hand-written bloom but no def at
 * all). `ensureDefsReady` forgets a failure, so asking again here is what brings them back. Free once loaded.
 */
function fire(id: 'minion-quest-complete' | 'minion-evolve', at: { x: number; y: number }, uid: string, w: number): void {
  if (!canPlayDefs()) { void ensureDefsReady(); return; }
  if (id === 'minion-quest-complete') playDef('minion-quest-complete', { source: at, target: at, cursor: at }, { scale: fxScale(w), uids: { source: uid, target: uid } });
  else playDef('minion-evolve', { source: at, target: at, cursor: at }, { scale: fxScale(w), uids: { source: uid, target: uid } });
}

/** Everything still in flight, so End Combat (or a test) can finish it at once. Each entry is its own cancel. */
const live = new Set<() => void>();

/** Where the exclamation point sits: over the upper half of the minion. */
const markPoint = (b: QuestFxBox): { x: number; y: number } => ({ x: b.cx, y: b.cy - b.h * 0.34 });

/**
 * QUEST COMPLETE. Pops the exclamation point in over the minion (a fast scale-in with a little overshoot), holds it,
 * then bursts it: the mark is removed and the sparks and dust def fires where it stood. `speed` is the fight's live
 * speed (1 in the Shop); every time divides by it. Returns the cancel (idempotent), which removes the mark at once
 * and stops the burst from firing.
 */
export function playQuestComplete(uid: string, box: QuestFxBox, opts: { speed?: number } = {}): () => void {
  if (typeof document === 'undefined' || combatHeld()) return () => undefined;
  const k = rate(opts.speed);
  const at = markPoint(box);
  const el = document.createElement('div');
  el.className = 'questmark';
  el.textContent = QUEST_MARK;
  el.setAttribute('aria-hidden', 'true');
  // Mounted in the stage (it scales and z-orders with the game), so its place and size are in stage px.
  const p = pointToStage(at.x, at.y);
  el.style.left = `${Math.round(p.x)}px`;
  el.style.top = `${Math.round(p.y)}px`;
  el.style.fontSize = `${Math.round(toStage(box.h) * 0.92)}px`;
  el.style.animationDuration = `${Math.round(QUEST_FX.markMs / k)}ms`;
  let done = false;
  const cancel = (): void => {
    if (done) return;
    done = true;
    clearTimeout(burstTimer);
    clearTimeout(removeTimer);
    el.remove();
    live.delete(cancel);
  };
  const burstTimer = setTimeout(() => {
    if (done || combatHeld()) return;
    sfx.achievement();
    fire('minion-quest-complete', at, uid, box.w);
  }, QUEST_FX.burstAtMs / k);
  const removeTimer = setTimeout(cancel, QUEST_FX.markMs / k + 60);
  live.add(cancel);
  stageHost().appendChild(el);
  return cancel;
}

/** The card element a unit's motion plays on: the card itself, never the unit wrapper (GSAP lunges own that one). */
export function evolveCardElement(unit: Element | null): HTMLElement | null {
  if (!(unit instanceof HTMLElement)) return null;
  return unit.classList.contains('card') ? unit : unit.querySelector<HTMLElement>('.card') ?? unit;
}

/**
 * The evolve's motion, as Web Animation keyframes on the card (offsets are fractions of `QUEST_FX.evolveMs`):
 * shake, lift, flip to edge-on, a short hold edge-on (the swap happens inside it, unseen), flip back from the other
 * side, a beat aloft, land with a small settle. Transform only. Exported for the tests, which pin the edge-on window.
 */
export function evolveKeyframes(liftPx: number): Keyframe[] {
  const { evolveMs: D, shakeMs, liftMs, flipOutMs, edgeHoldMs, flipInMs, landMs } = QUEST_FX;
  const tShake = shakeMs / D, tLift = (shakeMs + liftMs) / D, tEdge = (shakeMs + liftMs + flipOutMs) / D;
  const tEdgeEnd = tEdge + edgeHoldMs / D, tFace = tEdgeEnd + flipInMs / D, tLand = 1 - landMs / D;
  // ONE function list on every frame (perspective, x, y, scale, tilt, flip), so the browser interpolates each
  // number on its own and never falls back to matrix decomposition mid-flip.
  const f = (x: number, y: number, s: number, tilt: number, flip: number): string =>
    `perspective(900px) translateX(${x}px) translateY(${y}px) scale(${s}) rotate(${tilt}deg) rotateY(${flip}deg)`;
  const frames: Keyframe[] = [{ offset: 0, transform: f(0, 0, 1, 0, 0), easing: 'linear' }];
  const swings = 6;
  for (let i = 1; i < swings; i++) frames.push({ offset: (tShake * i) / swings, transform: f(i % 2 ? 7 : -7, 0, 1, i % 2 ? 2.5 : -2.5, 0), easing: 'linear' });
  frames.push(
    { offset: tShake, transform: f(0, 0, 1, 0, 0), easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
    { offset: tLift, transform: f(0, -liftPx, 1.16, 0, 0), easing: 'cubic-bezier(0.5, 0, 1, 0.6)' },
    { offset: tEdge, transform: f(0, -liftPx, 1.16, 0, 90), easing: 'steps(1, end)' },
    { offset: tEdgeEnd, transform: f(0, -liftPx, 1.16, 0, -90), easing: 'cubic-bezier(0, 0.5, 0.4, 1)' },
    { offset: tFace, transform: f(0, -liftPx, 1.16, 0, 0), easing: 'linear' },
    { offset: tLand, transform: f(0, -liftPx, 1.16, 0, 0), easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
    { offset: tLand + (1 - tLand) * 0.62, transform: f(0, 3, 0.965, 0, 0), easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    { offset: 1, transform: f(0, 0, 1, 0, 0) },
  );
  return frames;
}

/** When, inside the evolve (ms at 1x), the card is edge-on and swaps; and when the new face's sparks and ring fire. */
export const EVOLVE_EDGE_AT_MS = QUEST_FX.shakeMs + QUEST_FX.liftMs + QUEST_FX.flipOutMs + QUEST_FX.edgeHoldMs / 2;
export const EVOLVE_SPARKS_AT_MS = QUEST_FX.shakeMs + QUEST_FX.liftMs + QUEST_FX.flipOutMs + QUEST_FX.edgeHoldMs + QUEST_FX.flipInMs * 0.45;

export interface EvolveOpts {
  /** The fight's live speed (1 in the Shop). */
  speed?: number;
  /** Called EXACTLY once, at the edge-on instant (or at once when the play is cancelled first): show the new form. */
  onEdge: () => void;
  /** Called once when the card is back down (or the play was cancelled). */
  onDone?: () => void;
  /** The form it becomes. Its art is decoded off the main thread during the shake and lift (`decodeAhead`), so the
   *  frame that first paints the new face at the edge-on instant does not stop to decode it. */
  into?: string;
}

/**
 * EVOLVE. Runs the motion on `card`, calls `onEdge` at the edge-on instant, fires the sparks and ring as the new face
 * comes round, and the landing sound as it touches down. Returns the cancel (idempotent): it cancels the animation
 * (which restores the card exactly, there being no inline style to undo), and still calls `onEdge` / `onDone` if they
 * have not run, so a Skip always ends with the new form flat on the board.
 */
export function playEvolve(uid: string, card: HTMLElement | null, box: QuestFxBox, opts: EvolveOpts): () => void {
  const k = rate(opts.speed);
  let edged = false, finished = false;
  const edge = (): void => { if (!edged) { edged = true; opts.onEdge(); } };
  const lift = Math.round(toStage(box.h) * 0.2);
  let anim: Animation | null = null;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const finish = (): void => {
    if (finished) return;
    finished = true;
    for (const t of timers) clearTimeout(t);
    try { anim?.cancel(); } catch { /* already gone with its element */ }
    live.delete(finish);
    edge();
    opts.onDone?.();
  };
  if (!card || typeof card.animate !== 'function' || combatHeld()) { finish(); return finish; }
  live.add(finish);
  const art = opts.into ? artFor(opts.into) : undefined;
  if (art) decodeAhead([art]);
  anim = card.animate(evolveKeyframes(lift), { duration: QUEST_FX.evolveMs / k, composite: 'add', fill: 'none' });
  anim.onfinish = finish;
  timers.push(setTimeout(edge, EVOLVE_EDGE_AT_MS / k));
  timers.push(setTimeout(() => {
    if (finished || combatHeld()) return;
    fire('minion-evolve', { x: box.cx, y: box.cy - box.h * 0.2 }, uid, box.w); // where the lifted card is
  }, EVOLVE_SPARKS_AT_MS / k));
  timers.push(setTimeout(() => { if (!finished && !combatHeld()) sfx.play(); }, (QUEST_FX.evolveMs - QUEST_FX.landMs * 0.45) / k));
  // A hidden tab never finishes an animation: the wall clock guarantees the end either way.
  timers.push(setTimeout(finish, QUEST_FX.evolveMs / k + 250));
  return finish;
}

/** Finish everything in flight now: marks removed, cards restored, every pending swap delivered. */
export function finishQuestFx(): void {
  for (const end of [...live]) end();
}
/** How many Quest effects are still in flight (tests, and the lab's "is it busy" read). */
export function questFxLive(): number {
  return live.size;
}
// End Combat / Return to Shop: nothing from the fight may stay on screen (R-COMBAT-HARDSTOP-01).
onCombatHardStop(finishQuestFx);
