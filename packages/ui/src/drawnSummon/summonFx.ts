/**
 * A MINION IS SUMMONED, playing it (R-FX-SUMMON-DRAWN-01). The picture is `summonDraw.ts`. One effect for every minion that is put on a
 * board without an arrival of its own, in a fight, the Shop and End of Turn. It adds no time to anything: the minion is there, with its
 * numbers, 180 ms (at 1x) after the frame that drew it.
 *
 * Call `playSummons` from a LAYOUT effect, so the card is hidden on its first painted frame. Where it cannot be drawn (reduced motion, a
 * Skip, no canvas) it answers with nothing taken, and the stylesheet's own pop plays.
 *
 * PERF: every minion arriving at once shares ONE layer under the cards (one draw call). A card is measured once, when it is taken. The
 * outline its pale light is cut to is painted once for each frame picture and kept.
 */
import { Container, Texture, type Renderer } from 'pixi.js';
import { CARD_INDEX } from '@game/content';
import type { Tribe } from '@game/core';
import { atHome, type Home, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { noteMove } from '../cardMoves';
import { FireLayer } from '../felFire/fireMesh';
import { shopActionEpoch } from '../fx/actionPressure';
import { onShopHurry } from '../fx/shopHurry';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { paintCard } from '../shardStream/cardCut';
import { CARD_W } from '../shardStream/shardDraw';
import { frameShape, frameSrc } from '../tribeBuff/frameShape';
import { SET } from '../tribeBuff/tribeArt';
import { CardLightMesh, noLight } from '../tribeBuff/tribeMesh';
import { setOf } from '../tribeBuff/tribeTiming';
import { drawSummon, EVERY, SUMMON, SUMMON_FUEL, SUMMON_PICTURES, sst, summonPose } from './summonDraw';

/** Above this playback speed (a Skip) nothing is drawn. */
const MAX_SPEED = 8;
/** A new slot is open by the time its minion is there. */
const OPEN_MS = 200;
const POPS = new Set(['cardpop', 'summonpop', 'handpop']);

export interface Summoned { uid: string; el: Element | null; cardId: string; tribe?: Tribe | undefined; tribe2?: Tribe | undefined; /** Real ms before it starts. */ delay?: number | undefined }

/** The two colour sets a minion's lines wear: its type twice, or one for each of two types. A minion of every type: all of them. */
export function summonSets(m: Pick<Summoned, 'cardId' | 'tribe' | 'tribe2'>): readonly [number, number] {
  const def = CARD_INDEX[m.cardId], one = m.tribe ?? def?.tribe ?? 'neutral', two = m.tribe2 ?? def?.tribe2 ?? one;
  if (def?.universalTribe) return [EVERY, EVERY];
  return [setOf(one), setOf(two)];
}

// ───────────────────────────────────────────── the card's outline ─────────────────────────────────────────────
const KEEP = 16;
const outlines = new Map<string, Texture>();
let paintedAt = -1;
/** The outline of this card's frame, its numbers cut out. Null: not ready yet (at most one is painted a frame). */
function outlineOf(card: Element): Texture | null {
  const key = frameSrc(card), had = outlines.get(key);
  if (had) return had;
  const shape = frameShape(card), now = performance.now();
  if (!key || !shape || shape === 'loading' || now - paintedAt < 3) return null;
  const c = paintCard(card, true, undefined, shape);
  if (!c) return null;
  paintedAt = now;
  const tex = Texture.from(c, true);
  outlines.set(key, tex);
  if (outlines.size > KEEP) for (const [k, t] of outlines) if (t !== tex && ![...live.values()].some((s) => s.lent === t)) { outlines.delete(k); t.destroy(true); break; }
  const system = (pixiFx.renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
  try { system?.initSource?.(tex.source); } catch { /* a lost context: the first draw uploads it */ }
  return tex;
}

// ───────────────────────────────────────────── the layers ─────────────────────────────────────────────
let under: FireLayer | null = null, scale = 1, off: (() => void)[] = [], stop: (() => void) | null = null;
const low = new Container(), high = new Container();
const lights: CardLightMesh[] = [];
const layer = (): FireLayer => {
  if (!under) { under = new FireLayer(SUMMON_FUEL, SUMMON_PICTURES * 14); low.addChild(under.mesh); }
  return under;
};
/** How many card lights a full row has on at once: each is lit from `show` to `own`, one more every `gap`. */
export const LIGHTS = Math.ceil((SUMMON.own - SUMMON.show) / SUMMON.gap) + 1;
const light = (): CardLightMesh => { const l = lights.pop() ?? new CardLightMesh(); high.addChild(l.mesh); return l; };

interface Scene {
  uid: string; unit: Element; card: HTMLElement; cls: string; follow: CardFollow; home: Home; rel: number; sets: readonly [number, number]; i: number;
  t: number; at: number; epoch: number; speed: number; pose: Animation | null; light: CardLightMesh | null; lent: Texture | null; end: () => void;
}
const live = new Map<string, Scene>();
/** Is this minion's arrival drawn here right now? The landing dust stands down for it. */
export const isSummonDrawn = (uid: string): boolean => live.has(uid);
onShopHurry((ms, mine) => { for (const s of live.values()) if (s.t < 0 && mine(s.epoch, s.at)) s.t = Math.min(0, s.t + ms * s.speed); });
export const summonsLive = (): number => live.size;
/** How long the last of `n` minions arriving together is on screen (real ms). */
export const summonReadMs = (n: number, speed: number): number => (SUMMON.end + Math.max(0, n - 1) * SUMMON.gap) / Math.max(0.01, speed);

const calm = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canDraw = (speed: number): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null && speed > 0 && speed <= MAX_SPEED && !calm();

const named = (a: Animation): string => (a as { animationName?: string }).animationName ?? '';
/**
 * Measure cards with their row as it will be once every slot in it has opened or closed: the slots' own animations are sought to their
 * ends, everything is read in one layout, and they are put back. Nothing of it is ever painted.
 */
function withRowsAtRest<T>(cards: readonly Element[], read: () => T): T {
  const seen = new Set(cards.map((c) => c.closest('.unit')?.parentElement).filter((r): r is HTMLElement => !!r)), moved: [Animation, CSSNumberish | null][] = [];
  for (const row of seen) for (const u of row.children) for (const a of u.getAnimations?.() ?? []) {
    if (named(a) !== 'summonexpand' && named(a) !== 'dyingcollapse') continue;
    const end = a.effect?.getComputedTiming().endTime;
    if (typeof end !== 'number' || !Number.isFinite(end)) continue;
    moved.push([a, a.currentTime]);
    a.currentTime = Math.max(0, end - 0.5);
  }
  try { return read(); } finally { for (const [a, at] of moved) a.currentTime = at ?? 0; }
}
/** Its slot opens in time for it, unless one beside it is closing: those two trade places at one pace, or the row jumps. */
function hurrySlot(unit: Element): void {
  const row = unit.parentElement;
  if (!unit.classList.contains('unit') || !row) return;
  for (const s of row.children) for (const a of s.getAnimations?.() ?? []) if (named(a) === 'dyingcollapse' && a.playState === 'running') return;
  for (const a of unit.getAnimations?.() ?? []) if (named(a) === 'summonexpand') a.updatePlaybackRate(340 / OPEN_MS);
}

/** Hidden, but never quite 0: the browser skips a card at 0, then draws all of it on the frame it shows (15 ms on that frame). */
const FAINT = 0.004;
const STEPS = 48;
/** The minion's own fade and bounce, its playhead written from the effects' clock. */
function poseOf(card: HTMLElement): Animation | null {
  if (typeof card.animate !== 'function') return null;
  const frames: Keyframe[] = [{ offset: 0, opacity: FAINT, scale: '0.97' }];
  for (let i = 0; i <= STEPS; i++) {
    const t = SUMMON.show + ((SUMMON.settled - SUMMON.show) * i) / STEPS, p = summonPose(t);
    frames.push({ offset: t / SUMMON.settled, opacity: Math.max(FAINT, p.alpha), scale: p.s.toFixed(4) });
  }
  const a = card.animate(frames, { duration: SUMMON.settled, fill: 'both', easing: 'linear' });
  a.pause();
  noteMove(card, a, frames[0]);
  return a;
}

/**
 * These minions have just been put on the board. The ones it takes start hidden, a light stagger from left to right. Answers how many it took.
 */
export function playSummons(list: readonly Summoned[], speed = 1): number {
  if (list.length === 0 || !canDraw(speed)) return 0;
  const bodies = list.flatMap((m) => {
    const unit = m.el?.closest('.unit') ?? m.el, card = unit && (unit.classList.contains('card') ? unit : unit.querySelector('.card'));
    return unit && card ? [{ m, unit, card: card as HTMLElement }] : [];
  });
  for (const { card } of bodies) for (const a of card.getAnimations?.() ?? []) if (POPS.has(named(a))) a.finish();
  const ready = withRowsAtRest(bodies.map((b) => b.card), () => bodies.flatMap((b) => { const follow = CardFollow.of(b.unit); return follow ? [{ ...b, follow }] : []; }));
  ready.sort((a, b) => a.follow.x0 - b.follow.x0);
  if (ready.length > 0) begin(ready[0]!.follow.w / CARD_W);
  ready.forEach(({ m, unit, card, follow }, i) => {
    live.get(m.uid)?.end();
    hurrySlot(unit);
    const delay = (m.delay ?? 0) + (i * SUMMON.gap) / speed;
    let done = false;
    const s: Scene = {
      uid: m.uid, unit, card, cls: unit.className, follow, home: { x: follow.x0 / scale, y: follow.y0 / scale, off: atHome() }, rel: follow.w / CARD_W / scale, sets: summonSets(m), i,
      t: -delay * speed, at: performance.now(), epoch: shopActionEpoch(), speed, pose: poseOf(card), light: null, lent: null,
      end: () => {
        if (done) return;
        done = true;
        clearTimeout(wall);
        if (live.get(s.uid) === s) live.delete(s.uid);
        try { s.pose?.cancel(); } catch { /* gone with its element */ }
        dimmed(s);
        s.lent = null;
      },
    };
    follow.own(s.pose);
    const wall = setTimeout(() => { s.end(); if (live.size === 0) halt(); }, delay + SUMMON.end / speed + 1500); // a hidden tab stops the frame clock
    live.set(m.uid, s);
  });
  return ready.length;
}

function begin(k: number): void {
  const e = layer();
  if (live.size === 0) scale = k;
  low.scale.set(scale); high.scale.set(scale);
  if (stop) return;
  off = [pixiFx.mountLayer(low, 'under'), pixiFx.mountLayer(high)];
  stop = pixiFx.addUpdater((dt) => {
    e.buf.reset();
    for (const s of [...live.values()]) frame(s, dt * (s.speed / Math.max(0.01, pixiFx.getTimeScale()))); // the FX clock already carries a Skip's extra speed
    e.commit();
    if (live.size === 0) halt();
  });
}
function halt(): void {
  stop?.(); stop = null;
  for (const f of off) f();
  off = [];
  under?.clear();
}

/** What a minion can be doing that needs it on screen at once, whatever its arrival was up to. */
const BUSY = /\b(attacking|struck|dying)\b/;
const glint = noLight();
function frame(s: Scene, step: number): void {
  s.t += step;
  if (s.unit.className !== s.cls) {
    s.cls = s.unit.className;
    if (s.t < SUMMON.there && BUSY.test(s.cls)) s.t = SUMMON.there;
    if (/\bdying\b/.test(s.cls)) { s.pose?.cancel(); s.pose = null; }
  }
  const { t, home } = s;
  if (t >= SUMMON.end || s.follow.gone) { s.end(); return; }
  if (s.pose) {
    if (t >= SUMMON.settled) { s.pose.cancel(); s.pose = null; } else s.pose.currentTime = Math.max(0, t);
  }
  if (t <= 0) return;
  const { now } = s.follow.update(), o = offFrom(home.off!, now, home, scale);
  o.s *= s.rel;
  // The frame is drawn where the minion will stand; from the moment it shows it goes wherever the minion goes.
  if (t < OPEN_MS) { const k = sst(120, OPEN_MS, t); o.dx *= k; o.dy *= k; }
  drawSummon(under!.buf, home, t, s.sets[0], s.sets[1], s.i, LITE_ART);

  s.lent ??= t < SUMMON.own ? outlineOf(s.card) : null;
  const p = summonPose(t);
  if (s.lent && p.flash > 0.004) {
    if (!s.light) { s.light = light(); s.light.lendCard(s.lent); }
    glint.flash = p.flash; glint.tint = p.tint;
    s.light.mesh.rotation = o.tilt;
    s.light.draw(home.x + o.dx, home.y + o.dy, o.s * p.s, s.sets[0] === EVERY ? SET.neutral : s.sets[0], glint, s.i);
  } else if (t >= SUMMON.own) dimmed(s); // back for the next one: a full row never needs more than were built at boot
  else if (s.light) s.light.mesh.visible = false;
}

/** This card's light is out: back in the pool. */
function dimmed(s: Scene): void {
  if (!s.light) return;
  s.light.clear();
  high.removeChild(s.light.mesh);
  if (lights.length < 7) lights.push(s.light); else s.light.destroy();
  s.light = null;
}

/** End every one now, each minion whole: a seek, a reset, the hard stop, leaving the Shop. */
export function clearSummons(): void {
  for (const s of [...live.values()]) s.end();
  if (stop) halt();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the layer and a full row's card lights built, their shaders linked on the canvases they draw on. */
export function warmSummons(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer: Renderer, slot) => {
    if (slot === 'under') setTimeout(() => layer().link(renderer), 0);
    else if (slot === 'over') for (let i = 0; i < LIGHTS; i++) setTimeout(() => { const l = lights[i] ?? (lights[i] = new CardLightMesh()); l.link(renderer); l.ready(renderer); }, i * 30);
  });
  void pixiFx.ensureUnderSlot();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSummons); });
}

// DEV / perf bench: how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __summonsLive?: () => number }).__summonsLive = summonsLive;
}
