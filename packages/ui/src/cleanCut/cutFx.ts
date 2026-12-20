/**
 * BROAD-AXE BRAKKA'S CLEAN CUT, playing it (R-BRAKKA-CUT-01, owner 2026-12-19). It IS Brakka's attack: the engine (`choreo/engine.ts`)
 * asks for it in place of the standard lunge and Cleave, for this one card. The picture is `cutDraw.ts`, the times `cutPlan.ts`.
 *
 * One GSAP timeline carries the swing, exactly as a lunge does: it moves Brakka's card, waits where a lunge waits (a Rally, a
 * wind-up buff, a parked swing), and hands the fight on at the moment the cards let go. The pictures follow that timeline's own
 * clock up to the cut and the FX clock after it, so a Brakka that dies of the counterblow is pulled home without stopping them.
 *
 * A cut card is its own picture drawn as two halves UNDER the board while the real card shows only its numbers (`data-cut`,
 * styles.css), so nothing ever covers a number and the real card is always what is left when it ends, however it ends.
 */
import { Container } from 'pixi.js';
import gsap from 'gsap';
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardCentre, cardReady, CutCard, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { setTransition } from '../choreo/channels/lunge';
import { followSlot } from '../slotFollow';
import { toScreen, toStage } from '../stage';
import { sfx, type SfxHandle } from '../sfx';
import {
  aimOf, besidePose, BUMP_MS, type CardPose, CUT_GOLD, type CutScene, brakkaPose, drawLine, drawOpen, drawUnder, ghostPose, GHOSTS, halfPose,
  kickShake, lean, middlePose, openShake, type Pt, SHAKE_MS, SHUT_MS, shutPose,
} from './cutDraw';
import { CUT } from './cutPlan';
import { CardPicture } from './cutMesh';

/** Above this playback speed (a Skip) nothing is drawn: Brakka still swings and everything still lands on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2, CONCEPT_W = 190, DEG = 180 / Math.PI;
/** The lit copy's colour on the gold ramp. */
const TINT = 3;

export interface CutTarget { el: Element; ward: boolean; dies: boolean }
export interface CleanCutCues {
  attacker: Element; defender: Element | null; /** Everyone the blow reaches. */ targets: readonly CutTarget[]; speed: number;
  /** How long Brakka waits, coiled, for what its wind-up set off (ms at 1x); 0 = it does not. */
  pauseMs: number;
  onRallyPulse?: ((holdMs: number) => void) | undefined; onWindupBuffs?: (() => void) | undefined;
  onSpreadLaunch?: (() => void) | undefined; spreadAtMs?: number | undefined; spreadGateMs?: number | undefined;
  /** Park at the top of the wind-up until the caller plays the timeline on. */
  onHeld?: (() => void) | undefined;
  onStart?: (() => void) | undefined; onKick?: (() => void) | undefined; onSettle?: (() => void) | undefined;
  /** The cards let go: everything that happens ON the hit, then the fight moves on. */
  onOpen: () => void;
}

/** One struck card. `pic` is its painting, `lit` its white hot copy, `gone` how far its death has got (null = it lives). */
interface Struck extends CutTarget {
  card: Element; x: number; y: number; k: number; pic: CardPicture | null; lit: CutCard; litReady: boolean;
  hidden: boolean; shut: boolean; over: boolean; gone: number | null; died: boolean; anim: Animation | null; follow: (() => number) | null;
}
interface Play {
  stage: CutStage; scale: number; speed: number; sc: CutScene; t: number; opened: boolean; tl: gsap.core.Timeline | null;
  struck: Struck[]; brakka: { card: Element; k: number; pic: CardPicture; lit: CutCard; litReady: boolean };
  jobs: Array<() => boolean>; sounds: (SfxHandle | null)[]; moves: Animation[]; end: () => void;
}

/** One swing's drawing surface. Pooled. */
class CutStage {
  readonly fire = new FireStage(CUT_GOLD);
  /** The cards' pictures, under the board with the light that lies on the table. */
  readonly under = new Container();
  private offUnder: (() => void) | null = null;
  private readonly pics: CardPicture[] = [];
  private readonly lits: CutCard[] = [];
  private usedPics = 0;
  private usedLits = 0;
  constructor() { for (let i = 0; i < 2; i++) { this.pics.push(this.newPic()); this.lits.push(this.newLit()); } }
  private newPic(): CardPicture { const p = new CardPicture(); this.under.addChild(p.mesh); return p; }
  private newLit(): CutCard { const c = new CutCard(CUT_GOLD); this.fire.overBox.addChildAt(c.mesh, 0); return c; }
  pic(): CardPicture { return this.pics[this.usedPics++] ?? this.pics[this.pics.push(this.newPic()) - 1]!; }
  lit(): CutCard { return this.lits[this.usedLits++] ?? this.lits[this.lits.push(this.newLit()) - 1]!; }
  get first(): { pic: CardPicture; lit: CutCard } { return { pic: this.pics[0]!, lit: this.lits[0]! }; }
  mount(scale: number): void {
    this.fire.mount(scale);
    this.under.scale.set(scale);
    this.offUnder = pixiFx.mountLayer(this.under, 'under');
  }
  /** Lean and jolt everything with the board. */
  view(scale: number, z: number, at: Pt): void {
    const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    for (const c of [this.fire.overBox, this.fire.underBox, this.under]) {
      c.scale.set(scale * (1 + z));
      c.position.set(at.x * scale - cx * z, at.y * scale - cy * z);
    }
  }
  release(): void {
    this.view(1, 0, { x: 0, y: 0 });
    this.fire.unmount();
    this.offUnder?.();
    this.offUnder = null;
    for (const p of this.pics) p.clear();
    for (const c of this.lits) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.usedPics = this.usedLits = 0;
  }
  destroy(): void {
    for (const p of this.pics) p.destroy();
    for (const c of this.lits) c.destroy();
    this.fire.destroy(); this.under.destroy();
  }
}

const pool: CutStage[] = [];
const live = new Set<Play>();
/** Swings still running, drawn or not (a hard stop must end them all). */
const swings = new Map<gsap.core.Timeline, () => void>();
export const cleanCutsLive = (): number => live.size;

const num = (el: Element, p: string): number => Number(gsap.getProperty(el, p)) || 0;
const cardOf = (unit: Element): Element => unit.querySelector?.('.card') ?? unit;
/** Where a unit's card rests on screen (any move GSAP has it in taken back out), its frame's width, and its tilt right now. */
function place(unit: Element): { x: number; y: number; w: number; tilt: number } | null {
  const card = cardOf(unit), tilt = num(unit, 'rotation') / DEG, f = frameBox(card, levelBox(card, tilt));
  if (!f) return null;
  const s = num(unit, 'scaleX') || 1, c = cardCentre(f), r = unit.getBoundingClientRect(), ux = r.left + r.width / 2, uy = r.top + r.height / 2;
  return { x: ux + (c.x - ux) / s - toScreen(num(unit, 'x')), y: uy + (c.y - uy) / s - toScreen(num(unit, 'y')), w: f.w / s, tilt };
}
/** Take the board's lean back out of a spot read off a leaning card. */
const level = (p: Pt, z: number): Pt => ({ x: innerWidth / 2 + (p.x - innerWidth / 2) / (1 + z), y: innerHeight / 2 + (p.y - innerHeight / 2) / (1 + z) });

const STEP = 1000 / 120;
/** A card's own move as keyframes, ending at rest. */
function keys(ms: number, scale: number, at: (b: number) => CardPose): Keyframe[] {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = at(i === n ? ms + 1 : (ms * i) / n);
    return { scale: p.s.toFixed(4), rotate: `${p.rot.toFixed(4)}rad`, translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` };
  });
}

// ───────────────────────────────────────────── the board leaning and jolting ─────────────────────────────────────────────
const still = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Every CARD, never a row: a transform on a row gives each side of the board its own drawing order. */
const boardCards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-zone="tavern"] .unit .card, [data-zone="warband"] .unit .card')];
const shift = (x: number, y: number): string => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
function nudge(el: HTMLElement, frames: Keyframe[], ms: number, fill: FillMode = 'none'): Animation | null {
  try { return el.animate(frames, { duration: ms, composite: 'add', fill }); } catch { return null; }
}
function joltBoard(at: (b: number) => Pt, scale: number, speed: number): void {
  const n = 25, frames = Array.from({ length: n + 1 }, (_, i): Keyframe => { const p = at(i === n ? SHAKE_MS + 1 : (SHAKE_MS * i) / n); return { transform: shift(toStage(p.x * scale), toStage(p.y * scale)) }; });
  for (const el of boardCards()) nudge(el, frames, SHAKE_MS / speed);
}
/** The board leans in as Brakka coils, and (`out`) eases back once the cards have let go. */
function leanBoard(play: Play, out: boolean): void {
  if (out) {
    const held = play.moves.splice(0);
    for (const a of held) {
      const el = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null, last = (a.effect as KeyframeEffect | null)?.getKeyframes().at(-1)?.transform;
      a.cancel();
      if (el && typeof last === 'string') nudge(el, [{ transform: last, easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: shift(0, 0) }], 200 / play.speed);
    }
    return;
  }
  const z = lean(300);
  for (const [el, r] of boardCards().map((c) => [c, c.getBoundingClientRect()] as const)) {
    const a = nudge(el, [{ transform: shift(0, 0), easing: 'cubic-bezier(.65,0,.35,1)' }, { transform: shift(toStage((r.left + r.width / 2 - innerWidth / 2) * z), toStage((r.top + r.height / 2 - innerHeight / 2) * z)) }], 220 / play.speed, 'forwards');
    if (a) play.moves.push(a);
  }
}

// ───────────────────────────────────────────── the cards ─────────────────────────────────────────────
/** Give the real card back. Always safe to call. */
function show(c: Struck): void {
  if (!c.hidden) return;
  c.hidden = false;
  c.el.removeAttribute('data-cut');
}
const DEATHS = new Set(['dyingpop', 'dyingfade', 'rbburn']);
/** How far a dying card's own death animation has got: that animation is the clock, so the halves go exactly when it would. */
function dying(c: Struck, t: number, dt: number): void {
  if (!c.el.isConnected) { c.gone = Math.min(1, (c.gone ?? 0) + dt / 160); return; }
  if (c.el.classList.contains('dying')) {
    c.died = true;
    c.anim ??= (c.card.getAnimations?.() ?? []).find((a) => DEATHS.has((a as CSSAnimation).animationName)) ?? null;
    c.gone = c.anim?.effect?.getComputedTiming().progress ?? (c.anim?.playState === 'finished' ? 1 : c.gone ?? 0);
  } else if (c.died) c.gone = 1; // it has come back (a Rise): the body on the board is the new one
  else if (t > CUT.shut + 700) { c.dies = false; c.gone = null; } // it never died after all: never leave a card in two
  else c.gone = 0;
}

function drawCards(play: Play, dt: number): void {
  const { sc, stage, t } = play, { under, over } = stage.fire;
  const b = play.brakka;
  b.pic.begin();
  for (let k = 0; k < GHOSTS; k++) { const p = ghostPose(k, t, sc); if (p) b.pic.add(0, 0, b.k, p, 0, sc.u, t * 0.0004 + k * 0.2); }
  b.pic.commit();
  const bp = brakkaPose(t, sc);
  b.lit.mesh.position.set(sc.S.x + bp.x, sc.S.y + bp.y);
  b.lit.mesh.rotation = bp.rot;
  b.lit.drawLit(0, 0, b.k * bp.s, t < CUT.open && b.litReady ? bp.flash : 0, TINT);
  play.struck.forEach((c, i) => {
    const mid = c.x === sc.C.x && c.y === sc.C.y, slid = (c.follow?.() ?? 0) / play.scale, x = c.x + slid;
    const glow = t < CUT.open ? (mid ? middlePose(t - CUT.bump, aimOf(sc)) : besidePose(-1)) : shutPose(c.shut ? t - CUT.shut : -1);
    c.lit.drawLit(x + glow.x, c.y + glow.y, c.k * glow.s, c.litReady ? glow.flash : 0, TINT);
    if (!play.opened || c.over || c.ward || !c.pic) return;
    if (c.dies || c.el.classList.contains('dying')) { c.dies = true; dying(c, t, dt); }
    if (c.hidden && c.gone === null && (t >= CUT.shut || !c.el.isConnected || c.el.classList.contains('attacking'))) {
      show(c);
      c.shut = t >= CUT.shut;
      if (c.shut) moveCard(c.card, keys(SHUT_MS, play.scale, shutPose), SHUT_MS, play.speed);
    }
    c.pic.begin();
    if (c.hidden && (c.gone ?? 0) < 1) for (const side of [1, -1] as const) c.pic.add(x, c.y, c.k, halfPose(t, side, sc.u, c.gone), side, sc.u);
    c.pic.commit();
    drawOpen(under.buf, over.buf, t, { x, y: c.y }, i, sc.u, c.gone);
    if (c.gone !== null && c.gone >= 1) { show(c); c.over = true; }
  });
}

/** Read where every card is, in the play's units: as Brakka kicks off, and again as the cards let go. */
function aim(play: Play, o: CleanCutCues, at: 'kick' | 'open'): void {
  const z = still() ? 0 : lean(at === 'kick' ? CUT.kick : CUT.open - 1), { sc, scale } = play;
  for (const c of play.struck) {
    const p = place(c.el);
    if (!p) continue;
    const q = level(p, z), was = { x: c.x, y: c.y };
    c.x = q.x / scale; c.y = q.y / scale;
    if (at === 'kick' ? c.el === o.defender : was.x === sc.C.x && was.y === sc.C.y) sc.C = { x: c.x, y: c.y };
  }
  if (play.struck.length) (sc as { row: readonly Pt[] }).row = [...play.struck].sort((a, b) => a.x - b.x);
}

function openPlay(o: CleanCutCues, sc: CutScene, scale: number, S: { w: number; tilt: number }, struck: Array<CutTarget & { x: number; y: number; w: number }>): Play {
  const stage = pool.pop() ?? new CutStage();
  stage.mount(scale);
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const k = (w: number): number => w / CONCEPT_W / scale;
  const play: Play = {
    stage, scale, speed: o.speed, sc, t: 0, opened: false, tl: null, jobs: [], sounds: [], moves: [],
    brakka: { card: cardOf(o.attacker), k: k(S.w), pic: stage.pic(), lit: stage.lit(), litReady: false },
    struck: struck.map((c): Struck => ({ ...c, card: cardOf(c.el), k: k(c.w), pic: c.ward ? null : stage.pic(), lit: stage.lit(), litReady: false, hidden: false, shut: false, over: false, gone: null, died: false, anim: null, follow: null })),
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      for (const c of play.struck) show(c);
      for (const a of play.moves) a.cancel();
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  // One card is copied per frame, Brakka first, and the struck ones once any earlier blow has stopped ringing in them.
  const now = (unit: Element, light: boolean): HTMLCanvasElement | null => { const card = cardOf(unit); return paintCard(card, light, levelBox(card, num(unit, 'rotation') / DEG)); };
  const b = play.brakka;
  play.jobs.push(
    () => cardReady(b.card) && (b.pic.setCard(now(o.attacker, false), pixiFx.renderer), true),
    () => { b.lit.setCard(now(o.attacker, true), pixiFx.renderer); return (b.litReady = true); },
    ...play.struck.filter((c) => c.pic).map((c) => () => cardReady(c.card) && (c.pic!.setCard(now(c.el, false), pixiFx.renderer), true)),
    ...play.struck.filter((c) => c.pic || c.el === o.defender).map((c) => () => { c.lit.setCard(now(c.el, true), pixiFx.renderer); return (c.litReady = true); }),
  );
  wall = setTimeout(() => play.end(), 60000); // a timeline parked for ever, or a hidden tab
  const stop = pixiFx.addUpdater((dt) => {
    const rate = o.speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
    if (play.opened) play.t += dt * rate;
    for (let n = o.speed > 1.5 ? 2 : 1; n > 0 && play.jobs.length && (play.t > 110 || play.jobs.length > play.struck.length * 2 - 2 || play.opened); n--) {
      const job = play.jobs[0]!;
      if (job() || play.opened) play.jobs.shift(); else break;
    }
    const { under, over } = stage.fire;
    under.buf.reset(); over.buf.reset();
    if (play.t >= CUT.end && play.struck.every((c) => !c.hidden)) { play.end(); return; }
    const s1 = kickShake(play.t - CUT.kick), s2 = openShake(play.t - CUT.open);
    if (!still()) stage.view(scale, lean(play.t), { x: s1.x + s2.x, y: s1.y + s2.y });
    drawUnder(under.buf, play.t, sc);
    drawCards(play, dt * rate);
    drawLine(over.buf, play.t, sc);
    under.commit(); over.commit();
  });
  live.add(play);
  return play;
}

/** The cards let go. Anything not painted yet is painted now: a card is only ever taken apart once its picture is ready. */
function letGo(play: Play, o: CleanCutCues): void {
  aim(play, o, 'open');
  play.opened = true;
  play.t = CUT.open;
  for (const c of play.struck) {
    if (!c.pic) continue;
    if (!c.pic.ready && cardReady(c.card)) c.pic.setCard(paintCard(c.card), pixiFx.renderer);
    if (!c.pic.ready) { c.over = true; continue; }
    c.follow = followSlot(c.el);
    c.hidden = true;
    c.el.setAttribute('data-cut', '');
  }
  if (!still()) { leanBoard(play, true); joltBoard(openShake, play.scale, play.speed); }
}

const once = (fn?: (() => void) | undefined): (() => void) => { let hit = false; return () => { if (!hit) { hit = true; fn?.(); } }; };

/**
 * Brakka's swing. Returns its timeline, to be parked, resumed and killed as a lunge's is. The fight moves on at `onOpen`, once,
 * whatever can or cannot be drawn.
 */
export function playCleanCut(o: CleanCutCues): gsap.core.Timeline {
  const { attacker, speed } = o;
  gsap.killTweensOf(attacker); // swinging again before the last one settled: start clean
  const from = { x: num(attacker, 'x'), y: num(attacker, 'y'), rot: num(attacker, 'rotation') / DEG, s: num(attacker, 'scaleX') || 1 };
  const S = place(attacker), D = o.defender ? place(o.defender) : null;
  const scale = (S?.w ?? CONCEPT_W) / CONCEPT_W || 1, u = (p: Pt): Pt => ({ x: p.x / scale, y: p.y / scale });
  const s0 = S ? u(S) : { x: 0, y: 0 }, c0 = D ? u(D) : { x: s0.x, y: s0.y - 330 };
  const struck = o.targets.flatMap((c) => { const p = c.el === o.defender ? D : place(c.el); return p ? [{ ...c, ...u(p), w: p.w }] : []; }).sort((a, b) => a.x - b.x);
  const sc: CutScene = { S: s0, C: c0, u: c0.y <= s0.y ? 1 : -1, row: struck.length ? struck : [c0] };
  const drawn = speed <= MAX_SPEED && pixiFx.renderer !== null && !!S;
  const play = drawn ? openPlay(o, sc, scale, S, struck) : null;

  // ── the clock: the picture's time is the timeline's, with every wait taken out ──
  const coil = CUT.hold / 1000, waits = o.onRallyPulse || o.onWindupBuffs ? o.pauseMs / 1000 : 0;
  const spreadAt = Math.min(coil, Math.max(0, o.spreadAtMs ?? 0) / 1000);
  const gate = o.onSpreadLaunch ? Math.max(0, spreadAt + Math.max(0, o.spreadGateMs ?? 0) / 1000 - (CUT.open / 1000 + waits)) : 0;
  const hold = waits + gate, at = (ms: number): number => ms / 1000 + (ms > CUT.hold ? hold : 0);
  const clock = (): void => { if (play && !play.opened) { const s = tl.time(); play.t = Math.min(CUT.open - 0.01, 1000 * (s <= coil ? s : Math.max(coil, s - hold))); } };
  const release = (): void => { setTransition(attacker, ''); gsap.set(attacker, { clearProps: 'transform,zIndex' }); };
  const finish = (): void => { swings.delete(tl); };
  const tl = gsap.timeline({
    onUpdate: clock, onComplete: finish,
    onInterrupt: () => { finish(); if (play && !play.opened) { for (const h of play.sounds) h?.stop(); play.end(); } }, // killed before it landed
  });
  swings.set(tl, () => { tl.kill(); finish(); if (attacker.isConnected !== false) release(); });
  if (play) play.tl = tl;
  gsap.set(attacker, { zIndex: 12 });
  setTransition(attacker, 'none'); // GSAP owns the card for the swing (see `lunge.ts`)
  tl.to({}, { duration: at(CUT.end) }, 0); // its whole length, whatever is killed out of it

  // ── Brakka's own card: each property is its own function of time, so pulling Brakka home (a death) simply takes them over ──
  const K = toStage(scale), ease = (t0: number, t1: number, f: (p: CardPose) => number, left: number) => (p: number): number => {
    const t = t0 + (t1 - t0) * p;
    return t >= CUT.free ? f(REST) : f(brakkaPose(t, sc)) + left * Math.max(0, 1 - t / 120);
  };
  const REST: CardPose = { x: 0, y: 0, rot: 0, s: 1, flash: 0 };
  const props: Array<[string, (p: CardPose) => number, number]> = [
    ['x', (p) => p.x * K, from.x], ['y', (p) => p.y * K, from.y], ['rotation', (p) => p.rot * DEG, from.rot * DEG], ['scale', (p) => p.s, from.s - 1],
  ];
  for (const [prop, f, left] of props) {
    tl.fromTo(attacker, { [prop]: 0 }, { [prop]: 1, duration: coil, ease: ease(0, CUT.hold, f, left), immediateRender: false }, 0);
    tl.fromTo(attacker, { [prop]: 0 }, { [prop]: 1, duration: (CUT.free - CUT.hold) / 1000, ease: ease(CUT.hold, CUT.free, f, 0), immediateRender: false, ...(prop === 'scale' ? { onComplete: release } : {}) }, coil + hold);
  }

  // ── what happens along the way ──
  const call = (fn: () => void, s: number): void => { tl.call(once(fn), undefined, s); };
  const sound = (h: SfxHandle | null): void => { play?.sounds.push(h); };
  call(() => { o.onStart?.(); if (drawn) sound(sfx.cleanCutCoil(speed)); }, 0);
  if (play && !still()) call(() => leanBoard(play, false), 0.06);
  if (o.onSpreadLaunch) call(o.onSpreadLaunch, spreadAt);
  if (o.onRallyPulse) { const f = o.onRallyPulse; call(() => f((waits * 1000) / (speed > 0 ? speed : 1)), coil); }
  if (o.onWindupBuffs) call(o.onWindupBuffs, coil);
  if (o.onHeld) tl.addPause(coil + hold, once(o.onHeld));
  // The blade's own clip peaks as the line is drawn, so it starts before the kick, unless the swing is parked there.
  if (drawn) { const lead = o.onHeld ? 14 : 38; call(() => sound(sfx.cleanCutStrike(lead, speed)), (CUT.kick - lead) / 1000 + hold); }
  call(() => {
    o.onKick?.();
    if (!play) return;
    aim(play, o, 'kick');
    if (!still()) joltBoard(kickShake, scale, speed);
  }, at(CUT.kick));
  if (play) {
    play.struck.forEach((c, i) => {
      const mid = c.el === o.defender, when = mid ? CUT.bump : CUT.lineFrom + 30 * i;
      call(() => { moveCard(c.card, keys(BUMP_MS, scale, (b) => (mid ? middlePose(b, aimOf(sc)) : besidePose(b))), BUMP_MS, speed); }, at(when));
    });
  }
  call(() => {
    if (play) {
      letGo(play, o);
      sound(sfx.cleanCutOpen(speed, play.struck.some((c) => c.hidden && !c.dies)));
    }
    o.onOpen();
  }, at(CUT.open));
  if (o.onSettle) call(o.onSettle, at(CUT.homeBy));
  tl.timeScale(speed);
  return tl;
}

/** End every swing now, with its sound, and put every card back whole: a seek, a reset, the hard stop, leaving the fight. */
export function clearCleanCuts(): void {
  for (const stop of [...swings.values()]) stop();
  for (const p of [...live]) { for (const h of p.sounds) h?.stop(); p.end(); }
}

let warmed = false;
/** WARM-UP, once at boot: its shaders compiled and its sounds decoded before Brakka first swings. */
export function warmCleanCut(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmCleanCut();
  const stage = (): CutStage => { if (pool.length === 0) pool.push(new CutStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); s.first.pic.link(renderer); } else { s.fire.over.link(renderer); s.first.lit.link(renderer); }
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearCleanCuts); });
}

// DEV / perf bench: how many swings are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __cleanCutsLive: cleanCutsLive, __cleanCutT: () => [...live].map((p) => p.t) });
}
