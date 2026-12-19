/**
 * REBIRTH's pillar of phoenix fire (owner 2026-09-26: the trigger was "not noticeable"): the pre-rendered flame
 * sheaf (`--rb-pillar`, rebirthCrown.ts) erupting up from the returning unit's slot. It is a pair of short-lived
 * DOM nodes, not a class on the unit, so it burns its full length even when the reborn beat (and with it the
 * `rebirthing` class) ends early at a fast combat speed:
 *  · BACK — behind the card, the soft rising flame the body re-forms out of;
 *  · FLASH (`.rbflash`) — a brief white-blue glow over the body as it lands.
 * Hosted on the combat `.unit` (NOT the `.card`, whose own re-form animates opacity and scale and would hide
 * and shrink the fire with it), else on the shop `.card`, else a fixed-position node at the rect (the tuner's
 * screen-centre burst). One-shot transform/opacity animations (styles.css "REBIRTH PILLAR"); each node removes
 * itself after its run. Presentation only.
 */
import { getRebirthConfig } from '../rebirthConfig';
import { liveCombatSpeed } from '../floatConfig';
import { stageHost, toStage, xToStage, yToStage } from '../stage';

type Rect = { cx: number; cy: number; w: number; h: number };

/** A screen-measured rect in layout px, for the fixed-position nodes below (screen -> stage, stage.ts). */
const rectToStagePx = (r: Rect): Rect => ({ cx: xToStage(r.cx), cy: yToStage(r.cy), w: toStage(r.w), h: toStage(r.h) });

/** The element the pillar should live in for `uid`: its combat `.unit`, else its shop `.card`, else null. */
export function pillarHostFor(uid: string | null): HTMLElement | null {
  if (!uid || typeof document === 'undefined') return null;
  const card = document.querySelector<HTMLElement>(`.card[data-uid="${uid.replace(/["\\]/g, '\\$&')}"]`);
  if (!card) return null;
  const parent = card.parentElement;
  return parent && parent.classList.contains('unit') ? parent : card;
}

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

export function spawnRebirthPillar(host: HTMLElement | null, screenRect: Rect | null): void {
  if (typeof document === 'undefined') return;
  const durMs = 1050 * getRebirthConfig().burstTime;
  const made: HTMLElement[] = [];
  if (host) {
    const back = document.createElement('div');
    back.className = 'rbpillar back';
    back.setAttribute('aria-hidden', 'true');
    host.insertBefore(back, host.firstChild);
    const front = document.createElement('div');
    front.className = 'rbflash';
    front.setAttribute('aria-hidden', 'true');
    host.appendChild(front);
    made.push(back, front);
  } else if (screenRect) {
    const rect = rectToStagePx(screenRect);
    const el = document.createElement('div');
    el.className = 'rbpillar fixed';
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${rect.cx}px`;
    el.style.top = `${rect.cy + rect.h * 0.46}px`;
    el.style.setProperty('--cw', `${Math.max(rect.w, rect.h * 0.75)}px`);
    stageHost().appendChild(el);
    made.push(el);
  }
  // Each node's burn is timed by `--combat-speed`: stamp the speed it starts at (floatConfig.ts "The LIVE speed").
  for (const el of made) el.style.setProperty('--combat-speed', String(liveCombatSpeed()));
  if (made.length) window.setTimeout(() => { for (const el of made) el.remove(); }, durMs + 80);
}
