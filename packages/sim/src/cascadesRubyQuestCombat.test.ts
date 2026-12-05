/**
 * ROOKIE MINER COUNTS ITS RUBIES ON THEIR BEAT IN A FIGHT (owner 2026-12-03: "I'm pretty sure some of our cascades
 * evolve minions also aren't tracking data in real time and we definitely need them to. That is our standard is real
 * time updating.", R-MINIONQUEST-RUBIES-01).
 *
 * Before: "get N Rubies" had no combat half. A Ruby won mid-fight (Tunneller Rik's Rally) flew to the hand on its beat,
 * but the Quest tally stood still for the whole fight and only caught up at settle, when the run minted the Ruby.
 * Now each Ruby counts on its own `onGetRuby` signal mid-fight (one `minionQuestProgress` per Ruby, right after its
 * `toHand`), the counter comes home through the carry-back, and the settle's real mint never counts it a second time.
 * Walked through the real reducer: `faceOmen` (the fight) then `resolveCombat` (the settle).
 */
import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type BoardSnapshot, type RunState } from './index';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
const foe = (s: RunState, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack: 0, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);

describe('Rookie Miner ("get 10 Rubies") counts a Ruby won in a fight on that Ruby\'s beat (R-MINIONQUEST-RUBIES-01)', () => {
  it('ticks once per Ruby mid-fight, and the settle does not count it again', () => {
    const start = {
      ...createRun(11, 'warden', 'ascent', undefined, 'set5'), phase: 'recruit', hand: [], discover: undefined, discoverQueue: undefined,
      board: [body('rm', 'k_rookieminer', { minionQuestOwner: 'rm', minionQuestProgress: 2, health: 400 }), body('rk', 'k_tunnelcharger', { health: 400 })],
    } as RunState;
    const fought = reduce({ ...start, servedBoards: { [start.wave]: foe(start, 12) } }, { type: 'faceOmen' });
    const evs = fought.lastCombat!.events as CombatEvent[];
    const minerUid = fought.lastCombat!.initial.player.find((m) => m.cardId === 'k_rookieminer')!.uid;
    // Walk the log: the tally the combat card shows after each Ruby that reached the player's hand.
    let shown = 2;
    let rubies = 0;
    const afterEachRuby: number[] = [];
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i]!;
      if (e.type === 'minionQuestProgress' && e.target === minerUid) shown = e.progress;
      if (e.type === 'toHand' && e.side === 'player' && CARD_INDEX[e.cardId]?.ruby) {
        rubies++;
        // The tick rides the Ruby's own signal: the next Quest event for the Miner, before any later Ruby.
        const next = evs.slice(i + 1).find((x) => (x.type === 'minionQuestProgress' && x.target === minerUid) || (x.type === 'toHand' && x.side === 'player'));
        afterEachRuby.push(next?.type === 'minionQuestProgress' ? next.progress : shown);
      }
    }
    expect(rubies, 'Rik won Rubies in this fight').toBeGreaterThan(1);
    expect(afterEachRuby, 'one tally step per Ruby, on its beat').toEqual(Array.from({ length: rubies }, (_, i) => 3 + i));
    // The settle mints the same Rubies into the hand; the counter is the fight's, not double.
    const settled = reduce(fought, { type: 'resolveCombat' });
    expect(settled.board.find((c) => c.uid === 'rm')?.minionQuestProgress).toBe(2 + rubies);
    expect(settled.hand.filter((c) => CARD_INDEX[c.cardId]?.ruby).length, 'the Rubies themselves still arrive').toBe(rubies);
  });
});
