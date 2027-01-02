import gsap from 'gsap';
import { reportFxFault } from '../pixiAppSafety';
import { stageFit, stageHost, xToStage, yToStage } from '../stage';
import { AimGL } from './gl';
import { LOOKS, eyeOf, type AimLook, type LookSpec } from './looks';
import { HEAD_LEN, TAU, buildPath, clamp, firing, mix, outline, rnd, seatTip, smooth, type Pt } from './shape';

/** The widest the drawing buffer gets, px. Sharper than this cannot be seen on light this soft, and a 4K screen would pay four times over. */
const MAX_W = 2560;
/** A layout px per world unit never passes this: the board art stops growing at 1440p (styles.css `--gh`). */
const MAX_SCALE = 1440 / 1080;
/** Seconds a cancelled aim takes to come apart. */
const LET_GO = 0.16;
/** The ring's home ellipse on a board card, world units (a 1080p card). */
const RING_RX = 74, RING_RY = 92;

interface Aim { look: AimLook; A: Pt; B: Pt; gather: number; lag: Pt; vel: Pt; /** Seconds it takes to grow out to the pointer (0: it is there at once), and how long it has been growing. */ reach: number; age: number }
interface Ring { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; k: number; age: number; box: { x: number; y: number; w: number; h: number } | null; measured: number }
interface Shot { aim: Aim; hit: Pt; t: number }
interface Hit { look: AimLook; at: Pt; t: number }

/**
 * THE TARGETING POINTERS, LIVE. One per page, made behind the boot splash. It sleeps (no ticker, canvas out of the page)
 * unless something is being aimed, is flying at its target, or is fading. Every coordinate comes in as SCREEN px and is
 * turned into the stage's own (stage.ts), then into world units from the middle of the stage.
 */
export class AimEngine {
  private readonly gl: AimGL;
  private aim: Aim | null = null; private leaving: Aim | null = null; private shot: Shot | null = null; private hit: Hit | null = null;
  private ring: Ring | null = null;
  private t = 0; private awake = false; private last = 0; private lw = 1920; private lh = 1080; private k = 1;
  /** Broken for good (a fault, a lost context): the caller goes back to the plain line. */
  dead = false;

  constructor(allowSlow: boolean) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hardaim'; canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', () => this.kill());
    this.gl = new AimGL(canvas, allowSlow);
  }
  linked(): boolean { return this.gl.linked(); }
  /** Finish the shaders and draw once unseen, so the first aim costs nothing extra. */
  warm(): void {
    this.gl.check(); this.fit();
    const a: Aim = { look: 'spell', A: { x: -200, y: 200 }, B: { x: 100, y: 0 }, gather: 1, lag: { x: 100, y: 0 }, vel: { x: 0, y: 0 }, reach: 0, age: 0 };
    this.draw(a, 1, null);
  }
  private fit(): void {
    const f = stageFit(); this.lw = f.lw; this.lh = f.lh; this.k = Math.min(this.lw / 1920, this.lh / 1080, MAX_SCALE);
    const px = this.lw * f.s * (window.devicePixelRatio || 1), w = Math.round(Math.min(px, MAX_W));
    this.gl.size(w, Math.round((w * this.lh) / this.lw), this.lw / 2 / this.k, this.lh / 2 / this.k);
  }
  private world(p: Pt): Pt { return { x: (xToStage(p.x) - this.lw / 2) / this.k, y: (yToStage(p.y) - this.lh / 2) / this.k }; }

  /** `reach`: ms a new aim takes to grow out to the pointer. */
  set(from: Pt, to: Pt, look: AimLook, reach = 0): void {
    if (!this.awake) this.fit();
    const A = this.world(from), B = this.world(to), a = this.aim;
    if (a && a.look === look) { a.A = A; a.B = B; } else this.aim = { look, A, B, gather: 0, lag: { ...B }, vel: { x: 0, y: 0 }, reach: reach / 1000, age: 0 };
    this.wake();
  }
  /** The aim ended with nothing played: it comes apart where it is. */
  clear(): void { if (this.aim) { this.leaving = this.aim; this.aim = null; } }
  /** It was played on a target. The tip stays where the player clicked (`set`'s last point); only the hit comes from the
   *  target's middle (owner 2027-01-01: "I don't like how when you click on it, it snaps to the target"). */
  fire(center: Pt): void { if (!this.aim) return; this.shot = { aim: this.aim, hit: this.world(center), t: 0 }; this.aim = null; this.wake(); }

  attachRing(canvas: HTMLCanvasElement): () => void {
    const ctx = canvas.getContext('2d'); if (!ctx) return () => {};
    const r: Ring = { canvas, ctx, k: 0, age: 0, box: null, measured: -1 }; this.ring = r; this.wake();
    return () => { if (this.ring === r) this.ring = null; };
  }
  /** Where the ring's canvas is. The targeted card lifts a few px as it lights, so it is read again twice while that settles, never per frame. */
  private seat(r: Ring): void {
    const due = r.age < 0.1 ? 0 : r.age < 0.35 ? 1 : 2; if (due === r.measured) return; r.measured = due;
    const b = r.canvas.getBoundingClientRect(); if (!b.width) { r.box = null; return; }
    const p = this.world({ x: b.left, y: b.top }), q = this.world({ x: b.right, y: b.bottom });
    r.box = { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
    const n = (this.gl.canvas.width / 2 / this.gl.half.x), w = Math.round(r.box.w * n), h = Math.round(r.box.h * n);
    if (r.canvas.width !== w) r.canvas.width = w; if (r.canvas.height !== h) r.canvas.height = h;
  }

  /** Call this LAST: a gsap clock that has dozed off runs a new listener inside `add`, and a frame with nothing to draw goes back to sleep. */
  private wake(): void {
    if (this.awake || this.dead) return;
    this.awake = true; this.last = performance.now(); this.fit();
    stageHost().appendChild(this.gl.canvas); gsap.ticker.add(this.tick);
  }
  private sleep(): void { this.awake = false; gsap.ticker.remove(this.tick); this.gl.canvas.remove(); }
  private kill(): void { this.dead = true; this.aim = this.leaving = this.shot = this.hit = null; if (this.awake) this.sleep(); }
  destroy(): void { this.kill(); this.gl.destroy(); }

  private readonly tick = (): void => {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    try { this.frame(dt); } catch (e) { reportFxFault('fx:hard-aim', e); this.kill(); }
  };
  private frame(dt: number): void {
    this.t += dt;
    const f = stageFit(); if (f.lw !== this.lw || f.lh !== this.lh) this.fit();
    const a = this.aim;
    if (a) { a.gather = Math.min(1, a.gather + dt / LOOKS[a.look].form); a.age += dt; follow(a, dt); }
    if (this.leaving) { this.leaving.gather -= dt / LET_GO; if (this.leaving.gather <= 0) this.leaving = null; }
    const s = this.shot;
    if (s) { s.t += dt; const v = LOOKS[s.aim.look]; if (s.t >= v.ftime) { this.hit = { look: s.aim.look, at: s.hit, t: 0 }; this.shot = null; } }
    else if (this.hit) { this.hit.t += dt; if (this.hit.t >= LOOKS[this.hit.look].fafter) this.hit = null; }
    const shown = this.shot?.aim ?? a ?? this.leaving;
    if (this.ring) { const r = this.ring, v = LOOKS[shown?.look ?? this.hit?.look ?? 'spell']; r.age += dt; r.k += ((shown ? 1 : 0) - r.k) * (1 - Math.exp((-dt * 2.3) / v.markin)); }
    if (!shown && !this.hit) { if (this.ring) this.blank(this.ring); this.sleep(); return; }
    const p = this.shot ? this.shot.t / LOOKS[this.shot.aim.look].ftime : null;
    if (!shown && this.ring) this.blank(this.ring);
    this.draw(shown, this.t, p);
  }

  /** Put the whole pointer's shapes in the renderer's hands. */
  private build(a: Aim, p: number | null): { v: LookSpec; shot: number } {
    const out = a.reach && p === null ? 1 - Math.pow(1 - clamp(a.age / a.reach), 2.2) : 1, at = { x: mix(a.A.x, a.B.x, out), y: mix(a.A.y, a.B.y, out) };
    const v = LOOKS[a.look], eye = eyeOf(v), B = seatTip(at, eye), A = a.A, gl = this.gl, t = this.t;
    // Too short to be an arrow yet: it swells out of the point it starts from.
    const near = out < 1 ? smooth(30, 110, Math.hypot(at.x - A.x, at.y - A.y)) : 1;
    const e = 1 - Math.pow(1 - clamp(a.gather), 2), gather = mix(0.1, 1, e) * near, vis = Math.min(1, e * 2) * near, len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const go = p === null ? { tail: 0, shot: -999, thin: 1, head: 1 } : firing(v, p, len);
    const z = v.size * v.head * mix(0.5, 1, e) * mix(0.4, 1, near) * go.head;
    const { arc, path } = buildPath(A, B, v, { x: (a.lag.x - a.B.x) * 0.75 * v.whip, y: (a.lag.y - a.B.y) * 0.75 * v.whip }, HEAD_LEN[v.tip] * z * 0.9);
    const L = path.len, sol = (s: number): number => gather * (go.tail > 0 ? smooth(go.tail - 0.02, go.tail + 0.1, s / L) : 1);
    if (go.tail < 0.98) {
      gl.addSheet(path, outline(v, L, z, go.thin), 12 * v.depth * v.size, (s) => sol(s) * smooth(0, 30, s));
      if (v.tip === 'point') gl.addRing(B, 62 * z, 5 * v.ringw * z, 11 * v.depth, sol(L));
      const lay = (ox: number, oy: number) => (i: number, o: [number, number, number]): void => { const q = Math.round((i / 40) * 200) * 12, h = arc.f[q + 2]!; o[0] = arc.f[q]! + h * ox; o[1] = arc.f[q + 1]! + h * oy; o[2] = 0; };
      gl.band(gl.under, 41, lay(0.16, 0.3), (u) => (24 + 26 * Math.sin(Math.PI * u)) * v.size, v.shadow * vis, 0, 4);
      gl.band(gl.under, 41, lay(0.05, 0.1), (u) => (44 + 30 * Math.sin(Math.PI * u)) * v.size, 0.22 * v.glow * vis * gather, 0.3, 2);
      gl.dab(gl.soft, A.x, A.y, 0, 60, 60, 0.22 * v.glow * vis * (1 - go.tail), 0.35);
    }
    // Low mist rolling out of whatever the line forms from.
    const mist = v.srcamt * vis * (1 - go.tail) * smooth(0, 0.5, gather);
    for (let j = 0; j < 11; j++) {
      const q = t / 3.2 + j / 11 + rnd(j, 51) * 0.4, n = q % 1, s = j + Math.floor(q) * 7.3, ang = rnd(s, 52) * TAU, d = (14 + 84 * Math.pow(n, 0.7)) * v.srcsize, r = (44 + 52 * n) * v.srcsize;
      gl.dab(j % 3 ? gl.under : gl.soft, A.x + Math.cos(ang) * d * 1.25, A.y + Math.sin(ang) * d * 0.6, 6 + 20 * n, r, r * 0.8, smooth(0, 0.22, n) * (1 - smooth(0.45, 1, n)) * 0.62 * mist, 0.3, 6, 0.42, s);
    }
    return { v, shot: go.shot };
  }
  private draw(a: Aim | null, t: number, p: number | null): void {
    const h = this.hit, v0 = LOOKS[a?.look ?? h?.look ?? 'spell'], gl = this.gl, box = a && this.mark(a); gl.begin(eyeOf(v0));
    const b = a ? this.build(a, p) : { v: v0, shot: -999 };
    if (h) { const v = LOOKS[h.look], q = h.t / v.fafter, f = 1 - q, n = v.fsize, { x, y } = h.at;
      gl.dab(gl.soft, x, y, 30, (70 + 150 * (1 - f * f)) * n, (70 + 150 * (1 - f * f)) * n, f * f * 0.6, 0.5);
      gl.dab(gl.soft, x, y, 4, (150 + 120 * q) * n, (180 + 120 * q) * n, f, 0.65, 3, 0.25 + 0.6 * (1 - f * f * f)); }
    gl.load();
    if (box) { gl.endMark(b.v, t, b.shot, { x0: box.x, y0: box.y, x1: box.x + box.w, y1: box.y + box.h }); this.copy(this.ring!, box); }
    gl.end(b.v, t, b.shot);
  }
  /** Two thin rings on the targeted minion. They go on the card's own canvas, so they sit under its badges. Where they are, or null for none. */
  private mark(a: Aim): Ring['box'] {
    const r = this.ring, gl = this.gl; gl.mark.n = 0; if (!r) return null;
    if (r.k < 0.01) { this.blank(r); return null; }
    this.seat(r); const b = r.box; if (!b) return null;
    const v = LOOKS[a.look], q = smooth(0, 1, r.k), far = mix(1.35, 1, q), al = q * v.markglow, T = this.t * v.markspeed, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const rx = RING_RX * v.markfit, ry = RING_RY * v.markfit;
    for (let j = 0; j < 2; j++) { const a0 = T * (j ? -0.4 : 0.5), out = rx * (far - 1) + (j ? 10 : 4);
      gl.band(gl.mark, 61, (i, o) => { const g = a0 + (i / 60) * TAU * 1.03; o[0] = cx + Math.cos(g) * (rx + out); o[1] = cy + Math.sin(g) * (ry + out); o[2] = 0; }, () => (j ? 9 : 17) * v.size, al * (j ? 0.7 : 1.2), 0.36, 5, 520, j); }
    return b;
  }
  private blank(r: Ring): void { r.ctx.clearRect(0, 0, r.canvas.width, r.canvas.height); }
  private copy(r: Ring, b: { x: number; y: number; w: number; h: number }): void {
    const cv = this.gl.canvas, n = cv.width / 2 / this.gl.half.x; r.ctx.globalCompositeOperation = 'copy';
    r.ctx.drawImage(cv, (b.x + this.gl.half.x) * n, (b.y + this.gl.half.y) * n, b.w * n, b.h * n, 0, 0, r.canvas.width, r.canvas.height);
  }
}
/** The slack the line carries when the pointer whips: a stiff spring, settled within a few frames. */
function follow(a: Aim, dt: number): void {
  const h = dt / 4;
  for (let i = 0; i < 4; i++) { a.vel.x += ((a.B.x - a.lag.x) * 130 - a.vel.x * 13) * h; a.vel.y += ((a.B.y - a.lag.y) * 130 - a.vel.y * 13) * h; a.lag.x += a.vel.x * h; a.lag.y += a.vel.y * h; }
}
