/**
 * THE WORDS OF THE TWO HERO MINIONS (owner 2026-12-26): Fable's current Quest, the adventure offer, and the Core with
 * everything it holds. Always the live numbers. The one place these lines are written; the card, the fight and the offer
 * all read them.
 */
import type { CoreState, MinionQuestDef, MinionQuestGoal } from '@game/core';
import { CORE_AWAKEN_AT, CORE_AWAKENING_INDEX, CORE_SHARDS, STORY_ADVENTURE_INDEX, STORY_ADVENTURES } from '@game/content';

const s = (n: number, one: string, many = `${one}s`): string => (n === 1 ? one : many);
const x = (n: number): string => (n === 1 ? 'once' : `**${n}** times`);
/**
 * A goal in a storyteller's words (owner 2026-12-27: "make the quest objective text more whimsical"). Each line still says the game action
 * and its number first, so it reads at a glance; the tale comes after. Three tellings each, so one goal on two scrolls rarely reads the same.
 */
function tellings(g: MinionQuestGoal): readonly [string, string, string] | undefined {
  const n = g.count, one = n === 1;
  switch (g.kind) {
    case 'play': return g.tribe ? undefined : [`Play **${n}** ${s(n, 'minion')} to fill the seats by the fire`, `Play **${n}** ${s(n, 'minion')}, for no hero travels alone`, `Play **${n}** ${s(n, 'minion')} and set off down the road`];
    case 'cast': return [`Cast **${n}** ${s(n, 'spell')} to wake the old magic`, `Cast **${n}** ${s(n, 'spell')} and mind your eyebrows`, `Cast **${n}** ${s(n, 'spell')} under a crooked moon`];
    case 'goldSpent': return [`Spend **${n} Gold** and ask no questions`, `Spend **${n} Gold** at the goblin market`, `Spend **${n} Gold** before the dragon smells it`];
    case 'sell': return [`Sell **${n}** ${s(n, 'minion')} and wave goodbye`, `Sell **${n}** ${s(n, 'minion')} who ${one ? 'misses' : 'miss'} home`, `Sell **${n}** ${s(n, 'minion')} to a passing circus`];
    case 'refresh': return [`Refresh the Shop ${x(n)}, looking for a friendly face`, `Refresh the Shop ${x(n)} and peek behind the curtain`, `Refresh the Shop ${x(n)} until the shopkeeper sighs`];
    case 'attack': return [`Attack ${x(n)}, as the brave do in songs`, `Attack ${x(n)} and shout something heroic`, `Attack ${x(n)} before supper gets cold`];
    case 'friendDeath': return [`**${n}** of your minions must die, for every tale needs tears`, `**${n}** of your minions must die, so the bards can sing of them`, `**${n}** of your minions must die, bravely if they can`];
    case 'shopTier': return [`Reach Shop Tier **${n}**, where the tall tales are kept`, `Reach Shop Tier **${n}** by the winding stair`, `Reach Shop Tier **${n}** and admire the view`];
    case 'playTier': { const t = `Play **${n}** ${s(n, 'minion')} of Tier **${g.minTier}** or higher`; return [`${t}, the stuff of legends`, `${t}, and try not to stare`, `${t}, capes and all`]; }
    case 'playTypes': { const t = `Play minions of **${n}** different types`; return [`${t}, a most unlikely fellowship`, `${t} and hope they get along`, `${t}, all in one leaky boat`]; }
    case 'haveAttack': { const t = `Have a minion with **${n} Attack**`; return [`${t}, fit to frighten a giant`, `${t}, and stand well back`, `${t}, so the mountains take notice`]; }
    case 'buyInTurn': { const t = `Buy **${n}** cards in one turn`; return [`${t} and leave the shelves bare`, `${t}, like a prince on holiday`, `${t} before the clock strikes`]; }
    case 'playGilded': { const t = one ? 'Play a Gilded minion' : `Play **${n}** Gilded minions`; return [`${t}, bright as a crown`, `${t} and dazzle the crowd`, `${t}, polished for the last page`]; }
    default: return undefined;
  }
}
/** The goal of an adventure's Quest `step` (1 to 3), as a sentence. */
export function storyGoalLine(g: MinionQuestGoal, adventure: string, step: number): string {
  const at = STORY_ADVENTURES.findIndex((a) => a.id === adventure);
  return `${tellings(g)?.[(at + step) % 3] ?? ''}.`;
}
/** The same goal in plain words, for Fable's card and the hero power (owner 2026-12-27: "remove any flavor text from this"). */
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
