import { pixiFx } from '../pixiFx';
import { EVOLVE_AT, QUEST_FX, QUEST_SFX_AT, QUEST_SFX_CUES, type QuestSfxCue } from './questFxConfig';
import { QuestScene, S, evolvePose, type EvolvePose, type MarkRoom, type QuestSceneKind } from './questFxScene';
import { questFxTextureList, questFxTextures } from './questFxTextures';
import { combatHeld } from '../combatHold';
import { onCombatHardStop } from '../combatHardStop';
import { toStage } from '../stage';
import { playFxSound, sfx } from '../sfx';
import { artFor } from '../art';
import { decodeAhead } from '../decodeAhead';
import { hexToNum, prefersReducedMotion } from '../heroAttack/easing';
import { getTribeColorConfig } from '../tribeColorConfig';
import { questPaletteOf, type QuestPalette } from './questPalette';
import { partElements } from '../fx/reactTargets';
import type { Tribe } from '@game/core';

/**
 * QUEST (minion keyword): the two moments, played the SAME way in the Shop and in combat, on either side
 * (owner direction 2026-11-29; polish pass 2).
 *
 *   QUEST COMPLETE  sparks are drawn in; a gold exclamation point (one painted emblem) slams in over the minion (a
 *                   flash, the card recoils); it holds, lit, with a sheen and glints; it shatters into shards, sparks,
 *                   a shockwave and dust.
 *   EVOLVE          on the card itself: a ramping shake, a squash, a spring up off its shadow, a turn. At the edge-on
 *                   instant a soft streak of light flares and the card becomes its new form; the new face comes round
 *                   clean, with sparks off its rim and one ring; it drops, squashes and settles on a skirt of dust.
 *
 * ONE CLOCK. The picture (`QuestScene`, Pixi), the card's own motion (a Web Animation whose playhead is written from
 * that clock), the sounds and the swap all ride the FX clock (`pixiFx.addUpdater`): they cannot drift apart at any
 * speed, a Skip races them together, and stepping the clock by hand gives every frame exactly (the capture tool).
 *
 * The card's motion is transform only, additive, and never writes an inline style: cancelling the animation IS the
 * restore, so a skipped or interrupted effect cannot leave a card lifted, mirrored or hidden. The caller measures the
 * card ONCE and passes the box (screen px). Nothing here reads layout per frame.
 */
export interface QuestFxBox { cx: number; cy: number; w: number; h: number }

const rate = (speed: number | undefined): number => (speed !== undefined && Number.isFinite(speed) && speed > 0 ? speed : 1);

/** Everything still in flight, so End Combat (or a test) can finish it at once. Each entry is its own finish. */
const live = new Set<() => void>();

// ───────────────────────────────────────────── sound ─────────────────────────────────────────────
/** DEV (the Quest FX lab): play this element for a cue instead of the default clip, to audition a candidate take. */
const sfxOverride = new Map<QuestSfxCue, HTMLAudioElement | 'mute'>();
/** `'mute'` silences the cue (the lab's "evolve as one clip" plays the whole evolve from its first cue). */
export function setQuestSfxOverride(cue: QuestSfxCue, el: HTMLAudioElement | 'mute' | null): void {
  if (el) sfxOverride.set(cue, el); else sfxOverride.delete(cue);
}
/** Every sound a play has started, in order (tests, and the lab's readout): `[cue, scene ms]`. */
export const questSfxLog: [QuestSfxCue, number][] = [];
function playCue(cue: QuestSfxCue, gain: number, atMs: number): void {
  if (questSfxLog.length > 64) questSfxLog.length = 0;
  questSfxLog.push([cue, atMs]);
  if (combatHeld()) return;
  const over = sfxOverride.get(cue);
  if (over === 'mute') return;
  if (over) { try { over.currentTime = 0; over.volume = Math.min(1, gain); void over.play(); } catch { /* not ready */ } return; }
  playFxSound(`fx/${cue}`, { gain, bus: 'combat' });
}

// ───────────────────────────────────────── the card's motion ─────────────────────────────────────────
const FRAME = 1000 / 60;
const poseCss = (p: EvolvePose): string =>
  `perspective(600px) translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${p.tilt.toFixed(2)}deg) rotateY(${p.flip.toFixed(1)}deg) scale(${p.sx.toFixed(4)}, ${p.sy.toFixed(4)})`;

/**
 * The evolve's motion as Web Animation keyframes: `evolvePose` (the eased curve) sampled once per 60 Hz frame, in
 * stage px for a card `h` stage px tall. Transform only. The edge-on jump (90 to -90 degrees) is two keyframes at the
 * same instant, so nothing is ever interpolated through the back of the card. Exported for the tests.
 */
const keyframeCache = new Map<string, Keyframe[]>();
export function evolveKeyframes(h: number): Keyframe[] {
  const key = `e${h.toFixed(1)}`;
  const hit = keyframeCache.get(key);
  if (hit) return hit;
  const frames: Keyframe[] = [];
  const end = EVOLVE_AT.end, p: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 };
  const push = (t: number): void => { frames.push({ offset: Math.min(1, t / end), transform: poseCss(evolvePose(t, h, p)), easing: 'linear' }); };
  for (let t = 0; t < end; t += FRAME) {
    if (t - FRAME < EVOLVE_AT.swap && t >= EVOLVE_AT.swap) { push(EVOLVE_AT.swap - 0.01); push(EVOLVE_AT.swap); }
    push(t);
  }
  frames.push({ offset: 1, transform: poseCss(evolvePose(end, h, p)) });
  frames.sort((a, b) => Number(a.offset) - Number(b.offset));
  if (keyframeCache.size > 12) keyframeCache.clear();
  keyframeCache.set(key, frames);
  return frames;
}

/** The card's recoil as the mark lands: pressed down a few px, then it rings back. Sampled like the evolve. */
export function recoilKeyframes(h: number): Keyframe[] {
  const A = QUEST_FX.arriveAtMs, end = QUEST_FX.completeSceneMs, frames: Keyframe[] = [{ offset: 0, transform: 'translate(0px, 0px) scale(1, 1)', easing: 'linear' }];
  for (let t = A; t < A + 300; t += FRAME) {
    const d = t - A, q = Math.exp(-d / 58) * Math.cos((Math.PI * 2 * d) / 160);
    frames.push({ offset: t / end, transform: `translate(0px, ${(h * 0.05 * q).toFixed(2)}px) scale(${(1 + 0.035 * q).toFixed(4)}, ${(1 - 0.045 * q).toFixed(4)})`, easing: 'linear' });
  }
  frames.push({ offset: (A + 300) / end, transform: 'translate(0px, 0px) scale(1, 1)', easing: 'linear' }, { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)' });
  return frames;
}

/** A stat medallion's pop as the new face shows: nothing until `at`, then up past its size and back. */
function popKeyframes(at: number, end: number): Keyframe[] {
  const k = (t: number, s: number): Keyframe => ({ offset: Math.min(1, t / end), transform: `scale(${s})`, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
  return [k(0, 1), k(at, 1), k(at + 70, 1.42), k(at + 160, 0.94), k(at + 250, 1), { offset: 1, transform: 'scale(1)' }];
}

/** The card element a unit's motion plays on: the card itself, never the unit wrapper (GSAP lunges own that one). */
export function evolveCardElement(unit: Element | null): HTMLElement | null {
  if (!(unit instanceof HTMLElement)) return null;
  return unit.classList.contains('card') ? unit : unit.querySelector<HTMLElement>('.card') ?? unit;
}

// ───────────────────────────────────────────── the pool ─────────────────────────────────────────────
/**
 * SCENES ARE BUILT ONCE AND REUSED (perf 2026-11-30). Building one creates a few hundred sprites, which measured as a
 * 10 ms frame at the start of every play and worse on the first. So `warmQuestFx` builds one of each kind at boot,
 * off the play path; a play takes a free one, puts it on its card and rewinds it, and hands it back when it ends.
 * A second simultaneous play of the same kind builds one more, which then stays in the pool.
 */
const pool: Record<string, QuestScene[]> = {};
let sceneSeed = 1;
const poolKey = (kind: QuestSceneKind, quiet: boolean): string => `${kind}${quiet ? ':quiet' : ''}`;
function acquire(kind: QuestSceneKind, quiet: boolean): QuestScene | null {
  const free = pool[poolKey(kind, quiet)]?.pop();
  if (free) return free;
  const tex = questFxTextures();
  return tex ? new QuestScene(tex, kind, sceneSeed++, quiet) : null;
}
function release(scene: QuestScene): void {
  scene.reset();
  const list = (pool[poolKey(scene.kind, scene.quiet)] ??= []);
  if (list.length < 3) list.push(scene); else scene.destroy();
}
/** Build one scene of each kind ahead of time (boot). Safe to call again. */
export function prebuildQuestScenes(): void {
  for (const kind of ['complete', 'evolve'] as const) {
    const key = poolKey(kind, false);
    if ((pool[key]?.length ?? 0) > 0) continue;
    const scene = acquire(kind, false);
    if (scene) (pool[key] ??= []).push(scene);
  }
}
/** How many scenes wait in the pool (tests). */
export const questScenesPooled = (): number => Object.values(pool).reduce((n, l) => n + l.length, 0);

// ───────────────────────────────────────────── the runner ─────────────────────────────────────────────
interface Run {
  kind: QuestSceneKind;
  box: QuestFxBox;
  /** Where the emblem may stand (Quest complete), measured once. */
  room?: MarkRoom | null;
  tribe?: number;
  /** The tribe light the scene wears (`questPalette.ts`): [the evolve's charge, everything else]. null = gold. */
  palette?: [QuestPalette | null, QuestPalette | null];
  /** ms of scene time the play lasts (1x). */
  length: number;
  speed: number;
  /** Paused Web Animations whose playhead follows the scene clock. */
  anims: Animation[];
  /** Scene-time callbacks (sounds, the swap). */
  cues: { at: number; fn: () => void }[];
  /** Runs once when the play ends, however it ends. */
  onEnd: () => void;
}

function run(r: Run): () => void {
  const scene = acquire(r.kind, prefersReducedMotion());
  let t = 0, done = false;
  const pending = [...r.cues].sort((a, b) => a.at - b.at);
  let next = 0;
  const fire = (upTo: number): void => { while (next < pending.length && pending[next]!.at <= upTo) pending[next++]!.fn(); };
  let unOver: (() => void) | null = null, unUnder: (() => void) | null = null;
  if (scene) {
    scene.place(r.box);
    if (r.room) scene.fitMark(r.room);
    scene.setPalette(r.palette?.[0] ?? null, r.palette?.[1] ?? null);
    if (r.tribe !== undefined) scene.setTribe(r.tribe);
    unOver = pixiFx.mountLayer(scene.over);
    unUnder = pixiFx.mountLayer(scene.under, 'under');
  }
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    for (const a of r.anims) { try { a.cancel(); } catch { /* gone with its element */ } }
    unOver?.(); unUnder?.();
    if (scene) release(scene);
    live.delete(finish);
    next = pending.length; // a cancelled play fires no more sounds; its swap is delivered by `onEnd`
    r.onEnd();
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    t += dtMs * r.speed;
    fire(t);
    scene?.update(dtMs * r.speed);
    const head = Math.min(t, r.length - 0.01);
    for (const a of r.anims) a.currentTime = head;
    if (t >= r.length) finish();
  });
  // A hidden tab stops the frame clock: the wall clock guarantees the end (and the swap) either way.
  const wall = setTimeout(finish, r.length / r.speed + 600);
  live.add(finish);
  fire(0);
  return finish;
}

const paused = (el: HTMLElement | null, frames: Keyframe[], duration: number): Animation | null => {
  if (!el || typeof el.animate !== 'function') return null;
  const a = el.animate(frames, { duration, composite: 'add', fill: 'none' });
  a.pause();
  return a;
};

/**
 * WHERE THE EMBLEM MAY STAND over `card` (round 6), read ONCE as the play starts (the caller has just measured the
 * card, so layout is clean and these reads are cheap). In scene units (card centre 0, card height `S`):
 *   rim    its foot's highest rest: on the card's top rim (the tier plate's upper edge, the gem behind the dot)
 *   face   its foot's lowest rest: the plate's lower edge, where the minion's face begins (never below it)
 *   ceil   nothing may stand above this: the lowest edge (badges included) of any card above whose column the emblem
 *          shares (the Shop row over the board, the enemy row over yours), else the top of the card's own row (the
 *          board's frame and its gem, over the top row in a fight)
 */
export function markRoom(card: HTMLElement | null): MarkRoom | null {
  if (!card || typeof document === 'undefined') return null;
  const r = card.getBoundingClientRect();
  if (r.height < 1) return null;
  const toS = (y: number): number => ((y - r.top) / r.height - 0.5) * S;
  const plate = card.querySelector<HTMLElement>('.tierbadge')?.getBoundingClientRect();
  const rimY = plate && plate.height > 0 ? plate.top + plate.height * 0.25 : r.top;
  const faceY = plate && plate.height > 0 ? plate.bottom : r.top + r.height * 0.12;
  const cx = r.left + r.width / 2, half = r.width * 0.3;
  const row = card.closest<HTMLElement>('.row')?.getBoundingClientRect();
  let ceil = Number.NEGATIVE_INFINITY;
  for (const el of document.querySelectorAll<HTMLElement>('.unit, [data-zone] .card')) {
    if (el === card || el.contains(card) || card.contains(el)) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.right < cx - half || b.left > cx + half || b.top >= r.top) continue;
    let bottom = b.bottom;
    for (const k of el.querySelectorAll<HTMLElement>('[class*="badge"]')) { const kb = k.getBoundingClientRect(); if (kb.right >= cx - half && kb.left <= cx + half) bottom = Math.max(bottom, kb.bottom); }
    if (bottom <= rimY + 2) ceil = Math.max(ceil, bottom);
  }
  if (!Number.isFinite(ceil)) ceil = row ? row.top : r.top - r.height * 0.6;
  return { rim: toS(rimY), face: toS(faceY), ceil: toS(ceil + 4) };
}

/**
 * QUEST COMPLETE on the minion in `box`. `card` (optional) recoils as the mark lands. `speed` is the fight's live
 * speed (1 in the Shop). Returns the finish (idempotent): everything is removed at once and no further sound fires.
 */
export function playQuestComplete(uid: string, box: QuestFxBox, opts: { speed?: number; card?: HTMLElement | null; /** The Quest minion's card id: its tribe colours the light. */ cardId?: string } = {}): () => void {
  void uid;
  if (combatHeld()) return () => undefined;
  const length = QUEST_FX.completeSceneMs;
  const still = prefersReducedMotion();
  // THE RECOIL IS MADE LATE, not on the start frame. The start frame is also the frame React commits the Quest paying
  // (the tally, the done flare), and a trace of it showed the cost over a plain commit was style and layer work, not
  // script: making a 20-keyframe animation there adds its keyframes' style resolution and a new compositor layer to
  // the one frame that can least afford them. It is not needed until the emblem lands, so it is made two frames
  // before that, on a frame that has nothing else to do.
  const anims: Animation[] = [];
  const card = opts.card ?? null, h = toStage(box.h);
  return run({
    kind: 'complete', box, room: markRoom(card), palette: [null, questPaletteOf(opts.cardId ?? card?.closest<HTMLElement>('[data-card]')?.dataset.card)], length, speed: rate(opts.speed), anims,
    cues: [
      ...QUEST_SFX_AT.complete.map((c) => ({ at: c.at, fn: () => playCue(c.cue, c.gain, c.at) })),
      { at: QUEST_FX.arriveAtMs - 34, fn: () => { const recoil = still ? null : paused(card, recoilKeyframes(h), length); if (recoil) anims.push(recoil); } },
    ],
    onEnd: () => undefined,
  });
}

export interface EvolveOpts {
  /** The fight's live speed (1 in the Shop). */
  speed?: number;
  /** Called EXACTLY once, at the edge-on instant (or at once when the play ends first): show the new form. */
  onEdge: () => void;
  /** Called once when the card is back down (or the play was cancelled). */
  onDone?: () => void;
  /** The form it becomes: its art is decoded off the main thread during the charge, ahead of the swap. */
  into?: string;
  /** The minion's tribe: its colour joins the gold on the reveal. */
  tribe?: Tribe;
  /** The form it evolves FROM (its tribe colours the charge; the new form's colours the rest). */
  from?: string;
}

/**
 * EVOLVE. Runs the charge, lift and flip on `card`, calls `onEdge` at the edge-on instant, and lands it. Returns the
 * finish (idempotent): it cancels the animation (which restores the card exactly, there being no inline style to
 * undo) and still calls `onEdge` / `onDone` if they have not run, so a Skip always ends with the new form flat.
 */
export function playEvolve(uid: string, card: HTMLElement | null, box: QuestFxBox, opts: EvolveOpts): () => void {
  void uid;
  let edged = false;
  const edge = (): void => { if (!edged) { edged = true; opts.onEdge(); } };
  let ended = false;
  const landed = (): void => { if (!ended) { ended = true; opts.onDone?.(); } };
  if (!card || typeof card.animate !== 'function' || combatHeld()) { edge(); landed(); return () => undefined; }
  const art = opts.into ? artFor(opts.into) : undefined;
  if (art) decodeAhead([art]);
  const length = QUEST_FX.evolveSceneMs, h = toStage(box.h);
  const still = prefersReducedMotion();
  const anims: Animation[] = [];
  if (!still) {
    // The card's motion spans the beat; its playhead then rests on the last (identity) frame while the glow fades.
    const frames: Keyframe[] = evolveKeyframes(h).map((k): Keyframe => ({ ...k, offset: (Number(k.offset) * EVOLVE_AT.end) / length }));
    frames.push({ offset: 1, transform: poseCss({ x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 }) });
    const move = paused(card, frames, length);
    if (move) anims.push(move);
    // The stat medallions pop in turn as the new face shows.
    const unit = card.closest<HTMLElement>('[data-uid]') ?? card;
    for (const [part, at] of [['badge.attack', EVOLVE_AT.aloft - 40], ['badge.health', EVOLVE_AT.aloft + 50]] as const) {
      for (const el of partElements(unit, part)) { const a = paused(el, popKeyframes(at, length), length); if (a) anims.push(a); }
    }
  }
  // Tribe colour: the charge in the form it WAS (`from`), the turn, reveal and landing in the form it becomes.
  const to = questPaletteOf(opts.into), from = opts.from ? questPaletteOf(opts.from) : to;
  const tribe = to ? to.gold : hexToNum(getTribeColorConfig()[opts.tribe ?? 'neutral'] ?? '#ffffff');
  return run({
    kind: 'evolve', box, tribe, palette: [from, to], length, speed: rate(opts.speed), anims,
    cues: [
      ...QUEST_SFX_AT.evolve.map((c) => ({ at: c.at, fn: () => playCue(c.cue, c.gain, c.at) })),
      { at: EVOLVE_AT.swap, fn: edge },
      { at: EVOLVE_AT.end, fn: landed },
    ],
    onEnd: () => { edge(); landed(); },
  });
}

/** Finish everything in flight now: the picture removed, cards restored, every pending swap delivered. */
export function finishQuestFx(): void {
  for (const end of [...live]) end();
}
/** How many Quest effects are still in flight (tests, the capture tool). */
export function questFxLive(): number {
  return live.size;
}
// End Combat / Return to Shop: nothing from the fight may stay on screen (R-COMBAT-HARDSTOP-01).
onCombatHardStop(finishQuestFx);

/**
 * WARM-UP, once at boot (`Game.tsx`): so the FIRST play has no long frame. Paints the textures, builds one scene of
 * each kind, uploads every texture to each FX canvas as it comes up, and starts decoding the seven sounds.
 */
let warmed = false;
export function warmQuestFx(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmClips(QUEST_SFX_CUES.map((c) => `fx/${c}`));
  // Off the boot path: painting the textures and building the two scenes is a few ms of work, done in an idle slice.
  setTimeout(() => {
    const tex = questFxTextures();
    if (!tex) return;
    const all = questFxTextureList(tex);
    prebuildQuestScenes();
    pixiFx.onRendererReady((renderer) => {
      const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
      if (!system?.initSource) return;
      // One upload per macrotask, so the warm-up never makes a long frame of its own.
      let i = 0;
      const step = (): void => {
        if (i >= all.length) return;
        try { system.initSource!(all[i]!.source); } catch { /* a lost context: the first draw uploads it as before */ }
        i += 1;
        setTimeout(step, 0);
      };
      setTimeout(step, 0);
    });
    void pixiFx.ensureUnderSlot();
  }, 0);
}
