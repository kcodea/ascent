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

/** An Awakening's words at this Pulse. With the Core itself, the ones that count something say how far off the next one is. */
export function awakeningText(id: string, pulse: number, core?: CoreState): string {
  const text = (CORE_AWAKENING_INDEX[id]?.text ?? '').replace(/\{P\}/g, String(pulse));
  const left = !core ? 0 : id === 'spellbound' ? SPELLBOUND_EVERY - (core.cast ?? 0) : id === 'hungry' ? 3 - (core.sold ?? 0) : id === 'frothing' ? 10 - (core.spent ?? 0) : 0;
  return left > 0 ? `${text} (**${left}${id === 'frothing' ? ' Gold' : ''}** to go.)` : text;
}

/** The Core's card: its own line only. Everything it has been given is on the sheet beside it (`coreSheet`, owner 2026-12-27: "the core's text is a lot"). */
export function coreText(core: CoreState): string {
  const p = core.pulse;
  return core.everyMinion ? `**End of Turn:** give your minions **+${p}/+${p}**.`
    : `**End of Turn:** minions to the left get **+${p}** Attack, to the right **+${p}** Health.`;
}
/** What all the Shards of one kind in the Core have given, or still give. The sheet and the sockets both read it. */
function shardLine(id: string, core: CoreState): string {
  const n = core.shards[id] ?? 0, g = core.given?.[id] ?? 0;
  switch (id) {
    case 'shard_pulse': return `The Core gives **+${g}** more.`;
    case 'shard_ember': return `**Echo:** give your minions **+${g}/+${g}**.`;
    case 'shard_battle': return `**Rally:** give your minions **+${g}/+${g}**.`;
    case 'shard_mirror': return `Gave the minions next to it **+${g}/+${g}**.`;
    case 'shard_frothing': return `Got **${n}** ${s(n, 'Dwarven Ale')}.`;
    case 'shard_spellbound': return `Got **${n}** ${s(n, 'Shop spell')}.`;
    case 'shard_hungry': return `Minions in the Shop have **+${g}/+${g}**.`;
    case 'shard_tampered': return `Your **Rubies** give **+${g}/+${g}** more.`;
    case 'shard_twin': return `Discovered **${n}** ${s(n, 'Shard')}.`;
    case 'shard_resonant': return `Gave **Rise** or **Flurry** ${x(n)}.`;
    default: return `The Core has **+${g}/+${g}**.`; // Stone, Surge, Giant
  }
}
/** One row. `gain`: its numbers, as stat coins (`split`: Attack to the left, Health to the right). `pips`: how many of how many. */
export interface CoreSheetRow { id: string; title: string; text: string; wake?: boolean; mech?: 'endTurn' | 'rally' | 'echo'; gain?: { n: number; split?: true }; pips?: readonly [number, number] }
/** THE CORE'S SHEET: what it does now, one row for each moment, same moments added together. `keywords` are the ones it really has (Shatter can
 *  take Taunt off). */
export function coreSheet(core: CoreState, keywords: readonly string[]): CoreSheetRow[] {
  const p = core.pulse, given = (id: string): number => core.given?.[`shard_${id}`] ?? 0;
  const rows: CoreSheetRow[] = [];
  const total = Math.min(CORE_AWAKEN_AT, Object.values(core.shards).reduce((a, k) => a + k, 0)), left = CORE_AWAKEN_AT - total;
  for (const id of core.awake) rows.push({ id, title: CORE_AWAKENING_INDEX[id]?.name ?? '', text: awakeningText(id, p, core), wake: true });
  if (core.awake.length === 0) rows.push({ id: 'wait', title: 'Awakening', text: left > 0 ? `**${left}** more ${s(left, 'Shard')}.` : 'Ready.', wake: true, pips: [total, CORE_AWAKEN_AT] });
  rows.push({ id: 'end', title: 'End of Turn', text: '', mech: 'endTurn', gain: core.everyMinion ? { n: p } : { n: p, split: true } });
  if (given('battle') > 0) rows.push({ id: 'rally', title: 'Rally', text: '', mech: 'rally', gain: { n: given('battle') } });
  if (given('ember') > 0) rows.push({ id: 'echo', title: 'Echo', text: '', mech: 'echo', gain: { n: given('ember') } });
  // An Awakening's own Shard: what it has paid out.
  for (const d of CORE_SHARDS) if (d.awake && d.id !== 'shard_giant' && (core.shards[d.id] ?? 0) > 0) rows.push({ id: d.id, title: d.name, text: shardLine(d.id, core) });
  const has = [['T', 'Taunt'], ['DS', 'Ward'], ['R', 'Rise'], ['RB', 'Rebirth'], ['W', 'Flurry']].filter(([k]) => keywords.includes(k!)).map(([, w]) => `**${w}**`);
  const stats = given('stone') + given('surge') + given('giant');
  if (has.length > 0 || stats > 0) rows.push({ id: 'body', title: 'From Shards', text: [...(stats > 0 ? [`**+${stats}/+${stats}**`] : []), ...has].join(', ') + '.' });
  return rows;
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
