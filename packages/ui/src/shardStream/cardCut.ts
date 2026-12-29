/**
 * SHARD STREAM, the card it cuts up: a picture of a real card painted from the images that card is already showing, and the
 * mesh that draws it in 18 pieces, each eaten away by the fire's noise as it crumbles. One draw call per card.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { noiseSource, type Fuel } from '../felFire/fireMesh';
import { CARD_W, PIC_H, PIC_W, PIC_X, PIC_Y, PIECES, type PiecePose } from './shardDraw';

// ───────────────────────────────────────────── the picture ─────────────────────────────────────────────
const TEX_W = 390, TEX_H = 465, PX = TEX_W / PIC_W;

/** Where a card's frame is on screen: its centre and width. From its frame picture, or (none) its square art box grown to the
 *  frame's size (measured: 1.235 times as wide, its centre 4% of that higher). */
export interface FrameBox { x: number; y: number; w: number }
export type Box = (el: Element) => { left: number; top: number; width: number; height: number };
const drawnBox: Box = (el) => el.getBoundingClientRect();
/** The same boxes for a card lying `tilt` radians over (a wind-up), as they are on the card itself: each one turned back round
 *  the card's middle. A turned box only reports the upright box round it, which is wider than the thing in it. */
export function levelBox(card: Element, tilt: number): Box {
  if (Math.abs(tilt) < 0.001) return drawnBox;
  const o = (card.querySelector('.cinner') ?? card).getBoundingClientRect(), ox = o.left + o.width / 2, oy = o.top + o.height / 2;
  const c = Math.cos(tilt), s = Math.sin(tilt), n = Math.abs(s), d = c * c - s * s;
  return (el) => {
    const r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - ox, dy = r.top + r.height / 2 - oy;
    const width = (r.width * c - r.height * n) / d, height = (r.height * c - r.width * n) / d;
    return { left: ox + dx * c + dy * s - width / 2, top: oy - dx * s + dy * c - height / 2, width, height };
  };
}
export function frameBox(card: Element, box: Box = drawnBox): FrameBox | null {
  const inner = card.querySelector('.cinner'), f = inner && box(inner);
  if (f && f.width > 0) return { x: f.left + f.width / 2, y: f.top + f.height / 2, w: f.width };
  const b = box(card.querySelector('.archbox') ?? card);
  if (b.width <= 0) return null;
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 - 0.0396 * b.width, w: b.width * 1.2347 };
}
/** The concept's card centre for a frame, in screen px (it sits 1.3 left of and 2.2 below the frame's own centre). */
export function cardCentre(f: FrameBox): { x: number; y: number } {
  const k = f.w / CARD_W;
  return { x: f.x - 1.3 * k, y: f.y + 2.2 * k };
}

/** The art window: an oval, or the Taunt shield's polygon (read off the card, so a new frame shape needs nothing here). */
function clipTo(g: CanvasRenderingContext2D, art: Element, x: number, y: number, w: number, h: number): void {
  const pts = [...getComputedStyle(art).clipPath.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)];
  g.beginPath();
  if (getComputedStyle(art).clipPath.startsWith('polygon') && pts.length > 2) pts.forEach((p, i) => { const X = x + (w * +p[1]!) / 100, Y = y + (h * +p[2]!) / 100; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
  else g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  g.clip();
}
const drawable = (i: HTMLImageElement | null): i is HTMLImageElement => !!i && i.complete && i.naturalWidth > 0;

/** Has the card decoded what we are about to copy? */
export const cardReady = (card: Element): boolean => drawable(card.querySelector<HTMLImageElement>('.artimg')) || !card.querySelector('.artimg');

/** Paint a card as it looks now, without its numbers. `light`: only its shape matters (it will be drawn as one flat colour),
 *  with the Attack and Health badges left out so the numbers read on top of it. `box`: for a tilted card (`levelBox`).
 *  `shape` and `picture`: the frame's picture and the art already decoded, in place of the ones on the card. */
export function paintCard(card: Element, light = false, box: Box = drawnBox, shape: CanvasImageSource | null = null, picture: CanvasImageSource | null = null): HTMLCanvasElement | null {
  const f = frameBox(card, box);
  if (!f) return null;
  const c = document.createElement('canvas');
  c.width = TEX_W; c.height = TEX_H;
  const g = c.getContext('2d');
  if (!g) return null;
  const k = CARD_W / f.w, mid = cardCentre(f);
  // screen px -> the picture's px
  const X = (x: number): number => TEX_W / 2 + ((x - mid.x) * k - PIC_X) * PX, Y = (y: number): number => TEX_H / 2 + ((y - mid.y) * k - PIC_Y) * PX, S = k * PX;
  const art = card.querySelector('.art'), img = card.querySelector<HTMLImageElement>('.artimg');
  if (art) {
    const r = box(art), x = X(r.left), y = Y(r.top), w = r.width * S, h = r.height * S;
    g.save();
    clipTo(g, art, x, y, w, h);
    if (light) g.fillRect(x, y, w, h);
    else if (drawable(img)) {
      // The picture is fitted in its own box as the card fits it, with a mirrored copy on every side (`.artmirror`).
      const q = box(img), st = getComputedStyle(img), bw = q.width * S, bh = q.height * S;
      const fit = (st.objectFit === 'contain' ? Math.min : Math.max)(bw / img.naturalWidth, bh / img.naturalHeight);
      const dw = img.naturalWidth * fit, dh = img.naturalHeight * fit, pos = st.objectPosition.split(' ').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
      const px = X(q.left) + (bw - dw) * (pos[0] ?? 0.5), py = Y(q.top) + (bh - dh) * (pos[1] ?? 0.5);
      if (st.filter !== 'none') g.filter = st.filter;
      for (const i of [-1, 1, 0]) for (const j of [-1, 1, 0]) {
        const lx = px + i * dw, ly = py + j * dh;
        if (lx >= x + w || ly >= y + h || lx + dw <= x || ly + dh <= y) continue;
        g.save();
        g.translate(lx + dw / 2, ly + dh / 2); g.scale(i ? -1 : 1, j ? -1 : 1);
        g.drawImage(picture ?? img, -dw / 2 - 0.5, -dh / 2 - 0.5, dw + 1, dh + 1);
        g.restore();
      }
    }
    g.restore();
  }
  const frame = card.querySelector<HTMLImageElement>('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)');
  if (drawable(frame)) {
    const r = box(frame), tone = getComputedStyle(card).getPropertyValue('--frame-tone').trim();
    if (!light && tone && tone !== 'brightness(1)') g.filter = tone; // a shared frame is toned to silver by the card
    g.drawImage(shape ?? frame, X(r.left), Y(r.top), r.width * S, r.height * S);
    g.filter = 'none';
  }
  if (light) {
    g.globalCompositeOperation = 'destination-out';
    for (const b of card.querySelectorAll('.badge.atk, .badge.hp')) {
      const r = box(b);
      if (r.width <= 0) continue;
      g.beginPath(); g.arc(X(r.left + r.width / 2), Y(r.top + r.height / 2), (r.width / 2) * S, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
}

// ───────────────────────────────────────────── the mesh ─────────────────────────────────────────────
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aFx; in vec2 aUV; in vec3 aEdge;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out vec3 edge; flat out vec4 fx;
void main() {
  uv = aUV; edge = aEdge; fx = aFx;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
const glsl = (c: string): string => `vec3(${[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join(',')})`;
/** fx = how far it has crumbled, how strongly it is lit, alpha, and which of the fuel's colours lights it, 1 to 4, in
 *  between blending (below 0: a whole card, no cut edges). */
const frag = (fuel: Fuel): string => /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in vec3 edge; flat in vec4 fx;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
void main() {
  vec4 c = texture(uTex, uv);
  float tc = abs(fx.w);
  vec3 lit = mix(mix(${glsl(fuel.ramp[1])}, ${glsl(fuel.ramp[2])}, clamp(tc - 1., 0., 1.)), mix(${glsl(fuel.ramp[3])}, ${glsl(fuel.ramp[4])}, clamp(tc - 3., 0., 1.)), clamp(tc - 2., 0., 1.));
  if (fx.w > 0.) { float e = min(edge.x, min(edge.y, edge.z)); c = mix(c, vec4(1., .94, 1., 1.) * c.a, .55 * smoothstep(1.1, .4, e)); }
  c.rgb = mix(c.rgb, lit * c.a, fx.y);
  if (fx.x > 0.) {
    float n = texture(uNz, uv * 1.3).r * .65 + texture(uNz, uv * 2.6 + .3).g * .35, v = n - fx.x * .95;
    c.rgb = mix(c.rgb, ${glsl(fuel.ramp[2])} * c.a, smoothstep(.2, .03, v) * .9);
    c *= smoothstep(0., .05, v);
  }
  finalColor = c * fx.z;
}`;

const VERTS = PIECES.length * 3;
/** A card that can be drawn whole or in pieces. Pooled: `setCard` gives it the next card's picture. */
export class CutCard {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(VERTS * 6);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  private lent = false;
  constructor(fuel: Fuel) {
    const still = new Float32Array(VERTS * 5);
    PIECES.forEach((p, j) => {
      const [a, b, c] = p.v, area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));
      p.v.forEach((v, i) => {
        const o = (j * 3 + i) * 5, q = p.v[(i + 1) % 3]!, r = p.v[(i + 2) % 3]!;
        still[o] = 0.5 + (v.x - PIC_X) / PIC_W; still[o + 1] = 0.5 + (v.y - PIC_Y) / PIC_H;
        still[o + 2 + i] = area / Math.hypot(q.x - r.x, q.y - r.y); // px from the edge facing this corner
      });
    });
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const fixed = new Buffer({ data: still, usage: BufferUsage.VERTEX });
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.buffer, format: 'float32x2', stride: 24, offset: 0 }, aFx: { buffer: this.buffer, format: 'float32x4', stride: 24, offset: 8 },
        aUV: { buffer: fixed, format: 'float32x2', stride: 20, offset: 0 }, aEdge: { buffer: fixed, format: 'float32x3', stride: 20, offset: 8 },
      },
      indexBuffer: Uint16Array.from({ length: VERTS }, (_, i) => i),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: frag(fuel) }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  get ready(): boolean { return this.tex !== null; }
  /** Give it a card's picture and send it to the GPU now, so the frame that first draws it does not pay for that. */
  setCard(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.lent ? null : this.tex;
    this.lent = false;
    this.tex = picture ? Texture.from(picture, true) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it: a source destroyed while bound kills the shader's bindings
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  /** Give it a picture that belongs to someone else (one card shown several times): it is never destroyed here. */
  lendCard(tex: Texture): void { this.setCard(null, null); this.tex = tex; this.lent = true; this.shader.resources.uTex = tex.source; }
  private put(j: number, x: number, y: number, r: number, s: number, er: number, flash: number, alpha: number, tint: number): void {
    const p = PIECES[j]!, C = Math.cos(r) * s, Z = Math.sin(r) * s, d = this.data;
    for (let i = 0; i < 3; i++) {
      const dx = p.v[i]!.x - p.c.x, dy = p.v[i]!.y - p.c.y, o = (j * 3 + i) * 6;
      d[o] = x + dx * C - dy * Z; d[o + 1] = y + dx * Z + dy * C;
      d[o + 2] = er; d[o + 3] = flash; d[o + 4] = alpha; d[o + 5] = tint;
    }
  }
  /** The whole card as one flat light, at `alpha`. */
  drawLit(x: number, y: number, s: number, alpha: number, tint: number): void {
    this.mesh.visible = this.ready && alpha > 0.003;
    if (!this.mesh.visible) return;
    PIECES.forEach((p, j) => this.put(j, x + p.c.x * s, y + p.c.y * s, 0, s, 0, 1, alpha, -tint));
    this.buffer.update();
  }
  /** The whole card, its picture lit `flash` (0 to 1) in the fuel's colour `tint` (1 to 4), at `alpha`: a see-through glowing copy. */
  drawGlow(x: number, y: number, s: number, flash: number, alpha: number, tint: number): void {
    this.mesh.visible = this.ready && alpha > 0.003;
    if (!this.mesh.visible) return;
    PIECES.forEach((p, j) => this.put(j, x + p.c.x * s, y + p.c.y * s, 0, s, 0, flash, alpha, -tint));
    this.buffer.update();
  }
  /** The whole card burning away: `er` 0 to 1 eats it, `flash` lights it in the fuel's colour `tint` (1 to 4). */
  drawBurn(x: number, y: number, s: number, er: number, flash: number, tint: number): void {
    this.mesh.visible = this.ready && er < 1;
    if (!this.mesh.visible) return;
    PIECES.forEach((p, j) => this.put(j, x + p.c.x * s, y + p.c.y * s, 0, s, er, flash, 1, -tint));
    this.buffer.update();
  }
  /** The whole card burning away while it is also see-through: `drawBurn` at `alpha`. */
  drawWraith(x: number, y: number, s: number, er: number, flash: number, alpha: number, tint: number): void {
    this.mesh.visible = this.ready && alpha > 0.003 && er < 1;
    if (!this.mesh.visible) return;
    PIECES.forEach((p, j) => this.put(j, x + p.c.x * s, y + p.c.y * s, 0, s, er, flash, alpha, -tint));
    this.buffer.update();
  }
  /** Its pieces: `pose(j, out)` places piece `j`, or returns false when it is gone. `tint`: the fuel's colour they are lit in. */
  drawPieces(pose: (j: number, out: PiecePose) => boolean, tint = 2): void {
    let any = false;
    for (let j = 0; j < PIECES.length; j++) {
      scratch.a = 1;
      const on = pose(j, scratch);
      any ||= on;
      this.put(j, scratch.x, scratch.y, scratch.r, on ? scratch.s : 0, scratch.er, scratch.flash, on ? scratch.a : 0, tint);
    }
    this.mesh.visible = this.ready && any;
    if (this.mesh.visible) this.buffer.update();
  }
  clear(): void { this.mesh.visible = false; this.setCard(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
const scratch: PiecePose & { a: number } = { a: 1, x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 };
