import { Buffer, BufferUsage, CanvasSource, Container, Geometry, Mesh, Shader, type Renderer } from 'pixi.js';
import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { linkShader } from '../shaderPool';
import { BADGE_X, BADGE_Y, PLATES, SNAP_FLOATS, SNAP_MAX_QUADS, SNAP_SHELL_W, SnapBuffer, cardSwell, writeWardSnap, type WardSnapShot } from '../wardSnapDraw';
import { WARD_GAIN_END_MS, WARD_GATHER_MS, WARD_MEET_MS, wardSeatMs, wardSnapEndMs, type WardSnapMode } from '../wardSnapClock';
import { claimWard, releaseWard } from '../wardSnapLive';
import { unitElement } from '../reactTargets';
import { Nudge } from './nudge';
import { pixiFx } from '../../pixiFx';
import { stageScale } from '../../stage';

/**
 * `wardSnap`: a Ward arriving, the shots that carry one from its giver, and a Ward breaking (R-FX-WARD-SNAP-01).
 *
 * COST. A whole effect is ONE mesh on the canvas over the cards (one draw call, one vertex buffer rewritten per frame) and
 * one small mesh of light on the canvas beneath them. The material carries no per-play values, so every play on a canvas
 * shares one shader and one picture; buffers are pooled and stocked behind the load.
 *
 * THE HAND-OVER. The card's own Ward (`WardGlass` in Card.tsx) stays hidden while this draws the forming shell. The frame
 * the shell seats, this drops its shell and the card shows its own, both under a white flash, and only the flash fades.
 */

const VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
in vec4 aLook;
in vec4 aMore;
in vec2 aFrom;
out vec2 from;
out vec2 uv;
out vec2 cell;
flat out float kind;
flat out float pal;
flat out float seed;
out vec3 look;
out vec2 more;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  uv = aUV; from = aFrom;
  kind = aLook.x; look = aLook.yzw;
  more = aMore.xy; pal = aMore.z; seed = aMore.w;
  cell = (aUV + vec2(pal, abs(kind - 6.0) < 0.5 ? 1.0 : 0.0)) * 0.5; // the picture's quarter: Ward / Resilient, shell / plates
}
`;

// Output is premultiplied, and `add` takes alpha away, so a glow brightens what is under it without a second blend mode.
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
in vec2 cell;
in vec2 from;
flat in float kind;
flat in float pal;
flat in float seed;
in vec3 look;
in vec2 more;
uniform sampler2D uShell;
out vec4 finalColor;

vec3 ramp(float h) {
  bool r = pal > 0.5;
  h = clamp(h, 0.0, 1.0) * 4.0;
  vec3 c = mix(r ? vec3(0.220, 0.035, 0.008) : vec3(0.016, 0.086, 0.247), r ? vec3(0.753, 0.188, 0.047) : vec3(0.078, 0.314, 0.741), clamp(h, 0.0, 1.0));
  c = mix(c, r ? vec3(1.0, 0.490, 0.133) : vec3(0.247, 0.616, 1.0), clamp(h - 1.0, 0.0, 1.0));
  c = mix(c, r ? vec3(1.0, 0.812, 0.541) : vec3(0.714, 0.886, 1.0), clamp(h - 2.0, 0.0, 1.0));
  return mix(c, r ? vec3(1.0, 0.980, 0.941) : vec3(1.0), clamp(h - 3.0, 0.0, 1.0));
}
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Light in uneven runs along a line.
float flow(float x, float seed) {
  x = x * 9.0 + seed * 5.0;
  float i = floor(x), f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}
float hash2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cells(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + 1.0), f.x), f.y);
}
// Cloudy noise that fills 0..1.
float cloud(vec2 p) { return clamp((cells(p) * 0.64 + cells(p * 2.0 + 7.3) * 0.26 + cells(p * 4.0 + 3.1) * 0.1 - 0.14) / 0.72, 0.0, 1.0); }

void main() {
  int k = int(kind + 0.5);
  vec4 tex = texture(uShell, cell); // read outside the branch: its mip level needs the neighbours
  float heat = look.x, alpha = look.y, add = look.z;
  alpha *= smoothstep(20.0, 27.0, length(vec2(abs(from.x) - ${BADGE_X}.0, from.y - ${BADGE_Y}.0))); // round the stat badges
  if (k == 4) { // the whole shell's picture, white hot by 'heat'
    finalColor = vec4(mix(tex.rgb, vec3(tex.a), clamp(heat, 0.0, 1.0)), tex.a) * alpha;
    return;
  }
  if (k == 6) { // one plate of it, with a lit edge
    float edge = 1.0 - smoothstep(0.0, 2.6, more.x);
    vec3 c = mix(tex.rgb, ramp(0.97) * tex.a, clamp(heat, 0.0, 1.0));
    c = mix(c, ramp(0.62) * tex.a, edge * 0.6);
    finalColor = vec4(c, tex.a) * alpha;
    return;
  }
  float d = length(uv), a = 0.0;
  vec3 c = vec3(1.0);
  if (k == 0) { // glow
    a = exp(-d * d * 4.2) * (1.0 - smoothstep(0.7, 1.0, d));
    c = ramp(heat);
  } else if (k == 1) { // spark
    float t = uv.x * 0.5 + 0.5;
    float y = abs(uv.y) / mix(0.12, 1.0, t * t);
    a = (1.0 - smoothstep(0.25, 1.0, y)) * smoothstep(0.0, 0.35, t) * (1.0 - smoothstep(0.86, 1.0, t));
    c = ramp(heat * mix(0.45, 1.0, t) + 0.3 * (1.0 - smoothstep(0.0, 0.5, y)) * t);
  } else if (k == 2) { // a true oval ring, softer inside than out
    float q = d - 1.0;
    q /= q < 0.0 ? more.x : more.y;
    float v = exp(-q * q);
    a = v * (1.0 - smoothstep(1.4, 1.5, d));
    c = pal > 0.5 ? mix(vec3(1.0, 0.431, 0.118), vec3(1.0, 0.910, 0.745), v * v * v) : mix(vec3(0.275, 0.588, 1.0), vec3(0.882, 0.949, 1.0), v * v * v);
  } else if (k == 7) { // a torn wisp: age (more.x) eats holes in it from the edges in
    vec2 p = uv * more.y * 1.6 + seed * vec2(3.7, 7.3) + vec2(0.0, more.x * 1.9);
    float n = cloud(p + (cells(p * 1.7 + 5.0) - 0.5) * 1.2);
    float f = cells(uv * more.y * 8.8 + seed * 5.0);
    float v = ((1.0 - d) * 1.2 + (n - 0.5) * 1.3 + (f - 0.5) * 0.16 - more.x * 1.45) * (1.0 - smoothstep(0.75, 1.0, d));
    a = smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.42, 0.8, more.x));
    c = ramp(clamp(v * 0.85, 0.0, 0.6) + heat * 0.52 - 0.07);
  } else { // a strand of light: hot core, soft halo
    float y = abs(uv.y);
    float run = 0.55 + 0.75 * smoothstep(0.35, 0.75, flow(uv.x * 0.6, more.x));
    float core = exp(-y * y * 26.0), halo = exp(-y * y * 4.5) * (1.0 - smoothstep(0.6, 1.0, y));
    a = min((core + halo * 0.42) * run, 1.0);
    c = ramp(heat * 0.55 + 0.45 * core * run);
  }
  a *= alpha;
  finalColor = vec4(c * a, a * (1.0 - add));
}
`;

// ── the picture: the card Ward's own look, whole and in plates ──────────────────────────────────────────────────────
// `ward-shells.webp` is the game's own `.wardglass` (blue, and orange for a Resilient Ward) captured from its CSS, so the
// shell this builds is the shell the card then wears. The plates are painted here, in the same outline.
const CELL_W = 400;
const CELL_H = 503;
const SHELLS_URL = `${import.meta.env.BASE_URL}fx/ward-shells.webp`;
let sheet: HTMLCanvasElement | null = null;
let ready: Promise<void> | null = null;

function paintPlates(g: CanvasRenderingContext2D, x: number, hi: string, mid: string, lo: string): void {
  g.save();
  g.translate(x, CELL_H);
  g.save();
  g.beginPath();
  g.ellipse(CELL_W / 2, CELL_H / 2, CELL_W * 0.4446, CELL_H * 0.4545, 0, 0, Math.PI * 2);
  g.clip();
  PLATES.forEach((p, i) => {
    const cx = p.cx * CELL_W;
    const cy = p.cy * CELL_H;
    const r = Math.abs(p.v[0]![0] * CELL_W - cx) * 1.16;
    const v = 0.9 + 0.2 * ((i * 0.618) % 1);
    const outline = (s: number): void => {
      g.beginPath();
      p.v.forEach(([a, b], q) => { const px = cx + (a * CELL_W - cx) * s; const py = cy + (b * CELL_H - cy) * s; if (q) g.lineTo(px, py); else g.moveTo(px, py); });
      g.closePath();
    };
    const fill = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    fill.addColorStop(0, `rgba(${hi},${0.62 * v})`);
    fill.addColorStop(0.45, `rgba(${mid},${0.42 * v})`);
    fill.addColorStop(1, `rgba(${lo},${0.56 * v})`);
    outline(1);
    g.fillStyle = fill;
    g.fill();
    outline(0.95);
    g.lineWidth = 1.9;
    g.strokeStyle = `rgba(${hi},.75)`;
    g.stroke();
  });
  g.restore();
  g.beginPath();
  g.ellipse(CELL_W / 2, CELL_H / 2, CELL_W * 0.441, CELL_H * 0.4517, 0, 0, Math.PI * 2);
  g.lineWidth = 3.6;
  g.strokeStyle = `rgba(${hi},.95)`;
  g.stroke();
  g.restore();
}

function shellSheet(): HTMLCanvasElement {
  if (sheet) return sheet;
  const made = document.createElement('canvas');
  made.width = CELL_W * 2;
  made.height = CELL_H * 2;
  sheet = made;
  const g = made.getContext('2d');
  if (!g) return made;
  paintPlates(g, 0, '205,232,255', '70,155,255', '14,74,196');
  paintPlates(g, CELL_W, '255,224,170', '255,122,40', '186,42,6');
  ready = new Promise((done) => {
    const img = new Image();
    img.onload = () => { g.drawImage(img, 0, 0, CELL_W * 2, CELL_H); materials.get('over')?.picture.update(); done(); };
    img.onerror = () => done();
    img.src = SHELLS_URL;
  });
  return made;
}

type Half = 'over' | 'under';
interface Material { shader: Shader; picture: CanvasSource }
/** One material per canvas: each is its own GL context. Only the one over the cards ever draws the picture. */
const materials = new Map<Half, Material>();

function material(half: Half): Material {
  let m = materials.get(half);
  if (m) return m;
  let resource: HTMLCanvasElement;
  if (half === 'over') resource = shellSheet();
  else { resource = document.createElement('canvas'); resource.width = resource.height = 1; }
  const picture = new CanvasSource({ resource, autoGenerateMipmaps: half === 'over', scaleMode: 'linear', autoGarbageCollect: false });
  m = { picture, shader: Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uShell: picture } }) };
  materials.set(half, m);
  return m;
}

interface Body { quads: SnapBuffer; vertices: Buffer; geometry: Geometry }
const bodies: Record<Half, Body[]> = { over: [], under: [] };
const BODY_POOL_MAX = 14;
/** A full board warded at once builds nothing mid-fight. */
const BODY_PREWARM = 7;
const STRIDE = SNAP_FLOATS * 4;
let indices: Uint32Array | null = null;

function quadIndices(): Uint32Array {
  if (indices) return indices;
  indices = new Uint32Array(SNAP_MAX_QUADS * 6);
  for (let i = 0; i < SNAP_MAX_QUADS; i++) indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  return indices;
}

function makeBody(): Body {
  const quads = new SnapBuffer();
  const vertices = new Buffer({ data: quads.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
  const at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer: vertices, format, stride: STRIDE, offset });
  const geometry = new Geometry({
    attributes: { aPosition: at(0, 'float32x2'), aUV: at(8, 'float32x2'), aLook: at(16, 'float32x4'), aMore: at(32, 'float32x4'), aFrom: at(48, 'float32x2') },
    indexBuffer: quadIndices(),
  });
  return { quads, vertices, geometry };
}

/** Paint the picture, link the material and stock the buffers for one canvas, behind the load. */
export function prewarmWardSnap(renderer: Renderer | null, half: Half): void | Promise<void> {
  if (!renderer || typeof document === 'undefined') return;
  const m = material(half);
  linkShader(renderer, m.shader);
  while (bodies[half].length < BODY_PREWARM) bodies[half].push(makeBody());
  if (half === 'over' && ready) return ready.then(() => { try { renderer.texture.initSource(m.picture); } catch { /* the first Ward uploads it */ } });
}

/** Forget what was built against canvases that are going away (`resetShaderPools`' contract: dropped, not destroyed). */
export function resetWardSnapPools(): void {
  materials.clear();
  bodies.over = [];
  bodies.under = [];
}

const SPECS = {
  mode: {
    kind: 'enum', label: 'Moment', group: 'Shape', options: ['gain', 'rim', 'shots', 'break'] as const, default: 'gain', essential: true,
    help: 'Gain: the shell grows out of the chest with its ring, too big, and snaps down into place. Rim: the calm one, for a minion that gives itself Ward: two lights run up its rim and the glass fills in behind them. Shots: the light that carries a Ward from its giver. Break: the shell bursts.',
  },
  resilient: {
    kind: 'toggle', label: 'Resilient', group: 'Shape', default: false,
    help: 'Draw it in the orange of a Resilient Ward. In a game a gain reads this off the minion. On a break it is the orange layer alone: the plain Ward under it stays.',
  },
} satisfies FxParamSpecs;

type WardSnapParams = ParamsOf<typeof SPECS>;

class HalfMesh {
  private readonly body: Body;
  private readonly mesh: Mesh<Geometry, Shader>;

  constructor(private readonly half: Half, parent: Container) {
    this.body = bodies[half].pop() ?? makeBody();
    this.mesh = new Mesh({ geometry: this.body.geometry, shader: material(half).shader });
    this.mesh.visible = false;
    parent.addChild(this.mesh);
  }

  draw(t: number, s: WardSnapShot): void {
    const { quads, vertices } = this.body;
    writeWardSnap(quads, this.half, t, s);
    this.mesh.visible = quads.quads > 0;
    const floats = quads.finish();
    if (floats > 0) vertices.update(floats * 4);
  }

  hide(): void { this.mesh.visible = false; }

  release(): void {
    this.mesh.removeFromParent();
    this.mesh.destroy(); // never its geometry or shader: both are shared or pooled
    if (bodies[this.half].length < BODY_POOL_MAX) bodies[this.half].push(this.body);
    else this.body.geometry.destroy(true);
  }
}

const SWELL_FRAMES = 60;
/** PURE: the warded card's own swell and give, as keyframes over the whole arrival. It ends exactly at rest. */
export function swellFrames(): Keyframe[] {
  return Array.from({ length: SWELL_FRAMES + 1 }, (_, i) => {
    const u = i / SWELL_FRAMES;
    const rest = u < 0.9 ? 1 : (1 - u) / 0.1;
    return { offset: u, transform: `scale(${(1 + (cardSwell(u * WARD_GAIN_END_MS) - 1) * rest).toFixed(4)})` };
  });
}

/** Where the card's shell sits: its width, and its centre against the unit's own centre (stage px). The numbers are the
 *  `.wardglass` rule's (styles.css), which a Taunt minion and a Resilient Ward share. */
export function shellSeat(unit: DOMRect, card: DOMRect, k: number): { w: number; dx: number; dy: number } {
  const w = card.width / k;
  return {
    w: w * 1.481 * 0.73 * 1.05,
    dx: (card.left - unit.left - unit.width / 2) / k + w * 0.502555,
    dy: (card.top - unit.top - unit.height / 2) / k + w * 0.44645 + 8,
  };
}

/** Givers whose gathering light is already being drawn: one play draws it for everything that giver hands out at once. */
const giving = new Set<string>();
/** How often a play checks that its minion is still standing. */
const CHECK_MS = 40;
/** The longest a card's own Ward can wait on a play, whatever happens to it (real ms). */
const HOLD_MS = 2500;
const BROKEN_HOLD_MS = 1200;

/** How much larger than at rest a card still landing on the board is drawn (the `popin` drop starts at 1.28). The calm Ward is
 *  never bigger than its seat, so it is sized for the card at rest; the big one is meant to be too big and snaps down anyway. */
function landing(card: HTMLElement): number {
  if (!card.classList.contains('popin')) return 1;
  const s = new DOMMatrixReadOnly(getComputedStyle(card).transform).a;
  return s > 1 ? s : 1;
}

class WardSnapInstance implements FxInstance<WardSnapParams> {
  private t = 0;
  private placed = false;
  private over = false;
  private gone = false;
  private checked = 0;
  private readonly mode: WardSnapMode;
  private readonly end: number;
  /** A Ward arriving, either way. */
  private readonly arrives: boolean;
  private readonly uid: string | null;
  private readonly shot: WardSnapShot;
  private seat = { w: SNAP_SHELL_W * 0.93, dx: 0, dy: 0 };
  private readonly top: HalfMesh;
  private light: HalfMesh | null = null;
  private below: Container | null = null;
  private unmountBelow: (() => void) | null = null;
  private swell: Nudge | null = null;
  private giver: string | null = null;
  private readonly owner: { cancel?: () => void } = {};

  constructor(ctx: FxContext, params: WardSnapParams) {
    this.mode = params.mode;
    this.end = wardSnapEndMs(this.mode);
    this.arrives = this.mode === 'gain' || this.mode === 'rim';
    if (this.arrives) this.owner.cancel = () => this.stop();
    this.uid = ctx.uids?.target ?? null;
    const unit = this.uid ? unitElement(this.uid) : null;
    const card = unit ? (unit.matches('.card') ? unit : unit.querySelector<HTMLElement>('.card')) : null;
    const k = stageScale() || 1;
    if (unit && card) {
      const c = card.getBoundingClientRect();
      if (c.width > 0) this.seat = shellSeat(unit.getBoundingClientRect(), c, this.mode === 'rim' ? k * landing(card) : k);
    }
    this.shot = {
      mode: this.mode, x: 0, y: 0, k: this.seat.w / SNAP_SHELL_W, resilient: params.resilient || card?.classList.contains('rwcard') === true,
      seated: false, aim: Math.PI / 2, sx: 0, sy: 0, lead: true,
    };
    this.top = new HalfMesh('over', ctx.container);
    if (pixiFx.rendererFor('under')) { // without that canvas (a phone early in a run) it simply lights no board
      this.below = new Container();
      if (k !== 1) this.below.scale.set(k); // the same stage scale `playDef` gives the rest
      this.unmountBelow = pixiFx.mountLayer(this.below, 'under');
      this.light = new HalfMesh('under', this.below);
    }
    const layerOnly = this.mode === 'break' && params.resilient; // a plain Ward still stands under it: show that at once
    if (this.uid && this.mode !== 'shots') claimWard(this.uid, this.owner, layerOnly ? 0 : this.mode === 'break' ? BROKEN_HOLD_MS : HOLD_MS);
    if (this.uid && layerOnly) releaseWard(this.uid, this.owner);
    if (this.mode === 'gain' && unit) this.swell = new Nudge(unit, swellFrames(), WARD_GAIN_END_MS, 0, true);
  }

  setHead(x: number, y: number): void {
    if (this.mode === 'shots') return;
    if (!this.placed && this.mode === 'break') this.shot.aim = this.facing(y);
    this.place(x, y);
  }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    if (this.mode === 'break') { if (Math.hypot(sx - tx, sy - ty) > 1) this.shot.aim = Math.atan2(sy - ty, sx - tx); return; }
    if (this.mode !== 'shots') return;
    if (!this.placed) {
      const key = `${Math.round(sx / 8)},${Math.round(sy / 8)}`;
      if (giving.has(key)) this.shot.lead = false;
      else { giving.add(key); this.giver = key; }
    }
    this.place(tx, ty);
    this.shot.sx = (sx - this.shot.x) / this.shot.k;
    this.shot.sy = (sy - this.shot.y) / this.shot.k;
  }

  private place(x: number, y: number): void {
    this.placed = true;
    this.shot.x = x + this.seat.dx;
    this.shot.y = y + this.seat.dy;
  }

  /** With no attacker to name, the blow comes from across the table. */
  private facing(y: number): number { return y * (stageScale() || 1) < window.innerHeight / 2 ? Math.PI / 2 : -Math.PI / 2; }

  update(dtMs: number): void {
    this.t += dtMs;
    if (this.over || !this.placed) return;
    // Shots that have landed are spent light: what is left of it dies on its own.
    if (this.uid && this.mode !== 'break' && (this.arrives || this.t < WARD_MEET_MS) && this.t - this.checked >= CHECK_MS) {
      this.checked = this.t;
      const el = unitElement(this.uid);
      if (!el || (el.classList.contains('dying') && !el.classList.contains('rising'))) { this.finish(); return; }
    }
    if (this.giver && this.t >= WARD_GATHER_MS + 300) this.releaseGiver();
    if (this.arrives && !this.shot.seated && this.t >= wardSeatMs(this.mode)) {
      this.shot.seated = true;
      if (this.uid) releaseWard(this.uid, this.owner);
    }
    this.swell?.at(this.t);
    this.top.draw(this.t, this.shot);
    this.light?.draw(this.t, this.shot);
  }

  /** Nothing more is drawn, from this frame: the play itself may be kept a little longer by whoever started it. */
  private stop(): void {
    this.over = true;
    this.swell?.stop();
    this.top.hide();
    this.light?.hide();
  }

  private finish(): void {
    this.stop();
    if (this.uid) releaseWard(this.uid, this.owner, this.mode === 'break');
  }

  private releaseGiver(): void { if (this.giver) giving.delete(this.giver); this.giver = null; }

  setParams(next: WardSnapParams): void { this.shot.resilient = next.resilient; }

  isComplete(): boolean { return this.over || this.t >= this.end; }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.finish(); // before the meshes go back
    this.releaseGiver();
    this.top.release();
    this.light?.release();
    this.unmountBelow?.();
    this.below?.destroy({ children: true });
  }
}

export const wardSnapPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'wardSnap',
  params: SPECS,
  spawn: (ctx, params) => new WardSnapInstance(ctx, params),
};

registerPrimitive(wardSnapPrimitive as FxPrimitive);
