/**
 * SHOP BUFFS: which of them a Shop action plays, and when (R-SHOP-STIR-01). The sim names every buff a minion or a spell gave the
 * Shop (`RunState.shopStirFx`); this spreads an action's repeats out over each other and says when each number goes up.
 */
import type { ConsequenceEvent } from '@game/core';
import type { RunState } from '@game/sim';
import type { CompiledBeat, CompiledConsequenceDelivery } from '../choreographer/timelineTypes';
import { bindingAt } from '../choreo/bindings';
import { holdStat, DEFAULT_ROLL_MS } from '../fx/statHold';
import { repeatGap } from './stirTiming';

export type StirRecord = NonNullable<RunState['shopStirFx']>[number];
export interface StirCueAt { rec: StirRecord; /** ms at 1x from now. */ at: number }

/** A card with a Shop-wide effect of its own keeps it (Enigma: its `shopBuffAll` row). */
export const ownsShopBuffFx = (cardId: string | null | undefined): boolean => !!cardId && !!bindingAt(cardId, 'shopBuffAll');

/** The buffs of one action, with when each starts. Repeats from the same giver play over each other; two givers go off together.
 *  `beatAt`: when a repeat with a beat of its own (a Drakko's, a Sylus's) pays. */
export function planStirs(records: readonly StirRecord[], beatAt?: (index: number) => number | null): StirCueAt[] {
  const mine = records.map((rec, index) => ({ rec, index })).filter(({ rec }) => !(rec.all && ownsShopBuffFx(rec.cardId)));
  const key = (r: StirRecord): string => `${r.kind}:${r.sourceUid ?? r.runeId ?? ''}:${r.cardId}`;
  const count = new Map<string, number>(), seen = new Map<string, number>();
  for (const { rec, index } of mine) if ((beatAt?.(index) ?? null) === null) count.set(key(rec), (count.get(key(rec)) ?? 0) + 1);
  return mine.map(({ rec, index }) => {
    const beat = beatAt?.(index) ?? null;
    if (beat !== null) return { rec, at: beat };
    const k = key(rec), n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return { rec, at: n * repeatGap(count.get(k)!) };
  });
}

/** Does this action's Shop-wide change belong to these buffs (so the stock Shop-wide burst stays away)? */
export function stirsCover(records: readonly StirRecord[] | undefined, attack: number, health: number): boolean {
  let a = 0, h = 0;
  for (const r of records ?? []) if (r.all && !ownsShopBuffFx(r.cardId)) { a += Math.max(...r.hits.map((x) => x.attack)); h += Math.max(...r.hits.map((x) => x.health)); }
  return (a > 0 || h > 0) && a >= attack && h >= health;
}

/** END OF TURN: what a minion's beat gives the Shop's minions, as one buff, and what a rune gives them inside any beat, one for each rune
 *  (R-RUNE-SHOP-MIST-01). Empty: nothing, or from something else. The offers climb one after another, but the mist leaves once, at the first. */
export function eotStirsOf(beat: CompiledBeat, deliveries: readonly CompiledConsequenceDelivery[], minions: number): StirRecord[] {
  const mine = deliveries.filter((d) => d.beatId === beat.id).map((d) => d.consequence.payload as ConsequenceEvent);
  const rubied = new Set(mine.flatMap((c) => (c.type === 'rubyPlayed' && c.target.uid ? [c.target.uid] : [])));
  const wide = mine.some((c) => c.type === 'auraChanged' && c.aura === 'shopBuff'), hits: StirRecord['hits'] = [], byRune = new Map<string, StirRecord['hits']>();
  for (const c of mine) {
    if (c.type !== 'shopChanged' || c.change !== 'buffed' || !c.target.uid || rubied.has(c.target.uid)) continue;
    const uid = c.target.uid;
    let attack = c.attack ?? 0, health = c.health ?? 0;
    for (const r of c.runes ?? []) {
      const his = byRune.get(r.id) ?? [], had = his.find((h) => h.uid === uid);
      if (had) { had.attack += r.attack; had.health += r.health; } else his.push({ uid, attack: r.attack, health: r.health });
      byRune.set(r.id, his);
      attack -= r.attack; health -= r.health;
    }
    if (!c.runes || attack > 0 || health > 0) hits.push({ uid, attack, health });
  }
  const all = (n: number): boolean => wide || (n > 1 && n >= minions);
  const out: StirRecord[] = [...byRune].map(([id, his]) => ({ kind: 'rune', cardId: id, runeId: id, all: all(his.length) && his.length >= minions, hits: his }));
  if (hits.length > 0 && beat.source.kind === 'minion' && beat.source.uid && !(wide && ownsShopBuffFx(beat.source.id))) out.unshift({ kind: 'minion', sourceUid: beat.source.uid, cardId: beat.source.id, all: all(hits.length), hits });
  return out;
}

/** Withhold what these buffs give until each lands: a minion struck more than once starts up on the first and keeps climbing.
 *  The amounts are the real gains: the Shop shows a buff once, on a Gilded minion too (R-GILD-SHOP-STATS-01). */
export function holdStirs(landed: readonly { rec: StirRecord; hits: ReadonlyMap<string, number> }[], speed = 1): void {
  const by = new Map<string, { attack: number; health: number; first: number; last: number }>();
  for (const { rec, hits } of landed) {
    for (const h of rec.hits) {
      const at = hits.get(h.uid);
      if (at === undefined) continue;
      const x = by.get(h.uid);
      if (!x) by.set(h.uid, { attack: h.attack, health: h.health, first: at, last: at });
      else { x.attack += h.attack; x.health += h.health; x.first = Math.min(x.first, at); x.last = Math.max(x.last, at); }
    }
  }
  for (const [uid, x] of by) {
    holdStat(uid, { attack: x.attack, health: x.health }, { origin: 'cue', startAt: x.first / speed, ...(x.last > x.first ? { rollMs: (x.last - x.first) / speed + DEFAULT_ROLL_MS } : {}) });
  }
}

/** Withhold one minion's gain until `startAt` (End of Turn, where each number comes from its own delivery). */
export const holdStruck = (uid: string, gain: { attack: number; health: number }, startAt: number): void => holdStat(uid, gain, { origin: 'cue', startAt });
