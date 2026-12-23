import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type RunState } from './index';
import type { BoardCard } from './state';
import { pinLiveSet } from './testPin';

pinLiveSet('set5'); // written for Season 0's Cascades and its cards

/**
 * FUNERAL ON LOAN — the owner's live-testing bug reports (2026-08-04).
 *
 * A borrowed minion now OCCUPIES ITS DROP SLOT while its Echo fires (then leaves, never staying). Positional
 * Echoes need the body to actually be somewhere: Dawnclaw's "adjacent Shouts" has no meaning for a card that
 * was never on the board, and Legion Shepherd's overflow must count against the real board.
 */
const body = (uid: string, cardId: string): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]?.tribe ?? 'neutral', attack: 3, health: 3, keywords: [], golden: false } as BoardCard);

const borrowed = (uid: string, cardId: string): BoardCard => ({ ...body(uid, cardId), borrowed: true } as BoardCard);

/**
 * Play a borrowed card AND settle it. Since 2026-08-28 a borrowed play is TWO steps (owner design): the body
 * literally lands and takes its slot, and the death — its Echo, its departure, its Rise — is the next action,
 * so the UI can show a minion landing and then dying. These tests are about what the ECHO does, so they take
 * both steps at once; the two-step behaviour itself is pinned in `shopDestroy.test.ts`.
 */
const playBorrowed = (s: RunState, uid: string, toIndex: number): RunState =>
  reduce(reduce(s, { type: 'play', uid, toIndex }), { type: 'resolveShopDeath' });

describe('a borrowed minion occupies its drop slot while the Echo fires', () => {
  it('Legion Shepherd (rework 2026-08-18): its shop Echo buffs Imps +5/+5 and summons 2 Imps (1 until 2026-09-23)', () => {
    // The old "summon 4 Imps, overflow → aura" shape is gone. Now the Echo is a flat +5/+5 Imp aura plus the Imps
    // it summons (two since the owner's 2026-09-23 balance pass). On a full board (6 + the ghost Shepherd) no Imp
    // can land, but the +5/+5 aura is unconditional.
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [],
      board: [body('b1', 'sandbag'), body('b2', 'sandbag'), body('b3', 'sandbag'), body('b4', 'sandbag'), body('b5', 'sandbag'), body('b6', 'sandbag')],
      hand: [borrowed('sh', 'dm_shepherd')],
    };
    const after = playBorrowed(s, 'sh', 3);
    expect(after.board.some((c) => c.uid === 'sh'), 'the borrowed body must not STAY').toBe(false);
    expect(after.impBuff, 'the flat +5/+5 Imp aura landed').toEqual({ attack: 5, health: 5 });

    // …and on an EMPTIER board the Imps it summons actually land (room in the line).
    const roomy: RunState = { ...s, board: s.board.slice(0, 3), hand: [borrowed('sh', 'dm_shepherd')] };
    const a2 = playBorrowed(roomy, 'sh', 0);
    expect(a2.board.filter((c) => c.cardId === 'impscrap').length, 'both summoned Imps land with room to spare').toBe(2);
    expect(a2.impBuff, 'the +5/+5 aura is unconditional').toEqual({ attack: 5, health: 5 });
  });

  it("Menagerie Mammoth's Echo summons Beasts (was a silent no-op — no shop body)", () => {
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [],
      board: [body('f1', 'sandbag')], hand: [borrowed('m', 'b2_mammoth')],
    };
    const after = playBorrowed(s, 'm', 1);
    expect(after.board.some((c) => c.uid === 'm'), 'the loan expires').toBe(false);
    expect(after.board.length, 'the Echo summoned Beasts onto the board').toBeGreaterThan(1);
  });

  it('Bullseye summons a Beast and sets it to 7/7', () => {
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [],
      board: [body('f1', 'sandbag')], hand: [borrowed('b', 'b2_bullseye')],
    };
    const after = playBorrowed(s, 'b', 1);
    const summoned = after.board.filter((c) => c.uid !== 'f1' && c.uid !== 'b');
    expect(summoned.length, 'one Beast summoned').toBe(1);
    expect([summoned[0]!.attack, summoned[0]!.health], 'stats set to 7/7').toEqual([7, 7]);
  });

  it('Kobebes plays Rubies on each of your Kobolds', () => {
    const kob = body('k1', 'k_deepvein'); // a Kobold
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [],
      board: [kob], hand: [borrowed('kb', 'k_kobabyboldies')],
    };
    const before = kob.attack + kob.health;
    const after = playBorrowed(s, 'kb', 1);
    const k = after.board.find((c) => c.uid === 'k1')!;
    expect(k.attack + k.health, 'the Kobold gained Ruby stats').toBeGreaterThan(before);
  });

  it('Right Hand Hank buffs the right-most Shop slot', () => {
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [{ uid: 's0', cardId: 'sandbag' }],
      board: [], hand: [borrowed('h', 'dm_hank')],
    };
    const after = playBorrowed(s, 'h', 0);
    expect(after.rightmostSlotBuff?.attack ?? 0, 'the right-most slot accrued a permanent buff').toBeGreaterThan(0);
  });

  it('Wolvie gives a Beast on the board Rise and no stats (owner batch 2026-10-07; was +2/+4 and Rise)', () => {
    const s: RunState = {
      ...createRun(11), embers: 30, shop: [], board: [body('a1', 'alley')], hand: [borrowed('w', 'b2_wolvie')],
    };
    const before = s.board[0]!;
    const after = playBorrowed(s, 'w', 1);
    const cat = after.board.find((c) => c.uid === 'a1')!;
    expect([cat.attack - before.attack, cat.health - before.health], 'no stats').toEqual([0, 0]);
    expect(cat.keywords, 'and Rise').toContain('R');
  });

  it("a borrowed Dawnclaw dropped beside a Shout re-fires that neighbour's Shout", () => {
    // Warhorn Captain's Shout: your other Dwarves +3 Attack. Dawnclaw dropped adjacent must trigger it.
    const s: RunState = {
      ...createRun(12), embers: 30, shop: [],
      board: [body('cap', 'dw_ironlung'), body('dw2', 'dw_brunni')],
      hand: [borrowed('dc', 'b2_dawnclaw')],
    };
    const before = s.board[1]!.attack;
    const after = playBorrowed(s, 'dc', 1); // between the Captain and the Dwarf
    expect(after.board.some((c) => c.uid === 'dc'), 'the loan expires — Dawnclaw must not stay').toBe(false);
    const dw2 = after.board.find((c) => c.uid === 'dw2')!;
    expect(dw2.attack, "the Captain's re-fired Shout must buff its fellow Dwarf").toBeGreaterThan(before);
  });
});

// Player report 2026-12-16: a Funeral on Loan minion "doesn't count as playing for the purposes of the 'play X minion'
// quests". It dies at once, but it was played (R-LOAN-PLAY-01).
describe('a borrowed minion counts as played (R-LOAN-PLAY-01)', () => {
  const quest = (uid: string, cardId: string): BoardCard => ({ ...body(uid, cardId), minionQuestOwner: uid, minionQuestProgress: 0 } as BoardCard);
  const base = (hand: BoardCard[], over: Partial<RunState> = {}): RunState =>
    ({ ...createRun(11), embers: 30, shop: [], board: [quest('q', 'dm_sparky'), body('f', 'sandbag')], hand, ...over });
  const progress = (s: RunState): number | undefined => s.board.find((c) => c.uid === 'q')?.minionQuestProgress;

  it('a "play N Demons" Quest counts it once, as it lands, exactly like a normal play', () => {
    const landed = reduce(base([borrowed('d', 'dm_shepherd')]), { type: 'play', uid: 'd', toIndex: 2 });
    expect(progress(landed), 'counted on landing').toBe(1);
    expect(progress(reduce(landed, { type: 'resolveShopDeath' })), 'the death does not count it again').toBe(1);
    expect(progress(reduce(base([body('d', 'dm_shepherd')]), { type: 'play', uid: 'd', toIndex: 2 }))).toBe(1);
  });
  it('the type still matters: a borrowed Beast does not advance a Demon Quest', () => {
    expect(progress(playBorrowed(base([borrowed('m', 'b2_mammoth')]), 'm', 2))).toBe(0);
  });
  it('"whenever you play a Demon" runes pay on it too', () => {
    const s = base([borrowed('d', 'dm_shepherd')], { runeRefreshments: true, freeRolls: 0 } as Partial<RunState>);
    expect(playBorrowed(s, 'd', 2).freeRolls).toBe(1);
  });
  it("it can be the turn's first Shout played (Elder's Voice)", () => {
    const landed = reduce(base([borrowed('x', 'd2_broodfire')]), { type: 'play', uid: 'x', toIndex: 2 });
    expect(landed.eldersVoiceShout?.cardId).toBe('d2_broodfire');
  });
});
