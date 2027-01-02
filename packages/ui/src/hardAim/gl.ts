import { FRAMES, MAX_ROWS, TILT, clamp, project, type Path, type Pt, type Row } from './shape';
import { loseContextSoon } from '../locationReveal/glRelease';
import type { LookSpec } from './looks';
import { BLUR_F, OUT_F, QUAD_V, SHEET_F, SHEET_V, SOFT_F, SOFT_V } from './shaders';

interface Prog { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }
interface Target { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number; dirty: Box | null }
/** A pixel box on the drawing buffer, GL's way up. */
interface Box { x: number; y: number; w: number; h: number }

const COLS = 11, LAYERS = 6, RING_LAYERS = 8;
const SHEET_FLOATS = 14, SOFT_FLOATS = 10;
const SHEET_MAX = MAX_ROWS * COLS * SHEET_FLOATS;
const SOFT_MAX = 1200 * 6 * SOFT_FLOATS;
/** How far past its shapes the soft glow reaches, drawing-buffer px. */
const GLOW_PAD = 100;
/** An eye so far off that nothing pops: the minion's ring lies flat on its card. */
export const FLAT = 1e6;

class Mesh {
  readonly va: WebGLVertexArrayObject; readonly b: WebGLBuffer; readonly d: Float32Array; n = 0;
  constructor(private readonly gl: WebGL2RenderingContext, readonly floats: number, max: number, attrs: readonly (readonly [number, number])[]) {
    this.va = gl.createVertexArray()!; this.b = gl.createBuffer()!; this.d = new Float32Array(max);
    gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    attrs.forEach(([size, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, floats * 4, at * 4); });
  }
  send(): void { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * this.floats); }
}
const SHEET_ATTR = [[3, 0], [3, 3], [2, 6], [2, 8], [4, 10]] as const, SOFT_ATTR = [[3, 0], [3, 3], [2, 6], [2, 8]] as const;
const CORNERS = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1] as const;

/**
 * The pointer's renderer: one see-through WebGL 2 canvas over the game. It only ever clears, draws and blurs the box the
 * pointer covers (`box`), never the whole window. Throws when the machine cannot run it; the caller keeps the plain line.
 */
export class AimGL {
  readonly gl: WebGL2RenderingContext;
  private readonly pS: Prog; private readonly pP: Prog; private readonly pB: Prog; private readonly pO: Prog;
  private readonly sheet: Mesh; private readonly ring: Mesh; readonly under: Mesh; readonly soft: Mesh;
  /** The rings on a targeted minion: their own pieces, so one frame's line is built once and used for both pictures. */
  readonly mark: Mesh;
  private readonly idx: WebGLBuffer; private idxRows = 0; private readonly ringIdx: WebGLBuffer; private idxN = 0; private thick = 0;
  private readonly quad: WebGLVertexArrayObject;
  private ms: WebGLFramebuffer | null = null; private rb: WebGLRenderbuffer | null = null; private msDirty: Box | null = null;
  private scene: Target | null = null; private blur: Target[] = [];
  private w = 0; private h = 0;
  private readonly all: WebGLProgram[] = [];
  private readonly par: { COMPLETION_STATUS_KHR: number } | null;
  private readonly ramps = new Map<LookSpec, Float32Array>();
  /** World half-size of the window, and the eye distance. */
  private hx = 960; private hy = 540; private eye = 1500;
  get half(): { x: number; y: number } { return { x: this.hx, y: this.hy }; }
  private x0 = 1e9; private y0 = 1e9; private x1 = -1e9; private y1 = -1e9;

  constructor(readonly canvas: HTMLCanvasElement, allowSlow = false) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !allowSlow });
    if (!gl) throw new Error('no WebGL 2');
    this.gl = gl;
    this.par = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    this.pS = this.program(SHEET_V, SHEET_F); this.pP = this.program(SOFT_V, SOFT_F); this.pB = this.program(QUAD_V, BLUR_F); this.pO = this.program(QUAD_V, OUT_F);
    this.sheet = new Mesh(gl, SHEET_FLOATS, SHEET_MAX, SHEET_ATTR); this.idx = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx);
    this.ring = new Mesh(gl, SHEET_FLOATS, RING_LAYERS * 4 * SHEET_FLOATS, SHEET_ATTR); this.ringIdx = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ringIdx);
    const r: number[] = []; for (let l = 0; l < RING_LAYERS; l++) r.push(l * 4, l * 4 + 1, l * 4 + 2, l * 4 + 2, l * 4 + 1, l * 4 + 3);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(r), gl.STATIC_DRAW);
    this.under = new Mesh(gl, SOFT_FLOATS, SOFT_MAX, SOFT_ATTR); this.soft = new Mesh(gl, SOFT_FLOATS, SOFT_MAX, SOFT_ATTR); this.mark = new Mesh(gl, SOFT_FLOATS, 720 * SOFT_FLOATS, SOFT_ATTR);
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  /** Compile and link without waiting: `linked` says when they are done (R-PERF-FX-LINK-01). */
  private program(v: string, f: string): Prog {
    const { gl } = this, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
    gl.linkProgram(p); this.all.push(p);
    const u = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { let l = u.get(n); if (l === undefined) { l = gl.getUniformLocation(p, n); u.set(n, l); } return l; } };
  }
  linked(): boolean { return !this.par || this.all.every((p) => this.gl.getProgramParameter(p, this.par!.COMPLETION_STATUS_KHR) as boolean); }
  /** Throws if any shader failed. Only call once `linked()`: before that it waits. */
  check(): void { for (const p of this.all) if (!this.gl.getProgramParameter(p, this.gl.LINK_STATUS)) throw new Error(`aim shader: ${this.gl.getProgramInfoLog(p) ?? ''}`); }

  private target(w: number, h: number): Target {
    const { gl } = this, t = gl.createTexture()!, f = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h, dirty: null };
  }
  /** `w` x `h` drawing-buffer px over a window of `hx` x `hy` world units either side of its middle. */
  size(w: number, h: number, hx: number, hy: number): void {
    this.hx = hx; this.hy = hy;
    if (this.w === w && this.h === h) return;
    const { gl } = this;
    for (const x of [this.scene, ...this.blur]) if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
    gl.deleteFramebuffer(this.ms); gl.deleteRenderbuffer(this.rb);
    this.w = this.canvas.width = w; this.h = this.canvas.height = h;
    this.ms = gl.createFramebuffer(); this.rb = gl.createRenderbuffer(); this.msDirty = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number), gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const part = (k: number): Target => this.target(Math.max(2, Math.floor(w / k)), Math.max(2, Math.floor(h / k)));
    this.scene = this.target(w, h); this.blur = [part(4), part(4), part(12), part(12)];
  }

  /** Start the line's shapes. `mark` is not among them: fill it first (its points would stretch the line's box). */
  begin(eye: number): void { this.eye = eye; this.sheet.n = this.ring.n = this.under.n = this.soft.n = 0; this.x0 = this.y0 = 1e9; this.x1 = this.y1 = -1e9; }
  private see(x: number, y: number, z: number): void {
    const p = project(x, y, z, this.eye);
    if (p.x < this.x0) this.x0 = p.x; if (p.x > this.x1) this.x1 = p.x; if (p.y < this.y0) this.y0 = p.y; if (p.y > this.y1) this.y1 = p.y;
  }

  /** The line and its head: the top one of its six sheets (the vertex shader makes the rest). `sol(s)` is how formed the light is there. */
  addSheet(path: Path, rows: readonly Row[], thick: number, sol: (s: number) => number): void {
    const d = this.sheet.d, f = path.f, L = path.len; let o = 0;
    this.thick = thick;
    for (const r of rows) {
      const m = Math.min(40, 14 / r.g), hx = Math.max(0, r.w) + m, form = sol(Math.min(L, r.s));
      for (let j = 0; j < COLS; j++) {
        const x = -hx + (2 * hx * j) / (COLS - 1), a = x / r.bend, sn = Math.sin(a), cs = Math.cos(a), R = r.bend;
        const X = sn * R, Z = cs * R - r.bend, s = r.s - r.sw * Math.abs(x), over = Math.max(0, s - L);
        const g = (clamp(s, 0, L) / L) * FRAMES, i = Math.min(FRAMES - 1, Math.floor(g)), t = g - i, p = i * 12, q = p + 12;
        const at = (c: number): number => f[p + c]! + (f[q + c]! - f[p + c]!) * t;
        const sx = at(6), sy = at(7), ux = at(9), uy = at(10), uz = at(11);
        const px = at(0) + at(3) * over + sx * X + ux * Z, py = at(1) + at(4) * over + sy * X + uy * Z, pz = at(2) + at(5) * over + uz * Z;
        d[o] = px; d[o + 1] = py; d[o + 2] = pz; d[o + 3] = sx * sn + ux * cs; d[o + 4] = sy * sn + uy * cs; d[o + 5] = uz * cs;
        d[o + 6] = x; d[o + 7] = 0; d[o + 8] = form; d[o + 9] = r.s; d[o + 10] = 0; d[o + 11] = r.w; d[o + 12] = r.g; d[o + 13] = 1; o += SHEET_FLOATS;
        if ((j === 0 || j === 5 || j === COLS - 1)) this.see(px, py, pz);
      }
    }
    this.sheet.n = o / SHEET_FLOATS;
    if (this.idxRows !== rows.length) this.index(rows.length);
  }
  private index(rows: number): void {
    const { gl } = this, out: number[] = [];
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < COLS - 1; j++) { const a = i * COLS + j; out.push(a, a + 1, a + COLS, a + COLS, a + 1, a + COLS + 1); }
    gl.bindVertexArray(this.sheet.va); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(out), gl.STATIC_DRAW);
    this.idxRows = rows; this.idxN = out.length;
  }
  /** A hoop of light lying around `c`, `r` wide, its band `w` thick. It is always drawn beneath the line. */
  addRing(c: Pt, r: number, w: number, thick: number, sol: number): void {
    const d = this.ring.d, m = r + 14; let o = 0;
    for (let l = 0; l < RING_LAYERS; l++) { const z = l / (RING_LAYERS - 1), h = 10 + (z - 1) * thick;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { const x = c.x + a * m, y = c.y + 10 * TILT + b * m; this.see(x, y, h); d.set([x, y, h, 0, 0, 1, a * m, b * m, sol, 1, 1, r, w, z], o); o += SHEET_FLOATS; } }
    this.ring.n = o / SHEET_FLOATS;
  }
  /** One soft piece. `kind` and `x` are the soft shader's. */
  dab(m: Mesh, x: number, y: number, z: number, rx: number, ry: number, al: number, heat: number, kind = 0, k = 0, seed = 0): void {
    if (al < 0.003 || (m.n + 6) * SOFT_FLOATS > m.d.length) return;
    let o = m.n * SOFT_FLOATS;
    for (let i = 0; i < 12; i += 2) { const a = CORNERS[i]!, b = CORNERS[i + 1]!; m.d.set([x + a * rx, y + b * ry, z, al, heat, seed, a, b, kind, k], o); o += SOFT_FLOATS; }
    this.see(x - rx, y - ry, z); this.see(x + rx, y + ry, z); m.n += 6;
  }
  /** A soft band along `n` points (`at` fills x, y, z), `half(u)` wide either side. */
  band(m: Mesh, n: number, at: (i: number, out: [number, number, number]) => void, half: (u: number) => number, al: number, heat: number, kind: number, k = 1, seed = 0): void {
    if (al < 0.003 || (m.n + (n - 1) * 6) * SOFT_FLOATS > m.d.length) return;
    const p: [number, number, number] = [0, 0, 0], a: [number, number, number] = [0, 0, 0], b: [number, number, number] = [0, 0, 0];
    let px = 0, py = 0, qx = 0, qy = 0, z0 = 0, u0 = 0, o = m.n * SOFT_FLOATS;
    for (let i = 0; i < n; i++) {
      at(Math.max(0, i - 1), a); at(Math.min(n - 1, i + 1), b); at(i, p);
      const dx = b[0] - a[0], dy = b[1] - a[1] - (b[2] - a[2]) * TILT, l = Math.hypot(dx, dy) || 1, u = i / (n - 1), w = half(u);
      const lx = p[0] - (dy / l) * w, ly = p[1] + (dx / l) * w, rx = p[0] + (dy / l) * w, ry = p[1] - (dx / l) * w, z = p[2];
      this.see(lx, ly, z); this.see(rx, ry, z);
      if (i) { m.d.set([px, py, z0, al, heat, seed, u0, 1, kind, k, qx, qy, z0, al, heat, seed, u0, -1, kind, k, lx, ly, z, al, heat, seed, u, 1, kind, k,
        lx, ly, z, al, heat, seed, u, 1, kind, k, qx, qy, z0, al, heat, seed, u0, -1, kind, k, rx, ry, z, al, heat, seed, u, -1, kind, k], o); o += 6 * SOFT_FLOATS; m.n += 6; }
      px = lx; py = ly; qx = rx; qy = ry; z0 = z; u0 = u;
    }
  }

  private pixels(x0: number, y0: number, x1: number, y1: number, pad: number): Box {
    const X = (v: number): number => ((v / this.hx) * 0.5 + 0.5) * this.w, Y = (v: number): number => (0.5 - (v / this.hy) * 0.5) * this.h;
    const ax = clamp(Math.floor(X(x0) - pad), 0, this.w), bx = clamp(Math.ceil(X(x1) + pad), 0, this.w), ay = clamp(Math.floor(Y(y1) - pad), 0, this.h), by = clamp(Math.ceil(Y(y0) + pad), 0, this.h);
    return { x: ax, y: ay, w: Math.max(0, bx - ax), h: Math.max(0, by - ay) };
  }
  private wipeTo(f: WebGLFramebuffer, was: Box | null): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (was) { gl.scissor(was.x, was.y, was.w, was.h); gl.clear(gl.COLOR_BUFFER_BIT); } }

  /** Hand the graphics card what was added. Once a frame, before `endMark` and `end`. */
  load(): void { for (const m of [this.sheet, this.ring, this.under, this.soft, this.mark]) if (m.n) m.send(); }
  private use(p: Prog, v: LookSpec, t: number, eye: number): void {
    const { gl } = this; let ramp = this.ramps.get(v);
    if (!ramp) { ramp = new Float32Array(v.pal.flatMap((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))); this.ramps.set(v, ramp); }
    gl.useProgram(p.p); gl.uniform1f(p.u('uD'), eye); gl.uniform2f(p.u('uHalf'), this.hx, this.hy); gl.uniform1f(p.u('uT'), t); gl.uniform3fv(p.u('uR[0]'), ramp);
  }
  private sheets(v: LookSpec, t: number, shot: number): void {
    const { gl } = this, s = this.pS; this.use(s, v, t, this.eye);
    for (const [n, x] of [['uFlow', v.flow], ['uFill', v.fill], ['uEdge', v.edge], ['uLine', v.line], ['uEtch', v.etch], ['uPulse', v.pulse], ['uShot', shot]] as const) gl.uniform1f(s.u(n), x);
  }
  /** The line. `wipe`: clear what is beneath it instead. */
  private line(wipe: boolean): void {
    if (!this.sheet.n) return;
    const { gl } = this, s = this.pS; gl.useProgram(s.p); gl.uniform1f(s.u('uWipe'), wipe ? 1 : 0); gl.uniform1f(s.u('uStack'), LAYERS); gl.uniform1f(s.u('uThick'), this.thick);
    gl.bindVertexArray(this.sheet.va); gl.drawElementsInstanced(gl.TRIANGLES, this.idxN, gl.UNSIGNED_SHORT, 0, LAYERS);
  }
  private puffs(m: Mesh, v: LookSpec, t: number, eye = this.eye): void { if (!m.n) return; this.use(this.pP, v, t, eye); this.gl.bindVertexArray(m.va); this.gl.drawArrays(this.gl.TRIANGLES, 0, m.n); }
  /** Get `box` ready to draw in. */
  private open(box: Box): void {
    const { gl } = this; gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
    this.wipeTo(this.ms!, this.msDirty); this.msDirty = box; gl.scissor(box.x, box.y, box.w, box.h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(0, 0, this.w, this.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  private wipeCanvas(): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, this.w, this.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  /** Draw what was added. */
  end(v: LookSpec, t: number, shot: number): void {
    const { gl } = this; if (!this.scene || !this.ms) return;
    const box = this.pixels(this.x0, this.y0, this.x1, this.y1, GLOW_PAD); this.wipeCanvas();
    if (!box.w || !box.h) { gl.disable(gl.SCISSOR_TEST); return; }
    this.open(box); this.sheets(v, t, shot);
    if (this.ring.n) {
      gl.uniform1f(this.pS.u('uWipe'), 0); gl.uniform1f(this.pS.u('uStack'), 0); gl.uniform1f(this.pS.u('uThick'), 0);
      gl.bindVertexArray(this.ring.va); gl.drawElements(gl.TRIANGLES, RING_LAYERS * 6, gl.UNSIGNED_SHORT, 0); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); this.line(true);
    }
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE); this.puffs(this.under, v, t); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.line(false); this.puffs(this.soft, v, t);
    this.finish(box, v.glow, false);
  }
  /**
   * Draw only `mark`, flat (no perspective), inside a window in world units: the picture for the minion ring's own canvas.
   * Then clear it beneath the line, so no ring line ever shows through the ribbon (R-AIM-POINTER-01).
   */
  endMark(v: LookSpec, t: number, shot: number, only: { x0: number; y0: number; x1: number; y1: number }): void {
    if (!this.scene || !this.ms) return;
    const { gl } = this, box = this.pixels(only.x0, only.y0, only.x1, only.y1, 0); this.wipeCanvas();
    if (!box.w || !box.h) { gl.disable(gl.SCISSOR_TEST); return; }
    this.open(box); this.puffs(this.mark, v, t, FLAT); this.finish(box, v.glow, false);
    if (this.sheet.n) { this.open(box); this.sheets(v, t, shot); this.line(true); this.finish(box, 0, true); }
  }
  /** Settle the drawing, bloom it, and put it on the canvas. `cut`: take it away from what is there. */
  private finish(box: Box, glow: number, cut: boolean): void {
    const { gl } = this, sc = this.scene!; gl.disable(gl.BLEND);
    this.wipeTo(sc.f, sc.dirty); sc.dirty = box; gl.scissor(box.x, box.y, box.w, box.h);
    // A multisample resolve ignores nothing but the scissor, and needs the same rectangle on both sides.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sc.f);
    gl.blitFramebuffer(box.x, box.y, box.x + box.w, box.y + box.h, box.x, box.y, box.x + box.w, box.y + box.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(this.quad); gl.activeTexture(gl.TEXTURE0);
    const [a, b, c, d] = this.blur as [Target, Target, Target, Target];
    if (glow > 0) {
      gl.useProgram(this.pB.p); gl.uniform1i(this.pB.u('t'), 0);
      const go = (src: Target, to: Target, dx: number, dy: number, cut: number): void => {
        const k = to.w / this.w, part = { x: Math.floor(box.x * k), y: Math.floor(box.y * k), w: Math.ceil(box.w * k) + 1, h: Math.ceil(box.h * k) + 1 };
        this.wipeTo(to.f, to.dirty); to.dirty = part; gl.viewport(0, 0, to.w, to.h); gl.scissor(part.x, part.y, part.w, part.h);
        gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform2f(this.pB.u('d'), dx, dy); gl.uniform1f(this.pB.u('cut'), cut); gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      go(sc, a, 1 / a.w, 0, 1); go(a, b, 0, 1 / b.h, 0); go(b, c, 1 / c.w, 0, 0); go(c, d, 0, 1 / d.h, 0); go(d, c, 1.6 / c.w, 0, 0); go(c, d, 0, 1.6 / d.h, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.scissor(box.x, box.y, box.w, box.h); gl.useProgram(this.pO.p);
    if (cut) { gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); }
    [sc, b, d].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.t); });
    gl.uniform1i(this.pO.u('t'), 0); gl.uniform1i(this.pO.u('b1'), 1); gl.uniform1i(this.pO.u('b2'), 2); gl.uniform1f(this.pO.u('uGlow'), glow); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null);
  }
  destroy(): void { loseContextSoon(this.gl); } // a moment later: lost at once, the browser can show a white frame (R-START-FLASH-01)
}
