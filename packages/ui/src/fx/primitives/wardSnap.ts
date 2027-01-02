import { Buffer, BufferUsage, CanvasSource, Container, Geometry, Mesh, Shader, type Renderer } from 'pixi.js';
import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { linkShader } from '../shaderPool';
import { BADGE_X, BADGE_Y, PLATES, SNAP_FLOATS, SNAP_MAX_QUADS, SNAP_SHELL_W, SnapBuffer, WardTrail, cardSwell, wardGainEndMs, writeWardSnap, type WardSnapShot } from '../wardSnapDraw';
import { WARD_GAIN_END_MS, WARD_GATHER_MS, WARD_MEET_MS, WARD_SEAT_MS, wardSnapEndMs, type WardSnapMode } from '../wardSnapClock';
import { claimWard, meltSeat, releaseWard } from '../wardSnapLive';
import { unitElement } from '../reactTargets';
import { Nudge } from './nudge';
import { pixiFx } from '../../pixiFx';
import { stageScale, toStage } from '../../stage';
import { CardFollow } from '../../cardFollow';
import { soldSpotOf } from '../../landingSpot';

/**
 * `wardSnap`: a Ward arriving, the shots that carry one from its giver, and a Ward breaking (R-FX-WARD-SNAP-01).
 *
 * COST. A whole effect is ONE mesh on the canvas over the cards (one draw call, one vertex buffer rewritten per frame) and
 * one small mesh of light on the canvas beneath them. The material carries no per-play values, so every play on a canvas
 * shares one shader and one picture; buffers are pooled and stocked behind the load.
 *
 * THE HAND-OVER. The card's own Ward (`WardGlass` in Card.tsx) stays hidden while this draws the forming shell. The forming glass IS that
 * Ward's picture, uncovered, so nothing changes on the frame it seats: this drops its glass and the card shows its own.
 *
 * IT GOES WITH ITS CARD (R-FX-WARD-HELD-01): a forming Ward is worn, so it follows the card into the player's hand (`CardFollow`), on the
 * canvas over it, and finishes there. Sold part way, its glass melts into light and whatever is in the air plays to its end.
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
flat out vec2 sheet;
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
  sheet = vec2(pal, abs(kind - 6.0) < 0.5 ? 1.0 : 0.0); // the picture's quarter: Ward / Resilient, shell / plates
  cell = aUV;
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
flat in vec2 sheet;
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

float fbm(vec2 p) { return cells(p) * 0.55 + cells(p * 2.03 + 7.3) * 0.28 + cells(p * 4.1 + 3.1) * 0.17; }

// The Ward's honeycomb in its picture's own 0..1 space: the middle of the tile 'u' is in (xy), and how near it is to that tile's edge (z).
vec3 tile(vec2 u) {
  const float R = 1.0 / (7.0 * 1.7320508);
  vec2 p = ((u - 0.5) / R * vec2(1.0, 1.2826)).yx;
  vec2 r = vec2(3.0, 1.7320508), a = mod(p, r) - r * 0.5, b = mod(p - r * 0.5, r) - r * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b, q = abs(g);
  return vec3((p - g).yx * R / vec2(1.0, 1.2826), 0.8660254 - max(dot(q, vec2(0.8660254, 0.5)), q.y));
}
// The forming glass: the card's own finished Ward, uncovered tile by tile from the foot of the rim to its top, its honeycomb lit where it is new.
vec4 glass(vec4 tex, vec2 c, float front, float alpha, float white, float gone) {
  const float SOFT = 0.28, WIDE = 0.235;
  vec2 p = (c - 0.5) / vec2(0.4459, 0.4553);
  float r = length(p), n = fbm(p * 2.6 + 4.0);
  vec3 t = tile(c);
  vec2 m = t.xy / vec2(0.4459, 0.4553);
  float at = clamp(abs(atan(m.x, m.y + 0.0001)) / 3.14159265 * 0.84 + (1.0 - min(length(m), 1.0)) * 0.1 + hash2(floor(m * 40.0)) * 0.05, 0.0, 1.0);
  float f = front * (1.0 + SOFT * 2.0) - SOFT, on = 1.0 - smoothstep(f - SOFT, f + SOFT * 0.35, at);
  float d = (at - f + SOFT * 0.55) / WIDE, late = 1.0 - smoothstep(0.75, 1.0, front), edge = exp(-d * d) * smoothstep(0.0, 0.05, on) * (1.0 - smoothstep(0.9, 1.0, front));
  float line = exp(-t.z * t.z * 420.0) + 0.35 * exp(-t.z * t.z * 40.0);
  float lit = (line * 0.95 * (edge * 0.72 + 0.12 * on * late) + edge * 0.53) * (1.0 - smoothstep(0.985, 1.005, r)) * (1.0 - 0.6 * white);
  vec4 q = tex * on;
  q.rgb = mix(q.rgb, vec3(q.a), white);
  q = mix(q, vec4(pal > 0.5 ? vec3(1.0, 0.96, 0.9) : vec3(0.93, 0.98, 1.0), 1.0) * tex.a * on, white * 0.45);
  vec3 hue = pal > 0.5 ? mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.82, 0.58), edge * edge) : mix(vec3(0.3, 0.6, 1.0), vec3(0.62, 0.84, 1.0), edge * edge);
  q.rgb += hue * lit * (1.0 - q.a * 0.35);
  q.a = min(1.0, q.a + lit * 0.35);
  return q * alpha * (gone <= 0.0 ? 1.0 : smoothstep(gone * 1.25 - 0.2, gone * 1.25, n + 0.02));
}
// Mist: long thin threads that tear apart as they age, with nothing left at the edges. 'p': along, across.
vec4 mist(vec2 p, float age, float alpha) {
  float y = p.y + (fbm(vec2(p.x * 5.0 + seed, age * 1.2 + seed)) - 0.5) * 0.9 * age;
  float body = pow(max(0.0, 1.0 - y * y), 2.6);
  float th = fbm(vec2(p.x * 4.2 + seed * 3.0, y * 2.1 + seed + age * 1.1)), fine = fbm(vec2(p.x * 10.0 + seed, y * 5.0 + seed * 2.0 + age));
  float d = body * (0.15 + 1.1 * smoothstep(0.28, 0.85, th)) * (0.7 + 0.45 * fine);
  float a = smoothstep(age * 0.5, age * 0.5 + 1.05, d) * pow(max(0.0, 1.0 - age), 0.9) * alpha * (1.0 - smoothstep(0.7, 1.0, abs(p.y)));
  float h = clamp(d * 1.5 - age * 0.35, 0.0, 1.0);
  vec3 c = pal > 0.5 ? mix(vec3(0.95, 0.34, 0.1), vec3(1.0, 0.82, 0.58), h) : mix(vec3(0.2, 0.48, 0.98), vec3(0.66, 0.86, 1.0), h);
  return vec4(c * a, a * 0.86);
}

void main() {
  int k = int(kind + 0.5);
  vec2 inside = k == 8 ? clamp(cell, 0.003, 0.997) : cell; // the glass is drawn a little past its picture
  vec4 tex = texture(uShell, (inside + sheet) * 0.5); // read outside the branch: its mip level needs the neighbours
  float heat = look.x, alpha = look.y, add = look.z;
  alpha *= smoothstep(20.0, 27.0, length(vec2(abs(from.x) - ${BADGE_X}.0, from.y - ${BADGE_Y}.0))); // round the stat badges
  if (k == 8) { finalColor = glass(tex, inside, heat, alpha, clamp(add, 0.0, 1.0), more.x); return; }
  if (k == 9) { finalColor = mist(uv, more.x, alpha); return; }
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
    kind: 'enum', label: 'Moment', group: 'Shape', options: ['gain', 'shots', 'break', 'melt'] as const, default: 'gain', essential: true,
    help: 'Gain: light spirals in from all around, the glass fills tile by tile behind two lights, grows a little too big and snaps down into place. Shots: the light that carries a Ward from its giver. Break: the shell bursts. Melt: the Ward of a sold minion turns to light.',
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
  private whole = false;
  private moved = false;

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
    if (this.whole) { this.whole = false; vertices.update(quads.data.byteLength); } else if (floats > 0) vertices.update(floats * 4);
  }

  hide(): void { this.mesh.visible = false; }
  /** Onto another canvas, or back. Each canvas has a copy of the buffer of its own, which missed every frame drawn on the other: the next one
   *  is sent whole, and a body that has been there is not used again (its old light stood round the next Ward). */
  into(parent: Container): void { parent.addChild(this.mesh); this.whole = this.moved = true; }

  release(): void {
    this.mesh.removeFromParent();
    this.mesh.destroy(); // never its geometry or shader: both are shared or pooled
    if (!this.moved && bodies[this.half].length < BODY_POOL_MAX) bodies[this.half].push(this.body);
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

class WardSnapInstance implements FxInstance<WardSnapParams> {
  private t = 0;
  private placed = false;
  private over = false;
  private gone = false;
  private checked = 0;
  private readonly mode: WardSnapMode;
  /** A Ward arriving. */
  private readonly arrives: boolean;
  private readonly uid: string | null;
  private readonly shot: WardSnapShot;
  private seat = { w: SNAP_SHELL_W * 0.93, dx: 0, dy: 0 };
  private readonly top: HalfMesh;
  private light: HalfMesh | null = null;
  private below: Container | null = null;
  private unmountBelow: (() => void) | null = null;
  private swell: Nudge | null = null;
  /** The card a forming Ward goes with, and where the shell sits from the middle of its frame (CSS px on the level card). */
  private follow: CardFollow | null = null;
  private fx = 0;
  private fy = 0;
  private fw = 0;
  /** The canvas over the card in the player's hand, while it is there. */
  private high: Container | null = null;
  private unmountHigh: (() => void) | null = null;
  private giver: string | null = null;
  private readonly owner: { cancel?: () => void } = {};

  constructor(private readonly ctx: FxContext, params: WardSnapParams) {
    this.mode = params.mode;
    this.arrives = this.mode === 'gain';
    if (this.arrives) this.owner.cancel = () => this.stop();
    this.uid = ctx.uids?.target ?? null;
    const melts = this.mode === 'melt' ? meltSeat(this.uid) : null;
    const unit = this.uid && !melts ? unitElement(this.uid) : null;
    const card = unit ? (unit.matches('.card') ? unit : unit.querySelector<HTMLElement>('.card')) : null;
    const k = stageScale() || 1;
    if (unit && card) {
      const c = card.getBoundingClientRect();
      if (c.width > 0) this.seat = shellSeat(unit.getBoundingClientRect(), c, k);
    }
    this.shot = {
      mode: this.mode, x: 0, y: 0, k: this.seat.w / SNAP_SHELL_W, resilient: params.resilient || melts?.resilient === true || card?.classList.contains('rwcard') === true,
      seated: false, aim: Math.PI / 2, sx: 0, sy: 0, lead: true,
      tilt: melts?.tilt ?? 0, sold: -1, trail: null,
    };
    if (melts) { this.seat = { w: toStage(melts.w), dx: 0, dy: 0 }; this.shot.k = this.seat.w / SNAP_SHELL_W; }
    if (this.arrives) this.hold(unit);
    this.top = new HalfMesh('over', ctx.container);
    if (pixiFx.rendererFor('under')) { // without that canvas (a phone early in a run) it simply lights no board
      this.below = new Container();
      if (k !== 1) this.below.scale.set(k); // the same stage scale `playDef` gives the rest
      this.unmountBelow = pixiFx.mountLayer(this.below, 'under');
      this.light = new HalfMesh('under', this.below);
    }
    const layerOnly = this.mode === 'break' && params.resilient; // a plain Ward still stands under it: show that at once
    if (this.uid && this.mode !== 'shots' && !melts) claimWard(this.uid, this.owner, layerOnly ? 0 : this.mode === 'break' ? BROKEN_HOLD_MS : HOLD_MS);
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

  /** Take hold of the card the forming Ward goes with. */
  private hold(unit: HTMLElement | null): boolean {
    const f = CardFollow.of(unit);
    if (!f) return false;
    f.worn = true;
    this.follow = f;
    const w = f.card.offsetWidth;
    this.fw = w * 1.481 * 0.73 * 1.05;
    this.fx = w * 0.502555 - w / 2 - f.mid.x;
    this.fy = w * 0.44645 + 8 - f.card.offsetHeight / 2 - f.mid.y;
    this.shot.trail ??= new WardTrail();
    return true;
  }

  /** Where its card is this frame. False when there is nothing more to draw. */
  private ride(): boolean {
    const { shot } = this;
    let f = this.follow;
    if (!f) return true;
    if (shot.sold < 0) {
      f.update();
      if (f.gone && !(this.uid && this.hold(unitElement(this.uid)))) { // a row that is built again hands its card over
        if (!soldSpotOf(this.uid)) return false;
        this.letGo();
      }
      f = this.follow!;
      const { now } = f;
      const c = Math.cos(now.tilt) * now.s;
      const s = Math.sin(now.tilt) * now.s;
      shot.x = toStage(now.x) + this.fx * c - this.fy * s;
      shot.y = toStage(now.y) + this.fx * s + this.fy * c;
      shot.k = (this.fw * now.s) / SNAP_SHELL_W;
      shot.tilt = now.tilt;
      this.lift(f.card.classList.contains('dragsrc') && !f.gone || f.gone && !!this.high);
    }
    shot.trail?.add(this.t, shot.x, shot.y, shot.k);
    return true;
  }

  /** Its minion was sold while it formed: nothing new starts, and what is in the air plays on. */
  private letGo(): void {
    this.shot.sold = this.t;
    this.swell?.stop();
    if (this.uid && !this.shot.seated) releaseWard(this.uid, this.owner);
  }

  /** The held card is drawn over the usual canvas: what it wears goes onto the one above that, and back. */
  private lift(up: boolean): void {
    if (up === !!this.high) return;
    if (up) {
      this.high = new Container();
      this.high.scale.set(stageScale() || 1);
      this.top.into(this.high);
      this.unmountHigh = pixiFx.mountLayer(this.high, 'above');
      return;
    }
    this.top.into(this.ctx.container);
    this.drop();
  }
  private drop(): void { this.unmountHigh?.(); this.unmountHigh = null; this.high?.destroy(); this.high = null; }

  private place(x: number, y: number): void {
    this.placed = true;
    if (this.follow) return;
    this.shot.x = x + this.seat.dx;
    this.shot.y = y + this.seat.dy;
  }

  /** With no attacker to name, the blow comes from across the table. */
  private facing(y: number): number { return y * (stageScale() || 1) < window.innerHeight / 2 ? Math.PI / 2 : -Math.PI / 2; }

  update(dtMs: number): void {
    this.t += dtMs;
    if (this.over || !this.placed) return;
    // Shots that have landed are spent light: what is left of it dies on its own.
    if (this.uid && this.shot.sold < 0 && (this.arrives || (this.mode === 'shots' && this.t < WARD_MEET_MS)) && this.t - this.checked >= CHECK_MS) {
      this.checked = this.t;
      const el = unitElement(this.uid);
      if (!el && !this.follow && this.arrives && soldSpotOf(this.uid)) this.letGo();
      else if ((!el && !this.follow) || (el?.classList.contains('dying') && !el.classList.contains('rising'))) { this.finish(); return; }
    }
    if (this.giver && this.t >= WARD_GATHER_MS + 300) this.releaseGiver();
    if (this.arrives && !this.shot.seated && this.shot.sold < 0 && this.t >= WARD_SEAT_MS) {
      this.shot.seated = true;
      if (this.uid) releaseWard(this.uid, this.owner);
    }
    this.swell?.at(this.t);
    if (!this.ride()) { this.finish(); return; }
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

  isComplete(): boolean { return this.over || this.t >= (this.arrives ? wardGainEndMs(this.shot.sold) : wardSnapEndMs(this.mode)); }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.finish(); // before the meshes go back
    this.releaseGiver();
    this.top.release();
    this.drop();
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
