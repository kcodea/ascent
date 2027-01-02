/**
 * THE WORDS OF THE TWO HERO MINIONS (owner 2026-12-26): Fable's Quest, the adventure offer, and the Core with
 * everything it holds. Always the live numbers. The one place these lines are written; the card, the fight and the offer
 * all read them.
 */
import type { CoreState, MinionQuestDef, MinionQuestGoal } from '@game/core';
import { CORE_AWAKEN_AT, CORE_AWAKENING_INDEX, CORE_SHARDS, SPELLBOUND_EVERY, STORY_ADVENTURES } from '@game/content';
import { minionQuestPlural } from './cardText';

const s = (n: number, one: string, many = `${one}s`): string => (n === 1 ? one : many);
const x = (n: number): string => (n === 1 ? 'once' : `**${n}** times`);
/** A goal in plain words: the scrolls, Fable's card and the hero power (owner 2026-12-27: "remove any flavor text from this", then of the scrolls
 *  "needs to become more readable and smaller so it works for mobile too"). */
export function storyGoalPlain(g: MinionQuestGoal): string {
  const n = g.count, one = n === 1;
  switch (g.kind) {
    case 'play': return `play **${n}** ${s(n, 'minion')}`;
    case 'cast': return `cast **${n}** ${s(n, 'spell')}`;
    case 'goldSpent': return `spend **${n} Gold**`;
    case 'sell': return `sell **${n}** ${s(n, 'minion')}`;
    case 'refresh': return `refresh the Shop ${x(n)}`;
    case 'attack': return `attack ${x(n)}`;
    case 'friendDeath': return `**${n}** friendly ${one ? 'minion dies' : 'minions die'}`;
    case 'shopTier': return `reach Shop Tier **${n}**`;
    case 'playTier': return `play **${n}** ${s(n, 'minion')} of Tier **${g.minTier}** or higher`;
    case 'playTypes': return `play minions of **${n}** different types`;
    case 'haveAttack': return `have a minion with **${n} Attack**`;
    case 'buyInTurn': return `buy **${n}** cards in one turn`;
    case 'playGilded': return one ? 'play a **Gilded** minion' : `play **${n} Gilded** minions`;
    case 'buyMinion': return `buy **${n}** ${s(n, 'minion')}`;
    case 'playEither': return `play **${n}** ${minionQuestPlural(g.tribes[0])} or ${minionQuestPlural(g.tribes[1])}`;
    case 'playShout': return one ? 'play a **Shout** minion' : `play **${n} Shout** minions`;
    case 'playEcho': return one ? 'play an **Echo** minion' : `play **${n} Echo** minions`;
    case 'shout': return `trigger **${n}** ${s(n, '**Shout**')}`;
    case 'echo': return `trigger **${n}** ${s(n, '**Echo**', '**Echoes**')}`;
    case 'rally': return `trigger **${n}** ${s(n, '**Rally**', '**Rallies**')}`;
    case 'summon': return `summon **${n}** ${s(n, 'minion')}`;
    case 'enemyDeath': return `destroy **${n}** enemy ${s(n, 'minion')}`;
    case 'gainCard': return `add **${n}** ${s(n, 'card')} to your hand`;
    case 'buffed': return `buff Fable ${x(n)}`;
    case 'unspent': return `end **${n}** ${s(n, 'turn')} with unspent Gold`;
    case 'fullBoard': return `end **${n}** ${s(n, 'turn')} with a full board`;
    case 'haveHealth': return `have a minion with **${n} Health**`;
    case 'teamAttack': return `have **${n}** total Attack`;
    case 'sameType': return `have **${n}** minions of the same type`;
    case 'damageDealt': return `deal **${n}** damage with Fable`;
    default: return '';
  }
}
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Fable's card: how he grows, his Quest and what he becomes. Undefined for any other rolled Quest. */
export function fableText(q: MinionQuestDef, legendName: (id: string) => string, golden = false): string | undefined {
  const r = q.reward;
  if (r.kind !== 'evolve' || !STORY_ADVENTURES.some((a) => a.legend === r.into)) return undefined;
  return `**End of Turn:** gain **${golden ? '+2/+2' : '+1/+1'}**. **Quest:** ${storyGoalPlain(q.goal)}. **Reward:** become the **${legendName(r.into)}** and keep your stats.`;
}
export const rewardLine = (t: string): string => `${cap(t)}.`;

/** An Awakening's words at this Pulse. */
export function awakeningText(id: string, pulse: number): string {
  return (CORE_AWAKENING_INDEX[id]?.text ?? '').replace(/\{P\}/g, String(pulse));
}
/** The ones that count something: how far along the next one is, for the counter under the Core (`stepProgress`). */
export function awakeningCount(core: CoreState): { current: number; total: number; gold?: true } | null {
  switch (core.awake[0]) {
    case 'frothing': return { current: core.spent ?? 0, total: 10, gold: true };
    case 'hungry': return { current: core.sold ?? 0, total: 3 };
    case 'spellbound': return { current: core.cast ?? 0, total: SPELLBOUND_EVERY };
    default: return null;
  }
}

/** The Core's card: its End of Turn, then its Awakening. What the Shards give is on their own sockets under it (`socketTip`). */
export function coreText(core: CoreState): string {
  const p = core.pulse, wake = core.awake.map((id) => ` ${awakeningText(id, p)}`).join('');
  return (core.everyMinion ? `**End of Turn:** give your minions **+${p}/+${p}**.`
    : `**End of Turn:** minions to the left get **+${p}** Attack, to the right **+${p}** Health.`) + wake;
}
/** What all the Shards of one kind in the Core have given, or still give.  */
function shardLine(id: string, core: CoreState): string {
  const n = core.shards[id] ?? 0, g = core.given?.[id] ?? 0;
  const who = core.awake.includes('boundless') ? 'friendly and summoned minions' : 'your minions';
  switch (id) {
    case 'shard_pulse': return `The Core gives **+${g}** more.`;
    case 'shard_ember': return `**Echo:** give ${who} **+${g}/+${g}**.`;
    case 'shard_battle': return `**Rally:** give ${who} **+${g}/+${g}**.`;
    case 'shard_boundless': return `**Echo and Rally:** give ${who} **+${g}/+${g}**.`;
    case 'shard_mirror': return `Gave the minions next to it **+${g}/+${g}**.`;
    case 'shard_frothing': return `Got **${n}** ${s(n, 'Dwarven Ale')}.`;
    case 'shard_spellbound': return `Got **${n}** ${s(n, 'Shop spell')}.`;
    case 'shard_hungry': return `Minions in the Shop have **+${g}/+${g}**.`;
    case 'shard_tampered': return `Your **Rubies** give **+${g}/+${g}** more.`;
    case 'shard_twin': return `Discovered **${n}** ${s(n, 'Shard')}.`;
    case 'shard_resonant': return `Gave **Rise** or **Flurry** ${x(n)}.`;
    default: return `Gave the Core **+${g}/+${g}**.`; // Stone, Surge, Giant
  }
}
/** One row per Shard kind held, with today's numbers. */
/** The row of sockets under the Core: before it awakens one for each Shard and one for each still to come, then one for each kind with its count. */
export function coreSockets(core: CoreState): { held: (ReturnType<typeof coreShardRows>[number] & { key: string; badge: number })[]; empty: number; single: boolean; total: number } {
  const rows = coreShardRows(core), total = rows.reduce((a, r) => a + r.count, 0), single = core.awake.length === 0 && total <= CORE_AWAKEN_AT;
  const held = single ? rows.flatMap((r) => Array.from({ length: r.count }, (_, i) => ({ ...r, key: `${r.id}${i}`, badge: 0 })))
    : rows.map((r) => ({ ...r, key: r.id, badge: r.count > 1 ? r.count : 0 }));
  return { held, empty: single ? CORE_AWAKEN_AT - held.length : 0, single, total };
}
export function coreShardRows(core: CoreState): { id: string; name: string; count: number; text: string }[] {
  return CORE_SHARDS.filter((d) => (core.shards[d.id] ?? 0) > 0).map((d) => ({ id: d.id, name: d.name, count: core.shards[d.id]!, text: shardLine(d.id, core) }));
}
/** What pointing at a socket says: that kind's Shards and what they give in all. `id` '': an empty one. */
export function socketTip(id: string, core: CoreState): { title: string; text: string } | null {
  if (id === '') { const left = CORE_AWAKEN_AT - coreSockets(core).total; return left > 0 ? { title: 'Awakening', text: `**${left}** more ${s(left, 'Shard')} and the Core awakens.` } : null; }
  const row = coreShardRows(core).find((r) => r.id === id);
  return row ? { title: row.count > 1 ? `${row.count} ${row.name}s` : row.name, text: row.text } : null;
}
