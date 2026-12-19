/**
 * THE UNDEAD AURA'S SOUL EDGE, the picture (R-UNDEAD-SOUL-EDGE-01). Owner 2026-12-17, on concept M of the Undead Aura
 * concept page: *"Soul edge 2 is cool build that"*.
 *
 * Two blades of soul light split at the far corner of each Undead and race down both edges of the card. They meet at the
 * Attack number with one sharp glint, and it goes up.
 *
 * A pure function of time. THE TABLE RULE: minions lie flat and the camera looks straight down, so the light runs along the
 * card's own rim and the glint's ring pulses out from the number.
 *
 * Units: card units, a minion is 190 wide (`EDGE_CARD_W`); the layer is scaled to the real size on screen.
 */
import { type FireBuf, K, type StripPoint } from '../felFire/fireMesh';

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** In ms at 1x: the blades meet and THE STATS GO UP (`hit`); the last light is gone (`end`). */
export const EDGE = { hit: 260, end: 660 } as const;
export const EDGE_CARD_W = 190;
const RX = 90;
const RY = 108;
/** The Attack number, from the card's middle. */
const NUM_X = -66;
const NUM_Y = 82;
/** Where on the rim the blades meet (the Attack number) and where they start (straight across the card from it). */
const MEET = Math.atan2(NUM_Y / RY, NUM_X / RX);
const START = MEET - Math.PI;
const SEGS = 30;

export interface Edged { x: number; y: number; from: number; seed: number }

/** The card's size as the blades meet: a small swell, then it settles. `b` = ms since the hit. */
export const edgeKick = (b: number): number => (b < 0 ? 1 : 1 + 0.085 * Math.exp(-b * 0.012) * Math.cos(b * 0.018));

const blade: StripPoint[] = Array.from({ length: SEGS + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const halo: StripPoint[] = Array.from({ length: SEGS + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);

/** `t` = the play's clock. The blades and the glint go in front of the minions, the soft light behind them. */
export function drawEdge(over: FireBuf, under: FireBuf, t: number, T: Edged): void {
  const a = t - T.from, b = a - EDGE.hit;
  if (a <= 0 || a > EDGE.end) return;
  if (b < 150) {
    under.q(K.GLOW, T.x, T.y, 160, 182, 0, 0.42, 0.42 * sst(0, 120, a) * (1 - sst(0, 150, b)), 0.85);
    const head = eIO(clamp(a / EDGE.hit)), tail = b < 0 ? Math.max(0, head - 0.62) : lerp(0.38, 1, eOut(clamp(b / 150)));
    if (head - tail > 0.01) {
      for (const d of [1, -1]) {
        for (let q = 0; q <= SEGS; q++) {
          const v = q / SEGS, an = START + d * Math.PI * lerp(tail, head, v), w = v ** 0.8 * (1 - 0.75 * sst(0.93, 1, v));
          const x = T.x + Math.cos(an) * RX * 1.03, y = T.y + Math.sin(an) * RY * 1.03, p = blade[q]!, g = halo[q]!;
          p[0] = x; p[1] = y; p[2] = 0.5 + 9 * w; p[3] = 0.62 + 0.5 * v; p[4] = sst(0, 0.25, v); p[5] = -0.42; p[6] = v;
          g[0] = x; g[1] = y; g[2] = 2 + 21 * w; g[3] = 0.5; g[4] = 0.55 * sst(0, 0.25, v); g[5] = -0.12; g[6] = v;
        }
        over.strip(halo, SEGS + 1, 0.2 + T.seed * 0.1 + d * 0.2, 1, -t * 0.002, 0.5);
        over.strip(blade, SEGS + 1, 0.5 + d * 0.2, 0.7, -t * 0.0015, 0.1);
      }
    }
  }
  if (b < 0 || b >= 320) return;
  // The glint: light on the number, two sharp rays away from it, one ring out.
  const X = T.x + NUM_X, Y = T.y + NUM_Y, u = clamp(b / 230), al = 1 - sst(0.4, 1, u), L = lerp(60, 150, eOut(u)), r = 40 + 30 * eOut(u);
  over.q(K.GLOW, X, Y, 78, 78, 0, 0.6, 0.9 * Math.exp(-b * 0.013), 0.8);
  for (const an of [-Math.PI / 4, (Math.PI * 3) / 4]) {
    over.q(K.SPARK, X - Math.cos(an) * L * 0.5, Y - Math.sin(an) * L * 0.5, L * 0.62, 9 * (1 - 0.6 * u), an + Math.PI, 1, al, 0.5, T.seed);
  }
  over.q(K.RING, X, Y, r, r, 0, 0.95, al, 0.4, T.seed, 0.1, 0, 0);
}
