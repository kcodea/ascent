/**
 * THE ARC, the carrier mark's picture (R-FX-SUNMANE-WAVE-01). A sharp tapered sliver along the top of the oval frame's
 * rim, 58 degrees either side of the top, green with a gold core: the concept's `crescent` / `arcTex` (round 5, palette
 * "Green, gold core"), painted once per weight on a canvas and handed to CSS as an image (`--sunarc-0..2`, `--sunarc-hot`
 * for the flare). The card shows it as a STATIC background: no looping animation, no per-frame paint.
 *
 * Geometry, in the concept's board px at card scale 1 (a 190 x 230 frame): the rim oval is centred 6.2 px below the
 * frame's centre, radii 79 x 102. The picture is 200 x 240 board px around that centre, painted at `PX` canvas px each.
 */
const PX = 3;
/** The picture's size in board px, and where its centre sits (board px below the frame's centre). */
export const ARC_BOX = { w: 200, h: 240, dy: 6.2 } as const;
const ARC = { rx: 79, ry: 102, span: 1.01, W: [4.2, 5.2, 6.4] as const };
/** The concept's "Green, gold core" palette (`COLS.mix`). */
const K0 = { edge: 'rgba(5,40,10,.8)', glow: 'rgba(70,210,50,.95)', body: '#38c02e', core: '#ffd24a', hot: '#fff8dc' } as const;

function crescent(g: CanvasRenderingContext2D, W: number, grow = 0): void {
  const N = 72, cx = (ARC_BOX.w * PX) / 2, cy = (ARC_BOX.h * PX) / 2, rx = (ARC.rx + grow) * PX, ry = (ARC.ry + grow) * PX;
  const out: [number, number][] = [], inn: [number, number][] = [];
  for (let q = 0; q <= N; q++) {
    const u = -1 + (2 * q) / N, a = -Math.PI / 2 + u * ARC.span, c = Math.cos(a), s = Math.sin(a);
    const px = cx + rx * c, py = cy + ry * s;
    let nx = c / rx, ny = s / ry;
    const l = Math.hypot(nx, ny); nx /= l; ny /= l;
    // The concept's taper: full width at the top, to a point at each end. `W` is board px of the whole width.
    const w = ((W * PX) / 2) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 4));
    out.push([px + nx * w, py + ny * w]);
    inn.push([px - nx * w, py - ny * w]);
  }
  g.beginPath();
  out.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  for (let i = inn.length - 1; i >= 0; i--) g.lineTo(inn[i]![0], inn[i]![1]);
  g.closePath();
}
function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = ARC_BOX.w * PX; c.height = ARC_BOX.h * PX;
  return [c, c.getContext('2d')];
}
/** One weight of the mark (`arcTex(lv, REVEAL)`). */
function arcUrl(lv: 0 | 1 | 2): string {
  const [c, g] = canvas();
  if (!g) return '';
  const W = ARC.W[lv];
  g.shadowColor = K0.glow; g.shadowBlur = 4.5 * PX; crescent(g, W + 1.6); g.fillStyle = K0.edge; g.fill(); g.shadowBlur = 0;
  crescent(g, W); g.fillStyle = K0.body; g.fill();
  crescent(g, W * 0.62); g.fillStyle = K0.core; g.fill();
  crescent(g, W * 0.26); g.fillStyle = K0.hot; g.fill();
  return c.toDataURL('image/png');
}
/** The flare over the mark when its carrier attacks (`arcHot`). */
function hotUrl(): string {
  const [c, g] = canvas();
  if (!g) return '';
  g.shadowColor = K0.glow; g.shadowBlur = 11 * PX; crescent(g, 9); g.fillStyle = K0.core; g.fill(); g.shadowBlur = 0;
  crescent(g, 4); g.fillStyle = K0.hot; g.fill();
  return c.toDataURL('image/png');
}

let painted = false;
/** Paint the three weights and the flare once and hand them to CSS (`:root` custom properties), each in its own task so
 *  boot never takes one long frame for it. Idempotent. */
export function paintSunArcs(): void {
  if (painted || typeof document === 'undefined') return;
  painted = true;
  const jobs: Array<[string, () => string]> = [
    ['--sunarc-0', () => arcUrl(0)], ['--sunarc-1', () => arcUrl(1)], ['--sunarc-2', () => arcUrl(2)], ['--sunarc-hot', hotUrl],
  ];
  for (const [name, paint] of jobs) {
    setTimeout(() => {
      try { const u = paint(); if (u) document.documentElement.style.setProperty(name, `url("${u}")`); } catch { /* no canvas: no arc picture */ }
    }, 0);
  }
}
