/**
 * THE WORDS OF THE TWO HERO MINIONS (owner 2026-12-26): Fable's current Quest, the adventure offer, and the Core with
 * everything it holds. Always the live numbers. The one place these lines are written; the card, the fight and the offer
 * all read them.
 */
import type { CoreState, MinionQuestDef, MinionQuestGoal } from '@game/core';
import { CORE_AWAKENING_INDEX, CORE_SHARDS, STORY_ADVENTURE_INDEX, STORY_GROWTH } from '@game/content';

const s = (n: number, one: string, many = `${one}s`): string => (n === 1 ? one : many);
/** Goal words; undefined for a kind these heroes never use. */
export function heroGoalText(g: MinionQuestGoal): string | undefined {
  const n = g.count;
  switch (g.kind) {
    case 'play': return g.tribe ? undefined : `play **${n}** ${s(n, 'minion')}`;
    case 'cast': return `cast **${n}** ${s(n, 'spell')}`;
    case 'goldSpent': return `spend **${n} Gold**`;
    case 'sell': return `sell **${n}** ${s(n, 'minion')}`;
    case 'refresh': return `Refresh the Shop **${n}** ${s(n, 'time')}`;
    case 'attack': return `attack **${n}** ${s(n, 'time')} with your minions`;
    case 'friendDeath': return `**${n}** of your minions die`;
    case 'shopTier': return `reach Shop Tier **${n}**`;
    case 'playTier': return `play **${n}** ${s(n, 'minion')} of Tier **${g.minTier}** or higher`;
    case 'playTypes': return `play minions of **${n}** different types`;
    case 'haveAttack': return `have a minion with **${n} Attack**`;
    case 'buyInTurn': return `buy **${n}** cards in one turn`;
    case 'playGilded': return n === 1 ? 'play a Gilded minion' : `play **${n}** Gilded minions`;
    default: return undefined;
  }
}
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Fable's card: the Quest he is on, or the wait for the next one. Undefined for any other rolled Quest. */
export function fableText(q: MinionQuestDef, golden: boolean, legendName: (id: string) => string, done: boolean): string | undefined {
  const r = q.reward;
  if (r.kind === 'evolve') return `**Quest 3 of 3:** ${heroGoalText(q.goal)}. **Reward:** become the **${legendName(r.into)}** and keep your stats.`;
  if (r.kind !== 'story') return undefined;
  const a = STORY_ADVENTURE_INDEX[r.adventure];
  if (!a) return undefined;
  if (done) return `**Quest ${r.step} of 3:** complete. The next one starts next turn.`;
  const grow = STORY_GROWTH[r.step - 1]! * (golden ? 2 : 1);
  const pay = r.step === 1 ? (golden ? a.r1Gild : a.r1) : golden ? a.r2Gild : a.r2;
  return `**Quest ${r.step} of 3:** ${heroGoalText(q.goal)}. **Reward:** gain **+${grow}/+${grow}** and ${pay}.`;
}
export const goalLine = (g: MinionQuestGoal): string => `${cap(heroGoalText(g) ?? '')}.`;
export const rewardLine = (t: string): string => `${cap(t)}.`;

/** An Awakening's words at this Pulse. */
export const awakeningText = (id: string, pulse: number): string => (CORE_AWAKENING_INDEX[id]?.text ?? '').replace(/\{P\}/g, String(pulse));

/** The Core's own line and its Awakenings. Its Shards are the boxes beside the card (`coreShardRows`): ten kinds of them
 *  would never fit on it. */
export function coreText(core: CoreState): string {
  const p = core.pulse;
  const rows = core.awake.map((id) => awakeningText(id, p));
  const left = 2 - (core.ticks % 2);
  if (rows.length > 0) return [...rows, `**End of Turn:** left **+${p}** Attack, right **+${p}** Health (improves in **${left}**).`].join(' ');
  return `**End of Turn:** give the minion to the left **+${p}** Attack and the minion to the right **+${p}** Health. Improves in **${left}** ${s(left, 'turn')}.`;
}
/** One row per Shard kind held, with today's numbers. */
export function coreShardRows(core: CoreState): { id: string; name: string; count: number; text: string }[] {
  const p = core.pulse;
  const n = (id: string): number => core.shards[id] ?? 0;
  const ember = p * n('shard_ember'), inferno = 2 * p * n('shard_inferno');
  const line: Record<string, string> = {
    shard_stone: `+${2 * n('shard_stone')}/+${6 * n('shard_stone')} and **Taunt**.`,
    shard_pulse: `The Core's numbers are **+${2 * n('shard_pulse')}** higher.`,
    shard_ward: `+${4 * n('shard_ward')}/+${4 * n('shard_ward')} and **Ward**.`,
    shard_soul: '**Rise**.',
    shard_surge: `The Core's numbers were doubled${n('shard_surge') > 1 ? ` **${n('shard_surge')}** times` : ''}.`,
    shard_coin: `**Start of Turn:** gain **${n('shard_coin')} Gold**.`,
    shard_ember: `**Echo:** give your minions **+${ember}/+${ember}**.`,
    shard_battle: `+${4 * n('shard_battle')} Attack. **Rally:** give adjacent minions **+${p * n('shard_battle')}/+${p * n('shard_battle')}**.`,
    shard_inferno: `**Echo:** give your minions **+${inferno}/+${inferno}**.`,
    shard_giant: `**Start of Combat:** give adjacent minions this minion's stats${n('shard_giant') > 1 ? `, **${n('shard_giant')}** times` : ''}.`,
  };
  return CORE_SHARDS.filter((x) => n(x.id) > 0).map((x) => ({ id: x.id, name: x.name, count: n(x.id), text: line[x.id] ?? '' }));
}
