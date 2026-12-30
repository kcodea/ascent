import { beforeAll, describe, it, expect } from 'vitest';
import { makeRng, type CombatResult, type Keyword } from '@game/core';
import { BUYABLE_CARDS, CARD_INDEX, QUEST_INDEX, SPELL_CARDS } from '@game/content';
import {
  CONFIG,
  POOL_QUANTITIES,
  computeCombatOdds,
  createRun,
  reduce,
  serialize,
  deserialize,
  selectThreat,
  buildEnemyBoard,
  pickOpponent,
  oppKey,
  nextOpponent,
  isServableBoard,
  registerOpponents,
  buildBootstrapPool,
  generateQuestOffer,
  questOfferPlan,
  questBucketFor,
  lossDamageCap,
  runRecord,
  isCalibrationRound,
  lineResult,
  OPPONENT_POOL,
  type BoardSnapshot,
  boardManaBonus,
  THREAT_IDS,
  addBuff,
  cardBuff,
  endOfTurnRepeats,
  offerBuyStats,
  undeadBuyBonus,
  getHero,
  spellStatBonus,
  spellAttackBonus,
  spellHealthBonus,
  spellDisplayText,
  minionCostOf,
  upgradeCostOf,
  rateBoardForWave,
  buildWaveLadders,
  ratingBand,
  BAND_COUNT,
  sellValueOf,
  type BoardCard,
  type RunState,
  isTribe,
} from './index';
import { magnetizesTo } from './reducer';
import { replayBattlecry } from './recruit'; // not re-exported from the package index — internal on purpose
import type { BoardMinion } from '@game/core';
import { applyCardsBought, applyEndOfTurn, conjuredStats, implosionCasts, queueDiscover, spellCasts, spellCostReduction, weldMagnetic } from './recruit';
import { rollShop } from './shop';
import { pinSet1Era } from './testPin';
import { pendingAimAnswer } from './aimAnswer'; // the first legal answer to a pending aim, never just the left-most body

// This suite predates set 2 going live (2026-07-31) and tests set-1-era content + the quest-era run loop —
// still-shipped mechanics. Pin the era rather than rewrite the fixtures. See `testPin.ts`.
pinSet1Era();

/** Play greedily until the run ends (game over OR victory at maxWave): buy, play, else face omen. */
function playToEnd(seed: number): RunState {
  let s = createRun(seed);
  let steps = 0;
  while (s.phase !== 'gameover' && s.phase !== 'victory' && steps++ < 10000) {
    if (s.questOffer) {
      s = reduce(s, { type: 'buyQuest', index: 0 }); // quest shop (waves 4/8/12): buy a quest to open the turn
    } else if (s.chooseOne) {
      s = reduce(s, { type: 'chooseOne', index: 0 }); // resolve a pending Choose One (Runic Beetle / Wildwood Shaper)
    } else if (s.pendingTarget) {
      s = reduce(reduce(s, pendingAimAnswer(s)!), { type: 'resolveShopDeath' }); // pick a target (Runic Beetle / Toxin Tender)
    } else if (s.discover) {
      s = reduce(s, { type: 'discover', index: 0 }); // resolve a pending Discover (triple reward / Discover spell)
    } else if (s.phase === 'combat') {
      s = reduce(s, { type: 'resolveCombat' });
    } else if (s.hand.length > 0 && s.board.length < 7) {
      s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    } else if (s.embers >= 3 && s.board.length + s.hand.length < 7) {
      s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid });
    } else {
      s = reduce(s, { type: 'faceOmen' });
    }
  }
  return s;
}

describe('run loop (@game/sim)', () => {
  it('createRun is deterministic', () => {
    expect(serialize(createRun(42))).toEqual(serialize(createRun(42)));
  });

  it('opens with the handoff economy defaults', () => {
    const s = createRun(1);
    expect(s.embers).toBe(3);
    expect(s.resolve).toBe(30);
    expect(s.tier).toBe(1);
    expect(s.upgradeCost).toBe(5);
    expect(s.shop.length).toBe(3); // tier 1 → 3 slots
    expect(s.hand.length).toBe(0);
    expect(s.board.length).toBe(0);
  });

  it('buy moves a card to the hand for 3 embers (without mutating input)', () => {
    const s0 = createRun(1);
    const s1 = reduce(s0, { type: 'buy', uid: s0.shop[0]!.uid });
    expect(s1.embers).toBe(0);
    expect(s1.hand.length).toBe(1);
    expect(s1.board.length).toBe(0);
    expect(s1.shop.length).toBe(2);
    expect(s0.hand.length).toBe(0); // pure: original untouched
  });

  it('play moves a card from the hand onto the board', () => {
    let s = createRun(1);
    s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    expect(s.hand.length).toBe(0);
    expect(s.board.length).toBe(1);
  });

  it('reposition moves a board minion to a new index', () => {
    const mk = (uid: string, cardId: string): BoardCard => ({
      uid, cardId, tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false,
    });
    let s: RunState = { ...createRun(1), board: [mk('a', 'sandbag'), mk('b', 'alley'), mk('c', 'frontdrake')] };
    s = reduce(s, { type: 'reposition', uid: 'c', toIndex: 0 });
    expect(s.board.map((m) => m.uid)).toEqual(['c', 'a', 'b']);
  });

  it('reorderHand rearranges the hand (cosmetic — count preserved)', () => {
    const mk = (uid: string, cardId: string): BoardCard => ({
      uid, cardId, tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false,
    });
    let s: RunState = { ...createRun(1), hand: [mk('a', 'sandbag'), mk('b', 'alley'), mk('c', 'frontdrake')] };
    s = reduce(s, { type: 'reorderHand', uid: 'a', toIndex: 2 });
    expect(s.hand.map((m) => m.uid)).toEqual(['b', 'c', 'a']);
    expect(s.hand).toHaveLength(3);
    s = reduce(s, { type: 'reorderHand', uid: 'missing', toIndex: 0 }); // no-op on an unknown uid
    expect(s.hand.map((m) => m.uid)).toEqual(['b', 'c', 'a']);
  });

  describe('Choose One / Battlecry cards (ex-combo)', () => {
    const mk = (uid: string, cardId: string): BoardCard => ({
      uid, cardId, tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false,
    });

    it('Godfodder prompts a Choose One (no auto-resolve)', () => {
      let s: RunState = { ...createRun(1), hand: [mk('gf', 'godfodder')] };
      s = reduce(s, { type: 'play', uid: 'gf' });
      expect(s.chooseOne?.cardId).toBe('godfodder');
      expect((s.pendingTavern ?? []).length).toBe(0);
    });

    it('Black Belt Brian Discovers a spell (only)', () => {
      let s: RunState = {
        ...createRun(1), tier: 3, embers: 0, shop: [], board: [],
        tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
        hand: [mk('b', 'blackbelt')],
      };
      s = reduce(s, { type: 'play', uid: 'b' });
      expect(s.discover?.length).toBeGreaterThan(0);
      expect(s.discover!.every((id) => CARD_INDEX[id]!.spell)).toBe(true);
      expect(s.discoverQueue?.length ?? 0).toBe(0); // nothing queued behind it
    });

    it('Runic Beetle prompts a normal Choose One', () => {
      let s: RunState = {
        ...createRun(1),
        board: [{ uid: 'ally', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
        hand: [{ uid: 'rb', cardId: 'beetle', tribe: 'beast', attack: 3, health: 1, keywords: [], golden: false }],
      };
      s = reduce(s, { type: 'play', uid: 'rb' });
      expect(s.chooseOne?.cardId).toBe('beetle');
      expect(s.pendingTarget).toBeUndefined();
    });
  });

  it('rejects a buy without enough embers', () => {
    let s = createRun(1);
    s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid }); // embers → 0
    const next = reduce(s, { type: 'buy', uid: s.shop[0]?.uid ?? 'x' });
    expect(next).toBe(s); // no-op returns the same reference
  });

  it('sell returns 1 ember', () => {
    let s = createRun(1);
    s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    s = reduce(s, { type: 'sell', uid: s.board[0]!.uid });
    expect(s.board.length).toBe(0);
    expect(s.embers).toBe(1);
  });

  it('roll costs 1 ember and keeps 3 offers at tier 1', () => {
    const s = reduce(createRun(1), { type: 'roll' });
    expect(s.embers).toBe(2);
    expect(s.shop.length).toBe(3);
  });

  it('freeze preserves the shop into the next wave', () => {
    let s = createRun(1);
    s = reduce(s, { type: 'freeze' });
    const frozen = s.shop.map((c) => c.cardId);
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    if (s.phase === 'recruit') {
      expect(s.shop.map((c) => c.cardId)).toEqual(frozen);
      expect(s.frozen).toBe(false);
    }
  });

  it('faceOmen enters combat; resolveCombat advances or ends the run', () => {
    let s = createRun(1);
    s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    s = reduce(s, { type: 'faceOmen' });
    expect(s.phase).toBe('combat');
    expect(s.lastCombat).toBeDefined();
    // Recruit actions are inert mid-combat.
    expect(reduce(s, { type: 'roll' })).toBe(s);
    const wave = s.wave;
    s = reduce(s, { type: 'resolveCombat' });
    expect(['recruit', 'gameover']).toContain(s.phase);
    if (s.phase === 'recruit') expect(s.wave).toBe(wave + 1);
  });

  it("carries Guel's on-board spellProgress into the combat snapshot (so the live combat text scales, not stuck at base)", () => {
    let s: RunState = {
      ...createRun(1), phase: 'recruit', embers: 0,
      board: [{ uid: 'gl', cardId: 'guel', tribe: 'neutral', attack: 4, health: 40, keywords: [], golden: true, spellProgress: 8 }],
      hand: [],
    };
    s = reduce(s, { type: 'faceOmen' });
    const guel = s.lastCombat?.initial.player.find((m) => m.cardId === 'guel');
    expect(guel?.spellProgress).toBe(8); // was undefined — combat card text read at base (+2/+2 golden, not +6/+6)
  });

  it("Lord of the Risen's Rise Again grants a one-combat Rise, no-ops on an existing Rise, and strips at settle", () => {
    let s: RunState = {
      ...createRun(1, 'risen'),
      board: [{ uid: 'm1', cardId: 'drone', tribe: 'mech', attack: 2, health: 30, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'heroPower', uid: 'm1' });
    expect(s.board[0]!.keywords).toContain('R'); // Rise granted (shows the pill + enters the combat snapshot)
    expect(s.board[0]!.tempReborn).toBe(true);
    expect(s.heroReady).toBe(false); // once per turn — charge spent
    // A minion that already has Rise is an invalid target — no-op, no charge spent.
    const again: RunState = { ...s, heroReady: true };
    expect(reduce(again, { type: 'heroPower', uid: 'm1' })).toBe(again);
    // Fight → settle: the temp Rise is stripped (one combat only), like Maw's temp Ward.
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    const m = s.board.find((c) => c.uid === 'm1');
    expect(m?.keywords ?? []).not.toContain('R');
    expect(m?.tempReborn).toBe(false);
  });

  it('Pre-emptive Assault: casting sets the one-fight initiative flag; settling the combat clears it', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm1', cardId: 'drone', tribe: 'mech', attack: 2, health: 30, keywords: [], golden: false }],
      hand: [{ uid: 'sp1', cardId: 'preemptive', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      embers: 10,
    };
    s = reduce(s, { type: 'play', uid: 'sp1' }); // playing a spell from hand casts it
    expect(s.attackFirstNext).toBe(true); // the flag arms for the next fight
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.attackFirstNext).toBe(false); // one fight only — cleared at settle
  });

  it('Nimbus: Battlecry makes the next Tavern spell cast twice, then the charge is spent', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm1', cardId: 'drone', tribe: 'mech', attack: 2, health: 3, keywords: [], golden: false }],
      hand: [
        { uid: 'n1', cardId: 'nimbus', tribe: 'neutral', attack: 5, health: 4, keywords: [], golden: false },
        { uid: 'g1', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
      embers: 10,
    };
    s = reduce(s, { type: 'play', uid: 'n1' }); // Nimbus battlecry arms the charge
    expect(s.nextSpellExtraCasts).toBe(1); // +1 extra cast (was a x2 multiplier)
    s = reduce(s, { type: 'play', uid: 'g1' }); // cast Growth (+1/+1) — doubled to +2/+2
    const m = s.board.find((c) => c.uid === 'm1')!;
    expect([m.attack, m.health]).toEqual([2 + 2, 3 + 2]); // two casts of +1/+1
    expect(s.nextSpellExtraCasts).toBeUndefined(); // charge spent
  });

  it('Nimbus + Drakko: each Battlecry FIRE banks its own extra cast (owner 2026-07-24)', () => {
    // The point of making the charge additive. Drakko fires Battlecries one extra time; Nimbus used to SET a
    // multiplier, so the second fire re-set the same value and Drakko did nothing for it.
    let s: RunState = {
      ...createRun(1), tier: 6, embers: 20,
      board: [
        { uid: 'd1', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
        { uid: 'm1', cardId: 'stray', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false },
      ],
      hand: [
        { uid: 'n1', cardId: 'nimbus', tribe: 'neutral', attack: 4, health: 3, keywords: [], golden: false },
        { uid: 'g1', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'n1' });
    expect(s.nextSpellExtraCasts).toBe(2); // Drakko → the Battlecry fires twice → +1 each

    const before = s.board.find((c) => c.uid === 'm1')!;
    const [a0, h0] = [before.attack, before.health];
    s = reduce(s, { type: 'play', uid: 'g1' }); // Growth: +1/+1 per cast
    const after = s.board.find((c) => c.uid === 'm1')!;
    // 1 base cast + 2 banked = 3 resolutions of +1/+1.
    expect([after.attack - a0, after.health - h0]).toEqual([3, 3]);
    expect(s.nextSpellExtraCasts).toBeUndefined(); // the whole charge is spent by one spell
  });

  it('Wayfinder: Battlecry discovers from an active tribe you do not control', () => {
    let s: RunState = {
      ...createRun(1),
      tier: 6,
      tribes: ['beast', 'dragon'],
      board: [{ uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'w', cardId: 'wayfinder', tribe: 'neutral', attack: 4, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'w' });
    // beast is controlled (Pennycat on board); dragon is the only uncontrolled active tribe → all options are dragons
    expect(s.discover?.length ?? 0).toBeGreaterThan(0);
    for (const id of s.discover ?? []) {
      const def = CARD_INDEX[id]!;
      expect(def.tribe === 'dragon' || def.tribe2 === 'dragon').toBe(true);
    }
  });

  it('Patch Job: +1/+1 baseline, plus +2/+2 per 6 Gold spent this turn', () => {
    const mk = (goldSpentThisTurn: number): RunState => ({
      ...createRun(1), goldSpentThisTurn, embers: 10,
      board: [{ uid: 'm1', cardId: 'drone', tribe: 'mech', attack: 2, health: 3, keywords: [], golden: false }],
      hand: [{ uid: 'p1', cardId: 'patchjob', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    });
    // 0 Gold spent → the baseline +1/+1.
    let s = reduce(mk(0), { type: 'play', uid: 'p1', targetUid: 'm1' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([2 + 1, 3 + 1]);
    // 14 Gold spent → baseline +1/+1 plus two 6-Gold ticks of +2/+2 = +5/+5.
    s = reduce(mk(14), { type: 'play', uid: 'p1', targetUid: 'm1' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([2 + 5, 3 + 5]);
  });

  it('Patch Job display shows the CURRENT total based on Gold spent this turn', () => {
    expect(spellDisplayText('patchjob', 0, 0, 0, 0)).toBe(CARD_INDEX['patchjob']!.text); // no Gold → just the baseline text
    // THE STANDARD (owner 2026-09-12): the current total replaces the printed grant IN PLACE, green — no "Now" appendix.
    expect(spellDisplayText('patchjob', 0, 0, 0, 14)).toMatch(/^Give a minion \*\*\{\{\+5\/\+5\}\}\*\*/); // 14 Gold → base +1/+1 + 2 ticks of +2/+2
    expect(spellDisplayText('patchjob', 0, 0, 0, 14)).not.toContain('Now ');
    expect(spellDisplayText('patchjob', 2, 0, 2, 14)).toContain('{{+11/+11}}'); // + spell power on base (3) and each tick (4×2)
    expect(spellDisplayText('patchjob', 2, 0, 2, 14)).toContain('{{+4/+4}}'); // the per-tick step, greened for power
  });

  it('Field Mechanic: Battlecry adds a Patch Job to hand', () => {
    let s: RunState = {
      ...createRun(1),
      board: [],
      hand: [{ uid: 'f1', cardId: 'fieldmechanic', tribe: 'mech', attack: 2, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'f1' });
    expect(s.hand.some((c) => c.cardId === 'patchjob')).toBe(true);
  });

  it('Abyssal Feeder: End of Turn — adjacent minions each consume a Fodder', () => {
    const s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'L', cardId: 'drone', tribe: 'mech', attack: 2, health: 5, keywords: [], golden: false },
        { uid: 'F', cardId: 'abyssalfeeder', tribe: 'demon', attack: 7, health: 6, keywords: [], golden: false },
        { uid: 'R', cardId: 'drone', tribe: 'mech', attack: 2, health: 5, keywords: [], golden: false },
      ],
    };
    applyEndOfTurn(s);
    expect(s.board.find((c) => c.uid === 'L')!.attack).toBeGreaterThan(2); // consumed a Fodder → gained its stats
    expect(s.board.find((c) => c.uid === 'R')!.attack).toBeGreaterThan(2);
    expect(s.board.find((c) => c.uid === 'F')!.attack).toBe(7); // the Feeder itself doesn't consume
  });

  it('Pack Leader: Start of Combat buffs Beasts by its accrued on-board tally (summonBonus)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        // summonBonus 6 = 2 Beasts played (+3 each) while Pack Leader was on the board; SoC spends the whole tally.
        { uid: 'pl', cardId: 'packleader', tribe: 'beast', attack: 2, health: 4, keywords: [], golden: false, summonBonus: 6 },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 5, health: 5, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'faceOmen' }); // grant = summonBonus 6 → +6/+6
    expect(s.lastCombat!.events.some((e) => e.type === 'buff' && e.attack === 6 && e.health === 6)).toBe(true);
  });

  it('Pack Leader with no accrued tally grants nothing (no flat base)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'pl', cardId: 'packleader', tribe: 'beast', attack: 2, health: 4, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 5, health: 5, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'faceOmen' });
    expect(s.lastCombat!.events.some((e) => e.type === 'buff')).toBe(false);
  });

  it('Pack Leader accrues +3/+3 into its tally per Beast summoned while on board — never retroactively', () => {
    // The Beast already on the board (the Pack Leader's own slot) is NOT retroactively counted; only Beasts
    // summoned while Pack Leader is present accrue. Baby Cub is a vanilla Beast (no token) → +3 each, so two
    // plays = +6. (Token-summoning Beasts count every body, exactly like Den Mother's summon buff.)
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'pl', cardId: 'packleader', tribe: 'beast', attack: 2, health: 4, keywords: [], golden: false }],
      hand: [
        { uid: 'h1', cardId: 'babycub', tribe: 'beast', attack: 4, health: 5, keywords: ['C'], golden: false },
        { uid: 'h2', cardId: 'babycub', tribe: 'beast', attack: 4, health: 5, keywords: ['C'], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'h1' });
    s = reduce(s, { type: 'play', uid: 'h2' });
    expect(s.board.find((c) => c.uid === 'pl')!.summonBonus).toBe(6); // 2 Beasts × 3, only those summoned while present
  });

  it('Graverobber: Battlecry destroys a targeted friendly, procs its Deathrattle + grants a spell of its tier', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 't', cardId: 'broodmother', tribe: 'dragon', attack: 2, health: 5, keywords: [], golden: false }], // T4, DR: summon 2 Whelps
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' }); // Graverobber to board + pendingTarget
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 't' }), { type: 'resolveShopDeath' }); // destroy the Whelpmother
    expect(s.board.find((c) => c.uid === 't')).toBeUndefined(); // destroyed
    expect(s.board.filter((c) => c.cardId === 'twilightwhelp').length).toBe(2); // its Deathrattle summoned 2 Whelps
    expect(s.hand.some((c) => CARD_INDEX[c.cardId]?.spell && CARD_INDEX[c.cardId]?.tier === 4)).toBe(true); // a tier-4 spell (Whelpmother is T4)
  });

  it('Graverobber cannot target ITSELF (targetNotSelf) — the pick is rejected, the Graverobber survives', () => {
    // Owner call 2026-07-21: eating itself deleted the body that was paying for the spell. The reducer is the
    // authority (the aim UI mirrors it), so a hand-rolled self-target action must be a no-op.
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 't', cardId: 'broodmother', tribe: 'dragon', attack: 2, health: 5, keywords: [], golden: false }],
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    const self = 'g'; // held in hand until the pick (R-TARGET-CANCEL-01)
    const before = s.hand.length;
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: self }), { type: 'resolveShopDeath' }); // aim at itself → rejected
    expect(s.hand.some((c) => c.uid === self)).toBe(true); // still alive — it did not eat itself
    expect(s.pendingTarget).toBeDefined(); // the prompt stays open for a legal pick
    expect(s.hand.length).toBe(before); // and no spell was granted
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 't' }), { type: 'resolveShopDeath' }); // a legal target still resolves normally
    expect(s.board.find((c) => c.uid === 't')).toBeUndefined();
    expect(s.pendingTarget).toBeUndefined();
  });

  it('Graverobber alone on the board plays as a plain body — no Battlecry prompt with no legal target', () => {
    let s: RunState = {
      ...createRun(1),
      board: [],
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    expect(s.pendingTarget).toBeUndefined(); // itself is the only body → no viable pick, so no prompt
    expect(s.board.some((c) => c.cardId === 'graverobber')).toBe(true);
  });

  it('Graverobber on Mumi fires its Deathrattle out of combat — a friendly Undead gains Rise', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'm', cardId: 'mumi', tribe: 'undead', attack: 5, health: 1, keywords: [], golden: false }, // DR: give a friendly Undead Rise
        { uid: 'u', cardId: 'karthus', tribe: 'undead', attack: 8, health: 3, keywords: [], golden: false }, // the highest-Attack Undead carry
      ],
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'm' }), { type: 'resolveShopDeath' }); // destroy Mumi → its Deathrattle should fire
    expect(s.board.find((c) => c.uid === 'm')).toBeUndefined(); // Mumi destroyed
    expect(s.board.find((c) => c.uid === 'u')?.keywords).toContain('R'); // the highest-Attack friendly Undead got Rise
  });

  it('Graverobber on Grim fires its Deathrattle out of combat (Grim gives all your Beasts +8/+8, permanently in the Shop)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'grim', cardId: 'grim', tribe: 'beast', attack: 7, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'grim' }), { type: 'resolveShopDeath' });
    expect(s.board.find((c) => c.uid === 'grim')).toBeUndefined(); // destroyed
    // Grim's Echo (2026-09-28, R-AURA-03): "Give all your Beasts +6/+5" (2026-12-15) — a Shop Echo buffs the warband permanently.
    expect(s.deathrattlesTriggered).toBe(1);
    expect(s.board.find((c) => c.uid === 'b')!.attack).toBe(1 + 6);
    expect(s.board.find((c) => c.uid === 'b')!.health).toBe(1 + 5);
  });

  it('Sylus the Reaper doubles a Graverobber-fired Deathrattle in the shop', () => {
    // Grim's Echo fires once + once per Sylus — both fires are real Echoes (the tally sees 2), each a +6/+5 Shop buff.
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'sy', cardId: 'sylus', tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: false },
        { uid: 'grim', cardId: 'grim', tribe: 'beast', attack: 7, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'grim' }), { type: 'resolveShopDeath' });
    expect(s.deathrattlesTriggered).toBe(2); // fired twice (once + one Sylus)
    expect(s.board.find((c) => c.uid === 'b')!.attack).toBe(1 + 12); // +6/+5 twice
  });

  it("Graverobber's out-of-combat Echo counts toward a deathrattle (Echo) quest", () => {
    let s: RunState = {
      ...createRun(1),
      activeQuests: [{ questId: 'q_grave_contract', progress: 0, completed: false }], // objective: trigger 4 Echoes
      board: [{ uid: 't', cardId: 'broodmother', tribe: 'dragon', attack: 2, health: 5, keywords: [], golden: false }], // has a Deathrattle
      hand: [{ uid: 'g', cardId: 'graverobber', tribe: 'undead', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 't' }), { type: 'resolveShopDeath' }); // destroy → its Echo fires out of combat
    expect(s.activeQuests![0]!.progress).toBe(1); // the recruit-phase Echo ticked the quest (was 0 before this fix)
  });

  it('Implosion casts 1 + your Demons times, buffing your Imps each cast', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'd1', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false },
        { uid: 'd2', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false },
      ],
      hand: [{ uid: 'imp', cardId: 'implosion', tribe: 'demon', attack: 0, health: 1, keywords: [], golden: false }],
    };
    expect(implosionCasts(s)).toBe(3); // 1 base + 2 Demons
    s = reduce(s, { type: 'play', uid: 'imp' }); // playing a spell casts it
    expect(s.impBuff).toEqual({ attack: 6, health: 6 }); // 3 casts × +2/+2
  });

  it('reward-exclusive spells (Feed the Alpha) never enter the shop spell pool', () => {
    expect(SPELL_CARDS.some((c) => c.id === 'feedalpha')).toBe(false);
    expect(BUYABLE_CARDS.some((c) => c.id === 'trailforager' || c.id === 'trophystalker')).toBe(false);
  });

  it('Squirl Scout: Battlecry spreads +N/+N to random friendlies, once per Beast owned, snowballing per Scout', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [
        { uid: 'sq', cardId: 'squirlscout', tribe: 'beast', attack: 3, health: 3, keywords: [], golden: false },
        { uid: 'sq2', cardId: 'squirlscout', tribe: 'beast', attack: 3, health: 3, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'sq' });
    expect(s.squirlScoutBuff).toBe(1); // first Scout → grant size 1
    // 3 Beasts owned (2 Pennycats + the Scout) × +1/+1 = +3/+3 total, spread across the board.
    const baseAtk = 1 + 1 + 3; // the three Beasts' base Attack
    expect(s.board.reduce((n, c) => n + c.attack, 0)).toBe(baseAtk + 3);
    expect(s.board.reduce((n, c) => n + c.health, 0)).toBe(baseAtk + 3);
    // A second Scout raises the run-wide grant to 2.
    s = reduce(s, { type: 'play', uid: 'sq2' });
    expect(s.squirlScoutBuff).toBe(2);
  });

  it('Conductor: Shout buffs the two ADJACENT minions; every Conductor PLAYED improves them all (owner 2026-12-05)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [
        { uid: 'c1', cardId: 'n2_conductor', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
        { uid: 'c2', cardId: 'n2_conductor', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
        { uid: 'c3', cardId: 'n2_conductor', tribe: 'neutral', attack: 4, health: 8, keywords: [], golden: true },
      ],
    };
    // Played BETWEEN the two: both neighbours get the printed +2/+2, then every Conductor improves by +2/+2 (both +3/+3 until 2026-12-02).
    s = reduce(s, { type: 'play', uid: 'c1', toIndex: 1 });
    expect(s.conductorBuff).toBe(2);
    expect(s.board.map((c) => [c.attack, c.health])).toEqual([[3, 3], [2, 4], [3, 3]]);
    // The second Conductor, played on the LEFT edge: one neighbour only, at the improved +4/+4.
    s = reduce(s, { type: 'play', uid: 'c2', toIndex: 0 });
    expect([s.board[1]!.attack, s.board[1]!.health]).toEqual([3 + 4, 3 + 4]);
    expect(s.board[2]!.attack).toBe(2); // the middle Conductor is NOT adjacent to the edge play
    expect(s.conductorBuff).toBe(4);
    // A GILDED Conductor doubles the applied grant: (2 + 4) x 2 = +12/+12 to its neighbour, then +2 (one Conductor played).
    s = reduce(s, { type: 'play', uid: 'c3', toIndex: 4 });
    expect([s.board[3]!.attack, s.board[3]!.health]).toEqual([3 + 12, 3 + 12]);
    expect(s.conductorBuff).toBe(6);
  });

  it('buying an Undead/Beast bakes the run-wide Attack aura exactly once (no double-count)', () => {
    // Undead buy: undeadBuyAtk applied once (previously double-counted at buy).
    let u: RunState = { ...createRun(1), embers: 10, undeadBuyAtk: 3, shop: [{ uid: 'o', cardId: 'karthus' }] };
    u = reduce(u, { type: 'buy', uid: 'o' });
    expect(u.hand.find((c) => c.cardId === 'karthus')!.attack).toBe(CARD_INDEX.karthus!.attack + 3);
    // Beast buy: Squirl Scout's beastBuyAtk now bakes on a bought Beast too (previously missed).
    let b: RunState = { ...createRun(1), embers: 10, beastBuyAtk: 2, shop: [{ uid: 'o', cardId: 'alley' }] };
    b = reduce(b, { type: 'buy', uid: 'o' });
    expect(b.hand.find((c) => c.cardId === 'alley')!.attack).toBe(CARD_INDEX.alley!.attack + 2);
  });

  it('Scrap Herald: Battlecry gives Magnetics +2/+2 wherever (board + hand), stacking for future ones', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'c', cardId: 'cling', tribe: 'mech', attack: 1, health: 1, keywords: ['M'], golden: false }],
      hand: [
        { uid: 'sh', cardId: 'scrapherald', tribe: 'mech', attack: 2, health: 3, keywords: [], golden: false },
        { uid: 'h', cardId: 'cling', tribe: 'mech', attack: 1, health: 1, keywords: ['M'], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'sh' });
    const c = s.board.find((x) => x.uid === 'c')!;
    const h = s.hand.find((x) => x.uid === 'h')!;
    expect([c.attack, c.health]).toEqual([3, 3]); // current board Magnetic +2/+2
    expect([h.attack, h.health]).toEqual([3, 3]); // current hand Magnetic +2/+2
    expect([s.magneticBuyAtk, s.magneticBuyHp]).toEqual([2, 2]); // stacks — future Magnetics inherit it
    expect(s.hand.some((x) => x.cardId === 'moneybot')).toBe(true); // …and gets a Money Bot
  });

  it('Moe / guaranteed attachment: rollShop forces a Magnetic offer while the counter is active, then decrements', () => {
    const s: RunState = { ...createRun(1), tier: 6, guaranteedAttachmentShops: 2 };
    rollShop(s);
    expect(s.shop.some((o) => CARD_INDEX[o.cardId]?.keywords.includes('M'))).toBe(true); // guaranteed Magnetic
    expect(s.guaranteedAttachmentShops).toBe(1); // decremented
    rollShop(s);
    expect(s.shop.some((o) => CARD_INDEX[o.cardId]?.keywords.includes('M'))).toBe(true);
    expect(s.guaranteedAttachmentShops).toBe(0); // counter exhausted
    rollShop(s);
    expect(s.guaranteedAttachmentShops).toBe(0); // stays 0 — no more forced Magnetics
  });

  it('a shop offer with a set cost (Moe Attachment) buys at that discounted price', () => {
    let s: RunState = { ...createRun(1), embers: 5, shop: [{ uid: 'o', cardId: 'alley', cost: 2 }], hand: [] };
    s = reduce(s, { type: 'buy', uid: 'o' });
    expect(s.embers).toBe(3); // charged the offer's 2, not the flat minion cost
    expect(s.hand.some((c) => c.cardId === 'alley')).toBe(true);
  });

  it('Waking Rift: casting gives your entire board +5/+5 twice (+10/+10)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'drone', tribe: 'mech', attack: 2, health: 3, keywords: [], golden: false }],
      hand: [{ uid: 'sp', cardId: 'sparkplug', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      embers: 10,
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([2 + 10, 3 + 10]); // two +5/+5 casts
  });


  it('Safety Deposit Box casts (untargeted) without throwing and banks +2 Gold for next turn', () => {
    // Regression: it reuses Hoarder's `battlecryBonusGoldNextTurn`, whose only self-dependency is the golden
    // multiplier. An untargeted spell has no `self`, so `gold(self)` used to throw (undefined.golden) and the
    // cast silently no-op'd (the box looked "unplayable"). `gold` is now null-safe (a spell is never golden).
    let s: RunState = {
      ...createRun(1),
      embers: 10,
      hand: [{ uid: 'sp', cardId: 'depositbox', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' }); // untargeted spell → casts immediately
    expect(s.hand.some((c) => c.uid === 'sp')).toBe(false); // consumed (it actually resolved)
    expect(s.bonusEmbersNextTurn).toBe(2);
  });

  it('upgrade raises the tier and resets the cost to the next target', () => {
    let s = createRun(1);
    s = { ...s, embers: 20 };
    s = reduce(s, { type: 'upgrade' });
    expect(s.tier).toBe(2);
    expect(s.embers).toBe(15); // 20 - 5
    expect(s.upgradeCost).toBe(7); // cost to reach T3
  });

  it('enemy boards are deterministic per (threat, wave)', () => {
    const s = createRun(7);
    const a = buildEnemyBoard(s.threat, s.wave, makeRng(12345));
    const b = buildEnemyBoard(s.threat, s.wave, makeRng(12345));
    expect(a).toEqual(b);
  });

  it('threat selection avoids immediate repeats', () => {
    for (const prev of THREAT_IDS) {
      expect(selectThreat(2, makeRng(99), prev)).not.toBe(prev);
    }
  });

  // --- recruit effects: buy → hand (onBuy) → play → board (onSummon + Battlecry) ---

  it('Brightwing Broker buffs your BOARD when you buy a minion (+1/+1), not the purchase', () => {
    const s0: RunState = {
      ...createRun(1),
      embers: 3,
      board: [
        { uid: 'br', cardId: 'broker', tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: false },
        { uid: 'o', cardId: 'sandbag', tribe: 'mech', attack: 0, health: 4, keywords: [], golden: false },
      ],
      shop: [{ uid: 'x', cardId: 'sandbag' }],
    };
    const s1 = reduce(s0, { type: 'buy', uid: 'x' });
    const other = s1.board.find((c) => c.uid === 'o')!;
    expect([other.attack, other.health]).toEqual([1, 5]); // board minion grew +1/+1
    const self = s1.board.find((c) => c.uid === 'br')!;
    expect([self.attack, self.health]).toEqual([4, 4]); // Broker buffs itself too — "your minions"
    const bought = s1.hand.find((c) => c.cardId === 'sandbag');
    expect([bought?.attack, bought?.health]).toEqual([0, 4]); // the PURCHASE is untouched (it's in hand)
  });

  it('a golden Brightwing Broker doubles the on-buy board buff (+2/+2)', () => {
    const s0: RunState = {
      ...createRun(1),
      embers: 3,
      board: [
        { uid: 'br', cardId: 'broker', tribe: 'neutral', attack: 6, health: 6, keywords: [], golden: true },
        { uid: 'o', cardId: 'sandbag', tribe: 'mech', attack: 0, health: 4, keywords: [], golden: false },
      ],
      shop: [{ uid: 'x', cardId: 'sandbag' }],
    };
    const s1 = reduce(s0, { type: 'buy', uid: 'x' });
    const other = s1.board.find((c) => c.uid === 'o')!;
    expect([other.attack, other.health]).toEqual([2, 6]);
  });

  it('Alleycur Battlecry summons a Stray only when played', () => {
    let s: RunState = { ...createRun(1), embers: 3, board: [], hand: [], shop: [{ uid: 'x', cardId: 'alley' }] };
    s = reduce(s, { type: 'buy', uid: 'x' });
    expect(s.hand.some((c) => c.cardId === 'alley')).toBe(true);
    expect(s.board.length).toBe(0); // Battlecry has not fired yet
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    expect(s.board.some((c) => c.cardId === 'alley')).toBe(true);
    expect(s.board.some((c) => c.cardId === 'stray')).toBe(true);
  });

  it("a Kennelmaster triple folds its accrued Avenge bonus into the golden's summon bonus", () => {
    // R-GILD-SUM-01 (owner 2026-10-25): the golden grants the SUM of the two best copies' grants. Copies at
    // summonBonus 2 / 1 / 0 grant +6 / +4 / +2; the golden stores the half-sum 1.5 so its x2 read is
    // (2 + 2 x 1.5) x 2 = +10 = +6 + +4.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'k1', cardId: 'kennel', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false, summonBonus: 2 },
        { uid: 'k2', cardId: 'kennel', tribe: 'beast', attack: 1, health: 4, keywords: [], golden: false, summonBonus: 1 },
      ],
      hand: [{ uid: 'k3', cardId: 'kennel', tribe: 'beast', attack: 1, health: 4, keywords: [], golden: false, summonBonus: 0 }],
    };
    s = reduce(s, { type: 'play', uid: 'k3' }); // 3 Kennelmasters → triple → one golden in hand
    const golden = [...s.board, ...s.hand].find((c) => c.cardId === 'kennel' && c.golden);
    expect(golden?.summonBonus).toBe(1.5); // (2 + 1) / 2
  });

  it("persists a Kennelmaster's Avenge improvement across combat (whole-run)", () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [{ uid: 'k', cardId: 'kennel', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false, summonBonus: 0 }],
      lastCombat: {
        events: [],
        result: 'win',
        playerDamage: 0,
        playerDeathrattles: 0,
        enemyDeaths: 0,
        initial: { player: [], enemy: [] },
        playerSummonBonus: [{ sourceUid: 'k', bonus: 2 }],
      },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.board.find((c) => c.uid === 'k')?.summonBonus).toBe(2); // carried back from combat
  });

  it('spells cast in combat (Taragosa) permanently bump the run spellsCast at settle', () => {
    let s: RunState = {
      ...createRun(1), phase: 'combat', spellsCast: 5,
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerSpellsCast: 3 },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.spellsCast).toBe(8); // 5 (run) + 3 (cast in combat) — permanent, so Guel keeps improving
  });

  it('Tara ascends to Taragosa once granted stats 15 times in combat (at settle), keeping its stats', () => {
    let s: RunState = {
      ...createRun(1), phase: 'combat',
      board: [{ uid: 't', cardId: 'tara', tribe: 'dragon', attack: 9, health: 9, keywords: ['EG'], golden: false }],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerAscendCount: [{ sourceUid: 't', count: 15 }] },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const t = s.board.find((c) => c.uid === 't');
    expect(t?.cardId).toBe('taragosa'); // ascended…
    expect([t?.attack, t?.health]).toEqual([9, 9]); // …keeping its accumulated stats
  });

  it('Tara banks ascend progress across combats — under 15 it stays Tara', () => {
    let s: RunState = {
      ...createRun(1), phase: 'combat',
      board: [{ uid: 't', cardId: 'tara', tribe: 'dragon', attack: 3, health: 3, keywords: ['EG'], golden: false }],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerAscendCount: [{ sourceUid: 't', count: 12 }] },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.board.find((c) => c.uid === 't')?.cardId).toBe('tara'); // 12 < 20
    expect(s.board.find((c) => c.uid === 't')?.ascendProgress).toBe(12); // progress banked toward next time
  });

  it('tripling a Kennelmaster combines its accrued Avenge buffs', () => {
    // Two Kennelmasters at summonBonus 5 and 3 (+12, +8) + a fresh one → the golden grants +20 (R-GILD-SUM-01):
    // it stores the half-sum 4, read (2 + 2 x 4) x 2 = +20.
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [
        { uid: 'k1', cardId: 'kennel', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false, summonBonus: 5 },
        { uid: 'k2', cardId: 'kennel', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false, summonBonus: 3 },
      ],
      shop: [{ uid: 'x', cardId: 'kennel' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' }); // the 3rd copy completes the triple
    const golden = s.hand.find((c) => c.cardId === 'kennel' && c.golden);
    expect(golden?.summonBonus).toBe(4); // (5 + 3) / 2
  });

  it("tripling a Flowing Monk combines the two highest copies' CURRENT grants into the golden's start", () => {
    // Copies granting +10/+10 (summonBonus 20 → step 4) and +4/+4 (summonBonus 5 → step 1) + a fresh third →
    // the golden grants 10 + 4 = +14/+14: its own golden base 4 plus a flat overflowBonus of 10. The overflow
    // countdown starts fresh (summonBonus unset → "5 to go").
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [
        { uid: 'm1', cardId: 'monk', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false, summonBonus: 20 },
        { uid: 'm2', cardId: 'monk', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false, summonBonus: 5 },
      ],
      shop: [{ uid: 'x', cardId: 'monk' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' }); // the 3rd copy completes the triple
    const golden = s.hand.find((c) => c.cardId === 'monk' && c.golden);
    expect(golden).toBeDefined();
    expect(golden?.overflowBonus).toBe(10); // (10 + 4) − the golden's own base grant of 4
    expect(golden?.summonBonus).toBeUndefined(); // countdown resets — 5 overflows to the next step
    // A fresh triple carries NO flat bonus — three +2/+2 monks combine to exactly the +4/+4 golden base.
    let f: RunState = {
      ...createRun(2),
      embers: 3,
      hand: [
        { uid: 'f1', cardId: 'monk', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false },
        { uid: 'f2', cardId: 'monk', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false },
      ],
      shop: [{ uid: 'y', cardId: 'monk' }],
    };
    f = reduce(f, { type: 'buy', uid: 'y' });
    expect(f.hand.find((c) => c.cardId === 'monk' && c.golden)?.overflowBonus).toBeUndefined();
  });

  it('Wildwood Shaper: Choose One — buff Beasts +1/+3 OR summon a Stray (golden doubles)', () => {
    // Playing it pauses for the pick, then the chosen option resolves.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'sh', cardId: 'shaper', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sh' });
    expect(s.chooseOne).toBeDefined(); // waits for the choice
    s = reduce(s, { type: 'chooseOne', index: 1 }); // summon a Stray
    expect(s.board.filter((c) => c.cardId === 'stray').length).toBe(1);
    expect(s.chooseOne).toBeUndefined();

    // Golden + summon → two Strays.
    let g: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'sh', cardId: 'shaper', tribe: 'beast', attack: 4, health: 4, keywords: [], golden: true }],
    };
    g = reduce(g, { type: 'play', uid: 'sh' });
    g = reduce(g, { type: 'chooseOne', index: 1 });
    expect(g.board.filter((c) => c.cardId === 'stray').length).toBe(2);

    // The other option buffs your Beasts +1/+3 (includes self).
    let b: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'sh', cardId: 'shaper', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
    };
    b = reduce(b, { type: 'play', uid: 'sh' });
    b = reduce(b, { type: 'chooseOne', index: 0 });
    const shaper = b.board.find((c) => c.cardId === 'shaper');
    expect([shaper?.attack, shaper?.health]).toEqual([3, 5]); // 2/2 + 1/3
  });

  it('a summoned Stray inherits the run-wide Beast Attack aura (Squirl Scout)', () => {
    // beastBuyAtk is the run-wide "Beasts +N Attack wherever" aura. A Stray summoned by Alleycat's Battlecry
    // must come in at 1+N Attack, same bake as a bought/conjured Beast — the summon path used to skip it.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [], beastBuyAtk: 2,
      hand: [{ uid: 'al', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'al' });
    const stray = s.board.find((c) => c.cardId === 'stray');
    expect(stray?.attack).toBe(1 + 2); // 1/1 Stray + the +2 Beast Attack aura
    expect(stray?.health).toBe(1); // aura is Attack-only
  });

  it('Twilight Emissary: Battlecry buffs the CHOSEN friendly Dragon +2/+2 (Dragons only)', () => {
    const setup = (): RunState => ({
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'd1', cardId: 'cleric', tribe: 'dragon', attack: 5, health: 5, keywords: [], golden: false }, // highest Attack
        { uid: 'd2', cardId: 'whelp', tribe: 'dragon', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'nb', cardId: 'alley', tribe: 'beast', attack: 9, health: 9, keywords: [], golden: false },   // not a Dragon
      ],
      hand: [{ uid: 'te', cardId: 'emissary', tribe: 'dragon', attack: 2, health: 3, keywords: ['T'], golden: false }],
    });
    let s = setup();
    s = reduce(s, { type: 'play', uid: 'te' });
    expect(s.pendingTarget).toBeDefined(); // waits for the player to pick a Dragon
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'd2' }), { type: 'resolveShopDeath' }); // the SMALL Dragon, not the auto-pick
    expect(s.pendingTarget).toBeUndefined();
    const d2 = s.board.find((c) => c.uid === 'd2')!;
    expect([d2.attack, d2.health]).toEqual([3, 3]); // 1/1 + 2/2
    expect(s.board.find((c) => c.uid === 'd1')!.attack).toBe(5); // the higher-Attack Dragon untouched
    expect(s.board.find((c) => c.uid === 'nb')!.attack).toBe(9); // the non-Dragon untouched
  });

  it('Twilight Emissary: with no OTHER Dragon there is no viable target — no prompt, no fire', () => {
    // The standing tribe-restricted-target convention (Toxin Tender): the Battlecry simply doesn't fire and the
    // body plays as-is, rather than stranding the player on an unanswerable prompt or buffing off-tribe.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'nb', cardId: 'alley', tribe: 'beast', attack: 9, health: 9, keywords: [], golden: false }],
      hand: [{ uid: 'te', cardId: 'emissary', tribe: 'dragon', attack: 2, health: 3, keywords: ['T'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'te' });
    expect(s.pendingTarget).toBeUndefined(); // no prompt
    const te = s.board.find((c) => c.uid === 'te')!;
    expect([te.attack, te.health]).toEqual([2, 3]); // played as-is
    expect(s.board.find((c) => c.uid === 'nb')!.attack).toBe(9); // the Beast is never eligible
  });

  it('Runic Beetle: Choose One, then pick a friendly Beast to give it Rise or Flurry', () => {
    const setup = (): RunState => ({
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'p', cardId: 'pack', tribe: 'beast', attack: 3, health: 2, keywords: [], golden: false },
        { uid: 'o', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }, // a 2nd Beast
      ],
      hand: [{ uid: 'rb', cardId: 'beetle', tribe: 'beast', attack: 3, health: 1, keywords: [], golden: false }],
    });
    let s = setup();
    s = reduce(s, { type: 'play', uid: 'rb' });
    expect(s.chooseOne).toBeDefined(); // waits for the buff pick
    s = reduce(s, { type: 'chooseOne', index: 0 }); // pick Rise → now defers to a target
    expect(s.chooseOne).toBeUndefined();
    expect(s.pendingTarget).toBeDefined(); // waiting for the player to choose the Beast
    s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'o' }), { type: 'resolveShopDeath' }); // give it to the Alleycat (not the highest-Attack Beast)
    expect(s.pendingTarget).toBeUndefined();
    expect(s.board.find((c) => c.uid === 'o')?.keywords).toContain('R'); // the CHOSEN Beast got it
    expect(s.board.find((c) => c.uid === 'p')?.keywords).not.toContain('R'); // not the auto-pick
    // The other option gives the chosen Beast Flurry and +3 Attack (owner 2026-12-11: back to what it was before 2026-11-29).
    let f = setup();
    f = reduce(f, { type: 'play', uid: 'rb' });
    f = reduce(f, { type: 'chooseOne', index: 1 }); // Flurry
    f = reduce(reduce(f, { type: 'battlecryTarget', targetUid: 'p' }), { type: 'resolveShopDeath' });
    expect(f.board.find((c) => c.uid === 'p')?.keywords).toContain('W');
    expect(f.board.find((c) => c.uid === 'p')?.attack).toBe(6);
    expect(f.board.find((c) => c.uid === 'p')?.grantedEffects, 'no grafted Echo').toBeUndefined();
    expect(f.board.find((c) => c.uid === 'o')?.keywords, 'only the chosen Beast').not.toContain('W');
  });

  it('Runic Beetle with no other Beast plays as a plain body — never itself (R-TARGET-03, owner 2026-09-18)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'rb', cardId: 'beetle', tribe: 'beast', attack: 3, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'rb' });
    s = reduce(s, { type: 'chooseOne', index: 0 }); // no other Beast → resolves now, with no legal recipient
    expect(s.pendingTarget).toBeUndefined();
    const beetle = s.board.find((c) => c.cardId === 'beetle')!;
    expect(beetle, 'it still lands on the board').toBeTruthy();
    expect(beetle.keywords, 'but grants itself nothing').not.toContain('R');
  });

  it('Money Maker: every 2 turns conjures a Gold Pouch (narrowed from the Pouch/Deposit-Box pick)', () => {
    const s: RunState = {
      ...createRun(1), hand: [],
      board: [{ uid: 'mm', cardId: 'moneymaker', tribe: 'mech', attack: 1, health: 1, keywords: [], golden: false }],
    };
    applyEndOfTurn(s); // turn 1 — cadence tick 1, not due
    expect(s.hand.length).toBe(0);
    applyEndOfTurn(s); // turn 2 — cadence tick 2, due → conjures one
    expect(s.hand.length).toBe(1);
    expect(s.hand[0]!.cardId).toBe('emberpouch'); // always the Pouch since the 2026-07-21 balance pass
  });

  it('Gildmaster (active Gildcrafter): completes a triple from 2 copies for 3 Gold; no pair is a no-op', () => {
    // Owner balance 2026-08-18: the every-4-turns Goldcrafter passive became an ACTIVE power (cost 3, 3×/game)
    // that grants a 3rd copy of a minion you hold exactly 2 non-golden copies of, which triples into a golden.
    const two = (uid: string): BoardCard =>
      ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    let s: RunState = {
      ...createRun(1, 'gildmaster'), phase: 'recruit', embers: 5, heroReady: true,
      board: [two('a'), two('b')], hand: [],
    };
    s = reduce(s, { type: 'heroPower' });
    const alleys = [...s.board, ...s.hand].filter((c) => c.cardId === 'alley');
    expect(alleys.length, 'the three copies merged into one').toBe(1);
    expect(alleys[0]!.golden, 'the completed triple is golden').toBe(true);
    expect(s.heroPowerUses, 'a whole-game charge was spent').toBe(1);
    expect(s.embers, '3 Gold spent').toBe(2);

    // No pair on the board → activation is a no-op: no charge, no Gold spent.
    let n: RunState = {
      ...createRun(1, 'gildmaster'), phase: 'recruit', embers: 5, heroReady: true,
      board: [two('a')], hand: [],
    };
    n = reduce(n, { type: 'heroPower' });
    expect(n.heroPowerUses ?? 0, 'no pair → no charge spent').toBe(0);
    expect(n.embers, 'no pair → no Gold spent').toBe(5);
  });

  it('Apples: SPELL Choose One — buff this shop +2/+4 OR give 2 random friendly minions +1/+1', () => {
    // Option 0 — buff the current tavern offers. Playing a Choose-One spell pauses (spell stays in hand).
    let s: RunState = {
      ...createRun(1), embers: 5,
      hand: [{ uid: 'ap', cardId: 'apples', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 'o1', cardId: 'alley' }, { uid: 'o2', cardId: 'pack' }],
    };
    s = reduce(s, { type: 'play', uid: 'ap' });
    expect(s.chooseOne).toMatchObject({ cardId: 'apples', spell: true });
    expect(s.hand.some((c) => c.uid === 'ap')).toBe(true); // not consumed yet
    s = reduce(s, { type: 'chooseOne', index: 0 });
    expect(s.chooseOne).toBeUndefined();
    expect(s.hand.some((c) => c.uid === 'ap')).toBe(false); // cast + consumed
    expect([s.shop[0]!.atk, s.shop[0]!.hp]).toEqual([2, 4]); // this shop's offers buffed

    // Option 1 (owner change 2026-08-28, replacing the old "bank +2/+4 for the next shop") — +1/+1 onto 2
    // DISTINCT random friendly bodies. Three on board, so exactly two of them move and the shop is untouched.
    let g: RunState = {
      ...createRun(1), embers: 5,
      hand: [{ uid: 'ap', cardId: 'apples', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 'o1', cardId: 'alley' }],
      // THREE DISTINCT cardIds: three copies of one minion would TRIPLE the moment the play resolves, and
      // the board this asserts on would be gone before the branch ever ran.
      board: [
        { uid: 'm1', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'm2', cardId: 'alley', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'm3', cardId: 'pack', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
      ],
    };
    g = reduce(g, { type: 'play', uid: 'ap' });
    g = reduce(g, { type: 'chooseOne', index: 1 });
    const buffed = g.board.filter((c) => c.attack === 2 && c.health === 2);
    expect(buffed, 'two DISTINCT bodies, never two rolls onto one').toHaveLength(2);
    expect(g.board.filter((c) => c.attack === 1 && c.health === 1)).toHaveLength(1);
    expect(g.nextShopBuff, 'the next-shop branch is gone').toBeUndefined();
    expect([g.shop[0]!.atk ?? 0, g.shop[0]!.hp ?? 0]).toEqual([0, 0]); // the shop is untouched
  });

  it('Dragon Battlecries bake into stats when played', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [],
      board: [{ uid: 'w', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: ['SC'], golden: false }],
      shop: [{ uid: 'x', cardId: 'cleric' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    expect(s.board.find((c) => c.cardId === 'frontdrake')?.attack).toBe(5); // 2 + 3
    const cleric = s.board.find((c) => c.cardId === 'cleric');
    expect(cleric?.attack).toBe(2); // unchanged — the Battlecry buffs your OTHER Dragons
    expect(cleric?.health).toBe(2);
  });

  it("Ritualist's End of Turn buffs all Fodder — existing copies and the run-level card buff", () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'recruit',
      embers: 0,
      shop: [],
      board: [
        { uid: 'r', cardId: 'ritualist', tribe: 'demon', attack: 2, health: 5, keywords: [], golden: false },
        { uid: 'f1', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false },
      ],
      hand: [{ uid: 'f2', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false }],
    };
    s = reduce(s, { type: 'faceOmen' }); // End of Turn fires Ritualist before combat
    expect(s.cardBuffs.fred).toEqual({ attack: 1, health: 1 }); // first trigger → +1/+1 persists for the run
    const f1 = s.board.find((c) => c.uid === 'f1');
    expect([f1?.attack, f1?.health]).toEqual([2, 2]); // Fodder on the board buffed now (1/1 + 1/1)
    const f2 = s.hand.find((c) => c.uid === 'f2');
    expect([f2?.attack, f2?.health]).toEqual([2, 2]); // Fodder in the hand too
  });

  it('Fodder found after a Ritualist proc carries the run buff — bought from the tavern', () => {
    let s: RunState = { ...createRun(1), embers: 3, shop: [{ uid: 'sf', cardId: 'fred' }], hand: [], board: [], cardBuffs: { fred: { attack: 2, health: 2 } } };
    s = reduce(s, { type: 'buy', uid: 'sf' });
    const bought = s.hand.find((c) => c.cardId === 'fred');
    expect([bought?.attack, bought?.health]).toEqual([3, 3]); // base 1/1 + the +2/+2 run buff
  });

  it('a Demon consuming buffed Fodder gains the buffed stats', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [{ uid: 'd', cardId: 'maw', tribe: 'demon', attack: 2, health: 2, keywords: ['CN'], golden: false }],
      cardBuffs: { fred: { attack: 2, health: 2 } },
      pendingTavern: ['fred'],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' }); // advance → next tavern injects Fred → the Demon eats it
    const eater = s.board.find((c) => c.cardId === 'maw');
    // The Demon eats a (1+2)/(1+2) Fred → +3/+3 → 5/5
    expect([eater?.attack, eater?.health]).toEqual([5, 5]);
    // the consume record carries the Fodder's *buffed* stats (3/3) so the eat animation shows them
    expect(s.fodderEaten?.[0]).toMatchObject({ fodderId: 'fred', attack: 3, health: 3 });
  });

  it('Korok — every 4 cards bought, buffs Fodder +1/+1 and queues a Fodder (no longer touches Imps)', () => {
    // Drive applyCardsBought directly: the reducer's buy path would refresh the tavern (draining
    // pendingTavern into the shop, where the on-board Korok eats it), hiding the queued Fodder.
    const s: RunState = {
      ...createRun(1),
      pendingTavern: [],
      board: [{ uid: 'ac', cardId: 'acid', tribe: 'demon', attack: 8, health: 8, keywords: [], golden: false }],
    };
    applyCardsBought(s, 3); // 3 cards — under the 4-card threshold
    expect(s.cardBuffs?.fred ?? { attack: 0, health: 0 }).toEqual({ attack: 0, health: 0 }); // not yet
    applyCardsBought(s, 1); // crosses 4 → Korok procs once
    expect(s.cardBuffs?.fred).toEqual({ attack: 1, health: 1 }); // Fodder enchant run-wide
    expect(s.pendingTavern).toEqual(['fred']); // a Fodder queued into the next tavern
    expect(s.impBuff ?? { attack: 0, health: 0 }).toEqual({ attack: 0, health: 0 }); // Imps NOT affected
  });

  it('Korok fires from a real `buy` action through the reducer (the buy-count meter is wired)', () => {
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', embers: 50, pendingTavern: [],
      board: [{ uid: 'ac', cardId: 'acid', tribe: 'demon', attack: 8, health: 8, keywords: [], golden: false }],
      shop: [{ uid: 'b1', cardId: 'pack' }, { uid: 'b2', cardId: 'pack' }, { uid: 'b3', cardId: 'pack' }, { uid: 'b4', cardId: 'pack' }],
    };
    for (const uid of ['b1', 'b2', 'b3']) s = reduce(s, { type: 'buy', uid });
    expect(s.cardBuffs?.fred ?? { attack: 0, health: 0 }).toEqual({ attack: 0, health: 0 }); // 3 buys — not yet
    s = reduce(s, { type: 'buy', uid: 'b4' }); // 4th buy → procs
    expect(s.cardBuffs?.fred).toEqual({ attack: 1, health: 1 });
  });

  it('Imp Overseer Battlecry gives your Imps +2/+1 run-wide (board Imps + the impBuff carry for future ones)', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'recruit',
      board: [{ uid: 'i1', cardId: 'impscrap', tribe: 'demon', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'o', cardId: 'impoverseer', tribe: 'demon', attack: 3, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'o' });
    const imp = s.board.find((c) => c.uid === 'i1')!;
    expect([imp.attack, imp.health]).toEqual([3, 2]); // 1/1 Imp + 2/1 (2026-08-18: imp buff is now +2/+1)
    expect(s.impBuff).toEqual({ attack: 2, health: 1 }); // run-wide, so Imps made later inherit it
  });

  it('Rope Wrangler — End of Turn casts Lasso, stealing a tavern minion into hand', () => {
    const s: RunState = {
      ...createRun(1),
      board: [{ uid: 'w', cardId: 'ropewrangler', tribe: 'neutral', attack: 5, health: 6, keywords: [], golden: false }],
      hand: [],
      shop: [{ uid: 's1', cardId: 'sandbag' }],
    };
    applyEndOfTurn(s);
    expect(s.hand.some((c) => c.cardId === 'sandbag')).toBe(true); // Lasso stole it into hand
    expect(s.shop.length).toBe(0); // …and it left the tavern
  });

  it('Crypt Scribe — End of Turn conjures 2 random spells to hand', () => {
    const s: RunState = {
      ...createRun(1),
      board: [{ uid: 'c', cardId: 'cryptscribe', tribe: 'undead', attack: 5, health: 5, keywords: [], golden: false }],
      hand: [],
    };
    applyEndOfTurn(s);
    expect(s.hand.length).toBe(2);
    expect(s.hand.every((c) => CARD_INDEX[c.cardId]?.spell)).toBe(true); // both are spells
  });

  it('a frozen tavern tops up empty slots + a missing spell after combat', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      frozen: true,
      shop: [{ uid: 'keep', cardId: 'alley' }], // one frozen offer; the rest were bought away
      spell: null, // …and the spell was bought
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.phase).toBe('recruit');
    expect(s.shop.length).toBe(3); // tier 1 → 3 slots, topped up from the 1 frozen offer
    expect(s.shop[0]!.uid).toBe('keep'); // the frozen offer is preserved, still first
    expect(s.spell).not.toBeNull(); // the missing spell is filled in
    expect(s.frozen).toBe(false); // freeze is consumed for the new turn
  });

  it('a frozen tavern still delivers Soulfeeder-queued Fodder (not stranded)', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      frozen: true,
      board: [{ uid: 'sf', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }],
      pendingTavern: ['fred'], // queued by Soulfeeder's Battlecry last turn
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.board.find((c) => c.cardId === 'feed')!.attack).toBe(3); // the demon ate the queued Fred (+1/+1)
    expect(s.pendingTavern).toEqual([]); // queue cleared — not stranded by the freeze
  });

  it('triples are checked at shop-start — a combat hand-grant that completes a triple combines without a buy/play', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [
        { uid: 'c1', cardId: 'cleric', tribe: 'dragon', attack: 3, health: 3, keywords: [], golden: false },
        { uid: 'c2', cardId: 'cleric', tribe: 'dragon', attack: 3, health: 3, keywords: [], golden: false },
      ],
      hand: [],
      // The Deathrattle-granted 3rd copy lands in the hand at settle — completing a triple the player never
      // had a buy/play to trigger. The shop-start check must combine it as the new wave opens.
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerHandGrants: ['cleric'] },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.phase).toBe('recruit');
    const clerics = [...s.board, ...s.hand].filter((c) => c.cardId === 'cleric');
    expect(clerics.length).toBe(1); // all 3 combined
    expect(clerics[0]!.golden).toBe(true); // …into one golden
  });

  it("Bane's Fodder enchant from combat persists — settleCombat applies it run-wide", () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [{ uid: 'f', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false }],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerFodderBuffGain: { attack: 2, health: 2 } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.cardBuffs?.fred).toEqual({ attack: 2, health: 2 }); // run-wide enchant → future Fodder inherit it
    const fred = s.board.find((c) => c.uid === 'f')!;
    expect([fred.attack, fred.health]).toEqual([1 + 2, 1 + 2]); // the Fodder already on board got it too
  });

  it('tripling Tara keeps the HIGHEST ascend progress (lowest "to go"), not a reset', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 't1', cardId: 'tara', tribe: 'dragon', attack: 3, health: 3, keywords: ['EG'], golden: false, ascendProgress: 12 },
        { uid: 't2', cardId: 'tara', tribe: 'dragon', attack: 3, health: 3, keywords: ['EG'], golden: false, ascendProgress: 5 },
      ],
      hand: [{ uid: 't3', cardId: 'tara', tribe: 'dragon', attack: 3, health: 3, keywords: ['EG'], golden: false, ascendProgress: 8 }],
    };
    s = reduce(s, { type: 'play', uid: 't3' }); // 3rd Tara → triple
    const golden = [...s.board, ...s.hand].find((c) => c.cardId === 'tara' && c.golden);
    expect(golden).toBeDefined();
    expect(golden!.ascendProgress).toBe(12); // max of {12, 5, 8} — the copy closest to ascending
  });

  it('Tara carries its prior ascend progress into combat (so the live tracker shows the total, not just this fight)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 't', cardId: 'tara', tribe: 'dragon', attack: 9, health: 9, keywords: ['EG'], golden: false, ascendProgress: 10 }],
    };
    s = reduce(s, { type: 'faceOmen' });
    const tara = s.lastCombat?.initial.player.find((m) => m.cardId === 'tara');
    expect(tara?.ascendProgress).toBe(10); // seeded from the run board, not reset to 0 each combat
  });

  it('a combat card grant (Sporebat / Ryme→Sea Urchin) lands the actual carried card at settle, with run buffs', () => {
    let s: RunState = {
      ...createRun(1), tier: 3, undeadBuyAtk: 2,
      cardBuffs: { cleric: { attack: 1, health: 1 } },
      phase: 'combat', hand: [],
      // Combat already picked these specific cards (a toHand event animated them in); settle just adds them.
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerHandGrants: ['cleric', 'karthus'] },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const cleric = s.hand.find((c) => c.cardId === 'cleric')!;
    const karthus = s.hand.find((c) => c.cardId === 'karthus')!;
    expect(cleric).toBeDefined();
    expect([cleric.attack, cleric.health]).toEqual([CARD_INDEX.cleric!.attack + 1, CARD_INDEX.cleric!.health + 1]); // run-wide cardBuff
    expect(karthus.attack).toBe(CARD_INDEX.karthus!.attack + 2); // Undead bond (undeadBuyAtk) baked in
  });

  it('Ryme-deferred SHOP-ONLY Shouts replay through their recruit factory at settle; live Shouts never do (R-REALTIME-03)', () => {
    let s: RunState = {
      ...createRun(1), phase: 'combat', hand: [],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] },
        // One genuine Shop-only deferral (Market Tormentor enchants the right-most Shop slot) — plus stale Nimbus /
        // Soulfeeder / Hoarder entries an older combat could have recorded. Those ids resolve LIVE via carry-back
        // channels now, so the settle replay must SKIP them (the carry-back is the single source of truth, never
        // doubled): Nimbus's charge arrives ONCE, through playerShoutCarry.
        playerDeferredBattlecries: [{ cardId: 'dm_tormentor', golden: false }, { cardId: 'nimbus', golden: false }, { cardId: 'feed', golden: true }, { cardId: 'hoarder', golden: false }],
        playerShoutCarry: { nextSpellExtraCasts: 1 } },
    };
    const goldBefore = s.bonusEmbersNextTurn ?? 0;
    s = reduce(s, { type: 'settleCombat' }); // settle WITHOUT advancing, so nothing else mutates the run yet
    // The Tormentor deferral replayed through its recruit factory: the slot accumulator grew once.
    expect(s.rightmostSlotBuff).toEqual({ attack: 8, health: 8 }); // Market Tormentor +8/+8 since the owner balance 2026-10-10
    // Nimbus: exactly the carried charge, never a second one from a replay.
    expect(s.nextSpellExtraCasts).toBe(1);
    // The stale live-id entries applied NOTHING at settle.
    expect(s.fodderSchedule ?? []).toEqual([]);
    expect((s.bonusEmbersNextTurn ?? 0) - goldBefore).toBe(0);
  });

  it('Soulfeeder feeds Fodder to the next shop (not every round after) — a Demon eats one per refresh', () => {
    let s: RunState = {
      ...createRun(1),
      resolve: 999, maxResolve: 999,
      embers: 0, shop: [],
      hand: [{ uid: 'sf', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }],
      board: [],
    };
    s = reduce(s, { type: 'play', uid: 'sf' });
    const atk = () => s.board.find((c) => c.cardId === 'feed')!.attack;
    expect(atk()).toBe(2);
    const seen: number[] = [];
    for (let r = 0; r < 4; r++) {
      s = reduce(s, { type: 'faceOmen' });
      s = reduce(s, { type: 'resolveCombat' });
      seen.push(atk());
    }
    // ate a Fred on refresh 1 (2 → 3), then no more — the schedule covers exactly 1 shop.
    expect(seen).toEqual([3, 3, 3, 3]);
    expect(s.pendingTavern).toEqual([]);
    expect(s.fodderSchedule).toBeUndefined();
  });

  it('Buddy Buddy adds a random Tier 1 minion to your hand (golden adds two)', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      shop: [],
      board: [],
      hand: [{ uid: 'b', cardId: 'buddy', tribe: 'neutral', attack: 3, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'b' });
    expect(s.board.find((c) => c.cardId === 'buddy')).toBeDefined();
    const gained = s.hand;
    expect(gained.length).toBe(1); // one random T1 minion granted to hand
    expect(CARD_INDEX[gained[0]!.cardId]?.tier).toBe(1);

    // golden Buddy Buddy grants two
    let g: RunState = {
      ...createRun(1),
      embers: 0,
      shop: [],
      board: [],
      hand: [{ uid: 'bg', cardId: 'buddy', tribe: 'neutral', attack: 6, health: 8, keywords: [], golden: true }],
    };
    g = reduce(g, { type: 'play', uid: 'bg' });
    // two random T1 minions (the golden also grants its usual Discover spell, so ignore that one)
    expect(g.hand.filter((c) => c.cardId !== 'discoverspell').length).toBe(2);
  });

  it('Karwind buffs your Dragons whenever a Battlecry triggers', () => {
    // Play Hoard Cleric (Dragon Battlecry +3/+3 to dragons) with Karwind on board: the Cleric's
    // Battlecry buffs Karwind +3/+3, then the battlecry-triggered proc gives Dragons a flat +3/+3
    // (owner balance 2026-08-18: Karwind → Tier 5, proc dropped +4/+4 → +3/+3).
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      shop: [],
      board: [{ uid: 'k', cardId: 'karwind', tribe: 'dragon', attack: 2, health: 12, keywords: [], golden: false }],
      hand: [{ uid: 'c', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'c' });
    const k = s.board.find((c) => c.uid === 'k')!;
    // 2/12 + 3/3 (Cleric) + 4/4 (Karwind flat proc; RE-PIN owner batch 2026-10-10: +2/+2 → +4/+4) = 9/19
    expect([k.attack, k.health], 'Karwind flat +4/+4 proc').toEqual([9, 19]);
  });

  it('Karwind procs once per Battlecry fire — Drakko doubling triggers it twice', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      shop: [],
      board: [
        { uid: 'k', cardId: 'karwind', tribe: 'dragon', attack: 2, health: 12, keywords: [], golden: false },
        { uid: 'd', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
      ],
      hand: [{ uid: 'c', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'c' });
    const k = s.board.find((c) => c.uid === 'k')!;
    // Cleric Battlecry fires 2× (+6/+6) and Karwind procs 2×, each proc paying a flat +3/+3.
    // What this test PINS is the proc COUNT (two fires, not one), so assert the gain is 2 procs' worth.
    const gain = k.attack - 2 - 6; // strip the base and the Cleric's own +6
    expect(gain, 'two Karwind procs at flat +4 each (RE-PIN 2026-10-10)').toBe(8);
    expect(k.health - 12 - 6).toBe(gain); // symmetric grant
  });

  it('Money Bot raises max mana while on board; selling it removes the income', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [{ uid: 'mb', cardId: 'moneybot', tribe: 'mech', attack: 3, health: 3, keywords: ['M'], golden: false }],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    expect(boardManaBonus(s)).toBe(1);
    s = reduce(s, { type: 'resolveCombat' }); // advance a turn → start with base max + the bonus
    expect(s.embers).toBe(s.maxEmbers + 1);
  });

  it('gainMaxGold (Shop License) is a PERMANENT +max Gold above the cap', () => {
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'combat', maxEmbers: CONFIG.embersCap, maxGoldBonus: 2, board: [],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' }); // next turn's Gold = capped max + the permanent bonus…
    expect(s.embers).toBe(CONFIG.embersCap + 2); // …NOT clamped back to the cap (the bug was it got absorbed)
  });

  it('Money Bot magnetized into a Mech passes on its mana; selling the host removes it (survives a triple)', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [{ uid: 'mb', cardId: 'moneybot', tribe: 'mech', attack: 3, health: 3, keywords: ['M'], golden: false }],
      board: [{ uid: 'd', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'mb', toIndex: 0 }); // magnetize onto the Spare Part Drone
    expect(s.board.length).toBe(1); // merged, not a new slot
    expect(s.board[0]!.manaBonus).toBe(1); // the host absorbed Money Bot's income
    expect(boardManaBonus(s)).toBe(1);
    s = reduce(s, { type: 'sell', uid: 'd' }); // sell the host
    expect(boardManaBonus(s)).toBe(0); // income gone with it
  });

  it('Better Bot magnetizes its Rally onto a Mech, and it stacks (+5 each)', () => {
    let s: RunState = {
      ...createRun(1),
      hand: [
        { uid: 'bb1', cardId: 'betterbot', tribe: 'mech', attack: 6, health: 4, keywords: ['M', 'RL'], golden: false },
        { uid: 'bb2', cardId: 'betterbot', tribe: 'mech', attack: 6, health: 4, keywords: ['M', 'RL'], golden: false },
      ],
      board: [{ uid: 'd', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'bb1', toIndex: 0 }); // weld onto the Drone
    expect(s.board.length).toBe(1); // merged, not a new slot
    expect(s.board[0]!.rallyMechAtk).toBe(5); // host now grants +5 to other Mechs on attack
    s = reduce(s, { type: 'play', uid: 'bb2', toIndex: 0 }); // weld a 2nd Better Bot → stacks
    expect(s.board[0]!.rallyMechAtk).toBe(10); // +5 each → +10
  });

  it("Perfect Core's welded Rally grants a spell in combat (rallySpellWeld survives board→combat) (owner 2026-07-10)", () => {
    // Weld Perfect Core onto a big host; it must actually grant a spell when it attacks in combat — the combat
    // board prep used to drop `rallySpellWeld`, so the welded Rally silently did nothing.
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit',
      board: [{ uid: 'h', cardId: 'drone', tribe: 'mech', attack: 40, health: 40, keywords: [], golden: false }],
      hand: [{ uid: 'pc', cardId: 'perfectcore', tribe: 'neutral', attack: 10, health: 10, keywords: ['DS', 'RL', 'M'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'pc', toIndex: 0 }); // weld onto the host
    expect(s.board[0]!.rallySpellWeld).toBe(1);
    const handBefore = s.hand.length;
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    const granted = s.hand.slice(handBefore);
    expect(granted.length).toBeGreaterThan(0); // the Rally added a card…
    expect(granted.every((c) => CARD_INDEX[c.cardId]?.spell)).toBe(true); // …and it's a spell
  });

  it("tripling a welded host keeps Perfect Core's Rally (rallySpellWeld carries through the combine)", () => {
    const w = (uid: string): BoardCard => ({ uid, cardId: 'drone', tribe: 'mech', attack: 2, health: 2, keywords: ['RL'], golden: false, rallySpellWeld: 1 });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [w('a'), w('b')], hand: [w('c')] };
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 2 }); // 3rd copy → combine into a golden
    const golden = s.hand.find((x) => x.golden) ?? s.board.find((x) => x.golden);
    expect(golden?.rallySpellWeld).toBe(3); // summed across the three copies, not dropped
  });

  it('Speedy is Magnetic — it welds its keyword onto a host Mech', () => {
    // Speedy welds Windfury.
    let sp: RunState = {
      ...createRun(1),
      hand: [{ uid: 'mag', cardId: 'speedy', tribe: 'mech', attack: 4, health: 4, keywords: ['W', 'M'], golden: false }],
      board: [{ uid: 'd', cardId: 'drone', tribe: 'mech', attack: 4, health: 4, keywords: [], golden: false }],
    };
    sp = reduce(sp, { type: 'play', uid: 'mag', toIndex: 0 });
    expect(sp.board[0]!.keywords).toContain('W');
  });

  it('welding a keyword never leaks onto a minion that SHARES its keywords array (Bounty Bot Ward bug)', () => {
    // Two same-cardId minions whose `keywords` array is aliased (as a shared-reference copy path would produce).
    const shared: Keyword[] = ['SL'];
    const a: BoardCard = { uid: 'a', cardId: 'bountybot', tribe: 'mech', attack: 7, health: 3, keywords: shared, golden: false };
    const b: BoardCard = { uid: 'b', cardId: 'bountybot', tribe: 'mech', attack: 7, health: 3, keywords: shared, golden: false };
    const s: RunState = { ...createRun(1), board: [a, b] };
    weldMagnetic(s, a, { source: 'Perfect Core', attack: 0, health: 0, keywords: ['DS'], mana: 0 }); // Ward welds onto A only
    expect(a.keywords).toContain('DS');
    expect(b.keywords).not.toContain('DS'); // the alias must NOT gain the Ward
  });

  it('Combinator magnetizes a random Magnetic Mech onto 2 friendly Mechs at end of turn (golden: 4)', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'recruit',
      embers: 0,
      shop: [],
      board: [
        { uid: 'cmb', cardId: 'combinator', tribe: 'mech', attack: 6, health: 7, keywords: [], golden: false },
        { uid: 'd1', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        { uid: 'd2', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
      ],
    };
    s = reduce(s, { type: 'faceOmen' }); // End of Turn fires Combinator before combat
    const d1 = s.board.find((c) => c.uid === 'd1')!;
    const d2 = s.board.find((c) => c.uid === 'd2')!;
    const cmb = s.board.find((c) => c.uid === 'cmb')!;
    const welded = [d1, d2].filter((m) => m.attack > 2);
    expect(welded.length).toBe(2); // non-golden now welds TWO Mechs (golden would weld four)
    // The host (2/1) gained a random Magnetic Mech's body: Cling (2/2), Money Bot (3/3),
    // Speedy (4/4), Harry Botter (1/5) or Better Bot (6/4).
    const profiles = [[2 + 2, 1 + 2], [2 + 3, 1 + 3], [2 + 4, 1 + 4], [2 + 1, 1 + 5], [2 + 6, 1 + 4]];
    for (const w of welded) expect(profiles).toContainEqual([w.attack, w.health]);
    expect([cmb.attack, cmb.health]).toEqual([6, 7]); // self is not a target
  });

  it('a golden Combinator welds onto 2 RANDOM Mechs — the pair varies by seed, not the highest-Attack', () => {
    const everBuffed = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      let s: RunState = {
        ...createRun(seed),
        phase: 'recruit',
        embers: 0,
        shop: [],
        board: [
          { uid: 'cmb', cardId: 'combinator', tribe: 'mech', attack: 6, health: 7, keywords: [], golden: true },
          { uid: 'm1', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false },
          { uid: 'm2', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false },
          { uid: 'm3', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false },
          { uid: 'm4', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false },
        ],
      };
      s = reduce(s, { type: 'faceOmen' });
      const buffed = s.board.filter((c) => c.uid.startsWith('m') && c.attack > 2).map((c) => c.uid);
      expect(buffed.length).toBe(4); // exactly `targets` (2) x golden (2) = 4 Mechs welded each run
      buffed.forEach((u) => everBuffed.add(u));
    }
    // Over 24 seeds the chosen pair shifts around — the old highest-Attack logic would always pick m1/m2.
    expect(everBuffed.size).toBeGreaterThan(2);
  });

  it('Chronos triggers End-of-Turn effects an extra time', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'recruit',
      embers: 0,
      shop: [],
      board: [
        { uid: 'r', cardId: 'ritualist', tribe: 'demon', attack: 2, health: 5, keywords: [], golden: false },
        { uid: 'ch', cardId: 'chronos', tribe: 'neutral', attack: 1, health: 6, keywords: [], golden: false },
        { uid: 'f', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false },
      ],
    };
    s = reduce(s, { type: 'faceOmen' }); // End of Turn fires Ritualist twice (Chronos +1); it escalates each fire
    expect(s.cardBuffs.fred).toEqual({ attack: 3, health: 3 }); // escalating: +1 then +2 = +3/+3 this turn
    const f = s.board.find((c) => c.uid === 'f')!;
    expect([f.attack, f.health]).toEqual([4, 4]); // the on-board Fred: 1/1 + 3/3
  });

  it('Magnetic merges a Cling Drone onto a friendly Mech (no new slot)', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [],
      board: [{ uid: 'd', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false }],
      shop: [{ uid: 'x', cardId: 'cling' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid, toIndex: 0 }); // drop onto the Mech
    expect(s.board.length).toBe(1); // merged, not added
    expect(s.hand.length).toBe(0);
    const drone = s.board[0]!;
    expect(drone.attack).toBe(4); // 2 + 2
    expect(drone.health).toBe(3); // 1 + 2
    expect(drone.keywords).toContain('DS');
    expect(drone.keywords).not.toContain('M'); // the Attachment keyword does NOT transfer to the host (owner ruling 2026-07-09)
  });

  it('a Mech Magnetic can weld onto a Chaos Attachment host (the all-type body counts as a Mech)', () => {
    // Regression: a Chaos Attachment's printed tribe is 'neutral' (+ universalTribe), so the old tribe-match
    // missed it and a normal Mech magnetic couldn't weld onto it. The host being all-type must accept any magnetic.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'host', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M', 'R'], golden: false }],
      hand: [{ uid: 'cl', cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'cl', toIndex: 0 }); // weld the Mech magnetic onto the all-type host
    expect(s.board.length).toBe(1); // merged, no new slot
    expect(s.hand.length).toBe(0);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([3, 3]); // 1/1 host + Cling 2/2
  });

  it('magnetizing fires summon-buffs first: Mama Bear buffs the Chaos Attachment, then it welds onto the host', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'mb', cardId: 'mamabear', tribe: 'beast', attack: 5, health: 5, keywords: [], golden: false },
        { uid: 'host', cardId: 'gnash', tribe: 'beast', attack: 5, health: 5, keywords: [], golden: false },
      ],
      hand: [{ uid: 'sym', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sym', toIndex: 1 }); // weld onto the Gnasher host (universalTribe → any non-neutral)
    expect(s.board.length).toBe(2); // merged, no new slot
    const host = s.board.find((c) => c.uid === 'host')!;
    // Attachment 1/1 + Den Mother (recruit +2/+2, universalTribe counts as a Beast) = 3/3, welded onto the 5/5 host → 8/8.
    expect([host.attack, host.health]).toEqual([8, 8]);
  });

  it('Chaos Attachment is Magnetic Reborn — welding it grants the host Reborn', () => {
    expect(CARD_INDEX.symbioticattachment!.keywords).toContain('R'); // the token itself carries Reborn
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'host', cardId: 'gnash', tribe: 'beast', attack: 5, health: 5, keywords: [], golden: false }],
      // The real token (from the Chaos hero power) carries M + R.
      hand: [{ uid: 'sym', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M', 'R'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sym', toIndex: 0 }); // weld onto the host
    const host = s.board.find((c) => c.uid === 'host')!;
    expect(host.keywords).toContain('R'); // Reborn rides along on the weld
    expect(host.keywords).not.toContain('M'); // …but the Attachment keyword does NOT (owner ruling 2026-07-09)
    expect([host.attack, host.health]).toEqual([6, 6]); // 5/5 host + the Attachment's 1/1
  });

  it('a welded host inherits the run-wide Attachment aura but does NOT gain the M keyword (owner ruling 2026-07-09)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      magneticBuyAtk: 2, magneticBuyHp: 3, // Scrap Herald's run-wide Attachment aura is active
      board: [{ uid: 'host', cardId: 'drone', tribe: 'mech', attack: 5, health: 5, keywords: [], golden: false }],
      hand: [{ uid: 'cl', cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'cl', toIndex: 0 }); // weld the Magnetic onto the host
    const host = s.board.find((c) => c.uid === 'host')!;
    expect(host.keywords).not.toContain('M'); // the host does NOT become an Attachment itself
    // …but STILL inherits the aura (decoupled from the keyword): 5/5 host + Cling 2/2 (weld) + aura +2/+3 = 9/10.
    expect([host.attack, host.health]).toEqual([9, 10]);
  });

  it('a combat hand-grant carries the run-wide Attachment aura, and conjuredStats is what settles it (Chorus Engine, 2026-07-19)', () => {
    // Chorus Engine grants Attachments to hand mid-combat. The reducer settled them WITH the aura while
    // the replay previewed them without it, so the card visibly jumped at the end of combat. Both sides now
    // go through `conjuredStats` — this pins the value that must appear in BOTH.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], hand: [], phase: 'combat',
      magneticBuyAtk: 2, magneticBuyHp: 3, // Scrap Herald's run-wide Attachment aura is active
      cardBuffs: { cling: { attack: 1, health: 1 } }, // …plus a per-card enchant, to prove both stack
      lastCombat: {
        events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
        initial: { player: [], enemy: [] }, playerHandGrants: ['cling'],
      },
    };
    // base 2/2 + enchant 1/1 + aura 2/3 = 5/6. The UI preview calls this exact function.
    expect(conjuredStats(s, CARD_INDEX.cling!)).toEqual({ attack: 5, health: 6 });

    // …and settling the real grant produces exactly that card — preview and settle can't drift.
    s = reduce(s, { type: 'resolveCombat' });
    const granted = s.hand.find((c) => c.cardId === 'cling');
    expect(granted).toBeDefined();
    expect([granted!.attack, granted!.health]).toEqual([5, 6]);
  });

  it('Ancient Runes ("spells cast twice") now doubles a Discover-spell too (bug fix 2026-07-09)', () => {
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 0, shop: [],
      spellDoubleAlways: true, // Ancient Runes reward is active
      board: [{ uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'tp', cardId: 'tribeportal', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'tp' });
    expect(s.discover).toBeDefined(); // first Discover opens…
    expect(s.discoverQueue?.length ?? 0).toBe(1); // …and the 2nd is queued (Ancient Runes doubled the cast)
  });

  it('Nimbus doubles a Discover-spell: Tribe Portal under a Nimbus charge opens two Discovers', () => {
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 0, shop: [],
      nextSpellExtraCasts: 1, // a Nimbus charge is active (+1 cast)
      board: [{ uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }], // gives Tribe Portal a dominant type
      hand: [{ uid: 'tp', cardId: 'tribeportal', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'tp' });
    expect(s.discover).toBeDefined(); // first Discover opens
    expect(s.discoverQueue?.length ?? 0).toBe(1); // the 2nd is queued (Nimbus doubled the cast)
    expect(s.nextSpellExtraCasts).toBeUndefined(); // charge spent
  });

  it('Nimbus charge PERSISTS through combat — survives faceOmen + resolveCombat, spent only on the next hand spell', () => {
    let s: RunState = {
      ...createRun(1), resolve: 100, maxResolve: 100,
      nextSpellExtraCasts: 1, // armed by Nimbus this turn; NO spell cast yet
      board: [{ uid: 'w', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.nextSpellExtraCasts).toBe(1); // +1 extra cast (was a x2 multiplier) // still armed after a full combat — the per-turn resets never touch it
    const before = s.board.find((c) => c.uid === 'w')!.attack;
    s = reduce(s, { type: 'play', uid: 'g' }); // cast Growth from hand next turn
    expect(s.nextSpellExtraCasts).toBeUndefined(); // NOW the charge is spent
    expect(s.board.find((c) => c.uid === 'w')!.attack).toBe(before + 2); // doubled: Growth +1 Attack × 2 casts
  });

  it('Heckbinder (Demon/Mech) magnetizes onto a Demon or a Mech, but not other tribes', () => {
    const heck = (): BoardCard => ({ uid: 'h', cardId: 'heckbinder', tribe: 'demon', attack: 3, health: 3, keywords: ['M'], golden: false });
    // onto a Demon → merges (+3/+3)
    let d: RunState = { ...createRun(1), embers: 0, shop: [], hand: [heck()], board: [{ uid: 't', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }] };
    d = reduce(d, { type: 'play', uid: 'h', toIndex: 0 });
    expect(d.board.length).toBe(1);
    expect([d.board[0]!.attack, d.board[0]!.health]).toEqual([5, 5]);
    // onto a Mech → merges
    let m: RunState = { ...createRun(1), embers: 0, shop: [], hand: [heck()], board: [{ uid: 't', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false }] };
    m = reduce(m, { type: 'play', uid: 'h', toIndex: 0 });
    expect(m.board.length).toBe(1);
    expect([m.board[0]!.attack, m.board[0]!.health]).toEqual([5, 4]);
    // onto a Beast → no merge; plays as its own 3/3 body
    let b: RunState = { ...createRun(1), embers: 0, shop: [], hand: [heck()], board: [{ uid: 't', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }] };
    b = reduce(b, { type: 'play', uid: 'h', toIndex: 0 });
    expect(b.board.length).toBe(2);
  });

  it('a Mech-magnetic card (Cling Drone) can magnetize ONTO Heckbinder — it counts as a Mech', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      hand: [{ uid: 'c', cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false }],
      board: [{ uid: 'h', cardId: 'heckbinder', tribe: 'demon', attack: 3, health: 3, keywords: ['M'], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 });
    expect(s.board.length).toBe(1); // merged onto Heckbinder (a Demon/Mech)
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([5, 5]); // 3/3 + 2/2
  });

  it('magnetizing a GOLDEN Magnetic still grants the triple Discover', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      hand: [{ uid: 'c', cardId: 'cling', tribe: 'mech', attack: 4, health: 4, keywords: ['M'], golden: true }],
      board: [{ uid: 'd', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 });
    expect(s.board.length).toBe(1); // merged, no board slot taken
    expect(s.hand.some((h) => h.cardId === 'discoverspell')).toBe(true); // golden "play" still grants the Discover
  });

  it('a Magnetic minion dropped off a Mech plays as a normal body', () => {
    let s: RunState = { ...createRun(1), embers: 3, hand: [], board: [], shop: [{ uid: 'x', cardId: 'cling' }] };
    s = reduce(s, { type: 'buy', uid: 'x' });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid }); // no target → normal play
    expect(s.board.length).toBe(1);
    expect(s.board[0]!.cardId).toBe('cling');
  });

  it('Magnetic does not merge onto a non-Mech', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [],
      board: [{ uid: 'g', cardId: 'gnash', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false }],
      shop: [{ uid: 'x', cardId: 'cling' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid, toIndex: 0 });
    expect(s.board.length).toBe(2); // placed as its own minion
    expect(s.board.some((c) => c.cardId === 'cling')).toBe(true);
  });

  it('Fred (Fodder) is not in the buyable shop pool', () => {
    expect(BUYABLE_CARDS.some((c) => c.id === 'fred')).toBe(false);
  });

  it('Soulfeeder Shout schedules Fodder for the next shop', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      hand: [],
      board: [],
      shop: [{ uid: 'x', cardId: 'feed' }],
      pendingTavern: [],
    };
    s = reduce(s, { type: 'buy', uid: 'x' });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid }); // Soulfeeder Shout
    expect(s.fodderSchedule).toEqual([1]); // 1 Fodder to the next shop (not placed now)
    expect(s.pendingTavern ?? []).toEqual([]); // nothing in the immediate queue yet
    expect(s.board.some((c) => c.cardId === 'fred')).toBe(false);
  });

  it('a Demon devours Fodder entering the tavern', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 3,
      board: [{ uid: 'd', cardId: 'maw', tribe: 'demon', attack: 2, health: 2, keywords: ['CN'], golden: false }],
      pendingTavern: ['fred'],
    };
    s = reduce(s, { type: 'roll' }); // tavern refresh injects the Fodder, then the Demon eats it
    expect(s.shop.some((o) => o.cardId === 'fred')).toBe(false); // eaten, not left in the tavern
    const eater = s.board.find((c) => c.cardId === 'maw');
    expect([eater?.attack, eater?.health]).toEqual([3, 3]); // 2/2 + 1×(1/1)
  });


  it('Maw of the Pit queues a Fodder into the next tavern at End of Turn', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'maw', tribe: 'demon', attack: 4, health: 5, keywords: ['T'], golden: false }],
      pendingTavern: [],
    };
    s = reduce(s, { type: 'faceOmen' }); // End of Turn fires → Maw queues a Fodder for the next tavern
    expect(s.pendingTavern).toContain('fred');
  });

  it('a golden Maw of the Pit queues two Fodder at End of Turn', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'maw', tribe: 'demon', attack: 8, health: 10, keywords: ['T'], golden: true }],
      pendingTavern: [],
    };
    s = reduce(s, { type: 'faceOmen' });
    expect((s.pendingTavern ?? []).filter((c) => c === 'fred')).toHaveLength(2);
  });

  it('Archmagus Guel buffs 2 other friends when you cast a tavern spell', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 5,
      hand: [{ uid: 'sp', cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      board: [
        { uid: 'g', cardId: 'guel', tribe: 'neutral', attack: 2, health: 3, keywords: [], golden: false },
        { uid: 'a', cardId: 'stray', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'stray', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'sp' }); // cast Mana Pouch (a tavern spell)
    const a = s.board.find((c) => c.uid === 'a');
    const b = s.board.find((c) => c.uid === 'b');
    const g = s.board.find((c) => c.uid === 'g');
    expect([a?.attack, a?.health]).toEqual([2, 2]); // both *other* friends get +1/+1
    expect([b?.attack, b?.health]).toEqual([2, 2]);
    expect([g?.attack, g?.health]).toEqual([2, 3]); // Guel itself does not
  });

  it('Flowing Monk buffs a friend when a summon overflows the full board', () => {
    const filler = (uid: string): BoardCard => ({ uid, cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false });
    let s: RunState = {
      ...createRun(1),
      embers: 5,
      hand: [{ uid: 'al', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      board: [
        { uid: 'mk', cardId: 'monk', tribe: 'neutral', attack: 1, health: 4, keywords: [], golden: false },
        filler('f1'), filler('f2'), filler('f3'), filler('f4'), filler('f5'),
      ],
    };
    // 6 minions → playing Alleycat makes 7, then its Stray Battlecry summon overflows → Monk procs.
    s = reduce(s, { type: 'play', uid: 'al' });
    // The five fillers are copies, so the play also triples three of them — and triples take BOARD copies
    // left-most first (R-GILD-03, owner 2026-09-25), so a buffed filler can ride into the golden in hand.
    expect([...s.board, ...s.hand].some((c) => c.buffs?.some((b) => b.source === 'Flowing Monk'))).toBe(true);
  });

  it('Fodder with no Demon on board is wasted — never enters the tavern, never stored', () => {
    let s: RunState = { ...createRun(1), embers: 3, board: [], pendingTavern: ['fred'] };
    s = reduce(s, { type: 'roll' });
    expect(s.shop.some((o) => o.cardId === 'fred')).toBe(false); // no Demon → wasted, doesn't clutter the shop
    expect(s.pendingTavern).toEqual([]); // and not stored for later
  });

  it('always offers one spell on the right of the shop', () => {
    const s = createRun(1);
    expect(s.spell).not.toBeNull();
    expect(CARD_INDEX[s.spell!.cardId]?.spell).toBe(true);
  });

  it('buys a spell into the hand at its own cost (not the minion cost)', () => {
    let s: RunState = { ...createRun(1), embers: 5, spell: { uid: 'sp', cardId: 'spiritfire' } };
    const def = CARD_INDEX[s.spell!.cardId]!;
    s = reduce(s, { type: 'buy', uid: s.spell!.uid });
    expect(s.embers).toBe(5 - (def.cost ?? 0)); // Spirit Fire costs 2, not 3
    expect(s.hand.some((c) => c.cardId === 'spiritfire')).toBe(true);
    expect(s.spell).toBeNull(); // slot empties until the next roll
  });

  it('Spirit Fire buffs the targeted friend +6/+6, is consumed, and counts as a cast', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 5,
      spell: { uid: 'sp', cardId: 'spiritfire' },
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'buy', uid: s.spell!.uid });
    const spell = s.hand.find((c) => c.cardId === 'spiritfire')!;
    s = reduce(s, { type: 'play', uid: spell.uid, targetUid: 'm' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([7, 7]); // 1/1 + 6/6 (owner spell batch 2026-10-10)
    expect(s.hand.some((c) => c.cardId === 'spiritfire')).toBe(false); // no board slot — consumed
    expect(s.spellsCast).toBe(1);
  });

  it('a targeted spell played with no valid target is not cast', () => {
    let s: RunState = { ...createRun(1), embers: 5, board: [], spell: { uid: 'sp', cardId: 'spiritfire' } };
    s = reduce(s, { type: 'buy', uid: s.spell!.uid });
    const spell = s.hand.find((c) => c.cardId === 'spiritfire')!;
    const after = reduce(s, { type: 'play', uid: spell.uid }); // no targetUid
    expect(after.hand.some((c) => c.cardId === 'spiritfire')).toBe(true); // stays in hand
    expect(after.spellsCast).toBe(0);
  });

  it('Growth buffs every friendly minion (+1/+1, untargeted)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'gnash', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false },
      ],
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' }); // no target — buffs the whole board
    expect([s.board.find((c) => c.uid === 'a')!.attack, s.board.find((c) => c.uid === 'a')!.health]).toEqual([2, 2]);
    expect([s.board.find((c) => c.uid === 'b')!.attack, s.board.find((c) => c.uid === 'b')!.health]).toEqual([3, 3]);
    expect(s.hand.some((c) => c.cardId === 'growth')).toBe(false); // consumed
    expect(s.spellsCast).toBe(1);
  });

  it('Devour Soul destroys the target and feeds its stats to a random other friend', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'eat', cardId: 'gnash', tribe: 'beast', attack: 6, health: 5, keywords: [], golden: false },
        { uid: 'recip', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'd', cardId: 'devour', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'd', targetUid: 'eat' }); // destroy the 6/5
    expect(s.pendingDeath, 'marked, then it dies').toEqual({ uid: 'eat', kind: 'destroy' });
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(s.board.find((c) => c.uid === 'eat')).toBeUndefined(); // destroyed
    const recip = s.board.find((c) => c.uid === 'recip')!;
    expect([recip.attack, recip.health]).toEqual([7, 6]); // 1/1 + the devoured 6/5
    expect(s.devourFx).toEqual({ toUid: 'recip', attack: 6, health: 5 }); // projectile hint for the UI
  });

  it('Lantern Light gives the target +Tier/+Tier (scales with Tavern Tier)', () => {
    let s: RunState = {
      ...createRun(1),
      tier: 3,
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'll', cardId: 'lanternlight', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'll', targetUid: 'm' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([4, 4]); // 1/1 + Tier 3
    expect(s.hand.some((c) => c.cardId === 'lanternlight')).toBe(false); // consumed
  });

  it('Fodder Treatment sells the target (+Gold) and feeds its stats to the left-most Demon', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      board: [
        { uid: 'd', cardId: 'maw', tribe: 'demon', attack: 3, health: 3, keywords: [], golden: false },
        { uid: 'fodder', cardId: 'sandbag', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false },
      ],
      hand: [{ uid: 'ft', cardId: 'foddertreatment', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'ft', targetUid: 'fodder' });
    expect(s.board.find((c) => c.uid === 'fodder')).toBeUndefined(); // sold
    const demon = s.board.find((c) => c.uid === 'd')!;
    expect([demon.attack, demon.health]).toEqual([7, 8]); // 3/3 + the sold 4/5
    expect(s.embers).toBe(1); // counts as a sell → +1 Gold
  });

  it('Fodder Treatment with no Demon still sells the minion (+Gold); the stats are wasted', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      board: [{ uid: 'fodder', cardId: 'sandbag', tribe: 'neutral', attack: 4, health: 5, keywords: [], golden: false }],
      hand: [{ uid: 'ft', cardId: 'foddertreatment', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'ft', targetUid: 'fodder' });
    expect(s.board).toHaveLength(0); // sold, nothing to feed
    expect(s.embers).toBe(1);
  });

  it('Resonance re-triggers a Battlecry minion but fizzles (kept) on a non-Battlecry target', () => {
    const s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'bc', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }, // Battlecry: summon a Stray
        { uid: 'plain', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'ps', cardId: 'resonance', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    const onPlain = reduce(s, { type: 'play', uid: 'ps', targetUid: 'plain' });
    expect(onPlain.hand.some((c) => c.cardId === 'resonance')).toBe(true); // no Battlecry → fizzles, kept
    const onBc = reduce(s, { type: 'play', uid: 'ps', targetUid: 'bc' });
    expect(onBc.hand.some((c) => c.cardId === 'resonance')).toBe(false); // consumed
    expect([...onBc.board, ...onBc.hand].filter((c) => c.cardId === 'stray').length).toBeGreaterThanOrEqual(1);
  });

  it('Chrono Staff makes End-of-Turn effects fire one extra time (stacks with Chronos, not itself)', () => {
    const withChronos = {
      ...createRun(1),
      board: [{ uid: 'c', cardId: 'chronos', tribe: 'neutral', attack: 1, health: 6, keywords: [], golden: false }],
    } as RunState;
    expect(endOfTurnRepeats(withChronos)).toBe(2); // 1 + Chronos
    expect(endOfTurnRepeats({ ...withChronos, extraEotThisTurn: true })).toBe(3); // + Chrono Staff (stacks)
    // Casting the staff sets the per-turn flag; casting twice doesn't stack with itself.
    let s: RunState = {
      ...createRun(1),
      hand: [{ uid: 'cs', cardId: 'chronostaff', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'cs' });
    expect(s.extraEotThisTurn).toBe(true);
    expect(endOfTurnRepeats(s)).toBe(2); // no Chronos → 1 + staff
  });

  it('Steward of Spells — End of Turn copies the most recent spell cast (golden: 2 copies)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'st', cardId: 'stewardofspells', tribe: 'neutral', attack: 3, health: 7, keywords: [], golden: false },
        { uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'sp', cardId: 'spiritfire', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'm' }); // cast Spirit Fire → records the last spell
    expect(s.lastSpellCastId).toBe('spiritfire');
    applyEndOfTurn(s); // Steward conjures a copy
    expect(s.hand.filter((c) => c.cardId === 'spiritfire')).toHaveLength(1);
    // Golden Steward → 2 copies.
    const g: RunState = {
      ...createRun(1),
      board: [{ uid: 'st', cardId: 'stewardofspells', tribe: 'neutral', attack: 3, health: 7, keywords: [], golden: true }],
      lastSpellCastId: 'spiritfire',
    };
    applyEndOfTurn(g);
    expect(g.hand.filter((c) => c.cardId === 'spiritfire')).toHaveLength(2);
  });

  it('Steward of Spells does nothing when no spell has been cast yet', () => {
    const s: RunState = {
      ...createRun(1),
      board: [{ uid: 'st', cardId: 'stewardofspells', tribe: 'neutral', attack: 3, health: 7, keywords: [], golden: false }],
    };
    applyEndOfTurn(s);
    expect(s.hand).toHaveLength(0); // no lastSpellCastId → no copy
  });

  it('Tara is Tier 3', () => {
    expect(CARD_INDEX.tara!.tier).toBe(3);
  });

  it('Consume — a targeted Demon creates and eats a Fodder (its stats feed the Demon, tavern untouched)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'd', cardId: 'maw', tribe: 'demon', attack: 3, health: 3, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'sandbag' }],
      hand: [{ uid: 'cn', cardId: 'consume', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'cn', targetUid: 'd' });
    expect(s.shop).toHaveLength(1); // the tavern is untouched — Consume makes its own Fodder
    const demon = s.board.find((c) => c.uid === 'd')!;
    const fred = CARD_INDEX.fred!;
    expect([demon.attack, demon.health]).toEqual([3 + fred.attack, 3 + fred.health]); // gained the Fodder's 1/1
    expect(s.fodderEaten?.[0]).toMatchObject({ fodderId: 'fred' }); // the eat animation plays
    expect(s.hand.some((c) => c.cardId === 'consume')).toBe(false); // consumed
  });

  it("Consume's created Fodder carries the run-wide Fodder enchant — the Demon gains the buffed value", () => {
    const fred = CARD_INDEX.fred!;
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'd', cardId: 'maw', tribe: 'demon', attack: 3, health: 3, keywords: [], golden: false }],
      cardBuffs: { fred: { attack: 2, health: 2 } }, // Fodder enchanted +2/+2 run-wide (Ritualist/Bane)
      hand: [{ uid: 'cn', cardId: 'consume', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'cn', targetUid: 'd' });
    const demon = s.board.find((c) => c.uid === 'd')!;
    // eats a (1+2)/(1+2) Fodder → +3/+3 (maw's fodder multiplier is 1)
    expect([demon.attack, demon.health]).toEqual([3 + fred.attack + 2, 3 + fred.health + 2]);
  });

  it('offerBuyStats: a consumed offer is worth its CURRENT value — base + run buff + per-offer buff + Staff of Guel, BASE ×2 golden; held keeps its body', () => {
    const meal = CARD_INDEX.gnash!;
    const base: RunState = {
      ...createRun(1),
      cardBuffs: { gnash: { attack: 1, health: 1 } }, // persistent run enchant (Ritualist-style)
      tavernBuyBonus: { atk: 2, hp: 2 }, // Staff of Guel (applies to non-Fodder offers)
    };
    // base + run buff (1/1) + per-offer buff (3/4) + Staff of Guel (2/2)
    expect(offerBuyStats(base, { uid: 'o', cardId: 'gnash', atk: 3, hp: 4 }))
      .toEqual({ attack: meal.attack + 1 + 3 + 2, health: meal.health + 1 + 4 + 2 });
    // golden offer (Golden Touch) doubles the BASE only — the run/offer/Staff buffs stay single (like a gild)
    expect(offerBuyStats(base, { uid: 'o', cardId: 'gnash', atk: 3, hp: 4, golden: true }))
      .toEqual({ attack: meal.attack * 2 + 1 + 3 + 2, health: meal.health * 2 + 1 + 4 + 2 });
    // a Displacement-stashed (held) minion is worth its full preserved body, untouched by run/offer buffs
    expect(offerBuyStats(base, { uid: 'o', cardId: 'gnash', held: { uid: 'h', cardId: 'gnash', tribe: 'beast', attack: 40, health: 30, keywords: [], golden: false } }))
      .toEqual({ attack: 40, health: 30 });
  });

  it('Golden Touch makes a random tavern minion Golden; it buys in Golden with doubled stats', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 5,
      shop: [{ uid: 's1', cardId: 'sandbag' }],
      hand: [{ uid: 'gt', cardId: 'goldentouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'gt' }); // untargeted — gilds the (only) offer
    expect(s.shop[0]!.golden).toBe(true);
    s = reduce(s, { type: 'buy', uid: 's1' });
    const bought = s.hand.find((c) => c.cardId === 'sandbag')!;
    const base = CARD_INDEX.sandbag!;
    expect(bought.golden).toBe(true);
    expect([bought.attack, bought.health]).toEqual([base.attack * 2, base.health * 2]); // gild doubles the stats
  });

  it('Displacement swaps a friendly minion with a random tavern minion', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'gnash' }],
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    expect(s.board).toHaveLength(1);
    expect(s.board[0]!.cardId).toBe('gnash'); // the tavern minion swapped onto the board
    expect(s.shop.some((o) => o.cardId === 'sandbag')).toBe(true); // the displaced minion went to the tavern
    expect(s.shop.some((o) => o.cardId === 'gnash')).toBe(false); // and left it
    expect(s.hand.some((c) => c.cardId === 'displacement')).toBe(false); // consumed
  });

  it('Displacement only swaps with a tavern MINION, never a spell', () => {
    // Tavern holds a spell AND a minion — the swap must always pick the minion, never pull a spell onto the board.
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'spiritfire' }, { uid: 's2', cardId: 'gnash' }],
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    expect(s.board[0]!.cardId).toBe('gnash'); // the minion swapped in, not the spell
    expect(s.shop.some((o) => o.cardId === 'spiritfire')).toBe(true); // the spell stayed in the tavern, untouched
  });

  it('Displacement fizzles (keeps the spell) when the tavern has no minion', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'spiritfire' }], // only a spell in the tavern
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    expect(s.board[0]!.cardId).toBe('sandbag'); // board unchanged — no swap
    expect(s.hand.some((c) => c.cardId === 'displacement')).toBe(true); // spell NOT consumed
  });

  it('Displacement preserves the displaced minion intact in the tavern; re-buying restores all its state', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 10,
      // a buffed + progressed minion (not base 1/1)
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 9, health: 8, keywords: ['T'], golden: false, summonBonus: 5 }],
      shop: [{ uid: 's1', cardId: 'gnash' }],
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    const offer = s.shop.find((o) => o.cardId === 'sandbag')!;
    expect(offer.held).toBeDefined();
    expect([offer.held!.attack, offer.held!.health]).toEqual([9, 8]); // full stats preserved (not reset to base)
    expect(offer.held!.summonBonus).toBe(5); // progression preserved
    s = reduce(s, { type: 'buy', uid: offer.uid }); // re-buy → returns intact
    const back = s.hand.find((c) => c.cardId === 'sandbag')!;
    expect([back.attack, back.health]).toEqual([9, 8]);
    expect(back.summonBonus).toBe(5);
    expect(back.keywords).toContain('T');
    expect(s.embers).toBe(7); // 10 − minionCost (3)
  });

  it('Displacement does NOT fire the swapped-in minion’s Battlecry', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'alley' }], // Alleycat — Battlecry: summon a Stray
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    expect(s.board[0]!.cardId).toBe('alley'); // swapped in
    expect(s.board.some((c) => c.cardId === 'stray')).toBe(false); // its Battlecry did NOT fire (no Stray)
  });

  it('Darah Displace swaps a friendly minion with a random tavern minion (spends the charge)', () => {
    let s: RunState = {
      ...createRun(1, 'darah'),
      heroReady: true,
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'gnash' }],
    };
    s = reduce(s, { type: 'heroPower', uid: 'm' });
    expect(s.board[0]!.cardId).toBe('gnash'); // swapped in
    expect(s.shop.some((o) => o.cardId === 'sandbag')).toBe(true); // displaced to the tavern
    expect(s.heroReady).toBe(false); // once-per-turn charge spent
  });

  it('Displacement cannot target a golden minion — fizzles, keeps the spell in hand', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: true }],
      shop: [{ uid: 's1', cardId: 'gnash' }],
      hand: [{ uid: 'dp', cardId: 'displacement', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'dp', targetUid: 'm' });
    expect(s.board[0]!.cardId).toBe('sandbag'); // unchanged — no swap
    expect(s.board[0]!.golden).toBe(true);
    expect(s.shop.some((o) => o.cardId === 'gnash')).toBe(true); // tavern minion stayed
    expect(s.hand.some((c) => c.cardId === 'displacement')).toBe(true); // spell NOT consumed
  });

  it('Darah Swap CAN take a golden minion (owner 2026-12-18, R-SWAP-GILDED-01): it goes to the Shop marked, charge spent', () => {
    let s: RunState = {
      ...createRun(1, 'darah'),
      heroReady: true,
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: true }],
      shop: [{ uid: 's1', cardId: 'gnash' }],
    };
    s = reduce(s, { type: 'heroPower', uid: 'm' });
    expect(s.board[0]!.cardId).toBe('gnash'); // swapped in
    const held = s.shop.find((o) => o.held);
    expect(held?.held?.golden).toBe(true); // the Gilded minion waits in the Shop, still Gilded
    expect(held?.held?.noTripleReward).toBe(true); // and pays no second Triple Reward
    expect(s.heroReady).toBe(false); // charge spent
  });

  it('Spell Cart fills the tavern with (distinct) spells; the next roll restocks minions', () => {
    let s: RunState = {
      ...createRun(1),
      tier: 5,
      embers: 99,
      shop: [{ uid: 'm1', cardId: 'sandbag' }, { uid: 'm2', cardId: 'gnash' }],
      hand: [{ uid: 'sc', cardId: 'spellcart', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sc' }); // untargeted cast
    expect(s.shop.length).toBeGreaterThan(0);
    expect(s.shop.every((o) => CARD_INDEX[o.cardId]?.spell)).toBe(true); // every offer is now a spell
    const ids = s.shop.map((o) => o.cardId);
    expect(new Set(ids).size).toBe(ids.length); // distinct
    s = reduce(s, { type: 'roll' });
    expect(s.shop.some((o) => !CARD_INDEX[o.cardId]?.spell)).toBe(true); // minions again
  });

  it('a spell offer from Spell Cart buys into the hand at its own cost', () => {
    let s: RunState = {
      ...createRun(1),
      tier: 5,
      embers: 10,
      shop: [{ uid: 'sp1', cardId: 'spiritfire' }], // a spell offer in the minion row (cost 3)
      hand: [],
    };
    s = reduce(s, { type: 'buy', uid: 'sp1' });
    expect(s.hand.some((c) => c.cardId === 'spiritfire')).toBe(true); // bought into hand
    expect(s.shop.some((o) => o.cardId === 'spiritfire')).toBe(false); // left the shop
    expect(s.embers).toBe(7); // 10 − Spirit Fire's cost (3)
  });

  it('Ember Pouch gains an Ember when cast (net-neutral after its 1 cost)', () => {
    let s: RunState = { ...createRun(1), embers: 5, spell: { uid: 'sp', cardId: 'emberpouch' } };
    s = reduce(s, { type: 'buy', uid: s.spell!.uid }); // pay 1 → 4
    expect(s.embers).toBe(4);
    const pouch = s.hand.find((c) => c.cardId === 'emberpouch')!;
    s = reduce(s, { type: 'play', uid: pouch.uid }); // untargeted → gain 1 → 5
    expect(s.embers).toBe(5);
    expect(s.hand.some((c) => c.cardId === 'emberpouch')).toBe(false); // consumed
    expect(s.spellsCast).toBe(1);
  });

  it('Bulwark gives a friend +0/+1 and Taunt', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 5,
      spell: { uid: 'sp', cardId: 'bulwark' },
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'buy', uid: s.spell!.uid });
    const spell = s.hand.find((c) => c.cardId === 'bulwark')!;
    s = reduce(s, { type: 'play', uid: spell.uid, targetUid: 'm' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([2, 3]); // +0/+1
    expect(m.keywords).toContain('T'); // and Taunt
  });

  // --- Spell batch -------------------------------------------------------------------------------

  /** `spellPower` arms Rune of the Crown at `per: 0` so it pays from the first cast — a flat, always-on +N/+N.
   *  Yirin (id `rohan`) used to be the spell-power hero; his Attunement was retired on 2026-08-16, so the
   *  spell-power tests below source it from the RUNE instead. Same number, a source that still exists. */
  const castOnBoard = (spellId: string, board: BoardCard[], targetUid?: string, hero?: string, spellPower = 0): RunState => {
    let s: RunState = {
      ...createRun(1, hero), embers: 0, shop: [], board,
      ...(spellPower ? { runeCrown: { per: 0, attack: spellPower, health: spellPower } } : {}),
      hand: [{ uid: 'sp', cardId: spellId, tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', ...(targetUid ? { targetUid } : {}) });
    return s;
  };
  const oneNeutral = (uid = 'm', over: Partial<BoardCard> = {}): BoardCard => ({
    uid, cardId: 'sandbag', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false, ...over,
  });

  it('Shatter gives +2/+4 and toggles Taunt (grant when absent, remove when present)', () => {
    // No Taunt → Shatter grants it.
    const grant = castOnBoard('shatter', [oneNeutral('m', { keywords: [] })], 'm');
    const a = grant.board.find((c) => c.uid === 'm')!;
    expect([a.attack, a.health]).toEqual([4, 6]); // 2/2 + 2/4
    expect(a.keywords).toContain('T');
    // Already Taunt → Shatter strips it (and still applies the stats).
    const strip = castOnBoard('shatter', [oneNeutral('m', { keywords: ['T'] })], 'm');
    const b = strip.board.find((c) => c.uid === 'm')!;
    expect([b.attack, b.health]).toEqual([4, 6]);
    expect(b.keywords).not.toContain('T');
  });

  it('Shatter (target: any) buffs a tavern offer, and the buff bakes in when bought', () => {
    let s: RunState = {
      ...createRun(1), embers: 5, board: [],
      shop: [{ uid: 'o', cardId: 'alley' }],
      hand: [{ uid: 'sp', cardId: 'shatter', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'o' });
    const offer = s.shop.find((o) => o.uid === 'o')!;
    expect([offer.atk, offer.hp]).toEqual([2, 4]); // Shatter's +2/+4 folded onto the ShopCard
    expect(offer.keywords).toContain('T'); // + Taunt
    s = reduce(s, { type: 'buy', uid: 'o' }); // Alleycat 1/1 + the offer buff bakes in
    const bought = s.hand.find((c) => c.cardId === 'alley')!;
    expect([bought.attack, bought.health]).toEqual([3, 5]); // 1/1 + 2/4
    expect(bought.keywords).toContain('T');
  });

  it('Front to Back improves EACH cast (+2/+2, then +4/+4, then +6/+6, …)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [oneNeutral('m', { attack: 0, health: 1 })],
      hand: [
        { uid: 's1', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
        { uid: 's2', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 's1', targetUid: 'm' }); // cast 1 → +2/+2, THEN improves to +4/+4
    expect(s.frontToBackBonus).toBe(2);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([2, 3]);
    s = reduce(s, { type: 'play', uid: 's2', targetUid: 'm' }); // cast 2 → +4/+4, THEN improves to +6/+6
    expect(s.frontToBackBonus).toBe(4);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([6, 7]); // 2/3 + 4/4
  });

  it('Front to Back adds spell power to both the grant AND the escalation step (owner 2026-07-09)', () => {
    // +1 spell power → first cast is +(step 2 + escalation 0 + power 1) = +3/+3.
    const s = castOnBoard('fronttoback', [oneNeutral('m', { attack: 0, health: 1 })], 'm', undefined, 1);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([3, 4]); // 0/1 + 3/3
    expect(s.frontToBackBonus).toBe(3); // improves EACH cast → after one cast the step (2 + power 1) has landed
    // The grant (slot 0) scales with escalation + spell power; the improvement (slot 1) now ALSO folds in spell power.
    expect(spellDisplayText('fronttoback', 0, 0)).toBe('Give a minion **+2/+2**. Improve this by **+2/+2** each cast.'); // base — no boost
    // +1 spell power, no escalation: grant 2+0+1=3 green; improve step 2+1=3 green.
    expect(spellDisplayText('fronttoback', 1, 0)).toBe('Give a minion **{{+3/+3}}**. Improve this by **{{+3/+3}}** each cast.');
    // Escalated (+2) AND +1 power: grant 2+2+1=5 green; improve step 2+1=3 green.
    expect(spellDisplayText('fronttoback', 1, 2)).toBe('Give a minion **{{+5/+5}}**. Improve this by **{{+3/+3}}** each cast.');
    // Escalated only (+4), no power: grant 2+4=6 green; improve stays +2/+2 (no spell power).
    expect(spellDisplayText('fronttoback', 0, 4)).toBe('Give a minion **{{+6/+6}}**. Improve this by **+2/+2** each cast.');
  });

  it('Front to Back: two casts with spell power — improves each cast', () => {
    // +1 spell power (Rune of the Crown), two casts on the same target. Cast 1: +(2+0+1)=+3/+3, THEN the step grows by 2+1=3.
    // Cast 2: +(2 + escalation 3 + power 1)=+6/+6. So the target ends at 3/3 + 6/6 = 9/9.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], runeCrown: { per: 0, attack: 1, health: 1 },
      board: [oneNeutral('m', { attack: 0, health: 0 })],
      hand: [
        { uid: 's1', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
        { uid: 's2', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 's1', targetUid: 'm' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([3, 3]); // +3/+3
    s = reduce(s, { type: 'play', uid: 's2', targetUid: 'm' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([9, 9]); // 3/3 + 6/6 (escalated each cast)
  });

  it('Front to Back scales Attack and Health INDEPENDENTLY (owner 2026-07-09)', () => {
    // ASYMMETRIC spell power +0/+2 (Cinderwing-style). Cast 1: a = 2+0+0 = 2, h = 2+0+2 = 4 → +2/+4;
    // the steps grow independently (Attack +2, Health +4) EACH cast.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], spellBonus: { attack: 0, health: 2 },
      board: [oneNeutral('m', { attack: 0, health: 0 })],
      hand: [
        { uid: 's1', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
        { uid: 's2', cardId: 'fronttoback', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 's1', targetUid: 'm' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([2, 4]);
    expect([s.frontToBackBonus, s.frontToBackBonusH]).toEqual([2, 4]); // the independent steps land each cast
    // Cast 2: a = 2 + esc 2 + 0 = 4, h = 2 + esc 4 + 2 = 8 → +4/+8. Target 2/4 + 4/8 = 6/12.
    s = reduce(s, { type: 'play', uid: 's2', targetUid: 'm' });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([6, 12]);
    expect([s.frontToBackBonus, s.frontToBackBonusH]).toEqual([4, 8]); // the independent steps keep landing
    // Live text with +0/+2 spell power: grant + improvement both green to +2/+4.
    expect(spellDisplayText('fronttoback', 0, 0, 2, 0, 0)).toBe('Give a minion **{{+2/+4}}**. Improve this by **{{+2/+4}}** each cast.');
  });

  it('Mana Font raises max Mana permanently but does NOT refill current Mana', () => {
    let s: RunState = {
      ...createRun(1), embers: 2, maxEmbers: 4, shop: [],
      hand: [{ uid: 'sp', cardId: 'manafont', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    // +1 permanent max Gold rides on `maxGoldBonus` (above the cap, persists as the natural curve climbs) —
    // NOT `maxEmbers`, which would cap out at 10 and lose the gain when reached early (fix 2026-07-22).
    expect(s.maxGoldBonus).toBe(1);
    expect(s.maxEmbers).toBe(4); // the base curve is untouched
    expect(s.embers).toBe(2); // current Gold untouched — no top-up this turn
  });

  it('Nadja Mana Font (hero power): untargeted, +1 max Gold, costs 3 Gold', () => {
    let s: RunState = { ...createRun(1, 'nadja'), embers: 5, maxEmbers: 5 };
    expect(s.heroReady).toBe(true);
    s = reduce(s, { type: 'heroPower' }); // no uid — the power is untargeted
    expect(s.maxGoldBonus).toBe(1); // +1 permanent max Gold, above the cap (persists — see gainMaxMana)
    expect(s.maxEmbers).toBe(5); // base unchanged
    expect(s.embers).toBe(2); // spent 3 to use it
    expect(s.heroReady).toBe(false); // once per turn
  });

  it('Nadja Mana Font (hero power): no-op when you cannot afford 3 Gold', () => {
    const s: RunState = { ...createRun(1, 'nadja'), embers: 2, maxEmbers: 5 };
    const after = reduce(s, { type: 'heroPower' });
    expect(after.maxGoldBonus ?? 0).toBe(0); // unchanged — couldn't afford the cost
    expect(after.maxEmbers).toBe(5);
    expect(after.embers).toBe(2);
  });

  it('Mana Font pushes max Gold PAST the cap (uncapped, above-cap scaling)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, maxEmbers: CONFIG.embersCap, shop: [],
      hand: [{ uid: 'sp', cardId: 'manafont', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    // The +1 lives on `maxGoldBonus` above the base cap, so it persists as the natural curve holds at the cap —
    // effective max Gold = embersCap + 1 (fix 2026-07-22; maxEmbers itself stays at the cap).
    expect(s.maxGoldBonus).toBe(1);
    expect(s.maxEmbers).toBe(CONFIG.embersCap);
  });

  it('Refreshing Texts banks 2 free rerolls, spent before Mana on a roll', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, freeRolls: 0, shop: [],
      hand: [{ uid: 'sp', cardId: 'refreshtexts', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.freeRolls).toBe(2);
    s = reduce(s, { type: 'roll' }); // free — no Mana charged
    expect(s.freeRolls).toBe(1);
    expect(s.embers).toBe(0);
    s = reduce(s, { type: 'roll' });
    expect(s.freeRolls).toBe(0);
    expect(s.embers).toBe(0); // still free
    const before = s.embers;
    const noMana = reduce(s, { type: 'roll' }); // no free rolls + 0 Mana → no-op
    expect(noMana).toBe(s);
    expect(noMana.embers).toBe(before);
  });

  it('Eyes of Aresmar gilds a Tier-4-or-lower minion (doubling BASE only), but no-ops above Tier 4', () => {
    // Target Dummy is Tier 1 → gilds. At base (0/4) that's 0/8, golden flag set.
    const ok = castOnBoard('aresmar', [oneNeutral('m', { attack: 0, health: 4, keywords: ['T'] })], 'm');
    const low = ok.board.find((c) => c.uid === 'm')!;
    expect(low.golden).toBe(true);
    expect([low.attack, low.health]).toEqual([0, 8]); // base 0/4 doubled
    // A BUFFED target gilds its BASE only: a Target Dummy (base 0/4) buffed to 6/10 gilds to 0/8 + the +6/+6
    // buff = 6/14 — NOT 12/20 (the old double-everything bug the owner hit with Eyes).
    const buffed = castOnBoard('aresmar', [oneNeutral('m', { attack: 6, health: 10, buffs: [{ source: 'Fortify', attack: 6, health: 6, count: 1 }] })], 'm');
    const b = buffed.board.find((c) => c.uid === 'm')!;
    expect([b.attack, b.health]).toEqual([6, 14]);
    // Fatecarver is Tier 6 → above the cap → the spell is consumed but does nothing. (Grim stood here until it moved to Tier 4, 2026-12-15.)
    const no = castOnBoard('aresmar', [{ uid: 'g', cardId: 'n2_fatecarver', tribe: 'neutral', attack: 8, health: 9, keywords: [], golden: false }], 'g');
    const high = no.board.find((c) => c.uid === 'g')!;
    expect(high.golden).toBe(false);
    expect([high.attack, high.health]).toEqual([8, 9]); // untouched
  });

  it('Tribes Choice conjures a minion of the target’s tribe to hand', () => {
    // Target a Beast → the conjured card must be a Beast (up to the tavern tier).
    let s: RunState = {
      ...createRun(1), tier: 6, embers: 0, shop: [],
      board: [{ uid: 'b', cardId: 'gnash', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
      hand: [{ uid: 'sp', cardId: 'tribeschoice', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'b' });
    const conjured = s.hand.find((c) => c.cardId !== 'tribeschoice');
    expect(conjured).toBeDefined();
    const def = CARD_INDEX[conjured!.cardId]!;
    expect(def.tribe === 'beast' || def.tribe2 === 'beast').toBe(true);
    expect(def.tier).toBeLessThanOrEqual(6);
  });

  it('Tribes Choice fizzles on a neutral target (neutral is no longer a type)', () => {
    // Target a neutral minion → no type to roll, so nothing is conjured (the spell still casts + leaves hand).
    let s: RunState = {
      ...createRun(1), tier: 6, embers: 0, shop: [],
      board: [{ uid: 'n', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false }],
      hand: [{ uid: 'sp', cardId: 'tribeschoice', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'n' });
    expect(s.hand.find((c) => c.cardId !== 'tribeschoice')).toBeUndefined(); // no neutral handed out
  });

  it('Summon Stone conjures a random Tier 1 minion to hand', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'sp', cardId: 'summonstone', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    const conjured = s.hand.find((c) => c.cardId !== 'summonstone');
    expect(conjured).toBeDefined();
    expect(CARD_INDEX[conjured!.cardId]!.tier).toBe(1);
  });

  it('Frontdrake conjures a Dragon every 3 turns (End-of-Turn counter)', () => {
    // Pool seeded with one Dragon (Hoard Cleric) + dragon active, so the cadence grant has a draw.
    const frontdrake: BoardCard = { uid: 'f', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false };
    const s: RunState = {
      ...createRun(1), tier: 6, hand: [], board: [frontdrake],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], pool: { cleric: 5 },
    };
    applyEndOfTurn(s); // turn 1 — counts, no grant
    applyEndOfTurn(s); // turn 2 — counts, no grant
    expect(s.hand.length).toBe(0);
    applyEndOfTurn(s); // turn 3 — cadence hits → conjure a Dragon
    expect(s.hand.map((c) => c.cardId)).toEqual(['cleric']);
    expect(frontdrake.eotTick).toBe(3);
  });

  it('a Frontdrake triple keeps the furthest-along cadence (a copy about to proc keeps that timing)', () => {
    // Three Frontdrakes at eotTick 2 / 1 / 0 → the golden inherits the cadence POSITION of the furthest
    // (2, one shy of every:3), so this turn's End of Turn still lands the cadence.
    let s: RunState = {
      ...createRun(1), tier: 6, embers: 3, board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], pool: { cleric: 5 },
      hand: [
        { uid: 'f1', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false, eotTick: 2 },
        { uid: 'f2', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false, eotTick: 1 },
      ],
      shop: [{ uid: 'x', cardId: 'frontdrake' }], // fresh — eotTick 0
    };
    s = reduce(s, { type: 'buy', uid: 'x' }); // the 3rd copy completes the triple
    const golden = s.hand.find((c) => c.cardId === 'frontdrake' && c.golden)!;
    expect(golden.eotTick).toBe(2); // furthest-along position kept (not reset, not the absolute max-of-something-else)
    // And this turn's End of Turn lands the cadence (2 → 3 → conjure a Dragon).
    s = { ...s, board: [golden], hand: [] };
    applyEndOfTurn(s);
    expect(golden.eotTick).toBe(3);
    expect(s.hand.map((c) => c.cardId)).toContain('cleric');
  });

  it('Den Mother buffs each Beast you PLAY, improving the buff by +2/+2 each time (recruit)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'mb', cardId: 'mamabear', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false }],
      hand: [
        { uid: 'b1', cardId: 'pack', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }, // Deathrattle only — no summon on play
        { uid: 'b2', cardId: 'grim', tribe: 'beast', attack: 7, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'b1' }); // first Beast played → +2/+2
    expect(s.board.find((c) => c.uid === 'b1')!.attack).toBe(2 + 2); // 4
    s = reduce(s, { type: 'play', uid: 'b2' }); // next Beast → buff improved to +4/+4
    expect(s.board.find((c) => c.uid === 'b2')!.attack).toBe(7 + 4); // 11
  });

  it('a quest End-of-Turn reward that triggers a unit stamps a tendril proc (Echoing Roar)', () => {
    // The gold tendril is drawn from the reward's NODE to the unit it hit, so the sim must record which unit
    // each proc triggered — one entry PER PROC, so a repeated End of Turn draws one ribbon per fire rather
    // than one for the group.
    const s: RunState = {
      ...createRun(1), embers: 0, shop: [], hand: [],
      board: [{ uid: 'cw', cardId: 'cinder', tribe: 'dragon', attack: 4, health: 5, keywords: [], golden: false }],
      questRecurringEndOfTurn: ['triggerLeftmostShout'],
    };
    s.questTendrilFx = [];
    applyEndOfTurn(s);
    expect(s.questTendrilFx!.length).toBeGreaterThanOrEqual(1);
    expect(s.questTendrilFx![0]).toEqual({ effect: 'triggerLeftmostShout', uid: 'cw' });
    expect(s.questTendrilSeq ?? 0).toBeGreaterThan(0);
  });

  it("Djinn's Cadence counts its replayed End-of-Turn fires in the tally — audit 2026-07-21", () => {
    // Djinn's hero power replays every minion's End of Turn. Those replayed fires are End-of-Turn TRIGGERS and
    // must be COUNTED — `replayEndOfTurn` never bumped `lastEotFires`, and the heroPower action reaches neither
    // the endTurn nor the Conductor read, so the effects fired and the tally sat still. Same class as the Uron
    // rally / Echoing Roar shout fixes. Asserted at `lastEotFires` (the tally every endOfTurn objective reads)
    // rather than through a quest: Parliament of Flame moved to a spendGold objective in the 2026-07-21 balance
    // patch, so no quest carries an `endOfTurn` objective right now — the underlying tally is the real contract.
    let s: RunState = {
      ...createRun(1, 'djinn'), embers: 0, shop: [], hand: [],
      board: [
        { uid: 'a1', cardId: 'aeonguard', tribe: 'mech', attack: 5, health: 6, keywords: [], golden: false },
        { uid: 'a2', cardId: 'aeonguard', tribe: 'mech', attack: 5, health: 6, keywords: [], golden: false },
      ],
    } as RunState;
    s = reduce(s, { type: 'heroPower', uid: 'a1' });
    // Two Aeon Guards, each an End-of-Turn effect → two replayed triggers → the tally reads 2.
    expect(s.lastEotFires).toBe(2);
  });

  it('a RE-TRIGGERED Shout counts toward the Shout tally (Echoing Roar / Resonance / Myra)', () => {
    // Owner report 2026-07-21: Echoing Roar's reward re-fires your leftmost Shout at End of Turn, but that
    // trigger never advanced `shout` objectives — so the quest could not advance itself. Every re-trigger path
    // routes through `replayBattlecry` (Echoing Roar's reward, the Resonance spell, Myra's hero power) and none
    // of them touched the tally the reducer reads. Same class as the Uron rally fix (#594): the effect
    // re-fired, the tally never saw it. Asserted at the tally, which is where the bug lived.
    const s: RunState = {
      ...createRun(1), embers: 0, shop: [], hand: [],
      board: [{ uid: 'cw', cardId: 'cinder', tribe: 'dragon', attack: 4, health: 5, keywords: [], golden: false }],
    };
    s.lastShoutFires = 0; // the reducer zeroes this at the start of every action
    const fired = replayBattlecry(s, s.board[0]!);
    expect(fired).toBe(true);
    expect(s.lastShoutFires).toBe(1); // was 0 before the fix — the replay never counted
  });

  it('a play and a re-trigger in the SAME action both count (the tally accumulates)', () => {
    // The tally used to be ASSIGNED by the play path, so a later writer in the same action clobbered it.
    // Accumulating is what lets a played Shout and an Echoing Roar re-fire both land.
    const s: RunState = {
      ...createRun(1), embers: 0, shop: [], hand: [],
      board: [{ uid: 'cw', cardId: 'cinder', tribe: 'dragon', attack: 4, health: 5, keywords: [], golden: false }],
    };
    s.lastShoutFires = 1;                 // pretend a play already counted one this action
    replayBattlecry(s, s.board[0]!);      // …then a re-trigger fires
    expect(s.lastShoutFires).toBe(2);     // both counted, rather than the second overwriting the first
  });

  it('spellPowerFxSeq fires when SPELL POWER rises — incl. Health-only (Cinderwing Matron)', () => {
    // Owner correction 2026-07-21: the flourish is for spell power going UP by any amount from any source,
    // NOT for casting a spell. Cinderwing grants Health only, so the original Attack-only check missed it
    // entirely — that's the exact regression this pins.
    let s: RunState = {
      ...createRun(1), embers: 20, shop: [],
      board: [], hand: [{ uid: 'cw', cardId: 'cinder', tribe: 'dragon', attack: 4, health: 5, keywords: [], golden: false }],
    };
    const before = s.spellPowerFxSeq ?? 0;
    s = reduce(s, { type: 'play', uid: 'cw' }); // Shout: your spells get +1 Health
    expect(s.spellPowerFxSeq ?? 0).toBe(before + 1);
    expect(s.spellPowerFxHp).toBe(1); // the Health-only gain is what fired it
    expect(s.spellPowerFxAtk ?? 0).toBe(0);
    expect(s.spellPowerFxUid).toBe('cw'); // Edge Fire starts on the minion that did it (R-SPELL-EDGE-FIRE-01)
    expect('spellPowerFxBy' in s).toBe(false); // the scratch note never outlives the action

    // An action that does NOT move spell power must not bump it — otherwise the FX fires on every click.
    const after = s.spellPowerFxSeq;
    s = reduce(s, { type: 'roll' });
    expect(s.spellPowerFxSeq).toBe(after);
  });

  it('casting a spell does NOT fire the spell-power FX on its own', () => {
    // The inverse of the correction: a cast in a run with no spell-power source moves nothing, so it must
    // stay silent. (The old implementation fired here — and printed "+0".)
    let s: RunState = {
      ...createRun(1), embers: 20, shop: [],
      board: [], hand: [{ uid: 'sp', cardId: 'depositbox', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    const before = s.spellPowerFxSeq ?? 0;
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.hand.some((c) => c.uid === 'sp')).toBe(false); // it really resolved
    expect(s.spellPowerFxSeq ?? 0).toBe(before);           // …and fired nothing
  });

  it('an "All" type (Lab Experiment) counts as every tribe, incl. a Beast played', () => {
    // Owner report: Lab Experiment read as NEUTRAL and looked like it took no tribal buffs. `isTribe` already
    // honoured `universalTribe`, but several paths compared `tribe`/`tribe2` directly and skipped it — one of
    // them player-visible here: Trail Forager's "each Beast you play".
    const lab = CARD_INDEX['labexperiment']!;
    expect(lab.universalTribe).toBe(true);
    expect(lab.tribe).toBe('neutral'); // printed tribe stays neutral — universality is the override

    const card = { uid: 'lx', cardId: 'labexperiment', tribe: 'neutral' as const, attack: 12, health: 10, keywords: ['V' as const], golden: false };
    for (const t of ['beast', 'dragon', 'mech', 'undead', 'demon'] as const) {
      expect(isTribe(card, t)).toBe(true); // every tribal effect sees it
    }

    // Trail Forager: playing an "All" type counts as playing a Beast.
    let t: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'tf', cardId: 'trailforager', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
      hand: [card],
    };
    t = reduce(t, { type: 'play', uid: 'lx' });
    expect(t.board.find((c) => c.uid === 'tf')!.sellBonus ?? 0).toBe(1); // +1 sell value, as a Beast would give
  });

  it('a universalTribe token (Chaos Attachment) receives a tribe summon-buff (Mama Bear)', () => {
    // Regression: the Chaos hero-power token counts as EVERY tribe, so playing it must trigger
    // tribe-gated summon buffs. Before the fix the recruit factories only matched tribe/tribe2, so the
    // token was silently skipped (the reported "didn't get Mama Bear stats" bug).
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'mb', cardId: 'mamabear', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false },
      ],
      hand: [
        { uid: 'sym', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M'], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'sym' }); // standalone play (no weld target) → Mama Bear's summon buff fires
    const sym = s.board.find((c) => c.uid === 'sym')!;
    // Den Mother (+2/+2) treats the universalTribe token as a Beast. (Kennelmaster's Beast buff is now a
    // Start-of-Combat aura, so it no longer fires when a minion is summoned in the shop.)
    expect(sym.attack).toBe(1 + 2); // 3
    expect(sym.health).toBe(1 + 2); // 3
  });

  it('a Mama Bear triple pays its Gilded base plus every copy growth (R-GILD-SUM-02) — no reset, no double', () => {
    // Two Mama Bears at summonBonus 6 and 3 + a fresh one. Since 2026-12-01 (R-GILD-SUM-02, Battlegrounds logic) the
    // golden pays +4/+4 (its Gilded base) + 6 + 3 earned = +13/+13. Mama Bear reads (base + accrual) x golden, so it
    // stores HALF the summed accrual (4.5). It used to keep the highest copy (6), which the x2 read doubled to +16.
    let s: RunState = {
      ...createRun(1), embers: 3,
      hand: [
        { uid: 'm1', cardId: 'mamabear', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false, summonBonus: 6 },
        { uid: 'm2', cardId: 'mamabear', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false, summonBonus: 3 },
      ],
      shop: [{ uid: 'x', cardId: 'mamabear' }],
    };
    s = reduce(s, { type: 'buy', uid: 'x' }); // the 3rd copy completes the triple
    const golden = s.hand.find((c) => c.cardId === 'mamabear' && c.golden)!;
    expect(golden.summonBonus).toBe(4.5); // (6 + 3 + 0) / 2: never reset, never doubled
    // Played, it grants (base 2 + accrual 4.5) × 2 golden = +13/+13 to the next Beast played.
    s = reduce(s, { type: 'play', uid: golden.uid }); // golden Mama Bear → board
    s = { ...s, hand: [{ uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }] };
    s = reduce(s, { type: 'play', uid: 'a' });
    expect(s.board.find((c) => c.uid === 'a')!.attack).toBe(1 + 13);
  });

  it('Sea Urchin Battlecry offers a Discover of Beasts only (up to tavern tier)', () => {
    // Pool mixes Beasts + a Dragon (cleric); the Discover must offer only Beasts.
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 0, shop: [], board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      pool: { alley: 5, pack: 5, kennel: 5, raptor: 5, cleric: 5 },
      hand: [{ uid: 'u', cardId: 'seaurchin', tribe: 'beast', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'u' });
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      const def = CARD_INDEX[id]!;
      expect(def.tribe === 'beast' || def.tribe2 === 'beast').toBe(true); // cleric (Dragon) is never offered
    }
  });

  it('Key Findings Discovers from your CURRENT tier ONLY, not up-to-tier (owner 2026-07-09)', () => {
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 5, shop: [], board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      // Pool spans tiers: tier-1 (alley, frontdrake) + tier-4 (guel, monk, blaster, arenaheckler).
      pool: { alley: 5, frontdrake: 5, guel: 5, monk: 5, blaster: 5, arenaheckler: 5 },
      hand: [{ uid: 'k', cardId: 'keyfindings', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'k' });
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      expect(CARD_INDEX[id]!.tier).toBe(4); // exactly your tier — never a lower-tier minion
    }
  });

  it('a pending Discover blocks other board actions until resolved (B2 minimize safety)', () => {
    const base: RunState = {
      ...createRun(1), embers: 5, discover: ['alley', 'raptor', 'pack'],
      shop: [{ uid: 'x', cardId: 'gnash' }],
    };
    // Buy / roll are no-ops while a Discover is pending (same state ref) — inspecting can't invalidate it.
    expect(reduce(base, { type: 'roll' })).toBe(base);
    expect(reduce(base, { type: 'buy', uid: 'x' })).toBe(base);
    // The resolving action still works.
    const s = reduce(base, { type: 'discover', index: 0 });
    expect(s.discover).toBeUndefined();
    expect(s.hand.some((c) => c.cardId === 'alley')).toBe(true);
  });

  it('Sea Urchin cannot Discover itself', () => {
    // Pool is all Beasts INCLUDING Sea Urchin — the Discover must still never offer another Sea Urchin.
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 0, shop: [], board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      pool: { seaurchin: 5, raptor: 5, gryphon: 5, alley: 5, pack: 5 },
      hand: [{ uid: 'u', cardId: 'seaurchin', tribe: 'beast', attack: 4, health: 4, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'u' });
    expect(s.discover?.length).toBeGreaterThan(0);
    expect(s.discover).not.toContain('seaurchin'); // the source is excluded from its own Discover
  });

  it('card-driven Discover weighs every tier evenly; only the golden reward (topTierFirst) peeks the top tier', () => {
    // Three Tier-2 cards (pack/shaper beasts + hoarder neutral) give a 3-card top tier; alley (T1) is the low
    // control. The OLD floor-walk showed ONLY the top tier; now a card Discover weighs every tier ≤ target evenly.
    const pool = { pack: 9, shaper: 9, hoarder: 9, alley: 9 };
    const base: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], pool,
    };
    // Sea Urchin at tavern tier 2 → uniform up to 2: the Tier-1 beast IS offered across seeds.
    let urchinLowSeen = false;
    for (let seed = 1; seed <= 50 && !urchinLowSeen; seed++) {
      const s = reduce(
        { ...base, tier: 2, rngCursor: seed, hand: [{ uid: 'u', cardId: 'seaurchin', tribe: 'beast', attack: 4, health: 4, keywords: [], golden: false }] },
        { type: 'play', uid: 'u' },
      );
      if ((s.discover ?? []).includes('alley')) urchinLowSeen = true;
    }
    expect(urchinLowSeen).toBe(true); // a Tier-1 beast IS offered → the high-tier floor-walk is gone

    // Golden/triple reward (discoverspell) at tier 1 → peeks tier 2 (topTierFirst): never drops below the top.
    const goldTiers = new Set<number>();
    for (let seed = 1; seed <= 50; seed++) {
      const s = reduce(
        { ...base, tier: 1, rngCursor: seed, hand: [{ uid: 'd', cardId: 'discoverspell', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] },
        { type: 'play', uid: 'd' },
      );
      for (const id of s.discover ?? []) goldTiers.add(CARD_INDEX[id]!.tier);
    }
    expect([...goldTiers]).toEqual([2]); // exclusively the peeked (top) tier — the reward keeps its bias
  });

  it('Tribe Portal Discovers a minion of your most common board tribe', () => {
    // Board is Beast-dominant (2 Beasts vs 1 Dragon) → the Discover offers only Beasts.
    let s: RunState = {
      ...createRun(1), tier: 4, embers: 0, shop: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      pool: { alley: 5, pack: 5, cleric: 5, knit: 5 },
      board: [
        { uid: 'b1', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b2', cardId: 'pack', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false },
        { uid: 'd1', cardId: 'cleric', tribe: 'dragon', attack: 3, health: 4, keywords: [], golden: false },
      ],
      hand: [{ uid: 'sp', cardId: 'tribeportal', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      const def = CARD_INDEX[id]!;
      expect(def.tribe === 'beast' || def.tribe2 === 'beast').toBe(true);
    }
  });

  it('Corpse Board Discovers a Deathrattle minion only', () => {
    // Pool mixes Deathrattle minions (pack, manasaber) with non-Deathrattle ones (alley, cleric).
    let s: RunState = {
      ...createRun(1), tier: 5, embers: 0, shop: [], board: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      pool: { pack: 5, manasaber: 5, alley: 5, cleric: 5 },
      hand: [{ uid: 'sp', cardId: 'corpseboard', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      const def = CARD_INDEX[id]!;
      expect(def.effects.some((e) => e.on === 'onDeath' && e.do.startsWith('deathrattle'))).toBe(true);
    }
  });

  it('Perfect Vision sets a friendly minion to 20/20', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 4, keywords: ['T'], golden: false }],
      hand: [{ uid: 'sp', cardId: 'perfectvision', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'm' });
    const t = s.board.find((c) => c.uid === 'm')!;
    expect([t.attack, t.health]).toEqual([20, 20]);
  });

  it('Apples (Choose One → this shop) buffs the current offers +2/+4, and a buy bakes it in', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, frozen: false,
      shop: [{ uid: 'x', cardId: 'alley' }, { uid: 'y', cardId: 'pack' }],
      hand: [{ uid: 'sp', cardId: 'apples', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    s = reduce(s, { type: 'chooseOne', index: 0 }); // "Give this shop +2/+4" (owner reprice 2026-08-28)
    expect(s.shop.every((o) => o.atk === 2 && o.hp === 4)).toBe(true); // both offers buffed
    // The offer records the SOURCE (Apples), so the inspect + the bought minion attribute it correctly.
    expect(s.shop[0]!.buffs).toEqual([{ source: 'Apples', attack: 2, health: 4, count: 1 }]);
    s = { ...s, embers: 10 };
    s = reduce(s, { type: 'buy', uid: 'x' }); // Alleycat 1/1 + Apples +2/+4
    const bought = s.hand.find((c) => c.cardId === 'alley')!;
    expect([bought.attack, bought.health]).toEqual([3, 5]);
    expect(bought.buffs).toEqual([{ source: 'Apples', attack: 2, health: 4, count: 1 }]); // NOT a blanket "Fortify"
  });

  it('Fleeting Vigor banks a Start-of-Combat buff applied to the next combat, then spent', () => {
    let s: RunState = {
      ...createRun(1), embers: 0,
      hand: [{ uid: 'sp', cardId: 'fleetingvigor', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.fleetingVigor).toEqual({ attack: 2, health: 1 }); // banked
    s = reduce(s, { type: 'faceOmen' }); // combat: the buff lands on the combat board, then is spent
    // CHOREOGRAPHER PR 8: `initial` is the PRE-Start-of-Combat board and the surge arrives as real `buff`
    // events, so the gain visibly LANDS instead of the fight opening with already-bigger minions. Fold them
    // the way the replay does to read the stats it actually fought with.
    const startSandbag = s.lastCombat?.initial.player.find((m) => m.cardId === 'sandbag');
    expect([startSandbag?.attack, startSandbag?.health]).toEqual([1, 1]); // the pre-surge board
    // Only the OPENING block (the narration + its buffs, unshifted ahead of the fight) — later in-combat
    // buffs target the same minion and would otherwise be counted as part of the surge.
    const events = s.lastCombat?.events ?? [];
    const openingEnd = events.findIndex((e) => e.type !== 'sc' && e.type !== 'buff' && e.type !== 'bankedCast');
    const surge = events.slice(0, openingEnd === -1 ? events.length : openingEnd).filter(
      (e): e is Extract<typeof e, { type: 'buff' }> => e.type === 'buff' && e.target === startSandbag?.uid,
    );
    const fought = surge.reduce(
      (acc, e) => ({ attack: acc.attack + e.attack, health: acc.health + e.health }),
      { attack: startSandbag!.attack, health: startSandbag!.health },
    );
    expect([fought.attack, fought.health]).toEqual([3, 2]); // 1/1 + Fleeting Vigor 2/1 — unchanged gameplay
    // …the cast beat opens the sequence (2026-10-07), the narration right behind it…
    expect(s.lastCombat?.events[0]).toMatchObject({ type: 'bankedCast', side: 'player', spellId: 'fleetingvigor' });
    expect(s.lastCombat?.events[1]).toMatchObject({ type: 'sc', text: expect.stringContaining('Fleeting Vigor') });
    // …and the bank stays ARMED through the fight (so the board snapshot captured after End Turn carries it,
    // 2026-10-07), then is spent when the fight settles.
    expect(s.fleetingVigor).toEqual({ attack: 2, health: 1 });
    s = reduce(s, { type: 'settleCombat' });
    expect(s.fleetingVigor).toBeUndefined();
  });

  it('undeadBuyBonus applies the run-wide undead Attack bonus to any new Undead (universalTribe counts)', () => {
    const s = { ...createRun(1), undeadBuyAtk: 3 };
    expect(undeadBuyBonus(s, CARD_INDEX.spore!)).toBe(3); // Undead
    expect(undeadBuyBonus(s, CARD_INDEX.symbioticattachment!)).toBe(3); // universalTribe counts as Undead
    expect(undeadBuyBonus(s, CARD_INDEX.kennel!)).toBe(0); // Beast — not Undead
  });

  it('a Discovered Undead carries the run-wide undead Attack bonus (undeadBuyAtk), like a buy', () => {
    let s: RunState = { ...createRun(1), undeadBuyAtk: 3, discover: ['spore'] };
    s = reduce(s, { type: 'discover', index: 0 });
    const got = s.hand.find((c) => c.cardId === 'spore')!;
    expect(got.attack).toBe(2 + 3); // Sporeling base 2 + undeadBuyAtk 3
    expect(got.health).toBe(1); // Health unaffected (Sporeling is a 2/1)
  });

  it("Sporeling's Deathrattle procs on every Battlecry you trigger in the shop — and counts toward the Deathrattle tally", () => {
    let s: RunState = createRun(1);
    s.board = [{ uid: 'sp', cardId: 'spore', tribe: 'undead', attack: 2, health: 1, keywords: [], golden: false }];
    s.hand = [{ uid: 'h1', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }];
    s = reduce(s, { type: 'play', uid: 'h1' }); // Alleycat's Battlecry fires → Sporeling's rattle procs
    const spore = s.board.find((c) => c.uid === 'sp')!;
    expect([spore.attack, spore.health]).toEqual([3, 2]); // fed the board (incl. itself) +1/+1
    expect(s.board.find((c) => c.cardId === 'alley')!.attack).toBe(2); // Alleycat got it too (1 → 2)
    expect(s.deathrattlesTriggered).toBe(1); // the proc counts as a played Deathrattle (feeds Grim)
  });

  it("Heckbinder's Fodder aura is LIVE: new Fodder reads +3/+3 while it's on the board, back to base once it's gone", () => {
    const s: RunState = createRun(1);
    s.board = [{ uid: 'hb', cardId: 'heckbinder', tribe: 'demon', attack: 3, health: 3, keywords: ['M'], golden: false }];
    expect(cardBuff(s, 'fred')).toEqual({ attack: 3, health: 3 });
    // Golden doubles; a welded host (fodderAuraBonus) counts the same way.
    s.board = [{ uid: 'host', cardId: 'drone', tribe: 'mech', attack: 5, health: 5, keywords: [], golden: false, fodderAuraBonus: { attack: 3, health: 3 } }];
    expect(cardBuff(s, 'fred')).toEqual({ attack: 3, health: 3 });
    s.board = []; // aura leaves with the body — future Fodder is back to base
    expect(cardBuff(s, 'fred')).toEqual({ attack: 0, health: 0 });
    expect(cardBuff(s, 'alley')).toEqual({ attack: 0, health: 0 }); // non-Fodder never reads the aura
  });

  it('Chaos hero power grants a token at the START of every 5th turn, tripling it on the spot', () => {
    let s: RunState = {
      ...createRun(1, 'chaos'),
      wave: 4, phase: 'combat', // resolveCombat → advanceCombat → wave 5 → Chaos grants the 3rd token
      board: [],
      hand: [
        { uid: 't1', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M'], golden: false },
        { uid: 't2', cardId: 'symbioticattachment', tribe: 'neutral', attack: 1, health: 1, keywords: ['M'], golden: false },
      ],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.wave).toBe(5); // start of the 5th turn
    expect(s.hand.filter((c) => c.cardId === 'symbioticattachment' && c.golden)).toHaveLength(1); // 3 → 1 golden, now
    expect(s.hand.filter((c) => c.cardId === 'symbioticattachment' && !c.golden)).toHaveLength(0);
    expect(s.chaosGrantSeq).toBeGreaterThan(0); // the grant bumped the UI fly-in signal
    expect(s.chaosGrantUid).toBeDefined();
  });

  it('Chaos hero power does NOT grant on a non-5th turn', () => {
    let s: RunState = {
      ...createRun(1, 'chaos'),
      wave: 5, phase: 'combat', // → wave 6, not a multiple of 5 → no grant
      board: [], hand: [],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.wave).toBe(6);
    expect(s.hand.filter((c) => c.cardId === 'symbioticattachment')).toHaveLength(0);
  });

  it('Sergeant: every recruit Attack-gain improves its Deathrattle HP grant (+2 per event, golden +4)', () => {
    // The reported bug: two Forsaken Weavers buffing Sergeant on a spell cast are two separate Attack-gain
    // events, so they improve the Deathrattle twice — not once, and not by the Attack amount.
    const sgt: BoardCard = { uid: 'sg', cardId: 'sergeant', tribe: 'undead', attack: 6, health: 6, keywords: [], golden: false };
    addBuff(sgt, 'Forsaken Weaver', 2, 0); // 1st Weaver → +2
    expect(sgt.hpGrantBonus).toBe(2);
    addBuff(sgt, 'Forsaken Weaver', 2, 0); // 2nd Weaver, same spell → +2 again
    expect(sgt.hpGrantBonus).toBe(4);
    addBuff(sgt, 'Mend', 0, 3); // a Health-only buff is NOT an Attack-gain → no improvement
    expect(sgt.hpGrantBonus).toBe(4);
    // Golden Sergeant improves +4 per event.
    const golden: BoardCard = { uid: 'g', cardId: 'sergeant', tribe: 'undead', attack: 12, health: 12, keywords: [], golden: true };
    addBuff(golden, 'Deathswarmer', 1, 0);
    expect(golden.hpGrantBonus).toBe(4);
  });

  it('Staff of Guel permanently buffs every minion bought from the tavern (+3/+3 since 2026-10-10; +3/+4 from 2026-09-23, +3/+3 before, +2/+2 before that), not Discovered ones', () => {
    let s: RunState = {
      ...createRun(1), embers: 4, board: [],
      shop: [{ uid: 'x', cardId: 'alley' }],
      hand: [{ uid: 'sp', cardId: 'staffofguel', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.tavernBuyBonus).toEqual({ atk: 3, hp: 3 }); // run-wide buy buff, set on cast
    expect(spellDisplayText('staffofguel', 1)).toContain('{{+4/+4}}'); // +3/+3 + 1 spell power, live
    s = reduce(s, { type: 'buy', uid: 'x' }); // Alleycat 1/1 + the run-wide buy buff
    const bought = s.hand.find((c) => c.cardId === 'alley')!;
    expect([bought.attack, bought.health]).toEqual([4, 4]); // 1/1 + 3/3
    // A Discovered minion does NOT get it (tavern purchases only).
    s = reduce({ ...s, discover: ['sandbag'] }, { type: 'discover', index: 0 });
    const disc = s.hand.find((c) => c.cardId === 'sandbag')!;
    expect([disc.attack, disc.health]).toEqual([0, 4]); // Target Dummy base (0/4), unbuffed
  });

  it('Staff of Guel also enchants Fodder run-wide (Demons eat bigger Fodder); no double on a bought Fodder', () => {
    let s: RunState = {
      ...createRun(1), embers: 4,
      board: [{ uid: 'bf', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: ['FD'], golden: false }],
      shop: [{ uid: 'f', cardId: 'fred' }],
      hand: [{ uid: 'sp', cardId: 'staffofguel', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    // The Fodder type is enchanted run-wide (+3/+3), like Ritualist's End-of-Turn buff…
    expect(s.cardBuffs?.fred).toEqual({ attack: 3, health: 3 });
    // …and Fodder already on the board gets it immediately.
    const onBoard = s.board.find((c) => c.cardId === 'fred')!;
    expect([onBoard.attack, onBoard.health]).toEqual([4, 4]);
    // Buying a Fodder applies the Staff buff ONCE (via the enchant), not twice.
    s = reduce(s, { type: 'buy', uid: 'f' });
    const bought = s.hand.find((c) => c.cardId === 'fred')!;
    expect([bought.attack, bought.health]).toEqual([4, 4]); // 1/1 + 3/3, not +6/+6
  });

  it('Undead Army completes a triple (its conjured copies are checked, not just minion plays)', () => {
    let s: RunState = {
      ...createRun(1), tier: 3, embers: 0, board: [],
      tribes: ['undead'],
      pool: { spore: 5 }, // the only buyable Undead → Undead Army deterministically conjures 2 Sporelings
      hand: [
        { uid: 'k', cardId: 'spore', tribe: 'undead', attack: 5, health: 1, keywords: [], golden: false },
        { uid: 'sp', cardId: 'undeadarmy', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    // 1 in hand + 2 conjured = 3 → combine into one golden Sporeling, no stragglers left.
    const all = [...s.hand, ...s.board];
    expect(all.find((c) => c.cardId === 'spore' && c.golden)).toBeDefined();
    expect(all.filter((c) => c.cardId === 'spore' && !c.golden)).toHaveLength(0);
  });

  it('Sprout Discovers a Tier 1 minion; Help Wanted Discovers a Battlecry minion', () => {
    const sprout = castOnBoard('sprout', []);
    expect(sprout.discover).toBeDefined();
    for (const id of sprout.discover!) expect(CARD_INDEX[id]!.tier).toBe(1);
    let s: RunState = {
      ...createRun(1), tier: 6, embers: 0, shop: [], board: [],
      hand: [{ uid: 'sp', cardId: 'helpwanted', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.discover).toBeDefined();
    for (const id of s.discover!) {
      const def = CARD_INDEX[id]!;
      expect(def.effects.some((e) => e.on === 'onPlay') || !!def.chooseOne).toBe(true); // a Battlecry
    }
  });

  it('Lantern of Souls raises the run-wide Undead attack bonus', () => {
    const s = castOnBoard('lanternofsouls', []);
    expect(s.undeadAttackBonus).toBe(5); // +5 since 2026-09-14 (was +3)
    expect(s.undeadHealthBonus).toBe(0); // no spell power → a pure Attack buff
    // A second cast stacks.
    const s2 = castOnBoard('lanternofsouls', []);
    let t: RunState = { ...s2, hand: [{ uid: 'sp2', cardId: 'lanternofsouls', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    t = reduce(t, { type: 'play', uid: 'sp2' });
    expect(t.undeadAttackBonus).toBe(10);
  });

  it('Lantern of Souls scales with spell power (+6/+1 at +1) and the card shows it', () => {
    // Rohan amplifies +1 at wave 1 → base +5 Attack becomes +6 Attack / +1 Health.
    const s = castOnBoard('lanternofsouls', [], undefined, undefined, 1);
    expect(s.undeadAttackBonus).toBe(6);
    expect(s.undeadHealthBonus).toBe(1);
    // The card text reflects the live value (green {{…}}); the base shows just +5 Attack.
    expect(spellDisplayText('lanternofsouls', 0)).toBe('Give your **Undead Aura** **+5 Attack**.');
    expect(spellDisplayText('lanternofsouls', 1)).toContain('{{+6/+1}}');
    expect(spellDisplayText('lanternofsouls', 0, 0, 1), 'owner example: +0/+1 spell power reads +5/+1').toBe('Give your **Undead Aura** **{{+5/+1}}**.');
    expect(spellDisplayText('lanternofsouls', 1, 0, 0), 'Attack-only power keeps the Attack wording').toBe('Give your **Undead Aura** **{{+6 Attack}}**.');
  });

  it('Mend SETS Armor to 5 — a floor, never a shave (owner rework 2026-08-07)', () => {
    const hand = [{ uid: 'sp', cardId: 'mend', tribe: 'neutral' as const, attack: 0, health: 1, keywords: [], golden: false }];
    // Below the floor → raised to exactly 5 (not +5).
    let s: RunState = { ...createRun(1), armor: 1, shop: [], board: [], hand: [...hand] };
    s = reduce(s, { type: 'play', uid: 'sp' }); // untargeted
    expect(s.armor).toBe(5);
    expect(s.hand.some((c) => c.cardId === 'mend')).toBe(false); // consumed
    // Above the floor → the cast fizzles (kept in hand) and Armor is NOT shaved down to 5.
    let t: RunState = { ...createRun(1), armor: 7, shop: [], board: [], hand: [...hand] };
    t = reduce(t, { type: 'play', uid: 'sp' });
    expect(t.armor).toBe(7);
    expect(t.hand.some((c) => c.cardId === 'mend'), 'a no-op cast is refused, spell kept').toBe(true);
  });
  it('Undead Army conjures 2 copies of one random Undead to the hand', () => {
    // A run always has all 5 tribes active today, so Undead is buyable.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'sp', cardId: 'undeadarmy', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    const conjured = s.hand.filter((c) => c.cardId !== 'undeadarmy');
    expect(conjured.length).toBe(2); // two copies
    expect(conjured[0]!.cardId).toBe(conjured[1]!.cardId); // …of the SAME card
    const def = CARD_INDEX[conjured[0]!.cardId]!;
    expect(def.tribe === 'undead' || def.tribe2 === 'undead').toBe(true); // an Undead
  });

  it('Lasso steals a random minion from the tavern into the hand (KEPT on an empty shop)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, board: [],
      shop: [{ uid: 'o1', cardId: 'alley' }, { uid: 'o2', cardId: 'alley' }],
      hand: [{ uid: 'sp', cardId: 'lasso', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    expect(s.shop.length).toBe(1); // one offer was removed from the tavern
    expect(s.hand.some((c) => c.cardId === 'alley')).toBe(true); // …and landed in the hand (free)
    expect(s.hand.some((c) => c.cardId === 'lasso')).toBe(false); // the spell is consumed
    // Empty shop → the spell is REFUSED and kept in hand. This flipped on 2026-08-03 (owner: "if a spell is
    // unusable, it should fail to be used"): it used to be consumed for nothing, which is never a play anyone
    // would choose. See `spellFizzle.ts`.
    let empty: RunState = {
      ...createRun(1), embers: 0, board: [], shop: [],
      hand: [{ uid: 'sp', cardId: 'lasso', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    empty = reduce(empty, { type: 'play', uid: 'sp' });
    expect(empty.hand.some((c) => c.cardId === 'lasso')).toBe(true); // kept — nothing to steal
  });

  it("Warden's Aegis gives a board minion a permanent Ward for 3 Gold, spending the wave charge", () => {
    let s: RunState = {
      ...createRun(1, 'warden'),
      embers: 5,
      heroReady: true,
      board: [{ uid: 'x', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [],
    };
    s = reduce(s, { type: 'heroPower', uid: 'x' }); // Aegis → Ward (DS)
    expect(s.board[0]!.keywords).toContain('DS');
    expect(s.embers).toBe(2); // 5 − 3 Gold (owner rework 2026-09-14; was 4)
    expect(s.heroReady).toBe(false);
    // An already-Warded target is a LEGAL use (owner 2026-09-14): the Ward half adds nothing, the +5 Attack
    // still lands on every Warded minion, and the Gold + charge are spent.
    s = { ...s, embers: 6, heroReady: true }; // refill: 2 Gold left after the first use would refuse on price, not on the rule
    const before = { embers: s.embers, attack: s.board[0]!.attack };
    s = reduce(s, { type: 'heroPower', uid: 'x' });
    expect(s.embers).toBe(before.embers - 3);
    expect(s.board[0]!.attack).toBe(before.attack + 5);
    expect(s.heroReady).toBe(false);
  });

  it('spells never triple (three copies stay separate)', () => {
    const spell = (uid: string) => ({ uid, cardId: 'spiritfire', tribe: 'neutral' as const, attack: 0, health: 1, keywords: [], golden: false });
    let s: RunState = { ...createRun(1), embers: 3, hand: [spell('a'), spell('b'), spell('c')], shop: [{ uid: 'x', cardId: 'alley' }] };
    s = reduce(s, { type: 'buy', uid: 'x' }); // buying a minion runs checkTriples
    expect(s.hand.filter((c) => c.cardId === 'spiritfire').length).toBe(3); // not combined
    expect(s.hand.some((c) => c.cardId === 'spiritfire' && c.golden)).toBe(false);
  });

  it('spells cannot be sold', () => {
    const s: RunState = { ...createRun(1), embers: 0, hand: [{ uid: 'a', cardId: 'spiritfire', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    const after = reduce(s, { type: 'sell', uid: 'a' });
    expect(after.embers).toBe(0); // no +1
    expect(after.hand.some((c) => c.cardId === 'spiritfire')).toBe(true); // stays in hand
  });

  const threeSandbags = (): RunState => {
    const mk = (uid: string): BoardCard => ({
      uid, cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false,
    });
    let s: RunState = { ...createRun(1), embers: 0, board: [], shop: [], hand: [mk('a'), mk('b'), mk('c')] };
    s = reduce(s, { type: 'play', uid: 'a' });
    s = reduce(s, { type: 'play', uid: 'b' });
    s = reduce(s, { type: 'play', uid: 'c' }); // the third completes the triple
    return s;
  };

  it('three copies combine into a golden 2x minion in hand — no Discover yet', () => {
    const s = threeSandbags();
    const golden = [...s.board, ...s.hand].find((c) => c.golden);
    expect(golden?.cardId).toBe('sandbag');
    expect(golden?.attack).toBe(0); // 0 × 2
    expect(golden?.health).toBe(8); // 4 × 2 (base stats doubled)
    expect([...s.board, ...s.hand].filter((c) => c.cardId === 'sandbag' && !c.golden).length).toBe(0);
    expect(s.discover).toBeUndefined(); // the Discover comes from the spell, not the triple
  });

  it('playing the golden grants a Discover spell; playing that spell opens the Discover', () => {
    let s = threeSandbags();
    const golden = s.hand.find((c) => c.golden)!;
    s = reduce(s, { type: 'play', uid: golden.uid }); // golden → board + Discover spell to hand
    const spell = s.hand.find((c) => c.cardId === 'discoverspell');
    expect(spell).toBeDefined();
    expect(s.discover).toBeUndefined(); // not until the spell is played
    s = reduce(s, { type: 'play', uid: spell!.uid });
    expect(s.discover?.length).toBe(3);
    expect(s.hand.some((c) => c.cardId === 'discoverspell')).toBe(false); // spell consumed, no board slot
  });

  it('a triple-reward Discover freezes its tier at grant — taverning up in hand does not inflate it', () => {
    let s: RunState = {
      ...createRun(1), tier: 2,
      hand: [{ uid: 'ds', cardId: 'discoverspell', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false, grantedTier: 2 }],
    };
    s = { ...s, tier: 4 }; // tavern up AFTER the grant — grantedTier stays 2
    s = reduce(s, { type: 'play', uid: 'ds' });
    expect(s.discover?.length).toBe(3);
    const tiers = s.discover!.map((id) => CARD_INDEX[id]!.tier);
    expect(Math.max(...tiers)).toBe(3); // grantedTier(2) + 1 = 3, NOT the live tier(4) + 1 = 5
  });

  it('Discover adds the chosen card to the hand and clears the offer', () => {
    let s: RunState = { ...createRun(1), hand: [], discover: ['frontdrake', 'cleric', 'weaver'] };
    s = reduce(s, { type: 'discover', index: 1 });
    expect(s.hand.some((c) => c.cardId === 'cleric')).toBe(true);
    expect(s.discover).toBeUndefined();
  });

  it('a golden minion bakes its Battlecry in at doubled magnitude', () => {
    let s: RunState = {
      ...createRun(1),
      embers: 0,
      shop: [],
      board: [{ uid: 'w', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: ['SC'], golden: false }],
      hand: [{ uid: 'gc', cardId: 'cleric', tribe: 'dragon', attack: 2, health: 6, keywords: [], golden: true }],
    };
    s = reduce(s, { type: 'play', uid: 'gc' }); // golden Hoard Cleric: Dragons +6/+6 (doubled)
    expect(s.board.find((c) => c.cardId === 'frontdrake')?.attack).toBe(8); // 2 + 6
    expect(s.board.find((c) => c.cardId === 'frontdrake')?.health).toBe(7); // 1 + 6
  });

  it('a run draws 5 distinct tribes and the shop only offers them (+ neutral)', () => {
    const s = createRun(7);
    expect(s.tribes.length).toBe(5);
    expect(new Set(s.tribes).size).toBe(5);
    const allowed = new Set<string>([...s.tribes, 'neutral']);
    for (const offer of s.shop) {
      expect(allowed.has(CARD_INDEX[offer.cardId]!.tribe)).toBe(true);
    }
  });

  it('selling adds embers even at the turn income (no max-embers cap)', () => {
    let s: RunState = {
      ...createRun(1), // embers 3 == maxEmbers 3 (start of turn)
      board: [{ uid: 'x', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false }],
    };
    expect(s.embers).toBe(3);
    s = reduce(s, { type: 'sell', uid: 'x' });
    expect(s.embers).toBe(4); // +1, uncapped (previously capped at maxEmbers → bug)
  });

  it('Hoarder sells for a flat 2 Gold (golden 4)', () => {
    let s: RunState = {
      ...createRun(1), wave: 5, embers: 0,
      board: [{ uid: 'h', cardId: 'hoarder', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'sell', uid: 'h' });
    expect(s.embers).toBe(2);
    let g: RunState = {
      ...createRun(1), wave: 5, embers: 0,
      board: [{ uid: 'h', cardId: 'hoarder', tribe: 'neutral', attack: 4, health: 4, keywords: [], golden: true }],
    };
    g = reduce(g, { type: 'sell', uid: 'h' });
    expect(g.embers).toBe(4); // golden sells for 4
  });

  it("Hoarder's Battlecry banks bonus Gold for next turn (golden 2×)", () => {
    let s: RunState = {
      ...createRun(1), embers: 0, board: [],
      hand: [{ uid: 'h', cardId: 'hoarder', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'h' });
    expect(s.bonusEmbersNextTurn).toBe(1); // banked +1 for next turn
    let g: RunState = {
      ...createRun(1), embers: 0, board: [],
      hand: [{ uid: 'h', cardId: 'hoarder', tribe: 'neutral', attack: 4, health: 4, keywords: [], golden: true }],
    };
    g = reduce(g, { type: 'play', uid: 'h' });
    expect(g.bonusEmbersNextTurn).toBe(2); // golden banks 2
  });

  it('Robin banks +1 Gold for NEXT turn per minion sold (stacks; other heroes do not)', () => {
    let s: RunState = {
      ...createRun(1, 'robin'),
      board: [
        { uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'c', cardId: 'frontdrake', tribe: 'dragon', attack: 1, health: 1, keywords: [], golden: false },
      ],
    };
    for (const uid of ['a', 'b', 'c']) s = reduce(s, { type: 'sell', uid });
    expect(s.bonusEmbersNextTurn).toBe(3); // each sell banks +1 for next turn (consumed + reset at turn start, like Hoarder)
    // A non-Robin hero banks nothing from the same sells.
    let w: RunState = {
      ...createRun(1, 'warden'),
      board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
    };
    w = reduce(w, { type: 'sell', uid: 'a' });
    expect(w.bonusEmbersNextTurn ?? 0).toBe(0);
  });

  it('Black Belt Brian Battlecry Discovers a spell — 3 spell ids offered', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'bb', cardId: 'blackbelt', tribe: 'neutral', attack: 3, health: 5, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'bb' });
    expect(s.discover?.length).toBe(3);
    for (const id of s.discover!) expect(CARD_INDEX[id]!.spell).toBe(true); // every offer is a spell
    expect(new Set(s.discover).size).toBe(3); // distinct
  });

  it('a golden Black Belt Brian Discovers TWICE — each pick re-opens a fresh spell Discover', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [{ uid: 'bb', cardId: 'blackbelt', tribe: 'neutral', attack: 6, health: 10, keywords: [], golden: true }],
    };
    s = reduce(s, { type: 'play', uid: 'bb' });
    expect(s.discover?.length).toBe(3); // the first Discover is open
    expect(s.discoverQueue).toEqual([{ kind: 'spell' }]); // a second spell Discover is queued
    s = reduce(s, { type: 'discover', index: 0 }); // pick the first spell
    expect(s.discover?.length).toBe(3); // the second Discover opened from the queue
    expect(s.discoverQueue).toEqual([]); // queue drained
    s = reduce(s, { type: 'discover', index: 0 }); // pick the second spell
    expect(s.discover).toBeUndefined(); // both done
    const handSpells = s.hand.filter((c) => CARD_INDEX[c.cardId]?.spell);
    expect(handSpells.length).toBe(2); // two spells Discovered into the hand
  });

  it('Drakko the Drummer makes a played Black Belt Brian Discover 2 spells (sequential, via the queue)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false }],
      hand: [{ uid: 'bb', cardId: 'blackbelt', tribe: 'neutral', attack: 3, health: 5, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'bb' }); // Brian's Battlecry fires twice (Drakko) → 2 spell Discovers
    expect(s.discover?.length).toBe(3); // first Discover open
    expect(s.discoverQueue).toEqual([{ kind: 'spell' }]); // second Discover queued by the doubled Battlecry
    s = reduce(s, { type: 'discover', index: 0 });
    expect(s.discover?.length).toBe(3); // second Discover opened from the queue
    s = reduce(s, { type: 'discover', index: 0 });
    expect(s.discover).toBeUndefined(); // both resolved
    expect(s.hand.filter((c) => CARD_INDEX[c.cardId]?.spell).length).toBe(2); // two spells in hand
  });

  it('a golden Black Belt Brian + Drakko the Drummer Discovers 4 spells', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false }],
      hand: [{ uid: 'bb', cardId: 'blackbelt', tribe: 'neutral', attack: 6, health: 10, keywords: [], golden: true }],
    };
    // Fires twice (Drakko); each fire queues 1 base + 1 golden spell Discover → 4 total (1 open, 3 queued).
    s = reduce(s, { type: 'play', uid: 'bb' });
    expect(s.discover?.length).toBe(3);
    expect(s.discoverQueue?.length).toBe(3);
    for (let i = 0; i < 4 && s.discover; i++) s = reduce(s, { type: 'discover', index: 0 });
    expect(s.discover).toBeUndefined();
    expect(s.discoverQueue).toEqual([]);
    expect(s.hand.filter((c) => CARD_INDEX[c.cardId]?.spell).length).toBe(4);
  });

  it('a Battlecry minion fires twice with a Drummer — observable via Soulfeeder scheduling double Fodder', () => {
    // Soulfeeder's Shout schedules 1 Fodder per shop; with a Drakko the Drummer out it fires twice → 2 per shop.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false }],
      hand: [{ uid: 'sf', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }],
      pendingTavern: [],
    };
    s = reduce(s, { type: 'play', uid: 'sf' });
    expect(s.fodderSchedule).toEqual([2]); // fired twice → 1 Fodder ×2 for the next shop
  });

  it('Yazzus does NOT multiply Help Wanted — Discover spells are untargeted (one Discover, nothing queued)', () => {
    const cast = (yazzGolden?: boolean): RunState => {
      const s: RunState = {
        ...createRun(1), embers: 0, shop: [], tier: 4,
        board: [{ uid: 'y', cardId: 'yazzus', tribe: 'neutral', attack: 6, health: 8, keywords: [], golden: !!yazzGolden }],
        hand: [{ uid: 'hw', cardId: 'helpwanted', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      };
      return reduce(s, { type: 'play', uid: 'hw' });
    };
    for (const golden of [false, true]) {
      const s = cast(golden);
      expect(s.discover?.length).toBe(3); // a single Discover opens
      expect(s.discoverQueue ?? []).toEqual([]); // nothing queued — Yazzus only multiplies aimed spells
    }
  });

  it('Yazzus does NOT multiply Triple Reward — it opens only one Discover', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], tier: 3,
      board: [{ uid: 'y', cardId: 'yazzus', tribe: 'neutral', attack: 6, health: 8, keywords: [], golden: true }],
      hand: [{ uid: 'tr', cardId: 'discoverspell', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'tr' });
    expect(s.discover?.length).toBe(3); // a single Discover opens
    expect(s.discoverQueue ?? []).toEqual([]); // nothing queued — Triple Reward isn't a player-cast spell
  });

  it('a golden Hoarder (from a triple) sells for a flat 4 Gold', () => {
    let s: RunState = {
      ...createRun(1), wave: 1, embers: 0, shop: [],
      hand: [
        { uid: 'h1', cardId: 'hoarder', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false },
        { uid: 'h2', cardId: 'hoarder', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false },
        { uid: 'h3', cardId: 'hoarder', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'h1' }); // playing the 3rd completes the triple → golden Hoarder
    const golden = [...s.board, ...s.hand].find((c) => c.cardId === 'hoarder' && c.golden)!;
    const after = reduce({ ...s, embers: 0 }, { type: 'sell', uid: golden.uid });
    expect(after.embers).toBe(4); // golden sells for a flat 4
  });

  it('Yazzus makes an aimed spell resolve twice (golden: three times)', () => {
    // Spirit Fire (+2/+3, targeted) with a Yazzus present resolves 2× → +4/+6 on the target.
    const board = (yazzGolden?: boolean): BoardCard[] => [
      { uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
      { uid: 'y', cardId: 'yazzus', tribe: 'neutral', attack: 6, health: 8, keywords: [], golden: !!yazzGolden },
    ];
    const cast = (yazzGolden?: boolean): RunState => {
      let s: RunState = {
        ...createRun(1), embers: 0, shop: [], board: board(yazzGolden),
        hand: [{ uid: 'sf', cardId: 'spiritfire', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      };
      s = reduce(s, { type: 'play', uid: 'sf', targetUid: 'm' });
      return s;
    };
    const two = cast(false).board.find((c) => c.uid === 'm')!;
    expect([two.attack, two.health]).toEqual([13, 13]); // 1/1 + (6/6 × 2)
    const three = cast(true).board.find((c) => c.uid === 'm')!;
    expect([three.attack, three.health]).toEqual([19, 19]); // 1/1 + (6/6 × 3)
    expect(cast(false).spellsCast).toBe(2); // the effect (and tally) repeats per Yazzus multiplier
  });

  it('Yazzus does NOT multiply an untargeted board spell (Growth resolves once)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 'y', cardId: 'yazzus', tribe: 'neutral', attack: 6, health: 8, keywords: [], golden: false },
      ],
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([2, 2]); // 1/1 + 1/1 ONCE — Yazzus ignores untargeted spells
    expect(s.spellsCast).toBe(1);
  });

  it('without a Yazzus a spell resolves once', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [{ uid: 'm', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' });
    const m = s.board.find((c) => c.uid === 'm')!;
    expect([m.attack, m.health]).toEqual([2, 2]); // 1/1 + 1/1 once
  });

  it('tripling sums every copy stat change onto the Gilded base (R-GILD-STATS-01) and unions keywords', () => {
    const mk = (uid: string, attack: number, health: number, keywords: ('V' | 'T')[]): BoardCard => ({
      uid, cardId: 'sandbag', tribe: 'neutral', attack, health, keywords, golden: false,
    });
    // Base 0/4. 1/1 Venomous · 2/3 · 1/3: Attack changes +1 +2 +1 = +4; Health changes -3 -1 -1 = -5, ignored.
    // → 0/8 + 4/0 = 4/8 Venomous (was 3/6: the two best copies, below the Gilded base).
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], board: [],
      hand: [mk('a', 1, 1, ['V']), mk('b', 2, 3, []), mk('c', 1, 3, [])],
    };
    s = reduce(s, { type: 'play', uid: 'a' });
    s = reduce(s, { type: 'play', uid: 'b' });
    s = reduce(s, { type: 'play', uid: 'c' });
    const golden = [...s.board, ...s.hand].find((c) => c.golden)!;
    expect(golden.attack).toBe(4); // 0 x 2 + (1 + 2 + 1)
    expect(golden.health).toBe(8); // 4 x 2: the net -5 is ignored
    expect(golden.keywords).toContain('V'); // keyword retained across the combine
  });

  it('Drakko the Drummer makes a Battlecry fire twice', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [{ uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false }],
      hand: [{ uid: 'al', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'al' }); // Alleycat Battlecry: summon a Stray → fires twice
    expect(s.board.filter((c) => c.cardId === 'stray').length).toBe(2);
  });

  it('a golden Drakko triples Battlecries', () => {
    // Hoard Cleric (+3/+3 to your OTHER Dragons) — avoids token triples. Golden Drakko fires it 3×, observed
    // on a second Dragon (the Cleric no longer buffs itself).
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: true },
        { uid: 'd2', cardId: 'frontdrake', tribe: 'dragon', attack: 1, health: 3, keywords: ['SC'], golden: false },
      ],
      hand: [{ uid: 'c', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'c' });
    const other = s.board.find((c) => c.uid === 'd2');
    expect([other?.attack, other?.health]).toEqual([10, 12]); // 1/3 + 3×(+3/+3)
  });

  it('multiple Drakkos do NOT stack (still fires twice)', () => {
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [],
      board: [
        { uid: 'd1', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
        { uid: 'd2', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
      ],
      hand: [{ uid: 'al', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'al' }); // two Drakkos → still 2x → 2 Strays
    expect(s.board.filter((c) => c.cardId === 'stray').length).toBe(2);
  });

  it('Drakko hero quest: buying 6 Battlecry minions grants Drakko the Drummer (once per game)', () => {
    let s: RunState = { ...createRun(1, 'drakko'), embers: 99, board: [], hand: [], shop: [] };
    const buyBattlecry = (n: number): void => {
      const uid = `x${n}`;
      s = { ...s, shop: [{ uid, cardId: 'alley' }] }; // Alleycat has a Battlecry
      s = reduce(s, { type: 'buy', uid });
    };
    for (let i = 0; i < 5; i++) buyBattlecry(i);
    expect(s.drakkoBuys).toBe(5);
    expect(s.hand.some((c) => c.cardId === 'drummer')).toBe(false); // not yet
    expect(s.heroPowerSpent).toBe(false);
    buyBattlecry(5); // the 6th completes the quest
    expect(s.drakkoBuys).toBe(6);
    expect(s.hand.some((c) => c.cardId === 'drummer')).toBe(true); // Drakko the Drummer granted
    expect(s.heroPowerSpent).toBe(true); // quest done — stops counting
    // A non-Battlecry buy (Target Dummy) never advances the quest.
    let t: RunState = { ...createRun(1, 'drakko'), embers: 99, board: [], hand: [], shop: [{ uid: 'd', cardId: 'sandbag' }] };
    t = reduce(t, { type: 'buy', uid: 'd' });
    expect(t.drakkoBuys).toBe(0);
  });

  it('a full scripted run is deterministic end to end', () => {
    expect(serialize(playToEnd(999))).toEqual(serialize(playToEnd(999)));
  });

  it('a run reaches game over with a valid score', () => {
    const s = playToEnd(3);
    expect(s.phase).toBe('gameover');
    expect(s.wave).toBeGreaterThanOrEqual(1);
    expect(s.resolve).toBe(0);
  });

  it('save/load round-trips', () => {
    const s = createRun(5);
    expect(serialize(deserialize(serialize(s)))).toEqual(serialize(s));
  });

  it('deserialize heals a save missing later-added fields (heal-by-construction)', () => {
    // Simulate an OLD save: strip fields that shipped after it was written. The former hand-maintained
    // heal list missed exactly these — a missing `history` crashed the HUD's runRecord, a missing
    // `spellCostMod` NaN'd Gold on the first spell buy. The defaults-merge must zero them all.
    const s = createRun(11);
    const raw = JSON.parse(serialize(s)) as Record<string, unknown>;
    delete raw.history;
    delete raw.tavernBuyBonus;
    delete raw.spellCostMod;
    delete raw.freeRolls;
    delete raw.runDamage;
    delete raw.runProcs;
    const healed = deserialize(JSON.stringify(raw));
    expect(healed.history).toEqual([]);
    expect(healed.tavernBuyBonus).toEqual({ atk: 0, hp: 0 });
    expect(healed.spellCostMod).toBe(0);
    expect(healed.freeRolls).toBe(0);
    expect(runRecord(healed)).toEqual({ wins: 0, losses: 0, draws: 0 }); // used to throw
    // What the save DID carry wins the merge…
    expect(healed.seed).toBe(11);
    expect(healed.board).toEqual(s.board);
    expect(healed.shop).toEqual(s.shop);
    // …and a spell buy produces real (non-NaN) Gold.
    if (healed.spell) {
      const after = reduce(healed, { type: 'buy', uid: healed.spell.uid });
      expect(Number.isNaN(after.embers)).toBe(false);
    }
  });

  it('deserialize does NOT grant a pre-Armor save the hero armor (armor heals to 0, not the default)', () => {
    const s = createRun(11);
    const raw = JSON.parse(serialize(s)) as Record<string, unknown>;
    delete raw.armor;
    delete raw.maxArmor;
    const healed = deserialize(JSON.stringify(raw));
    expect(healed.armor).toBe(0);
    expect(healed.maxArmor).toBe(0);
  });

  it('addBuff accumulates per source with a count, and ignores keyword-only (0/0) grants', () => {
    const card: BoardCard = { uid: 'x', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false };
    addBuff(card, 'Spirit Fire', 3, 3);
    addBuff(card, 'Spirit Fire', 3, 3);
    addBuff(card, 'Karwind', 1, 2);
    addBuff(card, 'Plaguebringer', 0, 0); // keyword-only → not listed as a stat buff
    expect([card.attack, card.health]).toEqual([2 + 6 + 1, 1 + 6 + 2]);
    expect(card.buffs).toEqual([
      { source: 'Spirit Fire', attack: 6, health: 6, count: 2 },
      { source: 'Karwind', attack: 1, health: 2, count: 1 },
    ]);
  });

  it('Hunter procs from ANY shop Attack gain — a Growth spell (boundary dispatch)', () => {
    let s: RunState = {
      ...createRun(1), embers: 10, shop: [],
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      board: [
        { uid: 'h', cardId: 'hunter', tribe: 'dragon', attack: 5, health: 7, keywords: [], golden: false },
        { uid: 'a', cardId: 'cleric', tribe: 'dragon', attack: 3, health: 3, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'g' }); // Growth: +1/+1 to the board → Hunter gains Attack → +1/+1 to OTHERS
    const hunter = s.board.find((c) => c.uid === 'h')!;
    const ally = s.board.find((c) => c.uid === 'a')!;
    expect(hunter.attack).toBe(5 + 1); // Growth +1 Attack (Hunter doesn't buff itself)
    expect(ally.health).toBe(3 + 1 + 1); // Growth +1 + Hunter's onGainAttack +1
    expect(ally.attack).toBe(3 + 1 + 1); // Growth +1 + Hunter's +1
    expect(hunter.health).toBe(7 + 1); // Growth +1 only — Hunter excludes itself (no self-loop)
  });

  it('a shop action with no board Attack gain does NOT proc Hunter (Mend heals the hero)', () => {
    let s: RunState = {
      ...createRun(1), embers: 10, shop: [], resolve: 1,
      // Mend heals the hero — it raises no board minion's Attack, so Hunter's reactor must stay silent.
      hand: [{ uid: 'm', cardId: 'mend', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      board: [
        { uid: 'h', cardId: 'hunter', tribe: 'dragon', attack: 5, health: 7, keywords: [], golden: false },
        { uid: 'a', cardId: 'cleric', tribe: 'dragon', attack: 3, health: 3, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'm' });
    const hunter = s.board.find((c) => c.uid === 'h')!;
    const ally = s.board.find((c) => c.uid === 'a')!;
    expect(ally.health).toBe(3); // no Attack gain anywhere → Hunter added nothing
    expect(hunter.health).toBe(7); // unchanged
  });

  it('a Growth spell records its source on the buffed minion (inspect breakdown)', () => {
    let s: RunState = {
      ...createRun(7), embers: 10,
      hand: [{ uid: 'g', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
      board: [{ uid: 'd', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'g' }); // Growth: +1/+1 to the board
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([3, 2]);
    expect(s.board[0]!.buffs).toEqual([{ source: 'Growth', attack: 1, health: 1, count: 1 }]);
  });

  it('Karwind flame-flags the Dragons its battlecry-trigger buffs', () => {
    let s: RunState = {
      ...createRun(7),
      embers: 99,
      board: [
        { uid: 'k', cardId: 'karwind', tribe: 'dragon', attack: 2, health: 12, keywords: [], golden: false },
        { uid: 'd', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false },
      ],
      hand: [{ uid: 'p', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'p' }); // Hoard Cleric's Battlecry → triggers Karwind
    expect(s.karwindFlash).toContain('d');
    expect(s.karwindFlash).toContain('k');
    const dragon = s.board.find((c) => c.uid === 'd')!;
    expect(dragon.buffs?.some((b) => b.source === 'Karwind')).toBe(true);
  });

  it('a triple merges the buff breakdown onto the golden (so it itemizes in inspect)', () => {
    const buffed = (uid: string): BoardCard => {
      const c: BoardCard = { uid, cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false };
      addBuff(c, 'Spirit Fire', 3, 3); // each copy +3/+3 before combining
      return c;
    };
    let s: RunState = { ...createRun(1), board: [], hand: [buffed('a'), buffed('b'), buffed('c')] };
    s = reduce(s, { type: 'play', uid: 'a' }); // 3rd copy lands → triple combines
    const golden = [...s.board, ...s.hand].find((c) => c.golden);
    expect(golden).toBeDefined();
    expect([golden!.attack, golden!.health]).toEqual([9, 17]); // base 0/4 ×2 = 0/8, + every copy's +3/+3
    expect(golden!.buffs).toEqual([{ source: 'Spirit Fire', attack: 9, health: 9, count: 3 }]);
  });

  it('createRun stocks the finite pool with the per-tier quantities', () => {
    const s = createRun(11);
    // Some copies of a T1 neutral may already sit in the opening shop, so pool-remaining + offered = stock.
    const inShop = s.shop.filter((o) => o.cardId === 'sandbag').length;
    expect((s.pool['sandbag'] ?? 0) + inShop).toBe(POOL_QUANTITIES[1]);
    expect(CONFIG.maxTier).toBe(6);
  });

  it('Discover (Triple Reward) only offers cards with copies left — respects the finite pool', () => {
    // Exhaust the pool to a single eligible card; a Discover then can't offer any 0-copy card — the bug
    // that let you exceed a card's stock (e.g. an 8th Grim from a 6-copy pool).
    let s: RunState = { ...createRun(1), tier: 6 };
    const keep = Object.keys(s.pool).find((id) => (CARD_INDEX[id]?.tier ?? 0) >= 5) ?? Object.keys(s.pool)[0]!;
    for (const id of Object.keys(s.pool)) s.pool[id] = id === keep ? 5 : 0;
    s.hand = [{ uid: 'd', cardId: 'discoverspell', tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false }];
    s = reduce(s, { type: 'play', uid: 'd' });
    expect(s.discover).toBeDefined();
    for (const id of s.discover!) expect(s.pool[id]).toBeGreaterThan(0); // never an exhausted (0-copy) card
  });

  it('the finite pool conserves copies across buy / reroll / sell', () => {
    // Total pooled copies = remaining pool + pooled cards held in shop / hand / board (golden = 3).
    // Buying, rerolling and selling only move copies between those buckets — the total is invariant.
    const poolTotal = (s: RunState): number => {
      const owned = (c: BoardCard): number => (c.cardId in s.pool ? (c.golden ? 3 : 1) : 0);
      let total = Object.values(s.pool).reduce((a, b) => a + b, 0);
      for (const o of s.shop) if (o.cardId in s.pool) total += 1;
      for (const c of s.hand) total += owned(c);
      for (const c of s.board) total += owned(c);
      return total;
    };
    let s = createRun(7);
    const initial = poolTotal(s);
    if (s.shop[0]) s = reduce({ ...s, embers: 50 }, { type: 'buy', uid: s.shop[0].uid });
    expect(poolTotal(s)).toBe(initial); // buy: shop → hand
    for (let i = 0; i < 6; i++) s = reduce({ ...s, embers: 50 }, { type: 'roll' });
    expect(poolTotal(s)).toBe(initial); // reroll: discarded offers return, fresh ones drawn
    if (s.hand[0]) s = reduce(s, { type: 'sell', uid: s.hand[0].uid });
    expect(poolTotal(s)).toBe(initial); // sell: held copy → pool
  });

  it('selling a minion returns its copy to the shared pool (a golden returns three)', () => {
    let s: RunState = {
      ...createRun(3),
      board: [{ uid: 'x', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false }],
    };
    const before = s.pool['sandbag'] ?? 0;
    s = reduce(s, { type: 'sell', uid: 'x' });
    expect(s.pool['sandbag']).toBe(before + 1);

    let g: RunState = {
      ...createRun(3),
      board: [{ uid: 'g', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 8, keywords: ['T'], golden: true }],
    };
    const gBefore = g.pool['sandbag'] ?? 0;
    g = reduce(g, { type: 'sell', uid: 'g' });
    expect(g.pool['sandbag']).toBe(gBefore + 3);
  });

  it('a card with no copies left is never offered; a fully exhausted pool offers nothing', () => {
    let s = createRun(5);
    // Drain every pooled card to 0 except the neutral Target Dummy (always T1-eligible).
    const drained: Record<string, number> = {};
    for (const id of Object.keys(s.pool)) drained[id] = id === 'sandbag' ? 5 : 0;
    s = { ...s, pool: drained, shop: [], tier: 1 };
    for (let r = 0; r < 8; r++) {
      s = reduce({ ...s, embers: 50 }, { type: 'roll' });
      expect(s.shop.length).toBeGreaterThan(0);
      for (const offer of s.shop) expect(offer.cardId).toBe('sandbag'); // only the stocked card appears
    }
    const empty: Record<string, number> = {};
    for (const id of Object.keys(s.pool)) empty[id] = 0;
    s = reduce({ ...s, pool: empty, shop: [], embers: 50 }, { type: 'roll' });
    expect(s.shop.length).toBe(0); // nothing left → no offers conjured from an empty pool
  });

  it('faceOmen stashes the odds INPUT; the deferred probe is deterministic (win/draw/lose sum to 1)', () => {
    // Perf audit 2026-08-01 (owner call): the 200-sim probe no longer runs on the End Turn click — faceOmen
    // stashes `lastCombat.oddsInput` and the UI computes in idle time via `computeCombatOdds`. Everything the
    // old inline test asserted must hold of the deferred path, off the same TAG.ODDS stream.
    const setup = (): RunState => ({
      ...createRun(42),
      phase: 'recruit',
      embers: 0,
      shop: [],
      board: [
        { uid: 'a', cardId: 'gnash', tribe: 'beast', attack: 6, health: 6, keywords: [], golden: false },
        { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 2, health: 4, keywords: ['C'], golden: false },
      ],
    });
    const after = reduce(setup(), { type: 'faceOmen' });
    expect(after.lastCombat!.odds, 'faceOmen must NOT compute odds inline any more').toBeUndefined();
    const input = after.lastCombat!.oddsInput!;
    expect(input, 'faceOmen must stash the sim inputs for the deferred probe').toBeDefined();
    const odds = computeCombatOdds(input, setup().seed, 1);
    expect(odds.win + odds.draw + odds.lose).toBeCloseTo(1, 6);
    expect(odds.win).toBeGreaterThanOrEqual(0);
    expect(odds.lose).toBeGreaterThanOrEqual(0);
    // Deterministic: the same seed + wave re-derives identical odds (own RNG stream) — including through a
    // save/load round-trip of the stashed input, which is what a mid-combat resume does.
    expect(computeCombatOdds(JSON.parse(JSON.stringify(input)), setup().seed, 1)).toEqual(odds);
    // Average loss damage: 0 when nothing lost, otherwise a positive, round-capped mean.
    expect(odds.avgLossDamage).toBeGreaterThanOrEqual(0);
    if (odds.lose > 0) expect(odds.avgLossDamage).toBeLessThanOrEqual(lossDamageCap(1));
    else expect(odds.avgLossDamage).toBe(0);
    // Average WIN damage (Fight Recap, owner 2026-09-25): same round cap, 0 when nothing won.
    expect(odds.avgWinDamage).toBeGreaterThanOrEqual(0);
    if (odds.win > 0) expect(odds.avgWinDamage).toBeLessThanOrEqual(lossDamageCap(1));
    else expect(odds.avgWinDamage).toBe(0);
  });
});

describe('hero powers (@game/sim)', () => {
  const mk = (uid: string, attack: number, health: number): BoardCard => ({
    uid, cardId: 'sandbag', tribe: 'neutral', attack, health, keywords: [], golden: false,
  });

  it('createRun defaults to the Warden and accepts a chosen hero', () => {
    expect(createRun(1).heroId).toBe('warden');
    expect(createRun(1, 'indy').heroId).toBe('indy');
    expect(createRun(1).heroPowerSpent).toBe(false);
  });

  it("Warden's Aegis needs 3 Gold and a target — no-op (no charge spent) otherwise", () => {
    // Too little Gold → rejected, charge preserved.
    const poor: RunState = { ...createRun(1, 'warden'), embers: 2, heroReady: true, board: [mk('a', 2, 2)] };
    expect(reduce(poor, { type: 'heroPower', uid: 'a' })).toBe(poor);
    // A missing target → rejected, charge preserved (no Gold spent).
    const noTarget: RunState = { ...createRun(1, 'warden'), embers: 9, heroReady: true, board: [mk('a', 2, 2)] };
    const after = reduce(noTarget, { type: 'heroPower', uid: 'zzz' });
    expect(after).toBe(noTarget);
    // A valid target on a tavern offer is NOT allowed (Aegis is board-only) → rejected.
    let s: RunState = { ...createRun(1, 'warden'), embers: 9, heroReady: true, board: [mk('a', 2, 2)] };
    const offerUid = s.shop[0]!.uid;
    s = reduce(s, { type: 'heroPower', uid: offerUid });
    expect(s.heroReady).toBe(true); // no board minion matched → nothing happened
  });

  it("Indy's Gild doubles a minion's BASE stats (not its buffs), turns it golden, then locks until 75 Gold spent", () => {
    // Target Dummy (base 0/4) buffed to 5/9 by a +5/+5. Gilding doubles the BASE only → 0/4 → 0/8, plus the
    // +5/+5 buff = 5/13 — NOT 10/18 (the old bug that doubled the whole current stat line).
    const buffed: BoardCard = { uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 5, health: 9, keywords: [], golden: false, buffs: [{ source: 'Fortify', attack: 5, health: 5, count: 1 }] };
    let s: RunState = { ...createRun(1, 'indy'), board: [buffed, mk('b', 2, 2)] };
    s = reduce(s, { type: 'heroPower', uid: 'a' });
    expect(s.board[0]!.golden).toBe(true);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([5, 13]); // base 0/4 doubled + the +5/+5 buff kept
    expect(s.board[0]!.buffs).toEqual([{ source: 'Fortify', attack: 5, health: 5, count: 1 }, { source: 'Gild', attack: 0, health: 4, count: 1 }]);
    expect(s.heroPowerSpent).toBe(true);
    expect(s.indyGildRearmAt).toBe(75); // recharges once cumulative goldSpent reaches 75 (owner rebalance 2026-08-07, was 40)
    // Still locked after < 75 Gold spent (recharging the per-wave flag must not re-enable it either).
    s = { ...s, heroReady: true };
    expect(reduce(s, { type: 'heroPower', uid: 'b' })).toBe(s);
  });

  it("Indy's Gild recharges once 75 Gold has been spent, then can gild again", () => {
    // Turn 1 tavern up (tier 1→2 costs 5) then buys — spend past 75 Gold to re-arm the used Gild.
    let s: RunState = {
      ...createRun(1, 'indy'), embers: 100, board: [mk('a', 2, 2), mk('b', 3, 3)],
    };
    s = reduce(s, { type: 'heroPower', uid: 'a' }); // gild the first minion
    expect(s.board[0]!.golden).toBe(true);
    expect(s.heroPowerSpent).toBe(true);
    const spentAtUse = s.goldSpent ?? 0;
    expect(s.indyGildRearmAt).toBe(spentAtUse + 75);
    // Still locked at 74 spent.
    s = { ...s, embers: 100, goldSpent: spentAtUse + 74, heroReady: true };
    expect(reduce(s, { type: 'heroPower', uid: 'b' })).toBe(s);
    // Cross 75 via a real spend (a tavern reroll, 1 Gold) → the charge comes back and a second gild lands.
    s = reduce(s, { type: 'roll' }); // goldSpent += 1 → 75 spent since last use → re-armed
    expect(s.heroPowerSpent).toBe(false);
    expect(s.indyGildRearmAt).toBeUndefined();
    s = reduce(s, { type: 'heroPower', uid: 'b' });
    expect(s.board.find((c) => c.uid === 'b')!.golden).toBe(true);
  });

  it("Indy's Gild no-ops (no charge spent) on an already-golden minion", () => {
    const s: RunState = { ...createRun(1, 'indy'), board: [{ ...mk('a', 3, 4), golden: true }] };
    const after = reduce(s, { type: 'heroPower', uid: 'a' });
    expect(after).toBe(s); // rejected → same reference
    expect(after.heroPowerSpent).toBe(false); // charge preserved for a real target
  });

  it("Myra's Pulse re-fires a friendly minion's Battlecry, once per turn (from turn 3)", () => {
    // Hoard Cleric's Battlecry buffs your OTHER Dragons +3/+3 — observed on a second Dragon beside it.
    const cleric = (): BoardCard => ({
      uid: 'c', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false,
    });
    const other = (): BoardCard => ({
      uid: 'd2', cardId: 'frontdrake', tribe: 'dragon', attack: 1, health: 3, keywords: ['SC'], golden: false,
    });
    let s: RunState = { ...createRun(1, 'myra'), wave: 3, board: [cleric(), other()] }; // Pulse unlocks turn 3
    s = reduce(s, { type: 'heroPower', uid: 'c' });
    expect(s.board[1]!.attack).toBe(4); // 1 + 3
    expect(s.board[1]!.health).toBe(6); // 3 + 3
    expect(s.board[1]!.buffs).toEqual([{ source: 'Hoard Cleric', attack: 3, health: 3, count: 1 }]);
    expect(s.heroReady).toBe(false);
    // Once per turn: a second use this wave is rejected.
    expect(reduce(s, { type: 'heroPower', uid: 'c' })).toBe(s);
  });

  it("Myra's Pulse no-ops (no charge spent) on a minion with no Battlecry", () => {
    const s: RunState = { ...createRun(1, 'myra'), wave: 3, board: [mk('a', 2, 2)] }; // sandbag = vanilla
    const after = reduce(s, { type: 'heroPower', uid: 'a' });
    expect(after).toBe(s); // rejected → same reference
    expect(after.heroReady).toBe(true); // charge preserved
  });

  it("Auctioneer's Pulse is live from TURN 1 (the turn-3 lock was removed, owner 2026-08-22)", () => {
    const cleric = (): BoardCard => ({
      uid: 'c', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false,
    });
    const other = (): BoardCard => ({
      uid: 'd2', cardId: 'frontdrake', tribe: 'dragon', attack: 1, health: 3, keywords: ['SC'], golden: false,
    });
    // Turn 1: the power FIRES — a Battlecry replay spends the charge. (This test used to pin the lock.)
    const w1: RunState = { ...createRun(1, 'myra'), wave: 1, board: [cleric(), other()], heroReady: true };
    const after = reduce(w1, { type: 'heroPower', uid: 'c' });
    expect(after).not.toBe(w1);
    expect(after.heroReady, 'the charge was spent — the power really fired').toBe(false);
    expect(getHero('myra').power.unlockWave).toBeUndefined();
  });

  it("Myra's Pulse can complete a triple — a replayed Battlecry's summon golden-combines", () => {
    // Two Strays already down; replaying Alleycat's Battlecry summons the third → triple → a golden
    // Stray lands in the hand. Regression: hero powers used to skip the triple check entirely, so a
    // power-summoned third copy never combined.
    const s: RunState = {
      ...createRun(1, 'myra'),
      wave: 3,
      board: [
        { uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 's1', cardId: 'stray', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
        { uid: 's2', cardId: 'stray', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false },
      ],
    };
    const after = reduce(s, { type: 'heroPower', uid: 'a' });
    // The three Strays combined → none left loose on the board…
    expect(after.board.filter((c) => c.cardId === 'stray' && !c.golden).length).toBe(0);
    // …and a golden Stray (2/2 = top-two of three 1/1s) is now in the hand.
    const golden = after.hand.find((c) => c.cardId === 'stray' && c.golden);
    expect(golden).toBeDefined();
    expect([golden!.attack, golden!.health]).toEqual([2, 2]);
    expect(after.heroReady).toBe(false); // charge spent
  });

  it("createRun seeds the run with the hero's Resolve (HP)", () => {
    for (const id of ['warden', 'indy', 'myra']) {
      const s = createRun(1, id);
      expect(s.resolve).toBe(getHero(id).resolve);
      expect(s.maxResolve).toBe(getHero(id).resolve);
    }
  });

  it("Djinn's Cadence procs a friendly minion's End of Turn now (once per turn)", () => {
    // Ritualist's End of Turn buffs every Fodder (first trigger +1/+1); Fred is Fodder.
    const board = (): BoardCard[] => [
      { uid: 'r', cardId: 'ritualist', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false },
      { uid: 'f', cardId: 'fred', tribe: 'demon', attack: 1, health: 1, keywords: [], golden: false },
    ];
    let s: RunState = { ...createRun(1, 'djinn'), board: board() };
    s = reduce(s, { type: 'heroPower', uid: 'r' });
    const fred = s.board.find((c) => c.uid === 'f')!;
    expect(fred.attack).toBe(2); // 1 + 1
    expect(fred.health).toBe(2);
    expect(s.heroReady).toBe(false);
    expect(reduce(s, { type: 'heroPower', uid: 'r' })).toBe(s); // once per turn
  });

  it("Djinn's Cadence no-ops (no charge) on a minion with no End of Turn effect", () => {
    const s: RunState = { ...createRun(1, 'djinn'), board: [mk('a', 2, 2)] }; // sandbag = vanilla
    const after = reduce(s, { type: 'heroPower', uid: 'a' });
    expect(after).toBe(s);
    expect(after.heroReady).toBe(true);
  });

  it("Djinn proccing Frontdrake pays off on the proc turn WITHOUT advancing its cadence", () => {
    // eotTick 2 = one shy of every:3, so THIS turn's End of Turn would proc. Djinn fires it now: it conjures
    // a Dragon but must NOT advance the counter (it stays 2, so the natural End of Turn still procs too).
    const f: BoardCard = { uid: 'f', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false, eotTick: 2 };
    let s: RunState = {
      ...createRun(1, 'djinn'), tier: 6, hand: [], board: [f],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], pool: { cleric: 5 },
    };
    s = reduce(s, { type: 'heroPower', uid: 'f' });
    expect(s.hand.map((c) => c.cardId)).toEqual(['cleric']); // granted on the proc turn
    expect(s.board.find((c) => c.uid === 'f')!.eotTick).toBe(2); // cadence NOT advanced by the Djinn replay
  });

  it("Djinn proccing Frontdrake off its proc turn grants nothing (and still doesn't advance the cadence)", () => {
    // eotTick 1 → not the proc turn. The replay grants no Dragon and leaves the counter at 1.
    const f: BoardCard = { uid: 'f', cardId: 'frontdrake', tribe: 'dragon', attack: 2, health: 1, keywords: [], golden: false, eotTick: 1 };
    let s: RunState = {
      ...createRun(1, 'djinn'), tier: 6, hand: [], board: [f],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], pool: { cleric: 5 },
    };
    s = reduce(s, { type: 'heroPower', uid: 'f' });
    expect(s.hand.length).toBe(0); // off-cadence → no Dragon
    expect(s.board.find((c) => c.uid === 'f')!.eotTick).toBe(1); // unchanged
  });

  // Yirin (id `rohan`) carried `spellAmplify` until 2026-08-16, when his power became Reflector. NO hero
  // amplifies spells any more, so this now covers the surviving run-level source, Rune of the Crown — the
  // spell-power PIPELINE is what matters here, not which thing feeds it.
  it('Rune of the Crown amplifies stat-granting spells once its threshold is met', () => {
    const cast = (crown: { per: number; attack: number; health: number } | undefined, spellsCast: number): BoardCard => {
      let s: RunState = {
        ...createRun(1), spellsCast, board: [mk('t', 2, 2)],
        ...(crown ? { runeCrown: crown } : {}),
        hand: [{ uid: 'sf', cardId: 'spiritfire', tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false }],
      };
      s = reduce(s, { type: 'play', uid: 'sf', targetUid: 't' });
      return s.board[0]!;
    };
    const crown = { per: 6, attack: 1, health: 1 };
    // Spirit Fire = +6/+6. Below the threshold the rune pays nothing → base (2/2 → 8/8).
    expect(cast(crown, 0).attack).toBe(8);
    // At/over the threshold it adds +1 → +7/+7 (2/2 → 9/9).
    expect(cast(crown, 6).attack).toBe(9);
    // Un-runed runs are unaffected.
    expect(cast(undefined, 20).attack).toBe(8);
  });

  it('Soren marks one minion for resummon (clearing any previous mark)', () => {
    let s: RunState = { ...createRun(1, 'soren'), board: [mk('a', 2, 2), mk('b', 3, 3)] };
    s = reduce(s, { type: 'heroPower', uid: 'a' });
    expect(s.board.find((c) => c.uid === 'a')!.resummon).toBe(true);
    expect(s.board.find((c) => c.uid === 'b')!.resummon ?? false).toBe(false);
    expect(s.heroReady).toBe(false);
  });

  it("Soren's mark carries into combat (marked minion destroyed + resummoned)", () => {
    // Pack Scrounger marked → at start of combat it dies (Deathrattle → 2 Pups) and a copy returns.
    let s: RunState = {
      ...createRun(1, 'soren'),
      board: [{ uid: 'p', cardId: 'pack', tribe: 'beast', attack: 3, health: 2, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'heroPower', uid: 'p' });
    s = reduce(s, { type: 'faceOmen' });
    const ev = s.lastCombat!.events;
    expect(ev.some((e) => e.type === 'summon' && e.minion.cardId === 'pup')).toBe(true); // Deathrattle fired
    expect(ev.some((e) => e.type === 'summon' && e.minion.cardId === 'pack')).toBe(true); // copy resummoned
  });

  it("Nadja's Mana Font raises max Gold by 1 (above the cap), spending the once-per-turn charge", () => {
    let s: RunState = { ...createRun(1, 'nadja'), maxEmbers: 4, heroReady: true };
    s = reduce(s, { type: 'heroPower', uid: 'x' }); // untargeted — uid is ignored
    expect(s.maxGoldBonus).toBe(1); // +1 permanent, on the above-cap channel
    expect(s.maxEmbers).toBe(4); // base curve untouched
    expect(s.heroReady).toBe(false); // charge spent (not once-per-game)
    // A second use this turn is rejected (charge spent).
    expect(reduce(s, { type: 'heroPower', uid: 'x' })).toBe(s);
    // Scales PAST the Gold cap — the bonus stacks above the ceiling and the natural curve keeps climbing under it.
    let capped: RunState = { ...createRun(1, 'nadja'), maxEmbers: CONFIG.embersCap, heroReady: true };
    capped = reduce(capped, { type: 'heroPower', uid: 'x' });
    expect(capped.maxGoldBonus).toBe(1); // effective max = embersCap + 1
    expect(capped.maxEmbers).toBe(CONFIG.embersCap);
  });

  // Cassen's Collision was RETIRED on 2026-08-16 — his power is now Commission (a delayed, chosen payout).
  // `collision` stays in the union + settleCombat as a retired kind, but no hero drives it, so there is
  // nothing left to assert here. Commission's own behaviour is covered in heroesBatchAug16b.test.ts.
  it("Cassen's Collision does nothing for other heroes", () => {
    let s: RunState = {
      ...createRun(1, 'warden'), // not Cassen
      phase: 'combat',
      cassenKills: 0,
      board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false }],
      hand: [],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 9, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.cassenKills).toBe(0); // never accrues for a non-Collision hero
    expect(s.hand.length).toBe(0);
  });

  // --- New heroes (owner batch 2026-07-09) ---

  it("Djinn's Cadence triggers EVERY friendly minion's End of Turn (untargeted)", () => {
    // Two Ritualists (EoT: Fodder +1/+1 run-wide, first trigger each). Cadence fires BOTH → the Fred enchant climbs +2/+2.
    let s: RunState = {
      ...createRun(1, 'djinn'), heroReady: true,
      board: [
        { uid: 'r1', cardId: 'ritualist', tribe: 'demon', attack: 5, health: 6, keywords: [], golden: false },
        { uid: 'r2', cardId: 'ritualist', tribe: 'demon', attack: 5, health: 6, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'heroPower' });
    expect(cardBuff(s, 'fred')).toEqual({ attack: 2, health: 2 }); // both Ritualists' EoT fired (+1 each)
    expect(s.heroReady).toBe(false);
    // A board with no End-of-Turn minion → no-op, charge preserved.
    const none: RunState = { ...createRun(1, 'djinn'), heroReady: true, board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 4, keywords: ['T'], golden: false }] };
    expect(reduce(none, { type: 'heroPower' })).toBe(none);
  });

  // Hero id `baggerben`, display name "Rascal". Reworked 2026-08-16: `scalingGold` (1 + wave, once per game)
  // became `allIn` — 1 Gold + 2 per turn since the LAST USE, twice a game, re-basing on each use.
  it("Rascal's All In pays 1 Gold on turn 1, +2 a turn, twice a game", () => {
    let s: RunState = { ...createRun(1, 'baggerben'), wave: 1, embers: 0, heroReady: true };
    s = reduce(s, { type: 'heroPower' });
    expect(s.embers).toBe(1); // turn 1, never used → 1
    expect(s.heroPowerUses).toBe(1); // TWO uses a game, tracked by count — not `heroPowerSpent`
    expect(s.rascalResetWave).toBe(1); // …and the accrual re-bases on use

    // Waiting pays more: turn 4 from a fresh run → 1 + 2*3 = 7.
    let s4: RunState = { ...createRun(1, 'baggerben'), wave: 4, embers: 0, heroReady: true };
    s4 = reduce(s4, { type: 'heroPower' });
    expect(s4.embers).toBe(7);

    // The SECOND use starts its accrual over from the first: used on turn 4, cashed on turn 6 → 1 + 2*2 = 5.
    const s6 = reduce({ ...s4, wave: 6, embers: 0, heroReady: true }, { type: 'heroPower' });
    expect(s6.embers).toBe(5);
    expect(s6.heroPowerUses).toBe(2);

    // Both uses spent → a third activation pays nothing.
    expect(reduce({ ...s6, wave: 9, embers: 0, heroReady: true }, { type: 'heroPower' }).embers).toBe(0);
  });


  it("Hermit Hank's minions cost 2 Gold and tavern-ups cost 1 more", () => {
    const s: RunState = { ...createRun(1, 'hermithank'), tier: 1, embers: 10 };
    expect(minionCostOf(s)).toBe(2);
    expect(upgradeCostOf(s)).toBe(s.upgradeCost + 1);
    // A buy actually costs 2.
    let b: RunState = { ...createRun(1, 'hermithank'), embers: 10, shop: [{ uid: 'x', cardId: 'alley' }], hand: [] };
    b = reduce(b, { type: 'buy', uid: 'x' });
    expect(b.embers).toBe(8); // 10 − 2
    // A non-Hank hero pays the config default.
    expect(minionCostOf(createRun(1, 'warden'))).toBe(CONFIG.minionCost);
  });

  it("Chronos's Encore grants a Chronos after buying 4 End-of-Turn minions", () => {
    // Bard (frontdrake) carries an End-of-Turn effect. Buy four → the 4th completes the quest.
    let s: RunState = {
      ...createRun(1, 'chronoshero'), embers: 30, hand: [],
      shop: [{ uid: 'a', cardId: 'frontdrake' }, { uid: 'b', cardId: 'frontdrake' }, { uid: 'c', cardId: 'frontdrake' }, { uid: 'd', cardId: 'frontdrake' }],
    };
    for (const uid of ['a', 'b', 'c', 'd']) s = reduce(s, { type: 'buy', uid });
    expect(s.eotMinionBuys).toBe(4);
    expect(s.heroPowerSpent).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'chronos')).toBe(true);
  });

  it("Fi's Errand is ARCHIVED — the run opens on no hero quest (owner ruling 2026-08-28)", () => {
    // Fi's 2026-08-21 rework minted a two-option offer inside `createRun`, because turn 1 never passes through
    // a turn advance. That mint site reads `questOfferPlan`, which the archive gates, so the run now opens
    // clean — and Fi is `wip` besides, so no picker can reach her in the first place.
    const s = createRun(1, 'fi');
    expect(s.wave).toBe(1);
    expect(s.questOffer).toBeUndefined();
    expect(s.activeQuests ?? []).toEqual([]);
    // A non-quest hero opens with nothing either — unchanged.
    expect(createRun(1, 'soren').questOffer).toBeUndefined();
  });

  it("Disco Dan opens three sequential Discovers (T6→T4→T2), each locked until its shop tier", () => {
    const s = createRun(1, 'discodan');
    // Turn 1 starts with a Discover already open (the Tier 6 pick).
    expect(s.discover?.length).toBeGreaterThan(0);
    // Resolve all three Discovers.
    let d = s;
    for (let i = 0; i < 3 && d.discover; i++) d = reduce(d, { type: 'discover', index: 0 });
    const locked = d.hand.filter((c) => c.lockedUntilTier);
    expect(locked.length).toBe(3);
    expect(locked.map((c) => c.lockedUntilTier).sort()).toEqual([2, 4, 6]);
    // A locked card can't be played at tier 1.
    const t2card = d.hand.find((c) => c.lockedUntilTier === 2)!;
    expect(reduce(d, { type: 'play', uid: t2card.uid })).toBe(d); // rejected while locked
  });

  it('Disco Dan does NOT re-open his Setlist Discovers after save/load (resolved stays resolved)', () => {
    // Resolve all three Setlist Discovers, then round-trip through serialize/deserialize (a reload). The fresh
    // createRun skeleton that deserialize builds re-queues the Tier 6 Discover — it must not leak past the save,
    // which (JSON.stringify dropping `undefined`) omits the now-cleared `discover` key. (owner bug 2026-07-13)
    let s = createRun(1, 'discodan');
    while (s.discover) s = reduce(s, { type: 'discover', index: 0 });
    expect(s.discover).toBeUndefined();
    const reloaded = deserialize(serialize(s));
    expect(reloaded.discover).toBeUndefined();
    expect(reloaded.discoverLockTier).toBeUndefined();
    expect(reloaded.discoverQueue ?? []).toEqual([]);
    // The three picks are still in hand — not re-offered.
    expect(reloaded.hand.filter((c) => c.lockedUntilTier).length).toBe(3);
  });

  it('Brackus does NOT re-arm his run-start Gold lock after save/load (Doc Bot nightly seed 62931, red 2026-08-28 → 09-11)', () => {
    // The fresh skeleton `deserialize` merges over carries Brackus's run-start Discover with `discoverLockGold: 65`.
    // Once the pick is taken the live run clears the key to undefined — which JSON.stringify OMITS — so the
    // `{...defaults, ...parsed}` merge silently restored `65`. Player-visible: the next Discover a resumed
    // Brackus took handed its pick over "locked until 65 Gold spent". The whole one-shot Discover family must
    // come from the SAVE, never the skeleton.
    const fresh = createRun(62931, 'brackus', 'ascent', 9, 'set1');
    expect(fresh.discover?.length, 'load-bearing: the skeleton really does seed the lock').toBeGreaterThan(0);
    expect(fresh.discoverLockGold).toBe(65);
    let s = fresh;
    while (s.discover) s = reduce(s, { type: 'discover', index: 0 });
    expect(s.discoverLockGold).toBeUndefined();
    const reloaded = deserialize(serialize(s));
    for (const k of ['discover', 'discoverLockGold', 'discoverLockTier', 'discoverGolden', 'discoverLockWave', 'discoverBorrowed', 'discoverSetStats', 'discoverIntoShopUid'] as const) {
      expect(reloaded[k], `${k} must survive serialize→deserialize as the save had it (absent)`).toBeUndefined();
    }
    // The pinned field, byte-for-byte: the normalized states are identical (the nightly's roundtrip rail).
    expect(JSON.stringify(reloaded.discoverLockGold)).toBe(JSON.stringify(s.discoverLockGold));

    // THE PLAYER-OBSERVABLE PATH: the store saves on every dispatch, so a reload can land while an ordinary
    // Discover is open. `deserialize` forces `discover` from the save but (before the fix) let the skeleton's
    // `discoverLockGold: 65` through — and the pick from that ordinary Discover arrived locked until 65 Gold spent.
    const open = { ...s };
    queueDiscover(open, { kind: 'minion', tier: 1 });
    expect(open.discover?.length).toBeGreaterThan(0);
    expect(open.discoverLockGold).toBeUndefined();
    const resumed = deserialize(serialize(open));
    expect(resumed.discoverLockGold).toBeUndefined();
    const picked = reduce(resumed, { type: 'discover', index: 0 });
    const pick = picked.hand[picked.hand.length - 1]!;
    expect(pick.lockedUntilGoldSpent, 'an ordinary Discover pick must never inherit the run-start Gold lock').toBeUndefined();
  });

  it('Disco Dan can take no shop action on turn 1 (buy/roll/upgrade blocked)', () => {
    let s = createRun(1, 'discodan');
    while (s.discover) s = reduce(s, { type: 'discover', index: 0 }); // clear the Setlist Discovers
    const before = s;
    expect(reduce(s, { type: 'roll' })).toBe(before); // turn-1 lock
    expect(reduce(s, { type: 'upgrade' })).toBe(before);
    // After advancing to turn 2 the lock lifts (roll works).
  });

  it('Disco Dan opens turn 1 on 0 Gold (he can spend none of it) and is paid the normal Gold from turn 2 (owner 2026-10-13)', () => {
    const turn2 = (heroId: string): RunState => {
      let s = createRun(1, heroId);
      while (s.discover) s = reduce(s, { type: 'discover', index: 0 });
      s = reduce(s, { type: 'faceOmen' });
      return reduce(s, { type: 'resolveCombat' });
    };
    const fresh = createRun(1, 'discodan');
    expect(fresh.embers, 'turn 1 shows no Gold').toBe(0);
    expect(fresh.maxEmbers, 'the Gold curve itself is untouched').toBe(CONFIG.startEmbers);
    let picked = fresh;
    while (picked.discover) picked = reduce(picked, { type: 'discover', index: 0 });
    expect(picked.embers, 'still 0 once the Setlist is resolved').toBe(0);
    // Every other hero keeps the normal turn-1 Gold.
    expect(createRun(1, 'soren').embers).toBe(CONFIG.startEmbers);
    // Turn 2: the same Gold as anyone else, nothing owed and nothing lost.
    const dan = turn2('discodan');
    expect(dan.wave).toBe(2);
    expect(dan.embers).toBe(turn2('soren').embers);
    expect(dan.embers).toBe(CONFIG.startEmbers + CONFIG.embersPerWave);
    // A reload on turn 1 keeps the 0 (the save wins over the fresh skeleton).
    expect(deserialize(serialize(picked)).embers).toBe(0);
  });
});

describe('PvE course + record (@game/sim)', () => {
  // A run plays a fixed course of `courseRounds` rounds; it completes the course (→ victory) unless Resolve
  // hits 0 (→ gameover). Record is decoupled from the win condition. Drive a settled combat of a known
  // result: craft lastCombat + dispatch resolveCombat (settles + runs the terminal check). High Resolve so
  // a loss survives and the run keeps climbing.
  const winShell: CombatResult = { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } };
  const loseShell: CombatResult = { ...winShell, result: 'lose', playerDamage: 3 };
  const resolveWith = (over: Partial<RunState>, last: CombatResult): RunState =>
    reduce({ ...createRun(1), resolve: 100, maxResolve: 100, phase: 'combat', combatSettled: false, lastCombat: last, ...over }, { type: 'resolveCombat' });

  it('completing the final course round ends the run in victory (whatever the record)', () => {
    // The last round settles at wave === courseRounds → victory, even on a loss (Resolve survives).
    const s = resolveWith({ wave: CONFIG.courseRounds, history: Array(CONFIG.courseRounds - 1).fill('lose') }, loseShell);
    expect(s.phase).toBe('victory');
  });

  it('does NOT win early by piling up wins — the course must complete', () => {
    // Many wins but not yet the final round: a win here just advances to the next round.
    const s = resolveWith({ wave: 6, history: Array(15).fill('win') }, winShell);
    expect(s.phase).toBe('recruit');
    expect(s.wave).toBe(7);
  });

  it('the penultimate round advances, not yet victory', () => {
    const s = resolveWith({ wave: CONFIG.courseRounds - 1, history: Array(CONFIG.courseRounds - 2).fill('win') }, winShell);
    expect(s.phase).toBe('recruit');
    expect(s.wave).toBe(CONFIG.courseRounds);
  });

  it('losing with Resolve to 0 is a game over, before the course completes', () => {
    const s = resolveWith({ wave: 8, resolve: 1, maxResolve: 1, armor: 0, history: Array(5).fill('win') }, { ...loseShell, playerDamage: 5 });
    expect(s.phase).toBe('gameover');
  });

  it('Armor: per-hero starting values (a balance dial) carry into the run', () => {
    // A strong power tends to carry less armor. Values as of the 2026-08-17 per-hero rebalance pass.
    expect(getHero('warden').armor).toBe(21);
    expect(getHero('soren').armor).toBe(20);
    expect(getHero('cassen').armor).toBe(23);
    expect(getHero('darah').armor).toBe(21); // owner balance 2026-12-10
    expect(getHero('hermithank').armor).toBe(16); // Tradesman (owner balance 2026-12-10)
    expect(getHero('nadja').armor).toBe(21); // owner balance 2026-12-10; before: owner balance 2026-11-01: 17 -> 15
    expect(getHero('robin').armor).toBe(12); // owner balance 2026-12-10; before: owner balance 2026-11-06: 4 -> 5
    expect(getHero('indy').armor).toBe(22);
    // …and the registry value is what the RUN actually starts with, not a separate constant.
    const s = createRun(1, 'indy');
    expect(s.armor).toBe(22);
    expect(s.maxArmor).toBe(22);
  });

  it('Armor absorbs a loss before Resolve; overflow chips Resolve', () => {
    // Armor 8 vs a 5-damage loss → armor 3, Resolve untouched.
    const a = resolveWith({ wave: 8, resolve: 30, maxResolve: 30, armor: 8, maxArmor: 8, history: Array(5).fill('win') }, { ...loseShell, playerDamage: 5 });
    expect(a.armor).toBe(3);
    expect(a.resolve).toBe(30);
    expect(a.phase).toBe('recruit');
    // Armor 8 vs a 12-damage loss → armor 0, 4 overflows onto Resolve.
    const b = resolveWith({ wave: 8, resolve: 30, maxResolve: 30, armor: 8, maxArmor: 8, history: Array(5).fill('win') }, { ...loseShell, playerDamage: 12 });
    expect(b.armor).toBe(0);
    expect(b.resolve).toBe(26);
  });

  it('Armor: game over needs both Armor and Resolve gone', () => {
    // Resolve 3 + Armor 5: a 4-damage hit is fully eaten by Armor → survive.
    const survive = resolveWith({ wave: 8, resolve: 3, maxResolve: 3, armor: 5, maxArmor: 5, history: Array(5).fill('win') }, { ...loseShell, playerDamage: 4 });
    expect(survive.phase).toBe('recruit');
    // A hit through both → game over.
    const dead = resolveWith({ wave: 8, resolve: 3, maxResolve: 3, armor: 5, maxArmor: 5, history: Array(5).fill('win') }, { ...loseShell, playerDamage: 20 });
    expect(dead.phase).toBe('gameover');
    expect(dead.resolve).toBe(0);
  });

  it('Armor: deserialize heals pre-Armor saves to 0', () => {
    const old: Record<string, unknown> = { ...createRun(1) };
    delete old.armor; delete old.maxArmor;
    const healed = deserialize(JSON.stringify(old));
    expect(healed.armor).toBe(0);
    expect(healed.maxArmor).toBe(0);
  });

  it('runRecord counts EVERY round — calibration is retired (owner 2026-09-20: a 15-round game read 9–4)', () => {
    const record = runRecord({ ...createRun(1), history: ['lose', 'lose', 'win', 'win', 'lose'] });
    expect(record).toEqual({ wins: 2, losses: 3, draws: 0 });
    expect(isCalibrationRound(1)).toBe(false);
    expect(isCalibrationRound(2)).toBe(false);
    expect(isCalibrationRound(3)).toBe(false);
  });

  it('a new run gets the default par line', () => {
    expect(createRun(1).line).toBe(CONFIG.defaultLine);
  });

  it('lineResult grades a finished course against the par (covered / exceeded / missed / flawless)', () => {
    const scored = CONFIG.courseRounds - CONFIG.calibrationRounds; // 15
    const finish = (wins: number): RunState => ({
      ...createRun(1), line: 9, phase: 'victory',
      history: [...Array(CONFIG.calibrationRounds).fill('lose'), ...Array(wins).fill('win'), ...Array(scored - wins).fill('lose')],
    });
    expect(lineResult(finish(9)).status).toBe('covered');
    expect(lineResult(finish(11))).toMatchObject({ status: 'exceeded', delta: 2 });
    expect(lineResult(finish(7))).toMatchObject({ status: 'missed', delta: -2 });
    expect(lineResult(finish(scored)).status).toBe('flawless'); // won every scored round
  });

  it('lineResult treats covering par as a win even when the run died before the finish', () => {
    const scored = CONFIG.courseRounds - CONFIG.calibrationRounds; // 15
    // Died (Resolve 0) but had already beaten par 9 with 11 scored wins → a win, not a failure.
    const diedButCovered: RunState = {
      ...createRun(1), line: 9, phase: 'gameover',
      history: [...Array(CONFIG.calibrationRounds).fill('lose'), ...Array(11).fill('win'), ...Array(scored - 11).fill('lose')],
    };
    expect(lineResult(diedButCovered)).toMatchObject({ status: 'exceeded', delta: 2 });
  });

  it('lineResult marks a run that died under par as failed', () => {
    const s: RunState = { ...createRun(1), line: 9, phase: 'gameover', history: ['win', 'win', 'win', 'win', 'lose'] };
    expect(lineResult(s).status).toBe('failed'); // only 2 scored wins (< par 9), and died
  });
});

describe('spell stat bonus + display (@game/sim)', () => {
  it('spellStatBonus aggregates active sources (Rune of the Crown at its threshold; others = 0)', () => {
    expect(spellStatBonus(createRun(1, 'warden'))).toBe(0);
    // No hero amplifies spells since Yirin's 2026-08-16 rework — the rune is the run-level source now.
    expect(spellStatBonus({ ...createRun(1), runeCrown: { per: 6, attack: 1, health: 1 }, spellsCast: 0 })).toBe(0);
    expect(spellStatBonus({ ...createRun(1), runeCrown: { per: 6, attack: 1, health: 1 }, spellsCast: 6 })).toBe(1);
  });

  it('spellDisplayText substitutes the effective value (green via {{…}}); base text otherwise', () => {
    // No bonus → unchanged base text.
    expect(spellDisplayText('spiritfire', 0)).toBe('Give a minion **+6/+6**.');
    // +1 bonus → the value updates and is highlighted.
    expect(spellDisplayText('spiritfire', 1)).toBe('Give a minion **{{+7/+7}}**.');
    expect(spellDisplayText('bulwark', 1)).toBe('Give a minion **{{+1/+2}}** and **Taunt**.');
    // A non-stat spell (Gold Pouch) is untouched even with a bonus.
    expect(spellDisplayText('emberpouch', 2)).toBe('Gain **1 Gold**.');
  });

  it('a welded spell-power aura (spellAuraBonus) boosts spells while the host is on board', () => {
    // No spellAura card exists in the set today (Harry Botter was removed 2026-07-05), but the welded-aura
    // channel stays live: an old save (or a future aura card) whose host carries `spellAuraBonus` still
    // boosts every stat spell through spellStatBonus — generic over the field, not the card.
    expect(spellStatBonus({ ...createRun(1), board: [] })).toBe(0);
    const one: RunState = {
      ...createRun(1),
      board: [{ uid: 'h', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false, spellAuraBonus: 1 }],
    };
    expect(spellStatBonus(one)).toBe(1);
    expect(spellAttackBonus(one)).toBe(1);
    expect(spellHealthBonus(one)).toBe(1);
    const two: RunState = {
      ...createRun(1),
      board: [{ uid: 'h', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: [], golden: false, spellAuraBonus: 2 }],
    };
    expect(spellStatBonus(two)).toBe(2); // stacked welds → +2/+2
  });

  it('the displayed value matches what a cast actually grants (Rune of the Crown)', () => {
    const s = { ...createRun(1), wave: 1, runeCrown: { per: 0, attack: 1, health: 1 } } as RunState;
    const bonus = spellStatBonus(s);
    // Spirit Fire's base is +6/+6; with +1 spell power the card shows +7/+7 and a cast grants +7/+7.
    expect(spellDisplayText('spiritfire', bonus)).toContain('+7/+7');
    let r: RunState = {
      ...s, board: [{ uid: 't', cardId: 'sandbag', tribe: 'neutral', attack: 2, health: 2, keywords: [], golden: false }],
      hand: [{ uid: 'sf', cardId: 'spiritfire', tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false }],
    };
    r = reduce(r, { type: 'play', uid: 'sf', targetUid: 't' });
    expect(r.board[0]!.attack).toBe(9); // 2 + (6 base + 1 spell power)
    expect(r.board[0]!.health).toBe(9); // 2 + (6 base + 1 Rohan bonus)
  });
});

describe('Spirit Pup → Spirit Worgen (@game/sim)', () => {
  const pouch = (i: number): BoardCard =>
    ({ uid: `s${i}`, cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false });
  const pup = (): BoardCard =>
    ({ uid: 'p', cardId: 'spiritpup', tribe: 'beast', attack: 4, health: 6, keywords: [], golden: false });
  const worgen = (): BoardCard =>
    ({ uid: 'w', cardId: 'spiritworgen', tribe: 'beast', attack: 4, health: 6, keywords: [], golden: false });
  const whelp = (uid: string): BoardCard =>
    ({ uid, cardId: 'frontdrake', tribe: 'dragon', attack: 1, health: 1, keywords: [], golden: false });
  const worgenAtk = (s: RunState): number => s.board.find((c) => c.uid === 'w')!.attack;

  it('the Pup transforms after 10 spells on board, keeping its stats (no buff on transform)', () => {
    let s: RunState = { ...createRun(1), board: [pup()], hand: Array.from({ length: 10 }, (_, i) => pouch(i)) };
    for (let i = 0; i < 9; i++) s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    expect(s.board[0]!.cardId).toBe('spiritpup'); // 9 spells — not yet
    expect(s.board[0]!.spellProgress).toBe(9);
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid }); // 10th
    expect(s.board[0]!.cardId).toBe('spiritworgen'); // transformed, stats kept (no retroactive buff)
    expect(s.board[0]!.attack).toBe(4);
    expect(s.board[0]!.health).toBe(6);
  });

  it('tripling Spirit Pups keeps the highest spell progress (lowest spells-left)', () => {
    // Three Pups at 8 / 2 / 5 progress → the golden inherits 8 (just 2 spells from evolving).
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'p1', cardId: 'spiritpup', tribe: 'beast', attack: 4, health: 6, keywords: [], golden: false, spellProgress: 8 },
        { uid: 'p2', cardId: 'spiritpup', tribe: 'beast', attack: 4, health: 6, keywords: [], golden: false, spellProgress: 2 },
      ],
      hand: [
        { uid: 'p3', cardId: 'spiritpup', tribe: 'beast', attack: 4, health: 6, keywords: [], golden: false, spellProgress: 5 },
      ],
    };
    s = reduce(s, { type: 'play', uid: 'p3' }); // 3rd Pup → triple → golden in hand
    const golden = s.hand.find((c) => c.cardId === 'spiritpup' && c.golden);
    expect(golden).toBeDefined();
    expect(golden!.spellProgress).toBe(8); // max(8, 2, 5) — keeps the closest-to-evolving
    expect(s.triplesMade).toBe(1); // run-wide triples tally bumped by the merge
  });

  it("the Worgen's on-play gain: +3/+3 per Beast/Dragon played, improved +3/+3 per spell cast this turn", () => {
    let s: RunState = { ...createRun(1), board: [worgen()], hand: [whelp('d1'), pouch(0), whelp('d2')] };
    s = reduce(s, { type: 'play', uid: 'd1' }); // 1 Dragon, 0 spells → +3/+3, on play (not End of Turn)
    expect(worgenAtk(s)).toBe(4 + 3);
    s = reduce(s, { type: 'play', uid: 's0' }); // a spell — not a Beast/Dragon, but bumps spellsThisTurn → 1
    expect(worgenAtk(s)).toBe(7); // no on-play gain from the spell itself
    s = reduce(s, { type: 'play', uid: 'd2' }); // 1 Dragon, 1 spell cast → 3 × (1 + 1) = +6/+6
    expect(worgenAtk(s)).toBe(7 + 6);
  });

  it('the Worgen ignores a played neutral (only Beasts/Dragons count)', () => {
    let s: RunState = {
      ...createRun(1), board: [worgen()],
      hand: [{ uid: 'x', cardId: 'sandbag', tribe: 'neutral', attack: 1, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'x' });
    expect(worgenAtk(s)).toBe(4); // a neutral doesn't count → no on-play gain
  });

  it('spellsThisTurn resets each wave', () => {
    let s: RunState = { ...createRun(1), resolve: 100, maxResolve: 100, hand: [pouch(0), pouch(1)] };
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    s = reduce(s, { type: 'play', uid: s.hand[0]!.uid });
    expect(s.spellsThisTurn).toBe(2);
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.spellsThisTurn).toBe(0); // reset on advance to the next wave
  });

  it("a Taurus-engraved neighbor's combat gains carry back to the run board (settleCombat)", () => {
    // The carry-back the task flags: a minion whose run-board card has NO 'EG' keyword (Taurus granted EG
    // only on its combat clone) must still keep its gains, labelled "Engraved". settleCombat applies
    // playerPermaBuffs by the entry's own `engraved` flag — never re-checking the run-board card's keywords.
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      combatSettled: false,
      board: [
        { uid: 'n', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }, // no EG
      ],
      lastCombat: {
        events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
        initial: { player: [], enemy: [] },
        playerPermaBuffs: [{ sourceUid: 'n', attack: 5, health: 5, engraved: true }],
      },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const card = s.board.find((c) => c.uid === 'n')!;
    expect([card.attack, card.health]).toEqual([6, 6]); // base 1/1 + the carried-back +5/+5
    expect(card.buffs?.some((b) => b.source === 'Engraved' && b.attack === 5 && b.health === 5)).toBe(true);
  });

  it('a combat RUBY carries back labelled "Ruby", not "Flowing Monk"', () => {
    // Owner report 2026-07-25: Ruby stats gained in combat showed on the run board attributed to Flowing Monk,
    // a card that need not even be in the run — because before Set 2 the only non-Engraved permaGain WAS the
    // Monk's gift. The label also matters mechanically: Deepdelve Paragon finds Rubies by that exact source.
    let s: RunState = {
      ...createRun(1), phase: 'combat', combatSettled: false,
      board: [{ uid: 'k', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      lastCombat: {
        events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
        initial: { player: [], enemy: [] },
        playerPermaBuffs: [{ sourceUid: 'k', attack: 3, health: 3, engraved: false, ruby: true }],
      },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const card = s.board.find((c) => c.uid === 'k')!;
    expect(card.buffs?.some((b) => b.source === 'Ruby' && b.attack === 3)).toBe(true);
    expect(card.buffs?.some((b) => b.source === 'Flowing Monk')).toBe(false);
  });

  it('R-ENGRAVE-05: an Engraved gain carries back under its OWN label (Growth stays Growth, never "Engraved")', () => {
    // Owner ruling 2026-11-03: "if a minion is buffed by growth +20/20 it should just keep that growth +20/20".
    // An old result (no label) still settles as the legacy "Engraved" row, so saved games and replays load.
    let s: RunState = {
      ...createRun(1), phase: 'combat', combatSettled: false,
      board: [{ uid: 'g', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      lastCombat: {
        events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
        initial: { player: [], enemy: [] },
        playerPermaBuffs: [
          { sourceUid: 'g', attack: 20, health: 20, engraved: true, label: 'Growth' },
          { sourceUid: 'g', attack: 2, health: 2, engraved: true },
        ],
      },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const card = s.board.find((c) => c.uid === 'g')!;
    expect(card.buffs?.find((b) => b.source === 'Growth')).toMatchObject({ attack: 20, health: 20 });
    expect(card.buffs?.find((b) => b.source === 'Engraved')).toMatchObject({ attack: 2, health: 2 });
    expect([card.attack, card.health]).toEqual([23, 23]);
  });

  it('Flowing Monk gift (engraved: false) still labels the carry-back "Flowing Monk"', () => {
    // Regression guard: a non-EG carrier that received Flowing Monk's overflow gift carries back labelled
    // "Flowing Monk", exactly as before the refactor (the `engraved` flag steers only the label).
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      combatSettled: false,
      board: [{ uid: 'm', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      lastCombat: {
        events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
        initial: { player: [], enemy: [] },
        playerPermaBuffs: [{ sourceUid: 'm', attack: 3, health: 3, engraved: false }],
      },
    };
    s = reduce(s, { type: 'resolveCombat' });
    const card = s.board.find((c) => c.uid === 'm')!;
    expect(card.buffs?.some((b) => b.source === 'Flowing Monk' && b.attack === 3)).toBe(true);
  });

  it('Bane: each Shout you trigger gives your Imps +3/+3 run-wide (+6/+6 golden)', () => {
    // Bane subscribes to `battlecryTriggered` (Karwind's hook). Playing Soulfeeder (a Shout) fires once
    // → Bane enchants IMPS +3/+3. A golden Bane does +6/+6. Owner rework 2026-08-03: Fodder is no longer
    // touched at all — the factory's fodder half is opt-in and Bane doesn't ask for it.
    const setup = (golden: boolean): RunState => ({
      ...createRun(1), embers: 0, shop: [], pendingTavern: [],
      board: [{ uid: 'b', cardId: 'bane', tribe: 'dragon', attack: 12, health: 12, keywords: [], golden }],
      hand: [{ uid: 'sf', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }],
    });
    const s = reduce(setup(false), { type: 'play', uid: 'sf' });
    expect(s.impBuff).toEqual({ attack: 3, health: 3 }); // one Shout → Imps +3/+3
    expect(s.cardBuffs.fred, 'Bane must no longer touch Fodder').toBeUndefined();
    expect(s.karwindFlash).toContain('b'); // Bane flashes itself so the proc reads even with no Imps out
    const g = reduce(setup(true), { type: 'play', uid: 'sf' });
    expect(g.impBuff).toEqual({ attack: 6, health: 6 }); // golden → +6/+6
  });

  it('Bane: triggering N Shouts buffs your Imps N×+3/+3 (and respects Drakko doubling)', () => {
    // Play three *distinct* Shout minions (distinct ids → no triple combine) → Bane procs three times
    // → Imps +9/+9. Then with a Drakko the Drummer on board, a single Shout fires twice → Bane procs
    // per fire → +6/+6 from one play.
    let s: RunState = {
      ...createRun(1), embers: 0, shop: [], pendingTavern: [],
      board: [{ uid: 'b', cardId: 'bane', tribe: 'dragon', attack: 12, health: 12, keywords: [], golden: false }],
      hand: [
        { uid: 'f1', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }, // Battlecry: add Fodder
        { uid: 'f2', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 3, keywords: [], golden: false }, // Battlecry: buff Dragons
        { uid: 'f3', cardId: 'cleric', tribe: 'dragon', attack: 4, health: 4, keywords: [], golden: false }, // Battlecry: buff Dragons (2nd cleric)
      ],
    };
    s = reduce(s, { type: 'play', uid: 'f1' });
    s = reduce(s, { type: 'play', uid: 'f2' });
    s = reduce(s, { type: 'play', uid: 'f3' });
    expect(s.impBuff).toEqual({ attack: 9, health: 9 }); // N=3 Shouts × +3/+3 → +9/+9

    // Drakko doubling: one Battlecry fire becomes two → Bane procs twice for a single play.
    let d: RunState = {
      ...createRun(1), embers: 0, shop: [], pendingTavern: [],
      board: [
        { uid: 'b', cardId: 'bane', tribe: 'dragon', attack: 12, health: 12, keywords: [], golden: false },
        { uid: 'dr', cardId: 'drummer', tribe: 'neutral', attack: 2, health: 4, keywords: [], golden: false },
      ],
      hand: [{ uid: 'sf', cardId: 'feed', tribe: 'demon', attack: 2, health: 2, keywords: [], golden: false }],
    };
    d = reduce(d, { type: 'play', uid: 'sf' });
    expect(d.impBuff).toEqual({ attack: 6, health: 6 }); // 1 play × 2 fires (Drakko) × +3/+3 → +6/+6
  });
});

describe('Runescale Drake (@game/sim)', () => {
  const rune = (uid: string, spellProgress?: number): BoardCard =>
    ({ uid, cardId: 'runescale', tribe: 'dragon', attack: 4, health: 2, keywords: [], golden: false, spellProgress });
  const pouch = (i: number): BoardCard =>
    ({ uid: `s${i}`, cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false });

  it('a tavern spell cast while on board ticks its per-instance spellProgress (non-retroactive)', () => {
    let s: RunState = { ...createRun(1), board: [rune('r')], hand: [pouch(0), pouch(1)] };
    s = reduce(s, { type: 'play', uid: 's0' });
    s = reduce(s, { type: 'play', uid: 's1' });
    expect(s.board.find((c) => c.uid === 'r')!.spellProgress).toBe(2); // 2 spells cast while on board
  });

  it("tripling SUMS the copies' spell progress (not max) — the accrued Dragon buff survives the merge", () => {
    let s: RunState = { ...createRun(1), board: [rune('r1', 5), rune('r2', 2)], hand: [rune('r3', 0)] };
    s = reduce(s, { type: 'play', uid: 'r3' }); // 3rd copy → triple → golden in hand
    const golden = s.hand.find((c) => c.cardId === 'runescale' && c.golden);
    expect(golden).toBeDefined();
    expect(golden!.spellProgress).toBe(7); // 5 + 2 + 0 summed (rate improves to +3/+3 per spell at ⌊7/4⌋), NOT max(5, 2, 0)
    expect(s.triplesMade).toBe(1);
  });
});

describe('opponent pool (M3 step 2 — serve real boards)', () => {
  it('pickOpponent matches by WAVE, prefers real boards, widens to the closest, null only on an empty pool', () => {
    const mk = (over: Partial<BoardSnapshot>): BoardSnapshot => ({
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'frontdrake', attack: 10, health: 10, keywords: [] }], seed: 0, ...over,
    });
    const house3 = mk({ wave: 3, origin: 'house', power: 20 });
    const self3 = mk({ wave: 3, origin: 'self', author: 'Sam', power: 20 });
    const house6 = mk({ wave: 6, origin: 'house', power: 50 });
    // Same wave (development stage) → prefers the REAL (self) board over the house board.
    // `house` is not a served tier and `self` is no longer one either (owner ruling 2026-08-16: Supabase then
    // bots only), so with neither a remote nor a synthetic board this falls to the degenerate last resort —
    // both stay eligible, and the pick is simply one of them.
    expect(['Sam', undefined]).toContain(pickOpponent(3, 20, makeRng(7), [house3, self3])?.author);
    // No board at wave 5 → widens to the closest available wave (6), never null on a non-empty pool.
    expect(pickOpponent(5, 50, makeRng(7), [house3, house6])?.wave).toBe(6);
    // Empty pool → null (the caller falls back to the procedural threat).
    expect(pickOpponent(3, 20, makeRng(7), [])).toBeNull();
  });

  it('pickOpponent widens to a FRESH nearby-wave board instead of repeating the exact-wave one (starved late pool)', () => {
    const mk = (over: Partial<BoardSnapshot>): BoardSnapshot => ({
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'frontdrake', attack: 10, health: 10, keywords: [] }], seed: 0, ...over,
    });
    // The late-course pool thins out: nothing at wave 17, one board at 16, one at 15. Waves 16 and 17 both
    // collapse onto the closest-wave candidate (X) — and X was just fought. The old fallback re-served X
    // back-to-back ("same snapshot twice in a row", owner report 2026-07-17); now the pick widens to the
    // fresh wave-15 board instead.
    const x16 = mk({ wave: 16, origin: 'self', author: 'X', id: 'x16' });
    const y15 = mk({ wave: 15, origin: 'self', author: 'Y', id: 'y15' });
    expect(pickOpponent(17, 50, makeRng(7), [x16, y15], new Set([oppKey(x16)]))?.author).toBe('Y');
    // The ENTIRE pool was fought recently → a repeat is genuinely unavoidable (still beats no opponent).
    expect(pickOpponent(17, 50, makeRng(7), [x16], new Set([oppKey(x16)]))?.author).toBe('X');
  });

  it('pickOpponent source priority: Supabase (remote) > BOT/synthetic, fully random within the tier (no power bias)', () => {
    const mk = (over: Partial<BoardSnapshot>): BoardSnapshot => ({
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'frontdrake', attack: 10, health: 10, keywords: [] }], seed: 0, ...over,
    });
    const remote3 = mk({ wave: 3, origin: 'self', author: 'Net', power: 999, remote: true }); // far-off power on purpose
    const self3 = mk({ wave: 3, origin: 'self', author: 'Me', power: 20 });
    const synth3 = mk({ wave: 3, origin: 'synthetic', power: 20 });
    // The live shared (remote) board wins even though its power is nowhere near yours — power no longer weights the pick.
    expect(pickOpponent(3, 20, makeRng(7), [synth3, self3, remote3])?.author).toBe('Net');
    // No remote at this wave → the BOT floor is served. A locally stored player board is NOT a tier any more
    // (owner ruling 2026-08-16): preferring it over the floor is what filled dev lobbies with saved runs.
    expect(pickOpponent(3, 20, makeRng(7), [synth3, self3])?.origin).toBe('synthetic');
    // Only synthetic available → serve it (graceful floor).
    expect(pickOpponent(3, 20, makeRng(7), [synth3])?.origin).toBe('synthetic');
    // Fully random within a tier: across many seeds, both same-tier remote boards get served (not pinned to one).
    const a = mk({ wave: 3, origin: 'self', author: 'A', power: 20, remote: true });
    const b = mk({ wave: 3, origin: 'self', author: 'B', power: 20, remote: true });
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed++) seen.add(pickOpponent(3, 20, makeRng(seed), [a, b])!.author!);
    expect(seen).toEqual(new Set(['A', 'B']));
  });

  it('the sim default pool is empty → headless/tests fight procedural omens (the app injects the bootstrap)', () => {
    expect(OPPONENT_POOL.length).toBe(0); // empty here keeps headless runs deterministic-procedural
    const s: RunState = {
      ...createRun(1),
      wave: 3,
      board: [{ uid: 'a', cardId: 'kennel', tribe: 'beast', attack: 4, health: 5, keywords: [], golden: false }],
    };
    const enemy = reduce(s, { type: 'faceOmen' }).lastCombat!.initial.enemy;
    expect(enemy.length).toBeGreaterThan(0);
    expect(enemy.every((m) => m.cardId === 'omen')).toBe(true); // empty pool → procedural omens
  });

  it('a populated pool serves a real captured board through faceOmen (not the procedural omen)', () => {
    const boards = buildBootstrapPool([1, 2]); // generate while the pool is still empty (bot faces procedural)
    OPPONENT_POOL.push(...boards);
    try {
      const target = boards.find((b) => b.minions.length > 0)!;
      const half = Math.max(1, Math.round(target.power / 2));
      const s: RunState = {
        ...createRun(1),
        wave: target.wave,
        board: [{ uid: 'a', cardId: 'kennel', tribe: 'beast', attack: half, health: half, keywords: [], golden: false }],
      };
      const enemy = reduce(s, { type: 'faceOmen' }).lastCombat!.initial.enemy;
      expect(enemy.length).toBeGreaterThan(0);
      expect(enemy.some((m) => m.cardId !== 'omen')).toBe(true); // a real captured board, not procedural
    } finally {
      OPPONENT_POOL.length = 0; // restore the empty default so the rest of the suite stays procedural
    }
  });

  it('a served board reproduces its OWN quest/rune combat effects through faceOmen (Rune of Warding wards the enemy)', () => {
    const board: BoardSnapshot = {
      v: 1, wave: 1, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self',
      questMods: { runeWarding: true }, // the served board's captured rune
    };
    OPPONENT_POOL.push(board);
    try {
      const s: RunState = {
        ...createRun(1), wave: 1,
        board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 20, keywords: ['T'], golden: false }],
      };
      const lc = reduce(s, { type: 'faceOmen' }).lastCombat!;
      expect(lc.initial.enemy.some((m) => m.cardId === 'gnash')).toBe(true); // our board was served
      const enemyUids = new Set(lc.initial.enemy.map((m) => m.uid));
      expect(lc.events.some((e) => e.type === 'shieldUp' && enemyUids.has(e.target))).toBe(true); // its Rune of Warding fired FOR THE ENEMY
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('opponent pinning: faceOmen records the served board into servedBoards[wave]', () => {
    const board: BoardSnapshot = {
      v: 1, wave: 1, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self',
    };
    OPPONENT_POOL.push(board);
    try {
      const s: RunState = {
        ...createRun(1), wave: 1,
        board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 20, keywords: ['T'], golden: false }],
      };
      const s2 = reduce(s, { type: 'faceOmen' });
      // the exact board that fought is recorded, keyed by wave — the pin
      expect(s2.servedBoards?.[1]?.minions.some((m) => m.cardId === 'gnash')).toBe(true);
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('opponent pinning: a pre-recorded servedBoards[wave] is served verbatim, overriding the pool pick', () => {
    const pinned: BoardSnapshot = {
      v: 1, wave: 5, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self',
    };
    // a DIFFERENT board sits in the pool — proving the pin wins over a fresh pick
    OPPONENT_POOL.push({ ...pinned, minions: [{ cardId: 'kennel', attack: 4, health: 5, keywords: [] }] });
    try {
      const s: RunState = {
        ...createRun(1), wave: 5,
        servedBoards: { 5: pinned },
        board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 20, keywords: ['T'], golden: false }],
      };
      const enemy = reduce(s, { type: 'faceOmen' }).lastCombat!.initial.enemy;
      expect(enemy.some((m) => m.cardId === 'gnash')).toBe(true); // the PINNED board
      expect(enemy.some((m) => m.cardId === 'kennel')).toBe(false); // NOT the pool pick
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('opponent pinning: a recorded null pins the procedural threat, even when the pool has a wave match', () => {
    OPPONENT_POOL.push({
      v: 1, wave: 1, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self',
    });
    try {
      const s: RunState = {
        ...createRun(1), wave: 1,
        servedBoards: { 1: null }, // this wave was procedural at capture — pin that, don't re-pick from the pool
        board: [{ uid: 'a', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 20, keywords: ['T'], golden: false }],
      };
      const enemy = reduce(s, { type: 'faceOmen' }).lastCombat!.initial.enemy;
      expect(enemy.every((m) => m.cardId === 'omen')).toBe(true); // procedural, not the pool's gnash board
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('opponent pinning: servedBoards survives the save round-trip (Continue restores the pinned opponents)', () => {
    const pinned: BoardSnapshot = {
      v: 1, wave: 2, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self',
    };
    const s: RunState = { ...createRun(1), servedBoards: { 2: pinned, 3: null } };
    const back = deserialize(serialize(s));
    expect(back.servedBoards?.[2]?.minions[0]?.cardId).toBe('gnash');
    expect(back.servedBoards?.[3]).toBeNull(); // a procedural wave round-trips as null (still "decided")
  });

  it('no-repeat: pickOpponent excludes recently-faced boards, but repeats rather than serve nothing', () => {
    const mk = (id: string): BoardSnapshot => ({
      v: 1, wave: 5, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self', id,
    });
    const a = mk('A'), b = mk('B');
    const pool = [a, b];
    // Exclude A → the only fresh board is B, so B must be served across many seeds.
    for (let seed = 1; seed <= 20; seed++) {
      expect(pickOpponent(5, 0, makeRng(seed), pool, new Set([oppKey(a)]))?.id).toBe('B');
    }
    // Exclude BOTH → excluding would empty the pool, so a repeat is served (never null).
    expect(pickOpponent(5, 0, makeRng(1), pool, new Set([oppKey(a), oppKey(b)]))).not.toBeNull();
  });

  it('no-repeat: nextOpponent never serves a board fought in the last 4 rounds', () => {
    const mk = (id: string, wave: number): BoardSnapshot => ({
      v: 1, wave, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 13,
      minions: [{ cardId: 'gnash', attack: 5, health: 8, keywords: [] }], seed: 1, origin: 'self', id,
    });
    // Two candidates at wave 6; the last 4 rounds all fought board A → nextOpponent must serve B.
    OPPONENT_POOL.push(mk('A', 6), mk('B', 6));
    try {
      const s: RunState = {
        ...createRun(1), wave: 6,
        servedBoards: { 2: mk('A', 2), 3: mk('A', 3), 4: mk('A', 4), 5: mk('A', 5) },
      };
      expect(nextOpponent(s)?.id).toBe('B'); // A is barred (faced within the last 4 rounds)
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('isServableBoard rejects boards referencing a card this build no longer has (stale capture)', () => {
    const known: BoardSnapshot = {
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'frontdrake', attack: 5, health: 5, keywords: [] }], seed: 0,
    };
    const stale: BoardSnapshot = { ...known, minions: [{ cardId: 'lifebinder', attack: 9, health: 9, keywords: [] }] };
    expect(isServableBoard(known)).toBe(true);
    expect(isServableBoard(stale)).toBe(false); // 'lifebinder' was removed → unfightable
  });

  it('registerOpponents drops stale boards so they never enter the served pool', () => {
    const known: BoardSnapshot = {
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'frontdrake', attack: 5, health: 5, keywords: [] }], seed: 0,
    };
    const stale: BoardSnapshot = { ...known, minions: [{ cardId: 'lifebinder', attack: 9, health: 9, keywords: [] }] };
    try {
      registerOpponents([known, stale]);
      expect(OPPONENT_POOL).toHaveLength(1);
      expect(OPPONENT_POOL[0]!.minions[0]!.cardId).toBe('frontdrake'); // only the fightable board got through
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('faceOmen never hard-locks on a stale served board — it falls back to the procedural threat', () => {
    // Bypass registerOpponents' filter to force the worst case: a stale board IS in the live pool. Serving it
    // would throw `Unknown card` in instantiate (the old "froze on End of Turn" bug); the fallback must catch
    // it and resolve combat anyway. (This is the belt-and-suspenders behind the load-time filter.)
    const stale: BoardSnapshot = {
      v: 1, wave: 3, heroId: 'warden', resolve: 25, tier: 2, triples: 0, tribes: [], threat: 'horde', power: 20,
      minions: [{ cardId: 'lifebinder', attack: 9, health: 9, keywords: [] }], seed: 0,
    };
    OPPONENT_POOL.push(stale); // raw push — skips the filter on purpose
    try {
      const s: RunState = {
        ...createRun(1),
        wave: 3,
        turnStartPower: 20,
        board: [{ uid: 'a', cardId: 'kennel', tribe: 'beast', attack: 10, health: 10, keywords: [], golden: false }],
      };
      let next!: RunState;
      expect(() => { next = reduce(s, { type: 'faceOmen' }); }).not.toThrow();
      expect(next.phase).toBe('combat'); // combat resolved (didn't strand the turn in recruit)
      const enemy = next.lastCombat!.initial.enemy;
      expect(enemy.length).toBeGreaterThan(0);
      expect(enemy.every((m) => m.cardId !== 'lifebinder')).toBe(true); // fell back to a fightable board
      expect(next.lastCombat!.oddsInput).toBeDefined(); // the deferred odds probe gets the FALLBACK board too
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('loss damage = opponent tier + the SUM of surviving enemy tiers (procedural uses the player tier)', () => {
    // An empty board guarantees a loss with the whole enemy surviving → damage = tier + Σ(survivor tiers).
    const s: RunState = { ...createRun(1), wave: 4, tier: 3, board: [] };
    const next = reduce(s, { type: 'faceOmen' });
    expect(next.lastCombat!.result).toBe('lose');
    const enemy = next.lastCombat!.initial.enemy;
    const tierSum = enemy.reduce((sum, m) => sum + (CARD_INDEX[m.cardId]?.tier ?? 1), 0);
    expect(tierSum).toBeGreaterThan(0);
    expect(next.lastCombat!.playerDamage).toBe(Math.min(3 + tierSum, 10)); // s.tier + Σ tiers, capped (wave 4 → 10)
  });

  it('loss damage is capped by round — a low-power, high-tier board exceeds the early cap', () => {
    // A 1/1 Gnasher (T6) board: low power (matches an empty board) but raw damage tier 6 + surviving T6 = 12.
    const board: BoardSnapshot = {
      v: 1, wave: 1, heroId: 'warden', resolve: 30, tier: 6, triples: 0, tribes: [], threat: 'horde', power: 2,
      minions: [{ cardId: 'gnash', attack: 1, health: 1 }], seed: 0,
    };
    OPPONENT_POOL.push(board);
    try {
      const s: RunState = { ...createRun(1), wave: 1, board: [] };
      const next = reduce(s, { type: 'faceOmen' });
      expect(next.lastCombat!.result).toBe('lose');
      expect(next.lastCombat!.playerDamage).toBe(5); // raw 12 capped to 5 at wave 1
    } finally {
      OPPONENT_POOL.length = 0;
    }
  });

  it('lossDamageCap ramps by round: 5 (1–3), 10 (4–7), 15 (8–11), 20 (12–14), uncapped (15+) (owner 2026-10-02)', () => {
    expect([1, 2, 3].map(lossDamageCap)).toEqual([5, 5, 5]);
    expect([4, 6, 7].map(lossDamageCap)).toEqual([10, 10, 10]);
    expect([8, 10, 11].map(lossDamageCap)).toEqual([15, 15, 15]);
    expect([12, 13, 14].map(lossDamageCap)).toEqual([20, 20, 20]);
    expect([15, 16, 17, 30].map(lossDamageCap)).toEqual([Infinity, Infinity, Infinity, Infinity]);
  });

  it('Practice mode: a loss costs no Resolve (unlimited health), and the run keeps going through the course', () => {
    let s: RunState = {
      ...createRun(1, 'warden', 'practice'),
      wave: 5, phase: 'combat', resolve: 30,
      lastCombat: { events: [], result: 'lose', playerDamage: 10, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.resolve).toBe(30); // unlimited — no Resolve lost on a loss
    expect(s.phase).toBe('recruit'); // wave 5 < courseRounds → keep climbing
  });

  it('Practice mode ends after the final course round regardless of W/L (shares Ascent\'s course length)', () => {
    let s: RunState = {
      ...createRun(1, 'warden', 'practice'),
      wave: CONFIG.courseRounds, phase: 'combat',
      lastCombat: { events: [], result: 'lose', playerDamage: 10, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } },
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.phase).toBe('gameover'); // course complete — the practice session ends
  });

  it('settleCombat keeps the same lastCombat reference (the UI replay must not restart)', () => {
    let s: RunState = {
      ...createRun(1),
      wave: 2,
      board: [{ uid: 'a', cardId: 'kennel', tribe: 'beast', attack: 2, health: 3, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'faceOmen' });
    expect(s.phase).toBe('combat');
    const ref = s.lastCombat;
    s = reduce(s, { type: 'settleCombat' });
    expect(s.combatSettled).toBe(true);
    expect(s.phase).toBe('combat'); // settle stays in combat; advancing is the End Combat click
    expect(s.lastCombat).toBe(ref); // SAME object → the replay hook (keyed on the reference) can't reset
  });
});

describe('Beatboxer — mimics magnetizations (M3 content)', () => {
  const clingHand = (uid: string): BoardCard => ({ uid, cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false });

  it('mimics a magnetization onto another mech (Beatboxer gains the stats too)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'host', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        { uid: 'bb', cardId: 'beatboxer', tribe: 'mech', attack: 8, health: 8, keywords: [], golden: false },
      ],
      hand: [clingHand('m')],
    };
    s = reduce(s, { type: 'play', uid: 'm', toIndex: 0 }); // magnetize the Cling onto the drone (index 0)
    const host = s.board.find((c) => c.uid === 'host')!;
    const bb = s.board.find((c) => c.uid === 'bb')!;
    expect([host.attack, host.health]).toEqual([4, 3]); // host welded +2/+2
    expect([bb.attack, bb.health]).toEqual([10, 10]); // Beatboxer mimicked it (8/8 +2/+2)
  });

  it('a golden Beatboxer mimics each magnetization twice', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'host', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        { uid: 'bb', cardId: 'beatboxer', tribe: 'mech', attack: 8, health: 8, keywords: [], golden: true },
      ],
      hand: [clingHand('m')],
    };
    s = reduce(s, { type: 'play', uid: 'm', toIndex: 0 });
    const bb = s.board.find((c) => c.uid === 'bb')!;
    expect([bb.attack, bb.health]).toEqual([12, 12]); // golden → 8/8 + 2×(2/2)
  });

  it('magnetizing directly onto Beatboxer counts once (no self-mimic)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'bb', cardId: 'beatboxer', tribe: 'mech', attack: 8, health: 8, keywords: [], golden: false }],
      hand: [clingHand('m')],
    };
    s = reduce(s, { type: 'play', uid: 'm', toIndex: 0 }); // weld onto Beatboxer itself
    const bb = s.board.find((c) => c.uid === 'bb')!;
    expect([bb.attack, bb.health]).toEqual([10, 10]); // 8/8 + 2/2 once, not doubled
  });

  it("a Beatboxer's mimicked Cling copy also stacks the Cling improvement", () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'host', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        { uid: 'bb', cardId: 'beatboxer', tribe: 'mech', attack: 8, health: 8, keywords: [], golden: false },
      ],
      hand: [clingHand('m')],
    };
    s = reduce(s, { type: 'play', uid: 'm', toIndex: 0 }); // 1 Cling onto the drone; Beatboxer mimics a copy
    expect(s.cardBuffs?.cling).toEqual({ attack: 2, health: 2 }); // host weld (1) + Beatboxer's copy (1)
  });

  it("a golden Beatboxer's two Cling copies both stack", () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        { uid: 'host', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        { uid: 'bb', cardId: 'beatboxer', tribe: 'mech', attack: 8, health: 8, keywords: [], golden: true },
      ],
      hand: [clingHand('m')],
    };
    s = reduce(s, { type: 'play', uid: 'm', toIndex: 0 });
    expect(s.cardBuffs?.cling).toEqual({ attack: 3, health: 3 }); // host (1) + golden Beatboxer's 2 copies
  });
});

describe('spell offers respect the tavern tier (M3 fix)', () => {
  it('never offers a spell above the current tier', () => {
    let s: RunState = { ...createRun(1), tier: 2, embers: 200 };
    let sawSpell = false;
    for (let i = 0; i < 40; i++) {
      s = reduce(s, { type: 'roll' });
      if (s.spell) {
        sawSpell = true;
        expect(CARD_INDEX[s.spell.cardId]!.tier).toBeLessThanOrEqual(2); // the T5 Devourer can't appear at T2
      }
    }
    expect(sawSpell).toBe(true);
  });
});

describe('Cling Drones improve per magnetization (M3 content)', () => {
  it('a magnetized Cling improves Cling Drones +1/+1 (enchantment + clings already in hand grow)', () => {
    let s: RunState = {
      ...createRun(1),
      board: [{ uid: 'host', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false }],
      hand: [
        { uid: 'm1', cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false },
        { uid: 'm2', cardId: 'cling', tribe: 'mech', attack: 2, health: 2, keywords: ['M'], golden: false }, // stays in hand
      ],
    };
    s = reduce(s, { type: 'play', uid: 'm1', toIndex: 0 }); // magnetize m1 onto the drone
    expect(s.cardBuffs?.cling).toEqual({ attack: 1, health: 1 }); // persistent enchantment grew
    const m2 = s.hand.find((c) => c.uid === 'm2')!;
    expect([m2.attack, m2.health]).toEqual([3, 3]); // the Cling still in hand grew too
  });

  it('Combinator forks into different Magnetic Mechs across seeds (random pick from the whole magnetic pool)', () => {
    // The host (2/1) gains the rolled magnetic mech's body — so its attack jumps by that mech's base attack.
    // Derive the valid jumps from the live pool so this stays correct as magnetic mechs are added/changed.
    const magneticAtks = new Set(
      Object.values(CARD_INDEX)
        .filter((c) => (c.tribe === 'mech' || c.tribe2 === 'mech') && c.keywords.includes('M'))
        .map((c) => c.attack),
    );
    expect(magneticAtks.size).toBeGreaterThan(1); // sanity: there are several magnetic mechs to roll
    const deltaAtk = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      let s: RunState = {
        ...createRun(seed),
        board: [
          { uid: 'comb', cardId: 'combinator', tribe: 'mech', attack: 6, health: 7, keywords: [], golden: false },
          { uid: 'd1', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
          { uid: 'd2', cardId: 'drone', tribe: 'mech', attack: 2, health: 1, keywords: ['DS'], golden: false },
        ],
      };
      s = reduce(s, { type: 'faceOmen' });
      const welded = s.board.filter((c) => c.uid.startsWith('d') && c.attack > 2);
      expect(welded.length).toBe(2); // non-golden welds exactly two hosts
      const da = welded[0]!.attack - 2;
      expect(magneticAtks.has(da)).toBe(true); // welded one of the build's Magnetic Mechs
      deltaAtk.add(da);
    }
    expect(deltaAtk.size).toBeGreaterThan(1); // it's RANDOM — not always the same bot
  });
});

describe('content batch: new minions (@game/sim)', () => {
  const card = (uid: string, cardId: string, tribe: BoardCard['tribe'], a: number, h: number, extra: Partial<BoardCard> = {}): BoardCard =>
    ({ uid, cardId, tribe, attack: a, health: h, keywords: [], golden: false, ...extra });

  // Minimal CombatResult shell for the carry-back settleCombat tests — only the fields settleCombat reads
  // matter; the carry-back channels are layered per test.
  const combatShell = (over: Partial<CombatResult>): CombatResult => ({
    events: [],
    result: 'win',
    playerDamage: 0,
    playerDeathrattles: 0,
    enemyDeaths: 0,
    initial: { player: [], enemy: [] },
    ...over,
  });

  it('a triple keeps welded magnetic fields — Better Bot Rally + Harry Botter aura survive the combine', () => {
    // Three Drones: one carries a welded Better Bot Rally, one a welded Harry Botter aura. Playing the
    // third triggers the triple — the golden must inherit BOTH welded attachments (the Better-Bot bug).
    let s: RunState = {
      ...createRun(1),
      hand: [card('d3', 'drone', 'mech', 2, 1, { keywords: ['DS'] })],
      board: [
        card('d1', 'drone', 'mech', 7, 1, { keywords: ['DS'], rallyMechAtk: 5 }),
        card('d2', 'drone', 'mech', 2, 6, { keywords: ['DS'], spellAuraBonus: 1 }),
      ],
    };
    s = reduce(s, { type: 'play', uid: 'd3', toIndex: 2 }); // 3rd Drone → triple → golden in hand
    const golden = [...s.hand, ...s.board].find((c) => c.cardId === 'drone' && c.golden);
    expect(golden).toBeDefined();
    expect(golden!.rallyMechAtk).toBe(5); // Better Bot's welded Rally carried through (was dropped before)
    expect(golden!.spellAuraBonus).toBe(1); // a welded spell-power aura carried through
  });

  it('Archmagus Guel scales PER-INSTANCE: +1/+1 per 4 spells cast while HE is on board (golden ×2)', () => {
    // emberpouch (Gain 1 Gold) doesn't touch minions, so the OTHER friend's gain is purely Guel's.
    // The step counter is the instance's `spellProgress` (spells cast with this Guel on board), NOT the
    // run-wide spellsCast (owner ruling 2026-07-05: no improvement unless he's on board).
    const cast = (spellProgress: number, golden: boolean): RunState =>
      reduce(
        {
          ...createRun(1),
          embers: 99,
          board: [card('g', 'guel', 'neutral', 2, 3, { golden, spellProgress }), card('t', 'drone', 'mech', 2, 2)],
          hand: [card('sp', 'emberpouch', 'neutral', 0, 0)],
        },
        { type: 'play', uid: 'sp' },
      );
    const buffed = (s: RunState): [number, number] => {
      const t = s.board.find((c) => c.uid === 't')!;
      return [t.attack - 2, t.health - 2];
    };
    expect(buffed(cast(0, false))).toEqual([1, 1]); // cast → 1 on-board spell, step 0 → base +1/+1
    expect(buffed(cast(3, false))).toEqual([2, 2]); // cast → 4 on-board spells, step 1 → +2/+2
    expect(buffed(cast(7, false))).toEqual([3, 3]); // cast → 8 on-board spells, step 2 → +3/+3
    expect(buffed(cast(7, true))).toEqual([6, 6]); // golden: (1 + 2) × 2 → +6/+6
  });

  it("Guel's improvement ignores spells cast BEFORE he was on board (and combat casts tick him at settle)", () => {
    // 7 run-wide casts pre-date this Guel (step 1 under the OLD rule) — a fresh copy still grants base +1/+1.
    let s: RunState = {
      ...createRun(1),
      embers: 99,
      spellsCast: 7,
      board: [card('g', 'guel', 'neutral', 2, 3), card('t', 'drone', 'mech', 2, 2)],
      hand: [card('sp', 'emberpouch', 'neutral', 0, 0)],
    };
    s = reduce(s, { type: 'play', uid: 'sp' });
    const t = s.board.find((c) => c.uid === 't')!;
    expect([t.attack - 2, t.health - 2]).toEqual([1, 1]); // base grant — the 7 pre-board casts don't count
    expect(s.board.find((c) => c.uid === 'g')?.spellProgress).toBe(1); // his own tally started fresh
    // Combat casts (Taragosa) tick the on-board Guel's tally at settle — he was on board for the fight.
    s = { ...s, phase: 'combat', lastCombat: combatShell({ playerSpellsCast: 3 }) };
    s = reduce(s, { type: 'settleCombat' });
    expect(s.board.find((c) => c.uid === 'g')?.spellProgress).toBe(4); // 1 (shop) + 3 (combat)
    expect(s.spellsCast).toBe(11); // the run-wide counter still advances (8 + 3)
  });

  it('Hoard Cleric (cleric) Battlecry gives your OTHER Dragons +3/+3', () => {
    let s: RunState = {
      ...createRun(1),
      board: [
        card('d', 'frontdrake', 'dragon', 2, 1), // another Dragon on board
        card('n', 'sandbag', 'neutral', 0, 4), // a non-Dragon: untouched
      ],
      hand: [card('hc', 'cleric', 'dragon', 3, 4)],
    };
    s = reduce(s, { type: 'play', uid: 'hc' });
    const dragon = s.board.find((c) => c.uid === 'd')!;
    expect([dragon.attack, dragon.health]).toEqual([5, 4]); // 2/1 → 5/4
    const cleric = s.board.find((c) => c.uid === 'hc')!;
    expect([cleric.attack, cleric.health]).toEqual([3, 4]); // excludes self: unchanged 3/4
    const neutral = s.board.find((c) => c.uid === 'n')!;
    expect([neutral.attack, neutral.health]).toEqual([0, 4]); // non-Dragon untouched
  });

  it('Cinderwing Matron (cinder) Battlecry raises the run spell HEALTH bonus; a later Spirit Fire grants +6/+7', () => {
    let s: RunState = {
      ...createRun(1),
      board: [card('t', 'sandbag', 'neutral', 2, 2)],
      hand: [card('cw', 'cinder', 'dragon', 5, 5), card('sf', 'spiritfire', 'neutral', 0, 0)],
    };
    s = reduce(s, { type: 'play', uid: 'cw' });
    expect(s.spellBonus).toEqual({ attack: 0, health: 1 }); // +1 spell Health
    expect(spellAttackBonus(s)).toBe(0); // Attack unchanged (warden hero amplify = 0)
    expect(spellHealthBonus(s)).toBe(1);
    // Spirit Fire (+6/+6) now grants +6/+7 (Health bonus folds onto Health only).
    s = reduce(s, { type: 'play', uid: 'sf', targetUid: 't' });
    const target = s.board.find((c) => c.uid === 't')!;
    expect([target.attack, target.health]).toEqual([8, 9]); // 2/2 + 6/7
    // And the card text shows the effective Health bump (Attack unchanged).
    expect(spellDisplayText('spiritfire', spellAttackBonus(s), 0, spellHealthBonus(s))).toBe('Give a minion **{{+6/+7}}**.');
  });

  it('a golden Cinderwing Matron grants +2 spell Health', () => {
    let s: RunState = { ...createRun(1), board: [], hand: [card('cw', 'cinder', 'dragon', 10, 10, { golden: true })] };
    s = reduce(s, { type: 'play', uid: 'cw' });
    expect(s.spellBonus).toEqual({ attack: 0, health: 2 });
  });

  it("Skullblade's spell-power carry-back lands in settleCombat: spellBonus.attack += 1, next spell +7/+6", () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      combatSettled: false,
      board: [card('t', 'sandbag', 'neutral', 2, 2)],
      hand: [card('sf', 'spiritfire', 'neutral', 0, 0)],
      lastCombat: combatShell({ playerSpellPower: { attack: 1, health: 0 } }),
    };
    s = reduce(s, { type: 'settleCombat' });
    expect(s.spellBonus).toEqual({ attack: 1, health: 0 }); // carried back
    // A Spirit Fire (+6/+6) now grants +7/+6 (Attack bonus folds onto Attack only).
    s = { ...s, phase: 'recruit' };
    s = reduce(s, { type: 'play', uid: 'sf', targetUid: 't' });
    const target = s.board.find((c) => c.uid === 't')!;
    expect([target.attack, target.health]).toEqual([9, 8]); // 2/2 + 7/6
  });

  it('Grave Knit (knit) run-wide +3/+2 carry-back lands in settleCombat — board, hand, and future copies', () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      combatSettled: false,
      board: [card('k1', 'knit', 'undead', 3, 2)],
      hand: [card('k2', 'knit', 'undead', 3, 2)],
      lastCombat: combatShell({ playerCardBuffs: [{ cardId: 'knit', attack: 3, health: 2 }] }),
    };
    s = reduce(s, { type: 'settleCombat' });
    expect(s.cardBuffs.knit).toEqual({ attack: 3, health: 2 }); // run-wide enchant recorded
    expect([s.board.find((c) => c.uid === 'k1')!.attack, s.board.find((c) => c.uid === 'k1')!.health]).toEqual([6, 4]); // board copy
    expect([s.hand.find((c) => c.uid === 'k2')!.attack, s.hand.find((c) => c.uid === 'k2')!.health]).toEqual([6, 4]); // hand copy
    // A FUTURE copy bought from the tavern carries the enchant too. Use a clean board/hand (the two
    // existing Grave Knits above would otherwise triple with the buy into a golden, doubling its stats).
    let s2: RunState = { ...createRun(1), embers: 9, board: [], hand: [], cardBuffs: { knit: { attack: 3, health: 2 } }, shop: [{ uid: 'x', cardId: 'knit' }] };
    s2 = reduce(s2, { type: 'buy', uid: 'x' });
    const bought = s2.hand.find((c) => c.cardId === 'knit')!;
    expect([bought.attack, bought.health]).toEqual([7, 4]); // 4/2 base + 3/2 run buff (the fixture's seeded enchant)
  });

  it("Grave Knit's run-wide buff stacks across combat deaths (+3/+2 each)", () => {
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      combatSettled: false,
      board: [card('k1', 'knit', 'undead', 3, 2)],
      hand: [],
      // Two Grave Knits died this combat → the carried entry already sums to +6/+4.
      lastCombat: combatShell({ playerCardBuffs: [{ cardId: 'knit', attack: 6, health: 4 }] }),
    };
    s = reduce(s, { type: 'settleCombat' });
    expect(s.cardBuffs.knit).toEqual({ attack: 6, health: 4 });
    expect([s.board.find((c) => c.uid === 'k1')!.attack, s.board.find((c) => c.uid === 'k1')!.health]).toEqual([9, 6]); // 3/2 + 6/4
  });

  it('Bane (Dragon/Demon) is consumed as a Demon — it eats Fodder from the tavern via tribe2', () => {
    // Bane on the board (primary Dragon, tribe2 Demon). Fred queued for the next tavern must be brought
    // out (injectPendingTavern's demon check) and devoured by Bane (consumeTavernFodder's demon check),
    // both now recognizing tribe2 === 'demon'. resolveCombat advances → next tavern injects + consumes.
    let s: RunState = {
      ...createRun(1),
      phase: 'combat',
      board: [card('bane', 'bane', 'dragon', 12, 12)],
      pendingTavern: ['fred'],
      lastCombat: combatShell({}),
    };
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.shop.find((o) => o.cardId === 'fred')).toBeUndefined(); // Fred eaten — left the tavern
    const bane = s.board.find((c) => c.uid === 'bane')!;
    expect([bane.attack, bane.health]).toEqual([13, 13]); // 12/12 + Fred's 1/1
    expect(s.fodderEaten?.[0]).toMatchObject({ eaterUid: 'bane', fodderId: 'fred' }); // Bane recorded as the eater
  });

});

describe('wave-relative board strength rating (@game/sim)', () => {
  const vanilla = (n: number, atk: number, hp: number, kw?: BoardMinion['keywords']): BoardMinion[] =>
    Array.from({ length: n }, () => (kw ? { cardId: 'alley', attack: atk, health: hp, keywords: kw } : { cardId: 'alley', attack: atk, health: hp }));
  // Build the per-wave ladders ONCE (running the bot is the slow part). A small seed/fidelity set still
  // spans weak→strong at each wave for these assertions. LAZY (not module-scope): the ladders run the bot
  // against the ACTIVE set, and module evaluation happens before `pinSet1Era`'s beforeAll — built eagerly they
  // ran on set 2's pool and saturated every rating at 1.
  let ladders!: ReturnType<typeof buildWaveLadders>;
  let lowWave!: number;
  let highWave!: number;
  beforeAll(() => {
    ladders = buildWaveLadders([1, 42], [0.3, 0.7, 1.0]);
    const waves = [...ladders.keys()].sort((a, b) => a - b);
    lowWave = waves[0]!;
    highWave = waves[waves.length - 1]!;
  });
  const avgPower = (w: number): number => {
    const L = ladders.get(w)!;
    return L.reduce((s, b) => s + b.reduce((p, m) => p + m.attack + m.health, 0), 0) / L.length;
  };

  it('is WAVE-RELATIVE — the ladder scales with the wave, so a fixed board rates no higher at a later wave (no saturation)', () => {
    expect(highWave).toBeGreaterThan(lowWave);
    expect(avgPower(highWave)).toBeGreaterThan(avgPower(lowWave)); // later waves calibrate against stronger boards
    const board = vanilla(5, 6, 6); // a fixed mid board
    const low = rateBoardForWave(board, lowWave, ladders);
    const high = rateBoardForWave(board, highWave, ladders);
    expect(low).toBeGreaterThan(0);
    expect(high).toBeLessThanOrEqual(low); // the SAME board is no stronger FOR a later wave — the old fixed gauntlet saturated to 1.0 and couldn't see this
  });

  it('rates 0 for empty, is monotonic in board strength at a fixed wave, and is deterministic', () => {
    expect(rateBoardForWave([], lowWave, ladders)).toBe(0);
    const weak = rateBoardForWave(vanilla(2, 1, 1), lowWave, ladders);
    const strong = rateBoardForWave(vanilla(7, 20, 30, ['DS', 'W']), lowWave, ladders);
    expect(weak).toBeLessThan(strong);
    expect(strong).toBeLessThanOrEqual(1);
    expect(rateBoardForWave(vanilla(2, 1, 1), lowWave, ladders)).toBe(weak); // same board+wave → same rating
  });

  it('ratingBand buckets 0..1 into BAND_COUNT bands', () => {
    expect(ratingBand(0)).toBe(0);
    expect(ratingBand(0.999)).toBe(BAND_COUNT - 1);
    expect(ratingBand(1)).toBe(BAND_COUNT - 1); // clamped, never out of range
  });
});

describe('quests (M3 framework)', () => {
  it('questOfferPlan is ARCHIVED to null on every wave; questBucketFor still splits the tiers', () => {
    // ARCHIVED 2026-08-28: `questOfferPlan` used to map waves 5 → {bucket:5} and 11 → {bucket:11} under
    // `pinSet1Era()`. The archive gate returns before the bucket mapping is reached, so every wave is null now.
    // `questBucketFor` is pure content classification and is untouched — it is what a redesign will re-read.
    expect(questOfferPlan({ ...createRun(1), wave: 5 })).toBeNull();
    expect(questOfferPlan({ ...createRun(1), wave: 11 })).toBeNull();
    expect(questOfferPlan({ ...createRun(1), wave: 4 })).toBeNull();
    expect(questOfferPlan({ ...createRun(1), wave: 8 })).toBeNull();
    expect(questOfferPlan({ ...createRun(1), wave: 12 })).toBeNull();
    // Bucket mapping: Capstone → turn 11; Lesser/Greater → turn 5, except the two promoted neutral Greaters.
    expect(questBucketFor(QUEST_INDEX['q_forest_grove']!)).toBe(5); // Lesser
    expect(questBucketFor(QUEST_INDEX['q_apex_hunt']!)).toBe(5); // Greater
    expect(questBucketFor(QUEST_INDEX['q_law_of_teeth']!)).toBe(11); // Capstone
    expect(questBucketFor(QUEST_INDEX['q_ancient_runes']!)).toBe(11); // Greater, promoted
  });

  it('CONFIG.questsEnabled = false → the whole quest system goes dark (5 & 11 become normal shop turns)', () => {
    const prev = CONFIG.questsEnabled;
    CONFIG.questsEnabled = false;
    try {
      // The single gate short-circuits, so both the reducer's phase check and the offer generator go quiet.
      expect(questOfferPlan({ ...createRun(1), wave: 5 })).toBeNull();
      expect(questOfferPlan({ ...createRun(1), wave: 11 })).toBeNull();
      // …and a live advance INTO a quest-wave opens the NORMAL shop — no quest phase, no offer.
      let s: RunState = { ...createRun(1), wave: 4, phase: 'recruit', resolve: 999, maxResolve: 999, armor: 999, board: [{ uid: 't1', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 50, keywords: ['T'], golden: false }] };
      s = reduce(s, { type: 'faceOmen' });
      s = reduce(s, { type: 'resolveCombat' });
      expect(s.wave).toBe(5);
      expect(s.questOffer).toBeUndefined();
      expect(s.shop.length).toBeGreaterThan(0);
    } finally {
      CONFIG.questsEnabled = prev;
    }
  });

  it('generateQuestOffer: 4 quests of the bucket — exactly one neutral + 3 distinct tribes', () => {
    const offer = generateQuestOffer({ ...createRun(1), wave: 5 }, { bucket: 5 });
    expect(offer.length).toBe(4);
    const defs = offer.map((id) => QUEST_INDEX[id]!);
    expect(defs.every((q) => questBucketFor(q) === 5)).toBe(true);
    expect(defs.filter((q) => q.tribe === 'neutral').length).toBe(1); // neutral always, exactly one
    expect(new Set(defs.map((q) => q.tribe)).size).toBe(4); // 1 neutral + 3 distinct non-neutral tribes
    expect(new Set(offer).size).toBe(offer.length); // no duplicate quest within the offer
  });

  it('never re-offers a quest you already hold', () => {
    const first = generateQuestOffer({ ...createRun(1), wave: 5 }, { bucket: 5 });
    const taken = first.map((id) => ({ questId: id, progress: 0, completed: false }));
    const second = generateQuestOffer({ ...createRun(1), wave: 5, activeQuests: taken }, { bucket: 5 });
    expect(second.some((id) => first.includes(id))).toBe(false); // every slot is a fresh, un-taken quest
  });

  it('generateQuestOffer is deterministic (seeded off seed + wave)', () => {
    expect(generateQuestOffer({ ...createRun(7), wave: 11 }, { bucket: 11 })).toEqual(generateQuestOffer({ ...createRun(7), wave: 11 }, { bucket: 11 }));
  });

  it('the two main quest turns guarantee your most-played tribe is offered', () => {
    const beastId = BUYABLE_CARDS.find((c) => c.tribe === 'beast')!.id;
    const beast = (uid: string): BoardCard => ({ uid, cardId: beastId, tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false });
    const offer = generateQuestOffer({ ...createRun(1), wave: 11, board: [beast('b1'), beast('b2'), beast('b3')] }, { bucket: 11 });
    expect(offer.map((id) => QUEST_INDEX[id]!.tribe)).toContain('beast');
  });

  it('advancing into wave 5 opens a NORMAL shop — no quest phase, and nothing is locked behind one', () => {
    // ARCHIVED 2026-08-28. This used to assert the quest-turn ceremony: the offer opens with the tavern already
    // rolled behind it, tavern actions locked until a pick, and `buyQuest` not re-rolling the shop. What must
    // be true now is the opposite AND stronger — the wave-5 advance must land on an ordinary, fully PLAYABLE
    // shop turn. A gate that produced no offer but still set the modal flag would soft-lock the run here, so
    // the `roll` below is the real assertion: it must actually do something.
    let s: RunState = { ...createRun(1), wave: 4, phase: 'recruit', resolve: 200 };
    s = reduce(s, { type: 'faceOmen' }); // → combat (empty board loses, but survives at 200 Resolve)
    s = reduce(s, { type: 'resolveCombat' }); // → advance to wave 5
    expect(s.wave).toBe(5);
    expect(s.questOffer, 'wave 5 is an ordinary shop turn now').toBeUndefined();
    expect(s.activeQuests ?? []).toEqual([]);
    expect(s.shop.length).toBeGreaterThan(0);
    // NOT locked: a normal tavern action goes through (a new state, not the same reference back).
    const rolled = reduce({ ...s, embers: 10 }, { type: 'roll' });
    expect(rolled.shop.length).toBeGreaterThan(0);
    expect(rolled, 'the shop is live — no phantom modal lock').not.toBe(s);
  });

  it('an objective ticks on its tracked action and applies its reward at the threshold', () => {
    // q_forest_grove = objective "Summon 8 Beasts" → reward: a random Beast to hand. Playing a Beast that lands
    // cleanly (no Battlecry / summon buff / Magnetic / token-summon) ticks `summon` by exactly 1.
    const beast = BUYABLE_CARDS.find(
      (c) => c.tribe === 'beast' && !c.spell && !c.chooseOne && !c.target && !c.keywords.includes('M') && !c.effects.some((e) => e.on === 'onPlay' || e.on === 'onSummon'),
    )!;
    const mk = (uid: string): BoardCard => ({ uid, cardId: beast.id, tribe: beast.tribe, attack: beast.attack, health: beast.health, keywords: [...beast.keywords], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_forest_grove', progress: 6, completed: false }], hand: [mk('h1'), mk('h2')], board: [] };
    s = reduce(s, { type: 'play', uid: 'h1' });
    expect(s.activeQuests![0]!.progress).toBe(7);
    expect(s.activeQuests![0]!.completed).toBe(false);
    s = reduce(s, { type: 'play', uid: 'h2' });
    // Forest Grove is REPEATABLE: the 8-Beast threshold fires the reward and re-arms (progress resets, not completed).
    expect(s.activeQuests![0]!.completed).toBe(false);
    expect(s.activeQuests![0]!.progress).toBe(0); // 8 − 8, re-armed
    // Reward: a random Beast conjured to hand.
    expect(s.hand.some((c) => { const d = CARD_INDEX[c.cardId]; return d?.tribe === 'beast' || d?.tribe2 === 'beast'; })).toBe(true);
  });

  it('a full bot run passes cleanly through the old quest turns and picks up NO quest (no soft-lock)', () => {
    const end = playToEnd(1);
    expect(['gameover', 'victory']).toContain(end.phase); // terminated, not stuck at the step cap
    // ARCHIVED 2026-08-28: this used to assert one quest bought per quest-turn reached. A whole bot run driving
    // the real reducer past waves 5 and 11 is the broadest evidence available that the archive is total — the
    // driver takes every offer it is shown, so an empty `activeQuests` at the end means it was never shown one.
    expect(end.activeQuests ?? [], 'a full run acquired a quest — an offer leaked somewhere').toEqual([]);
  });

  it('a summon objective counts tokens, not just the played card (Pennycat = 2 toward the goal)', () => {
    // Forest Grove wants 8 Beast summons. Pennycat (beast, played) + its Stray (beast token) = 2 in ONE play —
    // the "every minion entering the board" rule. From progress 4, two plays (+2 each) clear the bar. Two copies
    // each → no triples.
    const mk = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_forest_grove', progress: 4, completed: false }], hand: [mk('a1'), mk('a2')], board: [] };
    s = reduce(s, { type: 'play', uid: 'a1' });
    expect(s.activeQuests![0]!.progress).toBe(6); // 4 + (Pennycat + its summoned Stray)
    expect(s.activeQuests![0]!.completed).toBe(false);
    s = reduce(s, { type: 'play', uid: 'a2' });
    expect(s.activeQuests![0]!.progress).toBe(0); // 2 more entries clear the 8-Beast bar → repeatable re-arm
  });

  it('a summon objective is tribe-gated: playing NEUTRAL minions does not tick "Summon 5 Beasts"', () => {
    const plain = BUYABLE_CARDS.find((c) => c.tribe === 'neutral' && !c.tribe2 && !c.chooseOne && !c.target && !c.effects.some((e) => e.on === 'onPlay' || e.on === 'onSummon'));
    if (!plain) return; // no vanilla neutral in the set — skip rather than false-fail
    const mk = (uid: string): BoardCard => ({ uid, cardId: plain.id, tribe: plain.tribe, attack: plain.attack, health: plain.health, keywords: [...plain.keywords], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_forest_grove', progress: 0, completed: false }], hand: [mk('n1'), mk('n2')], board: [] };
    s = reduce(s, { type: 'play', uid: 'n1' });
    s = reduce(s, { type: 'play', uid: 'n2' });
    expect(s.activeQuests![0]!.progress).toBe(0); // neutral summons don't count toward a Beast objective
  });

  it('Forest Grove (repeatable): clearing the 8-Beast bar grants a Beast AND re-arms for another', () => {
    // Alleycat (beast, played) + its Stray (beast token) = 2 Beast summons per play; from progress 4, two plays
    // clear the 8-Beast bar. Repeatable → the reward fires and progress resets (no `completed`, no `repeatInTurns`).
    const mk = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_forest_grove', progress: 4, completed: false }], hand: [mk('m1'), mk('m2')], board: [] };
    for (const uid of ['m1', 'm2']) s = reduce(s, { type: 'play', uid });
    expect(s.activeQuests![0]!.completed).toBe(false); // repeatable — re-arms instead of completing
    expect(s.activeQuests![0]!.progress).toBe(0); // 8 − 8
    // Immediate reward: a random Beast landed in hand.
    expect(s.hand.some((c) => { const d = CARD_INDEX[c.cardId]; return !!d && (d.tribe === 'beast' || d.tribe2 === 'beast'); })).toBe(true);
    // No delayed re-grant is scheduled (repeatable, not `repeatInTurns`).
    expect(s.pendingQuestRewards ?? []).toEqual([]);
  });

  it('a "Trigger N Shouts" objective ticks once per Battlecry fire (Echoing Roar)', () => {
    const mk = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_echoing_roar', progress: 0, completed: false }], hand: [mk('a1'), mk('a2')], board: [] };
    s = reduce(s, { type: 'play', uid: 'a1' });
    expect(s.activeQuests![0]!.progress).toBe(1); // one Shout fired = one trigger
    s = reduce(s, { type: 'play', uid: 'a2' });
    expect(s.activeQuests![0]!.progress).toBe(2);
  });

  it('Food for Gold: every 7 Gold spent bumps the run-wide Fodder aura (+ queues a Fodder via pendingTavern)', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 50, freeRolls: 0, foodForGold: { per: 7, attack: 1, health: 1 }, foodForGoldTick: 0 };
    for (let i = 0; i < 6; i++) s = reduce(s, { type: 'roll' }); // 6 Gold spent — below the 7 threshold
    expect(s.cardBuffs?.fred).toBeUndefined();
    expect(s.foodForGoldTick).toBe(6);
    s = reduce(s, { type: 'roll' }); // 7th Gold → crosses the threshold once
    expect(s.cardBuffs?.fred).toEqual({ attack: 1, health: 1 }); // the run-wide Fodder aura bumped +1/+1
    expect(s.foodForGoldTick).toBe(0); // 7 − 7 = 0 remainder (the Fodder was queued to the shop via pendingTavern)
  });

  it('Twin Sun Oath: triggering a Shout buffs your leftmost + rightmost board minion +5/+5 (edges only)', () => {
    const penny = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    const tank = (uid: string, hp: number): BoardCard => ({ uid, cardId: 'sandbag', tribe: 'neutral', attack: 0, health: hp, keywords: ['T'], golden: false });
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', shoutEdgeBuff: { attack: 5, health: 5 },
      board: [tank('L', 40), penny('M'), tank('R', 50)],
      hand: [penny('h')],
    };
    s = reduce(s, { type: 'play', uid: 'h' });
    // The played Shout (Pennycat) fired one Battlecry → the board's current leftmost + rightmost each gained +5/+5.
    const L = s.board.find((c) => c.uid === 'L')!;
    expect([L.attack, L.health]).toEqual([5, 45]); // leftmost, still board[0]
    const last = s.board[s.board.length - 1]!;
    expect([last.attack, last.health]).toEqual([6, 6]); // rightmost is the freshly-summoned 1/1 Stray → +5/+5
    // The pre-existing interior minions ('M', and 'R' which the play pushed off the right edge) are untouched.
    expect([s.board.find((c) => c.uid === 'M')!.attack, s.board.find((c) => c.uid === 'M')!.health]).toEqual([1, 1]);
    expect([s.board.find((c) => c.uid === 'R')!.attack, s.board.find((c) => c.uid === 'R')!.health]).toEqual([0, 50]);
  });

  it('shout-repeat rewards stack ADDITIVELY with Drakko + each other + themselves (owner ruling 2026-07-08)', () => {
    // `lastShoutFires` is how many times the played Battlecry fired — the additive total across every source.
    const penny = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    // Drakko (drummer) + Warm Embers (first Shout each round triggers twice): first Shout = 1 + 1(Drakko) + 1(WE) = 3.
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', shoutFirstDoubleEachRound: true,
      board: [{ uid: 'd', cardId: 'drummer', tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: false }],
      hand: [penny('p1')],
    };
    s = reduce(s, { type: 'play', uid: 'p1' });
    expect(s.lastShoutFires).toBe(3);

    // Golden Drakko (+2) + Hoardwake ×1 (+1 always) + Warm Embers (+1 first): first = 1+2+1+1 = 5; next = 1+2+1 = 4.
    let t: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', shoutFirstDoubleEachRound: true, shoutExtraAlways: 1,
      board: [{ uid: 'd', cardId: 'drummer', tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: true }],
      hand: [penny('p1'), penny('p2')],
    };
    t = reduce(t, { type: 'play', uid: 'p1' });
    expect(t.lastShoutFires).toBe(5); // first Shout this round
    t = reduce(t, { type: 'play', uid: 'p2' });
    expect(t.lastShoutFires).toBe(4); // consecutive Shout (no Warm Embers freebie)
  });

  it('Drakko the Drummer makes a played Shout count TWICE toward a Shout objective', () => {
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit',
      activeQuests: [{ questId: 'q_echoing_roar', progress: 0, completed: false }], // Trigger 6 Shouts
      board: [{ uid: 'd', cardId: 'drummer', tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: false }], // Drakko: Battlecries fire twice
      hand: [{ uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }], // Pennycat: a Battlecry (Shout)
    };
    s = reduce(s, { type: 'play', uid: 'a' });
    expect(s.activeQuests![0]!.progress).toBe(2); // Drakko re-fires the Battlecry → 2 Shout triggers
  });

  it('Warm Embers: a banked charge makes the next played Shout trigger twice (Pennycat → 2 Strays), then reverts', () => {
    const mk = (uid: string): BoardCard => ({ uid, cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });
    // Charged: Pennycat's Battlecry fires twice → 2 Strays; one charge is spent.
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', shoutDoubleCharges: 2, hand: [mk('a1')], board: [] };
    s = reduce(s, { type: 'play', uid: 'a1' });
    expect(s.board.filter((c) => c.cardId === 'stray').length).toBe(2);
    expect(s.shoutDoubleCharges).toBe(1);
    // Uncharged: the same play summons a single Stray (Drakko-free baseline).
    let t: RunState = { ...createRun(1), tier: 6, phase: 'recruit', shoutDoubleCharges: 0, hand: [mk('b1')], board: [] };
    t = reduce(t, { type: 'play', uid: 'b1' });
    expect(t.board.filter((c) => c.cardId === 'stray').length).toBe(1);
  });
});

describe('Dragon quests + reward minions', () => {
  const dragon = (uid: string, cardId = 'cleric', attack = 3, health = 3): BoardCard => ({ uid, cardId, tribe: 'dragon', attack, health, keywords: [], golden: false });

  it('Hoard Whelp — Sell: get 6 Gold (golden 12)', () => {
    let s: RunState = { ...createRun(1), phase: 'recruit', embers: 0, board: [{ uid: 'h', cardId: 'hoardwhelp', tribe: 'dragon', attack: 3, health: 2, keywords: [], golden: false }] };
    s = reduce(s, { type: 'sell', uid: 'h' });
    // base sell value + the on-sell 6 Gold.
    expect(s.embers).toBe(CONFIG.sellValue + 6);
  });

  it('Hoard Whelp — End of Turn: get a random Tier 1 Spell or Minion (golden 2)', () => {
    const whelp = (golden: boolean): BoardCard => ({ uid: 'h', cardId: 'hoardwhelp', tribe: 'dragon', attack: 3, health: 2, keywords: [], golden });
    let s: RunState = {
      ...createRun(1), tier: 3, phase: 'recruit', embers: 0, hand: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      board: [whelp(false)],
    };
    s = reduce(s, { type: 'faceOmen' }); // fires End of Turn before combat
    expect(s.hand.length).toBe(1);
    expect(CARD_INDEX[s.hand[0]!.cardId]!.tier).toBe(1); // exactly Tier 1 (spell or minion)
    // Golden grants two.
    let g: RunState = {
      ...createRun(1), tier: 3, phase: 'recruit', embers: 0, hand: [],
      tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'],
      board: [whelp(true)],
    };
    g = reduce(g, { type: 'faceOmen' });
    expect(g.hand.length).toBe(2);
    expect(g.hand.every((c) => CARD_INDEX[c.cardId]!.tier === 1)).toBe(true);
  });

  it('Skybound Pact (tribeStats) advances by +Attack/+Health buffs granted to Dragons', () => {
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', embers: 10,
      activeQuests: [{ questId: 'q_skybound_pact', progress: 0, completed: false }],
      board: [dragon('d')], hand: [{ uid: 'gr', cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }],
    };
    s = reduce(s, { type: 'play', uid: 'gr' }); // Growth: +1/+1 to the board Dragon → +2 stats
    expect(s.activeQuests![0]!.progress).toBe(2);
  });

  it('Hoardwake Ritual (shoutRepeat always) makes a played Shout fire an extra time', () => {
    // Two Trail Foragers on board; playing a Beast fires no Battlecry — use Pennycat (Battlecry: summon a Stray).
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', shoutExtraAlways: 1,
      hand: [{ uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }], board: [],
    };
    s = reduce(s, { type: 'play', uid: 'a' });
    // Pennycat's Battlecry fires twice (base + the permanent extra) → 2 Strays.
    expect(s.board.filter((c) => c.cardId === 'stray').length).toBe(2);
  });

  it('Skybound Archivist — End of Turn: weakest Dragon gains 50% of the strongest Dragon\'s stats', () => {
    let s: RunState = {
      ...createRun(1), phase: 'recruit',
      board: [
        { uid: 'arc', cardId: 'skybound', tribe: 'dragon', attack: 5, health: 4, keywords: [], golden: false },
        { uid: 'strong', cardId: 'cleric', tribe: 'dragon', attack: 10, health: 10, keywords: [], golden: false },
        { uid: 'weak', cardId: 'cleric', tribe: 'dragon', attack: 1, health: 1, keywords: [], golden: false },
      ],
    };
    s = reduce(s, { type: 'faceOmen' }); // End of Turn fires
    const weak = s.board.find((c) => c.uid === 'weak')!;
    expect([weak.attack, weak.health]).toEqual([1 + 5, 1 + 5]); // +50% of 10/10 = +5/+5
  });

  it("Taragosa's Heir amplifies its OWN stat gains (×2, golden ×3) from any source", () => {
    const buff = { uid: 'gr', cardId: 'growth', tribe: 'neutral' as const, attack: 0, health: 1, keywords: [], golden: false };
    // ×2: Growth buffs the board Dragon +1/+1; the Heir doubles its own gain → +2/+2.
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', embers: 30,
      board: [{ uid: 'heir', cardId: 'taragosaheir', tribe: 'dragon', attack: 7, health: 6, keywords: [], golden: false }],
      hand: [{ ...buff, uid: 'g1' }],
    };
    s = reduce(s, { type: 'play', uid: 'g1' });
    let heir = s.board.find((c) => c.uid === 'heir')!;
    expect([heir.attack, heir.health]).toEqual([7 + 2, 6 + 2]); // +1/+1 natural, doubled
    // ×3: a golden Heir triples the same +1/+1 → +3/+3.
    let g: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', embers: 30,
      board: [{ uid: 'heir', cardId: 'taragosaheir', tribe: 'dragon', attack: 7, health: 6, keywords: [], golden: true }],
      hand: [{ ...buff, uid: 'g1' }],
    };
    g = reduce(g, { type: 'play', uid: 'g1' });
    heir = g.board.find((c) => c.uid === 'heir')!;
    expect([heir.attack, heir.health]).toEqual([7 + 3, 6 + 3]);
  });

  it("Taragosa's Heir also amplifies its COMBAT stat gains (Engraved carry-back ×2, golden ×3)", () => {
    // The Heir is Engraved, so a +10/+10 gain it takes in combat carries back at settle — and its amplifier
    // doubles that carry-back (golden triples), so combat counts toward its growth like recruit gains do.
    const settle = (golden: boolean): RunState => reduce({
      ...createRun(1), phase: 'combat',
      board: [{ uid: 'h', cardId: 'taragosaheir', tribe: 'dragon', attack: 7, health: 6, keywords: ['EG'] as Keyword[], golden }],
      lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, playerPermaBuffs: [{ sourceUid: 'h', attack: 10, health: 10, engraved: true }] },
    }, { type: 'resolveCombat' });
    const h2 = settle(false).board.find((c) => c.uid === 'h')!;
    expect([h2.attack, h2.health]).toEqual([7 + 20, 6 + 20]); // +10 combat gain ×2
    const h3 = settle(true).board.find((c) => c.uid === 'h')!;
    expect([h3.attack, h3.health]).toEqual([7 + 30, 6 + 30]); // golden ×3
  });
});

describe('Beast quests (combat objectives + rewards)', () => {
  // A minimal settled CombatResult with an injectable quest tally, driven through the real `resolveCombat`
  // settle path — so combat-phase objectives advance exactly as they do after a live fight.
  const combatWith = (over: Partial<CombatResult>): CombatResult => ({
    events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0,
    initial: { player: [], enemy: [] }, ...over,
  });
  const zeroTally = () => ({ attack: 0, summonCombat: 0, slaughter: 0, slaughterKeyword: 0, attackByTribe: {}, summonCombatByTribe: {}, slaughterByTribe: {}, statGainByTribe: {} });
  const settle = (quest: string, over: Partial<CombatResult>, extra?: Partial<RunState>): RunState =>
    reduce({ ...createRun(1), phase: 'combat', combatSettled: false, lastCombat: combatWith(over), activeQuests: [{ questId: quest, progress: 0, completed: false }], ...extra }, { type: 'resolveCombat' });

  it('Blood Trail (buy 5 Beasts) completes on the 5th Beast buy and arms the combat flag', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10,
      activeQuests: [{ questId: 'q_blood_trail', progress: 4, completed: false }],
      shop: [{ uid: 'x', cardId: 'pack' }] };
    s = reduce(s, { type: 'buy', uid: 'x' }); // 5th Beast buy → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.questFlags?.bloodTrail).toBe(true);
  });

  it('Skybound Pact (tribeStats, Dragons) counts COMBAT stat gains — buffs to Dragons in the fight advance it', () => {
    const s = settle('q_skybound_pact', { playerQuestTally: { ...zeroTally(), statGainByTribe: { dragon: 40 } } });
    expect(s.activeQuests![0]!.completed).toBe(true);
    // Non-dragon combat stat gains don't count toward the Dragon objective.
    const other = settle('q_skybound_pact', { playerQuestTally: { ...zeroTally(), statGainByTribe: { beast: 40 } } });
    expect(other.activeQuests![0]!.completed).toBe(false);
  });

  it('a repeatable quest bumps completionCount (never sets `completed`) so telemetry can see it', () => {
    // Forest Grove: "Summon 8 Beasts", repeatable. One big combat fires it — progress resets, quest stays active.
    const s = settle('q_forest_grove', { playerQuestTally: { ...zeroTally(), summonCombat: 8, summonCombatByTribe: { beast: 8 } } });
    expect(s.activeQuests![0]!.completed).toBe(false);     // repeatable never "completes"…
    expect(s.activeQuests![0]!.completionCount).toBe(1);   // …but records the fire (for completion metrics/trophies)
    // A one-shot quest sets BOTH completed and completionCount.
    const oneShot = settle('q_leader_of_the_pack', { playerQuestTally: { ...zeroTally(), attack: 18, attackByTribe: { beast: 18 } } });
    expect(oneShot.activeQuests![0]!.completed).toBe(true);
    expect(oneShot.activeQuests![0]!.completionCount).toBe(1);
  });

  it('Leader of the Pack (attack 18 w/ Beasts): grants a GOLDEN Pack Leader + 10 Gold', () => {
    const control = settle('q_blood_trail', { enemyDeaths: 0 }); // baseline next-shop Gold (no gainGold reward)
    const s = settle('q_leader_of_the_pack', { playerQuestTally: { ...zeroTally(), attack: 18, attackByTribe: { beast: 18 } } });
    expect(s.activeQuests![0]!.completed).toBe(true);
    const pack = s.hand.find((c) => c.cardId === 'packleader');
    expect(pack).toBeDefined();
    expect(pack!.golden).toBe(true); // a GILDED Pack Leader
    expect(s.embers).toBe(control.embers + 10); // + 10 Gold banked into the next shop
  });

  it('Forest Grove (a `summon` objective) counts COMBAT Beast summons, not just recruit ones', () => {
    // Combat-summoned Beasts (tokens, Reborn, etc.) tick the "Summon 8 Beasts" objective via the combat tally —
    // previously only recruit summons counted.
    const s = settle('q_forest_grove', { playerQuestTally: { ...zeroTally(), summonCombat: 8, summonCombatByTribe: { beast: 8 } } });
    expect(s.activeQuests![0]!.progress).toBe(0); // repeatable — 8 combat Beast summons cleared the bar + re-armed
  });

  it('unique quest-reward cards are token-flagged out of the shop + spell pools', () => {
    const buyable = new Set(BUYABLE_CARDS.map((c) => c.id));
    const spells = new Set(SPELL_CARDS.map((c) => c.id));
    for (const id of ['bloodlust', 'anomalyreactor', 'gravebody', 'echowarden']) {
      expect(CARD_INDEX[id]).toBeDefined(); // still exists (grantable / summonable)
      expect(buyable.has(id)).toBe(false); // never rolls as a shop minion
      expect(spells.has(id)).toBe(false); // never rolls as the offered spell
    }
  });

  it('Anomaly Reactor: gives the target ALL types — counts as every tribe + accepts any Magnetic', () => {
    const beast: BoardCard = { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    const spell: BoardCard = { uid: 'sp', cardId: 'anomalyreactor', tribe: 'mech', attack: 0, health: 1, keywords: [], golden: false };
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, board: [beast], hand: [spell] };
    // A single targeted cast (no Choose One) — applies immediately and consumes the spell.
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'b' });
    expect(s.chooseOne).toBeUndefined();
    expect(s.hand.some((c) => c.uid === 'sp')).toBe(false);
    const target = s.board.find((c) => c.uid === 'b')!;
    expect(target.allTribes).toBe(true);
    for (const t of ['beast', 'dragon', 'undead', 'mech', 'demon'] as const) expect(isTribe(target, t)).toBe(true);
    expect(isTribe(target, 'neutral')).toBe(false); // 'neutral' is never a tribe match
    // A Cling Drone (Mech Magnetic) can now weld onto it (it counts as Mech); it couldn't before.
    expect(magnetizesTo('cling', 'alley', undefined, true)).toBe(true);
    expect(magnetizesTo('cling', 'alley')).toBe(false);
  });

  it('Attachment Issues (cast 14 spells) arms a permanent 1-Gold Attachment in every shop', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10,
      activeQuests: [{ questId: 'q_attachment_issues', progress: 13, completed: false }],
      board: [], hand: [{ uid: 'sp', cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    s = reduce(s, { type: 'play', uid: 'sp' }); // 14th spell cast → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.attachmentCost).toBe(1);
    expect(s.alwaysAttachmentShop).toBe(true);
    // Every subsequent shop roll contains a Magnetic offer priced at the deal.
    let t: RunState = { ...s, tier: 6, embers: 20, freeRolls: 0 };
    for (let i = 0; i < 4; i++) {
      t = reduce(t, { type: 'roll' });
      const mag = t.shop.find((o) => CARD_INDEX[o.cardId]?.keywords.includes('M'));
      expect(mag).toBeDefined();
      expect(mag!.cost).toBe(1);
    }
  });

  it('Fried Circuits (spendGold 40): completes on the 40th Gold and arms the escalating shop-Mech buff', () => {
    // Spend the last Gold to reach 40 → completes → arms the escalating step.
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, freeRolls: 0,
      activeQuests: [{ questId: 'q_fried_circuits', progress: 39, completed: false }] };
    s = reduce(s, { type: 'roll' }); // 40th Gold spent → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.friedCircuitsStepAtk).toBe(4);
    expect(s.friedCircuitsStepHp).toBe(5);
    // Escalating buff: buy 1 → remaining Mech offers +4/+5; buy 2 → +8/+10 more (cumulative).
    let t: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 50, friedCircuitsStepAtk: 4, friedCircuitsStepHp: 5, friedCircuitsBuys: 0,
      shop: [{ uid: 'm1', cardId: 'drone' }, { uid: 'm2', cardId: 'drone' }, { uid: 'm3', cardId: 'drone' }] };
    t = reduce(t, { type: 'buy', uid: 'm1' });
    expect(t.shop.find((o) => o.uid === 'm2')!.atk).toBe(4); // +4 after the 1st buy
    expect(t.shop.find((o) => o.uid === 'm2')!.hp).toBe(5); // …and +5 Health (asymmetric)
    t = reduce(t, { type: 'buy', uid: 'm2' });
    expect(t.shop.find((o) => o.uid === 'm3')!.atk).toBe(12); // +4 (1st buy) + 8 (2nd buy) = 12
    expect(t.shop.find((o) => o.uid === 'm3')!.hp).toBe(15); // +5 + 10 = 15
  });

  it('Fried Circuits (spendGold 40): 20 Gold alone does NOT complete it', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 50, freeRolls: 0, activeQuests: [{ questId: 'q_fried_circuits', progress: 0, completed: false }] };
    for (let i = 0; i < 20; i++) s = reduce(s, { type: 'roll' }); // spend 20 Gold (short of 40)
    expect(s.activeQuests![0]!.progress).toBe(20);
    expect(s.activeQuests![0]!.completed).toBe(false); // 20 < 40
  });

  it('Forsaken Will (spend 26 Gold): completes, then spells buff Undead +3 like the Weaver', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, freeRolls: 0,
      activeQuests: [{ questId: 'q_forsaken_will', progress: 25, completed: false }] };
    s = reduce(s, { type: 'roll' }); // 26th Gold spent → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.forsakenWillAttack).toBe(3);
    // Casting a spell now behaves EXACTLY like the Forsaken Weaver: +3 baked into every current Undead AND
    // stacked into undeadBuyAtk so future undead buys inherit it.
    let t: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 20, forsakenWillAttack: 3,
      board: [{ uid: 'u', cardId: 'soulsman', tribe: 'undead', attack: 3, health: 3, keywords: [], golden: false }],
      hand: [{ uid: 'sp', cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    t = reduce(t, { type: 'play', uid: 'sp' });
    expect(t.board.find((c) => c.uid === 'u')!.attack).toBe(6); // +3 baked into the Undead's stats
    expect(t.undeadBuyAtk).toBe(3); // and future Undead buys inherit it
  });

  it('The Red Trail (spend 18 Gold) completes and schedules the recurring Bloodlust grant', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, freeRolls: 0,
      activeQuests: [{ questId: 'q_the_red_trail', progress: 17, completed: false }] };
    s = reduce(s, { type: 'roll' }); // 18th Gold spent → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.questRecurringGrants).toContain('bloodlust');
  });

  it('Apex Hunt (slaughter WITH Beasts) counts only beast-attributed kills', () => {
    // 6 slaughters but only 3 by Beasts → the beast-narrowed objective sits at 3/4, incomplete.
    const s = settle('q_apex_hunt', { playerQuestTally: { ...zeroTally(), slaughter: 6, slaughterByTribe: { beast: 3 } } });
    expect(s.activeQuests![0]!.progress).toBe(3);
    expect(s.activeQuests![0]!.completed).toBe(false);
  });

  it('Den Marker (beastPlayBuff): played Beasts gain +2/+2, improving +2/+2 every 3 Beasts', () => {
    // Four DISTINCT vanilla Beasts (no Battlecry / summon / token, distinct ids so no triple) — each play ticks once.
    const cleanBeasts = BUYABLE_CARDS.filter(
      (c) => c.tribe === 'beast' && !c.spell && !c.chooseOne && !c.target && !c.keywords.includes('M') && !c.effects.some((e) => e.on === 'onPlay' || e.on === 'onSummon'),
    ).slice(0, 4);
    const uids = ['b1', 'b2', 'b3', 'b4'];
    const baseOf = new Map(cleanBeasts.map((d, i) => [uids[i]!, d]));
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit',
      denMarker: { attack: 2, health: 2, step: 2, per: 3, count: 0 }, // the armed quest aura
      hand: cleanBeasts.map((d, i) => ({ uid: uids[i]!, cardId: d.id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false })),
      board: [],
    };
    for (const uid of uids) s = reduce(s, { type: 'play', uid });
    const gain = (uid: string): number => s.board.find((c) => c.uid === uid)!.attack - baseOf.get(uid)!.attack;
    expect(gain('b1')).toBe(2); // +2/+2
    expect(gain('b2')).toBe(2);
    expect(gain('b3')).toBe(2); // 3rd Beast → after it, the magnitude climbs to +4/+4
    expect(gain('b4')).toBe(4); // 4th Beast gets the improved +4/+4
    expect(s.board.find((c) => c.uid === 'b4')!.health - baseOf.get('b4')!.health).toBe(4);
  });

  it('Den Marker: completing q_den_marker (spendGold) arms the run-wide beast-play aura', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 40, shop: [{ uid: 'x', cardId: 'alley' }],
      activeQuests: [{ questId: 'q_den_marker', progress: 27, completed: false }] };
    s = reduce(s, { type: 'buy', uid: 'x' }); // a 3-Gold buy → 30 spent total → quest completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.denMarker).toMatchObject({ attack: 2, health: 2, step: 2, per: 3 });
  });

  it('Echoing Coop (buy 18 cards) completes on the 18th buy and arms the combat flag', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10,
      activeQuests: [{ questId: 'q_echoing_coop', progress: 17, completed: false }],
      shop: [{ uid: 'x', cardId: 'pack' }] };
    s = reduce(s, { type: 'buy', uid: 'x' }); // 18th buy → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.questFlags?.echoingCoop).toBe(true);
  });

  it('a Beast gain on the combat result never becomes run-wide Beast stats (combat-only, R-AURA-03)', () => {
    // The Old Hunt / Beastial Swarm no longer carry anything back; the channel only grows an armed Pack
    // Mentality's LEVEL. With no Pack Mentality armed, a stray gain changes nothing.
    const beast: BoardCard = { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false };
    const s = settle('q_capstone_neutral', { playerBeastBuyAtkGain: 21 }, { board: [beast] });
    expect(s.beastBuyAtk ?? 0).toBe(0);
    expect(s.board[0]!.attack).toBe(2);
  });

  it('Feed the Alpha (recurringGrant) conjures its spell to hand every turn', () => {
    const tank: BoardCard = { uid: 't', cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 50, keywords: ['T'], golden: false };
    let s: RunState = { ...createRun(1), wave: 1, tier: 6, phase: 'recruit', resolve: 999, maxResolve: 999, armor: 999, board: [tank], hand: [], questRecurringGrants: ['feedalpha'] };
    s = reduce(s, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.hand.some((c) => c.cardId === 'feedalpha')).toBe(true);
  });

  it("Trail Forager's sell value climbs +1 per Beast played", () => {
    const forager: BoardCard = { uid: 'f', cardId: 'trailforager', tribe: 'beast', attack: 1, health: 4, keywords: [], golden: false };
    const beast: BoardCard = { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [forager], hand: [beast] };
    expect(sellValueOf(s.board[0]!)).toBe(3); // base 3g
    s = reduce(s, { type: 'play', uid: 'b' });
    const f = s.board.find((c) => c.cardId === 'trailforager')!;
    expect(f.sellBonus).toBe(1);
    expect(sellValueOf(f)).toBe(4); // 3 + 1 per Beast played
  });

  it('GOLDEN Trail Forager sells for 6g +2g per Beast played, and its printed golden text says so', () => {
    const forager: BoardCard = { uid: 'f', cardId: 'trailforager', tribe: 'beast', attack: 2, health: 8, keywords: [], golden: true };
    const beast: BoardCard = { uid: 'b', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [forager], hand: [beast] };
    expect(sellValueOf(s.board[0]!)).toBe(6); // golden base 6g
    s = reduce(s, { type: 'play', uid: 'b' });
    const f = s.board.find((c) => c.cardId === 'trailforager')!;
    expect(f.sellBonus).toBe(2); // +2 per Beast while golden
    expect(sellValueOf(f)).toBe(8); // 6 + 2
    // The printed golden text must state the doubled values (a fresh golden showed the 3g/1g base — owner
    // report 2026-07-16; behavior was already doubled, the display wasn't).
    expect(CARD_INDEX['trailforager']!.goldenText).toBe('**Sells** for **6g**, plus **2g** for every Beast you play.');
  });

  it('Feed the Alpha spell sells the target and feeds the right-most Beast', () => {
    const beastL: BoardCard = { uid: 'bl', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    const fodder: BoardCard = { uid: 'fo', cardId: 'sandbag', tribe: 'neutral', attack: 3, health: 5, keywords: [], golden: false };
    const beastR: BoardCard = { uid: 'br', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 0, board: [beastL, fodder, beastR], hand: [{ uid: 'sp', cardId: 'feedalpha', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'fo' });
    expect(s.board.some((c) => c.uid === 'fo')).toBe(false); // sold
    expect(s.embers).toBe(sellValueOf(fodder)); // gained the sell value
    expect(s.board.find((c) => c.uid === 'br')!.attack).toBe(4); // right-most Beast got +3/+5
    expect(s.board.find((c) => c.uid === 'bl')!.attack).toBe(1); // left Beast untouched
  });
});

describe('Undead quests — combat-objective completion + reward application', () => {
  // A minimal winning combat result carrying the tallies a quest reads; `resolveCombat` settles it, advancing
  // the active combat quests. Optional carry-backs (max gold, survivors, …) default off.
  const settleWith = (s: RunState, over: Partial<CombatResult>): RunState =>
    reduce({ ...s, phase: 'combat', lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, ...over } as CombatResult }, { type: 'resolveCombat' });

  it('friendlyDeath objective + gainGold reward (Bone Ledger): 9 deaths → +12 Gold next shop', () => {
    const base: RunState = { ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_bone_ledger', progress: 0, completed: false }] };
    // Baseline: settle the SAME fight with no quest, to read the next shop's Gold without the reward.
    const control = settleWith({ ...createRun(1), tier: 6 }, { playerDeaths: 12 });
    const s = settleWith(base, { playerDeaths: 12 });
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.embers).toBe(control.embers + 12); // the 12 Gold is banked into the next shop
  });

  it('echoRepeat "always" reward (Funeral Engine) grants a permanent extra Echo trigger', () => {
    const s = settleWith({ ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_funeral_engine', progress: 0, completed: false }] }, { playerDeathrattles: 20 });
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.echoExtraAlways).toBe(1);
  });

  it('echoRepeat "firstEachCombat" reward (Grave Contract) arms the first-Echo bonus', () => {
    const s = settleWith({ ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_grave_contract', progress: 0, completed: false }] }, { playerDeathrattles: 7 });
    expect(s.echoFirstEachCombat).toBe(1);
  });

  it('boneThrone reward (The Bone Throne, spend 35 Gold) records its death step', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, freeRolls: 0,
      activeQuests: [{ questId: 'q_the_bone_throne', progress: 34, completed: false }] };
    s = reduce(s, { type: 'roll' }); // 35th Gold spent → completes
    expect(s.boneThroneStep).toBe(4); // Avenge (4)
  });

  it('Empty Graves completes at 25 friendly deaths and arms the combat flag', () => {
    const s = settleWith({ ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_empty_graves', progress: 0, completed: false }] }, { playerDeaths: 25 });
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.questFlags?.emptyGraves).toBe(true);
  });

  it('Ossuary Rite quest completes ONCE and arms a recurring End-of-Turn grant (no echo loop) (owner 2026-07-10)', () => {
    // 25 Echo triggers vs a count-8 quest: it completes exactly ONCE (no longer repeatable) and arms a recurring
    // grant, so the Ossuary Rites it hands out can't re-complete it into an infinite loop.
    const s = settleWith({ ...createRun(1), tier: 6, hand: [], activeQuests: [{ questId: 'q_ossuary_rite', progress: 0, completed: false }] }, { playerDeathrattles: 25 });
    expect(s.activeQuests![0]!.completed).toBe(true); // done once — never re-arms on further Echoes
    expect(s.questRecurringGrants).toContain('ossuaryrite'); // recurring "End of Turn: get an Ossuary Rite"
    // Bounded: at most one Ossuary Rite per turn from the recurring grant — not the old runaway pile.
    expect(s.hand.filter((c) => c.cardId === 'ossuaryrite').length).toBeLessThanOrEqual(1);
  });

  it('Grave Robber (sell 6) grants Crypt Broker — a reward-only token, never in the shop', () => {
    const mk = (uid: string) => ({ uid, cardId: 'pack', tribe: 'beast' as const, attack: 2, health: 2, keywords: [], golden: false });
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_grave_robber', progress: 5, completed: false }], board: [mk('b1')], hand: [] };
    s = reduce(s, { type: 'sell', uid: 'b1' });
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'cryptbroker')).toBe(true);
    // Crypt Broker / Bone Taxer / Gravetwin / Ossuary Rite are token: true → excluded from the buyable pool.
    for (const id of ['cryptbroker', 'bonetaxer', 'gravetwin', 'ossuaryrite']) {
      expect(BUYABLE_CARDS.some((c) => c.id === id)).toBe(false);
    }
  });

  it('Gravetwin: Ossuary Rite fires its COPIED Echo, not nothing (owner bug 2026-07-13)', () => {
    // Gravetwin holds a copied Echo (here "Deathrattle: give your minions +1/+1"). Ossuary Rite triggers
    // "this minion's Echo" — it must fire the COPIED effect, not the (empty) def Deathrattle.
    const gt: BoardCard = { uid: 'gt', cardId: 'gravetwin', tribe: 'undead', attack: 6, health: 6, keywords: [], golden: false,
      copiedEcho: [{ on: 'onDeath', do: 'deathrattleBuffAll', params: { attack: 1, health: 1 } }] };
    const ally: BoardCard = { uid: 'a', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false };
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [gt, ally],
      hand: [{ uid: 'or', cardId: 'ossuaryrite', tribe: 'undead', attack: 0, health: 1, keywords: [], golden: false }] };
    s = reduce(s, { type: 'play', uid: 'or', targetUid: 'gt' }); // cast Ossuary Rite on Gravetwin
    expect(s.board.find((c) => c.uid === 'a')!.attack).toBe(2); // copied Echo fired → board +1/+1
  });

  it('Crypt Broker Battlecry: conjures a random Echo minion and triggers its Echo — damage included', () => {
    // Playing Crypt Broker gets a random Echo minion (a Deathrattle body) into hand and fires its Echo out of
    // combat — so the run Deathrattle tally rises even though nothing was in combat.
    // Broker given plenty of Health so it survives whatever Echo the seed conjures (a damaging Echo would
    // otherwise chip it) — the point here is that the conjured Echo FIRES out of combat, seed-agnostically.
    // (Was pinned to Blaster's AoE Echo, which is now archived, 2026-08-18.)
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [], hand: [{ uid: 'cb', cardId: 'cryptbroker', tribe: 'undead', attack: 3, health: 30, keywords: [], golden: false }] };
    const drBefore = s.deathrattlesTriggered;
    s = reduce(s, { type: 'play', uid: 'cb' });
    expect(s.hand.length).toBe(1); // the conjured Echo minion is in hand
    expect(CARD_INDEX[s.hand[0]!.cardId]!.effects.some((e) => e.on === 'onDeath')).toBe(true); // it IS an Echo minion
    expect(s.deathrattlesTriggered).toBeGreaterThanOrEqual(drBefore + 1); // its Echo fired (tallied) out of combat
  });
});

describe('Mech/neutral quests — objectives, filtered grants, new rewards, cards', () => {
  const settleWith = (s: RunState, over: Partial<CombatResult>): RunState =>
    reduce({ ...s, phase: 'combat', lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, ...over } as CombatResult }, { type: 'resolveCombat' });
  const mag = (uid: string) => ({ uid, cardId: 'moneybot', tribe: 'mech' as const, attack: 3, health: 3, keywords: ['M'] as Keyword[], golden: false });

  it('Perfect Machine (buy 7 cards) completes on the 7th buy and grants Perfect Core', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10, activeQuests: [{ questId: 'q_perfect_machine', progress: 6, completed: false }], board: [], hand: [], shop: [{ uid: 'x', cardId: 'drone' }] };
    s = reduce(s, { type: 'buy', uid: 'x' }); // 7th buy → completes (count 7)
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'perfectcore')).toBe(true);
  });

  it('Scrap Contract counts only Mech sells → grants Scrap Vendor', () => {
    // A non-Mech sell does NOT advance it; a Mech sell does.
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_scrap_contract', progress: 0, completed: false }],
      board: [{ uid: 'beast', cardId: 'pack', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }, mag('m1'), mag('m2'), mag('m3'), mag('m4'), mag('m5')], hand: [] };
    s = reduce(s, { type: 'sell', uid: 'beast' });
    expect(s.activeQuests![0]!.progress).toBe(0); // a Beast sale doesn't count
    s = reduce(s, { type: 'sell', uid: 'm1' });
    s = reduce(s, { type: 'sell', uid: 'm2' });
    s = reduce(s, { type: 'sell', uid: 'm3' });
    s = reduce(s, { type: 'sell', uid: 'm4' });
    s = reduce(s, { type: 'sell', uid: 'm5' });
    expect(s.activeQuests![0]!.progress).toBe(0); // 5 Mech sales → repeatable fires + re-arms (not completed)
    expect(s.activeQuests![0]!.completed).toBe(false);
    expect(s.hand.some((c) => c.cardId === 'scrapvendor')).toBe(true);
  });

  it('castSpell objective + rallyRepeat reward (Spark Permit): 10 spells → first-Rally bonus armed', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 10,
      activeQuests: [{ questId: 'q_spark_permit', progress: 9, completed: false }],
      board: [], hand: [{ uid: 'sp', cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] };
    s = reduce(s, { type: 'play', uid: 'sp' }); // 10th spell cast → completes
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.rallyFirstEachCombat).toBe(1);
  });

  it('Infinite Assembly (multi): 13 kills → a random Rally minion + permanent Rally doubler', () => {
    const s = settleWith({ ...createRun(1), tier: 6, hand: [], activeQuests: [{ questId: 'q_infinite_assembly', progress: 0, completed: false }] }, { playerQuestTally: { attack: 0, summonCombat: 0, slaughter: 13, slaughterKeyword: 0, attackByTribe: {}, summonCombatByTribe: {}, slaughterByTribe: {}, statGainByTribe: {} } });
    expect(s.rallyExtraAlways).toBe(1);
    expect(s.hand.length).toBe(1);
    expect(CARD_INDEX[s.hand[0]!.cardId]!.keywords.includes('RL')).toBe(true); // it IS a Rally minion
  });

  it('Shared Circuit reward records its SoC Ward count; new reward cards are reward-only tokens', () => {
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_shared_circuit', progress: 15, completed: false }], board: [], hand: [mag('h1')] };
    s = reduce(s, { type: 'play', uid: 'h1' }); // 16th attachment
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.sharedCircuitWard).toBe(3);
    for (const id of ['scrapvendor', 'chorusengine', 'perfectcore']) {
      expect(BUYABLE_CARDS.some((c) => c.id === id)).toBe(false);
    }
  });
});

describe('Demon quests — consume/imp objectives, fodder reward, flags, cards', () => {
  const settleWith = (s: RunState, over: Partial<CombatResult>): RunState =>
    reduce({ ...s, phase: 'combat', lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, ...over } as CombatResult }, { type: 'resolveCombat' });
  const demon = (uid: string, cardId: string) => ({ uid, cardId, tribe: 'demon' as const, attack: 2, health: 2, keywords: [] as Keyword[], golden: false });

  it('consumeFodder objective + fodderReward (Small Offering): Herald feeds every Demon', () => {
    // Board Demon + Herald (played) = 2 Demons each Consume a Fodder → +2 Consumed.
    let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', activeQuests: [{ questId: 'q_small_offering', progress: 6, completed: false }], board: [demon('d1', 'feed')], hand: [demon('h1', 'heraldapoc')] };
    s = reduce(s, { type: 'play', uid: 'h1' });
    expect(s.activeQuests![0]!.progress).toBe(0); // 6 + 2 Consumed = 8 → repeatable fires + re-arms
    expect(s.activeQuests![0]!.completed).toBe(false);
    expect((s.pendingTavern ?? []).filter((id) => id === 'fred').length).toBe(1); // reward queued 1 Fodder
  });

  it('Track and Fodder (slaughter 14) completes off the combat kill tally → grants Run Maw', () => {
    const s = settleWith({ ...createRun(1), tier: 6, hand: [], activeQuests: [{ questId: 'q_maw_of_the_run', progress: 0, completed: false }] },
      { playerQuestTally: { attack: 0, summonCombat: 0, slaughter: 14, slaughterKeyword: 0, attackByTribe: {}, summonCombatByTribe: {}, slaughterByTribe: {}, statGainByTribe: {} } });
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'runmaw')).toBe(true);
  });

  it('a START-OF-TURN consume advances a Consume quest immediately (not deferred to a roll)', () => {
    // A Consume Demon eats the Fodder injected at turn setup; the consume tally must tick right then — not
    // wait for the player's first refresh (owner bug 2026-07-13). wave 1 → 2 is a normal (non-quest) turn.
    // Vehicle is Small Offering (consumeFodder): Track and Fodder moved to a `slaughter` objective in the
    // 2026-07-21 balance patch, so it can no longer carry this coverage.
    const win = { events: [], result: 'win' as const, playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } };
    let s: RunState = {
      ...createRun(1), phase: 'combat',
      activeQuests: [{ questId: 'q_small_offering', progress: 0, completed: false }],
      board: [{ uid: 'd', cardId: 'maw', tribe: 'demon', attack: 2, health: 2, keywords: ['CN'], golden: false }],
      cardBuffs: { fred: { attack: 2, health: 2 } }, // the injected Fred is a 3/3
      pendingTavern: ['fred'],
      lastCombat: win,
    };
    s = reduce(s, { type: 'resolveCombat' }); // turn setup injects + the Demon eats the 3/3 Fred
    expect(s.wave).toBe(2);
    expect(s.activeQuests![0]!.progress).toBe(1); // 1 Fodder consumed, counted at turn setup (not on a later roll)
  });

  it('summonImp objective (Imp Census) reads the combat imp tally → grants a random Demon + improves Imps +1/+1', () => {
    const s = settleWith({ ...createRun(1), tier: 6, hand: [], activeQuests: [{ questId: 'q_imp_census', progress: 0, completed: false }] }, { playerImpsSummoned: 6 });
    expect(s.activeQuests![0]!.completed).toBe(false); // repeatable — fires once (6 ≥ 4), leaves progress 2, re-armed
    expect(s.activeQuests![0]!.progress).toBe(2);
    expect(s.hand.some((c) => { const d = CARD_INDEX[c.cardId]; return d?.tribe === 'demon' || d?.tribe2 === 'demon'; })).toBe(true);
    expect(s.impBuff).toEqual({ attack: 1, health: 1 }); // run-wide Imp aura bumped
  });

  it('Blueprint Cache (buffMechsPerAttachment): End of Turn buffs each Mech +3/+3 per Attachment welded on it', () => {
    const mech = (uid: string, attachments: number): BoardCard => ({ uid, cardId: 'drone', tribe: 'mech', attack: 3, health: 3, keywords: [], golden: false, attachments });
    const s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', questRecurringEndOfTurn: ['buffMechsPerAttachment'],
      board: [mech('m1', 2), mech('m2', 0)] };
    applyEndOfTurn(s);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([9, 9]); // 3 + 2 attachments × +3
    expect([s.board[1]!.attack, s.board[1]!.health]).toEqual([3, 3]); // no attachments → untouched
  });

  it('weldMagnetic increments the host Attachment count (drives Blueprint Cache)', () => {
    const host: BoardCard = { uid: 'h', cardId: 'drone', tribe: 'mech', attack: 2, health: 2, keywords: [], golden: false };
    const s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', board: [host] };
    weldMagnetic(s, s.board[0]!, { source: 'Cling', attack: 1, health: 1, keywords: [], mana: 0 });
    expect(s.board[0]!.attachments).toBe(1);
  });

  it('Pit Without End (summonImp) arms its board-wipe Imp count; new cards are reward-only tokens', () => {
    const s = settleWith({ ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_pit_without_end', progress: 39, completed: false }] }, { playerImpsSummoned: 1 });
    expect(s.activeQuests![0]!.completed).toBe(true); // 39 + 1 = 40
    expect(s.pitWithoutEndImps).toBe(7);
    for (const id of ['contractimp', 'heraldapoc', 'runmaw', 'implosion']) {
      expect(BUYABLE_CARDS.some((c) => c.id === id)).toBe(false);
    }
  });
});

describe('Rulebreaker quests — dupes, spell doubling, compound objective, cost mods', () => {
  const settleWith = (s: RunState, over: Partial<CombatResult>): RunState =>
    reduce({ ...s, phase: 'combat', lastCombat: { events: [], result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] }, ...over } as CombatResult }, { type: 'resolveCombat' });

  it('Dupes: winRound completes it, then the first minion bought each turn is duplicated', () => {
    // Complete "Win 4 rounds".
    let s: RunState = { ...createRun(1), tier: 6, activeQuests: [{ questId: 'q_dupes', progress: 3, completed: false }] };
    s = settleWith(s, {});
    expect(s.activeQuests![0]!.completed).toBe(true);
    expect(s.dupeFirstBuyEachTurn).toBe(true);
    // Now a bought minion lands in hand TWICE (bought + dupe), and only for the first buy of the turn.
    s = { ...s, phase: 'recruit', embers: 20, hand: [], dupeUsedThisTurn: false, shop: [{ uid: 's1', cardId: 'pack' }, { uid: 's2', cardId: 'alley' }] };
    s = reduce(s, { type: 'buy', uid: 's1' });
    expect(s.hand.filter((c) => c.cardId === 'pack').length).toBe(2); // bought + dupe
    s = reduce(s, { type: 'buy', uid: 's2' });
    expect(s.hand.filter((c) => c.cardId === 'alley').length).toBe(1); // second buy is NOT duped
  });

  it('spell-doubling rewards fold into the cast count', () => {
    const spell = SPELL_CARDS.find((c) => !c.singleCast && !c.target)!; // an untargeted spell (base 1 cast)
    expect(spellCasts({ ...createRun(1) }, spell)).toBe(1);
    expect(spellCasts({ ...createRun(1), spellDoubleAlways: true }, spell)).toBe(2); // Ancient Runes
    // Spell Thesis: first spell of the turn doubles. `spellCasts` is now READ-ONLY (safe for the UI badge) — it
    // reports 2 while the freebie is unused and 1 once used; the reducer's cast site sets `spellFirstUsedThisTurn`.
    expect(spellCasts({ ...createRun(1), spellFirstDoubleEachTurn: true, spellFirstUsedThisTurn: false }, spell)).toBe(2);
    expect(spellCasts({ ...createRun(1), spellFirstDoubleEachTurn: true, spellFirstUsedThisTurn: false }, spell)).toBe(2); // pure — reading again doesn't consume it
    expect(spellCasts({ ...createRun(1), spellFirstDoubleEachTurn: true, spellFirstUsedThisTurn: true }, spell)).toBe(1); // already used this turn
  });

  it('Nimbus multiplies Implosion’s per-Demon recasts (2× the recasts), and the reducer consumes Spell Thesis once', () => {
    const mk = (uid: string, cardId: string, tribe: BoardCard['tribe']): BoardCard => ({ uid, cardId, tribe, attack: 2, health: 2, keywords: [], golden: false });
    // 2 Demons → Implosion resolves 1 + 2 = 3 times; Nimbus's pending double makes it 6.
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit', embers: 20,
      board: [mk('d1', 'feed', 'demon'), mk('d2', 'feed', 'demon')],
      hand: [mk('imp', 'implosion', 'neutral')],
      nextSpellExtraCasts: 1,
    };
    s = reduce(s, { type: 'play', uid: 'imp' });
    expect(s.impBuff).toEqual({ attack: 12, health: 12 }); // 6 casts × +2/+2
    expect(s.nextSpellExtraCasts).toBeUndefined(); // Nimbus charge spent

    // Spell Thesis: the reducer consumes the freebie once (the read-only spellCasts no longer does).
    let t: RunState = { ...createRun(1), tier: 6, phase: 'recruit', embers: 20, spellFirstDoubleEachTurn: true, board: [mk('d1', 'feed', 'demon')], hand: [mk('g', 'emberpouch', 'neutral')] };
    t = reduce(t, { type: 'play', uid: 'g' });
    expect(t.spellFirstUsedThisTurn).toBe(true);
  });

  it('Lazarus reduces shop spell cost while on the board; new cards are reward-only tokens', () => {
    expect(spellCostReduction({ ...createRun(1), spellCostMod: 0, board: [] } as RunState)).toBe(0);
    const withLaz = { ...createRun(1), spellCostMod: 0, board: [{ uid: 'l', cardId: 'lazarus', tribe: 'neutral' as const, attack: 5, health: 4, keywords: [] as Keyword[], golden: false }] } as RunState;
    expect(spellCostReduction(withLaz)).toBe(1);
    for (const id of ['lazarus', 'taurustruth', 'chimerus', 'goldcrafter']) {
      expect(BUYABLE_CARDS.some((c) => c.id === id)).toBe(false);
    }
  });
});

describe('triple: a welded host does not carry Magnetic into its golden', () => {
  const mk = (uid: string, cardId: string, kw: Keyword[]): BoardCard => ({ uid, cardId, tribe: 'mech', attack: 2, health: 2, keywords: kw, golden: false });

  it('Beatbot/Moe that gained M from attachments triples into a NON-Magnetic golden (it will not play as an Attachment)', () => {
    // One copy carries a welded 'M' (from receiving attachments); the base card (Beatbot) is not Magnetic.
    let s: RunState = { ...createRun(1), phase: 'recruit', board: [mk('a', 'beatboxer', ['M'])], hand: [mk('b', 'beatboxer', []), mk('c', 'beatboxer', [])] };
    s = reduce(s, { type: 'play', uid: 'c' }); // 3rd copy hits the board → triples into a golden
    const golden = [...s.board, ...s.hand].find((cd) => cd.cardId === 'beatboxer' && cd.golden);
    expect(golden).toBeDefined();
    expect(golden!.keywords.includes('M')).toBe(false); // the welded M did NOT carry into the golden
  });

  it('a genuinely Magnetic base card (Money Bot) still keeps M through a triple', () => {
    let s: RunState = { ...createRun(1), phase: 'recruit', board: [mk('x', 'moneybot', ['M'])], hand: [mk('y', 'moneybot', ['M']), mk('z', 'moneybot', ['M'])] };
    s = reduce(s, { type: 'play', uid: 'z' });
    const golden = [...s.board, ...s.hand].find((cd) => cd.cardId === 'moneybot' && cd.golden);
    expect(golden!.keywords.includes('M')).toBe(true);
  });
});

describe('quest fixes: recruit-summoned Imp buff + triple-on-quest-grant', () => {
  const mk = (uid: string, cardId: string): BoardCard => {
    const d = CARD_INDEX[cardId]!;
    return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
  };

  it('a recruit-summoned Imp inherits the run-wide Imp buff (Crypt Broker / Graverobber path)', () => {
    // Graverobber destroys Imp King out of combat → its Deathrattle summons Imps in the shop; those Imps must
    // carry the run-wide Imp aura (impBuff). Compare with vs without the aura to isolate its +3/+3.
    const impsWith = (impBuff: { attack: number; health: number }): BoardCard[] => {
      let s: RunState = { ...createRun(1), tier: 6, phase: 'recruit', impBuff, board: [mk('ik', 'impking')], hand: [mk('gr', 'graverobber')] };
      s = reduce(s, { type: 'play', uid: 'gr' });
      s = reduce(reduce(s, { type: 'battlecryTarget', targetUid: 'ik' }), { type: 'resolveShopDeath' });
      return s.board.filter((c) => c.cardId === 'impscrap');
    };
    const base = impsWith({ attack: 0, health: 0 });
    const buffed = impsWith({ attack: 3, health: 3 });
    expect(base.length).toBeGreaterThan(0);
    expect(buffed.length).toBe(base.length);
    expect(buffed[0]!.attack - base[0]!.attack).toBe(3); // the Imp aura landed on the summoned Imp
    expect(buffed[0]!.health - base[0]!.health).toBe(3);
  });

  it('completing a quest that grants your 3rd copy triples it into a golden', () => {
    let s: RunState = {
      ...createRun(1), tier: 6, phase: 'recruit',
      activeQuests: [{ questId: 'q_dark_bargain', progress: 7, completed: false }], // sell 8 → Get a Contract Imp
      board: [mk('sellme', 'pack')],
      hand: [mk('h1', 'contractimp'), mk('h2', 'contractimp')], // two copies already held
    };
    s = reduce(s, { type: 'sell', uid: 'sellme' }); // 8th sell → fires (repeatable) → grants the 3rd Contract Imp → triple
    expect(s.activeQuests![0]!.progress).toBe(0); // repeatable re-arm (Dark Bargain), not completed
    const copies = [...s.board, ...s.hand].filter((c) => c.cardId === 'contractimp');
    expect(copies.length).toBe(1); // three combined into one
    expect(copies[0]!.golden).toBe(true);
  });
});
