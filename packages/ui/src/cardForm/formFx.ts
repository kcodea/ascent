/**
 * CARDS FORMING AND BURNING AWAY, playing it (R-FX-COALESCE-01). One effect for every way a card comes or goes: into a hand, as a Triple
 * Reward, at Start of Turn, by a Duos pass; and away as its minion drops, as a spell is cast, or as an unused Whisper goes. Which look each has
 * is `formConfig.ts`, the light is `formDraw.ts`, and the burn on the card itself is `formMask.ts`.
 *
 * A CARD THAT FORMS ALWAYS ENDS VISIBLE: the end of the effect, a tap on it, being picked up, a hidden tab, reduced motion, a missing renderer
 * and a timer all leave it simply there. A card that burns is always a COPY, and the copy always goes.
 *
 * WHAT HAS COME OFF A CARD PLAYS TO ITS END, whatever happens next (Mike 2026-12-31): the card picked up, sold or played, only the light that lies
 * on it goes with it. Its smoke, sparks and dust stay where they were and finish. Only a reset ends them (`clearForms`).
 *
 * PERF: one draw for all of them at once. Layout is read once, for every card that starts in a frame together, before anything is written.
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { raise, size, stand } from '../gildBraid/braidFx';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { stageHost, xToStage, yToStage } from '../stage';
import { setOf } from '../tribeBuff/tribeTiming';
import { clearArrows, warmArrows } from './arrowFx';
import { buildOf, formPace, type Moment } from './formConfig';
import { ALL, cutOf, drawForm, FORM_BLUE, FORM_FUEL, FORM_GOLD, FORM_MAX, FORM_TRIBE, FORM_WHISPER, NOTHING, PATTERNS, type Plan, planForm, type Pose, poseAt, type Spot } from './formDraw';
import { CardMask, type On, warmMasks } from './formMask';
import { ANCHOR, BOX, type Shape } from './shapes';

/** Real ms from the call until the card is all there. */
export const formMs = (m: Moment = 'hand'): number => planForm(buildOf(m), 1).artMs / formPace();
/** Real ms until the last of a burning card's light is out. */
export const burnEndMs = (m: Moment): number => planForm(buildOf(m), -1).ms / formPace();
/** Real ms until a burning card is all gone. */
export const burnMs = (m: Moment): number => planForm(buildOf(m), -1).artMs / formPace();

/** A round place the light stays out of: a minion standing in front of it. Screen px. */
export interface Clear { x: number; y: number; r: number }
interface Play {
  plan: Plan; spot: Spot; t: number; on: On | null; el: HTMLElement | null; mask: CardMask | null;
  /** Following a real card: from its frame's middle to its box's, on the level card. */
  follow: CardFollow | null; vx: number; vy: number; s0: number; w0: number;
  move: Animation | null; clear: ((ms: number) => readonly Clear[]) | null; high: boolean; shown: boolean; /** It has been put back as it is. */ bared?: boolean; /** The card has gone on without its light. */ loose?: boolean; seen: number;
  over: () => void; guard: ReturnType<typeof setTimeout>;
}
const live = new Set<Play>();
const byCard = new Map<HTMLElement, Play>();
/** How many are forming or burning. */
export const formsLive = (): number => live.size;

// ── the one surface ─────────────────────────────────────────────────────────
let scene: { box: Container; layer: FireLayer } | null = null;
let off: (() => void)[] | null = null;
const made = (): NonNullable<typeof scene> => { if (!scene) { const box = new Container(), layer = new FireLayer(FORM_FUEL, FORM_MAX); box.addChild(layer.mesh); scene = { box, layer }; } return scene; };
/** The Versus room stands over the effects canvas: a card forming in it brings the canvas up for as long as it takes. */
const HIGH_Z = '482';
let lifted: HTMLElement | null = null;
function lift(): void {
  const want = [...live].some((p) => p.high);
  if (want === !!lifted) return;
  if (lifted) { lifted.style.removeProperty('z-index'); lifted = null; return; }
  lifted = document.querySelector<HTMLElement>('.pixifx');
  lifted?.style.setProperty('z-index', HIGH_Z);
}
function open(): void {
  if (off || !live.size) return;
  const s = made();
  s.box.position.set(0, 0);
  off = [pixiFx.mountLayer(s.box, 'over'), pixiFx.addUpdater(frame)];
}
function shut(): void {
  if (live.size || !off) return;
  for (const f of off) f();
  off = null;
  scene?.layer.clear();
}

const P: Pose = { front: 0, white: 0, line: 0, glow: 0, pulse: 0, pulseR: 0, smoke: 0, smokeT: 0, grow: 1 };
const now: Play[] = [];
function frame(dt: number): void {
  const { layer } = made(), { buf } = layer, much = (LITE_ART ? 0.5 : 1) * Math.min(1, 6 / live.size);
  let holes = 0;
  buf.reset();
  // Every card is found before any is changed: changing one makes the page work out its styles again for the next one looked at.
  now.length = 0;
  for (const p of [...live]) {
    p.t += dt * formPace();
    if (p.t >= p.plan.ms) end(p);
    else if (step(p, dt)) now.push(p);
  }
  for (const p of now) {
    if (!live.has(p)) continue; // one before it, going, took it along
    if (p.el && !p.shown) reveal(p, poseAt(p.plan, p.t, P));
    drawForm(buf, p.plan, p.spot, p.t, much, p.seen);
    for (const c of p.clear?.(p.t) ?? []) if (layer.holes && holes < layer.holes.length / 4) layer.holes.set([c.x, c.y, c.r, 0], holes++ * 4);
  }
  if (layer.holes && holes < layer.holes.length / 4) layer.holes[holes * 4 + 2] = 0;
  layer.commit();
  shut();
}
/** Find one card this frame. Only looks. False when it is over. */
function step(p: Play, dt: number): boolean {
  const { follow, el, spot } = p;
  if (p.loose) { p.seen = Math.max(0, p.seen - dt / 160); return true; }
  if (follow) {
    if (el!.classList.contains('dragsrc')) { letGo(p); return live.has(p); } // picked up
    const { now } = follow.update();
    if (follow.gone) { letGo(p); return live.has(p); } // it left: sold, played, the screen closed
    const c = Math.cos(now.tilt), s = Math.sin(now.tilt), k = now.s / p.s0;
    spot.x = now.x + (p.vx * c - p.vy * s) * k; spot.y = now.y + (p.vx * s + p.vy * c) * k; spot.tilt = now.tilt; spot.w = (p.w0 * k) / swell(p); // the light has the swell in it already
  }
  return true;
}
/** How much of the card itself there is. */
function reveal(p: Play, o: Pose): void {
  const el = p.el!, into = p.plan.dir > 0, { style } = el;
  if (p.t < 0) return; // waiting its turn, out of sight
  if (into && !p.move && p.t >= 0) p.move = grow(p, el);
  if (!into) grownTo(p, o.grow);
  if (into ? o.front === ALL : o.front === NOTHING) { p.shown = true; if (into) bare(p); else p.over(); return; }
  if (o.front >= 1.1) { if (into) return; style.opacity = '0'; return; } // nothing of it yet: it stays hidden
  if (p.mask) { if (o.front > ALL) p.mask.show(o.front); if (into) style.removeProperty('opacity'); } else style.setProperty('opacity', (1 - Math.max(0, o.front)).toFixed(3), into ? 'important' : '');
}
/** An arriving card's own size, on the browser's clock, about the middle of its PLATE: a hand card's own box is only its art, so growing about
 *  that slid the card off its light. ADDED to the turn and place the fan gives it. */
function grow(p: Play, el: HTMLElement): Animation | null {
  if (typeof el.animate !== 'function') return null;
  const ms = (p.plan.settle.n * p.plan.T) / p.plan.b.speed, n = Math.ceil(ms / 16), o: Pose = { ...P }, { x, y, ox, oy } = p.on!, dx = (x - ox).toFixed(2), dy = (y - oy).toFixed(2);
  if (!(ms > 0)) return null;
  const a = el.animate(Array.from({ length: n + 1 }, (_, i) => ({ transform: `translate(${dx}px, ${dy}px) scale(${poseAt(p.plan, (ms * i) / n, o).grow.toFixed(4)}) translate(${-dx}px, ${-dy}px)` })), { duration: ms, composite: 'add' });
  // On the light's own time from the first frame. Left to itself it starts a frame late, and the card stood a size off its edge.
  const at = document.timeline?.currentTime;
  if (formPace() !== 1) a.playbackRate = formPace();
  if (typeof at === 'number') a.startTime = at - p.t / formPace();
  return a;
}
const G: Pose = { ...P };
/** How much of the card's size on screen is that swell. */
const swell = (p: Play): number => (p.move?.playState === 'running' ? poseAt(p.plan, Number(p.move.currentTime ?? 0), G).grow : 1);
const grownTo = (p: Play, k: number): void => { const root = roots.get(p); if (root) root.style.scale = k.toFixed(4); };
const roots = new WeakMap<Play, HTMLElement>();
/** The card as it is without any of this. ONCE: its light outlives it, and by then something else may have hidden the card (a Whisper burning
 *  away on End Turn, which came back). */
function bare(p: Play): void {
  const { el } = p;
  if (!el || p.bared) return;
  p.bared = true;
  p.mask?.off();
  el.style.removeProperty('opacity');
  el.removeEventListener('pointerdown', p.over);
}
function end(p: Play): void {
  if (!live.delete(p)) return;
  clearTimeout(p.guard);
  if (p.el && byCard.get(p.el) === p) byCard.delete(p.el);
  p.shown = true;
  if (p.plan.dir > 0) { p.move?.cancel(); bare(p); } else p.over();
  lift(); shut();
}
/** The card goes its own way, all there, and its light stays behind to finish. One that has not begun to form has none. */
function letGo(p: Play): void {
  if (p.loose) return;
  if (p.t <= 0) { end(p); return; }
  p.loose = p.shown = true;
  if (p.el && byCard.get(p.el) === p) byCard.delete(p.el);
  p.move?.cancel();
  bare(p);
}
/** End every one now: a reset, a skip. */
export function clearForms(): void { for (const p of [...live]) end(p); }

// ── measuring a card ────────────────────────────────────────────────────────
interface Seen { shape: Shape; spot: Spot; on: On; fx: number; fy: number; follow: CardFollow | null }
let count = 0;
/** What a card is and where its light goes. Only reads. */
function look(el: HTMLElement, tilt: number, follow: CardFollow | null, set?: number): Seen | null {
  const plate = el.querySelector<HTMLElement>('.cardplate:not(.plate-interior)') ?? el.querySelector<HTMLElement>('.cardplate');
  const art = plate ? null : el.querySelector<HTMLElement>('.tframe-img:not(.cshadow), .cframe-img:not(.cshadow)');
  const on = plate ?? art ?? el, r = on.getBoundingClientRect(), e = el.getBoundingClientRect();
  if (r.width <= 0 || e.width <= 0) return null;
  const whisper = !!plate && /whisper/.test(plate.getAttribute('src') ?? ''), shape: Shape = plate || !art ? (whisper ? 'whisper' : 'plate') : art.classList.contains('tframe-img') ? 'taunt' : 'oval';
  // Its own size, out of the box round its lean (a card never leans near 45 degrees).
  const C = Math.cos(tilt), S = Math.sin(tilt), lean = Math.abs(S), flat = C * C - S * S, wide = (q: DOMRect): number => (q.width * C - q.height * lean) / flat;
  const room = 1 + BOX / ANCHOR[shape][0], w = wide(r) * room, cs = getComputedStyle(el), own = parseFloat(cs.width) || el.offsetWidth, tall = own * (((e.height * C - e.width * lean) / flat) / wide(e)), k = own / wide(e);
  const x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - (e.left + e.width / 2), dy = y - (e.top + e.height / 2);
  const tribe = art && el.classList.contains('tribeframe') ? /frames\/(?:minion|minion-classic|taunt)\/\w+-(\w+)\./.exec(art.getAttribute('src') ?? '')?.[1] : undefined;
  const gold = el.classList.contains('golden') || el.hasAttribute('data-triple-reward');
  const colour = set ?? (gold ? FORM_GOLD : whisper ? FORM_WHISPER : tribe && tribe !== 'neutral' ? FORM_TRIBE + setOf(tribe as Parameters<typeof setOf>[0]) : FORM_BLUE);
  const n = count++, [ox = own / 2, oy = tall / 2] = cs.transformOrigin.split(' ').map(parseFloat).filter(Number.isFinite);
  return {
    shape, follow, fx: x, fy: y, on: { x: own / 2 + (dx * C + dy * S) * k, y: tall / 2 + (dy * C - dx * S) * k, w: w * k, own, tall, ox, oy },
    spot: { x, y, w, tilt, shape, set: colour, seed: (n * 0.618) % 1, pattern: n % PATTERNS },
  };
}

const calm = (): boolean => { try { return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const can = (): boolean => typeof document !== 'undefined' && !document.hidden && !calm() && !!pixiFx.renderer;

// ── a card forms ────────────────────────────────────────────────────────────
export interface FormOpts { /** Real ms it stays out of sight first (the triple it follows is still coming together). */ after?: number; /** In the Versus room, which stands over the effects. */ high?: boolean }
interface Asked { as: Moment; o: FormOpts }
const asked = new Map<HTMLElement, Asked>();
let queued = 0;
/** `!important` outranks a running animation: a new card mounts with an entrance of its own that sets opacity. */
const hide = (el: HTMLElement): void => { el.style.setProperty('opacity', '0', 'important'); };
const show = (el: HTMLElement): void => { el.style.removeProperty('opacity'); };

/** Form `el`, a real card. It is hidden now and starts on the next frame, with every other card asked for in this one. */
export function formCard(el: HTMLElement, as: Moment = 'hand', o: FormOpts = {}): void {
  if (el.hasAttribute('data-triple-reward')) as = 'reward'; // wherever one comes from, it has a look of its own
  const was = byCard.get(el);
  if (was) end(was); // asked for again: the new one takes over
  if (!can()) { show(el); return; }
  hide(el);
  asked.set(el, { as, o });
  if (queued) return;
  queued = requestAnimationFrame(start);
  setTimeout(() => { if (queued) { cancelAnimationFrame(queued); start(); } }, 250); // frames can stop here (a hidden tab): the card must not wait for them
}
function start(): void {
  queued = 0;
  const all = [...asked];
  asked.clear();
  // Its entrance plays out behind the hide: end it, so the card is measured where it rests.
  for (const [el] of all) for (const a of el.getAnimations?.() ?? []) if (/pop/.test((a as CSSAnimation).animationName ?? '')) a.finish();
  const seen = all.map(([el]) => { if (!el.isConnected || !can()) return null; const f = CardFollow.of(el); return look(el, f?.now.tilt ?? 0, f); });
  all.forEach(([el, { as, o }], i) => {
    const s = seen[i];
    if (!s) { show(el); return; }
    const plan = planForm(buildOf(as), 1), after = o.after ?? 0, { now } = s.follow ?? { now: { x: s.fx, y: s.fy, s: 1, tilt: s.spot.tilt } }, C = Math.cos(now.tilt), S = Math.sin(now.tilt), dx = s.fx - now.x, dy = s.fy - now.y;
    const p: Play = {
      plan, spot: s.spot, t: -after, on: s.on, el, mask: CardMask.on(el, s.on, cutOf(plan), s.spot.pattern), follow: s.follow, vx: dx * C + dy * S, vy: dy * C - dx * S, s0: now.s, w0: s.spot.w,
      move: null, clear: null, high: !!o.high, shown: false, seen: 1, over: () => letGo(p), guard: setTimeout(() => { p.shown = true; p.move?.cancel(); bare(p); if (document.hidden) end(p); }, (after + plan.artMs) / formPace() + 700),
    };
    el.addEventListener('pointerdown', p.over); // the player wants it now
    live.add(p); byCard.set(el, p);
  });
  lift(); open();
}

// ── a card burns ────────────────────────────────────────────────────────────
export interface BurnOpts {
  /** The colours, when they are not the card's own (`FORM_*`). */ set?: number;
  /** Where the light stays out of, `ms` into the burn. */ clear?: (ms: number) => readonly Clear[];
  high?: boolean; /** The copy is gone. */ onGone?: () => void;
}
/**
 * Burn `el`, a COPY of a card that is already on the page. `root` is what is taken away with it, and what swells as it burns: its
 * `transform-origin` must be the middle of the card. Returns the stop.
 */
export function burnCopy(el: HTMLElement, root: HTMLElement, as: Moment, o: BurnOpts & { tilt?: number } = {}): () => void {
  const s = can() ? look(el, o.tilt ?? 0, null, o.set) : null;
  if (!s) { root.remove(); o.onGone?.(); return () => undefined; }
  return burn(planForm(buildOf(as), -1), s.spot, { el, root, on: s.on }, o);
}
/** Burn a card nobody has a copy of: its light alone, where its plate was (screen px). */
export function burnPlace(plate: { left: number; top: number; width: number; height: number }, as: Moment, o: BurnOpts = {}): () => void {
  if (!can() || plate.width <= 0) { o.onGone?.(); return () => undefined; }
  const n = count++;
  return burn(planForm(buildOf(as), -1), { x: plate.left + plate.width / 2, y: plate.top + plate.height / 2, w: plate.width * (1 + BOX / ANCHOR.plate[0]), tilt: 0, shape: 'plate', set: o.set ?? FORM_BLUE, seed: (n * 0.618) % 1, pattern: n % PATTERNS }, null, o);
}
function burn(plan: Plan, spot: Spot, c: { el: HTMLElement; root: HTMLElement; on: On } | null, o: BurnOpts): () => void {
  let gone = false;
  const p: Play = {
    plan, spot, t: 0, on: c?.on ?? null, el: c?.el ?? null, mask: c ? CardMask.on(c.el, c.on, cutOf(plan), spot.pattern) : null, follow: null, vx: 0, vy: 0, s0: 1, w0: spot.w,
    move: null, clear: o.clear ?? null, high: !!o.high, shown: !c, seen: 1, over: () => { if (gone) return; gone = true; c?.root.remove(); o.onGone?.(); }, guard: setTimeout(() => end(p), plan.ms / formPace() + 700),
  };
  if (c) { p.mask?.show(-1); roots.set(p, c.root); }
  live.add(p);
  lift(); open();
  return () => end(p);
}

/** A copy laid over the whole table, so it can swell about its own middle. */
export function onTable(copy: HTMLElement, mid: { x: number; y: number }, z = 109): HTMLElement {
  const root = document.createElement('div');
  root.className = 'formcopy';
  root.setAttribute('aria-hidden', 'true');
  root.style.cssText = `position:absolute;inset:0;z-index:${z};pointer-events:none;transform-origin:${xToStage(mid.x)}px ${yToStage(mid.y)}px`;
  root.appendChild(copy);
  return root;
}
/**
 * A copy of the hand card `el`, taken while it still stands in its slot, to burn there once it has gone (`burnHeld`). Null when there is nothing
 * to take. Building it lays nothing out: only the card's own place is read.
 */
export type HeldCard = NonNullable<ReturnType<typeof raise>>;
export function holdCard(el: HTMLElement | null | undefined): HeldCard | null {
  if (!el || !can()) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 ? raise({ x: r.left + r.width / 2, y: r.top + r.height / 2, el, hand: true, w: r.width, h: r.height }) : null;
}
export function burnHeld(held: HeldCard | null, as: Moment, o: BurnOpts = {}): void {
  if (!held || !can()) { o.onGone?.(); return; }
  stageHost().appendChild(held.box);
  // On the next frame, once the page is laid out again: reading it now would do that work twice.
  requestAnimationFrame(() => {
    const g = held.box.isConnected ? stand(size(held)) : null;
    if (!g) { held.box.remove(); o.onGone?.(); return; }
    burnCopy(held.copy, held.box, as, { ...o, tilt: g.place.tilt ?? 0 });
  });
}

// ── warm-up ─────────────────────────────────────────────────────────────────
let warmed = false;
/** Once at boot (`Game.tsx`): the surface built, its shader linked, the burn painted. */
export function warmForms(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  warmMasks();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(() => { clearForms(); clearArrows(); }); });
  pixiFx.onRendererReady((renderer: Renderer, slot) => { if (slot === 'over') setTimeout(() => { made().layer.link(renderer); warmArrows(renderer); }, 0); });
}
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') Object.assign(window, { __formsLive: formsLive, __formCard: formCard });
