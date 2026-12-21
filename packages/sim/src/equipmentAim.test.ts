/**
 * THE ONE EQUIPMENT AIM RULE (Cascades, 2026-11-29; `equipmentAim.ts`).
 *
 * Two batches each taught Equipment a new way to aim: the Beasts a tribe gate, a second aim and a hand-room rule
 * (Treat Bag, Leash, Culling Knife), the Demons a tribe gate and the Shop row (Soul Jar, Napkin). They are one model
 * now. This file proves the one rule answers for all of them, and that its three readers agree: the reducer (what an
 * activation accepts), the aim picker (`equipmentAimLegal`, what lights up) and the bots (the view's `aimUids`).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, EQUIPMENT, EQUIPMENT_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, equipmentAimLegal, equipmentAimStepLegal, equipmentAimTargets, equipmentHasLegalAim, equipmentState, reduce, type Action, type BoardCard, type RunState } from './index';
import { toBotVisibleState } from './productionBots/visibleState';
import { equipmentCandidates } from './productionBots/legalActions';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const offer = (uid: string, cardId: string): RunState['shop'][number] => ({ uid, cardId } as RunState['shop'][number]);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
/** A Set 2 Shop turn with `board` standing, then the Equip minion `granter` really played from hand as uid `e`. */
const holding = (granter: string, board: BoardCard[], over: Partial<RunState> = {}): RunState => {
  const base = {
    ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set2'), tribes: [...SETS.set2.tribes], phase: 'recruit', tier: 6, embers: 60,
    discover: undefined, discoverQueue: undefined, shop: [], pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])),
    board, hand: [card(granter, 'e')], ...over,
  } as RunState;
  const s = act(base, { type: 'play', uid: 'e', toIndex: board.length });
  expect(equipmentState(s).selectedEquipmentId, `${granter} granted and selected its Equipment`).toBe(CARD_INDEX[granter]!.effects.find((x) => x.on === 'equip')!.params!.equipmentId);
  return s;
};
const use = (s: RunState, targetUid?: string, targetUid2?: string): RunState =>
  act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}), ...(targetUid2 ? { targetUid2 } : {}) });
const lit = (s: RunState, uids: string[], firstUid?: string): boolean[] => uids.map((u) => equipmentAimLegal(s, u, firstUid));
const botUses = (s: RunState): Action[] => equipmentCandidates(toBotVisibleState(s)).map((c) => c.action).filter((a) => a.type === 'activateEquipment');

const BEAST = 'b2_trex';
const DEMON = 'dm_leech';
const OTHER = 'nanobot';

describe('the fixtures are what the cases below assume', () => {
  it('a Beast, a Demon and a body that is neither', () => {
    expect([CARD_INDEX[BEAST]!.tribe, CARD_INDEX[DEMON]!.tribe]).toEqual(['beast', 'demon']);
    expect(['beast', 'demon']).not.toContain(CARD_INDEX[OTHER]!.tribe);
    expect([BEAST, DEMON, OTHER].some((id) => CARD_INDEX[id]!.universalTribe || CARD_INDEX[id]!.tribe2)).toBe(false);
  });
  it('one `targetTribe` field carries both batches, and only friendly-aimed Equipment use it', () => {
    const gated = EQUIPMENT.filter((e) => e.targetTribe).map((e) => [e.id, e.targetMode, e.targetTribe]);
    expect(gated).toEqual([['treat_bag', 'friendly', 'beast'], ['leash', 'friendly', 'beast'], ['napkin', 'friendly', 'demon'], ['soul_jar', 'friendly', 'demon'], ['s6_poop', 'friendly', 'beast']]); // + Season 1 Pupu's Poop (set 6)
    expect(EQUIPMENT.filter((e) => e.targetNotTribe).map((e) => [e.id, e.targetMode, e.targetNotTribe]), 'a non-Beast (owner 2026-12-10)').toEqual([['culling_knife', 'friendly', 'beast'], ['s6_culling_knife', 'friendly', 'beast']]); // + the Season 1 Umbra fork's Knife
    expect(EQUIPMENT.filter((e) => e.targetMode === 'shop').map((e) => e.id), 'Napkin aims at a Demon since 2026-12-11').toEqual([]);
    expect(EQUIPMENT.filter((e) => e.secondTarget).map((e) => e.id), 'no two-aim Equipment since 2026-11-30').toEqual([]);
    expect(EQUIPMENT.filter((e) => e.randomSecond).map((e) => e.id), 'the Culling Knife gives to a random Beast (owner 2026-12-15)').toEqual(['culling_knife']);
  });
});

describe('a tribe-gated Equipment refuses an off-tribe target', () => {
  it('Treat Bag (a friendly Beast): the Beast and Fetch itself are legal, a Mech and a Demon are not, and nothing is spent on a refusal', () => {
    const s = holding('b2_fetch', [card(BEAST, 'b'), card(OTHER, 'n'), card(DEMON, 'd')]);
    expect(lit(s, ['b', 'n', 'd', 'e', 'nope'])).toEqual([true, false, false, true, false]); // 'e' = Fetch, the granter (R-EQUIP-AIM-03)
    for (const uid of ['n', 'd', 'nope', undefined]) expect(use(s, uid), String(uid)).toBe(s);
    const done = use(s, 'b');
    expect(done.embers).toBe(s.embers - EQUIPMENT_INDEX['treat_bag']!.baseCost);
    expect(done.board.find((c) => c.uid === 'b')!.attack).toBeGreaterThan(CARD_INDEX[BEAST]!.attack);
  });
  it('Leash (a friendly Beast, into your hand): off-tribe refused, and a full hand leaves it no legal aim at all', () => {
    const s = holding('b2_houndmaster', [card(BEAST, 'b'), card(OTHER, 'n')]);
    expect(lit(s, ['b', 'n'])).toEqual([true, false]);
    expect(use(s, 'n')).toBe(s);
    const full = { ...s, hand: Array.from({ length: CONFIG.handMax }, (_, i) => card(OTHER, `h${i}`)) } as RunState;
    expect(lit(full, ['b', 'n']), 'a full hand lights nothing').toEqual([false, false]);
    expect(use(full, 'b')).toBe(full);
    expect(botUses(full)).toEqual([]);
    expect(use(s, 'b').hand.map((c) => c.uid)).toContain('b');
  });
  it('Soul Jar (a friendly Demon) reads the same field: a Demon is legal, a Beast is not', () => {
    const s = holding('dm_pitwarden', [card(DEMON, 'd'), card(BEAST, 'b')], { shop: [offer('m1', OTHER)] });
    expect(lit(s, ['d', 'b', 'm1'])).toEqual([true, false, false]);
    expect(use(s, 'b')).toBe(s);
    expect(use(s, 'd')).not.toBe(s);
  });
  it('an added type counts (the shared tribe predicate), exactly as the reducer accepts it', () => {
    const s = holding('b2_fetch', [card(OTHER, 'n', { addedTribes: ['beast'] } as Partial<BoardCard>)]);
    expect(lit(s, ['n'])).toEqual([true]);
    expect(use(s, 'n')).not.toBe(s);
  });
});

describe('Napkin aims at a friendly Demon and needs a Shop minion (owner 2026-12-11)', () => {
  const shop = (): RunState['shop'] => [offer('m1', OTHER), offer('sp', 'lanternlight'), offer('m2', BEAST)];
  it('a friendly Demon is legal, its own body included; a Shop offer and a non-Demon are not', () => {
    const s = holding('dm_finedining', [card(DEMON, 'd'), card(OTHER, 'n')], { shop: shop() });
    expect(lit(s, ['m1', 'm2', 'sp', 'd', 'e', 'n', 'nope'])).toEqual([false, false, false, true, true, false, false]);
    for (const uid of ['sp', 'm1', 'n', 'nope', undefined]) expect(use(s, uid), String(uid)).toBe(s);
    const done = use(s, 'd');
    expect(done.embers).toBe(s.embers - EQUIPMENT_INDEX['napkin']!.baseCost);
    expect(done.shop.map((o) => o.uid)).toContain('sp');
    expect(done.shop).toHaveLength(2);
  });
  it('`needsShopMinion`: with no minion in the Shop nothing is legal and nothing is spent', () => {
    const s = holding('dm_finedining', [card(DEMON, 'd')], { shop: [offer('sp', 'lanternlight')] });
    expect(lit(s, ['d', 'e'])).toEqual([false, false]);
    expect(use(s, 'd')).toBe(s);
  });
  it('Soul Jar: Jargus may be the eater (R-EQUIP-AIM-03)', () => {
    const s = holding('dm_pitwarden', [card(BEAST, 'b')], { shop: [offer('m1', OTHER)] });
    expect(lit(s, ['e', 'b'])).toEqual([true, false]);
    expect(use(s, 'e')).not.toBe(s);
  });
});

describe('the bots propose exactly what the rule allows, and the reducer accepts every one', () => {
  const cases: [string, () => RunState, (string | undefined)[][]][] = [
    ['Treat Bag', () => holding('b2_fetch', [card(BEAST, 'b'), card(OTHER, 'n')]), [['b', undefined], ['e', undefined]]],
    ['Soul Jar', () => holding('dm_pitwarden', [card(DEMON, 'd'), card(BEAST, 'b')], { shop: [offer('m1', OTHER)] }), [['d', undefined], ['e', undefined]]],
    ['Napkin', () => holding('dm_finedining', [card(OTHER, 'n')], { shop: [offer('m1', OTHER), offer('sp', 'lanternlight'), offer('m2', BEAST)] }), [['e', undefined]]],
    ['Culling Knife', () => holding('b2_packelder', [card(OTHER, 't'), card(BEAST, 'n'), card(DEMON, 'u')]), [['t', undefined], ['u', undefined]]],
  ];
  for (const [name, build, want] of cases) {
    it(name, () => {
      const s = build();
      const uses = botUses(s);
      expect(uses.map((a) => (a.type === 'activateEquipment' ? [a.targetUid, a.targetUid2] : [])), 'the candidates').toEqual(want);
      for (const a of uses) expect(act(s, a), JSON.stringify(a)).not.toBe(s);
    });
  }
  it('the view lists come from the rule itself', () => {
    const s = holding('b2_packelder', [card(BEAST, 't'), card(OTHER, 'n')]);
    const held = equipmentState(s).available.find((g) => g.equipmentId === 'culling_knife')!;
    const view = toBotVisibleState(s).equipment.find((e) => e.equipmentId === 'culling_knife')!;
    const aims = equipmentAimTargets(s, EQUIPMENT_INDEX['culling_knife']!, held.sourceUids);
    expect(view.aimUids).toEqual(aims.first);
    expect(aims).toEqual({ first: ['n'], second: [] });
    expect(view.aim2Uids, 'one aim: no second list').toBeUndefined();
  });
});

describe('R-EQUIP-NO-AIM-01: the slot is ready only when the Equipment has something to aim at (Mike 2026-12-21)', () => {
  it('Culling Knife with Umbra as the only Beast: Umbra is the heir, so the Demon is a legal aim (owner 2026-12-21)', () => {
    const s = holding('b2_packelder', [card(DEMON, 'h'), card(OTHER, 'n')]);
    expect(equipmentHasLegalAim(s)).toBe(true);
    expect(lit(s, ['h', 'n', 'e'])).toEqual([true, true, false]);
    expect(use(s, 'h')).not.toBe(s);
  });
  it('Culling Knife with another Beast: legal, and the Demon really dies for it', () => {
    const s = holding('b2_packelder', [card(BEAST, 't'), card(DEMON, 'h')]);
    expect(equipmentHasLegalAim(s)).toBe(true);
    const mid = use(s, 'h');
    expect(mid.pendingDeath).toEqual({ uid: 'h', kind: 'destroy' });
    const h = s.board.find((c) => c.uid === 'h')!;
    const grown = ['t', 'e'].filter((u) => mid.board.find((c) => c.uid === u)!.attack !== s.board.find((c) => c.uid === u)!.attack);
    expect(grown.length, 'one Beast took it: the T-Rex or Umbra').toBe(1);
    const b0 = s.board.find((c) => c.uid === grown[0])!;
    const b1 = mid.board.find((c) => c.uid === grown[0])!;
    expect([b1.attack, b1.health]).toEqual([b0.attack + h.attack, b0.health + h.health]);
    expect(act(mid, { type: 'resolveShopDeath' }).board.some((c) => c.uid === 'h')).toBe(false);
  });
  it('Culling Knife with no non-Beast: nothing to destroy, no legal aim', () => {
    expect(equipmentHasLegalAim(holding('b2_packelder', [card(BEAST, 't')]))).toBe(false);
  });
  it('the general rule: Leash with a full hand and Napkin with an empty Shop have no legal aim; Treat Bag always does (Fetch itself)', () => {
    const fullHand = Array.from({ length: CONFIG.handMax }, (_, i) => card(OTHER, `x${i}`));
    const leash = holding('b2_houndmaster', [card(BEAST, 'b')]);
    expect(equipmentHasLegalAim(leash)).toBe(true);
    expect(equipmentHasLegalAim({ ...leash, hand: fullHand })).toBe(false);
    expect(equipmentHasLegalAim(holding('dm_finedining', [card(OTHER, 'n')]))).toBe(false);
    expect(equipmentHasLegalAim(holding('dm_finedining', [card(OTHER, 'n')], { shop: [offer('m1', OTHER)] }))).toBe(true);
    expect(equipmentHasLegalAim(holding('b2_fetch', [card(OTHER, 'n')]))).toBe(true);
  });
});
