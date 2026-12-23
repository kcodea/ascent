/**
 * HYDRASKUS, DEEP BREATHS (R-FX-HYDRA-BREATH-01): the picture alone, ported line for line from Mike's pick on the concept page
 * (tab G, 2026-12-21). A pure function of `t` and the plan. Units: a card's frame is 190 wide.
 *
 * Everything lies on the table UNDER the cards: nothing darkens the board, nothing is drawn over his stat badges or his art. The
 * Demons that eat show nothing of his: each bite is Consume's own Shard Stream.
 */
import { eOut, halo, lerp, motes, type Node, RX, RY, spread, SPREAD, sst } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { BREATH, breathLevel, breathOn, type BreathPlan } from './breathTiming';

/** The soft wave one bite breathes out: an aura that leaves his rim, rolls off across the table and thins out. No line, no ring. */
function wave(e: Pen, b: number, S: Node, i: number): void {
  const ms = 560;
  if (b < 0 || b > ms) return;
  const v = b / ms, k = S.k * 1.7;
  e.q(K.AURA, S.x, S.y, RX * k, RY * k, 0, 0.58, 0.66 * 0.95 * sst(0, 0.14, v) * (1 - sst(0.32, 1, v)), 0.45, 0.13 + i * 0.21, lerp(-0.04, 0.7 * SPREAD, eOut(v)), 0.6 * sst(0.3, 1, v) + 2, b * 0.004);
}

/** Draw the play at `t`. `lite`: the riding motes are left out (a phone). */
export function drawBreath(e: Pen, p: BreathPlan, t: number, S: Node, lite: boolean): void {
  const on = breathOn(p, t);
  if (on <= 0.01) return;
  const br = breathLevel(p, t), k = S.k * 1.7;
  e.on(S);
  // The aura that sits under him and breathes.
  e.q(K.AURA, S.x, S.y, RX * k, RY * k, 0, 0.55, 0.66 * on, 0.45, 0.37, lerp(0, 0.24 * SPREAD, br), 2.6, t * 0.003);
  halo(e, S, spread(lerp(1.25, 1.8, br)), 0.5, 0.5 * on);
  // Each bite's out-breath, with a few motes riding it.
  p.bites.forEach((b, i) => {
    const w = t - b - BREATH.burst;
    wave(e, w, S, i);
    if (!lite) motes(e, w, S, 6, 40 + i * 7, 80, 520, 0.9, 0.8);
  });
}
