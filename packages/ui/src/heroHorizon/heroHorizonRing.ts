/**
 * A LIGHT RING: a clean circle of light of an exact pixel width at ANY radius (the Einstein ring, the lensing rings,
 * the blow-out ring that crosses the whole view). A scaled ring texture cannot do that: its line grows fat and blurry
 * as it grows, and goes sub-pixel when it is small. So the ring is two annulus strips (a wide soft glow and a thin hot
 * core), their vertices rewritten in place for the radius and widths, the soft-across texture of the ribbon strips
 * mapped across the band.
 *
 * Perf: `RING_SEGS + 1` x 2 = 98 vertices per strip (under Pixi's 100-vertex batch limit, so rings batch), the UVs and
 * indices shared by every ring, a precomputed unit circle; no allocation per frame.
 */
import { MeshSimple, type Container, type Texture } from 'pixi.js';

export const RING_SEGS = 48;
const N = RING_SEGS + 1;

let sharedUvs: Float32Array | null = null;
let sharedIdx: Uint32Array | null = null;
const COS = new Float32Array(N);
const SIN = new Float32Array(N);
for (let i = 0; i < N; i++) { const a = (i / RING_SEGS) * Math.PI * 2; COS[i] = Math.cos(a); SIN[i] = Math.sin(a); }

function uvs(): Float32Array {
  if (sharedUvs) return sharedUvs;
  const u = new Float32Array(N * 4);
  // U pinned at the strip texture's solid end (its tail fade never shows); V runs across the band.
  for (let i = 0; i < N; i++) { u[i * 4] = 0.95; u[i * 4 + 1] = 0; u[i * 4 + 2] = 0.95; u[i * 4 + 3] = 1; }
  sharedUvs = u;
  return u;
}

function indices(): Uint32Array {
  if (sharedIdx) return sharedIdx;
  const idx = new Uint32Array(RING_SEGS * 6);
  for (let i = 0; i < RING_SEGS; i++) { const a = i * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); }
  sharedIdx = idx;
  return idx;
}

export class LightRing {
  readonly glow: MeshSimple;
  readonly core: MeshSimple;

  constructor(parent: Container, soft: Texture, body: Texture) {
    this.glow = new MeshSimple({ texture: soft, vertices: new Float32Array(N * 4), uvs: uvs(), indices: indices() });
    this.core = new MeshSimple({ texture: body, vertices: new Float32Array(N * 4), uvs: uvs(), indices: indices() });
    for (const m of [this.glow, this.core]) { m.blendMode = 'add'; m.visible = false; m.alpha = 0; parent.addChild(m); }
  }

  private band(m: MeshSimple, x: number, y: number, r: number, w: number, sy: number, rot: number): void {
    const v = m.vertices as Float32Array;
    const ri = Math.max(0, r - w / 2), ro = r + w / 2;
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < N; i++) {
      const lx = COS[i]!, ly = SIN[i]! * sy;
      const ux = lx * c - ly * s, uy = lx * s + ly * c;
      v[i * 4] = x + ux * ri; v[i * 4 + 1] = y + uy * ri;
      v[i * 4 + 2] = x + ux * ro; v[i * 4 + 3] = y + uy * ro;
    }
  }

  /**
   * Draw the ring at (x, y), radius `r` px: a hot core `coreW` px wide over a soft glow `glowW` px wide, at opacity
   * `alpha`. `sy` flattens it (1 = round), turned by `rot`.
   */
  draw(x: number, y: number, r: number, coreW: number, glowW: number, alpha: number, coreTint: number, glowTint: number, sy = 1, rot = 0): void {
    const on = alpha > 0.003 && r > 0.5 && Number.isFinite(r);
    this.glow.visible = on && glowW > 0; this.core.visible = on && coreW > 0;
    if (!on) return;
    if (glowW > 0) { this.band(this.glow, x, y, r, glowW, sy, rot); this.glow.alpha = Math.min(1, alpha * 0.6); this.glow.tint = glowTint; }
    if (coreW > 0) { this.band(this.core, x, y, r, coreW, sy, rot); this.core.alpha = Math.min(1, alpha); this.core.tint = coreTint; }
  }

  hide(): void { this.glow.visible = false; this.core.visible = false; }
}
