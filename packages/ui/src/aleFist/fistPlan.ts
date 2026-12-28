/**
 * REINFORCING ALE, "FIST ON THE TABLE" (R-FX-REINFORCING-ALE-01): its times, and which cards each cast gave. Nothing is drawn here and
 * nothing is decided: the Shop's record (`RunState.aleRecruitFx`) and the fight's own events say who cast it and what it gave.
 */
import { CARD_INDEX } from '@game/content';
import type { CombatEvent, ConsequenceEvent } from '@game/core';
import type { AleRecruitFx } from '@game/sim';
import type { CompiledTimeline } from '../choreographer/timelineTypes';

export const ALE_ID = 'wo_reinforcement';
export const isFistAle = (cardId: string | null | undefined): boolean => cardId === ALE_ID;

/** In ms at 1x, from the cast. A card is counted from its own `pop`. */
export const FIST = {
  /** The gauntlet swings up, and is down on the table. */ up: 40, slam: 230,
  /** It is all mist and gone. */ gone: 490,
  /** The first card jumps up; a second one `next` later. */ pop: 280, next: 130,
  /** A card is full size, starts for the hand, and is there. */ full: 150, hold: 250, land: 670,
  /** The ring's last light. */ end: 760,
} as const;
/** When the last of `n` cards is in the hand, and when the whole play is over. */
export const landsAt = (n: number): number => (n > 0 ? FIST.pop + FIST.next * (n - 1) + FIST.land : 0);
export const fistEnd = (n: number): number => Math.max(FIST.end, landsAt(n));

/** One cast's cards. `by`: who cast it. `keys`: the names they go by on their way to the hand (none: nothing to give). */
export interface Cast { by: string; keys: readonly string[] }
const casterOf = (s: { kind: string; uid?: string; id?: string }): string => (s.kind === 'minion' ? s.uid : s.id) ?? s.kind;
export const shopKey = (uid: string): string => `shop:${uid}`;
/** The Shop's record of casts by minions and runes, each Ale's with the cards it gave that are still in the hand (`held`). */
export function giftsOf<T extends { spellId: string; source: { kind: string; uid?: string; id?: string }; phase: string }>(casts: readonly T[], ales: readonly AleRecruitFx[], held: ReadonlySet<string>): (T & { gave?: readonly string[] })[] {
  const left = [...ales];
  return casts.map((c) => {
    if (!isFistAle(c.spellId)) return c;
    const i = left.findIndex((a) => a.phase === c.phase && a.source.kind === c.source.kind && casterOf(a.source) === casterOf(c.source));
    return { ...c, gave: i < 0 ? [] : left.splice(i, 1)[0]!.uids.filter((u) => held.has(u)).map(shopKey) };
  });
}
export const eotKey = (uid: string, cardId: string): string => `eot:${uid}:${cardId}`;
export const fightBy = (at: number): string => `fight:${at}`;

type ToHand = Extract<CombatEvent, { type: 'toHand' }>;
const isAleCard = (e: CombatEvent): e is ToHand => e.type === 'toHand' && isFistAle(e.spellId);
const keyAt = (e: ToHand, i: number): string => `${e.side}:${e.uid || `g${i}`}`;

/** Every cast in a fight and the cards it gave, by the place of its announcement; and every card's name, by the place of the card. A card
 *  comes just before the line that announces its cast; a caster that casts twice on one announcement gives both cards on it. */
export interface FightCasts { casts: ReadonlyMap<number, Cast>; keys: ReadonlyMap<number, string> }
const read = new WeakMap<readonly CombatEvent[], FightCasts>();
export function castsInFight(events: readonly CombatEvent[]): FightCasts {
  const had = read.get(events);
  if (had) return had;
  const casts = new Map<number, Cast>(), keys = new Map<number, string>(), waiting = new Map<string, { i: number; key: string }[]>();
  events.forEach((e, i) => {
    if (isAleCard(e)) {
      const by = e.source ?? '', list = waiting.get(by) ?? [];
      list.push({ i, key: keyAt(e, i) }); waiting.set(by, list);
    } else if (e.type === 'sc' && isFistAle(e.spellId)) {
      const got = waiting.get(e.source ?? '') ?? [];
      waiting.delete(e.source ?? '');
      for (const g of got) keys.set(g.i, g.key); // a card nobody announces keeps its own arrival
      casts.set(i, { by: fightBy(i), keys: got.map((g) => g.key) });
    }
  });
  const out = { casts, keys };
  read.set(events, out);
  return out;
}

/** Which of YOUR cards gained in this fight came from the Ale: their place among the ones the hand shows, and each one's name. `mine`: is
 *  this event your own board's (Duos). */
export function aleGrants(events: readonly CombatEvent[], mine: (i: number) => boolean): ReadonlyMap<number, string> {
  const { keys } = castsInFight(events), out = new Map<number, string>();
  let n = 0;
  if (keys.size > 0) events.forEach((e, i) => {
    if (e.type !== 'toHand' || e.side !== 'player' || !mine(i) || !CARD_INDEX[e.cardId]) return;
    const key = keys.get(i);
    if (key) out.set(n, key);
    n++;
  });
  return out;
}
/** The name of the card of the foe's at `i`, when the Ale gave it. */
export const aleKeyAt = (events: readonly CombatEvent[], i: number): string | undefined => castsInFight(events).keys.get(i);

/** Every cast in an End of Turn, in order: the rune or minion that announces it, and the minions given on that spell's own beats under it. */
export function castsInTurn(turn: Pick<CompiledTimeline, 'beats' | 'consequenceDeliveries'>): Cast[] {
  const beats = new Map(turn.beats.map((b) => [b.id, b])), said = turn.consequenceDeliveries.map((d) => ({ beat: beats.get(d.beatId), what: d.consequence.payload as ConsequenceEvent }));
  const out: { at: string; by: string; keys: string[] }[] = [], full = new Map<string, number>();
  for (const { beat, what } of said) if (beat && what.type === 'spellResolved' && isFistAle(what.cardId)) out.push({ at: beat.id, by: (beat.source.kind === 'rune' ? beat.source.id : beat.source.uid) ?? '', keys: [] });
  for (const { beat, what } of said) {
    if (!beat || what.type !== 'cardGranted' || !isFistAle(beat.source.id) || CARD_INDEX[what.cardId]?.spell || CARD_INDEX[what.cardId]?.ruby) continue;
    // each cast has a beat of its own for what it gives: the first such beat is the first cast's
    const mine = out.filter((c) => c.at === beat.parentBeatId), k = full.get(beat.id) ?? [...full.keys()].filter((id) => beats.get(id)!.parentBeatId === beat.parentBeatId).length;
    full.set(beat.id, k);
    mine[Math.min(k, mine.length - 1)]?.keys.push(eotKey(what.target.uid ?? what.id, what.cardId));
  }
  return out.map(({ by, keys }) => ({ by, keys }));
}
