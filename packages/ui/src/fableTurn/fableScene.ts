/**
 * FABLE BECOMES A LEGEND, the surfaces (R-FX-FABLE-01): what `fableDraw.ts` draws on. Four sheets of light (one draw each), the painted
 * props as sprites between them, and the pieces of the paintings as one small mesh a painting. Pooled by `fableFx.ts`; nothing is made
 * while a play runs. It knows nothing about the game, so the concept page draws with this same file.
 */
import { Buffer, BufferUsage, Container, Geometry, Mesh, Shader, Sprite, Texture } from 'pixi.js';
import { type FireBuf, FireLayer } from '../felFire/fireMesh';
import { linkShader } from '../fx/shaderPool';
import type { Renderer } from 'pixi.js';
import { FACE, type Poly } from './fableCut';
import { FABLE_FUEL, type Move, type Pose, type Prop, type PropOpts, type Sheets } from './fableDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aFx; in float aWash;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 uv; out vec4 fx; flat out float wash;
void main() { uv = aUV; fx = aFx; wash = aWash; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.); }`;
/** fx: flash, alpha, dark, how washed. The washes: his golden light, a night sky, ash. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in vec4 fx; flat in float wash; uniform sampler2D uTexture; out vec4 finalColor;
void main() {
  vec4 t = texture(uTexture, uv); vec3 c = t.a > 0. ? t.rgb / t.a : vec3(0.); float l = dot(c, vec3(.3, .55, .15)); int w = int(wash + .5);
  vec3 g = w == 1 ? mix(mix(vec3(.30, .08, .0), vec3(.98, .56, .06), smoothstep(.03, .50, l)), vec3(1., .93, .60), smoothstep(.50, .95, l)) : w == 2 ? mix(vec3(.02, .035, .16), vec3(.16, .30, .74), smoothstep(.1, .9, l)) : vec3(l) * vec3(.80, .92, .92);
  if (w > 0) c = mix(c, g, fx.w);
  c = mix(c * (1. - fx.z), vec3(1., .92, .66), clamp(fx.x, 0., 1.));
  float a = t.a * fx.y; finalColor = vec4(c * a, a);
}`;

const FLOATS = 9, MAX_V = 640;
/** Pieces of one painting: every piece this frame, in one draw. */
class PieceMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly v = new Float32Array(MAX_V * FLOATS);
  private readonly ix = new Uint16Array(MAX_V * 3);
  private readonly vb: Buffer; private readonly ib: Buffer;
  private readonly geometry: Geometry; private readonly shader: Shader;
  private n = 0; private m = 0;
  constructor() {
    this.vb = new Buffer({ data: this.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.ib = new Buffer({ data: this.ix, usage: BufferUsage.INDEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const stride = FLOATS * 4;
    this.geometry = new Geometry({ attributes: {
      aPosition: { buffer: this.vb, format: 'float32x2', stride, offset: 0 }, aUV: { buffer: this.vb, format: 'float32x2', stride, offset: 8 },
      aFx: { buffer: this.vb, format: 'float32x4', stride, offset: 16 }, aWash: { buffer: this.vb, format: 'float32', stride, offset: 32 },
    }, indexBuffer: this.ib });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTexture: Texture.EMPTY.source, uSampler: Texture.EMPTY.source.style } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(r: Renderer): void { linkShader(r, this.shader); }
  paint(t: Texture): void { this.shader.resources.uTexture = t.source; }
  reset(): void { this.n = this.m = 0; }
  add(p: Poly, o: Move): void {
    const k = p.length >> 1, alpha = o.alpha ?? 1;
    if (k < 3 || alpha <= 0.004 || this.n + k > MAX_V) return;
    let cx = 0, cy = 0;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]!; cy += p[i + 1]!; }
    cx /= k; cy /= k;
    const c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0), sx = o.sx ?? 1, sy = o.sy ?? 1, X = cx + (o.x ?? 0), Y = cy + (o.y ?? 0), v = this.v, at = this.n;
    for (let i = 0; i < k; i++) {
      const px = p[i * 2]!, py = p[i * 2 + 1]!, x = (px - cx) * sx, y = (py - cy) * sy, q = (at + i) * FLOATS;
      v[q] = X + x * c - y * s; v[q + 1] = Y + x * s + y * c; v[q + 2] = 0.5 + px / (FACE.x * 2.1); v[q + 3] = 0.5 + py / (FACE.y * 2.1);
      v[q + 4] = o.flash ?? 0; v[q + 5] = alpha; v[q + 6] = o.dark ?? 0; v[q + 7] = o.wash ? o.amount ?? 1 : 0; v[q + 8] = o.wash ?? 0;
    }
    for (let i = 2; i < k; i++) { this.ix[this.m++] = at; this.ix[this.m++] = at + i - 1; this.ix[this.m++] = at + i; }
    this.n += k;
  }
  commit(): void {
    this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.ix.fill(0, this.m); // the rest are empty triangles
    this.vb.update(); this.ib.update();
  }
  destroy(): void { this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}

/** A painting cropped as its card shows it, cut to the frame's opening, with the two number coins left out so they are never covered. */
export function facePicture(img: CanvasImageSource, w: number, h: number, coins = true, whole = false): HTMLCanvasElement {
  const W = 336, H = Math.round((W * FACE.y) / FACE.x), k = W / (FACE.x * 2.1), cv = document.createElement('canvas'), g = cv.getContext('2d')!;
  cv.width = W; cv.height = H;
  g.beginPath(); g.ellipse(W / 2, H / 2, FACE.x * k, FACE.y * k, 0, 0, Math.PI * 2); g.clip();
  if (coins) { const z = Math.max(118 / w, 152 / h) * k; g.drawImage(img, W / 2 - (w * z) / 2, H / 2 - (h * z) / 2, w * z, h * z); }
  else g.drawImage(img, W / 2 - FACE.x * k, H / 2 - FACE.y * k, FACE.x * k * 2, FACE.y * k * 2);
  if (whole) return cv; // a ghost of a card has no numbers to keep clear
  g.globalCompositeOperation = 'destination-out';
  for (const s of [-1, 1]) { g.beginPath(); g.arc(W / 2 + s * 44.3 * k, H / 2 + 49.6 * k, 18.6 * k, 0, Math.PI * 2); g.fill(); }
  return cv;
}

const SPRITES = 14;
export class FableStage {
  /** In front of the cards, and behind them. */
  readonly front = new Container();
  readonly behind = new Container();
  private readonly under = new FireLayer(FABLE_FUEL);
  private readonly back = new FireLayer(FABLE_FUEL);
  private readonly over = new FireLayer(FABLE_FUEL);
  private readonly top = new FireLayer(FABLE_FUEL);
  /** The pieces move with the card, so they stay in its frame. */
  private readonly held = new Container();
  private readonly pieces = { new: new PieceMesh(), skin: new PieceMesh(), old: new PieceMesh() };
  private readonly props = [0, 1, 2].map(() => Array.from({ length: SPRITES }, () => { const s = { shadow: new Sprite(), body: new Sprite(), flash: new Sprite() }; s.flash.blendMode = 'add'; for (const x of [s.shadow, s.body, s.flash]) x.visible = false; return s; }));
  private readonly n = [0, 0, 0];
  readonly sheets: Sheets;
  constructor(tex: (id: Prop) => Texture | undefined) {
    const boxes = this.props.map((l) => { const b = new Container(); for (const s of l) b.addChild(s.shadow, s.body, s.flash); return b; });
    this.behind.addChild(this.under.mesh, boxes[0]!);
    this.held.addChild(this.pieces.old.mesh, this.pieces.new.mesh, this.pieces.skin.mesh);
    this.front.addChild(this.back.mesh, this.held, boxes[1]!, this.over.mesh, boxes[2]!, this.top.mesh);
    const buf = (l: FireLayer): FireBuf => l.buf;
    this.sheets = {
      under: buf(this.under), back: buf(this.back), over: buf(this.over), top: buf(this.top),
      poly: (what, p, m = {}) => this.pieces[what].add(p, m),
      prop: (layer, id, x, y, w, o: PropOpts = {}) => {
        const t = tex(id), i = this.n[layer]!, s = this.props[layer]![i], al = o.alpha ?? 1;
        if (!t || !s || al <= 0.01 || w <= 0) return;
        this.n[layer] = i + 1;
        const h = o.h ?? (w * t.height) / t.width, lift = o.lift ?? 0;
        const put = (e: Sprite, X: number, Y: number, tint: number, a: number): void => {
          e.texture = t; e.visible = a > 0.01; e.anchor.set(o.ax ?? 0.5, o.ay ?? 0.5); e.position.set(X, Y); e.rotation = o.rot ?? 0;
          e.scale.set(1); e.width = w; e.height = h; if (o.flip) e.scale.x = -e.scale.x; e.tint = tint; e.alpha = a;
        };
        put(s.shadow, x + 2 + lift * 0.14, y + 4 + lift * 0.4, 0, al * 0.38 * (1 - Math.min(0.55, lift / 90)));
        put(s.body, x, y, 0xffffff, al);
        put(s.flash, x, y, 0xffffff, al * Math.min(1, o.flash ?? 0));
      },
    };
  }
  /** The two paintings of this play, and its skin. */
  paint(old: Texture, next: Texture, skin?: Texture): void { this.pieces.old.paint(old); this.pieces.new.paint(next); if (skin) this.pieces.skin.paint(skin); }
  begin(): void { this.n.fill(0); for (const l of [this.under, this.back, this.over, this.top]) l.buf.reset(); for (const p of Object.values(this.pieces)) p.reset(); }
  commit(p: Pose): void {
    this.held.position.set(p.x, p.y); this.held.rotation = p.rot; this.held.scale.set(p.s * p.sx, p.s);
    this.props.forEach((l, k) => { for (let i = this.n[k]!; i < SPRITES; i++) { const s = l[i]!; s.shadow.visible = s.body.visible = s.flash.visible = false; } });
    for (const l of [this.under, this.back, this.over, this.top]) l.commit();
    for (const p of Object.values(this.pieces)) p.commit();
  }
  link(r: Renderer): void { this.over.link(r); this.pieces.old.link(r); }
  destroy(): void { for (const l of [this.under, this.back, this.over, this.top]) l.destroy(); for (const p of Object.values(this.pieces)) p.destroy(); this.front.destroy({ children: true }); this.behind.destroy({ children: true }); }
}
