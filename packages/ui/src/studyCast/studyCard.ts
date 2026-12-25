/**
 * THE CARD THAT BURNS (R-FX-QUICK-STUDY-01): the game's own Quick Study card, kept drawn and unseen, so a cast only has to copy it. It is
 * moved by `transform` and `opacity` alone and stands under the effects canvas, so the fire is always in front of it.
 */
import { stageHost, toStage, xToStage, yToStage } from '../stage';
import { CARD_W, type CardPose } from './studyDraw';

export const STUDY_HOST = 'studycast-stock';

/** One copy of it on screen (`host`: another spell's, Lantern of Souls). Null when there is none to copy (no run on screen). */
export class StudyCard {
  private constructor(private readonly el: HTMLElement, private readonly glow: HTMLElement, private readonly mx: number, private readonly my: number, private readonly w: number) {}
  static make(host = STUDY_HOST): StudyCard | null {
    if (typeof document === 'undefined') return null;
    const face = document.querySelector<HTMLElement>(`.${host} .studycast-face`), plate = face?.querySelector<HTMLElement>('.cardplate') ?? face?.querySelector<HTMLElement>('.card');
    if (!face || !plate) return null;
    const o = face.getBoundingClientRect(), r = plate.getBoundingClientRect();
    if (r.width <= 0) return null;
    const el = document.createElement('div'), copy = face.cloneNode(true) as HTMLElement, glow = plate.cloneNode(true) as HTMLElement; // the card's own shape, white
    for (const n of [copy, ...copy.querySelectorAll<HTMLElement>('[id], [data-uid]')]) { n.removeAttribute('id'); n.removeAttribute('data-uid'); }
    el.className = 'studycast-card'; el.setAttribute('aria-hidden', 'true');
    glow.removeAttribute('style'); glow.className = 'studycast-glow';
    const x = toStage(r.left - o.left), y = toStage(r.top - o.top), w = toStage(r.width), h = toStage(r.height);
    glow.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    el.style.transformOrigin = `${x + w / 2}px ${y + h / 2}px`;
    el.append(copy, glow);
    el.style.opacity = '0';
    stageHost().appendChild(el);
    return new StudyCard(el, glow, x + w / 2, y + h / 2, w);
  }
  /** `p` in picture units, `z` the card's size there, `scale` screen px to a unit. */
  pose(p: CardPose | null, z: number, scale: number): void {
    if (!p) { this.el.style.opacity = '0'; return; }
    const s = (toStage(CARD_W * z * scale) / this.w) * p.s;
    this.el.style.transform = `translate(${(xToStage(p.x * scale) - this.mx).toFixed(2)}px, ${(yToStage(p.y * scale) - this.my).toFixed(2)}px) scale(${s.toFixed(4)})`;
    this.el.style.opacity = p.al.toFixed(3);
    this.glow.style.opacity = p.hot.toFixed(3);
  }
  drop(): void { this.el.remove(); }
}
