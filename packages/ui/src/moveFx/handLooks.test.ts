import { describe, expect, it } from 'vitest';
import { RANK_MEDALS } from '../rank/types';
import { HAND_LOOKS, medalColour, PASS_LANDS, RANK_DOWN_AT, RANK_UP_AT } from './handLooks';
import { type Look, type LookId, LOOKS } from './looks';
import { lightAt, poseAt, travels } from './moveFx';
import { MOVES } from './moves';

const all = Object.entries(HAND_LOOKS) as [LookId, Look][];
const once = all.filter(([, l]) => !l.lasts), lasting = all.filter(([, l]) => l.lasts);
const at = (l: Look, move: string): number => l.steps.find((s) => s.move === move)!.at;

describe('R-FX-HAND-LOOKS-01: the hand, rank and hero effects as Mike picked them', () => {
  it('each is made of moves that exist, and those that do not last are gone in about a second', () => {
    for (const [id, l] of all) for (const s of l.steps) expect(MOVES[s.move], `${id} ${s.move}`).toBeDefined();
    for (const [id, l] of once) expect(l.ms / l.pace, id).toBeLessThanOrEqual(1550);
  });
  it('a card, a medal or a minion that moves is back at rest at the end', () => {
    for (const [id, l] of once) {
      const p = poseAt(l.steps, 'T', l.ms, 0);
      expect([p.s, p.x, p.y, p.r, p.a], id).toEqual([1, 0, 0, 0, 1]);
      expect(lightAt(l.steps, 'T', l.ms, 0).a, id).toBe(0);
    }
  });
  it('only the Enchanted offer and the card on loan last, and every move in them repeats', () => {
    expect(lasting.map(([id]) => id).sort()).toEqual(['cia-hp', 'funeral-on-loan']);
    for (const [id, l] of lasting) for (const s of l.steps) expect((MOVES[s.move] as { loops?: boolean }).loops, `${id} ${s.move}`).toBe(true);
    for (const [id, l] of Object.entries(LOOKS) as [LookId, Look][]) if (!l.lasts) for (const s of l.steps) expect((MOVES[s.move] as { loops?: boolean }).loops, `${id} ${s.move}`).toBeFalsy();
  });
  it('those two are in front of the card', () => {
    for (const [id, l] of lasting) for (const s of l.steps) {
      if (s.move !== 'mistloop') expect((MOVES[s.move] as { over?: boolean }).over || s.p.over, `${id} ${s.move}`).toBeTruthy();
    }
  });
  it('the medal bursts when the new one takes its place, in the colour of the rank reached', () => {
    const up = HAND_LOOKS['rank-up'] as Look;
    for (const m of ['punch', 'hot', 'mistring', 'fly']) expect(at(up, m), m).toBe(RANK_UP_AT);
    expect(at(HAND_LOOKS['down-rank'], 'ripple')).toBe(RANK_DOWN_AT);
    expect(new Set(RANK_MEDALS.map(medalColour)).size).toBe(RANK_MEDALS.length);
  });
  it('a pass travels from its giver and lands with its last ring', () => {
    for (const id of ['duos-pass-send', 'duos-pass-arrive'] as const) { expect(travels(id)).toBe(true); expect(HAND_LOOKS[id].steps.at(-1)!.at).toBe(PASS_LANDS); }
    expect(travels('rank-up')).toBe(false);
  });
});
