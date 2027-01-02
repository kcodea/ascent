import { describe, expect, it } from 'vitest';
import * as content from './index';
import { EffectFactoryIdSchema } from './schema';

/**
 * No effect id may sit in the schema with nothing using it. (Replaces the hand-kept list in
 * `docs/dead-effect-ids.md`, which went stale within a day of each sweep.)
 *
 * "Used" = the id appears as a value anywhere in the published content: cards, Choose One branches, runes, quests,
 * heroes and Equipment (`effectId`, not `do`). The ids below are the exceptions, each for a stated reason.
 */

/** Put on a minion by engine code (a rune, an Ancient, a Nexus Core), so no content row names them. */
const GRAFTED = [
  'rallyBuffAll', 'scGiveStatsToAdjacent', 'coreResonant', 'coreFollowsAttacks', // sim/nexusCore.ts compileCore
  'rallyTriggerOwnShout', // ancients.ts: Ancient of War x Auctioneer
  'rallyGoldNextTurn', // ancients.ts: Ancient of War x Tradesman
  'onRiseSelfSummonToken', // Rune of the Endless March
  'deathrattleEquipmentFreeNextTurn', // Rune of the Last Tool
  'deathrattleGetRubies', // Rune of Echoing Kobolds
  'deathrattleBuffStarform', // Rune of Stellar Echoes
  'rallyGiveAttackToRight', // Rune of Aggressive Golems
  'deathrattleDamageLowestEnemy', // Imp Legion
];

/** No card today, kept on purpose: a test of a LIVE mechanic drives it through a made-up card carrying this effect. */
const KEPT_FOR_TESTS: string[] = [
  'deathrattleBuffTribeByTally', 'deathrattleQueueNextSpellCopy', 'battlecryGrantBeastHunt',
  'deathrattleSummonRandomHandMinion', 'avengeBuffSpellPower', 'scDestroyHighestAttack',
  'battlecryGrantSummonEcho', 'battlecryBuffBeastAttack', 'rallyTribeAura', 'endOfTurnCastSpellEscalating',
  'scPlayRubies', 'cardsBoughtGetRubies', 'deathrattleBuffHandTribe', 'scPlayRubiesPerBuy',
  'avengeGetRubies', 'avengePlayRubiesLeftmost', 'damagedGainRubyBonus', 'rallyPlayRubiesTargets',
  'deathrattlePlayRubiesAdjacent', 'onGainAttackBuffAdjacentTribe',
];

describe('unused effect ids', () => {
  const ids = EffectFactoryIdSchema.options as readonly string[];
  const used = new Set<string>();
  const visited = new Set<unknown>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') { used.add(v); return; }
    if (!v || typeof v !== 'object' || visited.has(v)) return;
    visited.add(v);
    if (v instanceof Map) { for (const [k, x] of v) { walk(k); walk(x); } return; }
    if (v instanceof Set) { for (const x of v) walk(x); return; }
    for (const x of Object.values(v)) walk(x);
  };
  for (const [name, v] of Object.entries(content)) if (!name.endsWith('Schema')) walk(v);
  const exempt = new Set([...GRAFTED, ...KEPT_FOR_TESTS]);

  it('every effect id is used by a card, rune, quest, hero or Equipment, or is listed here with its reason', () => {
    expect(ids.length).toBeGreaterThan(500); // the walk below means nothing over an empty list
    expect(ids.filter((id) => !used.has(id) && !exempt.has(id)), 'delete these effects, or list them above').toEqual([]);
  });

  it('the exceptions are still real: each is a known id that no content uses', () => {
    expect([...exempt].filter((id) => !ids.includes(id) || used.has(id)), 'take these off the list').toEqual([]);
  });
});
