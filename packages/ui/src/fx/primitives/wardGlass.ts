import { Buffer, BufferUsage, CanvasSource, Container, Geometry, Mesh, Shader, type Renderer } from 'pixi.js';
import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { linkShader } from '../shaderPool';
import { ART_CARD_W, FLOATS_PER_VERTEX, GlassBuffer, MAX_QUADS, SHELL_H, SHELL_W, SHOVE_MS, runePose, shoveAt, writeWardTendril } from '../wardGlassDraw';
import { WARD_BURST_MS, wardEndMs, wardHitMs } from '../wardClock';
import { takeWardShot, type StagedShot, type WardShot } from '../wardShots';
import { unitElement } from '../reactTargets';
import { claimPop, releasePop } from './react';
import { pixiFx } from '../../pixiFx';
import { stageScale } from '../../stage';

/**
 * `wardGlass`: Mirror Sheen's attack (R-MIRROR-TENDRIL-FX-01). The broken Ward's glass floats in front of its minion
 * while its energy charges the rune, then the rune's tendril carries the glass into the enemy.
 *
 * COST. The whole shot (glass, wisps, tendril, sparkles, flashes) is ONE mesh: one draw call and one vertex buffer
 * rewritten per frame. The light it throws on the board is a second mesh of a few quads, on the existing canvas beneath
 * the cards. The material carries no per-shot values, so every shot on a canvas shares one shader; buffers are pooled.
 *
 * A shot has three places (the minion, the rune, the enemy) and its own timing, more than a def's two anchors can say.
 * The launcher stages them by the pair of minions (`stageWardShot`) right before it plays the def.
 */

const VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
in vec4 aLook;
in vec4 aMore;
out vec2 uv;
flat out float kind;
out vec3 look;
out vec4 more;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  uv = aUV;
  kind = aLook.x; look = aLook.yzw;
  more = aMore;
}
`;

// Output is premultiplied, and `add` takes alpha away, so a glow brightens what is under it without a second blend mode.
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
flat in float kind;
in vec3 look;
in vec4 more;
uniform sampler2D uShell;
out vec4 finalColor;

const vec3 C0 = vec3(0.027, 0.059, 0.200);
const vec3 C1 = vec3(0.141, 0.314, 0.863);
const vec3 C2 = vec3(0.247, 0.824, 1.000);
const vec3 C3 = vec3(0.769, 0.925, 1.000);
vec3 ramp(float h) {
  h = clamp(h, 0.0, 1.0) * 4.0;
  vec3 c = mix(C0, C1, smoothstep(0.0, 1.0, h));
  c = mix(c, C2, smoothstep(1.0, 2.0, h));
  c = mix(c, C3, smoothstep(2.0, 3.0, h));
  return mix(c, vec3(1.0), smoothstep(3.0, 4.0, h));
}
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Smooth noise round a circle of n steps, so it meets itself.
float around(vec2 p, float n, float seed) {
  float x = (atan(p.y, p.x) / 6.2831853 + 0.5) * n, i = floor(x), f = x - i;
  return mix(hash(mod(i, n) + seed * 17.0), hash(mod(i + 1.0, n) + seed * 17.0), f * f * (3.0 - 2.0 * f));
}

// Light in uneven runs along a line.
float flow(float x, float seed) {
  x = x * 9.0 + seed * 5.0;
  float i = floor(x), f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(hash(i), hash(i + 1.0), f);
  x = x * 2.3 + 11.0; i = floor(x); f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return 0.65 * a + 0.35 * mix(hash(i), hash(i + 1.0), f);
}

void main() {
  int k = int(kind + 0.5);
  float d = length(uv), a = 0.0;
  vec3 c = vec3(1.0);
  vec4 shell = texture(uShell, uv); // read outside the branch: its mip level needs the neighbours
  float fw = max(fwidth(look.x), 0.0001);
  if (k == 4) { // the shell's own glass
    float edge = look.x, alpha = look.y, glint = look.z, light = more.x, fill = more.y;
    float body = max(shell.a, fill);
    c = shell.rgb + vec3(0.14, 0.45, 0.86) * max(0.0, fill - shell.a);
    float g = (more.z * 0.8 + more.w * 0.6) / 95.0 - glint;
    c += vec3(0.86, 0.96, 1.0) * (exp(-g * g * 26.0) + 0.55 * exp(-(g + 0.34) * (g + 0.34) * 190.0)) * body * 0.75 * step(-8.0, glint);
    float front = step(edge, 400.0);
    c = mix(c, vec3(0.95, 0.99, 1.0) * body, (1.0 - smoothstep(1.2, 2.2 + fw, edge)) * front * 0.95);
    c += vec3(0.25, 0.75, 1.0) * exp(-edge * 0.16) * 0.45 * body * front;
    c = mix(c, vec3(body), clamp(light, 0.0, 1.0));
    finalColor = vec4(c, body) * alpha * mix(1.0, smoothstep(0.0, fw, edge), front);
    return;
  }
  float heat = look.x, add = look.z;
  if (k == 0) { // glow
    a = exp(-d * d * 4.2) * (1.0 - smoothstep(0.7, 1.0, d));
    c = ramp(heat);
  } else if (k == 1) { // spark
    float t = uv.x * 0.5 + 0.5;
    float y = abs(uv.y) / mix(0.12, 1.0, t * t);
    a = (1.0 - smoothstep(0.25, 1.0, y)) * smoothstep(0.0, 0.35, t) * (1.0 - smoothstep(0.86, 1.0, t));
    c = ramp(heat * mix(0.45, 1.0, t) + 0.3 * (1.0 - smoothstep(0.0, 0.5, y)) * t);
  } else if (k == 2) { // the shell's rim, thrown outward
    float n = around(uv, 11.0, more.x), w = 0.045 * (0.6 + n), e = abs(d - 0.82 + (n - 0.5) * 0.1);
    a = (1.0 - smoothstep(w * 0.15, w, e)) * smoothstep(-0.11, 0.14, n + 0.1);
    c = ramp(heat - 0.35 * e / w);
  } else if (k == 5) { // tendril: hot core, soft halo, light running along it
    float y = abs(uv.y), n = flow(uv.x * 1.1 - more.y, more.x);
    float run = 0.55 + 0.75 * smoothstep(0.45, 0.75, n);
    float core = exp(-y * y * 26.0), halo = exp(-y * y * 4.5) * (1.0 - smoothstep(0.6, 1.0, y));
    a = min((core + halo * 0.42) * run, 1.0);
    c = ramp(heat * 0.55 + 0.45 * core * run);
  } else { // the flash's star
    float n = around(uv, 26.0, more.x);
    float r = pow(max(0.0, 1.0 - d / (0.25 + n * 0.95)), 1.7);
    a = clamp(r * 1.5 + exp(-d * d * 22.0), 0.0, 1.0) * (1.0 - smoothstep(0.8, 1.0, d));
    c = ramp(heat - 0.25 * d);
  }
  a *= look.y;
  finalColor = vec4(c * a, a * (1.0 - add));
}
`;

// ── the shell's picture ─────────────────────────────────────────────────────────────────────────────────────────────
// Painted once from the card Ward's own values (`.wardglass` in styles.css: clear middle, cyan edge, honeycomb, sheen,
// white rim), so a flying piece is recognisably a piece of the Ward that was just on the card.
const TEX_W = 390;
const TEX_H = 465;
const HEX_URL = `${import.meta.env.BASE_URL}fx/ward-hexsphere.svg`;
let shellCanvas: HTMLCanvasElement | null = null;

function paintShell(canvas: HTMLCanvasElement, hex: HTMLImageElement | null): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const rx = SHELL_W * (TEX_W / 239);
  const ry = SHELL_H * (TEX_H / 285);
  g.clearRect(0, 0, TEX_W, TEX_H);
  g.save();
  g.translate(TEX_W / 2 - TEX_W / 239, TEX_H / 2 - (3 * TEX_H) / 285);
  g.save();
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.clip();
  g.save();
  g.scale(rx, ry);
  const wash = (from: number, stops: Array<[number, string]>): void => {
    const q = g.createRadialGradient(0, 0, from, 0, 0, 1);
    for (const [at, color] of stops) q.addColorStop(at, color);
    g.fillStyle = q;
    g.fillRect(-1, -1, 2, 2);
  };
  wash(0, [[0, 'rgba(77,163,254,.04)'], [0.6, 'rgba(77,163,254,.05)'], [1, 'rgba(61,223,255,.72)']]);
  wash(0.5, [[0, 'rgba(170,159,254,0)'], [1, 'rgba(170,159,254,.75)']]);
  g.restore();
  const h = hex ? document.createElement('canvas') : null;
  const z = h?.getContext('2d');
  if (hex && h && z) {
    h.width = Math.round(2 * rx);
    h.height = Math.round(2 * ry);
    z.drawImage(hex, 0, 0, h.width, h.height);
    z.globalCompositeOperation = 'source-in';
    z.fillStyle = '#e0f2ff';
    z.fillRect(0, 0, h.width, h.height);
    z.globalCompositeOperation = 'destination-in';
    z.scale(rx, ry);
    const q = z.createRadialGradient(1, 0.92, 0, 1, 0.92, 1.05);
    for (const [at, color] of [[0, 'rgba(0,0,0,.6)'], [0.35, 'rgba(0,0,0,.6)'], [0.59, 'rgba(0,0,0,.7)'], [0.88, '#000']] as const) q.addColorStop(at, color);
    z.fillStyle = q;
    z.fillRect(0, 0, 2, 2);
    g.globalCompositeOperation = 'screen';
    g.drawImage(h, -rx, -ry);
    g.globalCompositeOperation = 'source-over';
  }
  g.save();
  g.translate(-0.34 * rx, -0.68 * ry);
  g.scale(0.52 * rx, 0.68 * ry);
  const sheen = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, color] of [[0, 'rgba(255,255,255,.95)'], [0.6, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']] as const) sheen.addColorStop(at, color);
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(0, 0, 1, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.restore();
  g.shadowColor = 'rgba(189,242,255,.97)';
  g.shadowBlur = 9;
  g.lineWidth = 3.75;
  g.strokeStyle = 'rgb(229,241,255)';
  g.beginPath();
  g.ellipse(0, 0, rx - 1.5, ry - 1.5, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

type Half = 'over' | 'under';
interface Material { shader: Shader; shell: CanvasSource }
/** One material (and one copy of the shell's picture) per canvas: each canvas is its own GL context. */
const materials = new Map<Half, Material>();

function material(canvas: Half): Material {
  let m = materials.get(canvas);
  if (m) return m;
  if (!shellCanvas) {
    const made = document.createElement('canvas');
    made.width = TEX_W;
    made.height = TEX_H;
    shellCanvas = made;
    paintShell(made, null);
    const hex = new Image(); // the honeycomb joins when its file is in (it is on the load's preload list)
    hex.onload = () => { paintShell(made, hex); for (const x of materials.values()) x.shell.update(); };
    hex.src = HEX_URL;
  }
  const shell = new CanvasSource({ resource: shellCanvas, autoGenerateMipmaps: true, scaleMode: 'linear', autoGarbageCollect: false });
  m = { shell, shader: Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uShell: shell } }) };
  materials.set(canvas, m);
  return m;
}

interface Body { quads: GlassBuffer; vertices: Buffer; geometry: Geometry }
const bodies: Record<Half, Body[]> = { over: [], under: [] };
/** A full row of Wards broken by one spray, on both sides, is the most that can fly at once. */
const BODY_POOL_MAX = 14;
const BODY_PREWARM = 4;
const STRIDE = FLOATS_PER_VERTEX * 4;
let indices: Uint32Array | null = null;

function quadIndices(): Uint32Array {
  if (indices) return indices;
  indices = new Uint32Array(MAX_QUADS * 6);
  for (let i = 0; i < MAX_QUADS; i++) indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  return indices;
}

function makeBody(): Body {
  const quads = new GlassBuffer();
  const vertices = new Buffer({ data: quads.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
  const at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer: vertices, format, stride: STRIDE, offset });
  const geometry = new Geometry({
    attributes: { aPosition: at(0, 'float32x2'), aUV: at(8, 'float32x2'), aLook: at(16, 'float32x4'), aMore: at(32, 'float32x4') },
    indexBuffer: quadIndices(),
  });
  return { quads, vertices, geometry };
}

/** Paint the shell, link the material and stock the buffers for one canvas, behind the load. */
export function prewarmWardGlass(renderer: Renderer | null, canvas: Half): void {
  if (!renderer || typeof document === 'undefined') return;
  linkShader(renderer, material(canvas).shader);
  while (bodies[canvas].length < BODY_PREWARM) bodies[canvas].push(makeBody());
}

/** Forget what was built against canvases that are going away (`resetShaderPools`' contract: dropped, not destroyed). */
export function resetWardGlassPools(): void {
  materials.clear();
  bodies.over = [];
  bodies.under = [];
}

const SPECS = {
  card: {
    kind: 'slider', label: 'Card width', group: 'Shape', min: 60, max: 300, step: 1, default: 150,
    help: 'The minion\'s card width in px. The pieces are cut from a Ward that fits a card this wide.',
  },
  power: {
    kind: 'slider', label: 'Power', group: 'Shape', min: 0.5, max: 2, step: 0.01, default: 1, axis: 'scale', essential: true,
    help: 'How hard it hits. 0.9 is a small hit, 1.22 a big one: bigger glass and a bigger flash.',
  },
} satisfies FxParamSpecs;

type WardGlassParams = ParamsOf<typeof SPECS>;

class HalfMesh {
  private readonly body: Body;
  private readonly mesh: Mesh<Geometry, Shader>;

  constructor(private readonly half: Half, parent: Container) {
    this.body = bodies[half].pop() ?? makeBody();
    this.mesh = new Mesh({ geometry: this.body.geometry, shader: material(half).shader });
    this.mesh.visible = false;
    parent.addChild(this.mesh);
  }

  draw(t: number, shot: WardShot): void {
    const { quads, vertices } = this.body;
    writeWardTendril(quads, this.half, t, shot);
    this.mesh.visible = quads.quads > 0;
    const floats = quads.finish();
    if (floats > 0) vertices.update(floats * 4);
  }

  release(): void {
    this.mesh.removeFromParent();
    this.mesh.destroy(); // never its geometry or shader: both are shared or pooled
    if (bodies[this.half].length < BODY_POOL_MAX) bodies[this.half].push(this.body);
    else this.body.geometry.destroy(true);
  }
}

const SHOVE_FRAMES = 32;
const BADGE_FRAMES = 60;
/** PURE: the struck card's shove. The first frame is the full push (the hit is a blow, not a glide); the last is at rest. */
export function shoveFrames(dx: number, dy: number, card: number, power: number): Keyframe[] {
  const k = card / ART_CARD_W;
  return Array.from({ length: SHOVE_FRAMES + 1 }, (_, i) => {
    const u = i / SHOVE_FRAMES;
    const settle = u < 0.85 ? 1 : (1 - u) / 0.15;
    const { x, y, deg } = shoveAt(u * SHOVE_MS, dx, dy, power);
    return { offset: u, transform: `translate(${(x * k * settle).toFixed(2)}px, ${(y * k * settle).toFixed(2)}px) rotate(${(deg * settle).toFixed(2)}deg)` };
  });
}

/** One additive, transform-only animation on a real element, on the effect's clock. */
class Nudge {
  private anim: Animation | null;
  constructor(private el: HTMLElement | null, frames: Keyframe[], private readonly ms: number, private readonly from: number, private readonly pop: boolean) {
    if (el && pop) claimPop(el);
    this.anim = el ? el.animate(frames, { duration: ms, fill: 'none', composite: 'add' }) : null;
    this.anim?.pause();
  }

  at(t: number): void {
    if (!this.anim) return;
    if (t - this.from >= this.ms) this.stop();
    else this.anim.currentTime = Math.max(0, t - this.from);
  }

  stop(): void {
    this.anim?.cancel();
    this.anim = null;
    if (this.el && this.pop) releasePop(this.el);
    this.el = null;
  }
}

class WardGlassInstance implements FxInstance<WardGlassParams> {
  private t = 0;
  private aimed = false;
  private gone = false;
  private refreshed = false;
  private readonly shot: WardShot;
  private readonly from: StagedShot;
  private readonly glass: HalfMesh;
  private light: HalfMesh | null = null;
  private below: Container | null = null;
  private unmountBelow: (() => void) | null = null;
  private badge: Nudge | null = null;
  private shove: Nudge | null = null;

  constructor(private readonly ctx: FxContext, params: WardGlassParams) {
    const f = takeWardShot(ctx.uids?.source, ctx.uids?.target);
    this.from = f;
    this.shot = {
      sx: 0, sy: 0, offX: 0, offY: 0, slipX: 0, slipY: 0, tx: 0, ty: 0, qx: 0, qy: 0, rune: 0,
      card: params.card, power: params.power, burst: f.burst ?? WARD_BURST_MS, lead: f.lead ?? true,
      part: f.part ?? 0, parts: f.parts ?? 1, shared: f.shared ?? false, seed: f.seed ?? 0,
    };
    this.glass = new HalfMesh('over', ctx.container);
    if (pixiFx.rendererFor('under')) { // without that canvas (a phone early in a run) the hit simply lights no board
      const k = stageScale();
      this.below = new Container();
      if (k !== 1) this.below.scale.set(k); // the same stage scale `playDef` gives the glass
      this.unmountBelow = pixiFx.mountLayer(this.below, 'under');
      this.light = new HalfMesh('under', this.below);
    }
  }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    if (this.aimed) return;
    this.aimed = true;
    const s = this.shot;
    const f = this.from;
    const k = stageScale() || 1; // staged places are screen px; the def's anchors arrive already divided
    s.sx = f.sx !== undefined ? f.sx / k : sx;
    s.sy = f.sy !== undefined ? f.sy / k : sy;
    s.offX = sx - s.sx; // the def's source anchor is where the minion is NOW, mid-swing or not
    s.offY = sy - s.sy;
    s.tx = tx;
    s.ty = ty;
    s.qx = f.qx !== undefined ? f.qx / k : s.sx - 2 * s.card; // no badge on screen (a preview): from beside the minion
    s.qy = f.qy !== undefined ? f.qy / k : s.sy;
    s.rune = f.rune !== undefined ? f.rune / k : 60;
    if (s.lead && f.badge) {
      const ms = wardEndMs(s.burst);
      const frames = Array.from({ length: BADGE_FRAMES + 1 }, (_, i) => {
        const on = i === BADGE_FRAMES ? 0 : 1;
        const p = runePose((i / BADGE_FRAMES) * ms, s.burst);
        return { transform: `translate(${(p.x * on * 0.5).toFixed(2)}px, 0px) scale(${(1 + (p.scale - 1) * on).toFixed(3)})` };
      });
      this.badge = new Nudge(f.badge, frames, ms, 0, false);
    }
  }

  /** The tendril leaves: the row may have closed up since the Ward broke, so it aims at where the two stand now. */
  private refresh(): void {
    this.refreshed = true;
    const now = this.from.slots?.();
    const s = this.shot;
    const k = stageScale() || 1;
    if (now?.t) { s.tx = now.t.cx / k; s.ty = now.t.cy / k; }
    if (now?.s) {
      s.slipX = s.sx - now.s.cx / k;
      s.slipY = s.sy - now.s.cy / k;
      s.sx = now.s.cx / k;
      s.sy = now.s.cy / k;
    }
  }

  update(dtMs: number): void {
    this.t += dtMs;
    if (this.from.clock) this.from.clock.t = this.t;
    if (!this.aimed) return;
    const s = this.shot;
    if (!this.refreshed && this.t >= s.burst) this.refresh();
    const hit = wardHitMs(s.burst);
    if (!this.shove && this.t >= hit) {
      const uid = this.ctx.uids?.target;
      const len = Math.hypot(s.tx - s.sx, s.ty - s.sy) || 1;
      this.shove = new Nudge(uid ? unitElement(uid) : null, shoveFrames((s.tx - s.sx) / len, (s.ty - s.sy) / len, s.card, s.power), SHOVE_MS, hit, true);
    }
    this.badge?.at(this.t);
    this.shove?.at(this.t);
    this.glass.draw(this.t, s);
    this.light?.draw(this.t, s);
  }

  setParams(next: WardGlassParams): void {
    this.shot.card = next.card;
    this.shot.power = next.power;
  }

  isComplete(): boolean { return this.t >= wardEndMs(this.shot.burst); }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.badge?.stop();
    this.shove?.stop();
    this.glass.release();
    this.light?.release();
    this.unmountBelow?.();
    this.below?.destroy({ children: true });
  }
}

export const wardGlassPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'wardGlass',
  params: SPECS,
  spawn: (ctx, params) => new WardGlassInstance(ctx, params),
};

registerPrimitive(wardGlassPrimitive as FxPrimitive);
