/** THE SHARD WEAVER'S SHOP ROLL (owner 2026-12-27): the first Shop of every turn holds a Shard, and each refresh has a chance of one (`SHARD_CHANCE_PCT`). */
import { makeRng } from '@game/core';
import { AWAKE_SHARD_PCT, CARD_INDEX, CORE_SHARDS, CORE_SPELL_IDS, CORE_SPELL_ONE_IN, CORE_SPELLS, MATCHING_CUT, MATCHING_CUT_COPIES, SHARD_CHANCE_PCT, SHARDFALL, SHARDFALL_SHARDS } from '@game/content';
import { withStarformPinned } from './starform';
import type { RunState, ShopCard } from './state';

type PutBack = (cardId: string) => void;

export const isShardId = (id: string): boolean => id.startsWith('shard_');
export const shopShards = (state: Pick<RunState, 'shop'>): number => state.shop.filter((o) => isShardId(o.cardId)).length;
/** A Shop row this full has no room for one more card: the Shard takes the last minion's place. */
const FULL_ROW = 6;
const coreOf = (state: RunState): NonNullable<RunState['board'][number]['core']> | undefined => [...state.board, ...state.hand].find((c) => c.core)?.core;

/** A Shard you can be offered: one of the first five at your Shop Tier, or your Awakening's own. `first`: the turn's first Shop, which always
 *  holds the Awakening's own once the Core is awake. */
export function rollShardId(state: RunState, first = false): string {
  const awake = coreOf(state)?.awake ?? [];
  const rng = makeRng(state.rngCursor);
  const open = CORE_SHARDS.filter((s) => s.tier <= state.tier);
  const own = open.filter((s) => s.awake && awake.includes(s.awake)), common = open.filter((s) => !s.awake);
  const mine = own.length > 0 && (rng.int(100) < AWAKE_SHARD_PCT || first);
  const id = rng.pick(mine ? own : common).id;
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
export function rollShardOffer(state: RunState, putBack: PutBack, frozen = false): void {
  if (!state.nexus || !coreOf(state)) return;
  const first = state.nexus.wave !== state.wave;
  state.nexus.wave = state.wave;
  const rng = makeRng(state.rngCursor);
  const hit = rng.int(100) < SHARD_CHANCE_PCT || first;
  state.rngCursor = rng.state();
  if (hit) placeShard(state, rollShardId(state, first), putBack);
  if (first) payOwed(state, putBack, frozen);
}
/** A frozen Shop is the turn's first one too: it keeps its Shard, or gets one. */
export function frozenShardOffer(state: RunState, putBack: PutBack): void {
  if (!state.nexus || state.nexus.wave === state.wave) return;
  if (!state.shop.some((o) => isShardId(o.cardId))) { rollShardOffer(state, putBack, true); return; }
  state.nexus.wave = state.wave;
  payOwed(state, putBack, true);
}

// ───────────── her own Shop spells (owner 2026-12-31, R-CORE-SPELLS-01) ─────────────

/** Called after a fresh roll filled the spell slot: a 1 in `CORE_SPELL_ONE_IN` chance that one of hers takes it. Matching Cut waits until a Shard
 *  has been bought. A run without her, or with none open yet, draws nothing. */
export function rollCoreSpell(state: RunState): void {
  const core = state.nexus && state.spell ? coreOf(state) : undefined;
  if (!core) return;
  const open = CORE_SPELLS.filter((c) => c.tier <= state.tier && (c.id !== MATCHING_CUT || core.last));
  if (open.length === 0) return;
  const rng = makeRng(state.rngCursor);
  if (rng.int(CORE_SPELL_ONE_IN) === 0) state.spell!.cardId = rng.pick(open).id;
  state.rngCursor = rng.state();
}
/** SHARDFALL: the row goes back to the pool and different Shards take its place. Kept offers and the Starform stay, like in any refresh. */
export function shardfall(state: RunState, putBack: PutBack): void {
  withStarformPinned(state, () => {
    for (const o of state.shop) if (!o.kept) putBack(o.cardId);
    const ids = new Set<string>();
    while (ids.size < SHARDFALL_SHARDS) ids.add(rollShardId(state)); // at least four are open at every Shop Tier
    state.shop = [...state.shop.filter((o) => o.kept), ...[...ids].map((cardId) => ({ uid: `s${state.uidSeq++}`, cardId }))];
  });
}
const givesUpPlace = (o: ShopCard): boolean => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby && !o.kept && !o.held && !o.starform && !o.golden; };
/** MATCHING CUT: copies of the last Shard you bought join the Shop. In a full row each takes a minion's place until it is bought, from the right. */
export function matchingCut(state: RunState, putBack: PutBack): void {
  const id = coreOf(state)?.last;
  if (!id) return;
  for (let i = 0; i < MATCHING_CUT_COPIES; i++) {
    const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
    const at = state.shop.length < FULL_ROW ? -1 : state.shop.map(givesUpPlace).lastIndexOf(true);
    if (at < 0) { state.shop.push(offer); continue; }
    putBack(state.shop[at]!.cardId);
    state.shop[at] = { ...offer, shardFor: true };
  }
}
/** Cast with no Shop to land in (in a fight, at End of Turn): it is owed to the next turn's first Shop. True when `id` is one of hers. */
export function oweCoreSpell(state: RunState, id: string): boolean {
  if (!CORE_SPELL_IDS.has(id)) return false;
  if (state.nexus) (state.nexus.owed ??= []).push(id);
  return true;
}
/** The turn's first Shop pays what is owed. A frozen Shop keeps its cards, so a Shardfall waits for the first one that is not frozen. */
function payOwed(state: RunState, putBack: PutBack, frozen: boolean): void {
  const owed = state.nexus?.owed;
  if (!owed) return;
  if (!frozen && owed.includes(SHARDFALL)) shardfall(state, putBack);
  for (const id of owed) if (id === MATCHING_CUT) matchingCut(state, putBack);
  const left = frozen ? owed.filter((id) => id === SHARDFALL) : [];
  if (left.length > 0) state.nexus!.owed = left; else delete state.nexus!.owed;
}
