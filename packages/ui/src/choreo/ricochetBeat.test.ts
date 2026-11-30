import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, RICOCHET_HIT_KEY, type BoardMinion, type CombatEvent } from '@game/core';
import { replayBeats, replayOrder } from './replayOrder';
import { hasRicochetHit, ricochetHitsIn, ricochetLeadMs } from './channels/ricochetHits';
import { RICOCHET_FX, ricochetLandAt } from '../ricochetFx/ricochetFxConfig';

/**
 * RICOCHET, PRESENTED (keyword `RC`, R-RICOCHET-01). Graded on SIMULATED fights through the runtime path
 * (`replayOrder` + `replayBeats`), so the shape is the simulator's:
 *
 *   attack (wind-up) → the clash (main hit + retaliation) → THE SPLASH (its own beat) → the clash's deaths
 *
 * - the splash is a beat of its own, right after the impact, so it reads as a consequence of the hit;
 * - every splash target is a SOURCE-ATTRIBUTED consequence: its hit names the attacker, and the bounce leaves from the
 *   swing's target;
 * - the clock holds the splash beat for the bounce's flight (`ricochetLeadMs`), longer when there are two landings.
 */
const bm = (cardId: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, keywords: [], ...extra });
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 5) =>
  simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));

function swingBeats(events: CombatEvent[], attacker: string) {
  const ordered = replayOrder(events);
  const beats = replayBeats(events);
  const ai = beats.findIndex((m) => m.primary.type === 'attack' && m.primary.attacker === attacker);
  expect(ai, 'the Ricochet body swings').toBeGreaterThanOrEqual(0);
  return { ordered, beats, ai, defender: (beats[ai]!.primary as Extract<CombatEvent, { type: 'attack' }>).defender };
}

describe('Ricochet presentation: the splash is its own beat, each target attributed', () => {
  it('attack → impact → splash beat (every splash hit in it, nothing else of the clash) → deaths', () => {
    const r = fight([bm('dm_pitlord', 8, 500, { keywords: ['RC'] })], [bm('trainingdummy', 0, 3), bm('trainingdummy', 0, 3), bm('trainingdummy', 0, 3), bm('trainingdummy', 0, 3)]);
    const me = r.initial.player[0]!.uid;
    const { ordered, beats, ai, defender } = swingBeats(r.events, me);
    const si = beats.findIndex((m, i) => i > ai && hasRicochetHit(m, ordered));
    expect(si, 'a splash beat follows the swing').toBeGreaterThan(ai);
    const impact = beats[ai + 1]!;
    expect(hasRicochetHit(impact, ordered), 'the impact beat carries none of the splash').toBe(false);
    expect(si, 'the splash is the beat right after the impact').toBe(ai + 2);
    // Every Ricochet hit of the swing sits in the splash beat.
    const all = ordered.filter((e) => (e as { key?: string }).key === RICOCHET_HIT_KEY).length;
    const splash = beats[si]!;
    let inBeat = 0;
    for (let i = splash.start; i < splash.end; i++) if ((ordered[i] as { key?: string }).key === RICOCHET_HIT_KEY) inBeat++;
    expect(inBeat).toBe(all > 0 ? Math.min(all, 2) : 0);
    // The clash's deaths come after the splash (its own beat or later).
    const deathBeat = beats.findIndex((m, i) => i > si && (() => { for (let k = m.start; k < m.end; k++) if (ordered[k]?.type === 'death') return true; return false; })());
    expect(deathBeat).toBeGreaterThan(si);
    // Each splash target is a source-attributed consequence.
    const groups = ricochetHitsIn(splash, ordered);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.source).toBe(me);
    expect(groups[0]!.cardId).toBe('dm_pitlord');
    expect(groups[0]!.origin, 'the bounce leaves the swing\'s target').toBe(defender);
    expect(groups[0]!.targets).toHaveLength(2);
    expect(groups[0]!.targets).not.toContain(defender);
  });

  it('the clock holds the splash for the flight: the last landing plus a breath, longer for two landings', () => {
    const two = fight([bm('dm_pitlord', 8, 500, { keywords: ['RC'] })], [bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40)]);
    const one = fight([bm('dm_pitlord', 8, 500, { keywords: ['RC'] })], [bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40)]);
    const lead = (r: typeof two) => {
      const { ordered, beats } = swingBeats(r.events, r.initial.player[0]!.uid);
      const splash = beats.find((m) => hasRicochetHit(m, ordered))!;
      return { ms: ricochetLeadMs(splash, ordered), n: ricochetHitsIn(splash, ordered)[0]!.targets.length };
    };
    const a = lead(two), b = lead(one);
    expect(a.n).toBe(2); expect(b.n).toBe(1);
    expect(a.ms).toBe(ricochetLandAt(1) + RICOCHET_FX.readMs);
    expect(b.ms).toBe(ricochetLandAt(0) + RICOCHET_FX.readMs);
    expect(a.ms).toBeGreaterThan(b.ms);
    // Fast and punchy: the splash lands within about a third of a second of the hit.
    expect(a.ms).toBeLessThanOrEqual(350);
    expect(b.ms).toBeGreaterThanOrEqual(240);
  });

  it('a Ward-absorbed splash still names its target (its own landing), with no number', () => {
    const r = fight([bm('dm_pitlord', 8, 500, { keywords: ['RC'] })], [bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40, { keywords: ['DS'] })]);
    const { ordered, beats } = swingBeats(r.events, r.initial.player[0]!.uid);
    const splash = beats.find((m) => hasRicochetHit(m, ordered))!;
    const g = ricochetHitsIn(splash, ordered)[0]!;
    expect(g.targets).toHaveLength(1);
    const warded = r.initial.enemy[1]!.uid;
    if (g.targets[0] === warded) expect(g.damaged[0]).toBe(false);
    else expect(g.damaged[0]).toBe(true);
  });

  it('no Ricochet: no splash beat and no hold', () => {
    const r = fight([bm('dm_pitlord', 8, 500, { keywords: ['C'] })], [bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40), bm('trainingdummy', 0, 40)]);
    const beats = replayBeats(r.events);
    const ordered = replayOrder(r.events);
    expect(beats.some((m) => hasRicochetHit(m, ordered))).toBe(false);
    expect(beats.every((m) => ricochetLeadMs(m, ordered) === 0)).toBe(true);
  });
});
