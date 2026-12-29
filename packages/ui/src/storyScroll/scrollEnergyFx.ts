/**
 * THE PICKED SCROLL'S LIGHT, playing it (R-FX-STORY-SCROLL-01). The picture is `scrollEnergyDraw.ts`. It draws over the choice screen, and behind
 * Fable's card on the table. The paper itself is DOM and is uncovered by `StoryScrolls.tsx` on the same clock (`leftAt`).
 *
 * PERF: two draw calls. Linked when the scrolls are first warmed, never on the pick.
 */
import { Container } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { pixiFx } from '../pixiFx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { drawScrollEnergy, type FableAt, type Paper, SCROLL_FUEL } from './scrollEnergyDraw';
import { PICK } from './scrollTimes';

const UNIT = 134;
interface Stage { over: FireLayer; under: FireLayer; overBox: Container; underBox: Container }
let stage: Stage | null = null;
function make(): Stage {
  const s: Stage = { over: new FireLayer(SCROLL_FUEL), under: new FireLayer(SCROLL_FUEL, 80), overBox: new Container(), underBox: new Container() };
  s.overBox.addChild(s.over.mesh); s.underBox.addChild(s.under.mesh);
  return s;
}
let end: (() => void) | null = null;

/** `paper`: the open sheet's box on the screen. `fable`: his card, null when he is not on the board. */
export function playScrollEnergy(paper: DOMRect, fable: Element | null, speed: number): void {
  if (!canSpellEdge()) return;
  end?.();
  const on = (stage ??= make()), follow = fable ? CardFollow.of(fable) : null, scale = follow ? follow.w / UNIT : paper.width / 330;
  const p: Paper = { x: (paper.left + paper.width / 2) / scale, y: paper.top / scale, w: paper.width / scale, h: paper.height / scale }, at: FableAt = { x: 0, y: 0, s: 1 };
  on.overBox.scale.set(scale); on.underBox.scale.set(scale);
  const offs = [pixiFx.mountLayer(on.overBox, 'above'), pixiFx.mountLayer(on.underBox, 'under')];
  let t = 0;
  const wall = setTimeout(() => stop(), PICK.end / speed + 1500); // a hidden tab stops the frame clock
  const off = pixiFx.addUpdater((dt) => {
    t += (dt / Math.max(0.01, pixiFx.getTimeScale())) * speed;
    if (t > PICK.end) { stop(); return; }
    if (follow) { const { now } = follow.update(); at.x = now.x / scale; at.y = now.y / scale; at.s = now.s; }
    on.over.buf.reset(); on.under.buf.reset();
    drawScrollEnergy(on.under.buf, on.over.buf, t, p, follow ? at : null);
    on.over.commit(); on.under.commit();
  });
  const stop = (): void => {
    if (end !== stop) return;
    end = null; clearTimeout(wall); off(); on.over.clear(); on.under.clear();
    for (const o of offs) o();
  };
  end = stop;
}

let warmed = false;
export function warmScrollEnergy(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot !== 'above' && slot !== 'under') return;
    setTimeout(() => { const s = (stage ??= make()); (slot === 'above' ? s.over : s.under).link(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(() => end?.()); });
}
