/**
 * DAWNCLAW'S WRAPPED IN SOUND, playing it (R-DAWNCLAW-WRAP-01, owner 2026-12-20): one play for each time Dawnclaw's Echo calls,
 * in a fight and in the Shop / End of Turn, on both sides. A fallen Dawnclaw flares back as a see-through turquoise spirit of its
 * own card; a living one (the Echo fired without a death) lights up itself. A Gilded one's second call joins the play that is
 * already running, so the spirit stays until it has called twice. The picture is `wrapDraw.ts`. What the Shouts then do is not
 * drawn here: each plays its own effect when its moment lands, at `WRAP.hit`, which every clock reserves whether or not anything
 * can be drawn.
 */
import { atHome, type Home } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardCentre, cardReady, CutCard, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { followSlot } from '../slotFollow';
import { toStage } from '../stage';
import { sfx, type SfxHandle } from '../sfx';
import {
  cardLight, cryOf, drawAura, drawBeak, drawCaught, drawWaves, neighbourFlash, neighbourPose, spiritPose, TEAL, viewShake, WRAP_CARD_W,
} from './wrapDraw';
import { WRAP } from './wrapTiming';

/** Above this playback speed (a Skip) nothing is drawn; the Shouts still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;

/** One play's drawing surface: the light under the cards, the spirit (or the living card's light), and a light for each
 *  neighbour. Pooled. */
class WrapStage {
  readonly fire = new FireStage(TEAL);
  readonly me = new CutCard(TEAL);
  readonly lit = [new CutCard(TEAL), new CutCard(TEAL)];
  constructor() {
    this.fire.overBox.addChildAt(this.me.mesh, 0); // the waves leave over the spirit
    for (const l of this.lit) this.fire.overBox.addChild(l.mesh);
  }
  release(): void {
    this.fire.unmount(); this.me.clear(); this.me.mesh.rotation = 0;
    for (const l of this.lit) { l.clear(); l.mesh.rotation = 0; }
  }
  destroy(): void { this.me.destroy(); for (const l of this.lit) l.destroy(); this.fire.destroy(); }
}
const pool: WrapStage[] = [];

/** A place on the board in screen px: the middle of a unit's slot, and its width. */
export interface Slot { cx: number; cy: number; w: number }
/** A card in the play. `unit` = its element on screen, if it has one; `slot` = where it belongs, or where it last stood. */
export interface WrapEnd { unit: Element | null; slot?: Slot | null }
interface Placed { card: Element | null; x: number; y: number; w: number; tilt: number; slide: (() => number) | null; /** Where the card is right now. A fallen caller has none: its spirit stands in its slot. */ follow: CardFollow | null }

function place({ unit, slot }: WrapEnd, stands = true): Placed | null {
  const card = unit && (unit.querySelector('.card') ?? unit);
  const slide = followSlot(unit);
  if (unit && card && unit.isConnected) {
    const m = /^matrix\(([^,]+),([^,]+)/.exec(getComputedStyle(unit).transform);
    const tilt = m ? Math.atan2(+m[2]!, +m[1]!) : 0, f = frameBox(card, levelBox(card, tilt));
    if (f) {
      const c = cardCentre(f), r = unit.getBoundingClientRect();
      if (slot) { c.x += slot.cx - (r.left + r.width / 2); c.y += slot.cy - (r.top + r.height / 2); }
      return { card, x: c.x, y: c.y, w: f.w, tilt, slide, follow: stands ? CardFollow.of(unit, slot && { x: slot.cx, y: slot.cy }) : null };
    }
  }
  return slot ? { card: null, x: slot.cx, y: slot.cy, w: slot.w, tilt: 0, slide, follow: null } : null;
}
/** Bring a card's place in the picture up to this frame. */
function track(p: Placed, h: Home, scale: number): Home {
  const now = p.follow?.update().now, o = h.off!;
  h.x = (now ? now.x : p.x + (p.slide?.() ?? 0)) / scale; h.y = (now ? now.y : p.y) / scale;
  o.s = now?.s ?? 1; o.tilt = now?.tilt ?? 0;
  return h;
}
const homeOf = (p: Placed, scale: number): Home => ({ x: p.x / scale, y: p.y / scale, off: atHome() });

export interface WrapCall {
  /** The caller's uid: a second call while its play runs joins it. */
  key: string;
  caller: WrapEnd;
  /** The neighbours this call reaches. */
  targets: WrapEnd[];
  /** It has fallen: a spirit of its card stands in its place, from this picture (or its card while that is still on the board). */
  spirit: boolean;
  picture?: HTMLCanvasElement | null;
  speed?: number;
}

interface Neighbour { at: Placed; home: Home; lit: CutCard | null; litDue: boolean; el: Element | null }
interface Call { z: number; to: Neighbour[] }
interface Play {
  key: string;
  t: number;
  calls: Call[];
  addCall: (targets: WrapEnd[]) => void;
  end: () => void;
  sounds: SfxHandle[];
}
const live = new Map<string, Play>();
export const wrapsLive = (): number => live.size;

/** The rows' small shake at the hit (the compositor runs it alone). */
function shakeRows(scale: number, speed: number): void {
  const n = 24, ms = 420;
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const p = i === n ? { x: 0, y: 0 } : viewShake((ms * i) / n);
    return { translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` };
  });
  for (const row of document.querySelectorAll(".zone[data-zone='tavern'] .row, .zone[data-zone='warband'] .row")) moveCard(row, frames, ms, speed);
}
/** A neighbour's tremble and punch, worn by its unit from the call's start (scale, nudge, turn: the compositor runs it alone). */
const NUDGE_MS = WRAP.hit + 420;
let nudge: Keyframe[] | null = null;
const nudgeKeys = (): Keyframe[] => (nudge ??= Array.from({ length: 49 }, (_, i) => {
  const p = i === 48 ? { s: 1, x: 0, rot: 0 } : neighbourPose((NUDGE_MS * i) / 48);
  return { scale: p.s.toFixed(4), translate: `${p.x.toFixed(2)}px 0px`, rotate: `${p.rot.toFixed(4)}rad` };
}));
/** The living caller's cry, worn by its unit. */
let cryFrames: Keyframe[] | null = null;
const cryKeys = (): Keyframe[] => (cryFrames ??= Array.from({ length: 31 }, (_, i) => {
  const t = (WRAP.hit + 120) * (i / 30), c = i === 30 ? 0 : cryOf(t, [0]);
  return { scale: (1 + 0.05 * c).toFixed(4), rotate: `${(-0.03 * c * Math.sin(t * 0.16)).toFixed(4)}rad` };
}));
/** What the fallen caller's card wears while its spirit stands in: nothing (the spirit is drawn instead). */
const hide = (card: Element | null): Animation | null =>
  card && typeof (card as HTMLElement).animate === 'function' ? (card as HTMLElement).animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'both' }) : null;

/** Play one call, starting now (its waves leave `WRAP.call` ms in, the Shouts land at `WRAP.hit`). False when there is nothing
 *  to draw it on (the Shouts still land on time). */
export function playWrapCall(c: WrapCall): boolean {
  if (typeof document === 'undefined') return false;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED) return false;
  const had = live.get(c.key);
  if (had && had.t < had.calls[had.calls.length - 1]!.z + WRAP.hit + WRAP.fade - 60) { had.addCall(c.targets); return true; }
  had?.end();
  const A = place(c.caller, !c.spirit), w = A?.w || 0;
  if (!A || w <= 0) return false;
  const sounds: SfxHandle[] = [];
  const s0 = sfx.dawnclawCall(speed);
  if (s0) sounds.push(s0);
  if (pixiFx.renderer === null) return true;
  const scale = w / WRAP_CARD_W, rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stage = pool.pop() ?? new WrapStage();
  stage.fire.mount(scale);
  const S = homeOf(A, scale);
  let picture = c.picture ?? null, meDue = !c.spirit || !picture, done = false, litUsed = 0;
  if (c.spirit && picture) { stage.me.setCard(picture, pixiFx.renderer); picture = null; stage.me.mesh.rotation = A.tilt; }
  const hidden = c.spirit ? hide(A.card) : null;
  const neighbour = (e: WrapEnd): Neighbour | null => {
    const at = place(e);
    if (!at) return null;
    const lit = litUsed < stage.lit.length ? stage.lit[litUsed++]! : null;
    return { at, home: homeOf(at, scale), lit, litDue: !!at.card && !!lit, el: e.unit };
  };
  const startCall = (targets: WrapEnd[], z: number): Call => {
    const to: Neighbour[] = [];
    for (const e of targets) {
      // The same neighbour again (a Gilded call): its light is reused.
      const again = play.calls.flatMap((k) => k.to).find((n) => n.el !== null && n.el === e.unit);
      const n = again ? { ...again } : neighbour(e);
      if (n) to.push(n);
      const a = e.unit && moveCard(e.unit, nudgeKeys(), NUDGE_MS, speed);
      n?.at.follow?.own(a); // from the call: still until the waves reach it
    }
    if (!c.spirit) { const a = moveCard(A.card, cryKeys(), WRAP.hit + 120, speed); A.follow?.own(a); }
    return { z, to };
  };
  const play: Play = {
    key: c.key, t: 0, calls: [], sounds,
    addCall: (targets) => {
      const s = sfx.dawnclawCall(speed);
      if (s) sounds.push(s);
      play.calls.push(startCall(targets, play.t));
    },
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      hidden?.cancel();
      if (live.get(c.key) === play) live.delete(c.key);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  play.calls.push(startCall(c.targets, 0));
  const shook = new Set<number>();
  const stopAt = (): number => play.calls[play.calls.length - 1]!.z + WRAP.hit + WRAP.fade;
  const wall = setTimeout(play.end, 6000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const t = play.t, end = stopAt();
    if (t >= end) { play.end(); return; }
    // The cards are copied on the play's first frames, one a frame, well before they are due.
    if (meDue && A.card && cardReady(A.card)) { meDue = false; stage.me.setCard(paintCard(A.card, !c.spirit, levelBox(A.card, A.follow?.now.tilt ?? A.tilt)), pixiFx.renderer); stage.me.mesh.rotation = A.tilt; }
    else for (const k of play.calls) for (const n of k.to) if (n.litDue && n.at.card && n.lit && cardReady(n.at.card)) {
      n.litDue = false; n.lit.setCard(paintCard(n.at.card, true, levelBox(n.at.card, n.at.follow?.now.tilt ?? n.at.tilt)), pixiFx.renderer); break;
    }
    track(A, S, scale);
    const starts = play.calls.map((k) => k.z);
    const { over, under } = stage.fire;
    over.buf.reset(); under.buf.reset();
    under.buf.on(S);
    drawAura(under.buf, t, S, starts, end, c.spirit);
    const drawn = new Set<CutCard>();
    for (const k of play.calls) {
      const b = t - k.z;
      for (const n of k.to) {
        const T = track(n.at, n.home, scale), lean = T.off!;
        under.buf.free();
        drawWaves(over.buf, under.buf, b, S, T);
        under.buf.on(T);
        drawCaught(under.buf, b - WRAP.hit, T, Math.sign(T.x - S.x) || 1);
        if (n.lit && b >= WRAP.hit && b < WRAP.hit + 400) {
          const f = neighbourFlash(b), p = neighbourPose(b);
          n.lit.mesh.position.set(T.x, T.y);
          n.lit.mesh.rotation = lean.tilt;
          n.lit.drawLit(0, 0, lean.s * p.s * (n.at.w ? n.at.w / w : 1), f.flash, f.tint);
          drawn.add(n.lit);
        }
      }
      if (b >= WRAP.hit && !shook.has(k.z)) { shook.add(k.z); shakeRows(scale, speed); }
    }
    for (const l of stage.lit) if (!drawn.has(l)) l.mesh.visible = false;
    over.buf.on(S);
    drawBeak(over.buf, t, S, starts, end);
    over.commit(); under.commit();
    if (c.spirit) {
      const p = spiritPose(t, starts, end);
      stage.me.mesh.position.set(S.x, S.y + p.dy);
      stage.me.mesh.rotation = A.tilt + p.rot;
      stage.me.drawGlow(0, 0, p.s, p.flash, p.alpha, 2.3);
    } else {
      stage.me.mesh.position.set(S.x, S.y);
      stage.me.mesh.rotation = S.off!.tilt;
      stage.me.drawLit(0, 0, S.off!.s * (1 + 0.05 * cryOf(t, starts)), cardLight(t, starts, end), 2.3);
    }
  });
  live.set(c.key, play);
  return true;
}

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearWraps(): void { for (const p of [...live.values()]) { for (const s of p.sounds) s.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled before the first call. Its sounds are loaded when Dawnclaw is about to be in play
 *  (`CARD_FX_CLIPS`). */
export function warmWrap(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): WrapStage => { if (pool.length === 0) pool.push(new WrapStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.fire.over.link(renderer); s.me.link(renderer); for (const l of s.lit) l.link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearWraps); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __wrapsLive: wrapsLive, __wrap: playWrapCall });
}
