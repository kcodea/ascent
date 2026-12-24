import { describe, it, expect } from 'vitest';
import { BLOODPOT, CARD_INDEX, EQUIPMENT_INDEX, STAR_DESTROYER, TITAN_HAMMER } from '@game/content';
import { createRun, createStarform, deserialize, hasStarform, reduce, serialize, type Action, type BoardCard, type RunState } from './index';
import { equipmentChargesOf, equipmentCostOf, equipmentPool, equipmentSourceAlive, equipmentState, equipmentUsesLeft, holdsEquipment, rebuildEquipment, selectEquipment, selectedEquipment, syncStarDestroyer } from './equipment';
import { fireEquipmentTriggers } from './recruit';

/**
 * EQUIPMENT — the first vertical slice (owner handoff 2026-08-28).
 *
 * Alchemist Frank grants Bloodpot: 1 Gold, target a friendly minion, +3/+3 (+6/+6 Gilded). Every test drives
 * the REAL reducer, because the whole mechanic is about actions — what a play grants, what an activation
 * costs, what a turn boundary rebuilds. Calling the factories directly would prove none of it.
 *
 * Two confirmed design decisions shape what is asserted here:
 *  · ACTIVATION IS ATOMIC. There is no pending state, so "cancelling costs nothing" is tested as "an
 *    activation that never dispatched changed nothing" — which is what cancelling actually is.
 *  · EQUIPMENT IS RUN STATE, so a save round-trip is a JSON round-trip, not a bespoke capture path.
 */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return {
    uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health,
    keywords: [...d.keywords], golden: false, ...over,
  };
};

/** A recruit-phase run with Gold to spend. */
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), phase: 'recruit', embers: 20, ...over } as RunState);

const act = (s: RunState, a: Action): RunState => reduce(s, a);
/** Play a card from hand at the given slot. */
const play = (s: RunState, uid: string, toIndex = 0): RunState => act(s, { type: 'play', uid, toIndex });
const activate = (s: RunState, targetUid?: string): RunState =>
  act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) });
/**
 * Advance to the next shop, which is what triggers the Start-of-Turn rebuild. The fight resolves over several
 * actions (`faceOmen` → the combat phase → `settleCombat` → `resolveCombat`), so this drives the phase machine
 * until a recruit phase comes back rather than assuming a fixed number of steps.
 */
const nextTurn = (s: RunState): RunState => {
  // `faceOmen` → combat, `settleCombat` applies the result (still combat, so the arena can play it out), and
  // `resolveCombat` opens the next shop — which is where the Equipment rebuild runs. Three actions, in order.
  const settled = act(act(s, { type: 'faceOmen' }), { type: 'settleCombat' });
  const next = act(settled, { type: 'resolveCombat' });
  expect(next.phase, 'the run never came back to a shop').toBe('recruit');
  return next;
};
const statsOf = (s: RunState, uid: string): [number, number] => {
  const c = s.board.find((b) => b.uid === uid)!;
  return [c.attack, c.health];
};

describe('acquisition — Equip on play', () => {
  it('playing an Equip minion grants its Equipment immediately, and selects it when nothing was active', () => {
    let s = run({ hand: [body('f', 'e3_frank')] });
    expect(equipmentState(s).available, 'no Equipment before Frank').toEqual([]);
    s = play(s, 'f');
    const e = equipmentState(s);
    expect(e.available.map((g) => g.equipmentId)).toEqual(['bloodpot']);
    expect(e.available[0]!.sourceUids, 'the source body is tracked').toEqual(['f']);
    expect(e.available[0]!.version).toBe('plain');
    expect(e.selectedEquipmentId, 'auto-selected — the player had none').toBe('bloodpot');
    expect(equipmentUsesLeft(s), 'its own charge starts at 1').toBe(1);
    expect(equipmentPool(s), 'and there is no bonus pool').toBe(0);
  });

  it('a Gilded source grants the Gilded version', () => {
    let s = run({ hand: [body('f', 'e3_frank', { golden: true })] });
    s = play(s, 'f');
    expect(equipmentState(s).available[0]!.version).toBe('gilded');
  });

  it('stamps an equip cue for the UI', () => {
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    expect(s.equipFx?.filter((f) => f.kind === 'equip' && f.uid === 'f')).toHaveLength(1);
  });
});

describe('activation — atomic, own charge + shared pool, Gold', () => {
  /** Frank on board with Bloodpot granted, plus a victim to buff. */
  const armed = (over: Partial<RunState> = {}): RunState => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')], ...over });
    s = play(s, 'f', 1);
    return s;
  };

  it('pays the Gold, spends its own charge, and buffs the chosen target', () => {
    let s = armed();
    const goldBefore = s.embers;
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(s.embers, 'Bloodpot costs 1').toBe(goldBefore - 1);
    expect(equipmentUsesLeft(s), 'its own charge is spent').toBe(0);
    expect(equipmentState(s).available[0]!.ownChargeSpent).toBe(true);
    expect(statsOf(s, 't'), '+3/+3').toEqual([a + 3, h + 3]);
    expect(equipmentState(s).lastUsedEquipmentId, 'last USED, not merely viewed').toBe('bloodpot');
  });

  it('a Gilded source gives +6/+6', () => {
    let s = run({ hand: [body('f', 'e3_frank', { golden: true })], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't')).toEqual([a + 6, h + 6]);
  });

  it('an activation that never dispatched costs nothing — which is what cancelling IS', () => {
    // Activation is atomic (owner ruling): the UI arms, the player picks, and only then does the action fire.
    // A cancel never reaches the reducer, so "cancel spends no Gold and no activation" is the statement that
    // the state is untouched until a real activation happens.
    const s = armed();
    const before = JSON.stringify(s);
    const cancelled = activate(s, undefined); // no target — refused outright
    expect(JSON.stringify(cancelled), 'a refused activation must change nothing').toBe(before);
    expect(equipmentUsesLeft(cancelled)).toBe(1);
  });

  it('refuses when its charge is spent, and takes no Gold for the refusal', () => {
    let s = armed();
    s = activate(s, 't');
    const goldAfterFirst = s.embers;
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(s.embers, 'no Gold for a refused second use').toBe(goldAfterFirst);
    expect(statsOf(s, 't'), 'and no second buff').toEqual([a, h]);
  });

  it('a BONUS charge lets the SAME Equipment fire again — the pool is spent FIRST, then its own charge', () => {
    let s = armed();
    s.equipment!.bonusActivations = 1;
    expect(equipmentUsesLeft(s), 'own 1 + pool 1').toBe(2);
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(equipmentPool(s), 'the first activation drew from the POOL').toBe(0);
    expect(equipmentState(s).available[0]!.ownChargeSpent, 'and left the own charge alone').toBe(false);
    expect(equipmentUsesLeft(s)).toBe(1);
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'two activations, two buffs').toEqual([a + 6, h + 6]);
    expect(equipmentUsesLeft(s)).toBe(0);
    expect(equipmentState(s).available[0]!.ownChargeSpent, 'the second spent its own').toBe(true);
  });

  it('bonus charges STACK additively — two grants are a pool of 2', () => {
    let s = armed();
    s.equipment!.bonusActivations += 1; // one Charger
    s.equipment!.bonusActivations += 1; // and another
    expect(equipmentPool(s)).toBe(2);
    expect(equipmentUsesLeft(s), 'own 1 + pool 2').toBe(3);
    s = activate(s, 't');
    s = activate(s, 't');
    s = activate(s, 't');
    expect(equipmentUsesLeft(s)).toBe(0);
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'a fourth is refused').toEqual([a, h]);
  });

  it('refuses when the player cannot afford it, without half-resolving', () => {
    let s = armed({ embers: 0 });
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't')).toEqual([a, h]);
    expect(equipmentUsesLeft(s), 'an unaffordable activation spends no charge').toBe(1);
  });

  it('cost reductions stack and floor at 0 — and a free activation still spends a charge', () => {
    let s = armed();
    s.equipment!.temporaryCostReduction = 5; // more than the cost
    s = activate(s, 't');
    expect(s.embers, 'floored at 0, never a refund').toBe(20);
    expect(equipmentUsesLeft(s)).toBe(0);
  });
});

describe('additional triggers', () => {
  it('repeat on the ORIGINAL target, cost no extra Gold and no extra charge', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s.equipmentExtraTriggers = 2; // three triggers in total — additive, per the handoff
    const gold = s.embers;
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't'), '3 × +3/+3 on the one chosen target').toEqual([a + 9, h + 9]);
    expect(s.embers, 'repeats are free').toBe(gold - 1);
    expect(equipmentUsesLeft(s), 'and spend one charge between them').toBe(0);
  });

  it('the trigger count is snapshot — a repeat cannot breed more repeats', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s.equipmentExtraTriggers = 1;
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'exactly 2 triggers, never a runaway').toEqual([a + 6, h + 6]);
  });
});

describe('lifecycle — within a turn, and across the turn boundary', () => {
  it('selling the source leaves the Equipment usable for the rest of the turn', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = act(s, { type: 'sell', uid: 'f' });
    expect(s.board.some((c) => c.uid === 'f'), 'Frank is gone').toBe(false);
    expect(equipmentState(s).available.map((g) => g.equipmentId), 'the grant outlives its source').toEqual(['bloodpot']);
    const [a, h] = statsOf(s, 't');
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'and still works').toEqual([a + 3, h + 3]);
  });

  it('with the source gone, the next turn re-equips nothing', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = act(s, { type: 'sell', uid: 'f' });
    s = nextTurn(s);
    expect(equipmentState(s).available, 'no source, no Equipment').toEqual([]);
    expect(equipmentState(s).selectedEquipmentId, 'and nothing selected — the slot hides').toBeUndefined();
  });

  it('with the source alive, the next turn re-equips and restores its charge', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = activate(s, 't');
    expect(equipmentUsesLeft(s)).toBe(0);
    s = nextTurn(s);
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['bloodpot']);
    expect(equipmentUsesLeft(s), 'its own charge is back').toBe(1);
    expect(s.equipFx?.some((f) => f.kind === 'reequip' && f.uid === 'f'), 'and a re-equip cue fired').toBe(true);
  });

  it('an unused pool does NOT carry between turns', () => {
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    s.equipment!.bonusActivations = 3; // never spent
    s = nextTurn(s);
    expect(equipmentPool(s), 'the pool is gone').toBe(0);
    expect(equipmentUsesLeft(s), 'back to the baseline 1, not 4').toBe(1);
  });

  it('a spent pool does NOT leave a debt either — the next turn starts clean', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s.equipment!.bonusActivations = 1;
    s = activate(s, 't'); // spends the pool
    s = activate(s, 't'); // spends the own charge
    expect(equipmentUsesLeft(s)).toBe(0);
    s = nextTurn(s);
    expect(equipmentState(s).bonusSpent).toBe(0);
    expect(equipmentUsesLeft(s)).toBe(1);
  });
});

describe('duplicate and Gilded sources', () => {
  it('two plain copies are ONE Equipment option, with both sources tracked', () => {
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank')] });
    s = play(s, 'f1');
    s = play(s, 'f2', 1);
    const e = equipmentState(s);
    expect(e.available, 'one option, not two').toHaveLength(1);
    expect(e.available[0]!.sourceUids, 'but every source is tracked independently').toEqual(['f1', 'f2']);
  });

  it('a Gilded source upgrades the shared entry, and a plain one never downgrades it mid-turn', () => {
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank', { golden: true })] });
    s = play(s, 'f1');
    s = play(s, 'f2', 1);
    expect(equipmentState(s).available[0]!.version, 'Gilded wins').toBe('gilded');
    expect(equipmentState(s).available[0]!.sourceUids).toEqual(['f1', 'f2']);
  });

  it('losing the Gilded source DOWNGRADES it at the next rebuild', () => {
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank', { golden: true })] });
    s = play(s, 'f1');
    s = play(s, 'f2', 1);
    s = act(s, { type: 'sell', uid: 'f2' });
    expect(equipmentState(s).available[0]!.version, 'still Gilded for the rest of THIS turn').toBe('gilded');
    s = nextTurn(s);
    expect(equipmentState(s).available[0]!.version, 'the rebuild reads the surviving sources').toBe('plain');
  });

  it('duplicate sources cue ONCE between them, and still collapse to one option', () => {
    // Owner ruling 2026-08-28, overriding the handoff's per-minion beat: "if i have 2 alchemist franks on
    // board, only 1 of them re-equips the blood pot, not both of them."
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank')] });
    s = play(s, 'f1');
    s = play(s, 'f2', 1);
    s = nextTurn(s);
    const cues = (s.equipFx ?? []).filter((f) => f.kind === 'reequip');
    expect(cues.map((c) => c.uid), 'one cue, on the left-most source').toEqual(['f1']);
    expect(equipmentState(s).available, 'still one option').toHaveLength(1);
    expect(equipmentState(s).available[0]!.sourceUids, 'though BOTH still re-equipped').toEqual(['f1', 'f2']);
  });
});

// Owner 2026-12-15: "playing more equipment minions of equipment already equipped adds a charge to it. so if i have a blood pot
// and play another alchemist frank, i should have 2 charges. if i then gild it and play it, i would have 3 charges of a gilded
// blood pot." Next turn: "1 per copy on board".
describe('every copy adds a charge (R-EQUIP-COPIES-01)', () => {
  const franks = (n: number, over: Partial<BoardCard> = {}): BoardCard[] => Array.from({ length: n }, (_, i) => body(`f${i + 1}`, 'e3_frank', i === n - 1 ? over : {}));
  const pot = (s: RunState): number => equipmentChargesOf(s, 'bloodpot');

  it('a second Frank makes 2 Bloodpot charges at once, and both can be used', () => {
    let s = run({ hand: franks(2), board: [body('t', 'sandbag')] });
    s = play(s, 'f1', 1);
    expect(pot(s)).toBe(1);
    s = play(s, 'f2', 2);
    expect(pot(s)).toBe(2);
    expect(equipmentPool(s), 'its own charges, not the shared pool').toBe(0);
    s = activate(activate(s, 't'), 't');
    expect(pot(s)).toBe(0);
    expect(activate(s, 't'), 'a third use is refused').toBe(s);
  });

  it('a spent Bloodpot gets one charge back from the next copy', () => {
    let s = run({ hand: franks(2), board: [body('t', 'sandbag')] });
    s = activate(play(s, 'f1', 1), 't');
    expect(pot(s)).toBe(0);
    expect(pot(play(s, 'f2', 2))).toBe(1);
  });

  it('then a Gilded Frank: 3 charges of a Gilded Bloodpot', () => {
    let s = run({ hand: [...franks(2), body('g', 'e3_frank', { golden: true })] });
    s = play(play(s, 'f1'), 'f2', 1);
    // The real triple takes both bodies off the board before the Gilded one is played; the charges stay this turn.
    s = play({ ...s, board: [] }, 'g');
    expect(equipmentState(s).available[0]!.version).toBe('gilded');
    expect(pot(s)).toBe(3);
    s = nextTurn(s);
    expect([pot(s), equipmentState(s).available[0]!.version], 'one copy on board').toEqual([1, 'gilded']);
  });

  it('next turn it has one charge per copy on the board; selling a copy takes nothing back this turn', () => {
    let s = run({ hand: franks(2) });
    s = nextTurn(play(play(s, 'f1'), 'f2', 1));
    expect(pot(s)).toBe(2);
    s = act(s, { type: 'sell', uid: 'f2' });
    expect(pot(s), 'kept for the turn').toBe(2);
    expect(pot(nextTurn(s))).toBe(1);
  });

  it('only that Equipment gains it, and a saved run keeps it', () => {
    let s = run({ hand: [...franks(2), body('h', 'e3_sculptor')] });
    s = play(play(play(s, 'f1'), 'f2', 1), 'h', 2);
    expect([pot(s), equipmentChargesOf(s, 'titan_hammer')]).toEqual([2, 1]);
    expect(pot(deserialize(serialize(s)))).toBe(2);
  });
});

describe('selection', () => {
  it('swapping is free — no Gold, no charge', () => {
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    const gold = s.embers;
    s = act(s, { type: 'selectEquipment', equipmentId: 'bloodpot' });
    expect(s.embers).toBe(gold);
    expect(equipmentUsesLeft(s)).toBe(1);
    expect(selectedEquipment(s)?.equipmentId).toBe('bloodpot');
  });

  it('selecting Equipment the player does not hold is refused', () => {
    const s = run();
    expect(act(s, { type: 'selectEquipment', equipmentId: 'bloodpot' })).toBe(s);
  });

  it('the rebuild restores the LAST USED Equipment when its source survived', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = activate(s, 't');
    s = nextTurn(s);
    expect(equipmentState(s).selectedEquipmentId).toBe('bloodpot');
  });
});

describe('the rebuild is the FIRST Start-of-Turn operation', () => {
  /**
   * There are no Start-of-Turn priority LAYERS in this engine — it is an imperative sequence — so "first" is
   * positional and has to be pinned by observation rather than by a comment. A board Start-of-Turn effect
   * resolving later in the same advance must therefore see the REBUILT collection.
   */
  it('a Start-of-Turn effect later in the advance sees this turn\'s Equipment, not last turn\'s', () => {
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    s = activate(s); // untargeted refusal — leaves the charge intact
    s.equipment!.available[0]!.ownChargeSpent = true; // pretend it was spent last turn
    s = nextTurn(s);
    // If the rebuild ran late, the charge would still read 0 here.
    expect(equipmentUsesLeft(s), 'the rebuild had already reset the charge').toBe(1);
    expect(equipmentState(s).available, 'and re-granted from the board').toHaveLength(1);
  });
});

describe('persistence', () => {
  it('survives a JSON round-trip — it is RunState, so replay v2 captures it for free', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = activate(s, 't');
    const revived = JSON.parse(JSON.stringify(s)) as RunState;
    expect(equipmentState(revived).available).toEqual(equipmentState(s).available);
    expect(equipmentState(revived).lastUsedEquipmentId).toBe('bloodpot');
    expect(equipmentUsesLeft(revived), 'the spent charge survives').toBe(0);
  });

  it('a save from the OLD shared-allowance model loads, with nothing spent and the legacy keys dropped', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    // What a pre-2026-09-11 save carried: one shared allowance, no per-entry charge, no pool spend counter.
    type LegacyEquipment = { baseActivations?: number; activationsSpent?: number; bonusSpent?: number; available: { ownChargeSpent?: boolean }[] };
    const legacy = JSON.parse(JSON.stringify(s)) as Omit<RunState, 'equipment'> & { equipment: LegacyEquipment };
    legacy.equipment.baseActivations = 1;
    legacy.equipment.activationsSpent = 1;
    delete legacy.equipment.bonusSpent;
    for (const g of legacy.equipment.available) delete g.ownChargeSpent;
    const healed = deserialize(JSON.stringify(legacy));
    const e = healed.equipment as unknown as Record<string, unknown>;
    expect(e.baseActivations, 'legacy key dropped').toBeUndefined();
    expect(e.activationsSpent, 'legacy key dropped').toBeUndefined();
    expect(equipmentState(healed).bonusSpent).toBe(0);
    expect(equipmentState(healed).available[0]!.ownChargeSpent).toBe(false);
    expect(equipmentUsesLeft(healed), 'usable again — the old spend is not carried into the new model').toBe(1);
    expect(equipmentState(healed).selectedEquipmentId).toBe('bloodpot');
  });
});

describe('the registry and the card agree', () => {
  it('Frank names Bloodpot, and Bloodpot is what the registry defines', () => {
    const frank = CARD_INDEX['e3_frank']!;
    const eff = frank.effects.find((e) => e.on === 'equip')!;
    expect(eff.params?.equipmentId, 'the card names its Equipment in exactly one place').toBe('bloodpot');
    expect(BLOODPOT.baseCost).toBe(1);
    expect(BLOODPOT.targetMode).toBe('friendly');
    // The printed card text must state the same numbers the Equipment actually grants.
    expect(frank.text).toContain('+3/+3');
    expect(frank.goldenText).toContain('+6/+6');
    expect(BLOODPOT.params).toEqual({ attack: 3, health: 3 });
    expect(BLOODPOT.gildedParams).toEqual({ attack: 6, health: 6 });
  });
});

describe('no valid target', () => {
  it('an empty board leaves the Equipment visible but unusable, and spends nothing', () => {
    // Frank himself is the only body once played, and Bloodpot may target him — so this uses a targetUid that
    // does not exist, which is what "no valid target" reduces to at the action boundary.
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    const gold = s.embers;
    s = activate(s, 'nobody');
    expect(s.embers, 'a target that does not exist spends nothing').toBe(gold);
    expect(equipmentUsesLeft(s)).toBe(1);
    expect(equipmentState(s).available, 'and the Equipment is still held').toHaveLength(1);
  });

  it('Bloodpot MAY target its own source (R-EQUIP-AIM-03, owner 2026-12-15: every Equipment may)', () => {
    // A lone Frank Bloodpots himself; the aim UI + bot view light him up too.
    let s = run({ hand: [body('f', 'e3_frank')] });
    s = play(s, 'f');
    s = activate(s, 'f');
    expect(statsOf(s, 'f'), 'Frank buffed himself').toEqual([6, 6]);
    expect(equipmentUsesLeft(s)).toBe(0);
  });
  it('the Deathfibrillator lands on its own source: EMS is an Undead, so it is a viable target (R-EQUIP-AIM-03)', () => {
    let s = run({ hand: [body('e', 'u3_ems')] });
    s = play(s, 'e');
    const before = s;
    s = activate(s, 'e');
    expect(s, 'accepted').not.toBe(before);
    expect(equipmentUsesLeft(s)).toBe(0);
  });
});

describe('the Gilded Deathfibrillator: 2 uses a turn, 1 Gold less (owner 2026-12-24)', () => {
  const cases = [['u3_ems', 'deathfibrillator', 3, 2], ['s6_u3_ems', 's6_deathfibrillator', 2, 1]] as const;
  for (const [ems, eq, plain, gilded] of cases) {
    const held = (golden: boolean): RunState =>
      play(run({ hand: [body('e', ems, { golden })], board: [body('a', 'deathlesshand'), body('b', 'deathlesshand')] }), 'e', 2);
    it(`${ems}: plain is 1 use at ${plain} Gold, Gilded is 2 uses at ${gilded} Gold`, () => {
      const p = held(false);
      expect([equipmentChargesOf(p, eq), equipmentCostOf(p, EQUIPMENT_INDEX[eq]!)]).toEqual([1, plain]);
      let s = held(true);
      expect([equipmentChargesOf(s, eq), equipmentCostOf(s, EQUIPMENT_INDEX[eq]!)]).toEqual([2, gilded]);
      const before = s.embers;
      s = activate(s, 'a');
      expect([before - s.embers, equipmentChargesOf(s, eq)], 'first use').toEqual([gilded, 1]);
      s = activate(s, 'b');
      expect([before - s.embers, equipmentChargesOf(s, eq)], 'second use').toEqual([gilded * 2, 0]);
      expect(activate(s, 'e').embers, 'a third use is refused').toBe(s.embers);
    });
    it(`${ems}: the card prints the cost and the two uses`, () => {
      expect(CARD_INDEX[ems]!.text).toContain(`Equip Deathfibrillator (${plain})`);
      expect(CARD_INDEX[ems]!.goldenText).toContain(`Equip Deathfibrillator (${gilded})`);
      expect(CARD_INDEX[ems]!.goldenText).toContain('**twice** per turn');
    });
  }
});

describe('native hero power and Equipment are independent', () => {
  it('using Equipment does not touch the hero-power charge, and vice versa', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    const heroReadyBefore = s.heroReady;
    s = activate(s, 't');
    expect(s.heroReady, 'the native power is untouched by an Equipment activation').toBe(heroReadyBefore);
    expect(s.heroReady2, 'and so is the second slot').toBe(undefined);
    // The reverse: spending the hero power leaves the Equipment allowance alone.
    let s2 = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s2 = play(s2, 'f', 1);
    s2 = { ...s2, heroReady: false }; // as a used hero power leaves it
    expect(equipmentUsesLeft(s2), 'the Equipment charge is its own budget').toBe(1);
  });
});

describe('the Equipment Spell classification', () => {
  /**
   * No Equipment casts a spell yet — the handoff asked for the classification to be BUILT ahead of the roster.
   * Asserted against a definition constructed here rather than one added to the registry: the contract is the
   * pipeline, not a card, and inventing a live card to test it would be exactly the roster the handoff said
   * not to build.
   */
  it('casts through the REAL Shop-spell path, so it counts as a cast', () => {
    const spell = Object.values(CARD_INDEX).find((c) => c?.spell && !c.token && !c.ruby)!;
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    const castsBefore = s.spellsCast;
    const playedBefore = (s.playedThisTurn ?? []).length;
    const handBefore = s.hand.length;
    fireEquipmentTriggers(
      s,
      { id: 'test_eq', name: 'Test', text: '', baseCost: 0, targetMode: 'friendly',
        effectId: 'equipmentCastSpell', params: { spellId: spell.id } },
      'plain',
      s.board.find((c) => c.uid === 'f')!,
      s.board.find((c) => c.uid === 't'),
      1,
    );
    expect(s.spellsCast, 'an Equipment Spell IS a Shop spell cast').toBe(castsBefore + 1);
    expect((s.playedThisTurn ?? []).length, 'but never a card PLAYED — nothing left a hand').toBe(playedBefore);
    expect(s.hand.length, 'and it never enters the hand').toBe(handBefore);
  });
});

/**
 * FX CUES are per-ACTION scratch. Both bugs below were reported live on 2026-08-28 and are the kind that only
 * show up after several plays, so they are pinned by counting rather than by eye.
 */
describe('equip cues do not pile up', () => {
  it('each play cues ONCE — the list is not cumulative', () => {
    // The bug: `equipFx` was never cleared between actions, so the UI (which replays the whole list when the
    // seq changes) fired the animation once per Equip minion EVER played. The fifth Frank played it five times.
    // Two DIFFERENT Equipment, so each play genuinely equips something — a duplicate is silent now (below).
    let s = run({ hand: [body('f', 'e3_frank'), body('sc', 'e3_sculptor')], embers: 30 });
    s = play(s, 'f', 0);
    expect(s.equipFx, 'one cue after the first play').toHaveLength(1);
    s = play(s, 'sc', 1);
    expect(s.equipFx, 'still ONE after the second — not two').toHaveLength(1);
    expect(s.equipFx![0]!.uid, 'and it is the body that just landed').toBe('sc');
  });

  it('an unrelated action clears the previous cue rather than replaying it', () => {
    let s = run({ hand: [body('f', 'e3_frank')], embers: 20 });
    s = play(s, 'f');
    expect(s.equipFx).toHaveLength(1);
    s = act(s, { type: 'roll' });
    expect(s.equipFx ?? [], 'a roll is not an equip').toEqual([]);
  });
});

/**
 * Owner ruling 2026-08-28: *"we need to add logic to only play the equip animation and sfx if a new equipment
 * is actually equipped."* The grant itself is unchanged — duplicate sources still register, still hold the
 * entry alive, still decide Gilded precedence. Only the ANNOUNCEMENT is gated.
 */
describe('the equip cue announces ACQUISITION, not the play', () => {
  it('a second Alchemist Frank equips nothing new, so it is silent', () => {
    // Owner: "if i have an alchemist frank on the board and i play another, it should not play that
    // animation, as i have not equipped new equipment." TWO copies, not three — a third triples them away.
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank')] });
    s = play(s, 'f1', 0);
    expect(s.equipFx, 'the FIRST one really did equip a Bloodpot').toHaveLength(1);
    s = play(s, 'f2', 1);
    expect(s.equipFx ?? [], 'the second announces nothing').toEqual([]);
    // …and it still GRANTED: the gate is on the cue alone, never on the state.
    expect(equipmentState(s).available[0]!.sourceUids, 'both sources are registered').toEqual(['f1', 'f2']);
  });

  it('a plain Frank under a GILDED one is silent — it is not equipping new Equipment', () => {
    // Owner: "if i have a gilded alchemist frank and i play a non gilded alchemist frank, that would also NOT
    // play the sound, because it is not equipping new equipment."
    let s = run({ hand: [body('g', 'e3_frank', { golden: true }), body('p', 'e3_frank')] });
    s = play(s, 'g', 0);
    expect(s.equipFx).toHaveLength(1);
    s = play(s, 'p', 1);
    expect(s.equipFx ?? [], 'silent').toEqual([]);
    expect(equipmentState(s).available[0]!.version, 'and the plain body never downgrades the entry')
      .toBe('gilded');
  });

  it('a GILDED Frank over a plain one ANNOUNCES — what you hold actually changed', () => {
    // Owner ruling 2026-08-29, deciding the case the first ruling left open: "if you gild an equip card with
    // the basic version of that equipment, then playing the GILDED version … should re-play the equip
    // animation and sfx etc, since that it is a 'new' equipment being added … there should be player feedback
    // for the interaction."
    let s = run({ hand: [body('p', 'e3_frank'), body('g', 'e3_frank', { golden: true })] });
    s = play(s, 'p', 0);
    s = play(s, 'g', 1);
    expect(s.equipFx, 'the slot now holds a better Bloodpot — that is worth announcing').toHaveLength(1);
    expect(equipmentState(s).available[0]!.version).toBe('gilded');
  });

  it('a GILDED Frank over an ALREADY-gilded entry is silent — nothing changed', () => {
    // The far side of the same rule: the upgrade is the event, not the gildedness. Once the entry is at the
    // top there is nothing left to announce.
    let s = run({ hand: [body('g1', 'e3_frank', { golden: true }), body('g2', 'e3_frank', { golden: true })] });
    s = play(s, 'g1', 0);
    expect(s.equipFx, 'the first gilded source is a new Equipment').toHaveLength(1);
    s = play(s, 'g2', 1);
    expect(s.equipFx ?? [], 'the second changes nothing').toEqual([]);
  });

  it('a DIFFERENT Equipment always announces, however many others are held', () => {
    let s = run({ hand: [body('f', 'e3_frank'), body('sc', 'e3_sculptor')], embers: 30 });
    s = play(s, 'f', 0);
    s = play(s, 'sc', 1);
    expect(s.equipFx, 'the Hammer is new, so it announces').toHaveLength(1);
    expect(s.equipFx![0]!.equipmentId).toBe('titan_hammer');
  });
});

describe('the rebuild cues once per EQUIPMENT, not per source', () => {
  it('two Franks re-equip one Bloodpot and cue ONCE', () => {
    // Owner ruling 2026-08-28, overriding the handoff: "if i have 2 alchemist franks on board, only 1 of them
    // re-equips the blood pot, not both of them." Two copies, not three — a third triples them away.
    let s = run({ hand: [body('f1', 'e3_frank'), body('f2', 'e3_frank')] });
    s = play(s, 'f1', 0);
    s = play(s, 'f2', 1);
    s = nextTurn(s);
    const cues = (s.equipFx ?? []).filter((f) => f.kind === 'reequip');
    expect(cues, 'one cue, not two').toHaveLength(1);
    expect(cues[0]!.uid, 'attributed to the LEFT-MOST source').toBe('f1');
    // …while every source still re-equips, which is what keeps duplicate/Gilded precedence working.
    expect(equipmentState(s).available[0]!.sourceUids).toEqual(['f1', 'f2']);
  });
});

describe('using an Equipment cues its own effect', () => {
  it('stamps ONE use cue carrying the Equipment and its target', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s = activate(s, 't');
    const uses = (s.equipFx ?? []).filter((f) => f.kind === 'use');
    expect(uses, 'one use cue').toHaveLength(1);
    expect(uses[0]!.equipmentId, 'so the UI can look up its authored FX and clip').toBe('bloodpot');
    expect(uses[0]!.targetUid, 'and where the effect travels to').toBe('t');
  });

  it('repeats do NOT replay it — one travel per activation, however many triggers', () => {
    let s = run({ hand: [body('f', 'e3_frank')], board: [body('t', 'sandbag')] });
    s = play(s, 'f', 1);
    s.equipmentExtraTriggers = 2; // three triggers
    s = activate(s, 't');
    expect((s.equipFx ?? []).filter((f) => f.kind === 'use'), 'still one').toHaveLength(1);
  });

  it('Bloodpot names the FX and clip it plays, so a new Equipment needs no UI change', () => {
    expect(BLOODPOT.useFxId).toBe('bloodpot');
    expect(BLOODPOT.useSfxId).toBe('bloodpot');
  });
});

/**
 * TITAN HAMMER (owner add 2026-08-28) — the second Equipment, and the first that lets the MULTI-Equipment
 * paths be tested at all: the selector, board-order fallback and last-used restoration were written against a
 * collection that never had more than one entry in it.
 */
describe('Titan Hammer — setting stats, not adding them', () => {
  const sculptor = (over: Partial<RunState> = {}): RunState => {
    const s = run({ hand: [body('sc', 'e3_sculptor')], board: [body('t', 'sandbag')], ...over });
    return play(s, 'sc', 1);
  };

  it('SETS the target to 50/50, whatever it was', () => {
    let s = sculptor();
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'a 1/1 is hammered UP').toEqual([50, 50]);
    expect(s.embers, 'and it costs 3').toBe(17);
  });

  it('hammers a BIGGER body DOWN — setting is not buffing', () => {
    let s = sculptor({ board: [body('t', 'sandbag', { attack: 90, health: 80 })] });
    s = activate(s, 't');
    expect(statsOf(s, 't'), '90/80 becomes 50/50, not 140/130').toEqual([50, 50]);
  });

  it('a Gilded Sculptor sets 100/100', () => {
    let s = run({ hand: [body('sc', 'e3_sculptor', { golden: true })], board: [body('t', 'sandbag')] });
    s = play(s, 'sc', 1);
    s = activate(s, 't');
    expect(statsOf(s, 't')).toEqual([100, 100]);
  });

  it('itemises the DELTA it applied, so the inspect adds up', () => {
    let s = sculptor();
    s = activate(s, 't');
    const base = CARD_INDEX['sandbag']!; // read the real base rather than assuming one
    const buff = s.board.find((c) => c.uid === 't')!.buffs?.find((b) => b.source === 'Titan Sculptor');
    expect(buff, 'the stats must be attributed to something').toBeDefined();
    expect([buff!.attack, buff!.health], 'the DELTA applied, not the final number')
      .toEqual([50 - base.attack, 50 - base.health]);
  });

  it('the printed text states the numbers the Equipment actually sets', () => {
    const card = CARD_INDEX['e3_sculptor']!;
    expect(card.text).toContain('50/50');
    expect(card.goldenText).toContain('100/100');
    expect(TITAN_HAMMER.baseCost, 'and the cost the card prints').toBe(3);
    expect(TITAN_HAMMER.params).toEqual({ attack: 50, health: 50 });
    expect(TITAN_HAMMER.gildedParams).toEqual({ attack: 100, health: 100 });
  });
});

describe('holding TWO Equipment', () => {
  /** Frank at slot 0, the Sculptor at slot 1, and a victim to aim at. */
  const both = (): RunState => {
    let s = run({
      hand: [body('f', 'e3_frank'), body('sc', 'e3_sculptor')],
      board: [body('t', 'sandbag')],
      embers: 30,
    });
    s = play(s, 'f', 0);
    s = play(s, 'sc', 1);
    return s;
  };

  it('both are held, and the LEFT-MOST is selected', () => {
    const s = both();
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['bloodpot', 'titan_hammer']);
    expect(equipmentState(s).selectedEquipmentId, 'the first granted keeps the slot').toBe('bloodpot');
  });

  it('swapping to the other is free, and then IT is what activates', () => {
    let s = both();
    const gold = s.embers;
    s = act(s, { type: 'selectEquipment', equipmentId: 'titan_hammer' });
    expect(s.embers, 'swapping costs nothing').toBe(gold);
    expect(equipmentUsesLeft(s), 'and spends no charge').toBe(1);
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'the HAMMER fired, not Bloodpot').toEqual([50, 50]);
    expect(s.embers, 'at the Hammer\u2019s cost, not Bloodpot\u2019s').toBe(gold - 3);
  });

  it('EACH has its own charge — both can be activated once per turn (owner ruling 2026-09-11)', () => {
    let s = both();
    s = activate(s, 't'); // Bloodpot
    expect(equipmentUsesLeft(s), 'Bloodpot is spent').toBe(0);
    expect(equipmentChargesOf(s, 'titan_hammer'), 'the Hammer is NOT').toBe(1);
    s = act(s, { type: 'selectEquipment', equipmentId: 'titan_hammer' });
    expect(equipmentUsesLeft(s), 'the slot now reads the Hammer\u2019s charge').toBe(1);
    s = activate(s, 't');
    expect(statsOf(s, 't'), 'the Hammer fired on its own charge').toEqual([50, 50]);
    expect(equipmentUsesLeft(s)).toBe(0);
    expect(equipmentChargesOf(s, 'bloodpot'), 'and Bloodpot is still spent').toBe(0);
  });

  it('a spent Equipment does not block the other, and neither can fire twice on its own', () => {
    let s = both();
    s = activate(s, 't');
    const gold = s.embers;
    s = activate(s, 't');
    expect(s.embers, 'Bloodpot refused a second use').toBe(gold);
    s = act(s, { type: 'selectEquipment', equipmentId: 'titan_hammer' });
    s = activate(s, 't');
    expect(s.embers, 'the Hammer fired').toBe(gold - 3);
    s = activate(s, 't');
    expect(s.embers, 'and cannot fire again').toBe(gold - 3);
  });

  it('the shared pool shows on EVERY Equipment, and spending it through one un-boosts them all', () => {
    let s = both();
    s.equipment!.bonusActivations = 1; // one Charger
    expect(equipmentChargesOf(s, 'bloodpot'), 'Bloodpot reads 2').toBe(2);
    expect(equipmentChargesOf(s, 'titan_hammer'), 'the Hammer reads 2').toBe(2);
    s = activate(s, 't'); // Bloodpot draws from the POOL first
    expect(equipmentPool(s), 'the pool is gone').toBe(0);
    expect(equipmentChargesOf(s, 'bloodpot'), 'Bloodpot drops to its own 1').toBe(1);
    expect(equipmentChargesOf(s, 'titan_hammer'), 'and so does the Hammer — the pool was shared').toBe(1);
    s = activate(s, 't'); // Bloodpot again, on its own charge
    expect(equipmentChargesOf(s, 'bloodpot')).toBe(0);
    expect(equipmentChargesOf(s, 'titan_hammer'), 'the Hammer still has its own').toBe(1);
    s = act(s, { type: 'selectEquipment', equipmentId: 'titan_hammer' });
    s = activate(s, 't');
    expect(statsOf(s, 't')).toEqual([50, 50]);
    expect(equipmentChargesOf(s, 'titan_hammer')).toBe(0);
  });

  it('the rebuild restores the LAST USED one, not the left-most', () => {
    let s = both();
    s = act(s, { type: 'selectEquipment', equipmentId: 'titan_hammer' });
    s = activate(s, 't');
    expect(equipmentState(s).lastUsedEquipmentId).toBe('titan_hammer');
    s = nextTurn(s);
    expect(equipmentState(s).available, 'both re-equip').toHaveLength(2);
    expect(equipmentState(s).selectedEquipmentId, 'and the one actually used comes back selected')
      .toBe('titan_hammer');
  });

  it('cues once PER EQUIPMENT at the rebuild — two Equipment, two cues', () => {
    let s = both();
    s = nextTurn(s);
    const cues = (s.equipFx ?? []).filter((f) => f.kind === 'reequip');
    expect(cues.map((c) => c.equipmentId), 'in board order').toEqual(['bloodpot', 'titan_hammer']);
  });
});

/**
 * BLAST PUMP — the first EQUIPMENT SPELL (set-3 Kobold roster, 2026-08-30).
 *
 * Unlike Bloodpot and the Hammer it resolves no bespoke effect: it CASTS `rubyexcavation`, the shipped set-2
 * Shop spell whose text is already its payload. That classification is the thing worth testing — the Rubies
 * must arrive through the real Shop-spell pipeline, and Gilded must produce two GENUINE casts rather than one
 * doubled one, which is what `count` on `equipmentCastSpell` exists for.
 */
describe('Blast Pump — an Equipment that casts a Shop spell', () => {
  const armedPump = (golden = false): RunState => {
    let s = run({
      hand: [body('b', 'k3_blastsurveyor', { golden })],
      board: [body('t', 'sandbag'), body('u', 'sandbag')],
    });
    s = play(s, 'b', 2);
    return s;
  };

  it('grants Blast Pump, and using it Rubies EVERY friendly minion', () => {
    let s = armedPump();
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toContain('blast_pump');
    const before = ['t', 'u'].map((u) => statsOf(s, u));
    s = activate(s); // targetMode 'none' — board-wide, nothing to aim at
    const after = ['t', 'u'].map((u) => statsOf(s, u));
    // 2 Rubies at base strength (1/1 each) on each body. Asserted as "grew by the same amount" rather than a
    // literal, so a Ruby-strength retune does not make this a false alarm.
    for (let i = 0; i < 2; i++) {
      expect(after[i]![0], 'attack grew').toBeGreaterThan(before[i]![0]);
      expect(after[i]![1], 'health grew').toBeGreaterThan(before[i]![1]);
    }
  });

  it('GILDED casts it twice, so the board gains strictly more than the base version does', () => {
    const gain = (golden: boolean): number => {
      let s = armedPump(golden);
      const before = statsOf(s, 't')[0];
      s = activate(s);
      return statsOf(s, 't')[0] - before;
    };
    const base = gain(false);
    const gilded = gain(true);
    expect(base, 'the base cast lands something').toBeGreaterThan(0);
    expect(gilded, 'two genuine casts beat one').toBe(base * 2);
  });

  it('costs 2 Gold', () => { // 1 → 2, owner balance pass 2026-09-18
    let s = armedPump();
    const before = s.embers;
    s = activate(s);
    expect(s.embers).toBe(before - 2);
  });
});

describe("STAR DESTROYER — the Starform's own Equipment (owner rule C, 2026-09-13): a standard Equipment whose source is a SHOP OFFER", () => {
  const withToken = (over: Partial<RunState> = {}): RunState => {
    const s = run({ setId: 'set3', ...over });
    createStarform(s, { cardId: 'test', name: 'test' });
    return s;
  };

  it('is registered as a 0-Gold untargeted Equipment with no use cue, and costs 0 through equipmentCostOf', () => {
    expect(STAR_DESTROYER).toMatchObject({ id: 'star_destroyer', baseCost: 0, targetMode: 'none', effectId: 'equipmentRemoveStarform' });
    expect(STAR_DESTROYER.useFxId).toBeUndefined();
    expect(STAR_DESTROYER.useSfxId).toBeUndefined();
    expect(STAR_DESTROYER.text).toBe('Remove your **Starform** from the Shop.');
    expect(equipmentCostOf(withToken(), STAR_DESTROYER)).toBe(0);
  });

  it('sits in the rail beside a minion-granted Equipment: the selector swaps freely, each keeps its own charge, the pool is shared', () => {
    let s = withToken({ hand: [body('f', 'e3_frank')], board: [body('t', 'e3_frank')] });
    s = play(s, 'f');
    expect(equipmentState(s).available.map((g) => g.equipmentId).sort()).toEqual(['bloodpot', 'star_destroyer']);
    const g = equipmentState(s).available.find((x) => x.equipmentId === 'star_destroyer')!;
    expect(g.sourceKind).toBe('starform');
    expect(equipmentSourceAlive(s, g), 'alive while the token stands').toBe(true);
    expect(selectEquipment(s, 'star_destroyer')).toBe(true);
    expect(selectedEquipment(s)?.equipmentId).toBe('star_destroyer');
    expect(equipmentUsesLeft(s)).toBe(1);
    s = activate(s); // the silent exit
    expect(hasStarform(s)).toBe(false);
    expect(holdsEquipment(s, 'star_destroyer'), 'gone with the token').toBe(false);
    expect(selectedEquipment(s)?.equipmentId, 'the selection falls to what remains').toBe('bloodpot');
    expect(equipmentChargesOf(s, 'bloodpot'), "Bloodpot's own charge is untouched").toBe(1);
    // The shared pool is drawn FIRST, like any Equipment: with one bonus charge the Destroyer reads 2 and spends the pool.
    let p = withToken();
    p.equipment!.bonusActivations = 1;
    expect(equipmentChargesOf(p, 'star_destroyer')).toBe(2);
    selectEquipment(p, 'star_destroyer');
    p = activate(p);
    expect(equipmentPool(p), 'the pool was spent').toBe(0);
  });

  it('the Start-of-Turn rebuild keeps it while the token survives and drops it when the token is gone; a save round-trips it', () => {
    let s = withToken();
    expect(holdsEquipment(s, 'star_destroyer')).toBe(true);
    s = nextTurn(s);
    expect(hasStarform(s)).toBe(true);
    expect(holdsEquipment(s, 'star_destroyer')).toBe(true);
    expect(equipmentChargesOf(s, 'star_destroyer'), 'a fresh charge each turn').toBe(1);
    const back = deserialize(serialize(s));
    expect(holdsEquipment(back, 'star_destroyer')).toBe(true);
    // A token that vanished without the sync (a scripted row) — the rebuild drops the stale entry.
    const stale = withToken();
    stale.shop = stale.shop.filter((o) => !o.starform);
    rebuildEquipment(stale);
    expect(holdsEquipment(stale, 'star_destroyer')).toBe(false);
    // …and the sync grants it to a run whose row carries a token with no entry (a pre-rule save).
    const legacy = withToken();
    legacy.equipment = undefined;
    syncStarDestroyer(legacy);
    expect(holdsEquipment(legacy, 'star_destroyer')).toBe(true);
  });

  it('activation is refused with no charge and never touches Gold; with a token it is free', () => {
    let s = withToken({ embers: 0 });
    selectEquipment(s, 'star_destroyer');
    const before = s;
    s = activate(s);
    expect(s).not.toBe(before);
    expect(s.embers).toBe(0);
    expect(hasStarform(s)).toBe(false);
  });
});
