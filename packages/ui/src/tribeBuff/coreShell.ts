/**
 * BORN IN CRYSTAL (R-FX-CORE-BORN-01): a minion the Boundless Core's Echo and Rally were waiting for arrives inside a closed pink
 * crystal. It opens as the numbers go up, and the pieces fade as they part. It lies on the card itself, over the frame and under the Attack
 * and Health, so it goes wherever the card goes. One small canvas per arriving card, for half a second.
 */
import { pixiFx } from '../pixiFx';

const TAU = Math.PI * 2, W = 62, H = 80, K = 10;
/** ms the crystal takes to open and be gone, and how far its pieces travel. */
const OPEN = 240, PART = 26;
/** The picture's half size, in the sketch's units: the crystal and the room its pieces need. */
const BOX = { w: 100, h: 118 };
const PX = 2;
/** A card frame's width in the same units. */
const FRAME = 150;
type P = readonly [number, number];
type C3 = readonly [number, number, number];
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix = (c: C3, d: C3, u: number): C3 => [Math.round(lerp(c[0], d[0], u)), Math.round(lerp(c[1], d[1], u)), Math.round(lerp(c[2], d[2], u))];
const css = (c: C3, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
/** Pale rose at the top to deep magenta at the foot: dark, main, light. */
const TOP: readonly C3[] = [[196, 40, 122], [255, 112, 178], [255, 208, 230]], FOOT: readonly C3[] = [[112, 8, 74], [226, 40, 138], [255, 150, 204]];

/** One cut face: its corners, which way it leaves, and how the light falls on it. */
interface Facet { at: readonly P[]; dx: number; dy: number; deep: C3; col: C3; lite: C3; table: boolean }
const FACETS: readonly Facet[] = (() => {
  const rim = (i: number): P => { const a = (i / K) * TAU - TAU / 4; return [Math.cos(a) * (W + 5), Math.sin(a) * (H + 6) - 4]; };
  const mid = (i: number): P => { const a = ((i + 0.5) / K) * TAU - TAU / 4, r = 0.6 + 0.05 * (((i % 2) + 2) % 2); return [Math.cos(a) * W * r, Math.sin(a) * H * r - 4]; };
  const face = (at: readonly P[], i: number, table: boolean): Facet => {
    const mx = at.reduce((a, p) => a + p[0], 0) / at.length, my = at.reduce((a, p) => a + p[1], 0) / at.length, d = Math.hypot(mx, my) || 1, u = clamp(my / 150 + 0.5);
    const deep = mix(TOP[0]!, FOOT[0]!, u), main = mix(TOP[1]!, FOOT[1]!, u), lite = mix(TOP[2]!, FOOT[2]!, u);
    const li = table ? 0.45 : clamp(0.5 + 0.5 * ((-mx * 0.6 - my * 0.8) / d) * (i % 2 ? 0.7 : 1) + (((i * 7) % 10) / 10 - 0.45) * 0.3);
    return { at, dx: table ? 0 : mx / d, dy: table ? 0 : my / d, deep, col: li < 0.5 ? mix(deep, main, li * 2) : mix(main, lite, li * 2 - 1), lite, table };
  };
  const out = [face(Array.from({ length: K }, (_, i) => mid(i)), 9, true)];
  for (let i = 0; i < K; i++) out.push(face([rim(i), rim(i + 1), mid(i)], i * 2, false), face([mid(i - 1), rim(i), mid(i)], i * 2 + 1, false));
  return out;
})();

/** The crystal `b` ms after the minion arrived, opening at `hit`. Pure: time in, picture out. */
export function drawCoreShell(c: CanvasRenderingContext2D, b: number, hit: number): void {
  const open = seg(b, hit, hit + OPEN), a0 = (1 - open) ** 1.4 * seg(b, 0, 50), lit = seg(b, hit - 160, hit), far = PART * (1 - (1 - open) ** 3);
  if (a0 <= 0) return;
  c.lineJoin = 'round'; c.lineWidth = 1.2;
  for (const f of FACETS) {
    const ox = f.dx * far, oy = f.dy * far, al = (f.table ? lerp(0.62, 0.3, lit) : 0.86) * a0;
    c.beginPath();
    f.at.forEach((p, q) => (q ? c.lineTo(p[0] + ox, p[1] + oy) : c.moveTo(p[0] + ox, p[1] + oy)));
    c.closePath();
    const g = c.createLinearGradient(ox - 30, oy - 70, ox + 30, oy + 70);
    g.addColorStop(0, css(mix(f.col, [255, 255, 255], 0.22 + 0.25 * lit), al)); g.addColorStop(1, css(mix(f.col, f.deep, 0.25), al));
    c.fillStyle = g; c.fill();
    c.strokeStyle = css(f.lite, 0.55 * a0); c.stroke();
  }
  const q = seg(b, hit - 260, hit - 20);
  if (q <= 0 || q >= 1) return;
  c.save(); // one glint slides over it while it is closed
  c.beginPath(); c.ellipse(0, -4, W, H, 0, 0, TAU); c.clip(); c.rotate(0.5);
  const x = lerp(-110, 110, q), g = c.createLinearGradient(x - 26, 0, x + 26, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(x - 26, -150, 52, 300);
  c.restore();
}

const live = new Set<() => void>();
/** Close a crystal on this card now; it opens `hit` ms (1x) from now. */
export function playCoreShell(unit: Element, hit: number, speed: number): void {
  const card = unit.matches('.card') ? unit : unit.querySelector('.card'), frame = card?.querySelector<HTMLElement>('.cinner') ?? card;
  if (!card || !(frame instanceof HTMLElement) || !(hit > 0)) return;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = BOX.w * 2 * PX; canvas.height = BOX.h * 2 * PX;
  canvas.className = 'coreshell'; canvas.setAttribute('aria-hidden', 'true');
  const k = frame.offsetWidth / FRAME; // read once; 0 where nothing is laid out
  Object.assign(canvas.style, { width: `${2 * BOX.w * k}px`, left: `${frame.offsetLeft + frame.offsetWidth / 2 - BOX.w * k}px`, top: `${frame.offsetTop + frame.offsetHeight / 2 - BOX.h * k}px` });
  card.appendChild(canvas);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale());
  let b = 0, done = false;
  const paint = (): void => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(PX, 0, 0, PX, BOX.w * PX, BOX.h * PX); drawCoreShell(ctx, b, hit); };
  const end = (): void => { if (done) return; done = true; clearTimeout(wall); stop(); live.delete(end); canvas.remove(); };
  const stop = pixiFx.addUpdater((dt) => { b += dt * rate; if (b >= hit + OPEN) end(); else paint(); });
  const wall = setTimeout(end, 3000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  live.add(end);
  paint();
}
export function clearCoreShells(): void { for (const end of [...live]) end(); }
