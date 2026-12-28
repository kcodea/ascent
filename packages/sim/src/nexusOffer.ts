/** THE SHARD WEAVER'S SHOP ROLL (owner 2026-12-27): the first Shop of every turn holds a Shard, and each refresh has a 25% chance of one. */
import { makeRng } from '@game/core';
import { AWAKE_SHARD_WEIGHT, CARD_INDEX, CORE_SHARDS, SHARD_CHANCE_PCT } from '@game/content';
import type { RunState, ShopCard } from './state';

export const isShardId = (id: string): boolean => id.startsWith('shard_');
export const shopShards = (state: Pick<RunState, 'shop'>): number => state.shop.filter((o) => isShardId(o.cardId)).length;
/** A Shop row this full has no room for one more card: the Shard takes the last minion's place. */
const FULL_ROW = 6;
const coreOf = (state: RunState): NonNullable<RunState['board'][number]['core']> | undefined => [...state.board, ...state.hand].find((c) => c.core)?.core;

/** A Shard you can be offered: the first five at your Shop Tier, and your Awakening's own at twice the chance of each of them. */
export function rollShardId(state: RunState): string {
  const awake = coreOf(state)?.awake ?? [];
  const bag = CORE_SHARDS.filter((s) => s.tier <= state.tier && (!s.awake || awake.includes(s.awake)))
    .flatMap((s) => Array.from({ length: s.awake ? AWAKE_SHARD_WEIGHT : 1 }, () => s.id));
  const rng = makeRng(state.rngCursor);
  const id = bag[rng.int(bag.length)]!;
  state.rngCursor = rng.state();
  return id;
}
/** Put a Shard in the Shop. With a `putBack`, a full row gives up its last minion for it. */
export function placeShard(state: RunState, id: string, putBack?: (cardId: string) => void): void {
  const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
  const minions = state.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell; });
  const last = minions[minions.length - 1];
  if (putBack && minions.length >= FULL_ROW && last && !last.kept && !last.held && !last.starform) {
    putBack(last.cardId);
    state.shop = state.shop.map((o) => (o === last ? { ...offer, shardFor: true } : o));
  } else state.shop.push(offer);
}

/** Called at the end of every fresh roll. `putBack` returns a minion to the pool. A run without her draws nothing. */
export function rollShardOffer(state: RunState, putBack: (cardId: string) => void): void {
  if (!state.nexus || !coreOf(state)) return;
  const first = state.nexus.wave !== state.wave;
  state.nexus.wave = state.wave;
  const rng = makeRng(state.rngCursor);
  const hit = rng.int(100) < SHARD_CHANCE_PCT || first;
  state.rngCursor = rng.state();
  if (hit) placeShard(state, rollShardId(state), putBack);
}
/** A frozen Shop is the turn's first one too: it keeps its Shard, or gets one. */
export function frozenShardOffer(state: RunState, putBack: (cardId: string) => void): void {
  if (!state.nexus || state.nexus.wave === state.wave) return;
  if (state.shop.some((o) => isShardId(o.cardId))) state.nexus.wave = state.wave; else rollShardOffer(state, putBack);
}
