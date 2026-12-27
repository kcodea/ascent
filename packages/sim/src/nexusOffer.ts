/** NEXUS'S SHOP ROLL: "each Shop has a 25% chance to hold a Shard", and always after `SHARD_MISSES_MAX` without one. */
import { makeRng } from '@game/core';
import { CARD_INDEX, CORE_SHARDS, SHARD_CHANCE_PCT, SHARD_MISSES_MAX } from '@game/content';
import type { RunState, ShopCard } from './state';

export const isShardId = (id: string): boolean => id.startsWith('shard_');
export const shopShards = (state: Pick<RunState, 'shop'>): number => state.shop.filter((o) => isShardId(o.cardId)).length;
/** A Shop row this full has no room for one more card: the Shard takes the last minion's place. */
const FULL_ROW = 6;

/** Called at the end of every fresh roll. `putBack` returns a minion to the pool. A run without Nexus draws nothing. */
export function rollShardOffer(state: RunState, putBack: (cardId: string) => void): void {
  if (!state.nexus) return;
  const core = [...state.board, ...state.hand].find((c) => c.core)?.core;
  const rng = makeRng(state.rngCursor);
  const hit = rng.int(100) < SHARD_CHANCE_PCT || state.nexus.misses >= SHARD_MISSES_MAX;
  const pool = CORE_SHARDS.filter((s) => s.tier <= state.tier && !(s.id === 'shard_soul' && core?.shards.shard_soul));
  const id = pool[rng.int(pool.length)]!.id;
  state.rngCursor = rng.state();
  if (!hit || !core) { state.nexus.misses += 1; return; }
  state.nexus.misses = 0;
  const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
  const minions = state.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell; });
  const last = minions[minions.length - 1];
  if (minions.length >= FULL_ROW && last && !last.kept && !last.held && !last.starform) {
    putBack(last.cardId);
    state.shop = state.shop.map((o) => (o === last ? { ...offer, shardFor: true } : o));
  } else state.shop.push(offer);
}
