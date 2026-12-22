import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, RUBY_TYPE_IDS, SPECIAL_RUBY_IDS, type BoardMinion, type CombatResult } from '@game/core';
import { CARD_INDEX, EPIC_RUNES, EQUIPMENT_INDEX, RUNES, poolFor } from '@game/content';
import { createRun, reduce, equipmentUsesLeft, type Action, type BoardCard, type RunState } from './index';
import { mintRandomRubies, mintRubies, rubyCastCount } from './recruit';

/**
 * THE OWNER'S RUBY BATCH (2026-09-24) — every item, through the real reducer / `simulate` paths.
 *
 *   Warding Ruby "+1/+2, Ward if a Kobold"; four new Rubies (Golden: +2 Gold; Splintered: bounces once; Ripple:
 *   casts again; Dark: consumes the highest-Health Shop minion as Rubies); "a random Ruby" = all six types at equal
 *   odds; Ruby Shipment (2 Gold, 2 random Rubies); Kobe's Pummel (15); Shardluck; Geode + Carver Golems; Blast
 *   Pump; Prismatic Pick's Ruby Discover; Gemheart Legionnaire; and the follow-up: Rune of Investment (Epic, random
 *   Rubies), Rune of Resonance (every Ruby casts twice, a random Ruby each Start of Turn), Gem Sage (get a Ruby,
 *   also get a random one) and Dealski (a Choose One play gets a random Ruby since 2026-10-22).
 */

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
/** A plain body with a chosen tribe (so "is it a Kobold" is the only variable). The card id cycles through five
 *  vanilla bodies so three of them on one board never TRIPLE into a golden (which would erase the test). */
const FILLERS = ['sandbag', 'stray', 'pack', 'omen', 'venom'];
let fillerN = 0;
const plain = (uid: string, tribe: BoardCard['tribe'], over: Partial<BoardCard> = {}): BoardCard =>
  ({ uid, cardId: FILLERS[fillerN++ % FILLERS.length]!, tribe, attack: 2, health: 2, keywords: [], golden: false, ...over });
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 20, tier: 6, hand: [], board: [], shop: [], ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => s.board.find((c) => c.uid === uid)!;
const rubyBuff = (c: { buffs?: { source: string; attack: number; health: number; count: number }[] }) =>
  c.buffs?.find((b) => b.source === 'Ruby');
const rubiesInHand = (s: RunState): BoardCard[] => s.hand.filter((c) => !!CARD_INDEX[c.cardId]?.ruby);
/** Mint one Ruby of `rubyId` and cast it on `targetUid` from hand. */
const castRuby = (s: RunState, rubyId: string, targetUid: string): RunState => {
  mintRubies(s, 1, rubyId);
  const ruby = s.hand.filter((c) => c.cardId === rubyId).pop()!;
  return act(s, { type: 'play', uid: ruby.uid, targetUid });
};

// ── 1. Warding Ruby ───────────────────────────────────────────────────────────────────────────────────────

describe('Warding Ruby: "Give a friendly minion +1/+2. If it is a Kobold, give it Ward."', () => {
  it('prints and grants +1/+2; Ward only on a Kobold', () => {
    expect(CARD_INDEX['warding-ruby']!.text).toBe('Give a friendly minion **+1/+2**. If it is a **Kobold**, give it **Ward**.');
    expect(CARD_INDEX['warding-ruby']!.target, 'Ward needs a board minion').toBe('friendly');
    let s = castRuby(run({ board: [plain('k', 'kobold'), plain('n', 'neutral')] }), 'warding-ruby', 'k');
    expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 1, health: 2 });
    expect(at(s, 'k').keywords).toContain('DS');
    s = castRuby(s, 'warding-ruby', 'n');
    expect(rubyBuff(at(s, 'n'))).toMatchObject({ attack: 1, health: 2 });
    expect(at(s, 'n').keywords).not.toContain('DS');
  });

  it('scales with the run Ruby strength like the base Ruby (minted at 1/2 + rubyBonus)', () => {
    const s = run({ rubyBonus: { attack: 2, health: 1 } });
    mintRubies(s, 1, 'warding-ruby');
    expect([s.hand[0]!.attack, s.hand[0]!.health]).toEqual([3, 3]);
  });
});

// ── 2. The four new Rubies ────────────────────────────────────────────────────────────────────────────────

describe('the new Ruby tokens', () => {
  it('are set-2 Ruby tokens with the owner\'s texts and targets', () => {
    const want: Record<string, [string, 'any' | 'friendly']> = {
      'golden-ruby': ['Give a minion **+1/+1**. If it is a **Kobold**, gain **2 Gold**.', 'any'],
      'splintered-ruby': ['Give a friendly minion **+1/+1**. If it is a **Kobold**, it bounces once.', 'friendly'],
      'ripple-ruby': ['Give a minion **+1/+1**. If it is a **Kobold**, it casts again.', 'any'],
      'dark-ruby': ['Give a friendly minion **+1/+1**. If it is a **Kobold**, it consumes the highest Health minion in the Shop as Rubies.', 'friendly'],
    };
    for (const [id, [text, target]] of Object.entries(want)) {
      const d = CARD_INDEX[id]!;
      expect(d, id).toBeDefined();
      expect([d.ruby, d.token, d.text, d.target, d.attack, d.health]).toEqual([true, true, text, target, 1, 1]);
    }
    expect(RUBY_TYPE_IDS).toEqual(['ruby', 'warding-ruby', 'golden-ruby', 'splintered-ruby', 'ripple-ruby', 'dark-ruby']);
    expect(SPECIAL_RUBY_IDS).toEqual(['warding-ruby', 'golden-ruby', 'splintered-ruby', 'ripple-ruby', 'dark-ruby']);
  });

  describe('Golden Ruby', () => {
    it('on a Kobold: +1/+1 and 2 Gold, with the rider cue stamped; on a non-Kobold: stats only', () => {
      let s = run({ embers: 5, board: [plain('k', 'kobold'), plain('n', 'beast')] });
      s = castRuby(s, 'golden-ruby', 'k');
      expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 1, health: 1 });
      expect(s.embers).toBe(7);
      expect(s.rubyRiderFx).toEqual([{ uid: 'k', rider: 'gold' }]);
      expect(s.rubyLandedFx, 'the Ruby-played cascade plays too').toEqual([{ uid: 'k', count: 1 }]);
      s = castRuby(s, 'golden-ruby', 'n');
      expect(s.embers, 'a Beast pays nothing').toBe(7);
      expect(s.rubyRiderFx ?? []).toEqual([]);
    });

    it('a dual-tribe or All-types body counts as a Kobold', () => {
      const s = castRuby(run({ embers: 0, board: [body('gg', 'k_gemgorge')] }), 'golden-ruby', 'gg');
      expect(s.embers, 'Gemgorge Fiend is a Kobold/Demon').toBe(2);
      const all = castRuby(run({ embers: 0, board: [plain('a', 'neutral', { allTribes: true })] }), 'golden-ruby', 'a');
      expect(all.embers, 'an All-types body is every tribe').toBe(2);
    });

    it('a Kobold Shop offer pays too (its target is `any`)', () => {
      const s = castRuby(run({ embers: 0, shop: [{ uid: 'o', cardId: 'k_beggy' }] }), 'golden-ruby', 'o');
      expect(s.embers).toBe(2);
      expect(s.shop[0]!.atk).toBe(1);
    });
  });

  describe('Splintered Ruby', () => {
    it('on a Kobold it bounces ONCE to a random other friendly minion, carrying the +1/+1 (the ruby-bounce ribbon records it)', () => {
      const s = castRuby(run({ board: [plain('k', 'kobold'), plain('a', 'beast'), plain('b', 'beast')] }), 'splintered-ruby', 'k');
      expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 1, health: 1, count: 1 });
      const hops = ['a', 'b'].filter((u) => rubyBuff(at(s, u)));
      expect(hops, 'exactly one bounce').toHaveLength(1);
      expect(rubyBuff(at(s, hops[0]!))).toMatchObject({ attack: 1, health: 1 });
      expect(s.bounceFx).toEqual([{ kind: 'ruby', fromUid: 'k', toUid: hops[0] }]);
    });

    it('a non-Kobold target does not bounce; a lone Kobold has nowhere to bounce', () => {
      const n = castRuby(run({ board: [plain('n', 'beast'), plain('a', 'beast')] }), 'splintered-ruby', 'n');
      expect(rubyBuff(at(n, 'a'))).toBeUndefined();
      const lone = castRuby(run({ board: [plain('k', 'kobold')] }), 'splintered-ruby', 'k');
      expect(rubyBuff(at(lone, 'k'))).toMatchObject({ attack: 1, health: 1 });
      expect(lone.bounceFx ?? []).toEqual([]);
    });

    it('the hop is not a cast: a Golden Kobold does not double the bounce, and the hop never re-bounces', () => {
      const s = castRuby(run({ board: [plain('k', 'kobold', { golden: true }), plain('a', 'kobold')] }), 'splintered-ruby', 'k');
      expect(rubyBuff(at(s, 'a'))).toMatchObject({ attack: 1, health: 1, count: 1 });
      expect(s.bounceFx).toHaveLength(1);
    });
  });

  describe('Ripple Ruby', () => {
    it('on a Kobold it casts again: two real landings, two Ruby casts, a two-gem cue — never a third', () => {
      const s = castRuby(run({ board: [plain('k', 'kobold')] }), 'ripple-ruby', 'k');
      expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 2, health: 2, count: 2 });
      expect(s.rubyCasts, 'the second cast counts for Ruby tallies').toBe(2);
      expect(at(s, 'k').rubiesOnThisTurn, 'both landings are "a Ruby played on this"').toBe(2);
      expect(s.rubyLandedFx).toEqual([{ uid: 'k', count: 2 }]);
      expect(s.rubyRiderFx).toEqual([{ uid: 'k', rider: 'ripple' }]);
    });

    it('on a non-Kobold it lands once', () => {
      const s = castRuby(run({ board: [plain('n', 'dwarf')] }), 'ripple-ruby', 'n');
      expect(rubyBuff(at(s, 'n'))).toMatchObject({ attack: 1, health: 1, count: 1 });
      expect(s.rubyCasts).toBe(1);
    });

    it('also ripples on a Kobold Shop offer', () => {
      const s = castRuby(run({ shop: [{ uid: 'o', cardId: 'k_beggy' }] }), 'ripple-ruby', 'o');
      expect([s.shop[0]!.atk, s.shop[0]!.hp]).toEqual([2, 2]);
    });
  });

  describe('Dark Ruby', () => {
    it('grants the Ruby, then consumes the highest-Health Shop minion — its stats land AS RUBIES', () => {
      // k_gemstorm is 5/10 — the highest Health in this row.
      const s = castRuby(run({ board: [plain('k', 'kobold')], shop: [{ uid: 'o1', cardId: 'k_beggy' }, { uid: 'o2', cardId: 'k_gemstorm' }, { uid: 'o3', cardId: 'k_deepvein' }] }), 'dark-ruby', 'k');
      expect(s.shop.map((o) => o.uid), 'the eaten offer left the Shop').toEqual(['o1', 'o3']);
      expect(rubyBuff(at(s, 'k')), '+1/+1 Ruby plus the 5/10 eaten, all under Ruby').toMatchObject({ attack: 6, health: 11, count: 2 });
      expect([at(s, 'k').attack, at(s, 'k').health]).toEqual([8, 13]);
      expect(s.shopEaten?.map((e) => [e.uid, e.eaterUid])).toEqual([['o2', 'k']]);
      expect(s.rubyRiderFx).toEqual([{ uid: 'k', rider: 'devour' }]);
    });

    it('ties go to the LEFTMOST minion; spells and Rubies in the row are never eaten', () => {
      const s = castRuby(run({ board: [plain('k', 'kobold')], shop: [{ uid: 'r', cardId: 'ruby' }, { uid: 'o1', cardId: 'k_beggy' }, { uid: 'o2', cardId: 'k_beggy' }] }), 'dark-ruby', 'k');
      expect(s.shop.map((o) => o.uid)).toEqual(['r', 'o2']);
    });

    it('with no Shop minion it is just the +1/+1 (owner ruling); a non-Kobold never consumes', () => {
      const empty = castRuby(run({ board: [plain('k', 'kobold')] }), 'dark-ruby', 'k');
      expect(rubyBuff(at(empty, 'k'))).toMatchObject({ attack: 1, health: 1, count: 1 });
      expect(empty.rubyRiderFx ?? []).toEqual([]);
      const beast = castRuby(run({ board: [plain('b', 'beast')], shop: [{ uid: 'o', cardId: 'k_beggy' }] }), 'dark-ruby', 'b');
      expect(beast.shop).toHaveLength(1);
    });

    it('can eat the Starform token — it is a regular Shop minion for consumes, exactly as Gemgorge Fiend sees it', () => {
      const s = castRuby(run({ board: [plain('k', 'kobold')], shop: [{ uid: 'o', cardId: 'k_beggy' }, { uid: 'sf', cardId: 'ce3_starform', starform: true, hp: 20 }] }), 'dark-ruby', 'k');
      expect(s.shop.map((o) => o.uid)).toEqual(['o']);
      expect(rubyBuff(at(s, 'k'))!.health).toBeGreaterThan(20);
    });

    it("the owner's example: the eaten stats count as the minion's Rubies, so a Gemheart Carver's Golems carry them", () => {
      const s = castRuby(run({ board: [body('c', 'k_gemheart')], shop: [{ uid: 'o', cardId: 'k_gemstorm' }] }), 'dark-ruby', 'c');
      const carver = at(s, 'c');
      expect(rubyBuff(carver)).toMatchObject({ attack: 6, health: 11 });
      const r = simulate([{ cardId: 'k_gemheart', attack: carver.attack, health: 1, sourceUid: 'c', buffs: carver.buffs } as BoardMinion],
        [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
      const golems = r.events.flatMap((e) => (e.type === 'summon' && e.minion.cardId === 'gemheart-shard' ? [e.minion] : []));
      expect(golems.map((g) => [g.attack, g.health])).toEqual([[7, 12]]);
    });
  });
});

// ── 3. "A random Ruby" + Ruby Shipment ────────────────────────────────────────────────────────────────────

describe('a Special Ruby: the five that are not plain, at equal odds, seeded (R-RUBY-SPECIAL-01)', () => {
  it('every type appears, roughly evenly, and the same seed draws the same Rubies', () => {
    const tally: Record<string, number> = {};
    for (let seed = 1; seed <= 600; seed++) {
      const s = run({ rngCursor: seed * 7919, hand: [] });
      mintRandomRubies(s, 1);
      tally[s.hand[0]!.cardId] = (tally[s.hand[0]!.cardId] ?? 0) + 1;
    }
    expect(Object.keys(tally).sort()).toEqual([...SPECIAL_RUBY_IDS].sort());
    for (const id of SPECIAL_RUBY_IDS) expect(tally[id], id).toBeGreaterThan(80); // ~120 each of 600
    const a = run({ rngCursor: 42 }); mintRandomRubies(a, 3);
    const b = run({ rngCursor: 42 }); mintRandomRubies(b, 3);
    expect(a.hand.map((c) => c.cardId)).toEqual(b.hand.map((c) => c.cardId));
  });

  it('each random Ruby bakes the run Ruby strength onto its own base', () => {
    const s = run({ rubyBonus: { attack: 1, health: 1 } });
    mintRandomRubies(s, 12);
    for (const c of s.hand) {
      const d = CARD_INDEX[c.cardId]!;
      expect([c.attack, c.health], c.cardId).toEqual([d.attack + 1, d.health + 1]);
    }
  });

  it('Ruby Shipment costs 2 and gets 2 random Rubies, each drawn separately', () => {
    const d = CARD_INDEX['rubyshipment']!;
    expect([d.cost, d.text]).toEqual([2, 'Get **2 Special Rubies**.']);
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      let s = run({ rngCursor: seed * 104729, hand: [body('sh', 'rubyshipment')] });
      s = act(s, { type: 'play', uid: 'sh' });
      const got = rubiesInHand(s);
      expect(got).toHaveLength(2);
      if (got[0]!.cardId !== got[1]!.cardId) kinds.add('mixed');
      for (const g of got) kinds.add(g.cardId);
    }
    expect(kinds.has('mixed'), 'the two draws are independent').toBe(true);
    expect(kinds.size).toBe(1 + SPECIAL_RUBY_IDS.length); // every kind, never the plain Ruby
    expect(kinds.has('ruby')).toBe(false);
  });
});

// ── 4. Kobe ───────────────────────────────────────────────────────────────────────────────────────────────

describe('Kobe — Pummel (15): Get a random Ruby. (Twice per combat)', () => {
  const fight = (kobe: Partial<BoardMinion>): CombatResult =>
    simulate([{ cardId: 'k_kobe', attack: 15, health: 200, sourceUid: 'K', keywords: ['T'], ...kobe } as BoardMinion],
      [{ cardId: 'sandbag', attack: 0, health: 400 }], makeRng(5), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));

  it('keeps Taunt and 5/6, gains Ward (balance 2026-10-10); the text is the owner\'s', () => {
    const d = CARD_INDEX['k_kobe']!;
    expect([d.attack, d.health, d.keywords]).toEqual([5, 6, ['T', 'DS']]);
    expect(d.text).toBe('**Taunt.** **Ward.** **Pummel (15):** Get a **Special Ruby**. (Twice per combat)');
  });

  it('every 15 damage dealt gets a random Ruby — at most TWICE per combat', () => {
    const r = fight({});
    expect(r.playerRubyGrantIds, 'many 15-damage hits, but capped at two payouts').toHaveLength(2);
    for (const id of r.playerRubyGrantIds!) expect(SPECIAL_RUBY_IDS).toContain(id);
    expect(r.events.filter((e) => e.type === 'pummelTrigger')).toHaveLength(2);
    expect(r.events.filter((e) => e.type === 'toHand' && RUBY_TYPE_IDS.includes(e.cardId)), 'each Ruby flies to hand as its own type').toHaveLength(2);
  });

  it('Gilded: 2 random Rubies per payout, still twice', () => {
    expect(fight({ golden: true }).playerRubyGrantIds).toHaveLength(4);
  });

  it('under 15 damage it pays nothing; the Rubies land in the hand at settle, at the run Ruby strength', () => {
    const r = fight({});
    let s = run({ phase: 'combat', rubyBonus: { attack: 1, health: 0 }, lastCombat: r, board: [body('K', 'k_kobe')] } as Partial<RunState>);
    s = act(s, { type: 'resolveCombat' });
    const got = rubiesInHand(s);
    expect(got.map((c) => c.cardId)).toEqual(r.playerRubyGrantIds);
    for (const c of got) expect(c.attack).toBe(CARD_INDEX[c.cardId]!.attack + 1);
    const small = simulate([{ cardId: 'k_kobe', attack: 5, health: 200, sourceUid: 'K', keywords: ['T'] } as BoardMinion],
      [{ cardId: 'sandbag', attack: 0, health: 9 }], makeRng(5), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    expect(small.playerRubyGrantIds ?? [], 'two 5-damage hits = 10 dealt, short of 15').toEqual([]);
  });
});

// ── 5. Shardluck ──────────────────────────────────────────────────────────────────────────────────────────

describe('Shardluck — Choose One: Cast 2 Rubies on your Kobolds or cast Veinstorm 2 times (owner 2026-10-23)', () => {
  it('is a T5 8/4 with the owner\'s text (was T6 8/5, 3 Rubies / 3 Veinstorms)', () => {
    const d = CARD_INDEX['k3_facetbound']!;
    expect([d.tier, d.attack, d.health]).toEqual([5, 8, 4]);
    expect(d.text).toBe('**Choose One:** Cast **2 Rubies** on your **Kobolds** or cast **Veinstorm** 2 times.');
    expect(d.goldenText).toBe('**Choose One:** Cast **4 Rubies** on your **Kobolds** or cast **Veinstorm** 4 times.');
  });

  const board = (): BoardCard[] => [plain('k1', 'kobold'), plain('k2', 'kobold'), plain('b', 'beast'), body('gg', 'k_gemgorge')];
  it('branch 1: 2 plain Rubies on EACH friendly Kobold, itself included (dual tribes count, never a Beast) (owner 2026-10-23)', () => {
    let s = run({ board: board(), hand: [body('sl', 'k3_facetbound')] });
    s = act(act(s, { type: 'play', uid: 'sl' }), { type: 'chooseOne', index: 0 });
    expect(['k1', 'k2', 'gg', 'sl'].map((u) => rubyBuff(at(s, u))?.count ?? 0)).toEqual([2, 2, 2, 2]);
    expect(rubyBuff(at(s, 'b'))).toBeUndefined();
  });

  it('Gilded: 4 Rubies on each Kobold', () => {
    let s = run({ board: board(), hand: [body('sl', 'k3_facetbound', { golden: true })] });
    s = act(act(s, { type: 'play', uid: 'sl' }), { type: 'chooseOne', index: 0 });
    expect(['k1', 'k2', 'gg', 'sl'].map((u) => rubyBuff(at(s, u))?.count ?? 0)).toEqual([4, 4, 4, 4]);
  });

  it('branch 2: Veinstorm cast 2 times (4 Gilded) as real Shop spells', () => {
    let s = run({ board: board(), hand: [body('sl', 'k3_facetbound')] });
    const before = s.spellsCast;
    s = act(act(s, { type: 'play', uid: 'sl' }), { type: 'chooseOne', index: 1 });
    expect(s.spellsCast - before).toBe(2);
    let g = run({ board: board(), hand: [body('sl', 'k3_facetbound', { golden: true })] });
    g = act(act(g, { type: 'play', uid: 'sl' }), { type: 'chooseOne', index: 1 });
    expect(g.spellsCast - before).toBe(4);
  });
});

// ── 6 + 7. Geode Guardian + Gemheart Carver ───────────────────────────────────────────────────────────────

describe('Gemheart Golems — Carver summons 1 (Gilded 2) with its Rubies; Geode 2 with Taunt and 2 fresh Rubies each', () => {
  const golemsOf = (cardId: string, golden = false) => {
    const r = simulate([{ cardId, attack: 6, health: 1, sourceUid: 'X', golden, buffs: [{ source: 'Ruby', attack: 2, health: 2, count: 2 }] } as BoardMinion],
      [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    return r.events.flatMap((e) => (e.type === 'summon' && e.minion.cardId === 'gemheart-shard' ? [e.minion] : []));
  };
  it("Carver: 'Echo: Summon a Gemheart Golem with this minion's Rubies.' — a 1/1 + the Rubies; Gilded adds a second body, not a 2/2 or doubled Rubies", () => {
    expect(CARD_INDEX['k_gemheart']!.text).toBe("**Echo:** Summon a **Gemheart Golem** with this minion's Rubies.");
    expect(CARD_INDEX['k_gemheart']!.goldenText).toBe("**Echo:** Summon **2 Gemheart Golems** with this minion's Rubies.");
    expect(golemsOf('k_gemheart').map((g) => [g.attack, g.health])).toEqual([[3, 3]]);
    expect(golemsOf('k_gemheart', true).map((g) => [g.attack, g.health])).toEqual([[3, 3], [3, 3]]);
  });
  it("Geode: 'Echo: Summon 2 Gemheart Golems with Taunt and cast 2 Rubies on each.' — its own Rubies stay behind", () => {
    const d = CARD_INDEX['k_geode']!;
    expect([d.attack, d.health, d.keywords]).toEqual([2, 2, ['T']]);
    // +5/+5 of Rubies on the Geode, so a Golem that carried them could not pass for 1/1 + 2 fresh Rubies.
    // The Rubies are cast after the summon, so the body's size is the summon plus the buffs that land on it.
    const sized = (golden: boolean) => {
      const r = simulate([{ cardId: 'k_geode', attack: 7, health: 1, sourceUid: 'X', golden, buffs: [{ source: 'Ruby', attack: 5, health: 5, count: 5 }] } as BoardMinion],
        [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
      const golems = r.events.flatMap((e) => (e.type === 'summon' && e.minion.cardId === 'gemheart-shard' ? [e.minion] : []));
      for (const x of golems) expect(x.keywords).toContain('T');
      return golems.map((x) => r.events.reduce((n, e) => (e.type === 'buff' && e.target === x.uid ? [n[0]! + e.attack, n[1]! + e.health] : n), [x.attack, x.health]));
    };
    expect(sized(false)).toEqual([[3, 3], [3, 3]]);
    expect(sized(true), 'Gilded: 4 Rubies on each').toEqual([[5, 5], [5, 5]]);
  });
  it.each([[false, [[2, 2]]], [true, [[2, 2], [2, 2]]]] as const)('Carver in the Shop (a borrowed body destroyed on play, golden=%s): the Golems land carrying the Rubies', (golden, want) => {
    let s = run({ hand: [body('c', 'k_gemheart', { golden, borrowed: true, buffs: [{ source: 'Ruby', attack: 1, health: 1, count: 1 }], attack: 6, health: 4 } as Partial<BoardCard>)] });
    s = act(act(s, { type: 'play', uid: 'c' }), { type: 'resolveShopDeath' });
    expect(s.board.filter((c) => c.cardId === 'gemheart-shard').map((c) => [c.attack, c.health])).toEqual(want);
  });
});

// ── 8. Blast Pump ─────────────────────────────────────────────────────────────────────────────────────────

describe('Blast Pump — Cast a Ruby on all of your minions (Gilded: 2 on each)', () => {
  const armed = (golden = false): RunState =>
    act(run({ board: [plain('a', 'beast'), plain('b', 'kobold')], hand: [body('bs', 'k3_blastsurveyor', { golden })] }), { type: 'play', uid: 'bs', toIndex: 0 });
  it('one Ruby lands on every minion, cast as the Ruby Blast Shop spell (the Equipment-Spell classification holds)', () => {
    const s = armed();
    const used = act(s, { type: 'activateEquipment' });
    for (const u of ['a', 'b', 'bs']) expect(rubyBuff(at(used, u)), u).toMatchObject({ attack: 1, health: 1, count: 1 });
    expect([EQUIPMENT_INDEX['blast_pump']!.spellId, EQUIPMENT_INDEX['blast_pump']!.params?.spellId, CARD_INDEX['rubyblast']!.spell]).toEqual(['rubyblast', 'rubyblast', true]);
    expect(equipmentUsesLeft(used)).toBe(equipmentUsesLeft(s) - 1);
  });
  it('Gilded: two Rubies on each', () => {
    const used = act(armed(true), { type: 'activateEquipment' });
    for (const u of ['a', 'b']) expect(rubyBuff(at(used, u)), u).toMatchObject({ attack: 2, health: 2, count: 2 });
  });
});

// ── 9. Prismatic Pick ─────────────────────────────────────────────────────────────────────────────────────

describe('Prismatic Pick — Discover a Ruby', () => {
  it('offers 3 of the 5 special types, and the pick is MINTED at the run Ruby strength', () => {
    let s = act(run({ rubyBonus: { attack: 2, health: 2 }, hand: [body('p', 'k3_prismpick')] }), { type: 'play', uid: 'p', toIndex: 0 });
    s = act(act(s, { type: 'activateEquipment' }), { type: 'chooseOne', index: 0 });
    expect(s.discover).toHaveLength(3);
    for (const id of s.discover!) expect(SPECIAL_RUBY_IDS).toContain(id);
    const pick = s.discover![0]!;
    s = act(s, { type: 'discover', index: 0 } as Action);
    const got = s.hand.find((c) => c.cardId === pick)!;
    expect([got.attack, got.health]).toEqual([CARD_INDEX[pick]!.attack + 2, CARD_INDEX[pick]!.health + 2]);
  });
});

// ── 10. Gemheart Legionnaire ──────────────────────────────────────────────────────────────────────────────

describe('Gemheart Legionnaire — When you summon a Gemheart Golem, this casts 5 permanent Rubies on itself', () => {
  it('is a Set 3 T4 4/8 Kobold in the pool', () => {
    const d = CARD_INDEX['k3_legionnaire']!;
    expect([d.tribe, d.tier, d.attack, d.health]).toEqual(['kobold', 4, 4, 8]);
    expect(poolFor('set3').buyable.some((c) => c.id === 'k3_legionnaire')).toBe(true);
  });

  it('in combat: each Golem summon plays 5 permanent Rubies, carried back to the run card (Gilded 10)', () => {
    const fight = (golden: boolean, carverGolden = false) => simulate([
      { cardId: 'k_gemheart', attack: 1, health: 1, sourceUid: 'C', golden: carverGolden } as BoardMinion,
      { cardId: 'k3_legionnaire', attack: 4, health: 300, sourceUid: 'L', golden } as BoardMinion,
    ], [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    const perma = (r: CombatResult) => (r.playerPermaBuffs ?? []).filter((p) => p.sourceUid === 'L' && p.ruby)
      .reduce((n, p) => n + p.attack, 0);
    expect(perma(fight(false)), 'one Golem x 5 Rubies at 1/1').toBe(5);
    expect(perma(fight(true)), 'Gilded: 10 per Golem').toBe(10);
    expect(perma(fight(false, true)), 'a Gilded Carver: two Golems, each pays').toBe(10);
    expect(perma(fight(true, true)), 'two Golems, Gilded Legionnaire').toBe(20);
  });

  it.each([[false, 5], [true, 10]] as const)('in the Shop: a Carver Echo forced there (golden=%s) pays per Golem → +%i of Rubies', (golden, n) => {
    let s = run({ board: [body('L', 'k3_legionnaire')], hand: [body('c', 'k_gemheart', { golden, borrowed: true } as Partial<BoardCard>)] });
    s = act(act(s, { type: 'play', uid: 'c' }), { type: 'resolveShopDeath' });
    expect(rubyBuff(at(s, 'L'))).toMatchObject({ attack: n, health: n });
  });

  it('ignores every other summon', () => {
    const r = simulate([
      { cardId: 'k3_legionnaire', attack: 4, health: 300, sourceUid: 'L' } as BoardMinion,
    ], [{ cardId: 'sandbag', attack: 1, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    expect((r.playerPermaBuffs ?? []).filter((p) => p.sourceUid === 'L')).toEqual([]);
  });
});

// ── 11. Runes of Investment + Resonance ───────────────────────────────────────────────────────────────────

describe('Rune of Investment — Epic: sell 4 minions, get 2 random Rubies and improve your Rubies +1/+1', () => {
  it('is an EPIC rune now', () => {
    expect(EPIC_RUNES.some((r) => r.id === 'rune_investment')).toBe(true);
    expect(RUNES.some((r) => r.id === 'rune_investment')).toBe(false);
    expect(EPIC_RUNES.find((r) => r.id === 'rune_investment')!.text).toBe('When you **Sell 4 minions**, get **2 Special Rubies** and improve your **Rubies** by **+1/+1**.');
  });
  it('the fourth sale pays 2 random Rubies at the improved strength', () => {
    let s = run({ runeSellRubies: 2, runeSellRubiesSold: 3, board: [plain('x', 'beast')] });
    s = act(s, { type: 'sell', uid: 'x' });
    const got = rubiesInHand(s);
    expect(got).toHaveLength(2);
    for (const c of got) {
      expect(SPECIAL_RUBY_IDS).toContain(c.cardId);
      expect(c.attack).toBe(CARD_INDEX[c.cardId]!.attack + 1);
    }
  });
});

describe('Rune of Resonance — Your Rubies cast twice from hand. Start of Turn: get a random Ruby.', () => {
  const buy = (over: Partial<RunState> = {}): RunState =>
    act(run({ setId: 'set2', wave: 7, embers: 10, runeforgeOffer: ['rune_resonance'], ...over }), { type: 'buyRune', index: 0 });

  it('buying it hands over one random Ruby at once', () => {
    const s = buy();
    expect(rubiesInHand(s)).toHaveLength(1);
    expect(SPECIAL_RUBY_IDS).toContain(rubiesInHand(s)[0]!.cardId);
  });

  it('EVERY Ruby played from hand casts twice — no per-turn window any more', () => {
    const s = buy();
    for (const n of [0, 1, 2, 5]) expect(rubyCastCount({ ...s, rubyCastsThisTurn: n }), `Ruby #${n + 1}`).toBe(2);
  });

  it('Start of Turn: one random Ruby', () => {
    const s = buy();
    const fought = { ...s, phase: 'combat', lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } } } as unknown as RunState;
    const held = rubiesInHand(s).length;
    const next = act(fought, { type: 'resolveCombat' });
    expect(rubiesInHand(next).length).toBe(held + 1);
  });

  // The owner asked what the rune adds up to with the new Rubies: each cast resolves its own rider.
  it('with a Ripple Ruby: 2 casts, each ripples once → 4 landings (+4/+4) and 4 Ruby casts', () => {
    const s = castRuby(buy({ board: [plain('k', 'kobold')] }), 'ripple-ruby', 'k');
    expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 4, health: 4, count: 4 });
    expect(s.rubyCasts).toBe(4);
  });

  it('with a Splintered Ruby: 2 casts on the target (+2/+2), each bouncing once to a random other minion', () => {
    const s = castRuby(buy({ board: [plain('k', 'kobold'), plain('a', 'beast'), plain('b', 'beast')] }), 'splintered-ruby', 'k');
    expect(rubyBuff(at(s, 'k'))).toMatchObject({ attack: 2, health: 2, count: 2 });
    expect(s.bounceFx).toHaveLength(2);
    expect(['a', 'b'].map((u) => rubyBuff(at(s, u))?.count ?? 0).reduce((x, y) => x + y, 0)).toBe(2);
  });

  it('with a Golden Ruby: 2 casts → 4 Gold; with a Dark Ruby: 2 casts → it eats the two highest-Health Shop minions', () => {
    const g = buy({ board: [plain('k', 'kobold')] });
    const gold0 = g.embers;
    expect(castRuby(g, 'golden-ruby', 'k').embers - gold0).toBe(4);
    const d = castRuby(buy({ board: [plain('k', 'kobold')], shop: [{ uid: 'o1', cardId: 'k_beggy' }, { uid: 'o2', cardId: 'k_gemstorm' }, { uid: 'o3', cardId: 'k_deepvein' }] }), 'dark-ruby', 'k');
    expect(d.shop.map((o) => o.uid)).toEqual(['o3']);
  });
});

// ── 12. Gem Sage + Dealski ────────────────────────────────────────────────────────────────────────────────

describe('Gem Sage — When you get a Ruby, also get a random Ruby', () => {
  it('each Ruby that reaches the hand pays one random Ruby — the Sage\'s own never re-trigger it', () => {
    const s = run({ board: [body('gs', 'k_gemsage')] });
    mintRubies(s, 1);
    expect(rubiesInHand(s)).toHaveLength(2);
    mintRubies(s, 2);
    expect(rubiesInHand(s)).toHaveLength(6);
  });
  it('two Sages: each pays once per Ruby, neither hears the other\'s grant (no loop); Gilded pays 2', () => {
    const two = run({ board: [body('g1', 'k_gemsage'), body('g2', 'k_gemsage')] });
    mintRubies(two, 1);
    expect(rubiesInHand(two)).toHaveLength(3);
    const gilded = run({ board: [body('g', 'k_gemsage', { golden: true })] });
    mintRubies(gilded, 1);
    expect(rubiesInHand(gilded)).toHaveLength(3);
  });
  // R-RUBY-03 re-pin 2026-11-11 (owner report: "gem sage isnt granting the ruby in real time"): the Sage pays IN the
  // fight, on the beat the Ruby is won, as its own live `toHand`; settle mints what the fight won and pays nothing more.
  const sageFight = (sages: BoardMinion[]) => simulate(
    [{ cardId: 'k_tunnelcharger', attack: 3, health: 300, sourceUid: 'T', keywords: ['RL'] } as BoardMinion, ...sages],
    [{ cardId: 'sandbag', attack: 0, health: 3 }], makeRng(2), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
  const sage = (uid: string, golden = false): BoardMinion => ({ cardId: 'k_gemsage', attack: 0, health: 300, sourceUid: uid, keywords: [], golden } as BoardMinion);
  const sageHands = (r: ReturnType<typeof simulate>) => r.events.filter((e) => e.type === 'toHand' && (e as { srcCard?: string }).srcCard === 'k_gemsage');
  it('a Ruby won in combat pays the Sage LIVE, mid-fight, and settle does not pay it again', () => {
    const base = sageFight([]);
    expect((base.playerRubyGrants ?? 0) + (base.playerRubyGrantIds?.length ?? 0), "one Rally: Rik's 1 random Ruby").toBe(1);
    const r = sageFight([sage('gs')]);
    const live = sageHands(r);
    expect(live, 'the Sage flies its Ruby to hand during the fight').toHaveLength(1);
    const won = r.events.findIndex((e) => e.type === 'toHand');
    expect(r.events.indexOf(live[0]!), 'right after the Ruby that caused it').toBe(won + 1);
    expect((r.playerRubyGrants ?? 0) + (r.playerRubyGrantIds?.length ?? 0), 'the won Ruby plus the one from the Sage').toBe(2);
    const s = act(run({ phase: 'combat', lastCombat: r, board: [body('gs', 'k_gemsage'), body('T', 'k_tunnelcharger')] } as Partial<RunState>), { type: 'resolveCombat' });
    expect(rubiesInHand(s).length, 'two Rubies home, not three: settle holds the Sage').toBe(2);
  });
  it('in combat too: two Sages pay once each and never hear each other; Gilded pays 2; a dead Sage pays nothing', () => {
    expect(sageHands(sageFight([sage('g1'), sage('g2')]))).toHaveLength(2);
    expect(sageHands(sageFight([sage('g', true)]))).toHaveLength(2);
    expect(sageHands(sageFight([{ ...sage('d'), health: 0 }]))).toHaveLength(0);
  });
});

describe('Dealski — When you play a Choose One card, get a random Ruby (rework 2026-10-22)', () => {
  it('is a Set 3 T4 6/6 Kobold in the pool', () => {
    const d = CARD_INDEX['k3_dealski']!;
    expect([d.tribe, d.tier, d.attack, d.health]).toEqual(['kobold', 4, 6, 6]);
    expect(poolFor('set3').buyable.some((c) => c.id === 'k3_dealski')).toBe(true);
  });
  it('a Choose One play gets 1 random Ruby (Gilded 2); a plain play gets none', () => {
    const play = (golden: boolean, cardId: string) => {
      let s = run({ board: [body('d', 'k3_dealski', { golden })], hand: [body('x', cardId)] });
      s = act(s, { type: 'play', uid: 'x' });
      if (s.chooseOne) s = act(s, { type: 'chooseOne', index: 0 });
      return rubiesInHand(s).map((c) => c.cardId);
    };
    // Re-pin 2026-10-22 (owner rework): one RANDOM Ruby (any of the six types), Gilded two.
    const plain = play(false, 'k_veinbreaker');
    const gilded = play(true, 'k_veinbreaker');
    expect(plain).toHaveLength(1);
    expect(gilded).toHaveLength(2);
    for (const id of [...plain, ...gilded]) expect(SPECIAL_RUBY_IDS).toContain(id);
    expect(play(false, 'k_beggy')).toEqual([]);
  });
});
