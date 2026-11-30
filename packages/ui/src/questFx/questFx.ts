import { pixiFx } from '../pixiFx';
import { EVOLVE_AT, QUEST_FX, QUEST_SFX_AT, QUEST_SFX_CUES, type QuestSfxCue } from './questFxConfig';
import { QuestScene, S, evolvePose, type EvolvePose, type MarkRoom, type QuestSceneKind } from './questFxScene';
import { questFxTextureList, questFxTextures } from './questFxTextures';
import { combatHeld } from '../combatHold';
import { onCombatHardStop } from '../combatHardStop';
import { toScreen, toStage } from '../stage';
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
/**
 * THE AUDIO EVENT LOG (round 8, the capture rig reads it as `window.__questAudio`): every cue a play asked for, with its
 * wall time, whether it played or was dropped by the pile-up cap, and when it ended (`end` is filled when the voice
 * reports it has finished: a cue that ended early would show a short length). Capped; cleared by the rig.
 */
export interface QuestAudioEvent { cue: QuestSfxCue; uid: string; at: number; played: boolean; gain: number; end?: number; /** A voice was started (false: the clip was not decoded yet). */ voice?: boolean; /** Something stopped it before its natural end (never expected). */ stopped?: boolean }
export const questAudioLog: QuestAudioEvent[] = [];
if (typeof window !== 'undefined') (window as unknown as { __questAudio?: QuestAudioEvent[] }).__questAudio = questAudioLog;
/**
 * NO PILE-UP, NO CHOP (round 8, owner 2026-11-30: "sounds can seemingly get chopped"). Nothing a Quest plays is ever
 * stopped by the effect: a visual that ends early (its minion left, End Combat aside) lets its started sounds ring out.
 * Several Quests at once each play their own cues; only the SAME cue landing again within `PILE_MS` is softened, and
 * past `PILE_MAX` such voices it is dropped, so three Quests in a burst ring as one rich cue, not a loud stack.
 */
export const PILE_MS = 260, PILE_MAX = 3;
const recentStarts = new Map<QuestSfxCue, number[]>();
/** Tests and the capture rig: forget the pile-up window and the log. */
export function resetQuestAudio(): void { recentStarts.clear(); questAudioLog.length = 0; }
const watching: { h: { ended(): boolean }; ev: QuestAudioEvent }[] = [];
let watchTimer: ReturnType<typeof setInterval> | null = null;
function watchEnd(h: { ended(): boolean } | null, ev: QuestAudioEvent): void {
  if (!h) return;
  watching.push({ h, ev });
  watchTimer ??= setInterval(() => {
    for (let i = watching.length - 1; i >= 0; i--) if (watching[i]!.h.ended()) { watching[i]!.ev.end = performance.now(); watching.splice(i, 1); }
    if (watching.length === 0 && watchTimer) { clearInterval(watchTimer); watchTimer = null; }
  }, 25);
}
function playCue(cue: QuestSfxCue, gain: number, atMs: number, uid = ''): void {
  if (questSfxLog.length > 64) questSfxLog.length = 0;
  questSfxLog.push([cue, atMs]);
  if (combatHeld()) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const recent = (recentStarts.get(cue) ?? []).filter((t) => now - t >= 0 && now - t < PILE_MS);
  const played = recent.length < PILE_MAX;
  const level = gain * Math.pow(0.7, recent.length);
  if (questAudioLog.length > 400) questAudioLog.length = 0;
  const ev: QuestAudioEvent = { cue, uid, at: now, played, gain: played ? level : 0 };
  questAudioLog.push(ev);
  if (!played) return;
  recent.push(now); recentStarts.set(cue, recent);
  const over = sfxOverride.get(cue);
  if (over === 'mute') return;
  if (over) {
    // A FRESH element per play: restarting the one shared element is what chopped an earlier play of the same cue.
    try { const el = over.cloneNode(true) as HTMLAudioElement; el.volume = Math.min(1, level); el.onended = () => { ev.end = performance.now(); }; void el.play(); } catch { /* not ready */ }
    return;
  }
  const h = playFxSound(`fx/${cue}`, { gain: level, bus: 'combat' });
  ev.voice = !!h;
  if (h) { const stop0 = h.stop.bind(h); h.stop = (fadeMs?: number) => { ev.stopped = true; stop0(fadeMs); }; }
  watchEnd(h, ev);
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

/** The element a play follows: the minion's `[data-uid]` element (the Shop card itself; in a fight, the unit). */
function anchorOf(card: HTMLElement | null): HTMLElement | null {
  return card ? card.closest<HTMLElement>('[data-uid]') ?? card : null;
}
/** The default way to find the minion again: the same kind of element with the same uid, in the same zone. */
function locateLike(anchor: HTMLElement): () => HTMLElement | null {
  const uid = anchor.dataset.uid, zone = anchor.closest<HTMLElement>('[data-zone]')?.dataset.zone, kind = anchor.classList.contains('unit') ? '.unit' : '.card';
  if (!uid) return () => null;
  const sel = `${zone ? `[data-zone="${zone}"] ` : ''}${kind}[data-uid="${uid}"]`;
  return () => document.querySelector<HTMLElement>(sel);
}
function followOf(card: HTMLElement | null, locate: (() => HTMLElement | null) | undefined, own: Follow['own'], rebind?: Follow['rebind']): Follow | undefined {
  const el = anchorOf(card);
  if (!el) return undefined;
  return { el, locate: locate ?? locateLike(el), own, ...(rebind ? { rebind } : {}) };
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
  /** The fight's speed, read every frame (a speed-up mid-effect takes effect at once). 1 in the Shop. */
  speed: number | (() => number);
  /** The minion this play stays on (see `Follow`). */
  follow?: Follow;
  /** Paused Web Animations whose playhead follows the scene clock. */
  anims: Animation[];
  /** Scene-time callbacks (sounds, the swap). */
  cues: { at: number; fn: () => void }[];
  /** Runs once when the play ends, however it ends. */
  onEnd: () => void;
}

/**
 * STAYS WITH ITS MINION (round 8, owner 2026-11-30: "when the minions move or other actions are taken, the visuals dont
 * stay with the minion"). While a play is live its updater reads ONE rect per frame, of its own minion's element, first
 * thing in the frame (before it writes anything), and moves the scene onto it: a drag reorder, a buy or sell
 * re-centring the row, a summon or death shifting it, a Skip or a resize. Nothing else is read. Its own motion (the
 * recoil, the evolve's lift) is taken back out of the rect so the scene does not chase the card it moves (during the
 * turn the rotated card's rect sits a few px off centre; it is still followed).
 *   el / locate   the element (`[data-uid]`: the Shop card, the combat unit), found again by `locate` if React replaced it
 *   own           where the play's own animation has put that element's centre at scene time t (screen px), or null
 *                 to hold still this frame
 * When the minion LEAVES (removed, or picked up by a drag), the visual fades out in `LEAVE_MS` and the play ends: its
 * card is restored, an evolve's new form is delivered, no further cue starts, and every sound already started rings out.
 */
interface Follow {
  el: HTMLElement | null;
  locate?: () => HTMLElement | null;
  own: (t: number) => { x: number; y: number } | null;
  /** The element was replaced: re-make the play's card animations on the new one. */
  rebind?: (el: HTMLElement) => void;
}
export const LEAVE_MS = 140;
/** The minion is gone from the board for this play: detached, not laid out, or the source of a drag. */
const gone = (el: HTMLElement | null): boolean => !el || !el.isConnected || el.classList.contains('dragsrc');
/** Per-frame cost of following (perf probe, `window.__questFollow`): reads and the time they took. */
export const questFollowStats = { reads: 0, ms: 0 };
if (typeof window !== 'undefined') (window as unknown as { __questFollow?: typeof questFollowStats }).__questFollow = questFollowStats;

function run(r: Run): () => void {
  const scene = acquire(r.kind, prefersReducedMotion());
  let t = 0, done = false, leaving = -1;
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
  const speedNow = (): number => rate(typeof r.speed === 'function' ? r.speed() : r.speed);
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    for (const a of r.anims) { try { a.cancel(); } catch { /* gone with its element */ } }
    unOver?.(); unUnder?.();
    if (scene) { scene.over.alpha = 1; scene.under.alpha = 1; release(scene); }
    live.delete(finish);
    next = pending.length; // an ended play starts no more sounds (those already started ring out); its swap is `onEnd`
    r.onEnd();
  };
  /** The minion left: restore its card now, stop starting cues, and fade the picture out. */
  const leave = (): void => {
    if (leaving >= 0 || done) return;
    leaving = 0;
    next = pending.length;
    for (const a of r.anims) { try { a.cancel(); } catch { /* gone */ } }
    r.anims.length = 0;
    if (!scene) finish();
  };
  /** Read the minion's place (ONE rect, before any write this frame) and move the scene onto it. */
  const follow = (): void => {
    const f = r.follow;
    if (!f || leaving >= 0 || (globalThis as { __questFollowOff?: boolean }).__questFollowOff) return; // the bench's A/B switch
    let el = f.el;
    if (!el || !el.isConnected) {
      const again = f.locate?.() ?? null;
      if (again && again !== el && !gone(again)) { f.el = el = again; f.rebind?.(again); }
    }
    if (gone(el)) { leave(); return; }
    const own = f.own(t);
    if (!own || !scene) return;
    const t0 = performance.now();
    const b = el!.getBoundingClientRect();
    questFollowStats.reads += 1; questFollowStats.ms += performance.now() - t0;
    if (b.width < 1) { leave(); return; }
    scene.moveTo(b.left + b.width / 2 - own.x, b.top + b.height / 2 - own.y);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    follow();
    const dt = dtMs * speedNow();
    if (leaving >= 0) {
      leaving += dtMs;
      const a = 1 - Math.min(1, leaving / LEAVE_MS);
      if (scene) { scene.over.alpha = a; scene.under.alpha = a; scene.update(dt); }
      t += dt;
      if (leaving >= LEAVE_MS) finish();
      return;
    }
    t += dt;
    fire(t);
    scene?.update(dt);
    const head = Math.min(t, r.length - 0.01);
    for (const a of r.anims) a.currentTime = head;
    if (t >= r.length) finish();
  });
  // A hidden tab stops the frame clock: the wall clock guarantees the end (and the swap) either way. At the slowest
  // speed the play can run (1x), plus a margin: a fight's speed-up only ends it sooner.
  const wall = setTimeout(finish, r.length / Math.min(1, speedNow()) + 600);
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
export function playQuestComplete(uid: string, box: QuestFxBox, opts: { speed?: number | (() => number); card?: HTMLElement | null; /** The Quest minion's card id: its tribe colours the light. */ cardId?: string; /** Find the minion's element again if it is re-rendered (it is followed every frame). */ locate?: () => HTMLElement | null } = {}): () => void {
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
  const recoilOnAnchor = !!card && anchorOf(card) === card;
  return run({
    kind: 'complete', box, room: markRoom(card), palette: [null, questPaletteOf(opts.cardId ?? card?.closest<HTMLElement>('[data-card]')?.dataset.card)], length, speed: opts.speed ?? 1, anims,
    follow: followOf(card, opts.locate, (tt) => {
      // The recoil moves the card itself only when the card IS the followed element (the Shop); a combat unit wraps it.
      const d = tt - QUEST_FX.arriveAtMs;
      if (!recoilOnAnchor || d < 0 || d >= 300) return { x: 0, y: 0 };
      return { x: 0, y: toScreen(h * 0.05 * Math.exp(-d / 58) * Math.cos((Math.PI * 2 * d) / 160)) };
    }),
    cues: [
      ...QUEST_SFX_AT.complete.map((c) => ({ at: c.at, fn: () => playCue(c.cue, c.gain, c.at, uid) })),
      { at: QUEST_FX.arriveAtMs - 34, fn: () => { const recoil = still ? null : paused(card, recoilKeyframes(h), length); if (recoil) anims.push(recoil); } },
    ],
    onEnd: () => undefined,
  });
}

export interface EvolveOpts {
  /** The fight's live speed (1 in the Shop), or a getter read every frame. */
  speed?: number | (() => number);
  /** Called EXACTLY once, at the edge-on instant (or at once when the play ends first): show the new form. */
  onEdge: () => void;
  /**
   * Called EXACTLY once, the frame the new minion lands (`EVOLVE_AT.land`; at once, after `onEdge`, when the play ends
   * first): show the new form's keywords (owner 2026-11-30: "dont grant it the ward etc until the new minion plops down").
   */
  onLand?: () => void;
  /** Called once when the card is back down (or the play was cancelled). */
  onDone?: () => void;
  /** The form it becomes: its art is decoded off the main thread during the charge, ahead of the swap. */
  into?: string;
  /** The minion's tribe: its colour joins the gold on the reveal. */
  tribe?: Tribe;
  /** The form it evolves FROM (its tribe colours the charge; the new form's colours the rest). */
  from?: string;
  /** Find the minion's element again if it is re-rendered (it is followed every frame; see `Follow`). */
  locate?: () => HTMLElement | null;
}

/**
 * EVOLVE. Runs the charge, lift and flip on `card`, calls `onEdge` at the edge-on instant and `onLand` as it lands.
 * Returns the finish (idempotent): it cancels the animation (which restores the card exactly, there being no inline
 * style to undo) and still calls `onEdge` / `onLand` / `onDone` if they have not run, in that order, so a Skip always
 * ends with the new form flat and every keyword on.
 */
export function playEvolve(uid: string, card: HTMLElement | null, box: QuestFxBox, opts: EvolveOpts): () => void {
  let edged = false;
  const edge = (): void => { if (!edged) { edged = true; opts.onEdge(); } };
  let down = false;
  const land = (): void => { edge(); if (!down) { down = true; opts.onLand?.(); } };
  let ended = false;
  const landed = (): void => { land(); if (!ended) { ended = true; opts.onDone?.(); } };
  if (!card || typeof card.animate !== 'function' || combatHeld()) { landed(); return () => undefined; }
  const art = opts.into ? artFor(opts.into) : undefined;
  if (art) decodeAhead([art]);
  const length = QUEST_FX.evolveSceneMs, h = toStage(box.h);
  const still = prefersReducedMotion();
  const anims: Animation[] = [];
  /** The card's motion and its medallions' pops, made on `cardEl` (again on a new element if React replaces it). */
  const animate = (cardEl: HTMLElement): void => {
    if (still) return;
    // The card's motion spans the beat; its playhead then rests on the last (identity) frame while the glow fades.
    const frames: Keyframe[] = evolveKeyframes(h).map((k): Keyframe => ({ ...k, offset: (Number(k.offset) * EVOLVE_AT.end) / length }));
    frames.push({ offset: 1, transform: poseCss({ x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 }) });
    const move = paused(cardEl, frames, length);
    if (move) anims.push(move);
    // The stat medallions pop in turn as the new face shows.
    const unit = cardEl.closest<HTMLElement>('[data-uid]') ?? cardEl;
    for (const [part, at] of [['badge.attack', EVOLVE_AT.aloft - 40], ['badge.health', EVOLVE_AT.aloft + 50]] as const) {
      for (const el of partElements(unit, part)) { const a = paused(el, popKeyframes(at, length), length); if (a) anims.push(a); }
    }
  };
  animate(card);
  const pose: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 };
  const onAnchor = anchorOf(card) === card;
  // Tribe colour: the charge in the form it WAS (`from`), the turn, reveal and landing in the form it becomes.
  const to = questPaletteOf(opts.into), from = opts.from ? questPaletteOf(opts.from) : to;
  const tribe = to ? to.gold : hexToNum(getTribeColorConfig()[opts.tribe ?? 'neutral'] ?? '#ffffff');
  return run({
    kind: 'evolve', box, tribe, palette: [from, to], length, speed: opts.speed ?? 1, anims,
    follow: followOf(card, opts.locate, (tt) => {
      if (still || !onAnchor) return { x: 0, y: 0 }; // a combat unit wraps the moving card: its rect is the slot's
      const p = evolvePose(Math.min(tt, EVOLVE_AT.end), h, pose);
      // Turned, the rect is foreshortened a few px off centre (perspective): still followed, since a card that slides to a
      // new slot mid-turn (a drag opening a gap) would otherwise leave the turn's light behind it (seen in the round 8 capture).
      return { x: toScreen(p.x), y: toScreen(p.y) };
    }, (el) => { anims.length = 0; animate(evolveCardElement(el) ?? el); }),
    cues: [
      ...QUEST_SFX_AT.evolve.map((c) => ({ at: c.at, fn: () => playCue(c.cue, c.gain, c.at, uid) })),
      { at: EVOLVE_AT.swap, fn: edge },
      { at: EVOLVE_AT.land, fn: land },
      { at: EVOLVE_AT.end, fn: landed },
    ],
    onEnd: landed,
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
