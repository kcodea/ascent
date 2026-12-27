/**
 * THE WORDS OF THE TWO HERO MINIONS (owner 2026-12-26): Fable's current Quest, the adventure offer, and the Core with
 * everything it holds. Always the live numbers. The one place these lines are written; the card, the fight and the offer
 * all read them.
 */
import type { CoreState, MinionQuestDef, MinionQuestGoal } from '@game/core';
import { CORE_AWAKEN_AT, CORE_AWAKENING_INDEX, CORE_SHARDS, STORY_ADVENTURE_INDEX, STORY_ADVENTURES } from '@game/content';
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

/** Fable's card: the Quest he is on, or the wait for the next one. Undefined for any other rolled Quest. */
export function fableText(q: MinionQuestDef, golden: boolean, legendName: (id: string) => string, done: boolean): string | undefined {
  const r = q.reward;
  if (r.kind === 'evolve') {
    const into = STORY_ADVENTURES.find((a) => a.legend === r.into);
    return into && `**Quest:** ${storyGoalPlain(q.goal)}. **Reward:** become the **${legendName(r.into)}** and keep your stats.`;
  }
  if (r.kind !== 'story') return undefined;
  const a = STORY_ADVENTURE_INDEX[r.adventure];
  if (!a) return undefined;
  if (done) return '**Quest:** complete. The next one starts next turn.';
  const pay = r.step === 1 ? (golden ? a.r1Gild : a.r1) : golden ? a.r2Gild : a.r2;
  return `**Quest:** ${storyGoalPlain(q.goal)}. **Reward:** ${pay}.`;
}
export const rewardLine = (t: string): string => `${cap(t)}.`;

/** An Awakening's words at this Pulse. */
export const awakeningText = (id: string, pulse: number): string => (CORE_AWAKENING_INDEX[id]?.text ?? '').replace(/\{P\}/g, String(pulse));

const improvesIn = (core: CoreState): number => (core.everyTurn ? 1 : 2 - (core.ticks % 2));
/** The Core's card: its own line only. Everything it has been given is on the sheet beside it (`coreSheet`, owner 2026-12-27: "the core's text is a lot"). */
export function coreText(core: CoreState): string {
  const p = core.pulse;
  return core.everyMinion ? `**End of Turn:** every minion to the left gets **+${p}** Attack, every one to the right **+${p}** Health.`
    : `**End of Turn:** left minion **+${p}** Attack, right minion **+${p}** Health.`;
}
export interface CoreSheetRow { id: string; title: string; text: string; /** The Shards behind it. */ gems: { id: string; name: string; count: number }[]; wake?: boolean }
/** THE CORE'S SHEET: what it does now, one row for each moment, same moments added together, with the Shards behind each. `keywords` are the ones it
 *  really has (Shatter can take Taunt off). */
export function coreSheet(core: CoreState, keywords: readonly string[]): CoreSheetRow[] {
  const p = core.pulse;
  const n = (id: string): number => core.shards[`shard_${id}`] ?? 0;
  const gems = (...ids: string[]): CoreSheetRow['gems'] => ids.filter((id) => n(id) > 0).map((id) => ({ id: `shard_${id}`, name: `${cap(id)} Shard`, count: n(id) }));
  const rows: CoreSheetRow[] = [];
  const total = Object.values(core.shards).reduce((a, k) => a + k, 0), turns = improvesIn(core), echo = p * (n('ember') + 2 * n('inferno'));
  for (const id of core.awake) rows.push({ id, title: CORE_AWAKENING_INDEX[id]?.name ?? '', text: awakeningText(id, p), gems: [], wake: true });
  if (core.awake.length === 0) rows.push({ id: 'wait', title: 'Awakening', text: `**${Math.min(total, CORE_AWAKEN_AT)} of ${CORE_AWAKEN_AT}** Shards.`, gems: [], wake: true });
  rows.push({ id: 'end', title: 'End of Turn', text: `**+${p}** to each side. Improves in **${turns}** ${s(turns, 'turn')}.`, gems: gems('pulse', 'surge') });
  if (n('coin')) rows.push({ id: 'start', title: 'Start of Turn', text: `Gain **${n('coin')} Gold**.`, gems: gems('coin') });
  if (n('giant')) rows.push({ id: 'fight', title: 'Start of Combat', text: `Give adjacent minions its stats${n('giant') > 1 ? `, **${n('giant')}** times` : ''}.`, gems: gems('giant') });
  if (n('battle')) rows.push({ id: 'rally', title: 'Rally', text: `Give adjacent minions **+${p * n('battle')}/+${p * n('battle')}**.`, gems: gems('battle') });
  if (echo) rows.push({ id: 'echo', title: 'Echo', text: `Give your minions **+${echo}/+${echo}**.`, gems: gems('ember', 'inferno') });
  const has = [['T', 'Taunt'], ['DS', 'Ward'], ['R', 'Rise']].filter(([k]) => keywords.includes(k!)).map(([, w]) => `**${w}**`);
  const body = gems('stone', 'ward', 'soul');
  if (has.length > 0 || body.length > 0) rows.push({ id: 'body', title: 'Always', text: has.length > 0 ? `${has.join(', ')}.` : 'More stats.', gems: body });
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
