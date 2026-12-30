import { L, R, type V3 } from './math';
import { CD, FBl, FBr, FC, FCo, FD, FE, FF, FM, FS, FT, H, VC, VF, VQ, VS, VT, W } from './shaders';

/** Kinds of light and shade `q` can draw (shaders.ts, FF). */
export const K = { GLOW: 0, STREAK: 1, SMOKE: 2, RING: 3, SHADOW: 5, CORONA: 6, RAYS: 8 } as const;
/** Scene rects the pictures cover: the board's own stone, its rim (edge.webp), the shaft. */
export const STONE_RECT = [260, 140, 1093.333, 500] as const;
export const EDGE_RECT = [216, 104, 1184, 580] as const;

interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; ok: boolean }
interface Target { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
export interface QOpt { add?: number; sd?: number; p?: number; q?: number; r?: number; clip?: boolean }
export interface CardOpt {
  z?: number; rx?: number; ry?: number; rz?: number; s?: number; alpha?: number; dim?: number; flash?: number; rim?: number;
  rimc?: V3; sheen?: number; mask?: boolean; frt?: readonly [number, number]; frc?: V3; rcy?: number; mg?: readonly [number, number];
  /** The price coin (Face.coin). */ coin?: V3;
  /** How much of its detail to put back at the screen's own pixels, 0..1. */ crisp?: number;
}
export type Light = readonly [x: number, y: number, r: number, k: number];
const MAX_Q = 1600;
const Q_FLOATS = 16;
export const MESH_MAX = 16000;
/** How wide one scene pixel reads once it is drawn up to the screen's, in scene pixels. */
const SOFT = 1.3;
const NONE: V3 = [0, 0, 0];

/**
 * The renderer for the breaking Runeforge: one full-window WebGL 2 canvas over the live board. HDR half-float target with 4x
 * MSAA, two bloom sizes, and a last pass that keeps alpha (premultiplied), so light adds onto the game under it and the scene is
 * solid only inside the board's rim. Throws when the machine cannot run it; the caller then plays the plain entrance.
 */
export class BreakGL {
  readonly gl: WebGL2RenderingContext;
  /** ndc = scene * (x, y) + (z, w), measured from the scene's middle. */
  readonly vw = new Float32Array([2 / W, 2 / H, 0, 0]);
  private readonly pc: Prog; private readonly pt: Prog; private readonly pe: Prog; private readonly pk: Prog; private readonly pf: Prog;
  private readonly ps: Prog; private readonly pr: Prog; private readonly pb: Prog; private readonly pm: Prog; private readonly pd: Prog;
  private readonly quad: WebGLVertexArrayObject; private readonly inst: WebGLVertexArrayObject; private readonly tris: WebGLVertexArrayObject;
  private readonly ib: WebGLBuffer; private readonly sb: WebGLBuffer;
  private readonly d = new Float32Array(MAX_Q * Q_FLOATS);
  private readonly li = new Float32Array(24);
  private n = 0;
  private readonly all: Prog[] = [];
  private readonly par: { COMPLETION_STATUS_KHR: number } | null;
  private readonly nz: WebGLTexture;
  private readonly tex = new Map<string, WebGLTexture>();
  private sc: Target | null = null; private ms: WebGLFramebuffer | null = null; private msb: WebGLRenderbuffer | null = null;
  private a: Target[] = []; private b: Target[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL 2');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
    this.gl = gl;
    this.par = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    this.pc = this.program(VC, FC); this.pt = this.program(VT, FT); this.pe = this.program(VT, FE); this.pk = this.program(VQ, FM);
    this.pf = this.program(VF, FF); this.ps = this.program(VS, FS); this.pr = this.program(VQ, FBr); this.pb = this.program(VQ, FBl); this.pm = this.program(VQ, FCo); this.pd = this.program(VC, FD);
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.inst = gl.createVertexArray()!; gl.bindVertexArray(this.inst); gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.ib = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, Q_FLOATS * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    this.tris = gl.createVertexArray()!; gl.bindVertexArray(this.tris);
    this.sb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.sb); gl.bufferData(gl.ARRAY_BUFFER, MESH_MAX * 48, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); }
    this.nz = this.noise();
    gl.enable(gl.BLEND);
  }

  private program(v: string, f: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, 'a');
    for (let i = 0; i < 4; i++) gl.bindAttribLocation(p, i + 1, `i${i}`);
    gl.linkProgram(p);
    const P: Prog = { p, u: {}, ok: false };
    this.all.push(P);
    return P;
  }
  /**
   * Are the shaders built? They compile off the main thread where the browser can (asking for a result early would stall the
   * page), so this is polled a frame at a time, and takes in at most one program a call. Throws when one does not build.
   */
  ready(): boolean {
    const gl = this.gl, P = this.all.find((q) => !q.ok);
    if (!P) return true;
    if (this.par && !gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error((gl.getAttachedShaders(P.p) ?? []).map((h) => gl.getShaderInfoLog(h)).join('\n') || gl.getProgramInfoLog(P.p) || 'link');
    const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(P.p, i)!; P.u[a.name.replace('[0]', '')] = gl.getUniformLocation(P.p, a.name); }
    P.ok = true;
    return this.all.every((q) => q.ok);
  }

  /** Two channels of soft tiling noise, made here (256 square). */
  private noise(): WebGLTexture {
    const gl = this.gl, S = 256, d = new Uint8Array(S * S * 4);
    for (let ch = 0; ch < 2; ch++) {
      const f = new Float32Array(S * S);
      for (let o = 0; o < 5; o++) {
        const g = (ch ? 8 : 4) << o, am = Math.pow(0.55, o), row = new Float32Array(g * g);
        for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) row[y * g + x] = R(x + ch * 997 + o * 131, y);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const u = (x / S) * g, v = (y / S) * g, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % g, j1 = (j + 1) % g;
          f[y * S + x]! += am * L(L(row[j * g + i]!, row[j * g + i1]!, s), L(row[j1 * g + i]!, row[j1 * g + i1]!, s), t);
        }
      }
      let lo = 9, hi = -9;
      for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      for (let i = 0; i < S * S; i++) { d[i * 4 + ch] = (255 * (f[i]! - lo)) / (hi - lo); d[i * 4 + 3] = 255; }
    }
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  has(k: string): boolean { return this.tex.has(k); }
  /** Load (or replace) a picture. */
  picture(k: string, img: TexImageSource, premultiply = false): void {
    const gl = this.gl;
    let t = this.tex.get(k);
    if (!t) { t = gl.createTexture()!; this.tex.set(k, t); }
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x = gl.getExtension('EXT_texture_filter_anisotropic');
    if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  drop(k: string): void { const t = this.tex.get(k); if (t) { this.gl.deleteTexture(t); this.tex.delete(k); } }

  private target(w: number, h: number): Target {
    const gl = this.gl, t = gl.createTexture()!, f = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  /** Cards to sharpen in `end` (`CardOpt.crisp`). */
  private crisp: { k: string; x: number; y: number; w: number; h: number; o: CardOpt }[] = [];
  /** Set the drawing size in real pixels, and the canvas's own (`cw` x `ch`: the screen's, however few rows the scene gets). `samples` 0 = no MSAA (phones). */
  size(w: number, h: number, samples: number, cw = w, ch = h): void {
    const gl = this.gl;
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    if (this.sc && this.sc.w === w && this.sc.h === h) return;
    for (const t of [this.sc, ...this.a, ...this.b]) if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); }
    if (this.ms) gl.deleteFramebuffer(this.ms);
    if (this.msb) gl.deleteRenderbuffer(this.msb);
    this.ms = this.msb = null;
    this.sc = this.target(w, h);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no half-float target');
    if (samples > 0) {
      this.msb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(samples, gl.getParameter(gl.MAX_SAMPLES) as number), gl.RGBA16F, w, h);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msb);
      this.ms = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? f : null;
    }
    const at = (n: number): Target => this.target(Math.max(1, (w / n) | 0), Math.max(1, (h / n) | 0));
    this.a = [at(4), at(4)]; this.b = [at(12), at(12)];
  }

  begin(): void {
    const gl = this.gl, sc = this.sc!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms ?? sc.f); gl.viewport(0, 0, sc.w, sc.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.n = 0; this.crisp.length = 0;
  }
  private bind(unit: number, loc: WebGLUniformLocation | null | undefined, t: WebGLTexture): void {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc ?? null, unit);
  }
  private use(P: Prog, vao: WebGLVertexArrayObject): Prog['u'] { const gl = this.gl; gl.useProgram(P.p); gl.bindVertexArray(vao); gl.uniform4fv(P.u.vw ?? null, this.vw); return P.u; }
  private v3(l: WebGLUniformLocation | null | undefined, c: V3): void { this.gl.uniform3f(l ?? null, c[0]!, c[1]!, c[2]!); }

  /** A light, a shade, a ring or a puff at scene (x, y), half sizes w and h. Batched. */
  q(k: number, x: number, y: number, w: number, h: number, rot: number, c: V3, al: number, o?: QOpt): void {
    if (al <= 0.002 || this.n >= MAX_Q) return;
    const d = this.d; let i = this.n++ * Q_FLOATS;
    d[i++] = x; d[i++] = y; d[i++] = w; d[i++] = h; d[i++] = rot; d[i++] = k; d[i++] = o?.add ?? 1; d[i++] = o?.sd ?? 0;
    d[i++] = c[0]!; d[i++] = c[1]!; d[i++] = c[2]!; d[i++] = al; d[i++] = o?.p ?? 0; d[i++] = o?.q ?? 0; d[i++] = o?.r ?? 0; d[i] = o?.clip ? 1 : 0;
  }
  flush(): void {
    if (!this.n) return;
    const gl = this.gl, u = this.use(this.pf, this.inst);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * Q_FLOATS);
    this.bind(1, u.nz, this.nz);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    this.n = 0;
  }
  private stand(u: Prog['u'], x: number, y: number, w: number, h: number, o: CardOpt): void {
    const gl = this.gl;
    gl.uniform3f(u.pos ?? null, x, y, o.z ?? 0); gl.uniform3f(u.rot ?? null, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); gl.uniform2f(u.size ?? null, w, h);
    gl.uniform2f(u.mg ?? null, o.mg?.[0] ?? 0, o.mg?.[1] ?? 0);
  }
  /** A rune card (or its round picture) in 3D. */
  card(k: string, x: number, y: number, w: number, h: number, o: CardOpt): void {
    const t = this.tex.get(k);
    if (!t || (o.alpha ?? 1) <= 0.003) return;
    this.flush();
    const gl = this.gl, u = this.use(this.pc, this.quad), s = o.s ?? 1, f = (n: string, v: number): void => gl.uniform1f(u[n] ?? null, v);
    this.bind(0, u.tex, t); this.bind(1, u.nz, this.nz);
    this.stand(u, x, y, w * s, h * s, o);
    if (o.crisp && this.canvas.height > this.sc!.h * 1.02) this.crisp.push({ k, x, y, w: w * s, h: h * s, o });
    f('dim', o.dim ?? 1); f('alpha', o.alpha ?? 1); f('flash', o.flash ?? 0); f('rim', o.rim ?? 0); f('sheen', o.sheen ?? -9); f('mask', o.mask ? 1 : 0); f('rcy', o.rcy ?? 0.3);
    this.v3(u.rimc, o.rimc ?? NONE); this.v3(u.coin, o.coin ?? NONE); this.v3(u.frc, o.frc ?? NONE);
    gl.uniform4f(u.frt ?? null, o.frt?.[0] ?? 0, 0, o.frt?.[1] ?? 0, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** A flat picture under lights. `outside`: only its light, added onto the real board around the hole. */
  lit(k: string, dst: readonly number[], amb: number, lc: V3, li: readonly Light[], outside = false): void {
    const t = this.tex.get(k), e = this.tex.get('edge');
    if (!t || !e) return;
    this.flush();
    const gl = this.gl, u = this.use(this.pt, this.quad);
    this.bind(0, u.tex, t); this.bind(1, u.edge, e);
    gl.uniform4f(u.dst ?? null, dst[0]!, dst[1]!, dst[2]!, dst[3]!); gl.uniform4f(u.er ?? null, ...EDGE_RECT);
    li.forEach((a, i) => this.li.set(a, i * 4));
    gl.uniform1i(u.ln ?? null, li.length); gl.uniform4fv(u.li ?? null, this.li); this.v3(u.lc, lc);
    gl.uniform1f(u.amb ?? null, amb); gl.uniform1f(u.alpha ?? null, 1); gl.uniform1f(u.outside ?? null, outside ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** The board's rim: 'shade' darkens inside the hole, 'light' runs along the edge. */
  edge(which: 'shade' | 'light', tint: V3, alpha: number): void {
    const e = this.tex.get('edge');
    if (!e || alpha <= 0.003) return;
    this.flush();
    const gl = this.gl, u = this.use(this.pe, this.quad);
    this.bind(0, u.edge, e); gl.uniform4f(u.dst ?? null, ...EDGE_RECT); this.v3(u.tint, tint);
    gl.uniform1f(u.alpha ?? null, alpha); gl.uniform1f(u.ch ?? null, which === 'light' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Keep only what is inside the hole, at `keep`, and lay a dim of `dim` over the rest of the game. */
  hole(keep: number, dim: number): void {
    const e = this.tex.get('edge');
    if (!e) return;
    this.flush();
    const gl = this.gl, u = this.use(this.pk, this.quad);
    this.bind(0, u.edge, e); gl.uniform4f(u.er ?? null, ...EDGE_RECT); gl.uniform1f(u.keep ?? null, keep); gl.uniform1f(u.dimA ?? null, dim);
    gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); gl.uniform1f(u.add ?? null, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(u.add ?? null, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  /** The pieces of the table: `n` corners of 12 numbers. */
  mesh(d: Float32Array, n: number, o: { hot: V3; blu: V3; fog: V3; amb: number }): void {
    const t = this.tex.get('stone'), e = this.tex.get('edge');
    if (!n || !t || !e) return;
    this.flush();
    const gl = this.gl, u = this.use(this.ps, this.tris);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 12);
    this.bind(0, u.tex, t); this.bind(1, u.nz, this.nz); this.bind(2, u.edge, e);
    gl.uniform4f(u.er ?? null, ...EDGE_RECT); gl.uniform4f(u.br ?? null, ...STONE_RECT);
    this.v3(u.hotc, o.hot); this.v3(u.blu, o.blu); this.v3(u.fog, o.fog); gl.uniform1f(u.amb ?? null, o.amb);
    gl.drawArrays(gl.TRIANGLES, 0, n);
  }
  private pass(P: Prog, src: Target, dst: Target | null, px: number, py: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.canvas.width, dst ? dst.h : this.canvas.height);
    const u = this.use(P, this.quad);
    this.bind(0, u.t, src.t);
    if (u.px) gl.uniform2f(u.px, px, py);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  end(fade = 1): void {
    this.flush();
    const gl = this.gl, sc = this.sc!, [a, a2] = this.a as [Target, Target], [b, b2] = this.b as [Target, Target];
    if (this.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sc.f);
      gl.blitFramebuffer(0, 0, sc.w, sc.h, 0, 0, sc.w, sc.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    }
    gl.disable(gl.BLEND);
    this.pass(this.pr, sc, a, 1.5 / sc.w, 1.5 / sc.h);
    for (let i = 0; i < 2; i++) { this.pass(this.pb, a, a2, (1 + i) / a.w, 0); this.pass(this.pb, a2, a, 0, (1 + i) / a.h); }
    this.pass(this.pb, a, b, 1 / a.w, 0);
    for (let i = 0; i < 2; i++) { this.pass(this.pb, b, b2, (1 + i) / b.w, 0); this.pass(this.pb, b2, b, 0, (1 + i) / b.h); }
    gl.useProgram(this.pm.p); gl.uniform1f(this.pm.u.fade ?? null, fade); this.bind(2, this.pm.u.b2, b.t); this.bind(1, this.pm.u.b1, a.t);
    this.pass(this.pm, sc, null, 0, 0);
    if (this.crisp.length && fade === 1) {
      const u = this.use(this.pd, this.quad);
      this.bind(1, u.b1, a.t); this.bind(2, u.b2, b.t); this.bind(3, u.t, sc.t);
      gl.uniform2f(u.px ?? null, 1 / this.canvas.width, 1 / this.canvas.height); gl.uniform1f(u.soft ?? null, (this.canvas.height / sc.h) * SOFT);
      for (const c of this.crisp) {
        const t = this.tex.get(c.k);
        if (!t) continue;
        this.bind(0, u.tex, t); this.stand(u, c.x, c.y, c.w, c.h, c.o); gl.uniform1f(u.k ?? null, (c.o.crisp ?? 0) * (c.o.dim ?? 1) * (c.o.alpha ?? 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.enable(gl.BLEND);
  }
}
/** Perspective helper: how deep a thing must sit to look `f` times its size. */
export const depthFor = (f: number): number => CD * (1 - 1 / f);
