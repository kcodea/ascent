/**
 * THE SHARD WEAVER AND THE CORE (owner design 2026-12-26, numbers and Awakenings 2026-12-27). Everything about the Core lives on its own card (`BoardCard.core`): the Pulse, its Shards, its Awakenings.
 * `compileCore` turns that record into keywords and `grantedEffects`, so its Echo, Rally and Start of Combat run through
 * the same factories every granted effect does, in both phases, on both sides.
 *
 * There is only ever one: it can't be Gilded, returned or swapped away. It CAN be sold and destroyed (owner 2026-12-28), and then no Shard is ever offered
 * again. A copy made in a fight is a combat copy.
 */
import { ALE_IDS, isEchoEffect, makeRng, type CardDef, type CoreState, type EffectDef } from '@game/core';
import { CARD_INDEX, CORE_AWAKENINGS, CORE_AWAKENING_INDEX, CORE_AWAKEN_AT, CORE_SHARDS, CORE_SHARD_INDEX, CORE_SPELL_IDS, GENESIS_SHARD_PCT, shardNumber, SPELLBOUND_EVERY, surgeNumber } from '@game/content';
import { captureShopStir } from './shopStir';
import { addBuff, applyRunShopBuff, canRallyInShop, captureCoreGift, conjureToHand, consumeShopMinion, improveRubies, instanceEffects, mintRubies } from './recruit';
import { runSpells } from './spellPool';
import { ancientCoreIs } from './ancients';
import { heroOfferOf, queueHeroOffer } from './heroOffers';
import { isShardId, placeShard, rollShardId } from './nexusOffer';
import type { BoardCard, RunState } from './state';

export const CORE_ID = 'nexuscore';
export interface NexusState {
  /** The last turn whose first Shop was given its Shard. */
  wave: number;
  /** Awakening offers made. */
  offered: number;
  /** Her own Shop spells cast with no Shop open, by card id: the next turn's first Shop pays them. */
  owed?: string[];
  /** The Ancient's keyword was given (War: Ward, Death: Rebirth). Once, so a spell can take it off again. */
  kw?: true;
}

export const isCore = (c: Pick<BoardCard, 'cardId'>): boolean => c.cardId === CORE_ID;
/** The Core that acts in the Shop: it has to be on the board. */
export const coreOnBoard = (state: Pick<RunState, 'board'>): BoardCard | undefined => state.board.find((c) => isCore(c) && c.core);
/** The Core wherever it is: Shards go into it in hand too. */
export const coreOf = (state: Pick<RunState, 'board' | 'hand'>): BoardCard | undefined => [...state.board, ...state.hand].find((c) => isCore(c) && c.core);
export const coreShardCount = (core: CoreState): number => Object.values(core.shards).reduce((a, n) => a + n, 0);
export const coreAwake = (state: Pick<RunState, 'board'>, id: string): BoardCard | undefined => { const c = coreOnBoard(state); return c?.core!.awake.includes(id) ? c : undefined; };
const pulseOf = (c: BoardCard): number => c.core!.pulse;

export const newCore = (): CoreState => ({ pulse: 1, shards: {}, given: {}, bought: 0, awake: [] });

/** A run saved before Shards had fixed numbers holds neither field: it plays on, with what its Shards gave so far already in its stats. */
const whole = (core: CoreState): CoreState => { core.given ??= {}; core.bought ??= coreShardCount(core); return core; };

/** Write the Core's record into its keywords and granted effects. Everything it compiled before is replaced. */
export function compileCore(state: RunState, card: BoardCard): void {
  const core = whole(card.core!);
  const fx: EffectDef[] = [];
  const add = (on: EffectDef['on'], effect: EffectDef['do'], params: Record<string, number | boolean> = {}): void => { fx.push({ on, do: effect, params: { ...params, core: true } }); };
  // A BOUNDLESS Shard is both, and the Boundless Core's Echo and Rally also wait for every minion summoned later in the fight (`reach`).
  const both = core.given.shard_boundless ?? 0, reach: Record<string, boolean> = core.awake.includes('boundless') ? { reach: true } : {};
  const ember: number = (core.given.shard_ember ?? 0) + both, battle = (core.given.shard_battle ?? 0) + both;
  if (ember) add('onDeath', 'deathrattleBuffAll', { attack: ember, health: ember, ...reach });
  if (battle) add('onAttack', 'rallyBuffAll', { attack: battle, health: battle, ...reach });
  if (core.awake.includes('giant')) add('startOfCombat', 'scGiveStatsToAdjacent');
  if (core.awake.includes('resonant')) add('passive', 'coreResonant');
  if (ancientCoreIs(state, 'war')) add('passive', 'coreFollowsAttacks');
  card.grantedEffects = [...(card.grantedEffects ?? []).filter((e) => !e.params?.core), ...fx];
  const kw = (on: boolean, k: BoardCard['keywords'][number]): void => { if (on && !card.keywords.includes(k)) card.keywords = [...card.keywords, k]; };
  kw(battle > 0, 'RL'); kw(fx.some((e) => e.on === 'startOfCombat'), 'SC');
  if (ancientCoreIs(state, 'bonds')) core.everyMinion = true; else delete core.everyMinion;
}

/** RESONANT SHARD: Rise for a random Echo minion that has none, or Flurry for a random Rally minion that has none. One draw over both. */
function giveResonance(state: RunState): void {
  const open: [BoardCard, BoardCard['keywords'][number]][] = state.board.flatMap((c) => [
    ...(!c.keywords.includes('R') && instanceEffects(c).some(isEchoEffect) ? [[c, 'R'] as [BoardCard, 'R']] : []),
    ...(!c.keywords.includes('W') && canRallyInShop(c) ? [[c, 'W'] as [BoardCard, 'W']] : []),
  ]);
  if (open.length === 0) return;
  const rng = makeRng(state.rngCursor);
  const [card, k] = open[rng.int(open.length)]!;
  state.rngCursor = rng.state();
  card.keywords = [...card.keywords, k];
}

/** Add `times` copies of a Shard to the Core, at the number your Shop Tier gives it now. */
export function addShard(state: RunState, id: string, times = 1): boolean {
  const card = coreOf(state);
  const def = CORE_SHARD_INDEX[id];
  if (!card || !def) return false;
  whole(card.core!);
  if (id === 'shard_mirror' && state.board.includes(card) && times > 0) captureCoreGift(state, card, 'glass', () => setShards(state, card, id, def.name, times), true);
  else setShards(state, card, id, def.name, times);
  return true;
}
function setShards(state: RunState, card: BoardCard, id: string, name: string, times: number): void {
  const core = card.core!;
  const n = id === 'shard_surge' ? surgeNumber(core.bought) : shardNumber(id, state.tier);
  for (let i = 0; i < times; i++) {
    core.shards[id] = (core.shards[id] ?? 0) + 1;
    if (n > 0) core.given[id] = (core.given[id] ?? 0) + n;
    const at = state.board.indexOf(card);
    const left = at > 0 ? state.board[at - 1] : undefined, right = at >= 0 ? state.board[at + 1] : undefined;
    switch (id) {
      case 'shard_stone': case 'shard_surge': case 'shard_giant': addBuff(card, name, n, n); break;
      case 'shard_pulse': core.pulse += n; break;
      case 'shard_mirror': for (const c of [left, right]) if (c) addBuff(c, name, n, n); break;
      case 'shard_frothing': getAle(state); break;
      case 'shard_spellbound': conjureToHand(state, runSpells(state).filter((c) => c.tier <= state.tier), 1); break;
      case 'shard_hungry': captureShopStir(state, { kind: 'minion', sourceUid: card.uid, cardId: id }, () => applyRunShopBuff(state, n, n, name, id)); break; // the purple mist leaves the Core (R-SHOP-STIR-01)
      case 'shard_tampered': improveRubies(state, n, n); break;
      case 'shard_twin': discoverShard(state); break;
      case 'shard_resonant': giveResonance(state); break;
    }
    compileCore(state, card);
  }
}
/** A Shard's price: free with the Ancient of Fortune. */
export const shardPrice = (state: RunState, id: string): number => (ancientCoreIs(state, 'fortune') ? 0 : CORE_SHARD_INDEX[id]?.cost ?? 0);
/** The Twin Core adds a bought or Discovered Shard twice. The Twin Shard itself goes in once: one Discover, and the Shard you pick is the one added
 *  twice (owner 2026-12-29: "id rather you discover 1 shard but it applies twice"). */
const timesOf = (core: CoreState, id: string): number => (id !== 'shard_twin' && core.awake.includes('twin') ? 2 : 1);
/** A Discovered Shard goes in. It is not a purchase. */
export function takeShard(state: RunState, id: string): boolean {
  const card = coreOf(state);
  return !!card && addShard(state, id, timesOf(card.core!, id));
}
/** A bought Shard. TIME: then the Core's End of Turn triggers. */
export function buyShard(state: RunState, id: string): boolean {
  const card = coreOf(state);
  if (!card) return false;
  whole(card.core!).bought += 1;
  card.core!.last = id;
  const took = addShard(state, id, timesOf(card.core!, id));
  if (took && ancientCoreIs(state, 'time') && state.board.includes(card)) captureCoreGift(state, card, 'wave', () => corePulse(state, card), true);
  return took;
}

/** TWIN SHARD: Discover one of the Shards you can be offered, never another Twin. It goes into the Core. */
function discoverShard(state: RunState): void {
  const pool = CORE_SHARDS.filter((s) => s.tier <= state.tier && !s.awake).map((s) => s.id);
  const rng = makeRng(state.rngCursor);
  const ids: string[] = [];
  while (ids.length < 3 && pool.length > 0) ids.push(pool.splice(rng.int(pool.length), 1)[0]!);
  state.rngCursor = rng.state();
  queueHeroOffer(state, 'shard', ids);
}
/** GENESIS: a bought minion may leave a Shard in the Shop. */
export function coreOnBuyMinion(state: RunState): void {
  if (!state.nexus || !ancientCoreIs(state, 'genesis') || !coreOf(state)) return;
  const rng = makeRng(state.rngCursor);
  const hit = rng.int(100) < GENESIS_SHARD_PCT;
  state.rngCursor = rng.state();
  if (hit) placeShard(state, rollShardId(state));
}

/** `corePulse`, the Core's End of Turn gift: Attack to EVERY minion on its left, Health to every one on its right (owner 2026-12-28: "it should hit every minion on board. left side gets attack, right side gets health"). Only Shards raise it. BONDS: all of it, to all your minions. */
export function corePulse(state: RunState, card: BoardCard): void {
  if (!card.core) return;
  const at = state.board.indexOf(card);
  const p = pulseOf(card);
  if (ancientCoreIs(state, 'bonds')) { for (const c of [...state.board]) addBuff(c, 'The Core', p, p); return; }
  if (at < 0) return;
  for (const c of state.board.slice(0, at)) addBuff(c, 'The Core', p, 0);
  for (const c of state.board.slice(at + 1)) addBuff(c, 'The Core', 0, p);
}
const pulseAll = (state: RunState, source: string, core: BoardCard): void => { const p = pulseOf(core); captureCoreGift(state, core, 'wave', () => { for (const c of state.board) addBuff(c, source, p, p); }); };

/** TAMPERED: a minion played to the Core's left buffs your minions, to its right gets a Ruby. */
export function coreOnPlay(state: RunState, played: BoardCard): void {
  const core = coreAwake(state, 'tampered');
  if (!core || core === played) return;
  const at = state.board.indexOf(played);
  if (at < 0) return;
  if (at < state.board.indexOf(core)) pulseAll(state, 'Tampered Core', core); else mintRubies(state, 1);
}
/** HUNGRY: every 3rd minion you sell, the Core Consumes a random minion in the Shop. */
export function coreOnSale(state: RunState): void {
  const card = coreAwake(state, 'hungry');
  if (!card) return;
  card.core!.sold = (card.core!.sold ?? 0) + 1;
  if (card.core!.sold < 3) return;
  card.core!.sold = 0;
  const at = state.shop.map((o, i) => ({ d: CARD_INDEX[o.cardId], o, i })).filter(({ d, o }) => d && !d.spell && !d.ruby && !o.starform).map(({ i }) => i);
  if (at.length === 0) return;
  const rng = makeRng(state.rngCursor);
  const pick = at[rng.int(at.length)]!;
  state.rngCursor = rng.state();
  consumeShopMinion(state, card, pick);
}
const getAle = (state: RunState): void => conjureToHand(state, ALE_IDS.map((id) => CARD_INDEX[id]).filter((d): d is CardDef => !!d), 1);
/** FROTHING: every 10 Gold spent (counted Gold, like every spend meter), a random Dwarven Ale. */
export function coreOnGold(state: RunState, amount: number): void {
  const card = coreAwake(state, 'frothing');
  if (!card || amount <= 0) return;
  card.core!.spent = (card.core!.spent ?? 0) + amount;
  while (card.core!.spent! >= 10) {
    card.core!.spent! -= 10;
    getAle(state);
  }
}
/** FROTHING: casting an Ale triggers the Core's End of Turn. SPELLBOUND: every 2nd Shop spell, across turns, gives your minions the Pulse. */
export function coreOnSpell(state: RunState, spell: CardDef, shopSpell: boolean): void {
  const froth = ALE_IDS.includes(spell.id) ? coreAwake(state, 'frothing') : undefined;
  if (froth) captureCoreGift(state, froth, 'wave', () => corePulse(state, froth));
  const bound = shopSpell ? coreAwake(state, 'spellbound') : undefined;
  if (!bound) return;
  bound.core!.cast = ((bound.core!.cast ?? 0) + 1) % SPELLBOUND_EVERY;
  if (bound.core!.cast === 0) pulseAll(state, 'Spellbound Core', bound);
}
/** RESONANT: extra Echo / Rally fires for a minion beside the Core. The Core never counts for itself. */
export function coreResonance(state: RunState, card: BoardCard): number {
  const core = coreAwake(state, 'resonant');
  return core && Math.abs(state.board.indexOf(core) - state.board.findIndex((c) => c.uid === card.uid)) === 1 && state.board.some((c) => c.uid === card.uid) ? 1 : 0;
}
/** MIRROR: the minion on the Core's other side, for a gain on `card`. */
export function coreMirrorOf(state: RunState, card: BoardCard): BoardCard | undefined {
  return state.phase === 'recruit' ? acrossFrom(state, 'mirror', card) : undefined;
}
function acrossFrom(state: RunState, awakening: string, card: BoardCard): BoardCard | undefined {
  const core = coreAwake(state, awakening);
  if (!core || core === card) return undefined;
  const c = state.board.indexOf(core), at = state.board.indexOf(card);
  return at >= 0 && Math.abs(at - c) === 1 ? state.board[c + (c - at)] : undefined;
}

/** The Core awakens once, at `CORE_AWAKEN_AT` Shards: choose 1 of 3. */
function offerAwakening(state: RunState, core: CoreState): void {
  const nx = state.nexus!;
  if (coreShardCount(core) < CORE_AWAKEN_AT || core.awake.length > 0 || nx.offered > 0) return;
  const rng = makeRng(state.rngCursor);
  const pool = CORE_AWAKENINGS.map((a) => a.id);
  const ids: string[] = [];
  while (ids.length < 3 && pool.length > 0) ids.push(pool.splice(rng.int(pool.length), 1)[0]!);
  state.rngCursor = rng.state();
  nx.offered = 1;
  queueHeroOffer(state, 'core', ids);
}
export function pickAwakening(state: RunState, id: string): boolean {
  const card = coreOf(state);
  if (!card || !CORE_AWAKENING_INDEX[id] || card.core!.awake.length > 0) return false;
  card.core!.awake = [id];
  compileCore(state, card);
  return true;
}

/** DEV: awaken into this one, as often as you like, or (none named) get the choice of 3 again. The Core is filled to six Shards first. */
export function devCoreAwaken(state: RunState, awakening?: string): boolean {
  const card = coreOf(state);
  if (!card || !state.nexus || (awakening !== undefined && !CORE_AWAKENING_INDEX[awakening])) return false;
  const fill = CORE_SHARDS.filter((s) => !s.awake && s.id !== 'shard_surge').map((s) => s.id);
  for (let i = 0; coreShardCount(card.core!) < CORE_AWAKEN_AT; i++) addShard(state, fill[i % fill.length]!);
  card.core!.awake = [];
  if (awakening === undefined) { state.nexus.offered = 0; compileCore(state, card); return true; } // the pass after every action makes the offer
  state.nexus.offered = 1;
  return pickAwakening(state, awakening);
}

/** THE BACKSTOP: never a second Core (a copy made in the Shop is dropped: copies are for a fight only), and one turned into something else turns
 *  back in place. One that was sold or destroyed stays gone. */
function keepCore(state: RunState, before: RunState): void {
  const had = coreOf(before);
  const mine = had && [...state.board, ...state.hand].find((c) => isCore(c) && c.uid === had.uid) || coreOf(state);
  const only = (zone: BoardCard[]): BoardCard[] => zone.some((c) => isCore(c) && c !== mine) ? zone.filter((c) => !isCore(c) || c === mine) : zone;
  if (mine) { state.board = only(state.board); state.hand = only(state.hand); return; }
  const turned = had ? state.board.findIndex((c) => c.uid === had.uid) : -1;
  if (turned >= 0) state.board[turned] = structuredClone(had!);
}
/** No Core, no Shards: the ones in the Shop leave with it, her own spells too, and so does any choice about it that was still waiting. */
function dropShards(state: RunState): void {
  if (state.shop.some((o) => isShardId(o.cardId))) state.shop = state.shop.filter((o) => !isShardId(o.cardId));
  if (CORE_SPELL_IDS.has(state.spell?.cardId ?? '')) state.spell = null;
  delete state.nexus!.owed;
  const hers = (offer: readonly string[] | undefined): boolean => ['core', 'shard'].includes(heroOfferOf(offer?.[0] ?? '')?.kind ?? '');
  if (hers(state.questOffer)) state.questOffer = undefined;
  if (state.heroOffers?.some(hers)) { state.heroOffers = state.heroOffers.filter((o) => !hers(o)); if (state.heroOffers.length === 0) state.heroOffers = undefined; }
}
/** The action boundary: one Core, the Ancient's effects on it, and an Awakening that is due. */
export function syncCore(state: RunState, before: RunState): void {
  if (!state.nexus || state === before) return;
  keepCore(state, before);
  if (state.phase !== 'recruit') return;
  const card = coreOf(state);
  if (!card) { dropShards(state); return; }
  const gift = ancientCoreIs(state, 'war') ? 'DS' : ancientCoreIs(state, 'death') ? 'RB' : undefined;
  if (gift && !state.nexus.kw) { state.nexus.kw = true; if (!card.keywords.includes(gift)) card.keywords = [...card.keywords, gift]; }
  compileCore(state, card);
  offerAwakening(state, card.core!);
}
