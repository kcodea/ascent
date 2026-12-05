import { describe, it, expect } from 'vitest';
import { compileTimeline } from './compileTimeline';
import { normalizePresentationBatch } from './adapters/presentationBatchAdapter';
import { DESTROY_BEAT, destroyWindowMs } from './destroyBeat';
import type { PresentationBatch } from '@game/core';

/**
 * THE DESTROY BEAT IN THE COMPILED TIMELINE (owner 2026-12-04, R-SHOP-DESTROY-FX-01): "the destroy effect is good but
 * it overlaps with summons etc, where it probably needs a quick beat". A beat that destroys a friendly board body
 * delivers the death first and reserves `destroyWindowMs`, so what it summons, grants or buffs lands after it, and the
 * timeline is longer by exactly the window. Counting beats would not prove the room exists: these read the times.
 */
let seq = 0;
const trig = (id: string, step: number, parentId?: string) => ({
  type: 'sourceTrigger' as const, id, sequence: seq++, step, phase: 'endOfTurn' as const,
  source: { kind: 'minion' as const, id: `card_${id}`, uid: `u_${id}`, label: id },
  trigger: 'onDeath', policy: 'ownBeat' as const, ...(parentId ? { parentId } : {}),
});
const destroyed = (parentId: string, uid: string) => ({
  type: 'cardDestroyed' as const, id: `d_${uid}`, sequence: seq++, step: 1, parentId,
  target: { zone: 'board' as const, uid, cardId: 'alley', side: 'player' as const },
});
const summoned = (parentId: string, uid: string) => ({
  type: 'cardSummoned' as const, id: `s_${uid}`, sequence: seq++, step: 1, parentId, cardId: 'imp',
  target: { zone: 'board' as const, uid, cardId: 'imp', side: 'player' as const },
});
const eaten = (parentId: string, uid: string) => ({
  type: 'cardDestroyed' as const, id: `e_${uid}`, sequence: seq++, step: 1, parentId,
  target: { zone: 'shop' as const, uid, cardId: 'alley', side: 'player' as const },
});
const compile = (events: unknown[]) => {
  const batch: PresentationBatch = { id: 'b', actionId: 'a', phase: 'endOfTurn', events: events as PresentationBatch['events'] };
  return compileTimeline(normalizePresentationBatch(batch));
};
const at = (t: ReturnType<typeof compile>, id: string): number => t.consequenceDeliveries.find((d) => d.consequence.id === id)!.atMs;

describe('the destroy beat', () => {
  it('a summon after a destroy lands after the death, and the timeline grows by exactly the window', () => {
    // The same beat twice: once summoning only, once destroying first. The Echo's summon is EMITTED before the
    // departure (the departure diff runs after the trigger), and still plays after it.
    seq = 0;
    const plain = compile([trig('g', 1), summoned('g', 'imp1')]);
    seq = 0;
    const withDeath = compile([trig('g', 1), summoned('g', 'imp1'), destroyed('g', 'victim')]);
    expect(at(withDeath, 'd_victim'), 'the death lands at the beat\'s delivery').toBe(at(plain, 's_imp1'));
    expect(at(withDeath, 's_imp1') - at(withDeath, 'd_victim'), 'the summon waits out the destroy window').toBe(DESTROY_BEAT.beatMs);
    expect(withDeath.durationMs - plain.durationMs).toBe(DESTROY_BEAT.beatMs);
  });

  it('two destroys stagger, and the window covers both', () => {
    seq = 0;
    const t = compile([trig('g', 1), destroyed('g', 'v1'), destroyed('g', 'v2'), summoned('g', 'imp1')]);
    expect(at(t, 'd_v2') - at(t, 'd_v1')).toBe(DESTROY_BEAT.staggerMs);
    expect(at(t, 's_imp1') - at(t, 'd_v1')).toBe(destroyWindowMs(2));
  });

  it('a nested reaction (an Echo fired by the destroy) starts after the window; the next root waits too', () => {
    seq = 0;
    const plain = compile([trig('g', 1), trig('echo', 1, 'g'), summoned('echo', 'imp1'), trig('next', 2)]);
    seq = 0;
    const t = compile([trig('g', 1), trig('echo', 1, 'g'), summoned('echo', 'imp1'), destroyed('g', 'victim'), trig('next', 2)]);
    const echo = (x: typeof t) => x.beats.find((b) => b.nodeId === 'echo')!.startMs;
    const next = (x: typeof t) => x.beats.find((b) => b.nodeId === 'next')!.startMs;
    expect(echo(t) - echo(plain)).toBe(DESTROY_BEAT.beatMs);
    expect(at(t, 's_imp1')).toBeGreaterThanOrEqual(at(t, 'd_victim') + DESTROY_BEAT.beatMs);
    expect(next(t) - next(plain)).toBe(DESTROY_BEAT.beatMs);
  });

  it('an eaten SHOP offer is not a board destroy and reserves nothing', () => {
    seq = 0;
    const plain = compile([trig('g', 1), summoned('g', 'imp1')]);
    seq = 0;
    const t = compile([trig('g', 1), eaten('g', 'offer'), summoned('g', 'imp1')]);
    expect(t.durationMs).toBe(plain.durationMs);
  });
});
