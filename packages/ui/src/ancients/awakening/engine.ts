import { loseContextSoon } from '../../locationReveal/glRelease';
import { FS_ART, FS_DOWN, FS_FX, FS_HOLE, FS_POST, FS_UP, VS_ART, VS_FULL, VS_FX } from './shaders';

/** The awakening's drawing engine: layered pictures with live light, additive effects, bloom and a camera pass, on one
 *  transparent canvas over the live Shop. The world is 1080 tall and `2 * hw` wide, centred on x = 960, y down. */
export type Rgb = readonly [number, number, number];
export type Uniform = number | readonly number[];
interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Target { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
export interface Present { cam: Uniform; shocks: number[][]; flash: Uniform; bloom: number; chroma: number; vig: number; rad: Uniform; fade: number }

const SRC = { art: [VS_ART, FS_ART], hole: [VS_ART, FS_HOLE], fx: [VS_FX, FS_FX], down: [VS_FULL, FS_DOWN], up: [VS_FULL, FS_UP], post: [VS_FULL, FS_POST] } as const;
type ProgramId = keyof typeof SRC;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const;
const FLOATS = 13, VERTS = 6;
const ART_DEFAULTS: Record<string, Uniform> = {
  uRot: 0, uUV: [0, 0, 1, 1], uLit: 1, uFlash: 0, uRimI: 0, uEmis: 1, uA: 1, uFlow: 0, uDrama: 0, uLod: 0, uSat: 1,
  uRim: [1, 1, 1], uMagic: [1, 1, 1], uLd: [0, -1], uClip: [0, 0, 0, 0], uClipOn: 0,
};

export class Engine {
  readonly g: WebGL2RenderingContext;
  /** Seconds, for the shaders' own drift. */
  t = 0;
  hw = 960;
  private readonly hdr: boolean;
  private readonly building: Record<ProgramId, WebGLProgram>;
  private programs: Record<ProgramId, Program> | null = null;
  private readonly quad: WebGLVertexArrayObject;
  private readonly fxVao: WebGLVertexArrayObject;
  private readonly fxBuf: WebGLBuffer;
  private readonly buf = new Float32Array(FLOATS * VERTS * 2400);
  private n = 0;
  private main: Target | null = null;
  private mips: Target[] = [];
  private atlas: WebGLTexture | null = null;

  /** Throws when the browser has no WebGL 2. Shaders start compiling here; `ready()` says when they are done. */
  constructor(readonly cv: HTMLCanvasElement) {
    const g = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('no WebGL 2');
    this.g = g;
    this.hdr = !!g.getExtension('EXT_color_buffer_float') || !!g.getExtension('EXT_color_buffer_half_float');
    g.getExtension('OES_texture_float_linear');
    const start = (id: ProgramId): WebGLProgram => {
      const p = g.createProgram()!;
      SRC[id].forEach((src, i) => { const s = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
      g.linkProgram(p);
      return p;
    };
    this.building = { art: start('art'), hole: start('hole'), fx: start('fx'), down: start('down'), up: start('up'), post: start('post') };
    this.quad = g.createVertexArray()!;
    g.bindVertexArray(this.quad);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.fxVao = g.createVertexArray()!;
    this.fxBuf = g.createBuffer()!;
    g.bindVertexArray(this.fxVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.fxBuf);
    let off = 0;
    [2, 2, 4, 4, 1].forEach((size, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, g.FLOAT, false, FLOATS * 4, off); off += size * 4; });
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }

  /** Have the shaders finished? Asks without blocking where the browser can say (a blocking ask is a visible hitch). */
  ready(): boolean {
    if (this.programs) return true;
    const g = this.g, ext = g.getExtension('KHR_parallel_shader_compile');
    const ids = Object.keys(this.building) as ProgramId[];
    if (ext && !ids.every((id) => g.getProgramParameter(this.building[id], ext.COMPLETION_STATUS_KHR) as boolean)) return false;
    const done = {} as Record<ProgramId, Program>;
    for (const id of ids) {
      const p = this.building[id], u: Program['u'] = {};
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`awakening shader ${id}: ${g.getProgramInfoLog(p) ?? ''}`);
      const count = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < count; i++) { const name = g.getActiveUniform(p, i)!.name.replace('[0]', ''); u[name] = g.getUniformLocation(p, name); }
      done[id] = { p, u };
    }
    this.programs = done;
    return true;
  }

  setAtlas(src: TexImageSource): void { this.atlas = this.tex(src, false); }

  tex(src: TexImageSource, premultiply = true): WebGLTexture {
    const g = this.g, t = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    return t;
  }

  private target(w: number, h: number): Target {
    const g = this.g, t = g.createTexture()!, f = g.createFramebuffer()!;
    g.bindTexture(g.TEXTURE_2D, t);
    if (this.hdr) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null);
    else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }

  /** Drawing size in pixels; the world's width follows its shape. */
  size(w: number, h: number): void {
    this.hw = 540 * w / h;
    if (this.main && this.cv.width === w && this.cv.height === h) return;
    this.cv.width = w; this.cv.height = h;
    this.freeTargets();
    this.main = this.target(w, h);
    let a = w, b = h;
    for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(this.target(a, b)); }
  }

  private freeTargets(): void {
    for (const x of [this.main, ...this.mips]) if (x) { this.g.deleteTexture(x.t); this.g.deleteFramebuffer(x.f); }
    this.main = null; this.mips = [];
  }

  /** Gives every picture and buffer back at once (the canvas is thrown away with it). */
  dispose(): void {
    this.freeTargets();
    loseContextSoon(this.g); // the caller has taken the canvas off the page (R-START-FLASH-01)
  }

  private use(id: ProgramId, o: Record<string, Uniform>): Program {
    const g = this.g, pr = this.programs![id];
    g.useProgram(pr.p);
    for (const k in o) {
      const l = pr.u[k];
      if (!l) continue;
      const v = o[k]!;
      if (k === 'uMode') g.uniform1i(l, v as number);
      else if (typeof v === 'number') g.uniform1f(l, v);
      else if (v.length === 2) g.uniform2fv(l, v);
      else if (v.length === 3) g.uniform3fv(l, v);
      else g.uniform4fv(l, v);
    }
    return pr;
  }

  private bind(t: WebGLTexture | null, unit = 0): void { const g = this.g; g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); }

  /** A new frame. `opaque`: the Ancients' world fills it; otherwise the live Shop shows through. */
  begin(opaque: boolean): void {
    const g = this.g, m = this.main!;
    this.n = 0;
    g.bindFramebuffer(g.FRAMEBUFFER, m.f);
    g.viewport(0, 0, m.w, m.h);
    g.clearColor(0, 0, 0, opaque ? 1 : 0);
    g.clear(g.COLOR_BUFFER_BIT);
  }

  /** One picture: `rect` is its centre and half sizes. */
  art(t: WebGLTexture, o: Record<string, Uniform>): void {
    this.flush();
    const g = this.g;
    this.bind(t);
    this.use('art', { ...ART_DEFAULTS, uT: this.t, uHw: this.hw, ...o });
    g.bindVertexArray(this.quad);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }

  /** Cut away everything outside the opening ring so the live Shop is there, `dim` of the way stepped back. */
  hole(x: number, y: number, r: number, col: Rgb, dim: number): void {
    this.flush();
    const g = this.g, o = { uRect: [960, 540, this.hw, 540], uRot: 0, uUV: [0, 0, 1, 1], uHw: this.hw, uP: [x, y], uHole: r, uT: this.t, uCol: col };
    g.bindVertexArray(this.quad);
    g.blendFuncSeparate(g.ONE, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE_MINUS_SRC_ALPHA);
    this.use('hole', { ...o, uDim: 0 });
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    if (dim > 0) { this.use('hole', { ...o, uDim: dim }); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
  }

  /** One effect piece: kind, centre, half sizes, turn, colour, alpha, additive (1) or solid (0), three free numbers. */
  q(kind: number, x: number, y: number, hw: number, hh: number, rot: number, c: Rgb, a: number, add = 1, p0 = 0, p1 = 0, p2 = 0): void {
    if (a <= 0.002) return;
    const b = this.buf, co = Math.cos(rot), si = Math.sin(rot);
    if (this.n + FLOATS * VERTS > b.length) this.flush();
    let n = this.n;
    for (const [u, v] of CORNERS) {
      const dx = u * hw, dy = v * hh;
      b[n++] = x + dx * co - dy * si; b[n++] = y + dx * si + dy * co; b[n++] = u; b[n++] = v;
      b[n++] = c[0]; b[n++] = c[1]; b[n++] = c[2]; b[n++] = a;
      b[n++] = kind; b[n++] = p0; b[n++] = p1; b[n++] = p2; b[n++] = add;
    }
    this.n = n;
  }

  line(x0: number, y0: number, x1: number, y1: number, w: number, c: Rgb, a: number, sharp = 5, taper = 0.6): void {
    const dx = x1 - x0, dy = y1 - y0;
    this.q(10, (x0 + x1) / 2, (y0 + y1) / 2, w, Math.hypot(dx, dy) / 2, Math.atan2(dy, dx) - Math.PI / 2, c, a, 1, sharp, taper);
  }

  private flush(): void {
    if (!this.n) return;
    const g = this.g;
    this.bind(this.atlas);
    this.use('fx', { uT: this.t, uHw: this.hw });
    g.bindVertexArray(this.fxVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.fxBuf);
    g.bufferData(g.ARRAY_BUFFER, this.buf.subarray(0, this.n), g.DYNAMIC_DRAW);
    g.drawArrays(g.TRIANGLES, 0, this.n / FLOATS);
    this.n = 0;
  }

  private pass(id: ProgramId, src: Target, to: Target | null, o: Record<string, Uniform>): void {
    const g = this.g;
    g.bindFramebuffer(g.FRAMEBUFFER, to ? to.f : null);
    g.viewport(0, 0, to ? to.w : this.cv.width, to ? to.h : this.cv.height);
    this.bind(src.t);
    this.use(id, o);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }

  present(o: Present): void {
    this.flush();
    const g = this.g, main = this.main!, mips = this.mips;
    g.disable(g.BLEND);
    g.bindVertexArray(this.quad);
    let src = main;
    mips.forEach((m, i) => { this.pass('down', src, m, { uPx: [1 / src.w, 1 / src.h], uTh: i ? 0 : 0.98 }); src = m; });
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    for (let i = mips.length - 2; i >= 0; i--) { const s = mips[i + 1]!; this.pass('up', s, mips[i]!, { uPx: [0.5 / s.w, 0.5 / s.h] }); }
    g.disable(g.BLEND);
    this.bind(mips[0]!.t, 1);
    const pr = this.use('post', {}), s = o.shocks.slice(-3);
    while (s.length < 3) s.push([0, 0, 0, 0, 1]);
    g.uniform1i(pr.u.uBl!, 1);
    g.uniform4fv(pr.u.uS!, s.flatMap((v) => v.slice(0, 4)));
    g.uniform1fv(pr.u.uSw!, s.map((v) => v[4]!));
    this.pass('post', main, null, { uHw: this.hw, uCam: o.cam, uFl: o.flash, uBloom: o.bloom, uCh: o.chroma, uVig: o.vig, uT: this.t, uExp: 1, uRad: o.rad, uFade: o.fade });
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
}
