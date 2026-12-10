import { describe, it, expect } from 'vitest';
import { combatSide, damageMeterOf, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, type BoardCard, type RunState } from './index';
import { applyEndOfTurn } from './recruit';

/**
 * OWNER CHANGES 2026-10-03.
 *
 *  - "Tauntbreaker -> Rally: Remove Taunt and Rise from the target. Pummel (25): Get a random Shop Spell."
 *    + ruling on PR #1939: "give tauntbreaker a once per combat flag".
 *    The Rally strip is unchanged; the new Pummel (25) is the shared damage meter (`noteDamageDealt`) with a
 *    random-Shop-Spell body (`dealtDamageGetRandomSpell` → `grantRandomSpell`), at most ONCE per combat (the
 *    `maxPerCombat` default of 1); the lifetime tally still carries between combats. Gilded: 2 spells per payout.
 *  - "Venom -> Execute. just needs the text keyword added to body". Venom already carried the V (Execute)
 *    keyword; only the body text changes.
 */

const SET2 = poolFor('set2').all.map((c) => c.id);
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set2', phase: 'recruit', embers: 20, tier: 6, ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => s.board.find((c) => c.uid === uid)!;

const foe = (attack: number, health: number, keywords: string[] = []): BoardMinion =>
  ({ cardId: 'sandbag', attack, health, keywords } as unknown as BoardMinion);
/** Tauntbreaker with its printed keywords (Ward + Flurry + Rally). */
const tb = (over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX['tauntbreaker']!;
  return { cardId: 'tauntbreaker', attack: d.attack, health: 200, keywords: [...d.keywords], sourceUid: 'tb', ...over } as unknown as BoardMinion;
};
const fight = (board: BoardMinion[], foes: BoardMinion[], tier = 6) =>
  simulate(board, foes, makeRng(5), CARD_INDEX, combatSide({ tier, poolIds: SET2 }), combatSide({ tier: 6 }));
const spellsGranted = (r: ReturnType<typeof fight>) => (r.playerHandGrants ?? []).filter((id) => CARD_INDEX[id]?.spell);
const triggers = (r: ReturnType<typeof fight>) => r.events.filter((e) => e.type === 'pummelTrigger');

describe('Tauntbreaker: "Rally: Remove Taunt and Rise from the target." (8/2, Flurry, Ward; its Pummel left 2026-12-10)', () => {
  it('the card: an 8/2 with the Rally strip and nothing else', () => {
    const c = CARD_INDEX['tauntbreaker']!;
    expect([c.tribe, c.tier, c.attack, c.health]).toEqual(['neutral', 4, 8, 2]);
    expect(c.keywords).toEqual(['DS', 'W', 'RL']);
    expect(c.effects).toEqual([
      { on: 'onAttack', do: 'onAttackStripKeywords', params: { keywords: ['T', 'R'] } },
    ]);
    expect(c.text).toBe('**Rally:** Remove **Taunt** and **Rise** from the target.');
    expect(c.goldenText).toBe('**Rally:** Remove **Taunt** and **Rise** from the target.');
  });

  it('COMBAT Rally: the struck enemy loses Taunt AND Rise, so the killing blow keeps it dead', () => {
    const r = fight([tb()], [foe(0, 3, ['T', 'R'])]);
    const lost = r.events.flatMap((e) => (e.type === 'keywordLost' ? [e.keyword] : []));
    expect(lost).toEqual(expect.arrayContaining(['T', 'R']));
    expect(r.events.some((e) => e.type === 'reborn')).toBe(false);
    expect(r.result).toBe('win');
  });

  it('SHOP Rally (Rune of Lasting Cadence fires it at End of Turn): there is no target, so no friendly is disarmed', () => {
    const s = run({ board: [body('tb', 'tauntbreaker'), body('t', 'stray', { keywords: ['T', 'R'] })], runeLastingCadence: true });
    expect(() => applyEndOfTurn(s)).not.toThrow();
    expect(at(s, 't').keywords).toEqual(['T', 'R']);
  });

  it('NO PUMMEL since 2026-12-10 (owner: "Drop Pummel, keep Ward"): any amount of damage grants nothing and logs no meter', () => {
    const r = fight([tb({ attack: 50 })], [foe(0, 400)]);
    expect(spellsGranted(r)).toHaveLength(0);
    expect(triggers(r)).toHaveLength(0);
    expect(damageMeterOf(CARD_INDEX['tauntbreaker']!)).toBeFalsy();
  });
});

describe('Venom: "Execute" (owner 2026-10-03, text only)', () => {
  it('already has the Execute behaviour (the V keyword) and now prints it; nothing else changed', () => {
    const c = CARD_INDEX['venom']!;
    expect([c.tribe, c.tier, c.attack, c.health]).toEqual(['neutral', 3, 1, 1]);
    expect(c.keywords).toEqual(['V']);
    expect(c.effects).toEqual([]);
    expect(c.text).toBe('**Execute.**');
  });

  it('the Execute it prints is real: any damage it deals destroys the minion', () => {
    const r = simulate([{ cardId: 'venom', attack: 1, health: 50, keywords: ['V'] } as unknown as BoardMinion], [foe(0, 40)],
      makeRng(1), CARD_INDEX);
    expect(r.result).toBe('win');
  });
});
