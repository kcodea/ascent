import { describe, it, expect } from 'vitest';
import { CARD_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, reduce, type BoardCard, type RunState } from './index';
import { makeContext, mintRubies, castSpellFromMinion, fireOnRubyPlayed } from './recruit';

/**
 * RUNE OF MIGHT, R-RUNE-MIGHT-REAL-CAST-01 (owner report 2026-12-28): "Whenever you cast a spell, cast Might of Aeon."
 * The Might of Aeon it casts counts as a spell you cast, and a Ruby is a spell, whoever casts it. It never wakes itself.
 */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
function run(over: Partial<RunState> = {}, copies = 1): RunState {
  return {
    ...createRun(13, 'runesmith', 'ascent', CONFIG.defaultLine, 'set8'),
    tribes: [...SETS.set8.tribes], wave: 10, tier: 5, phase: 'recruit', embers: 60, recruitBuffFx: [], runeProcs: {},
    pool: Object.fromEntries(poolFor('set8').buyable.map((c) => [c.id, 5])),
    runeMight: true, ownedRunes: Array.from({ length: copies }, () => 'rune_might'), runeStacks: { rune_might: copies },
    board: [body('fiend', 'k_gemgorge'), body('sp', 'dm_smallprint', { minionQuestOwner: 'sp', minionQuestProgress: 0 }), body('b', 'dm_butcher')],
    hand: [],
    shop: ['stray', 'knit', 'dm_knocked', 'stray'].map((cardId, i) => ({ uid: `o${i}`, cardId })) as RunState['shop'],
    ...over,
  } as RunState;
}
const at = (s: RunState, uid: string) => s.board.find((c) => c.uid === uid)!;
const pouch = (uid: string) => body(uid, 'emberpouch');
const play = (s: RunState, uid: string, targetUid?: string) => reduce(s, { type: 'play', uid, ...(targetUid ? { targetUid } : {}) }) as RunState;
const mightStats = (s: RunState) => s.board.flatMap((c) => c.buffs ?? []).filter((b) => b.source === 'Might of Aeon').reduce((n, b) => n + b.attack + b.health, 0);
const ruby = (s: RunState) => { mintRubies(s, 1); return s.hand.find((c) => CARD_INDEX[c.cardId]?.ruby)!.uid; };

describe('Rune of Might casts a real spell, on every spell', () => {
  it('one spell from hand is 2 casts for Cavern Fiend: the spell and its Might of Aeon', () => {
    const s = play(run({ hand: [pouch('p')] }), 'p');
    expect(at(s, 'fiend').rubyCastTick).toBe(2);
    expect(mightStats(s)).toBe(15); // exactly one Might of Aeon: 3 minions, +2/+3 each
  });

  it('two spells make 4 casts: Cavern Fiend eats on the 3rd, and that meal counts for Small Print', () => {
    let s = run({ hand: [pouch('p1'), pouch('p2')] });
    s = play(play(s, 'p1'), 'p2');
    expect(at(s, 'fiend').rubyCastTick).toBe(4);
    expect(s.shopEaten).toHaveLength(1);
    expect(at(s, 'sp').minionQuestProgress).toBe(1);
  });

  it('a Ruby from hand wakes the rune, on a minion or on a Shop minion', () => {
    for (const target of ['b', 'o0']) {
      const s0 = run();
      const s = play(s0, ruby(s0), target);
      expect(mightStats(s), target).toBe(15);
      expect(at(s, 'fiend').rubyCastTick, target).toBe(2);
    }
  });

  it('with Rune of the Spellstone a Ruby still wakes it once, not twice', () => {
    const s0 = run({ runeSpellstone: true });
    expect(mightStats(play(s0, ruby(s0), 'b'))).toBe(15);
  });

  it("a minion's own cast wakes it too: a Ruby and a named spell", () => {
    const s = run();
    fireOnRubyPlayed(s, at(s, 'b'), 1, 1);
    expect(mightStats(s)).toBe(15);
    castSpellFromMinion(s, at(s, 'b'), CARD_INDEX['emberpouch']!);
    expect(mightStats(s)).toBe(30);
    expect(makeContext(s).state.runeMightCasting).toBe(false);
  });

  it('a stats-only landing (0 Rubies cast) wakes nothing', () => {
    const s = run();
    fireOnRubyPlayed(s, at(s, 'b'), 1, 1, undefined, 0);
    expect(mightStats(s)).toBe(0);
  });

  it('two copies cast two, and neither wakes the other', () => {
    const s = play(run({ hand: [pouch('p')] }, 2), 'p');
    expect(mightStats(s)).toBe(30);
    expect(at(s, 'fiend').rubyCastTick).toBe(3);
  });

  it('runes that answer spells with spells or Rubies still end', () => {
    const s = play(run({
      hand: [pouch('p')], questFlags: { runeRubywire: true } as RunState['questFlags'],
      ownedRunes: ['rune_might', 'rune_might', 'rune_rubywire'], runeStacks: { rune_might: 2 }, runeSpellEcho: { uses: 3, used: 0 },
      runeThresholds: [{ meter: 'spellCast', per: 1, tick: 0, buff: { target: 'shop', attack: 1, health: 1 }, sourceId: 'x' },
        { meter: 'spellCast', per: 4, tick: 0, castCards: ['staffofguel'], sourceId: 'rune_spellmarket' }] as RunState['runeThresholds'],
    }), 'p');
    expect(s.spellsCast).toBeGreaterThanOrEqual(3);
    expect(s.spellsCast).toBeLessThan(40);
  });
});
