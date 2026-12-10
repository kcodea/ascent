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
import { CONFIG, createRun, equipmentAimLegal, equipmentAimStepLegal, equipmentAimTargets, equipmentState, reduce, type Action, type BoardCard, type RunState } from './index';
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
    expect(gated).toEqual([['treat_bag', 'friendly', 'beast'], ['leash', 'friendly', 'beast'], ['soul_jar', 'friendly', 'demon']]);
    expect(EQUIPMENT.filter((e) => e.targetNotTribe).map((e) => [e.id, e.targetMode, e.targetNotTribe]), 'a non-Beast (owner 2026-12-10)').toEqual([['culling_knife', 'friendly', 'beast']]);
    expect(EQUIPMENT.filter((e) => e.targetMode === 'shop').map((e) => e.id)).toEqual(['napkin']);
    expect(EQUIPMENT.filter((e) => e.secondTarget).map((e) => e.id), 'no two-aim Equipment since 2026-11-30').toEqual([]);
    expect(EQUIPMENT.filter((e) => e.randomSecond).map((e) => e.id), 'no random-heir Equipment since 2026-12-10').toEqual([]);
  });
});

describe('a tribe-gated Equipment refuses an off-tribe target', () => {
  it('Treat Bag (a friendly Beast): the Beast is legal, a Mech and a Demon are not, and nothing is spent on a refusal', () => {
    const s = holding('b2_fetch', [card(BEAST, 'b'), card(OTHER, 'n'), card(DEMON, 'd')]);
    expect(lit(s, ['b', 'n', 'd', 'e', 'nope'])).toEqual([true, false, false, false, false]);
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

describe('Napkin aims at the Shop row', () => {
  const shop = (): RunState['shop'] => [offer('m1', OTHER), offer('sp', 'lanternlight'), offer('m2', BEAST)];
  it('a Shop minion is legal; a Shop spell, a board minion and its own body are not', () => {
    expect(CARD_INDEX['lanternlight']!.spell).toBe(true);
    const s = holding('dm_finedining', [card(DEMON, 'd')], { shop: shop() });
    expect(lit(s, ['m1', 'm2', 'sp', 'd', 'e', 'nope'])).toEqual([true, true, false, false, false, false]);
    for (const uid of ['sp', 'd', 'e', 'nope', undefined]) expect(use(s, uid), String(uid)).toBe(s);
    const done = use(s, 'm2');
    expect(done.embers).toBe(s.embers - EQUIPMENT_INDEX['napkin']!.baseCost);
    expect(done.shop.map((o) => o.uid)).toEqual(['m1', 'sp']);
  });
  it('a Shop aim has no second step', () => {
    const s = holding('dm_finedining', [card(DEMON, 'd')], { shop: shop() });
    expect(lit(s, ['m1', 'm2'], 'm1')).toEqual([false, false]);
  });
});

describe('the Culling Knife: one aim, a friendly non-Beast; Pack Elder is the heir (owner 2026-12-10)', () => {
  const staged = (over: Partial<RunState> = {}): RunState =>
    holding('b2_packelder', [card(BEAST, 't', { attack: 9, health: 7 }), card(OTHER, 'n', { attack: 6, health: 4 }), card(DEMON, 'd')], over);
  const elder = CARD_INDEX['b2_packelder']!;
  it('lights every non-Beast, never a Beast or its own body, and there is no second step', () => {
    const s = staged();
    expect(lit(s, ['t', 'n', 'd', 'e']), 'the aim excludes Beasts').toEqual([false, true, true, false]);
    expect(lit(s, ['t', 'n', 'd', 'e'], 'n'), 'no second aim').toEqual([false, false, false, false]);
  });
  it('fires on the non-Beast alone; Pack Elder takes its stats, on every seed', () => {
    const s = staged();
    for (const uid of ['t', 'e', 'nope', undefined]) expect(use(s, uid), String(uid)).toBe(s);
    for (let cursor = 1; cursor <= 10; cursor++) {
      const at = staged({ rngCursor: cursor * 7919 } as Partial<RunState>);
      const done = use(at, 'n');
      expect(done.embers).toBe(at.embers - EQUIPMENT_INDEX['culling_knife']!.baseCost);
      expect(done.pendingDeath).toEqual({ uid: 'n', kind: 'destroy' });
      const e = done.board.find((c) => c.uid === 'e')!;
      expect([e.attack, e.health], `cursor ${cursor}`).toEqual([elder.attack + 6, elder.health + 4]);
      expect(done.rngCursor, 'no random pick is drawn').toBe(at.rngCursor);
      for (const uid of ['t', 'd']) expect(done.board.find((c) => c.uid === uid)!.attack, uid).toBe(at.board.find((c) => c.uid === uid)!.attack);
    }
  });
  it('an added Beast type makes a minion a Beast, so it is refused', () => {
    const s = holding('b2_packelder', [card(OTHER, 'n', { addedTribes: ['beast'] } as Partial<BoardCard>), card(DEMON, 'd')]);
    expect(lit(s, ['n', 'd'])).toEqual([false, true]);
    expect(use(s, 'n')).toBe(s);
  });
  it('only Beasts beside Pack Elder: nothing lights, nothing is paid, the bots propose nothing', () => {
    const s = holding('b2_packelder', [card(BEAST, 't')]);
    expect(lit(s, ['t', 'e'])).toEqual([false, false]);
    expect(use(s, 't')).toBe(s);
    expect(botUses(s)).toEqual([]);
  });
  it('the two-aim capability (`secondTarget`) still answers for a definition that asks for it', () => {
    const s = staged();
    const twoAim = { targetMode: 'friendly', targetTribe: 'beast', secondTarget: 'friendly' } as const;
    expect(['t', 'n', 'd', 'e'].map((u) => equipmentAimStepLegal(s, twoAim, ['e'], u, 't'))).toEqual([false, true, true, false]);
  });
  it('the random-heir capability (`randomSecond`) still answers for a definition that asks for it (no Equipment since 2026-12-10)', () => {
    const s = staged();
    const randomHeir = { targetMode: 'friendly', targetTribe: 'beast', randomSecond: 'friendly' } as const;
    expect(['t', 'n', 'd', 'e'].map((u) => equipmentAimStepLegal(s, randomHeir, ['e'], u))).toEqual([true, false, false, false]);
    const lone = holding('b2_packelder', [card(BEAST, 't')]);
    expect(equipmentAimStepLegal(lone, randomHeir, ['e'], 't'), 'no heir, no aim').toBe(false);
  });
});

describe('an Equipment never targets its own granting body unless `mayTargetSelf`', () => {
  it('Treat Bag: Fetch is a Beast, and still not a legal aim for its own Treat Bag', () => {
    const s = holding('b2_fetch', [card(BEAST, 'b')]);
    expect(CARD_INDEX['b2_fetch']!.tribe).toBe('beast');
    expect(EQUIPMENT_INDEX['treat_bag']!.mayTargetSelf).toBeUndefined();
    expect(lit(s, ['e', 'b'])).toEqual([false, true]);
    expect(use(s, 'e')).toBe(s);
  });
  it('Soul Jar opts out (`mayTargetSelf`): Pit Warden may be the eater', () => {
    const s = holding('dm_pitwarden', [card(BEAST, 'b')], { shop: [offer('m1', OTHER)] });
    expect(EQUIPMENT_INDEX['soul_jar']!.mayTargetSelf).toBe(true);
    expect(lit(s, ['e', 'b'])).toEqual([true, false]);
    expect(use(s, 'e')).not.toBe(s);
  });
});

describe('the bots propose exactly what the rule allows, and the reducer accepts every one', () => {
  const cases: [string, () => RunState, (string | undefined)[][]][] = [
    ['Treat Bag', () => holding('b2_fetch', [card(BEAST, 'b'), card(OTHER, 'n')]), [['b', undefined]]],
    ['Soul Jar', () => holding('dm_pitwarden', [card(DEMON, 'd'), card(BEAST, 'b')], { shop: [offer('m1', OTHER)] }), [['d', undefined], ['e', undefined]]],
    ['Napkin', () => holding('dm_finedining', [card(OTHER, 'n')], { shop: [offer('m1', OTHER), offer('sp', 'lanternlight'), offer('m2', BEAST)] }), [['m1', undefined], ['m2', undefined]]],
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
