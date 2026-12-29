/** REBIRTH's death: the body burns away in the pre-rendered flame sheaf (`--rb-pillar`, rebirthCrown.ts). Its return is the
 *  `rebirth-flame` look (moveFx/combatLooks.ts). Presentation only. */
import { liveCombatSpeed } from '../floatConfig';
import { stageHost, toStage, xToStage, yToStage } from '../stage';

type Rect = { cx: number; cy: number; w: number; h: number };

/** A screen-measured rect in layout px, for the fixed-position nodes below (screen -> stage, stage.ts). */
const rectToStagePx = (r: Rect): Rect => ({ cx: xToStage(r.cx), cy: yToStage(r.cy), w: toStage(r.w), h: toStage(r.h) });

/** The DEATH half: the body burns away in blue flame and a few embers hover in its empty slot until the return
 *  (owner 2026-09-26). Fixed-position nodes at the dying body's rect, because the body itself unmounts with its
 *  death beat; each removes itself after its run. One-shot transform/opacity (styles.css "REBIRTH BURN"). */
export function spawnRebirthBurn(screenRect: Rect | null): void {
  if (typeof document === 'undefined' || !screenRect) return;
  const rect = rectToStagePx(screenRect);
  const cw = Math.max(rect.w, rect.h * 0.75);
  const mk = (cls: string, top: number): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${rect.cx}px`;
    el.style.top = `${top}px`;
    el.style.setProperty('--cw', `${cw}px`);
    el.style.setProperty('--combat-speed', String(liveCombatSpeed())); // the speed it starts at (floatConfig.ts)
    stageHost().appendChild(el);
    return el;
  };
  const flame = mk('rbburn-flame', rect.cy + rect.h * 0.42);
  const embers = mk('rbburn-embers', rect.cy);
  window.setTimeout(() => { flame.remove(); embers.remove(); }, 2200);
}
