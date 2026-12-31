import { loseContextSoon } from '../locationReveal/glRelease';
import { FS_BITS, FS_DOWN, FS_GEM, FS_OUT, FS_SEAM, FS_UP, RIFT_VIEW, VS_BITS, VS_FULL, VS_QUAD } from './riftShaders';

/** The rift's drawing engine: one see-through WebGL 2 canvas in the rift's own world units (riftShaders.ts). The rift uses
 *  two: one under the cards (seam, smoke, bent board) and one over the interface (the beam, and the light on the gem). */
export type Rgb = readonly [number, number, number];
export type Uniform = number | readonly number[] | Float32Array;
export interface View { x: number; y: number; w: number; h: number }
interface Program { p: WebGLProgram; u: Record<string, [WebGLUniformLocation, number]> }
interface Target { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }

const UNDER = { seam: [VS_QUAD, FS_SEAM], bits: [VS_BITS, FS_BITS], down: [VS_FULL, FS_DOWN], up: [VS_FULL, FS_UP], out: [VS_FULL, FS_OUT] } as const;
const OVER = { bits: [VS_BITS, FS_BITS], gem: [VS_QUAD, FS_GEM] } as const;
type ProgramId = keyof typeof UNDER | keyof typeof OVER;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const;
const FLOATS = 12, VERTS = 6, ROOM = 2400;
/** The seam and its smoke live in this band of the board; nothing outside it costs a pixel. */
const BAND: View = { x: 350, y: 225, w: 1300, h: 480 };

export class RiftEngine {
  readonly g: WebGL2RenderingContext;
  view: View = RIFT_VIEW;
  /** The smoke's own drifting clock, for the shaders. */
  T = 0;
  private readonly hdr: boolean;
  private readonly building: Partial<Record<ProgramId, WebGLProgram>> = {};
  private programs: Partial<Record<ProgramId, Program>> | null = null;
  private readonly quad: WebGLVertexArrayObject;
  private readonly bitVao: WebGLVertexArrayObject;
  private readonly bitBuf: WebGLBuffer;
  private readonly buf = new Float32Array(FLOATS * VERTS * ROOM);
  private readonly noise: WebGLTexture;
  private n = 0;
  private rail = 0;
  private main: Target | null = null;
  private mips: Target[] = [];
  private board: WebGLTexture | null = null;

  /** Throws when the browser cannot do it (no WebGL 2, or only a software renderer). Shaders compile from here on, off the
   *  main thread where the driver allows; `ready()` says when they are done. */
  constructor(readonly cv: HTMLCanvasElement, readonly kind: 'under' | 'over', software = false) {
    const g = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !software });
    if (!g) throw new Error('no WebGL 2');
    this.g = g;
    this.hdr = !!g.getExtension('EXT_color_buffer_float') || !!g.getExtension('EXT_color_buffer_half_float');
    g.getExtension('OES_texture_float_linear');
    for (const [id, pair] of Object.entries(kind === 'under' ? UNDER : OVER)) {
      const p = g.createProgram()!;
      pair.forEach((src, i) => { const s = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
      g.linkProgram(p);
      this.building[id as ProgramId] = p;
    }
    this.quad = g.createVertexArray()!;
    g.bindVertexArray(this.quad);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.bitVao = g.createVertexArray()!;
    this.bitBuf = g.createBuffer()!;
    g.bindVertexArray(this.bitVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.bitBuf);
    g.bufferData(g.ARRAY_BUFFER, this.buf.byteLength, g.DYNAMIC_DRAW);
    let at = 0;
    [2, 2, 4, 4].forEach((size, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, g.FLOAT, false, FLOATS * 4, at); at += size * 4; });
    const N = new Uint8Array(256 * 256 * 4); let s = 1234567; for (let i = 0; i < N.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; N[i] = (s >> 16) & 255; }
    this.noise = this.texture(g.REPEAT);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, N);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.clearColor(0, 0, 0, 0);
  }

  /** Whether every shader has finished compiling; the first true also links them up. Throws if one failed. */
  ready(): boolean {
    if (this.programs) return true;
    const g = this.g, par = g.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null, all = Object.entries(this.building) as [ProgramId, WebGLProgram][];
    if (par && all.some(([, p]) => !g.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) return false;
    const done: Partial<Record<ProgramId, Program>> = {};
    for (const [id, p] of all) {
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`rift shader ${id}: ${(g.getAttachedShaders(p) ?? []).map((x) => g.getShaderInfoLog(x)).join(' ')} ${g.getProgramInfoLog(p)}`);
      const u: Program['u'] = {};
      for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const a = g.getActiveUniform(p, i)!, name = a.name.replace('[0]', ''); u[name] = [g.getUniformLocation(p, name)!, a.type]; }
      g.useProgram(p);
      if (u.uN) g.uniform1i(u.uN[0], 7);
      done[id] = { p, u };
    }
    this.programs = done;
    return true;
  }

  private texture(wrap: number): WebGLTexture {
    const g = this.g, t = g.createTexture()!;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, wrap);
    return t;
  }
  /** The board's own art under this view, so the ripples have something to bend. Null = light only. */
  setBoard(bmp: ImageBitmap | null): void {
    const g = this.g;
    if (this.board) { g.deleteTexture(this.board); this.board = null; }
    if (!bmp) return;
    this.board = this.texture(g.CLAMP_TO_EDGE);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, bmp);
  }
  private target(w: number, h: number): Target {
    const g = this.g, t = this.texture(g.CLAMP_TO_EDGE), f = g.createFramebuffer()!;
    if (this.hdr) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  size(w: number, h: number): void {
    const g = this.g;
    if (this.cv.width === w && this.cv.height === h && (this.main || this.kind === 'over')) return;
    this.cv.width = w; this.cv.height = h;
    if (this.kind === 'over') return;
    for (const m of [this.main, ...this.mips]) if (m) { g.deleteTexture(m.t); g.deleteFramebuffer(m.f); }
    this.main = this.target(w, h); this.mips = [];
    let x = w, y = h;
    for (let i = 0; i < 5; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.mips.push(this.target(x, y)); }
  }
  private to(t: Target | null): void { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, t ? t.f : null); g.viewport(0, 0, t ? t.w : this.cv.width, t ? t.h : this.cv.height); }
  private bind(t: WebGLTexture | null, unit = 0): void { const g = this.g; g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); }
  private use(id: ProgramId, o: Record<string, Uniform>): void {
    const g = this.g, p = this.programs![id]!;
    g.useProgram(p.p);
    for (const k in o) {
      const l = p.u[k], v = o[k]!;
      if (!l) continue;
      if (typeof v === 'number') { if (l[1] === g.SAMPLER_2D) g.uniform1i(l[0], v); else g.uniform1f(l[0], v); }
      else if (l[1] === g.FLOAT) g.uniform1fv(l[0], v); else if (l[1] === g.FLOAT_VEC2) g.uniform2fv(l[0], v); else if (l[1] === g.FLOAT_VEC3) g.uniform3fv(l[0], v); else g.uniform4fv(l[0], v);
    }
  }
  private get v4(): number[] { return [this.view.x, this.view.y, this.view.w, this.view.h]; }

  begin(): void { const g = this.g; this.to(this.kind === 'under' ? this.main : null); g.clear(g.COLOR_BUFFER_BIT); this.bind(this.noise, 7); this.n = 0; this.rail = 0; }
  clear(): void { const g = this.g; this.to(null); g.clear(g.COLOR_BUFFER_BIT); }
  /** From here on, what is drawn only lights the lobby rail (over canvas). */
  onRail(on: boolean): void { this.flush(); this.rail = on ? 1 : 0; }
  seam(o: Record<string, Uniform>): void { this.flush(); const g = this.g; this.use('seam', { uR: [BAND.x, BAND.y, BAND.w, BAND.h], uV: this.v4, ...o }); g.bindVertexArray(this.quad); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
  gem(rect: readonly number[], o: Record<string, Uniform>): void { this.flush(); const g = this.g; this.use('gem', { uR: rect, uV: this.v4, uT: this.T, ...o }); g.bindVertexArray(this.quad); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }

  private v(x: number, y: number, u: number, v: number, c: Rgb, a: number, k: number, p0: number, p1: number, p2: number): void {
    const b = this.buf; let n = this.n;
    b[n++] = x; b[n++] = y; b[n++] = u; b[n++] = v; b[n++] = c[0]; b[n++] = c[1]; b[n++] = c[2]; b[n++] = a; b[n++] = k; b[n++] = p0; b[n++] = p1; b[n++] = p2;
    this.n = n;
  }
  /** One piece. Kinds: 0 glow, 1 spark, 2 star, 4 gem-shaped light, 5 woven ring, 6 smoke ring. */
  q(k: number, x: number, y: number, hw: number, hh: number, rot: number, c: Rgb, a: number, p0 = 0, p1 = 0, p2 = 0): void {
    if (a <= 0.002) return;
    if (this.n + FLOATS * VERTS > this.buf.length) this.flush();
    const co = Math.cos(rot), si = Math.sin(rot);
    for (const [u, v] of CORNERS) { const dx = u * hw, dy = v * hh; this.v(x + dx * co - dy * si, y + dx * si + dy * co, u, v, c, a, k, p0, p1, p2); }
  }
  /** A soft ribbon along points [x, y, half width, alpha], `n` numbers long (4 per point). */
  strip(P: Float32Array, n: number, c: Rgb, seed = 0, flow = 0, core = 0.6, wide = 1, light = 1, add = 0): void {
    const count = n / 4; if (count < 2) return;
    let L = 0, ax = 0, ay = 0, bx = 0, by = 0, pL = 0, pa = 0;
    for (let i = 0; i < count; i++) {
      const j = i * 4, a = Math.max(0, i - 1) * 4, b = Math.min(count - 1, i + 1) * 4, x = P[j]!, y = P[j + 1]!, w = P[j + 2]! * wide + add, al = P[j + 3]! * light;
      const dx = P[b]! - P[a]!, dy = P[b + 1]! - P[a + 1]!, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w, ny = (dx / l) * w;
      if (i) L += Math.hypot(x - P[j - 4]!, y - P[j - 3]!);
      const cx = x + nx, cy = y + ny, ex = x - nx, ey = y - ny;
      if (i) {
        if (this.n + FLOATS * VERTS > this.buf.length) this.flush();
        this.v(ax, ay, pL, 1, c, pa, 3, seed, flow, core); this.v(bx, by, pL, -1, c, pa, 3, seed, flow, core); this.v(cx, cy, L, 1, c, al, 3, seed, flow, core);
        this.v(cx, cy, L, 1, c, al, 3, seed, flow, core); this.v(bx, by, pL, -1, c, pa, 3, seed, flow, core); this.v(ex, ey, L, -1, c, al, 3, seed, flow, core);
      }
      ax = cx; ay = cy; bx = ex; by = ey; pL = L; pa = al;
    }
  }
  flush(): void {
    if (!this.n) return;
    const g = this.g;
    this.use('bits', { uV: this.v4, uT: this.T, uRail: this.rail });
    g.bindVertexArray(this.bitVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.bitBuf);
    g.bufferSubData(g.ARRAY_BUFFER, 0, this.buf, 0, this.n);
    g.drawArrays(g.TRIANGLES, 0, this.n / FLOATS);
    this.n = 0;
  }
  /** Under canvas only: soften the bright parts, then write the change from the real board. */
  present(o: Record<string, Uniform>): void {
    this.flush();
    const g = this.g, main = this.main!;
    g.disable(g.BLEND);
    g.bindVertexArray(this.quad);
    let src = main;
    for (const m of this.mips) { this.to(m); this.bind(src.t); this.use('down', { uTx: 0, uTh: src === main ? 1 : 0, uPx: [1 / src.w, 1 / src.h] }); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); src = m; }
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
    for (let i = this.mips.length - 2; i >= 0; i--) { const s = this.mips[i + 1]!; this.to(this.mips[i]!); this.bind(s.t); this.use('up', { uTx: 0, uPx: [0.5 / s.w, 0.5 / s.h] }); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
    g.disable(g.BLEND);
    this.to(null);
    this.bind(main.t, 0); this.bind(this.mips[0]!.t, 1); this.bind(this.board ?? this.noise, 2);
    this.use('out', { uFx: 0, uBl: 1, uBd: 2, uHas: this.board ? 1 : 0, uV: this.v4, uPx: [1 / main.w, 1 / main.h], ...o });
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  /** Give the memory back. Take the canvas off the page first. */
  dispose(): void { loseContextSoon(this.g); }
}
