/**
 * GRIM'S SKULL BREAKS, playing it (R-GRIM-SKULL-01, owner 2026-12-18). Replaces the Beast ribbon on everything his Echo gives to: in
 * a fight, in the Shop, at Start and End of Turn, on both sides. The picture is `skullDraw.ts`.
 *
 * One Echo of his is one play, whether or not anyone is there to receive it. `breakSkull` starts one and says when its shards land
 * (that is when the numbers go up), the same answer whether or not anything can be drawn. The purple Echo skull before it is the
 * game's own: `burnGrim` (a fight) lights his card for the moment it bursts, `echoSkull` (the Shop) starts the mask on it.
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { sfx, type SfxHandle } from '../sfx';
import { cancelShopFx, shopFxLater } from '../fx/shopFxQueue';
import { isSliding } from '../rowSlide';
import { place, type Placed } from '../thaneClang/clangFx';
import { beastPose, burnPose, drawSkull, SKULL_CARD_W, viewShake } from './skullDraw';
import { BEAST_GREEN } from './skullFuel';
import { loadMask, MaskMesh, uploadMask } from './maskMesh';
import { ECHO_BURST_MS, SKULL } from './skullTiming';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** The card burning away, after the burst. */
const BURN_MS = 235;
/** A card that is lit: its white hot copy and where it is, in the play's units. */
interface Lit { unit: Element; el: Element; uid: string; x: number; y: number; k: number; tilt: number; cut: CutCard; painted: boolean }
interface Target extends Lit { self: boolean }
/** Where Grim stands, or stood: the middle of his card on screen and its width. */
export interface Slot { x: number; y: number; w: number; slide?: () => number }
interface Play {
  key: string; stage: SkullStage; scale: number; speed: number; S: { x: number; y: number };
  /** ms at 1x since the burst: below 0 the purple skull is still up. Null = his card is burning and no Echo has come yet. */
  t: number | null; /** Run as the shards land. */ onHit: (() => void) | null; targets: Target[]; sound: SfxHandle | null; begun: boolean; broke: boolean; hit: boolean;
  burn: { lit: Lit; t: number; hold: Animation | null; gone: boolean; /** Already in two (Brakka's Clean Cut): the halves are how his card leaves, so it neither stands whole nor burns. */ halves: boolean } | null;
  /** How far his slot has slid since (screen px), when the row closes up round it. */
  slide: (() => number) | null; x0: number;
  end: () => void;
}

/** One play's drawing surface: the fire's two layers, the mask under the sparks, and the lit cards under that. Pooled. */
class SkullStage {
  readonly fire = new FireStage(BEAST_GREEN);
  readonly mask = new MaskMesh();
  private readonly cuts: CutCard[] = [];
  private used = 0;
  constructor() { this.fire.overBox.addChildAt(this.mask.mesh, 0); this.addCut(); }
  private addCut(): CutCard {
    const c = new CutCard(BEAST_GREEN);
    this.fire.overBox.addChildAt(c.mesh, 0);
    this.cuts.push(c);
    return c;
  }
  cut(): CutCard { return this.cuts[this.used++] ?? this.addCut(); }
  get firstCut(): CutCard { return this.cuts[0]!; }
  release(): void {
    this.fire.unmount();
    this.mask.clear();
    for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.used = 0;
  }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.mask.destroy(); this.fire.destroy(); }
}

const pool: SkullStage[] = [];
const live = new Set<Play>();
export const skullsLive = (): number => live.size;

const STEP = 1000 / 120, HIT_MS = 460, SHAKE_MS = 560;
/** `slides`: the row is about to close up round this card (the Shop), which needs its `translate`, so it is only punched in. */
const beastKeys = (dir: number, scale: number, slides: boolean): Keyframe[] => {
  const n = Math.round(HIT_MS / STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = i === n ? { s: 1, x: 0 } : beastPose((HIT_MS * i) / n, dir), s = { scale: p.s.toFixed(4) };
    return slides ? s : { ...s, translate: `${toStage(p.x * scale).toFixed(2)}px 0px` };
  });
};
/** The view's shake, worn by the two rows (the compositor runs it alone). */
function shakeRows(scale: number, speed: number): void {
  const n = Math.round(SHAKE_MS / STEP);
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const p = i === n ? { x: 0, y: 0 } : viewShake(SKULL.shatter + (SHAKE_MS * i) / n);
    return { translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` };
  });
  for (const row of document.querySelectorAll(".zone[data-zone='tavern'] .row, .zone[data-zone='warband'] .row")) moveCard(row, frames, SHAKE_MS, speed);
}

const dying = (el: Element): boolean => el.isConnected && el.classList.contains('dying');
/** What his card wears from his death on: whole until the purple skull bursts, then gone (its burning copy is drawn instead). */
const wear = (el: Element, opacity: number): Animation | null => {
  const card = (el.querySelector('.card') ?? el) as HTMLElement;
  return typeof card.animate === 'function' ? card.animate([{ opacity }, { opacity }], { duration: 1, fill: 'both' }) : null;
};
function open(key: string, at: Slot, speed: number): Play {
  const stage = pool.pop() ?? new SkullStage();
  const scale = at.w / SKULL_CARD_W;
  stage.fire.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    key, stage, scale, speed, S: { x: at.x / scale, y: at.y / scale }, x0: at.x / scale, slide: at.slide ?? null, t: null, onHit: null, targets: [], sound: null, begun: false, broke: false, hit: false, burn: null,
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      play.burn?.hold?.cancel();
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  wall = setTimeout(() => play.end(), 6000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    const step = dt * rate, { under, over } = stage.fire;
    if (play.t !== null) play.t += step;
    if (play.burn) play.burn.t += step;
    under.buf.reset(); over.buf.reset(); stage.mask.reset();
    const t = play.t;
    if ((t === null || t >= SKULL.end) && (!play.burn || (play.burn.t >= BURN_MS && !dying(play.burn.lit.unit)))) { play.end(); return; }
    if (play.slide) play.S.x = play.x0 + play.slide() / scale;
    if (t !== null) beats(play, t);
    if (t !== null && t > 0) drawSkull(under.buf, over.buf, stage.mask, t, play.S, play.targets);
    under.commit(); over.commit(); stage.mask.commit();
    light(play);
  });
  live.add(play);
  return play;
}

/** What happens once, on its moment: the sound, the break (and one last look at where the Beasts are), the hits. */
function beats(play: Play, t: number): void {
  if (!play.begun && t >= 0) { play.begun = true; play.sound = sfx.grimSkull(play.speed, play.targets.length > 0); }
  if (!play.broke && t >= SKULL.shatter - 12) {
    play.broke = true;
    for (const c of play.targets) {
      const p = c.unit.isConnected ? place(c.unit) : null;
      if (p) { c.x = p.x / play.scale; c.y = p.y / play.scale; }
    }
    shakeRows(play.scale, play.speed);
  }
  if (!play.hit && t >= SKULL.hit) {
    play.hit = true;
    play.onHit?.();
    for (const c of play.targets) moveCard(c.el, beastKeys(Math.sign(c.x - play.S.x), play.scale, isSliding(c.el)), HIT_MS, play.speed);
  }
}

/** The cards themselves: his burning away, theirs going pale and then green. One card is copied per frame, well before it is due. */
function light(play: Play): void {
  let painting = true;
  const ready = (l: Lit, whole: boolean): boolean => {
    if (!l.painted && painting && cardReady(l.el)) {
      painting = false;
      l.painted = true;
      l.cut.setCard(paintCard(l.el, !whole, levelBox(l.el, l.tilt)), pixiFx.renderer);
    }
    return l.painted;
  };
  const b = play.burn;
  if (b && b.t >= 0 && !b.gone) { b.gone = true; b.hold?.cancel(); b.hold = wear(b.lit.unit, 0); }
  if (b?.gone && b.hold && !dying(b.lit.unit)) { b.hold.cancel(); b.hold = null; } // the row's own ghost holds the slot now
  if (b && !b.halves && ready(b.lit, true) && b.t > -40) {
    const p = burnPose(b.t);
    b.lit.cut.mesh.position.set(play.S.x, b.lit.y);
    b.lit.cut.drawBurn(0, 0, b.lit.k * p.s, b.t >= BURN_MS ? 1 : p.er, p.flash, 3);
  }
  const t = play.t;
  if (t === null) return;
  for (const c of play.targets) {
    if (!ready(c, false) || t < SKULL.hit) continue;
    const p = beastPose(t - SKULL.hit, Math.sign(c.x - play.S.x));
    c.cut.mesh.position.set(c.x + p.x, c.y);
    c.cut.mesh.rotation = c.tilt;
    c.cut.drawLit(0, 0, c.k * p.s, p.flash, p.tint);
  }
}

const speedOf = (speed?: number): number => (speed !== undefined && speed > 0 && Number.isFinite(speed) ? speed : 1);
const canDraw = (speed: number): boolean => pixiFx.renderer !== null && speed <= MAX_SPEED;
const litOf = (play: Play, unit: Element, p: Placed, uid: string): Lit =>
  ({ unit, el: p.el, uid, x: p.x / play.scale, y: p.y / play.scale, k: p.w / play.scale / SKULL_CARD_W, tilt: p.tilt, cut: play.stage.cut(), painted: false });
function addTarget(play: Play, uid: string, unit: Element): void {
  const p = place(unit);
  if (p) play.targets.push({ ...litOf(play, unit, p, uid), self: uid === play.key });
}

/**
 * HE DIES (a fight): his card keeps standing while the purple skull is up, then burns away in green as it bursts. The Echo itself is
 * the next beat, and joins this play.
 */
export function burnGrim(uid: string, unit: Element, o: { speed?: number; slide?: () => number } = {}): void {
  const speed = speedOf(o.speed), p = canDraw(speed) ? place(unit) : null;
  if (!p) return;
  const play = open(uid, { x: p.x, y: p.y, w: p.w, ...(o.slide ? { slide: o.slide } : {}) }, speed);
  const halves = unit.hasAttribute('data-cut');
  play.burn = { lit: litOf(play, unit, p, uid), t: -ECHO_BURST_MS, hold: halves ? null : wear(unit, 1), gone: false, halves };
}

export interface SkullTarget { uid: string; el: Element }
export interface SkullHandle { /** Real ms from now until the shards land (0 once they have). */ hitIn: () => number; /** The same for the break. */ breakIn: () => number }
/**
 * One Echo of Grim's: the mask rises from `at` and breaks over `targets` (none: it just breaks). It starts `delayMs` (1x) from now,
 * or right on the burst when his card is burning. `onHit` runs on the frame the shards land: on this clock and not the wall's, which
 * a long frame leaves behind.
 */
export function breakSkull(uid: string, at: Slot, targets: readonly SkullTarget[], o: { speed?: number; delayMs?: number; onHit?: () => void } = {}): SkullHandle {
  const speed = speedOf(o.speed), delay = Math.max(0, o.delayMs ?? 0);
  let from = -delay, play: Play | null = null;
  if (canDraw(speed) && at.w > 0) {
    play = [...live].find((p) => p.key === uid && p.t === null && p.burn !== null && p.speed === speed) ?? null;
    if (play?.burn && delay === 0 && Math.abs(play.burn.t) < 150) from = play.burn.t;
    play ??= open(uid, at, speed);
    play.t = from;
    play.onHit = o.onHit ?? null;
    for (const c of targets) addTarget(play, c.uid, c.el);
  }
  if (!play && o.onHit) shopFxLater(o.onHit, (SKULL.hit - from) / speed);
  const born = performance.now();
  const until = (ms: number) => (): number => {
    const t = play && live.has(play) && play.t !== null ? play.t : from + (performance.now() - born) * speed;
    return Math.max(0, ms - t) / speed;
  };
  return { hitIn: until(SKULL.hit), breakIn: until(SKULL.shatter) };
}

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
/** Masks that go up later in this Shop action. */
const due = new Set<number>();
/** Raise a mask in `ms`: dropped with the rest of the action's steps under rapid input, and by a clear. */
export function skullLater(raise: () => void, ms: number): void {
  const id = shopFxLater(() => { due.delete(id); raise(); }, ms);
  due.add(id);
}
const boardUnit = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/** When each Grim's purple Echo skull bursts in the Shop (performance.now), until it has. */
const bursts = new Map<string, number>();
/** …and those this Shop action has not played a mask for yet. */
const waiting = new Set<string>();
/** The game's Echo skull has just gone up over this minion, or will in `delayMs`. */
export function noteEchoBurst(uid: string, delayMs = 0): void {
  const now = performance.now();
  for (const [u, at] of bursts) if (at <= now) bursts.delete(u);
  bursts.set(uid, now + delayMs + ECHO_BURST_MS);
}
/** …and it is a Grim's, whose mask rises out of it. */
export function noteEchoSkull(uid: string, delayMs = 0): void { noteEchoBurst(uid, delayMs); waiting.add(uid); }
export function takeEchoSkulls(): string[] { const out = [...waiting]; waiting.clear(); return out; }
/** A card on your board: where it is, and as something for a shard to strike. */
export function shopSlot(uid: string): Slot | null { const el = boardUnit(uid), p = el && place(el); return p && { x: p.x, y: p.y, w: p.w }; }
export const shopRow = (): Iterable<Element> => document.querySelectorAll('[data-zone="warband"] .row .card[data-uid]');
export function shopTarget(uid: string): SkullTarget[] { const el = boardUnit(uid); return el ? [{ uid, el }] : []; }
/** How long until it bursts (0: it is not up). */
export function echoBurstIn(uid: string): number {
  const left = (bursts.get(uid) ?? 0) - performance.now();
  if (left <= 0) bursts.delete(uid);
  return Math.max(0, left);
}
/** An End of Turn Echo of his: the mask rises out of the purple skull that has just gone up over him. Who it gives to follows, one at
 *  a time (`askSkull`). */
export function echoSkull(uid: string): void {
  const p = shopSlot(uid);
  noteEchoSkull(uid);
  waiting.delete(uid); // its mask is this one
  if (p) breakSkull(uid, p, [], { delayMs: ECHO_BURST_MS });
}
/** The gains of a repeat arrive as the ring closes; the mask starts this much after, so it knows whether it has anyone to strike. */
const JOIN_SLACK_MS = 40;
/** …and one that a Sylus makes go off again: the mask rises out of the skull that bursts as his ring closes, `delayMs` from now. */
export function echoSkullAgain(uid: string, fell: Slot | undefined, delayMs: number): void {
  const p = shopSlot(uid) ?? fell;
  if (p) breakSkull(uid, p, [], { delayMs: delayMs + JOIN_SLACK_MS });
}
/** He can still be joined until this long after the burst: well before the mask breaks. */
const JOIN_MS = 330;
/**
 * Outside a fight each gain can arrive on its own. This Beast is struck by the mask already up, or by a new one right after it when
 * that mask already gives to it (the Echo went off again). Returns when (ms from now): its number waits until then. Null when the
 * Beast is not on the board (the caller keeps the stock ribbon).
 */
export function askSkull(uid: string, from: { x: number; y: number } | null, targetUid: string): number | null {
  if (typeof document === 'undefined') return null;
  const unit = boardUnit(targetUid), to = unit && place(unit);
  if (!unit || !to) return null;
  const mine = [...live].filter((p) => p.key === uid && p.speed === 1 && p.t !== null), last = mine[mine.length - 1];
  const open = mine.find((p) => p.t! < JOIN_MS && !p.targets.some((c) => c.uid === targetUid));
  if (open) { addTarget(open, targetUid, unit); return SKULL.hit - open.t!; }
  const at = shopSlot(uid) ?? (from && { x: from.x, y: from.y, w: to.w });
  if (!at) return null;
  return breakSkull(uid, at, [{ uid: targetUid, el: unit }], { delayMs: Math.max(echoBurstIn(uid), last ? SKULL.gap - last.t! : 0) }).hitIn();
}

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearGrimSkulls(): void {
  for (const p of [...live]) { p.sound?.stop(); p.end(); }
  for (const id of due) cancelShopFx(id);
  due.clear();
  bursts.clear();
  waiting.clear();
}

let warmed = false;
/** WARM-UP, once at boot: the mask is decoded and on the GPU and the shaders compiled before his first Echo. Its sounds are loaded
 *  when he is about to be in play (`CARD_FX_CLIPS`). */
export function warmGrimSkull(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void loadMask();
  const stage = (): SkullStage => { if (pool.length === 0) pool.push(new SkullStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.fire.over.link(renderer); s.mask.link(renderer); s.firstCut.link(renderer);
      uploadMask(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearGrimSkulls); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __skullsLive: skullsLive, __skull: breakSkull });
}
