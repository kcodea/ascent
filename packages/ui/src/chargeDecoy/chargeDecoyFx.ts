/**
 * CHARGE "Flare" and DECOY "Warm Outline", drawn (R-CHARGE-01 / R-DECOY-01; the owner's picks 2026-12-19 from the
 * Charge + Decoy concept page; the timing is `chargeDecoyPlan.ts`).
 *
 * CHARGE: the swing is the game's normal lunge. Near the end of the wind-up the card squashes and a gold cone of light
 * flares on its LEADING edge (an arc on the card's oval, facing the defender, and a soft glow in front of it); the card
 * drives in with the cone in front. At contact the hit back meets the cone: two fans of sparks fly off to the sides and
 * the halved number lands (the replay's own beat). No slashes, no streaks.
 *
 * DECOY: the attacker winds up at its first target; as the wind-up turns onto the Decoy (`channels/lunge.ts`), the
 * Decoy's outline warms once and fades. No rings, no labels, no marker, no flash.
 *
 * The house pattern (`sunWave/waveFx.ts`): textures painted ONCE, a stage keeps its sprites and is pooled, every play
 * draws on the FX clock (`pixiFx.addUpdater`), warmed at boot (`Game.tsx`), cleared by the combat hard stop. Coordinates
 * are CONCEPT px (a 190 px minion frame); the stage is scaled to the real frame. No layout is read per frame: the
 * Charge cone follows its card through the lunge's own GSAP values (the trail's method), from a rest point measured
 * once; the Decoy is measured once. Loops animate sprite transform and alpha only. Everything lies flat on the table and
 * pushes out from the card.
 */
import gsap from 'gsap';
import { Container, Sprite, Texture } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { toScreen } from '../stage';
import { CHARGE, DECOY, chargeCone, chargeCues, chargeEnd, chargeFlare, decoyOutline, sst, type ChargeClip } from './chargeDecoyPlan';

/** The minion frame, concept px: 190 wide; its rim oval sits 6.2 px below the frame's centre, radii 79 x 102. */
const CARD_W = 190;
const RIM = { dy: 6.2, rx: 79, ry: 102 } as const;
/** The concept's gold (`PAL.gold`): deep, body, bright, pale, hot. */
const GOLD = ['#5e2703', '#c4700a', '#f7ae24', '#ffe08a', '#fffdf0'] as const;
/** Above this playback speed (a Skip) nothing is drawn; the swing and its numbers are untouched. */
export const CHARGE_DECOY_MAX_SPEED = 8;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A stable 0..1 hash (the concept's `R(k, sd)`), so sparks scatter the same way every play. */
const R = (k: number, sd: number): number => { const x = Math.sin(k * 127.1 + sd * 311.7) * 43758.5453; return x - Math.floor(x); };

// ───────────────────────────────────────────── the painted textures ───────────────────────────────────────────────
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const PIC = { DASH: 0, GLOW: 1, SPARK: 2, RING: 3, OUTLINE: 4 } as const;
/** Each picture's texture size, px. */
const SIZE: ReadonlyArray<readonly [number, number]> = [[64, 32], [128, 128], [64, 16], [400, 480], [400, 480]];
let painted: Texture[] | null = null;
function textures(): Texture[] {
  if (painted) return painted;
  const out: Texture[] = [];
  const tex = (c: HTMLCanvasElement | null): Texture => (c ? Texture.from(c) : Texture.WHITE);
  { // a soft band, laid along the cone's arc: a hot core in gold, soft top and bottom, soft ends
    const [c, g] = canvas(64, 32);
    if (g) {
      const v = g.createLinearGradient(0, 0, 0, 32);
      v.addColorStop(0, 'rgba(247,174,36,0)'); v.addColorStop(0.3, GOLD[2]); v.addColorStop(0.5, GOLD[4]); v.addColorStop(0.7, GOLD[2]); v.addColorStop(1, 'rgba(247,174,36,0)');
      g.fillStyle = v; g.fillRect(0, 0, 64, 32);
      g.globalCompositeOperation = 'destination-in';
      const h = g.createLinearGradient(0, 0, 64, 0);
      h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.25, '#000'); h.addColorStop(0.75, '#000'); h.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = h; g.fillRect(0, 0, 64, 32);
    }
    out[PIC.DASH] = tex(g ? c : null);
  }
  { // a round glow: hot core, gold body
    const [c, g] = canvas(128, 128);
    if (g) {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 63);
      r.addColorStop(0, GOLD[4]); r.addColorStop(0.2, GOLD[3]); r.addColorStop(0.5, 'rgba(247,174,36,.45)'); r.addColorStop(1, 'rgba(196,112,10,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }
    out[PIC.GLOW] = tex(g ? c : null);
  }
  { // a spark: a thin hot streak, pointed both ends
    const [c, g] = canvas(64, 16);
    if (g) {
      const h = g.createLinearGradient(0, 0, 64, 0);
      h.addColorStop(0, 'rgba(255,224,138,0)'); h.addColorStop(0.55, GOLD[3]); h.addColorStop(0.8, GOLD[4]); h.addColorStop(1, 'rgba(255,253,240,0)');
      g.fillStyle = h;
      g.beginPath(); g.moveTo(0, 8); g.quadraticCurveTo(40, 1, 64, 8); g.quadraticCurveTo(40, 15, 0, 8); g.fill();
    }
    out[PIC.SPARK] = tex(g ? c : null);
  }
  { // the release pulse: the card's own oval, a soft gold line (2 px a concept px, the oval at 1.0)
    const [c, g] = canvas(400, 480);
    if (g) {
      g.beginPath(); g.ellipse(200, 240, RIM.rx * 2, RIM.ry * 2, 0, 0, Math.PI * 2);
      g.shadowColor = GOLD[2]; g.shadowBlur = 14; g.lineWidth = 8; g.strokeStyle = GOLD[1]; g.stroke(); g.shadowBlur = 0;
      g.lineWidth = 4; g.strokeStyle = GOLD[3]; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = GOLD[4]; g.stroke();
    }
    out[PIC.RING] = tex(g ? c : null);
  }
  { // the Decoy's warm outline: the card's oval at 1.03, a thin warm line (the concept's width 7, untapered)
    const [c, g] = canvas(400, 480);
    if (g) {
      const rx = RIM.rx * DECOY.outlineScale * 2, ry = RIM.ry * DECOY.outlineScale * 2;
      g.beginPath(); g.ellipse(200, 240, rx, ry, 0, 0, Math.PI * 2);
      g.shadowColor = GOLD[2]; g.shadowBlur = 12; g.lineWidth = DECOY.outlineWidth * 2; g.strokeStyle = 'rgba(247,174,36,.75)'; g.stroke(); g.shadowBlur = 0;
      g.lineWidth = DECOY.outlineWidth * 0.9; g.strokeStyle = GOLD[3]; g.stroke(); g.lineWidth = 1.6; g.strokeStyle = GOLD[4]; g.stroke();
    }
    out[PIC.OUTLINE] = tex(g ? c : null);
  }
  painted = out;
  return out;
}

// ───────────────────────────────────────────── a pooled sprite stage ──────────────────────────────────────────────
class Run {
  private readonly list: Sprite[] = [];
  private at = 0;
  private shown = 0;
  constructor(private readonly box: Container, private readonly tex: Texture) {}
  private grow(): Sprite {
    const s = new Sprite(this.tex);
    s.anchor.set(0.5);
    s.visible = false;
    s.blendMode = 'add';
    this.box.addChild(s);
    this.list.push(s);
    return s;
  }
  next(): Sprite {
    const s = this.list[this.at] ?? this.grow();
    this.at += 1;
    s.visible = true;
    return s;
  }
  end(): void {
    for (let i = this.at; i < this.shown; i++) this.list[i]!.visible = false;
    this.shown = this.at;
    this.at = 0;
  }
  reserve(n: number): void { while (this.list.length < n) this.grow(); }
  get size(): number { return this.list.length; }
}

/** Where a play's sprites go: picture `pic`, `w` x `h` concept px at (x, y), turned `rot`. */
export interface FxSink { q(pic: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void }

class Stage implements FxSink {
  private readonly box = new Container();
  private readonly runs: Run[] = [];
  private off: (() => void) | null = null;
  constructor() {
    const t = textures();
    for (let p = 0; p < SIZE.length; p++) this.runs[p] = new Run(this.box, t[p]!);
    // Enough for a whole play up front, so a play never grows mid-flight: the cone's arc, its glows, two spark fans
    // and the flare's sparks, one pulse, one outline.
    this.runs[PIC.DASH]!.reserve(ARC_N);
    this.runs[PIC.GLOW]!.reserve(4);
    this.runs[PIC.SPARK]!.reserve(44);
    this.runs[PIC.RING]!.reserve(1);
    this.runs[PIC.OUTLINE]!.reserve(1);
  }
  /** One sprite: `w` x `h` concept px at (x, y), turned `rot`. */
  q(pic: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0) return;
    const run = this.runs[pic];
    if (!run) return;
    const [tw, th] = SIZE[pic]!;
    const s = run.next();
    s.position.set(x, y);
    s.scale.set(w / tw, h / th);
    s.rotation = rot;
    s.alpha = Math.min(1, alpha);
  }
  end(): void { for (const r of this.runs) r.end(); }
  mount(k: number): void { this.box.scale.set(k); this.off = pixiFx.mountLayer(this.box); }
  unmount(): void { this.off?.(); this.off = null; this.end(); this.end(); }
  destroy(): void { this.box.destroy({ children: true }); }
  get sprites(): number { return this.runs.reduce((n, r) => n + r.size, 0); }
}

const POOL_MAX = 3;
const pool: Stage[] = [];
const live = new Set<() => void>();
export const chargeDecoyLive = (): number => live.size;

// ───────────────────────────────────────────── the Charge picture, a fold of time ──────────────────────────────────
/** How many soft bands lay the cone's arc. */
const ARC_N = 14;
/** Where the card sits at a frame of its lunge: its rim centre, its scale and turn, concept px. */
export interface CardPose { x: number; y: number; s: number; rot: number }
/** One Charge swing, measured once: `a` is the attack's direction (rad, screen), `hp` the Health badge's offset from
 *  the rim centre (concept px, at rest), `rel`/`tc` the lunge's release and contact (ms on its clock). */
export interface ChargeGeo { a: number; hp: { x: number; y: number } | null; rel: number; tc: number; hitBack: boolean }

/** A point on the card's oval at angle `th` (card space), `rx`/`ry` x the rim, turned with the card. */
function onOval(p: CardPose, th: number, kx: number, ky: number): [number, number] {
  const ex = Math.cos(th) * RIM.rx * kx * p.s, ey = Math.sin(th) * RIM.ry * ky * p.s;
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [p.x + ex * c - ey * s, p.y + ex * s + ey * c];
}

/** Sparks that fly out from (x, y) along `dir` within `cone`, `b` ms after they left (the concept's `sparks`). */
function sparks(st: FxSink, b: number, x: number, y: number, n: number, sd: number, dir: number, cone: number, sp: number, life: number, size = 1): void {
  if (b < 0) return;
  const drag = 0.0065;
  for (let k = 0; k < n; k++) {
    const L = life * (0.4 + 0.75 * R(k, sd)), p = b / L;
    if (p >= 1) continue;
    const a = dir + (R(k, sd + 1) + R(k, sd + 6) - 1) * cone;
    const s = sp * (0.25 + 0.95 * R(k, sd + 2));
    const f = (1 - Math.exp(-b * drag)) / drag / 1000;
    const z = size * (2 + 2.6 * R(k, sd + 3)) * (1 - p * 0.55);
    const v = s * Math.exp(-b * drag);
    st.q(PIC.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 2 + v * 0.034 + 6, z * 1.4, a, sst(1, 0.55, p));
  }
}

/** Every sprite of a Charge swing at `t` ms on its lunge's clock, the card at `p`. Pure apart from the stage. */
export function drawCharge(st: FxSink, t: number, p: CardPose, g: ChargeGeo): void {
  const { rel, tc } = g;
  const k = chargeCone(t, rel, tc), fl = chargeFlare(t, rel, tc);
  const dirX = Math.cos(g.a), dirY = Math.sin(g.a);
  // The cone: a band of light along the leading stretch of the oval, a soft glow in front of it.
  if (k > 0.01) {
    const local = g.a - p.rot;
    const w = CHARGE.width * (0.7 + 0.3 * k) + 12 * fl;
    for (let i = 0; i < ARC_N; i++) {
      const u = (i + 0.5) / ARC_N;
      const th = local - CHARGE.span + 2 * CHARGE.span * u;
      const [x, y] = onOval(p, th, 1.12, 1.1);
      const [x2, y2] = onOval(p, th + 0.02, 1.12, 1.1);
      const taper = Math.pow(Math.sin(Math.PI * u), 0.6);
      const len = ((2 * CHARGE.span * RIM.ry * 1.1 * p.s) / ARC_N) * 1.9;
      st.q(PIC.DASH, x, y, len, w * taper, Math.atan2(y2 - y, x2 - x), k * taper * (0.85 + 0.15 * fl));
    }
    const gx = p.x + dirX * RIM.rx * 1.05 * p.s, gy = p.y + dirY * RIM.ry * 1.05 * p.s;
    const gr = CHARGE.glow * (0.7 + 0.3 * k) + 70 * fl;
    st.q(PIC.GLOW, gx, gy, gr, gr, 0, k * (0.5 + 0.4 * fl));
  }
  // The release: a gold pulse pushes out from the card, a burst of light and sparks off the leading edge.
  const b = t - rel;
  if (b >= 0 && b <= CHARGE.flareMs) {
    if (b <= 320) {
      const u = 1 - (1 - b / 320) ** 3, sc = 0.9 + (1.9 - 0.9) * u;
      st.q(PIC.RING, p.x, p.y, 200 * sc * p.s, 240 * sc * p.s, p.rot, 1 - sst(0.35, 1, b / 320));
    }
    const ex = p.x + dirX * RIM.rx * p.s, ey = p.y + dirY * RIM.ry * p.s;
    const r = 260 * Math.exp(-b * 0.007);
    st.q(PIC.GLOW, ex, ey, r, r, 0, Math.exp(-b * 0.012));
    sparks(st, b, ex, ey, 18, 7, g.a, 1.2, 900, 240);
  }
  // Contact: the hit back meets the cone and half of it sparks off to both sides.
  const d = t - tc - CHARGE.deflectAt;
  if (g.hitBack && d >= 0 && d <= CHARGE.deflectMs) {
    const bx = p.x + dirX * RIM.rx * 1.1 * p.s, by = p.y + dirY * RIM.ry * 1.08 * p.s;
    for (const side of [1, -1]) sparks(st, d, bx, by, 12, side > 0 ? 3 : 4, g.a + Math.PI + side * 1.3, 0.4, 1100, 260, 1.1);
    const r = 120 * Math.exp(-d * 0.008);
    st.q(PIC.GLOW, bx, by, r, r, 0, 0.8 * Math.exp(-d * 0.014));
    // …and the half that lands: a small ring off the Health badge.
    if (g.hp && d <= 220) {
      const u = 1 - (1 - d / 220) ** 3, sc = 14 + (110 - 14) * u;
      st.q(PIC.GLOW, p.x + g.hp.x * p.s, p.y + g.hp.y * p.s, sc, sc, 0, 0.5 * (1 - sst(0.4, 1, d / 220)));
    }
  }
}

// ───────────────────────────────────────────── measuring, once ────────────────────────────────────────────────────
function frameRect(el: Element | null): { cx: number; cy: number; w: number } | null {
  const f = el?.querySelector?.('.cinner')?.getBoundingClientRect();
  if (f && f.width > 0) return { cx: f.left + f.width / 2, cy: f.top + f.height / 2, w: f.width };
  const b = el?.querySelector?.('.card')?.getBoundingClientRect();
  return b && b.width > 0 ? { cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: b.width * 1.2347 } : null;
}
const cardOf = (el: Element): HTMLElement | null =>
  el.classList?.contains('card') ? (el as HTMLElement) : ((el.querySelector?.('.card') as HTMLElement | null) ?? null);

type Timeline = ReturnType<typeof gsap.timeline>;

/**
 * CHARGE: play the flare on `attacker`'s lunge `tl` (its marks from `playLunge`'s `onTimeline`). Adds the card's squash to
 * the timeline (so it is speed-scaled, seekable and killed with the swing) and draws the cone on the FX clock, reading the
 * lunge's own time and GSAP values every frame. `dx`/`dy`: the attack's direction (any length). `hitBack`: the defender
 * hits back this swing (its Attack shows above 0), so the deflect plays. Returns false when nothing could be drawn.
 */
export function playChargeFlare(o: { attacker: Element; tl: Timeline; releaseS: number; contactS: number; dx: number; dy: number; hitBack: boolean; speed?: number }): boolean {
  const speed = o.speed ?? 1;
  const rel = o.releaseS * 1000, tc = o.contactS * 1000;
  // The sounds, on the lunge's clock (speed-scaled and killed with the swing, like its smack).
  for (const c of chargeCues(rel, tc, o.hitBack)) o.tl.call(() => playChargeClip(c.clip), undefined, Math.max(0, c.at / 1000));
  if (typeof document === 'undefined' || pixiFx.renderer === null || speed > CHARGE_DECOY_MAX_SPEED || prefersReducedMotion()) return false;
  const f = frameRect(o.attacker);
  if (!f) return false;
  const k = f.w / CARD_W;
  // The card's squash (`chargeSquash`'s timing as two one-shot tweens on the lunge, so it is speed-scaled and seekable;
  // transform only). Squashed along the attack.
  const card = cardOf(o.attacker);
  if (card) {
    const vert = Math.abs(o.dy) > Math.abs(o.dx);
    const q = CHARGE.squash;
    o.tl.to(card, { scaleX: 1 + (vert ? 0.6 : -1) * q, scaleY: 1 - (vert ? 1 : -0.6) * q, transformOrigin: '50% 50%', duration: CHARGE.squashLead / 1000, ease: 'power3.in' }, Math.max(0, (rel - CHARGE.squashLead) / 1000));
    o.tl.to(card, { scaleX: 1, scaleY: 1, duration: CHARGE.squashBack / 1000, ease: 'power3.out' }, Math.max(0, rel / 1000));
  }
  // The rim centre at REST: the measured frame less the lunge's live offset (the trail's method, `channels/lunge.ts`).
  const gx0 = Number(gsap.getProperty(o.attacker, 'x')) || 0, gy0 = Number(gsap.getProperty(o.attacker, 'y')) || 0;
  const s0 = Number(gsap.getProperty(o.attacker, 'scaleX')) || 1;
  const cx0 = f.cx - toScreen(gx0), cy0 = f.cy - toScreen(gy0);
  const hpEl = o.attacker.querySelector?.('.badge.hp')?.getBoundingClientRect();
  const hp = hpEl && hpEl.width > 0 ? { x: (hpEl.left + hpEl.width / 2 - f.cx) / k / s0, y: (hpEl.top + hpEl.height / 2 - f.cy) / k / s0 - RIM.dy } : null;
  const geo: ChargeGeo = { a: Math.atan2(o.dy, o.dx), hp, rel, tc, hitBack: o.hitBack };
  const end = chargeEnd(tc);
  const stage = pool.pop() ?? new Stage();
  stage.mount(k);
  const pose: CardPose = { x: 0, y: 0, s: 1, rot: 0 };
  let done = false, seen = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    // A swing killed mid-squash (a reset, a Skip) never springs back: let the card go.
    if (card) { gsap.killTweensOf(card, 'scaleX,scaleY'); gsap.set(card, { clearProps: 'transform,transformOrigin' }); }
    stage.unmount();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater(() => {
    if (done) return;
    const running = o.tl.isActive() || o.tl.paused();
    if (running) seen = true;
    const t = o.tl.time() * 1000;
    // The flare is over, or its swing ended or was killed (a reset, a death mid-swing).
    if (t >= end || (seen && !running)) { finish(); return; }
    pose.x = (cx0 + toScreen(Number(gsap.getProperty(o.attacker, 'x')) || 0)) / k;
    pose.y = (cy0 + toScreen(Number(gsap.getProperty(o.attacker, 'y')) || 0)) / k + RIM.dy;
    pose.s = Number(gsap.getProperty(o.attacker, 'scaleX')) || 1;
    pose.rot = ((Number(gsap.getProperty(o.attacker, 'rotation')) || 0) * Math.PI) / 180;
    drawCharge(stage, t, pose, geo);
    stage.end();
  });
  // A hidden tab stops the frame clock; a parked swing can hold a while, so the wall is generous.
  const wall = setTimeout(finish, end / Math.max(0.1, speed) + 4000);
  live.add(finish);
  return true;
}

/** DECOY: the Decoy's outline warms once and fades (`DECOY.outlineMs` at 1x). Measured once; false if not drawn. */
export function playDecoyOutline(decoy: Element | null, speed = 1): boolean {
  playDecoyClip();
  if (!decoy || typeof document === 'undefined' || pixiFx.renderer === null || speed > CHARGE_DECOY_MAX_SPEED) return false;
  const f = frameRect(decoy);
  if (!f) return false;
  const k = f.w / CARD_W;
  const x = f.cx / k, y = f.cy / k + RIM.dy;
  const stage = pool.pop() ?? new Stage();
  stage.mount(k);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale());
  const quiet = prefersReducedMotion();
  let t = 0, done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    stage.unmount();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    t += dtMs * rate;
    if (t >= DECOY.outlineMs) { finish(); return; }
    // The outline lies on the card's rim: 200 x 240 is the painted oval's box at 1 concept px a px.
    stage.q(PIC.OUTLINE, x, y, 200, 240, 0, decoyOutline(t) * (quiet ? 0.6 : 1));
    stage.end();
  });
  const wall = setTimeout(finish, DECOY.outlineMs / Math.max(0.1, speed) + 800);
  live.add(finish);
  return true;
}

// ───────────────────────────────────────────── sound ──────────────────────────────────────────────────────────────
function playChargeClip(c: ChargeClip): void { sfx.chargeFlare(c); }
function playDecoyClip(): void { sfx.decoyWarm(); }

// ───────────────────────────────────────────── boot and teardown ──────────────────────────────────────────────────
/** End every play now. */
export function clearChargeDecoyFx(): void {
  for (const end of [...live]) end();
  live.clear();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): paint the textures and build one stage, decode the sounds, upload the textures
 *  once a renderer is up, so the first Charge or Decoy swing compiles nothing. */
export function warmChargeDecoyFx(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmClips(sfx.chargeDecoyClips());
  setTimeout(() => {
    textures();
    setTimeout(() => {
      if (pool.length === 0) pool.push(new Stage());
      pixiFx.onRendererReady((renderer, slot) => {
        if (slot !== 'over') return;
        setTimeout(() => {
          const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
          for (const t of painted ?? []) { try { system?.initSource?.(t.source); } catch { /* the first play uploads it */ } }
        }, 0);
      });
    }, 0);
  }, 0);
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearChargeDecoyFx); });
}

// DEV / perf bench: how many plays are live, and the pooled sprite count. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  const w = window as unknown as { __cdLive?: () => number; __cdSprites?: () => number };
  w.__cdLive = chargeDecoyLive;
  w.__cdSprites = () => pool.reduce((n, s) => n + s.sprites, 0);
}
