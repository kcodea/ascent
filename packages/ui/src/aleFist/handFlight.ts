/**
 * REINFORCING ALE's cards on their way to the hand (R-FX-REINFORCING-ALE-01). The card is really in the hand the whole time: it is only out
 * of sight there while a copy of it jumps up off the table and flies to the very place it rests, where the two change over.
 *
 * The real card keeps the pointer, so it can be hovered, picked up or played at any moment: the first touch of it ends the flight and it is
 * simply there. So does anything that takes the card away, and a timer nobody can stop: no path leaves a card out of sight, or two of it.
 *
 * PERF: the copy is made and painted before it is shown, then moved with one `transform`. The hand is measured when it sets off, and again
 * only if the hand changes (`handMoved`).
 */
import { onShopAction } from '../fx/actionPressure';
import { rectToStage, stageHost, toStage, xToStage, yToStage } from '../stage';
import { eBack, eIn, lerp, seg, sst } from './ease';
import { FIST } from './fistPlan';

/** Nobody came for it: the card shows itself (ms at 1x). */
const GIVE_UP = 3200;
const OUT = 0.001; // painted, and not seen

interface Card { el: HTMLElement; speed: number; timer: ReturnType<typeof setTimeout>; flight: Flight | null; off: () => void }
const cards = new Map<string, Card>();
export const cardsWaiting = (): number => cards.size;
export const isWaiting = (key: string): boolean => cards.has(key);

/** This card of the hand came from an Ale: keep it out of sight until it jumps up off the table. */
export function holdCard(key: string, el: HTMLElement, speed = 1): boolean {
  if (cards.has(key)) return false;
  for (const a of el.getAnimations?.() ?? []) if (['handpop', 'cardpop'].includes((a as CSSAnimation).animationName)) a.finish(); // its usual entrance
  const touched = (): void => finish(key);
  el.style.setProperty('opacity', '0', 'important');
  el.addEventListener('pointerenter', touched); el.addEventListener('pointerdown', touched);
  cards.set(key, {
    el, speed, flight: null, timer: setTimeout(() => finish(key), GIVE_UP / Math.min(1, speed)),
    off: () => { el.removeEventListener('pointerenter', touched); el.removeEventListener('pointerdown', touched); el.style.removeProperty('opacity'); },
  });
  return true;
}

/** The card is in the hand, in sight, and nothing else of it is left. */
export function finish(key: string): void {
  const c = cards.get(key);
  if (!c) return;
  cards.delete(key);
  clearTimeout(c.timer);
  c.off();
  c.flight?.box.remove();
}
export function finishAll(): void { for (const k of [...cards.keys()]) finish(k); }

interface Pose { x: number; y: number }
export interface Flight {
  box: HTMLElement;
  /** Where it jumps up (stage px), and how big it is there. */
  from: Pose; size: number;
  /** The middle of the resting card (stage px), and where that is in the copy's own box. */
  rest: Pose; mid: Pose;
  /** The hand moved under it: where it was heading, and when that changed. */
  was: Pose | null; turned: number;
  /** Pictures that had not loaded yet when it was copied, each with the one on the real card: they appear together. */
  late: [Element, Element][];
}

/** The layout box of a card in the hand, stage px: no transform on it counts. */
function seatOf(el: HTMLElement): { left: number; top: number; width: number; height: number } | null {
  const host = el.offsetParent;
  if (!host || el.offsetWidth <= 0) return null;
  const h = rectToStage(host.getBoundingClientRect());
  return { left: h.left + el.offsetLeft, top: h.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
}

/** A copy of the card in the hand's own dress, exactly over it, drawn but not seen yet. It never carries the card's name: nothing may find it. */
function copyOf(el: HTMLElement, foe: boolean): { box: HTMLElement; mid: Pose; rest: Pose; portrait: number; late: [Element, Element][] } | null {
  const seat = seatOf(el);
  if (!seat) return null;
  const copy = el.cloneNode(true) as HTMLElement, cs = getComputedStyle(el);
  for (const n of [copy, ...copy.querySelectorAll('[data-uid]')]) n.removeAttribute('data-uid');
  const twins = copy.querySelectorAll('*'), late = [...el.querySelectorAll('*')].flatMap((n, i): [Element, Element][] => (n.classList.contains('art-pending') && twins[i] ? [[n, twins[i]!]] : []));
  copy.classList.remove('popin', 'popdelay');
  copy.style.removeProperty('opacity');
  copy.style.setProperty('--hand-glide', '0px');
  copy.style.animation = 'none'; copy.style.transition = 'none';
  const box = document.createElement('div');
  box.className = 'alefist-card';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${seat.left}px;top:${seat.top}px;width:${seat.width}px;height:${seat.height}px;opacity:${OUT}`;
  if (foe) {
    Object.assign(copy.style, { position: 'absolute', left: '0', top: '0', margin: '0', width: `${seat.width}px`, height: `${seat.height}px`, translate: cs.translate, rotate: cs.rotate, transformOrigin: cs.transformOrigin });
    box.appendChild(copy);
  } else {
    const zone = document.createElement('div'), row = document.createElement('div'), slot = document.createElement('div');
    zone.className = 'zone'; zone.dataset.zone = 'hand';
    row.className = 'row hand'; slot.className = 'alefist-slot';
    slot.appendChild(copy); row.appendChild(slot); zone.appendChild(row); box.appendChild(zone);
  }
  stageHost().appendChild(box);
  const whole = rectToStage((copy.querySelector('.cardplate') ?? copy).getBoundingClientRect()), frame = rectToStage((copy.querySelector('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)') ?? copy).getBoundingClientRect());
  const rest = { x: whole.left + whole.width / 2, y: whole.top + whole.height / 2 };
  const mid = { x: rest.x - seat.left, y: rest.y - seat.top };
  box.style.transformOrigin = `${mid.x}px ${mid.y}px`;
  return { box, mid, rest, portrait: frame.width, late };
}

export interface Launch {
  /** Where it jumps up, screen px, and how many px a minion on the board is wide there. */
  x: number; y: number; minion: number;
  /** A card of the foe's hand, face down. */
  foe?: boolean;
}
/** Make the copy ready, before it is seen. False when the card is not in the hand (or no longer waits). */
export function prepare(key: string, at: Launch): boolean {
  const c = cards.get(key);
  if (!c || c.flight) return !!c?.flight;
  const made = c.el.isConnected ? copyOf(c.el, at.foe === true) : null;
  if (!made) { finish(key); return false; }
  // Its picture a little smaller than a minion on the board: about the size it has in the hand, so it hides little of the table.
  const size = made.portrait > 0 ? Math.min(1.6, Math.max(0.6, (toStage(at.minion) * (at.foe ? 0.7 : 0.85)) / made.portrait)) : 1;
  c.flight = { box: made.box, mid: made.mid, rest: made.rest, size, from: { x: xToStage(at.x), y: yToStage(at.y) }, was: null, turned: 0, late: made.late };
  clearTimeout(c.timer);
  c.timer = setTimeout(() => finish(key), (FIST.pop + FIST.land + FIST.next * 4 + 1500) / Math.min(1, c.speed));
  return true;
}

/** Its way to the hand: it gathers speed and eases in on its place. */
const way = (u: number): number => { const s = u * u * (3 - 2 * u); return 0.35 * u * u * u + 0.65 * s * s * (3 - 2 * s) * 0.4 + 0.65 * s * 0.6; };
export interface CardPose { x: number; y: number; scale: number; rot: number; alpha: number }
/** The copy at `b` ms from its jump, `from` one place `to` another. At `FIST.land` it is exactly the card at rest. */
export function cardPose(b: number, from: Pose, to: Pose, size: number, out: CardPose = { x: 0, y: 0, scale: 1, rot: 0, alpha: 1 }): CardPose {
  const u = way(seg(b, FIST.full + FIST.hold, FIST.land)), up = b < FIST.full ? Math.max(0.02, lerp(0.2, 1, eBack(seg(b, 0, FIST.full)))) : 1;
  const bob = -8 * Math.sin(Math.PI * seg(b, 0, FIST.full + FIST.hold)) * (1 - u);
  out.x = lerp(from.x, to.x, u); out.y = lerp(from.y, to.y, u) + bob;
  out.scale = up * lerp(size, 1, u) * (1 + 0.18 * Math.sin(Math.PI * u)); // it passes close to you on the way
  out.rot = 0.05 * Math.sin(b * 0.008) * (1 - u) * sst(0, 60, b);
  out.alpha = Math.min(1, b / 40);
  return out;
}
const POSE: CardPose = { x: 0, y: 0, scale: 1, rot: 0, alpha: 1 }, TO: Pose = { x: 0, y: 0 };
/** Move it. False once it is in the hand (or was taken): nothing of it is left to draw. */
export function fly(key: string, b: number): CardPose | null {
  const c = cards.get(key), f = c?.flight;
  if (!c || !f) return null;
  if (!c.el.isConnected || b >= FIST.land) { finish(key); return null; }
  if (f.late.length > 0) f.late = f.late.filter(([mine, its]) => { if (mine.classList.contains('art-pending')) return true; its.setAttribute('class', mine.getAttribute('class') ?? ''); return false; });
  if (b < 0) return POSE;
  if (f.was) {
    if (f.turned < 0) f.turned = b;
    const k = eIn(1 - seg(b, f.turned, f.turned + 140));
    TO.x = lerp(f.rest.x, f.was.x, k); TO.y = lerp(f.rest.y, f.was.y, k);
  } else { TO.x = f.rest.x; TO.y = f.rest.y; }
  const p = cardPose(b, f.from, TO, f.size, POSE);
  const home = { x: parseFloat(f.box.style.left) + f.mid.x, y: parseFloat(f.box.style.top) + f.mid.y };
  f.box.style.transform = `translate(${(p.x - home.x).toFixed(2)}px, ${(p.y - home.y).toFixed(2)}px) rotate(${p.rot.toFixed(4)}rad) scale(${p.scale.toFixed(4)})`;
  f.box.style.opacity = p.alpha.toFixed(3);
  return p;
}

/** The hand changed (a card came, went or was moved): every card in the air heads for its new place, and wears the tilt it has there. */
export function handMoved(): void {
  for (const [key, c] of [...cards]) {
    const f = c.flight;
    if (!f) continue;
    const seat = c.el.isConnected ? seatOf(c.el) : null;
    if (!seat) { finish(key); continue; }
    const rest = { x: seat.left + f.mid.x, y: seat.top + f.mid.y }, copy = f.box.querySelector<HTMLElement>('.alefist-slot > *');
    const tilt = c.el.style.getPropertyValue('--fan-rot');
    if (copy && tilt) copy.style.setProperty('--fan-rot', tilt);
    if (Math.abs(rest.x - f.rest.x) < 0.5 && Math.abs(rest.y - f.rest.y) < 0.5) continue;
    f.was = { ...f.rest }; f.turned = -1; f.rest = rest;
  }
}

// RAPID INPUT (R-PERF-APM-01): the cards still in the air are simply there.
onShopAction((rapid) => { if (rapid) for (const k of [...cards.keys()]) if (k.startsWith('shop:')) finish(k); });
