/**
 * PICKY DRAGON, "SAME AGAIN", playing it (R-PICKY-SAME-AGAIN-01, owner 2026-12-24: "picky looks fine for the animation"). His Rally, on
 * both sides. The picture is `pickyDraw.ts` and `typeCard.ts`, what he picked `pickyPlan.ts`, the sound `pickyMix.ts`.
 *
 * It rides HIS OWN SWING until the hit, as Gallows' axe does, or its own clock when something else set his Rally off. The card he gets is
 * a real card of the hand the whole time: `expectPick` keeps it out of sight and it flies in when its type card opens. If nothing is
 * drawn, or a play is cut short, the card is simply there.
 */
import { CardFollow } from '../cardFollow';
import { FireStage } from '../felFire/fireStage';
import type { SwingClock } from '../gallowsAxe/axeFx';
import { type Soul, UNIT } from '../lanternCast/lanternDraw';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toStage } from '../stage';
import { APART, drawEdge, drawPick, GOLD_FUEL, RISE, TYPE_H, TYPE_W, typePose, type TypePose } from './pickyDraw';
import { PICK } from './pickyPlan';
import { TypeCard, warmTypes } from './typeCard';

const POOL_MAX = 2, LIVE_MAX = 4, SHOWN = 3;
/** Nobody came for it: the card shows itself (ms at 1x). */
const GIVE_UP = 3200;
/** Less of the swing left than this and he does not wait for it. */
const TOO_SHORT = PICK.hit - PICK.edge;

/** Can it be drawn now? No (a Skip, reduced motion, no canvas): the card forms in the hand as any other does. */
export const canPick = (speed = 1): boolean => canSpellEdge(speed);

/** One card he picks. `cell`: the picture of the type; `from`: the minion whose type it is. */
export interface PickOf { key: string; cell: number; from: Element | null }
interface Held extends Soul { follow: CardFollow; key: string; cell: number; slot: number; card: TypeCard | null; x1: number; y1: number; opened: boolean; pose: TypePose }
interface Play { t: number; picks: Held[]; struck: boolean; still: number; sound: SfxHandle | null; rang: boolean; claimed: number; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
export const picksLive = (): number => live.size;
const fresh = (): FireStage => new FireStage(GOLD_FUEL);

// ───────────────────────────────────────────── the card in the hand ─────────────────────────────────────────────
interface Waiting { el: HTMLElement; timer: ReturnType<typeof setTimeout>; speed: number }
const waiting = new Map<string, Waiting>();
const show = (el: HTMLElement): void => { el.style.removeProperty('opacity'); };
function release(key: string): Waiting | null {
  const w = waiting.get(key);
  if (!w) return null;
  clearTimeout(w.timer); waiting.delete(key);
  return w;
}
/** This card of the hand is one he picked: keep it out of sight until its type card opens. False when nothing would be drawn. */
export function expectPick(key: string, el: HTMLElement, speed = 1): boolean {
  if (!canPick(speed) || waiting.has(key)) return false;
  for (const p of live) for (const c of p.picks) if (c.key === key && c.opened) return false; // it came too late to fly
  for (const a of el.getAnimations()) if (['handpop', 'cardpop'].includes((a as CSSAnimation).animationName)) a.finish(); // its usual entrance
  el.style.setProperty('opacity', '0', 'important');
  waiting.set(key, { el, speed, timer: setTimeout(() => { const w = release(key); if (w) show(w.el); }, GIVE_UP / Math.min(1, speed)) });
  return true;
}
/** These will not be drawn: any of them in the hand is simply there. */
function shown(picks: readonly PickOf[]): void { for (const p of picks) { const w = release(p.key); if (w) show(w.el); } }
/** The next card of a play that has none yet (End of Turn, where a card in the hand has no name of its own). */
export function claimPick(prefix: string, el: HTMLElement): boolean {
  for (const p of live) {
    const next = p.picks[p.claimed];
    if (!next || !next.key.startsWith(prefix) || next.opened) continue;
    p.claimed++;
    return expectPick(next.key, el);
  }
  return false;
}
const FLY = PICK.land - PICK.open, SETTLE = 260;
/** The hand stands over the Shop's row while a card flies into it (at rest the row is in front of it). */
let aloft = 0;
function liftHand(el: HTMLElement): () => void {
  const hand = el.closest<HTMLElement>('[data-zone="hand"]');
  if (!hand) return () => {};
  aloft++; hand.style.zIndex = '108';
  let down = false;
  return () => { if (!down) { down = true; if (--aloft === 0) hand.style.zIndex = ''; } };
}
/** Out of the open type card (screen px) and into the hand. The card opens as it goes. */
function flyIn(key: string, x: number, y: number, h: number): void {
  const w = release(key);
  if (!w) return;
  const { el, speed } = w, r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  if (r.width <= 0 || typeof el.animate !== 'function') { show(el); return; }
  const rest = cs.transform && cs.transform !== 'none' ? cs.transform : '', plate = el.querySelector('.cardplate')?.getBoundingClientRect(), whole = plate && plate.height > 0 ? plate : r, s0 = h / whole.height;
  // The card's own box is only its portrait: it is the whole plate that has to stand where the type card stood. Sizes turn about the origin.
  const k = r.width / (el.offsetWidth || r.width), [oxPx, oyPx] = cs.transformOrigin.split(' ').map(parseFloat);
  const ox = Number.isFinite(oxPx) ? r.left + oxPx! * k : r.left + r.width / 2, oy = Number.isFinite(oyPx) ? r.top + oyPx! * k : r.top + r.height / 2;
  const px = whole.left + whole.width / 2, py = whole.top + whole.height / 2;
  const all = FLY + SETTLE, frames: Keyframe[] = [];
  for (let i = 0; i <= 42; i++) {
    const b = (all * i) / 42, v = Math.min(1, Math.max(0, (b - 130) / (FLY - 130))), q = v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
    const size = s0 + (1 - s0) * q, open = Math.max(0.03, Math.sin((Math.min(1, b / 120) * Math.PI) / 2)), after = b - FLY;
    const hop = after > 0 ? -9 * Math.exp(-after * 0.012) * Math.abs(Math.sin(after * 0.018)) : 0;
    frames.push(i === 42 ? { transform: rest || 'none' }
      : { transform: `translate(${toStage(x + (px - x) * q - ox - (px - ox) * size * open).toFixed(2)}px, ${(toStage(y + (py - y) * q - 70 * Math.sin(q * Math.PI) * (1 - q) - oy - (py - oy) * size) + hop).toFixed(2)}px) rotate(${(0.1 * Math.sin(q * Math.PI)).toFixed(4)}rad) scale(${(size * open).toFixed(4)}, ${size.toFixed(4)}) ${rest}`.trim() });
  }
  el.style.willChange = 'transform';
  const a = el.animate(frames, { duration: all / speed, easing: 'linear' });
  const lower = liftHand(el), done = (): void => { el.style.willChange = ''; lower(); };
  a.onfinish = done; a.oncancel = done;
  show(el);
}

// ───────────────────────────────────────────── the play ─────────────────────────────────────────────
/** He picks. `swing`: the attack it rides, or null. Returns how long until the last card is in the hand (real ms), 0 when nothing is drawn. */
export function playPicks(picks: readonly PickOf[], swing: SwingClock | null, speed = 1): number {
  const first = canPick(speed) && live.size < LIVE_MAX ? CardFollow.of(picks[0]?.from ?? null) : null;
  if (!first) { shown(picks); return 0; }
  const held: Held[] = [];
  const scale = first.w / UNIT, n = Math.min(SHOWN, picks.length), mid = window.innerHeight / 2;
  for (const p of picks.slice(0, n)) {
    const follow = CardFollow.of(p.from);
    if (!follow) continue;
    let beside = 0; // another play's card already stands there
    for (const o of live) for (const c of o.picks) if (c.follow.card === follow.card && !c.opened) beside++;
    const k = held.length, side = follow.now.y > mid ? -1 : 1, halfW = (TYPE_W / 2 + 6) * scale, halfH = (TYPE_H / 2 + 6) * scale;
    const x = follow.now.x + (6 + (k - (n - 1) / 2 + beside) * APART) * scale, y = follow.now.y + side * RISE * scale;
    held.push({
      x: follow.now.x / scale, y: follow.now.y / scale, s: 1, tilt: 0, k, leave: 0, land: 0, far: false, taunt: follow.card.querySelector('.tframe-img') !== null, x0: 0, y0: 0,
      follow, key: p.key, cell: p.cell, slot: k, card: null, opened: false, pose: { x: 0, y: 0, s: 1, flat: 1, rot: 0, al: 0, hot: 0, shine: 0 },
      x1: Math.min(window.innerWidth - halfW, Math.max(halfW, x)) / scale, y1: Math.min(window.innerHeight - halfH, Math.max(halfH, y)) / scale,
    });
  }
  if (held.length < picks.length) shown(picks.filter((p) => !held.some((c) => c.key === p.key)));
  if (held.length === 0) return 0;
  const ride = swing && (swing.contactS - swing.tl.time()) * 1000 >= TOO_SHORT ? swing : null;
  const now = (): number => (ride ? PICK.hit + (ride.tl.time() - ride.contactS) * 1000 : 0), t0 = now(), end = PICK.end + PICK.step * (held.length - 1);
  const stage = pool.pop() ?? fresh();
  stage.mount(scale);
  let over = false;
  const open = (c: Held): void => { c.opened = true; c.card?.drop(); c.card = null; flyIn(c.key, c.x1 * scale, c.y1 * scale, TYPE_H * scale); };
  const play: Play = {
    t: t0, picks: held, struck: !ride, still: 0, sound: null, rang: false, claimed: 0,
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play);
      for (const c of held) { c.card?.drop(); c.card = null; const w = c.opened ? null : release(c.key); if (w) show(w.el); }
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => play.end(), 15000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    if (play.struck) play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    else {
      const t = now();
      play.still = t > play.t ? 0 : play.still + dt;
      play.t = Math.max(play.t, t);
      if (t >= PICK.hit) play.struck = true;
      else if (play.still > 2500) { play.end(); return; } // his swing was called off
    }
    const { t } = play, o = stage.over.buf, u = stage.under.buf;
    if (t >= end) { play.end(); return; }
    if (!play.rang && t >= 0) { play.rang = true; play.sound = sfx.pickyChoice(-t, speed); }
    o.reset(); u.reset();
    for (const c of held) {
      const at = t - c.slot * PICK.step;
      if (at < PICK.dark) { const p = c.follow.update().now; c.x = p.x / scale; c.y = p.y / scale; c.s = p.s; c.tilt = p.tilt; }
      if (c.slot === 0 || held[c.slot - 1]!.follow.card !== c.follow.card) drawEdge(u, t, c);
      const up = typePose(at, c.x, c.y - 8, c.x1, c.y1, c.pose);
      if (up) (c.card ??= TypeCard.take(c.cell, scale)).pose(c.pose, scale);
      else if (at >= PICK.open && !c.opened) open(c);
      drawPick(o, u, at, up ? c.pose : null, c.x1, c.y1, c.slot);
    }
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  return Math.max(0, PICK.land + PICK.step * (held.length - 1) - t0) / speed;
}

/** End every play now, with its sound, every card in the hand in sight: a seek, a reset, the hard stop. */
export function clearPicks(): void {
  for (const p of [...live]) { p.sound?.stop(); p.end(); }
  for (const k of [...waiting.keys()]) { const w = release(k); if (w) show(w.el); }
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the first scene built and its shader linked, the pictures and sounds decoded. */
export function warmPicky(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  warmTypes();
  sfx.warmPicky();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (pool.length === 0) pool.push(fresh()); pool[0]?.[slot === 'under' ? 'under' : 'over'].link(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearPicks); });
}

// DEV / perf bench: how many are playing, and their clocks. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __picksLive: picksLive, __pickT: () => [...live].map((p) => Math.round(p.t)) });
}
