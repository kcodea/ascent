// @vitest-environment jsdom
/**
 * QUEST, THE MINION KEYWORD: the text on BOTH text chains carries NO "(n/N)" counter (owner 2026-11-30: "quest
 * minions dont need to show the x/y in the body since they will have a tracker at the bottom"). The live count is
 * the Quest tally under the minion (`questTally.test.tsx`); the text still renames an `ownType` goal to the rolled
 * type and becomes "Quest: complete." once paid.
 *
 *  - `liveCardText` / `liveBoardView` (shop, board, hand, Discover, end screen).
 *  - `Unit` (combat): moved by each `minionQuestProgress` event the real fight logs, through the real replay fold.
 *    Mounted under jsdom, so this is the text the player actually sees.
 * Also pinned: the two Quest events are silent riders (they never form or split a beat).
 */
import { afterAll, describe, expect, it } from 'vitest';
import { act } from 'react';
import { makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { Unit } from './Unit';
import { minionQuestText } from './cardText';
import { liveBoardView, liveCardText, type LiveTextParams } from './instView';
import { useGame } from './store';
import { descTextOf, mount, plainOf } from './renderedText.mount';
import { computeFrame, type UnitFrame } from './useCombatReplay';
import { releaseAllEvolveSwaps } from './questFx/evolveHold';
import { buildBeats, RIDER_TYPES } from './combatBeats';
import { compileMoments } from './choreo/compile';

const QUEST: CardDef = {
  id: 'uq_play', name: 'Quest Probe', tribe: 'beast', tier: 1, attack: 3, health: 50, keywords: [], effects: [], token: true,
  text: '**Quest:** play **6** Beasts. **Reward:** get **Griff**.',
  goldenText: '**Quest:** play **6** Beasts. **Reward:** get a Gilded **Griff**.',
  quest: { goal: { kind: 'play', count: 6, tribe: 'beast' }, reward: { kind: 'card', cardId: 'stray' } },
} as CardDef;
const DMG: CardDef = {
  id: 'uq_dmg', name: 'Quest Bruiser', tribe: 'neutral', tier: 1, attack: 3, health: 50, keywords: [], effects: [], token: true,
  text: '**Taunt.** **Quest:** this deals **6** damage. **Reward:** evolve.',
  quest: { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'evolve', into: 'uq_big' } },
} as CardDef;
const BIG: CardDef = { id: 'uq_big', name: 'Quest Bruiser', tribe: 'neutral', tier: 1, attack: 3, health: 50, keywords: [], effects: [], token: true, text: 'The evolved form.' } as CardDef;
const OWN: CardDef = {
  id: 'uq_own', name: 'Quest Roller', tribe: 'neutral', tier: 1, attack: 1, health: 1, keywords: [], effects: [], token: true,
  text: '**Quest:** play **6** minions of its type. **Reward:** get a **Triple Reward**.',
  quest: { goal: { kind: 'play', count: 6, ownType: true }, reward: { kind: 'tripleReward' } },
} as CardDef;
for (const c of [QUEST, DMG, BIG, OWN]) CARD_INDEX[c.id] = c;

const bag = (over: Partial<LiveTextParams> = {}): LiveTextParams => ({
  tier: 3, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0,
  deathrattlesTriggered: 0, undeadBuyAtk: 0, soulsmanGold: 0, ...over,
} as LiveTextParams);
const boardCard = (id: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[id]!;
  return { uid: 'b1', cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords] as Keyword[], golden: false, ...over } as BoardCard;
};

const m = mount(null);
afterAll(() => m.unmount());
const renderUnit = (u: UnitFrame, run: RunState): string => {
  act(() => { useGame.setState({ run, compactCards: false }); });
  m.render(<Unit u={u} side="you" />);
  return descTextOf(m.container);
};

describe('minion Quest text: the shop chain (liveCardText)', () => {
  it('prints no counter: the text is the authored text at any count', () => {
    expect(liveCardText('uq_play', bag({ minionQuestProgress: 4 })).text).toBe(QUEST.text);
  });
  it('a copy that has not entered the board (shop, hand, Discover) prints no counter either', () => {
    expect(liveCardText('uq_play', bag()).text).toBe(QUEST.text);
    expect(liveCardText('uq_play', bag()).text).not.toContain('0/6');
  });
  it('the Gilded text prints no counter', () => {
    expect(liveCardText('uq_play', bag({ golden: true, minionQuestProgress: 5 })).goldenText).toBe(QUEST.goldenText);
  });
  it('once paid, the Quest line is replaced and whatever stood before it stays', () => {
    expect(liveCardText('uq_dmg', bag({ minionQuestProgress: 6, minionQuestDone: true })).text).toBe('**Taunt.** **Quest:** complete.');
  });
  it('an ownType goal prints the type the copy rolled', () => {
    expect(liveCardText('uq_own', bag()).text).toBe(OWN.text);
    expect(liveCardText('uq_own', bag({ minionQuestTribe: 'dwarf', minionQuestProgress: 2 })).text).toBe('**Quest:** play **6** Dwarves. **Reward:** get a **Triple Reward**.');
  });
  it('the board view prints no counter for a board card partway through (the Shop board tally shows it: questTally.test)', () => {
    const view = liveBoardView(boardCard('uq_play', { minionQuestOwner: 'b1', minionQuestProgress: 3 }), createRun(7));
    expect(view.text).toBe(QUEST.text);
  });
  it('leaves a card with no Quest alone', () => {
    expect(minionQuestText('uq_big', BIG.text, { minionQuestProgress: 3 })).toBe(BIG.text);
  });
});

describe('minion Quest text: the combat chain (Unit) follows the fight', () => {
  const mine: BoardMinion[] = [{ cardId: 'uq_dmg', attack: 3, health: 50, keywords: [], sourceUid: 'b1', minionQuestProgress: 0 } as BoardMinion];
  const foes: BoardMinion[] = [{ cardId: 'sandbag', attack: 0, health: 400, keywords: ['T'] } as BoardMinion];
  const fight = simulate(mine, foes, makeRng(5), CARD_INDEX);
  const events = fight.events as CombatEvent[];
  const names = new Map<string, string>();
  const unitAt = (upto: number): UnitFrame => computeFrame(fight.initial, events, upto, upto, names).player[0]!;
  const after = (pred: (e: CombatEvent) => boolean): number => events.findIndex(pred) + 1;

  it('prints no counter as it ticks on its own hits, then becomes its new form', () => {
    const run = createRun(7);
    expect(renderUnit(unitAt(0), run)).toBe(plainOf(DMG.text));
    const firstTick = after((e) => e.type === 'minionQuestProgress');
    expect(firstTick).toBeGreaterThan(0);
    expect(unitAt(firstTick).minionQuestProgress, 'the count moved (the tally shows it)').toBe(3);
    expect(renderUnit(unitAt(firstTick), run)).toBe(plainOf(DMG.text));
    const evolved = after((e) => e.type === 'ascend');
    expect(evolved).toBeGreaterThan(firstTick);
    // The evolve is a flip: the unit keeps its old face (Quest paid) until the flip is edge-on (`evolveHold.ts`).
    expect(renderUnit(unitAt(evolved), run), 'the old face holds through the engine swap').toContain('Quest: complete');
    act(() => { releaseAllEvolveSwaps(); });
    expect(descTextOf(m.container), 'the new form prints its own text').toBe('The evolved form.');
  });

  it('the combat text equals the shop chain for the same counter', () => {
    const u = unitAt(after((e) => e.type === 'minionQuestProgress'));
    const shop = liveBoardView(boardCard('uq_dmg', { minionQuestOwner: 'b1', minionQuestProgress: u.minionQuestProgress }), createRun(7));
    expect(renderUnit(u, createRun(7))).toBe(plainOf(shop.text!));
  });

  it('the Quest events are silent riders: the fight has the same beats with and without them', () => {
    expect(RIDER_TYPES.has('minionQuestProgress') && RIDER_TYPES.has('minionQuestComplete')).toBe(true);
    const stripped = events.filter((e) => e.type !== 'minionQuestProgress' && e.type !== 'minionQuestComplete');
    expect(stripped.length).toBeLessThan(events.length);
    expect(buildBeats(events).map((b) => b.primary.type)).toEqual(buildBeats(stripped).map((b) => b.primary.type));
    expect(compileMoments(events).map((x) => x.primary.type)).toEqual(compileMoments(stripped).map((x) => x.primary.type));
  });
});
