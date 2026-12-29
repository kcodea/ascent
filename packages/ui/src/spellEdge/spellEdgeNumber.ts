/**
 * EDGE FIRE'S NUMBERS. Gold Attack, red Health, a thin dark outline (Mike, 2026-12-29; it was twice as thick). Each is painted ONCE, cold and white hot, on
 * two small canvases; after that only `transform` and `opacity` change, so a number costs one paint and no layout.
 */
import { stageHost, toScreen } from '../stage';
import type { NumberPose } from './spellEdgeDraw';

const ATTACK = ['#fffbd6', '#ffd23f', '#f59314', '#a84a04'];
const HEALTH = ['#ffc08f', '#ff5236', '#d81714', '#78040b'];
const SLASH = ['#fff7e0', '#f4dcae', '#d9b77c', '#8d6a35'];
const HOT = ['#ffffff', '#fffbe6', '#fff3b0', '#ffe9a0'];
/** How wide the outline's stroke is, as a share of the number's size. Half of it shows. */
export const OUTLINE = 0.13;
const STOPS = [0, 0.4, 0.62, 1];
/** An Attack, a Health, or the pair. */
export interface Pair { attack?: number; health?: number }

function paint(c: HTMLCanvasElement, v: Pair, size: number, ratio: number, hot: boolean): void {
  const g = c.getContext('2d');
  if (!g) return;
  const parts: [string, string[]][] = [];
  if (v.attack !== undefined) parts.push([`+${v.attack}`, ATTACK]);
  if (v.attack !== undefined && v.health !== undefined) parts.push(['/', SLASH]);
  if (v.health !== undefined) parts.push([`+${v.health}`, HEALTH]);
  const font = `900 ${size}px Outfit, sans-serif`;
  g.font = font;
  const ws = parts.map(([s]) => g.measureText(s).width), w = ws.reduce((a, b) => a + b, 0), W = Math.ceil(w + size), H = Math.ceil(size * 1.7);
  c.width = Math.ceil(W * ratio); c.height = Math.ceil(H * ratio);
  c.style.width = `${W}px`; c.style.height = `${H}px`; c.style.left = `${-W / 2}px`; c.style.top = `${-H / 2}px`;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.font = font; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const Y = H / 2 + size * 0.35;
  const each = (f: (s: string, x: number, k: string[]) => void): void => { let x = (W - w) / 2; parts.forEach(([s, k], i) => { f(s, x, k); x += ws[i]!; }); };
  if (!hot) {
    g.globalAlpha = 0.5; g.strokeStyle = '#000'; g.lineWidth = size * (OUTLINE + 0.03); each((s, x) => g.strokeText(s, x, Y + size * 0.07)); g.globalAlpha = 1;
    g.strokeStyle = '#200c04'; g.lineWidth = size * OUTLINE; each((s, x) => g.strokeText(s, x, Y));
  }
  each((s, x, k) => {
    const q = g.createLinearGradient(0, Y - size * 0.72, 0, Y + size * 0.02);
    (hot ? HOT : k).forEach((col, i) => q.addColorStop(STOPS[i]!, col));
    g.fillStyle = q; g.fillText(s, x, Y);
  });
}

export class EdgeNumber {
  private readonly el = document.createElement('div');
  private readonly cold = document.createElement('canvas');
  private readonly hot = document.createElement('canvas');
  constructor() { this.el.className = 'spelledge-num'; this.el.append(this.cold, this.hot); }
  /** `size` in stage px. */
  show(v: Pair, size: number): void {
    const ratio = Math.min(3, (window.devicePixelRatio || 1) * toScreen(1));
    paint(this.cold, v, size, ratio, false); paint(this.hot, v, size, ratio, true);
    this.el.style.opacity = '0';
    stageHost().appendChild(this.el);
  }
  /** `x`, `y` in stage px. */
  move(x: number, y: number, tilt: number, k: number, p: NumberPose): void {
    const s = p.s * k, flat = 1 / Math.sqrt(p.sy);
    this.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${tilt.toFixed(4)}rad) scale(${(s * flat).toFixed(4)}, ${(s * p.sy).toFixed(4)})`;
    this.el.style.opacity = p.al.toFixed(3);
    this.hot.style.opacity = Math.min(1, p.hot * p.hot * 1.6).toFixed(3);
  }
  hide(): void { this.el.remove(); }
}
