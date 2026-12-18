import { Buffer, BufferImageSource, BufferUsage, Container, Geometry, Mesh, Shader, type Renderer } from 'pixi.js';
import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { linkShader } from '../shaderPool';
import { FLOATS_PER_VERTEX, MAX_QUADS, QuadBuffer, SKEWER_END_MS, skewerNoise, writeSkewer, type SkewerShot } from '../skewerDraw';
import { pixiFx } from '../../pixiFx';
import { stageScale } from '../../stage';

/**
 * `skewer`: the fel harpoon (R-FEL-SKEWER-01). A crystal runs from the source clean through the target and shatters.
 *
 * ONE layer, TWO canvases. The shaft is drawn over the cards like any other effect; the tip is drawn on the existing
 * canvas BENEATH them (`pixiFx`'s under slot), so the card itself hides the middle and the point really comes out
 * behind it, however the card moves. If that canvas is not up (a phone early in a run) the tip is drawn in front.
 *
 * COST. Each half is one mesh: one draw call and one small vertex buffer rewritten per frame. The material carries no
 * per-shot values, so every shot on a canvas shares one shader, and the meshes' buffers are pooled.
 */

const VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
in vec4 aLook;
in vec4 aSeed;
out vec2 uv;
flat out float kind;
out float heat;
out float alpha;
flat out float add;
flat out float seed;
out vec3 p;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  uv = aUV;
  kind = aLook.x; heat = aLook.y; alpha = aLook.z; add = aLook.w;
  seed = aSeed.x; p = aSeed.yzw;
}
`;

// Output is premultiplied, and `add` takes alpha away, so a glow brightens what is under it without a second blend mode.
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
flat in float kind;
in float heat;
in float alpha;
flat in float add;
flat in float seed;
in vec3 p;
uniform sampler2D uNoise;
out vec4 finalColor;

const vec3 C0 = vec3(0.012, 0.098, 0.043);
const vec3 C1 = vec3(0.059, 0.478, 0.125);
const vec3 C2 = vec3(0.243, 0.859, 0.169);
const vec3 C3 = vec3(0.800, 1.000, 0.302);
const vec3 C4 = vec3(0.976, 1.000, 0.886);
vec3 ramp(float h) {
  h = clamp(h, 0.0, 1.0) * 4.0;
  vec3 c = mix(C0, C1, smoothstep(0.0, 1.0, h));
  c = mix(c, C2, smoothstep(1.0, 2.0, h));
  c = mix(c, C3, smoothstep(2.0, 3.0, h));
  return mix(c, C4, smoothstep(3.0, 4.0, h));
}
vec4 N(vec2 q) { return texture(uNoise, q); }

void main() {
  int k = int(kind + 0.5);
  vec2 s = vec2(fract(seed * 7.13), fract(seed * 3.71));
  float d = length(uv), a = 0.0;
  vec3 c = vec3(0.0);
  if (k == 0) { // glow
    a = exp(-d * d * 4.2) * (1.0 - smoothstep(0.7, 1.0, d));
    c = ramp(heat);
  } else if (k == 1) { // spark
    float t = uv.x * 0.5 + 0.5;
    float y = abs(uv.y) / mix(0.12, 1.0, t * t);
    a = (1.0 - smoothstep(0.25, 1.0, y)) * smoothstep(0.0, 0.35, t) * (1.0 - smoothstep(0.86, 1.0, t));
    c = ramp(heat * mix(0.45, 1.0, t) + 0.3 * (1.0 - smoothstep(0.0, 0.5, y)) * t);
  } else if (k == 2) { // the fire trail
    vec2 q = vec2(uv.x * p.y - p.z, uv.y * 0.2) + s;
    float n = N(q + (N(q * 1.9).rg - 0.5) * 0.12).r;
    float f = N(vec2(uv.x * p.y * 2.3 - p.z * 1.7, uv.y * 0.5) + s * 1.7).g;
    float v = (1.0 - abs(uv.y)) * 1.1 + (n - 0.5) * 1.3 * (0.35 + abs(uv.y)) + (f - 0.5) * 0.4 - p.x * 1.5;
    a = smoothstep(0.0, 0.16, v) * (1.0 - smoothstep(0.86, 1.0, abs(uv.y)));
    c = ramp(clamp(v * 0.8, 0.0, 0.6) + heat * 0.55 - 0.16);
  } else if (k == 3) { // the flash's star
    float n = N(vec2(atan(uv.y, uv.x) * 0.6366 + s.x, s.y)).g;
    float r = pow(max(0.0, 1.0 - d / (0.25 + n * 0.95)), 1.7);
    a = clamp(r * 1.5 + exp(-d * d * 22.0), 0.0, 1.0) * (1.0 - smoothstep(0.8, 1.0, d));
    c = ramp(heat - 0.25 * d);
  } else if (k == 4) { // the dark round the wound
    a = exp(-d * d * 3.4) * (1.0 - smoothstep(0.7, 1.0, d));
    c = vec3(0.02, 0.035, 0.025);
  } else { // the crystal: three facets, a bevel, bright ridges, a dark outline
    float t = uv.x, y = uv.y;
    float j = N(vec2(t * 0.5, 0.5 + y * 0.02) + s).r - 0.5;
    float w = (t < 0.16 ? mix(0.5, 1.0, t / 0.16) : pow(max(0.0, (1.0 - t) / 0.84), 0.92)) * (1.0 + j * 0.12);
    float x = y / max(w, 0.001), ax = abs(x), fw = fwidth(y) / max(w, 0.02) * 1.2;
    float r1 = -0.30 + j * 0.25, r2 = 0.36 + j * 0.2;
    float f1 = smoothstep(r1 - fw, r1 + fw, x), f2 = smoothstep(r2 - fw, r2 + fw, x);
    float l = mix(mix(0.80, 0.60, f1), 0.26, f2);
    l += smoothstep(-0.02, 0.02, t - (0.60 + 0.16 * x + j * 0.3)) * mix(0.12, -0.07, f1);
    l -= 0.10 * (1.0 - smoothstep(-0.02, 0.02, t - (0.17 - 0.1 * x)));
    float n = N(vec2(t * 0.55, x * 0.10) + s).r, m = N(vec2(t * 0.9, x * 0.35) + s * 1.7).g;
    l += (n - 0.5) * 0.30 + (smoothstep(0.60, 0.72, m) - 0.2) * 0.07;
    float e1 = (x - r1) / 0.07, e2 = (x - r2) / 0.06;
    l += exp(-e1 * e1) * 0.30 + exp(-e2 * e2) * 0.16 + heat * (0.22 + 0.35 * exp(-x * x * 5.0));
    float inside = 1.0 - smoothstep(1.0 - fw, 1.0 + fw, ax), line = 1.0 - smoothstep(1.16, 1.24 + fw, ax);
    l = mix(l, 0.97, smoothstep(0.86, 0.97, ax) * 0.55 * inside * (1.0 - f2 * 0.6));
    c = mix(vec3(0.01, 0.07, 0.03), ramp(clamp(l, 0.12, 1.0)), inside);
    a = max(inside, line * 0.8) * smoothstep(0.0, 0.03, t);
  }
  a *= alpha;
  finalColor = vec4(c * a, a * (1.0 - add));
}
`;

type Half = 'over' | 'under';

let noiseBytes: Uint8Array | null = null;
/** One noise texture and one material per canvas (each canvas is its own GL context). */
const shaders = new Map<Half, Shader>();

function skewerShader(canvas: Half): Shader {
  let sh = shaders.get(canvas);
  if (!sh) {
    noiseBytes ??= skewerNoise();
    const source = new BufferImageSource({
      resource: noiseBytes, width: 256, height: 256, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha',
      addressMode: 'repeat', scaleMode: 'linear', autoGarbageCollect: false,
    });
    sh = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uNoise: source } });
    shaders.set(canvas, sh);
  }
  return sh;
}

interface Body { quads: QuadBuffer; vertices: Buffer; geometry: Geometry }
const bodies: Record<Half, Body[]> = { over: [], under: [] };
/** A gilded Fel Spikes into a full board throws two overlapping volleys of up to 13. */
const BODY_POOL_MAX = 28;
const BODY_PREWARM = 14;
const STRIDE = FLOATS_PER_VERTEX * 4;

function quadIndices(): Uint32Array {
  const idx = new Uint32Array(MAX_QUADS * 6);
  for (let i = 0; i < MAX_QUADS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  return idx;
}

function makeBody(): Body {
  const quads = new QuadBuffer();
  const vertices = new Buffer({ data: quads.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
  const at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer: vertices, format, stride: STRIDE, offset });
  const geometry = new Geometry({
    attributes: { aPosition: at(0, 'float32x2'), aUV: at(8, 'float32x2'), aLook: at(16, 'float32x4'), aSeed: at(32, 'float32x4') },
    indexBuffer: quadIndices(),
  });
  return { quads, vertices, geometry };
}

/** Build the noise, link the material and stock the buffers for one canvas, behind the load. */
export function prewarmSkewer(renderer: Renderer | null, canvas: Half): void {
  linkShader(renderer, skewerShader(canvas));
  while (bodies[canvas].length < BODY_PREWARM) bodies[canvas].push(makeBody());
}

/** Forget what was built against canvases that are going away (`resetShaderPools`' contract: dropped, not destroyed). */
export function resetSkewerPools(): void {
  shaders.clear();
  bodies.over = [];
  bodies.under = [];
}

/** How many idle buffers are waiting on a canvas. Test surface. */
export function skewerPoolSize(canvas: Half): number {
  return bodies[canvas].length;
}

const SPECS = {
  card: {
    kind: 'slider', label: 'Card width', group: 'Shape', min: 60, max: 300, step: 1, default: 150,
    help: 'The struck card\'s width in px. The crystal comes out where a card this wide ends.',
  },
  bulk: {
    kind: 'slider', label: 'Bulk', group: 'Shape', min: 0.3, max: 2, step: 0.01, default: 1, axis: 'scale', essential: true,
    help: 'How big the crystal is. 1 is a lone shot; a volley into many minions throws smaller ones.',
  },
} satisfies FxParamSpecs;

type SkewerParams = ParamsOf<typeof SPECS>;

/** One half of the crystal, on one canvas. */
class HalfMesh {
  private readonly body: Body;
  private readonly mesh: Mesh<Geometry, Shader>;

  constructor(private readonly half: Half, private readonly canvas: Half, parent: Container) {
    this.body = bodies[canvas].pop() ?? makeBody();
    this.mesh = new Mesh({ geometry: this.body.geometry, shader: skewerShader(canvas) });
    this.mesh.visible = false;
    parent.addChild(this.mesh);
  }

  draw(t: number, shot: SkewerShot, midY: number): void {
    const { quads, vertices } = this.body;
    writeSkewer(quads, this.half, t, shot, midY);
    this.mesh.visible = quads.quads > 0;
    const floats = quads.finish();
    if (floats > 0) vertices.update(floats * 4);
  }

  release(): void {
    this.mesh.removeFromParent();
    this.mesh.destroy(); // never its geometry or shader: both are shared or pooled
    if (bodies[this.canvas].length < BODY_POOL_MAX) bodies[this.canvas].push(this.body);
    else this.body.geometry.destroy(true);
  }
}

class SkewerInstance implements FxInstance<SkewerParams> {
  private t = 0;
  private aimed = false;
  private gone = false;
  private readonly shot: SkewerShot;
  private readonly shaft: HalfMesh;
  private readonly tip: HalfMesh;
  private readonly below: Container | null = null;
  private readonly unmountBelow: (() => void) | null = null;
  private readonly midY: number;

  constructor(ctx: FxContext, params: SkewerParams) {
    this.shot = { sx: 0, sy: 0, tx: 0, ty: 0, card: params.card, bulk: params.bulk };
    const k = stageScale();
    this.midY = (typeof window === 'undefined' ? 1080 : window.innerHeight) / 2 / k;
    this.shaft = new HalfMesh('over', 'over', ctx.container);
    if (pixiFx.rendererFor('under')) {
      this.below = new Container();
      if (k !== 1) this.below.scale.set(k); // the same stage scale `playDef` gives the half above
      this.unmountBelow = pixiFx.mountLayer(this.below, 'under');
      this.tip = new HalfMesh('under', 'under', this.below);
    } else {
      this.tip = new HalfMesh('under', 'over', ctx.container);
    }
  }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    const s = this.shot;
    s.sx = sx; s.sy = sy; s.tx = tx; s.ty = ty;
    this.aimed = true;
  }

  update(dtMs: number): void {
    this.t += dtMs;
    if (!this.aimed) return;
    this.shaft.draw(this.t, this.shot, this.midY);
    this.tip.draw(this.t, this.shot, this.midY);
  }

  setParams(next: SkewerParams): void {
    this.shot.card = next.card;
    this.shot.bulk = next.bulk;
  }

  isComplete(): boolean { return this.t >= SKEWER_END_MS; }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.shaft.release();
    this.tip.release();
    this.unmountBelow?.();
    this.below?.destroy({ children: true });
  }
}

export const skewerPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'skewer',
  params: SPECS,
  spawn: (ctx, params) => new SkewerInstance(ctx, params),
};

registerPrimitive(skewerPrimitive as FxPrimitive);
