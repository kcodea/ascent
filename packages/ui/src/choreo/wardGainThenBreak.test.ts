/**
 * R-FX-WARD-GAIN-THEN-BREAK-01 (player report 2026-12-09: "The ward given by Rossler's ability when a unit is being
 * attacked isn't visually showing (it is working though)"). A Ward the swing's wind-up gives and the same hit breaks
 * must form on its own beat, with the swing parked through it.
 */
import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { buildBeats } from '../combatBeats';
import { compileMoments } from './compile';
import { wardGainSplitEnd } from './hitReactions';
import { wardGainAheadOf } from './channels/windupWaves';

const ev = (e: Record<string, unknown>): CombatEvent => e as unknown as CombatEvent;
/** Rossler's Charming, as the simulator logs it: the foe e0 swings at m0, m0 gains Ward, the hit spends it. */
const CHARMING: CombatEvent[] = [
  ev({ type: 'attack', attacker: 'e0', defender: 'm0', step: 5 }),
  ev({ type: 'questTrigger', side: 'player', flag: 'rosslerCharming', step: 6 }),
  ev({ type: 'sc', source: 'm0', text: 'Charming: Ward', side: 'player', heroPower: true, step: 6 }),
  ev({ type: 'shieldUp', target: 'm0', step: 6 }),
  ev({ type: 'shield', target: 'm0', step: 6 }),
  ev({ type: 'dmg', source: 'm0', target: 'e0', amount: 1, remainingHp: 399, step: 6 }),
  ev({ type: 'attack', attacker: 'm1', defender: 'e0', step: 8 }),
  ev({ type: 'dmg', source: 'm1', target: 'e0', amount: 1, remainingHp: 398, step: 8 }),
];

describe('a Ward gained and broken by the same swing', () => {
  it('the Ward forms on its own beat, then the hit breaks it on the next', () => {
    const ms = compileMoments(CHARMING);
    expect(ms.map((m) => [m.kind, m.start, m.end])).toEqual([
      ['attackExchange', 0, 3], ['shieldGain', 3, 4], ['shieldPop', 4, 6], ['attackExchange', 6, 7], ['damage', 7, 8],
    ]);
  });

  it('buildBeats splits at the same places', () => {
    expect(buildBeats(CHARMING).map((b) => [b.start, b.end])).toEqual(compileMoments(CHARMING).map((m) => [m.start, m.end]));
  });

  it('the swing parks through the Ward beat', () => {
    const ms = compileMoments(CHARMING);
    expect(wardGainAheadOf(ms[0]!, CHARMING, 'e0')).toBe(true);
    expect(wardGainAheadOf(ms[3]!, CHARMING, 'm1')).toBe(false); // an ordinary swing
  });

  it('a Ward that SURVIVES the swing keeps folding into the clash (Dragonscale on an attacker that is not hit back)', () => {
    const kept: CombatEvent[] = [
      ev({ type: 'attack', attacker: 'm0', defender: 'e0', step: 1 }),
      ev({ type: 'shieldUp', target: 'm0', step: 1 }),
      ev({ type: 'dmg', source: 'm0', target: 'e0', amount: 3, remainingHp: 1, step: 1 }),
    ];
    expect(wardGainSplitEnd(kept, 1)).toBe(-1);
    expect(buildBeats(kept).map((b) => [b.start, b.end])).toEqual(compileMoments(kept).map((m) => [m.start, m.end]));
    expect(wardGainAheadOf(compileMoments(kept)[0]!, kept, 'm0')).toBe(false);
  });

  it('a break on a LATER swing does not split this one', () => {
    const later: CombatEvent[] = [
      ev({ type: 'shieldUp', target: 'm0', step: 1 }),
      ev({ type: 'attack', attacker: 'e0', defender: 'm0', step: 2 }),
      ev({ type: 'shield', target: 'm0', step: 2 }),
    ];
    expect(wardGainSplitEnd(later, 0)).toBe(-1);
  });

  it('several Wards given together stay one beat; any one of them breaking splits the block off', () => {
    const two: CombatEvent[] = [
      ev({ type: 'shieldUp', target: 'm0', step: 1 }),
      ev({ type: 'shieldUp', target: 'm1', step: 1 }),
      ev({ type: 'dmg', source: 'e0', target: 'm2', amount: 1, remainingHp: 5, step: 1 }),
      ev({ type: 'shield', target: 'm1', step: 1 }),
    ];
    expect(wardGainSplitEnd(two, 0)).toBe(2);
  });
});
