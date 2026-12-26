/** ONE TYPE CARD on screen: a picture out of `types.webp` that is only ever moved, faded and brightened. Two are kept from boot. */
import { stageHost, toStage, xToStage, yToStage } from '../stage';
import { TYPE_H, TYPE_W, type TypePose } from './pickyDraw';
import { TYPES } from './pickyPlan';
import typesUrl from './types.webp';

const spare: TypeCard[] = [];
export class TypeCard {
  private readonly el = document.createElement('div');
  private readonly glow = document.createElement('div');
  private readonly shine = document.createElement('div');
  private h = 0;
  private constructor() {
    this.el.className = 'pickytype'; this.el.setAttribute('aria-hidden', 'true');
    this.el.style.backgroundImage = `url(${typesUrl})`; this.el.style.backgroundSize = `${TYPES.length * 100}% 100%`;
    this.glow.className = 'pickytype-hot'; this.shine.className = 'pickytype-shine';
    this.glow.style.maskImage = `url(${typesUrl})`; this.glow.style.maskSize = this.el.style.backgroundSize;
    this.el.append(this.shine, this.glow);
  }
  /** `scale`: screen px to a unit. */
  static take(cell: number, scale: number): TypeCard {
    const c = spare.pop() ?? new TypeCard(), at = `${(cell / (TYPES.length - 1)) * 100}% 0`;
    c.h = toStage(TYPE_H * scale);
    c.el.style.width = `${toStage(TYPE_W * scale).toFixed(2)}px`; c.el.style.height = `${c.h.toFixed(2)}px`;
    c.el.style.backgroundPosition = c.glow.style.maskPosition = at;
    c.el.style.opacity = '0';
    stageHost().appendChild(c.el);
    return c;
  }
  pose(p: TypePose | null, scale: number): void {
    if (!p) { this.el.style.opacity = '0'; return; }
    this.el.style.transform = `translate(${xToStage(p.x * scale).toFixed(2)}px, ${yToStage(p.y * scale).toFixed(2)}px) translate(-50%, -50%) rotate(${p.rot.toFixed(4)}rad) scale(${(p.s * p.flat).toFixed(4)}, ${p.s.toFixed(4)})`;
    this.el.style.opacity = p.al.toFixed(3);
    this.glow.style.opacity = p.hot.toFixed(3);
    this.shine.style.transform = `translateX(${(-160 + 420 * p.shine).toFixed(1)}%) skewX(-18deg)`;
  }
  drop(): void { this.el.remove(); if (spare.length < 2) spare.push(this); }
}
/** Its picture, decoded before the first Rally. */
export function warmTypes(): void {
  const img = new Image();
  img.src = typesUrl;
  void img.decode().catch(() => undefined);
  if (spare.length === 0) { const c = TypeCard.take(0, 1); c.drop(); }
}
