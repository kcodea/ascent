import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './state';
import { reduce } from './reducer';

/**
 * Echoes triggered in the SHOP (Funeral on Loan, Ossuary Rite, Deathsayer, Rune of the Reliquary, a Gravetwin
 * copy) run through `RECRUIT_FACTORIES`. An `onDeath` effect with only a COMBAT factory is therefore silently
 * inert there — the card is destroyed and nothing happens (owner report 2026-08-03: a borrowed Geode Guardian
 * summoned nothing).
 */

const borrowed = (uid: string, cardId: string): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 1, health: 2, keywords: [], golden: false, borrowed: true } as never);

/** A borrowed Geode carrying +4/+4 of Rubies. Its Golems do NOT carry them (owner balance 2026-11-06): each takes 2
 *  fresh Rubies instead, and the sizes differ so a carried Golem cannot pass for a fresh one. */
const rubiedGeode = (): BoardCard =>
  ({ ...borrowed('g', 'k_geode'), attack: 6, health: 6, buffs: [{ source: 'Ruby', attack: 4, health: 4, count: 4 }] } as never);

describe('Geode Guardian borrowed from Funeral on Loan', () => {
  it('summons TWO Taunted Golems with 2 fresh Rubies each, leaving its own behind (owner balance 2026-11-06)', () => {
    const s: RunState = { ...createRun(4), board: [], hand: [rubiedGeode()], embers: 20 };
    const after = reduce(reduce(s, { type: 'play', uid: 'g' }), { type: 'resolveShopDeath' });
    expect(after.board.some((c) => c.uid === 'g'), 'the borrowed body is destroyed on play').toBe(false);
    const golems = after.board.filter((c) => c.cardId === 'gemheart-shard');
    expect(golems.length, 'the Echo summons two Golems').toBe(2);
    for (const g of golems) {
      expect(g.keywords, 'the Golem has Taunt').toContain('T');
      expect([g.attack, g.health], "1/1 + 2 Rubies, none of the Geode's").toEqual([3, 3]);
    }
  });

  it('fires the Ruby-LANDED cue, so the animation plays', () => {
    // The cue is derived by the reducer from the 'Ruby' buff-count delta, so it needs no wiring here — but it
    // is exactly what the owner asked to see, so pin that it actually reaches the UI channel.
    const s: RunState = { ...createRun(4), board: [], hand: [rubiedGeode()], embers: 20 };
    const after = reduce(reduce(s, { type: 'play', uid: 'g' }), { type: 'resolveShopDeath' });
    expect(after.rubyLandedFx?.length, 'no Ruby-landed cue → no animation').toBeGreaterThan(0);
    expect(after.rubyLandedFxSeq ?? 0).toBeGreaterThan(0);
  });
});

describe('Faultline Scrapper borrowed from Funeral on Loan', () => {
  it('raises the run Ruby strength', () => {
    const s: RunState = { ...createRun(4), board: [], hand: [borrowed('f', 'k_faultline')], embers: 20 };
    const before = s.rubyBonus?.attack ?? 0;
    const after = reduce(reduce(s, { type: 'play', uid: 'f' }), { type: 'resolveShopDeath' });
    expect(after.rubyBonus?.attack ?? 0, 'the Echo must raise Ruby Attack').toBe(before + 2); // +2 Attack since 2026-11-29
  });

  it('fires the Ruby-POWER cue, so the flourish plays', () => {
    const s: RunState = { ...createRun(4), board: [], hand: [borrowed('f', 'k_faultline')], embers: 20 };
    const after = reduce(reduce(s, { type: 'play', uid: 'f' }), { type: 'resolveShopDeath' });
    expect(after.rubyPowerFxAtk ?? 0, 'no Ruby-power cue → no flourish').toBeGreaterThan(0);
    expect(after.rubyPowerFxSeq ?? 0).toBeGreaterThan(0);
  });

  it('a GOLDEN borrowed Scrapper doubles the gain', () => {
    const g: BoardCard = { ...borrowed('f', 'k_faultline'), golden: true };
    const s: RunState = { ...createRun(4), board: [], hand: [g], embers: 20 };
    const after = reduce(reduce(s, { type: 'play', uid: 'f' }), { type: 'resolveShopDeath' });
    expect(after.rubyBonus?.attack ?? 0).toBe((s.rubyBonus?.attack ?? 0) + 4);
  });
});
