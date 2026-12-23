import { Buffer, BufferImageSource, BufferUsage, Container, Geometry, Mesh, Shader, type Renderer } from 'pixi.js';
import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { linkShader } from '../shaderPool';
import { FLOATS_PER_VERTEX, LAND_HO_END_MS, LandHoQuads, MAX_QUADS, writeLandHo, type LandHoShot } from '../landHoDraw';
import { skewerNoise } from '../skewerDraw';
import { pixiFx } from '../../pixiFx';
import { stageScale } from '../../stage';

/**
 * `landHo`: Gangplank's buff (R-GANGPLANK-LANDHO-01). Light from his spyglass finds a Dwarf, a lens closes on the
 * card's rim, and the card goes white hot while rings and shards push out across the table.
 *
 * ONE layer, TWO canvases, the same split as `skewer`. The light and the white-hot card are drawn over the cards; the
 * pool, the lens, the rings and the shards are drawn on the existing canvas BENEATH them (`pixiFx`'s under slot), so
 * they lie on the table and never cover a stat badge. If that canvas is not up, that half is drawn in front.
 *
 * COST. Each half is one mesh: one draw call and one small vertex buffer rewritten per frame. The material carries no
 * per-play values, so every play on a canvas shares one shader, and the meshes' buffers are pooled.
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

// Five colour ramps, dark to white hot, picked per vertex (`LandHoQuads.reset`): Dwarf gold, then the stat medallions'
// silver, pink, blue and crystal (Lock In). Output is premultiplied, and `add` takes alpha away, so a glow brightens what is under it without a
// second blend mode.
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

const vec3 PAL[25] = vec3[25](
  vec3(0.369, 0.153, 0.012), vec3(0.769, 0.439, 0.039), vec3(0.969, 0.682, 0.141), vec3(1.000, 0.878, 0.541), vec3(1.000, 0.992, 0.941),
  vec3(0.169, 0.188, 0.251), vec3(0.431, 0.471, 0.565), vec3(0.682, 0.729, 0.816), vec3(0.890, 0.922, 0.969), vec3(1.000, 1.000, 1.000),
  vec3(0.200, 0.020, 0.184), vec3(0.612, 0.114, 0.557), vec3(0.941, 0.310, 0.816), vec3(1.000, 0.702, 0.933), vec3(1.000, 0.949, 0.988),
  vec3(0.051, 0.039, 0.271), vec3(0.231, 0.208, 0.812), vec3(0.365, 0.576, 1.000), vec3(0.718, 0.863, 1.000), vec3(1.000, 1.000, 1.000),
  vec3(0.016, 0.094, 0.361), vec3(0.039, 0.322, 0.863), vec3(0.184, 0.690, 1.000), vec3(0.722, 0.933, 1.000), vec3(1.000, 1.000, 1.000)
);
int pal = 0;
vec3 ramp(float h) {
  h = clamp(h, 0.0, 1.0) * 4.0;
  vec3 c = mix(PAL[pal], PAL[pal + 1], smoothstep(0.0, 1.0, h));
  c = mix(c, PAL[pal + 2], smoothstep(1.0, 2.0, h));
  c = mix(c, PAL[pal + 3], smoothstep(2.0, 3.0, h));
  return mix(c, PAL[pal + 4], smoothstep(3.0, 4.0, h));
}
vec4 N(vec2 q) { return texture(uNoise, q); }

void main() {
  int k = int(kind + 0.5);
  pal = (k / 8) * 5;
  k = k % 8;
  vec2 s = vec2(fract(seed * 7.13), fract(seed * 3.71));
  float a = 0.0;
  vec3 c = vec3(0.0);
  if (k == 0) { // glow
    float d = length(uv);
    a = exp(-d * d * 4.2) * (1.0 - smoothstep(0.7, 1.0, d));
    c = ramp(heat);
  } else if (k == 1) { // brush stroke: long hairs along the path, hard painted bands, a ragged edge
    float t = uv.x, y = uv.y, ay = abs(y), qx = t * p.y - p.z;
    float n = N(vec2(qx * 0.20 + s.x, y * 0.26 + s.y)).r;
    float f = N(vec2(qx * 0.36 + s.y, y * 0.62 + s.x)).g;
    float v = (1.0 - ay) * 1.2 + (n - 0.5) * (0.2 + ay) + (f - 0.5) * 0.45 * (0.15 + ay) - p.x * 1.5;
    a = smoothstep(0.0, fwidth(v) * 1.4 + 0.03, v) * (1.0 - smoothstep(0.95, 1.0, ay));
    float b = v * 0.72 + (n - 0.5) * 1.25 + (f - 0.5) * 0.45;
    float l = 0.30 + 0.20 * smoothstep(0.10, 0.18, b) + 0.20 * smoothstep(0.38, 0.50, b) + 0.22 * smoothstep(0.72, 0.90, b);
    c = ramp(l + heat - 0.6);
  } else if (k == 2) { // painted shard: fat near the base, a needle tip, one bend
    float t = uv.x * 0.5 + 0.5;
    float w = 1.15 * pow(t, 0.5) * (1.0 - t) + 0.001;
    float y = uv.y * 0.5 - p.x * (4.0 * t * (1.0 - t) - 0.5) * 0.22;
    float v = 1.0 - abs(y) / w;
    float n = N(vec2(t * 0.2, y * 0.8) + s).g;
    a = smoothstep(0.0, fwidth(v) * 1.5 + 0.02, v) * step(0.004, t);
    float b = v + (n - 0.5) * 0.5;
    float l = 0.36 + 0.22 * smoothstep(0.10, 0.18, b) + 0.18 * smoothstep(0.34, 0.42, b) + 0.24 * smoothstep(0.55, 0.66, b);
    c = ramp(l + heat - 0.6);
  } else if (k == 3) { // a fan of light lying on the table
    float y = uv.y, ay = abs(y);
    float n = N(vec2(y * 0.35 + s.x, uv.x * 0.05 - p.z)).r;
    float f = N(vec2(y * 0.9 + s.y, uv.x * 0.04 + p.z)).g;
    a = (1.0 - smoothstep(0.80, 1.0, ay))
      * (0.50 + 0.75 * smoothstep(0.40, 0.62, n) + 0.3 * smoothstep(0.5, 0.6, f) + 0.5 * smoothstep(0.78, 0.9, ay))
      * (1.0 - 0.45 * uv.x) * (1.0 - smoothstep(0.72, 1.0, uv.x));
    c = ramp(heat + 0.2 * (n - 0.5));
  } else { // the card itself, burning white: a rounded card shape with a soft edge
    vec2 q = abs(uv);
    float d = pow(pow(q.x, 2.6) + pow(q.y, 2.6), 1.0 / 2.6);
    a = 1.0 - smoothstep(0.84, 1.0, d);
    c = ramp(heat);
  }
  a *= alpha;
  finalColor = vec4(c * a, a * (1.0 - add));
}
`;

type Half = 'over' | 'under';

let noiseBytes: Uint8Array | null = null;
/** One noise texture and one material per canvas (each canvas is its own GL context). */
const shaders = new Map<Half, Shader>();

function landHoShader(canvas: Half): Shader {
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

interface Body { quads: LandHoQuads; vertices: Buffer; geometry: Geometry }
const bodies: Record<Half, Body[]> = { over: [], under: [] };
/** Walk the Plank buffs three Dwarves at once, and a card can enter the hand again before the last play is gone. */
const BODY_POOL_MAX = 12;
const BODY_PREWARM = 3;
const STRIDE = FLOATS_PER_VERTEX * 4;

function quadIndices(): Uint32Array {
  const idx = new Uint32Array(MAX_QUADS * 6);
  for (let i = 0; i < MAX_QUADS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  return idx;
}

function makeBody(): Body {
  const quads = new LandHoQuads();
  const vertices = new Buffer({ data: quads.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
  const at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer: vertices, format, stride: STRIDE, offset });
  const geometry = new Geometry({
    attributes: { aPosition: at(0, 'float32x2'), aUV: at(8, 'float32x2'), aLook: at(16, 'float32x4'), aSeed: at(32, 'float32x4') },
    indexBuffer: quadIndices(),
  });
  return { quads, vertices, geometry };
}

/** Build the noise, link the material and stock the buffers for one canvas, behind the load. */
export function prewarmLandHo(renderer: Renderer | null, canvas: Half): void {
  linkShader(renderer, landHoShader(canvas));
  while (bodies[canvas].length < BODY_PREWARM) bodies[canvas].push(makeBody());
}

/** Forget what was built against canvases that are going away (`resetShaderPools`' contract: dropped, not destroyed). */
export function resetLandHoPools(): void {
  shaders.clear();
  bodies.over = [];
  bodies.under = [];
}

/** How many idle buffers are waiting on a canvas. Test surface. */
export function landHoPoolSize(canvas: Half): number {
  return bodies[canvas].length;
}

const SPECS = {
  card: {
    kind: 'slider', label: 'Card width', group: 'Shape', min: 60, max: 300, step: 1, default: 150, essential: true,
    help: 'The card\'s width in px. The lens, the rings and the white-hot flash are sized to a card this wide.',
  },
  reach: {
    kind: 'slider', label: 'Reach', group: 'Shape', min: 0.3, max: 1.5, step: 0.05, default: 1, essential: true,
    help: 'How far the effect reaches past the card. The white-hot card stays the card\'s size; the rings, shards, glows and the fan of light scale.',
  },
} satisfies FxParamSpecs;

type LandHoParams = ParamsOf<typeof SPECS>;

/** One half of a picture made of these shapes, on one canvas. Shared with `lockIn`, which draws with the same material. */
export class HalfMesh {
  private readonly body: Body;
  private readonly mesh: Mesh<Geometry, Shader>;

  constructor(readonly half: Half, private readonly canvas: Half, parent: Container) {
    this.body = bodies[canvas].pop() ?? makeBody();
    this.mesh = new Mesh({ geometry: this.body.geometry, shader: landHoShader(canvas) });
    this.mesh.visible = false;
    parent.addChild(this.mesh);
  }

  draw(write: (quads: LandHoQuads) => void): void {
    const { quads, vertices } = this.body;
    write(quads);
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

/** Both halves of one play: the light on the play's own canvas, the rest on the canvas beneath the cards (or in front,
 *  behind the light, when that canvas is not up). */
export function twoHalves(ctx: FxContext): { table: HalfMesh; light: HalfMesh; release: () => void } {
  let below: Container | null = null;
  let unmount: (() => void) | null = null;
  let table: HalfMesh;
  if (pixiFx.rendererFor('under')) {
    below = new Container();
    const k = stageScale();
    if (k !== 1) below.scale.set(k); // the same stage scale `playDef` gives the half above
    unmount = pixiFx.mountLayer(below, 'under');
    table = new HalfMesh('under', 'under', below);
  } else {
    table = new HalfMesh('under', 'over', ctx.container);
  }
  const light = new HalfMesh('over', 'over', ctx.container); // added last: the light is in front of the table half
  return {
    table, light,
    release: () => {
      light.release();
      table.release();
      unmount?.();
      below?.destroy({ children: true });
    },
  };
}

class LandHoInstance implements FxInstance<LandHoParams> {
  private t = 0;
  private aimed = false;
  private gone = false;
  private readonly shot: LandHoShot;
  private readonly light: HalfMesh;
  private readonly table: HalfMesh;
  private readonly release: () => void;
  private readonly midY: number;

  constructor(ctx: FxContext, params: LandHoParams) {
    this.shot = { sx: 0, sy: 0, tx: 0, ty: 0, card: params.card, reach: params.reach };
    const k = stageScale();
    this.midY = (typeof window === 'undefined' ? 1080 : window.innerHeight) / 2 / k;
    ({ table: this.table, light: this.light, release: this.release } = twoHalves(ctx));
  }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    const s = this.shot;
    s.sx = sx; s.sy = sy; s.tx = tx; s.ty = ty;
    this.aimed = true;
  }

  update(dtMs: number): void {
    this.t += dtMs;
    if (!this.aimed) return;
    this.table.draw((q) => writeLandHo(q, 'under', this.t, this.shot, this.midY));
    this.light.draw((q) => writeLandHo(q, 'over', this.t, this.shot, this.midY));
  }

  setParams(next: LandHoParams): void {
    this.shot.card = next.card;
    this.shot.reach = next.reach;
  }

  isComplete(): boolean { return this.t >= LAND_HO_END_MS; }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.release();
  }
}

export const landHoPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'landHo',
  params: SPECS,
  spawn: (ctx, params) => new LandHoInstance(ctx, params),
};

registerPrimitive(landHoPrimitive as FxPrimitive);
