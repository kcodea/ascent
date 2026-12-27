/**
 * NEXUS AND THE CORE (owner design 2026-12-26). "Start the game with the Core. Each Shop has a 25% chance to hold a Shard
 * for it." Everything about the Core lives on its own card (`BoardCard.core`): the Pulse, its Shards, its Awakenings.
 * `compileCore` turns that record into keywords and `grantedEffects`, so its Echo, Rally and Start of Combat run through
 * the same factories every granted effect does, in both phases, on both sides.
 *
 * There is only ever one: it can't be sold, Gilded, or swapped away. A copy made in a fight is a combat copy.
 */
import { ALE_IDS, makeRng, type CardDef, type CoreState, type EffectDef } from '@game/core';
import { CARD_INDEX, CORE_AWAKENINGS, CORE_AWAKENING_INDEX, CORE_AWAKEN_AT, CORE_SHARDS, CORE_SHARD_INDEX } from '@game/content';
import { addBuff, conjureToHand, consumeShopMinion, gainGold, mintRubies } from './recruit';
import { ancientCoreIs } from './ancients';
import { grantRuneEquipment } from './equipment';
import { CONFIG } from './config';
import { queueHeroOffer } from './heroOffers';
import type { BoardCard, RunState } from './state';

export const CORE_ID = 'nexuscore';
export interface NexusState {
  /** Shops in a row without a Shard. */
  misses: number;
  /** Awakening offers made. */
  offered: number;
  /** Ancient of War's Battle Shard was given. */
  war?: true;
}

export const isCore = (c: Pick<BoardCard, 'cardId'>): boolean => c.cardId === CORE_ID;
/** The Core that acts in the Shop: it has to be on the board. */
export const coreOnBoard = (state: Pick<RunState, 'board'>): BoardCard | undefined => state.board.find((c) => isCore(c) && c.core);
/** The Core wherever it is: Shards go into it in hand too. */
export const coreOf = (state: Pick<RunState, 'board' | 'hand'>): BoardCard | undefined => [...state.board, ...state.hand].find((c) => isCore(c) && c.core);
export const coreShardCount = (core: CoreState): number => Object.values(core.shards).reduce((a, n) => a + n, 0);
export const coreAwake = (state: Pick<RunState, 'board'>, id: string): BoardCard | undefined => { const c = coreOnBoard(state); return c?.core!.awake.includes(id) ? c : undefined; };
const pulseOf = (c: BoardCard): number => c.core!.pulse;

export const newCore = (): CoreState => ({ pulse: 1, ticks: 0, shards: {}, awake: [] });

/** Write the Core's record into its keywords and granted effects. Everything it compiled before is replaced. */
export function compileCore(state: RunState, card: BoardCard): void {
  const core = card.core!;
  const n = (id: string): number => core.shards[`shard_${id}`] ?? 0;
  const p = core.pulse;
  const fx: EffectDef[] = [];
  const add = (on: EffectDef['on'], effect: EffectDef['do'], params: Record<string, number> = {}): void => { fx.push({ on, do: effect, params: { ...params, core: true } }); };
  if (n('ember')) add('onDeath', 'deathrattleBuffAll', { attack: p * n('ember'), health: p * n('ember') });
  if (n('inferno')) add('onDeath', 'deathrattleBuffAll', { attack: 2 * p * n('inferno'), health: 2 * p * n('inferno') });
  if (n('battle')) add('onAttack', 'rallyBuffAdjacent', { attack: p * n('battle'), health: p * n('battle') });
  for (let i = 0; i < n('giant'); i++) add('startOfCombat', 'scGiveStatsToAdjacent');
  if (core.awake.includes('resonant')) add('passive', 'coreResonant');
  if (core.awake.includes('grave')) add('passive', 'coreGrave');
  if (ancientCoreIs(state, 'war')) add('passive', 'coreFollowsAttacks');
  if (ancientCoreIs(state, 'death')) add('onDeath', 'deathrattleGiveSelfAdjacent');
  card.grantedEffects = [...(card.grantedEffects ?? []).filter((e) => !e.params?.core), ...fx];
  const kw = (id: string, k: BoardCard['keywords'][number]): void => { if (n(id) && !card.keywords.includes(k)) card.keywords = [...card.keywords, k]; };
  kw('battle', 'RL'); kw('giant', 'SC'); // Taunt, Ward and Rise are given once, with their Shard (`addShard`), so they can be taken off again
  if (ancientCoreIs(state, 'time')) core.everyTurn = true; else delete core.everyTurn;
  if (ancientCoreIs(state, 'bonds')) core.everyMinion = true; else delete core.everyMinion;
  if (ancientCoreIs(state, 'bonds')) card.allTribes = true;
}

const SHARD_KEYWORD: Readonly<Record<string, BoardCard['keywords'][number]>> = { shard_stone: 'T', shard_ward: 'DS', shard_soul: 'R' };
/** Add `times` copies of a Shard to the Core. */
export function addShard(state: RunState, id: string, times = 1): boolean {
  const card = coreOf(state);
  const def = CORE_SHARD_INDEX[id];
  if (!card || !def) return false;
  const core = card.core!;
  for (let i = 0; i < times; i++) {
    core.shards[id] = (core.shards[id] ?? 0) + 1;
    if (id === 'shard_stone') addBuff(card, def.name, 2, 6);
    else if (id === 'shard_battle') addBuff(card, def.name, 4, 0);
    else if (id === 'shard_ward') addBuff(card, def.name, 4, 4);
    else if (id === 'shard_pulse') core.pulse += 2;
    else if (id === 'shard_surge') core.pulse *= 2;
    const gives = SHARD_KEYWORD[id];
    if (gives && !card.keywords.includes(gives)) card.keywords = [...card.keywords, gives];
    compileCore(state, card);
    if (ancientCoreIs(state, 'time') && state.board.includes(card)) corePulseHit(state, card); // TIME: adding a Shard triggers its End of Turn
  }
  return true;
}
/** A bought Shard: twice with the Twin Awakening. */
export const buyShard = (state: RunState, id: string): boolean => addShard(state, id, coreOf(state)?.core!.awake.includes('twin') ? 2 : 1);

/** FORTUNE's Shardcutter (owner 2026-12-27): Discover a Shard at or below your Shop Tier; it goes into the Core. A second Soul does nothing, so
 *  it is never offered. */
export function discoverShard(state: RunState, times: number): void {
  const core = coreOf(state)?.core;
  if (!core) return;
  for (let i = 0; i < times; i++) {
    const pool = CORE_SHARDS.filter((s) => s.tier <= state.tier && !(s.id === 'shard_soul' && core.shards.shard_soul)).map((s) => s.id);
    const rng = makeRng(state.rngCursor);
    const ids: string[] = [];
    while (ids.length < 3 && pool.length > 0) ids.push(pool.splice(rng.int(pool.length), 1)[0]!);
    state.rngCursor = rng.state();
    queueHeroOffer(state, 'shard', ids);
  }
}

/** The Core's End of Turn grant: Attack to the left, Health to the right. BONDS: every minion on each side. */
function corePulseHit(state: RunState, card: BoardCard): void {
  const at = state.board.indexOf(card);
  const p = pulseOf(card);
  const all = ancientCoreIs(state, 'bonds');
  const left = all ? state.board.slice(0, at) : state.board.slice(Math.max(0, at - 1), at);
  const right = all ? state.board.slice(at + 1) : state.board.slice(at + 1, at + 2);
  for (const c of left) addBuff(c, 'The Core', p, 0);
  for (const c of right) addBuff(c, 'The Core', 0, p);
}
/** `corePulse`, its End of Turn. A repeated End of Turn gives again; the Pulse still improves only once a turn. */
export function corePulse(state: RunState, card: BoardCard, proc: number): void {
  if (!card.core) return;
  corePulseHit(state, card);
  if (proc > 0) return;
  card.core.ticks += 1;
  if (ancientCoreIs(state, 'time') || card.core.ticks % 2 === 0) card.core.pulse += 1;
  compileCore(state, card);
}

const pulseAll = (state: RunState, source: string, core: BoardCard): void => { const p = pulseOf(core); for (const c of state.board) addBuff(c, source, p, p); };

/** COIN: Start of Turn, 1 Gold for each. */
export const coreStartGold = (state: RunState): number => coreOnBoard(state)?.core!.shards.shard_coin ?? 0;
export function coreStartOfTurn(state: RunState): void { const g = coreStartGold(state); if (g > 0) gainGold(state, g); }

/** TAMPERED: a minion played to the Core's left buffs your minions, to its right gets 2 Rubies. */
export function coreOnPlay(state: RunState, played: BoardCard): void {
  const core = coreAwake(state, 'tampered');
  if (!core || core === played) return;
  const at = state.board.indexOf(played);
  if (at < 0) return;
  if (at < state.board.indexOf(core)) pulseAll(state, 'Tampered Core', core); else mintRubies(state, 2);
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
/** FROTHING: every 10 Gold spent (counted Gold, like every spend meter), a random Dwarven Ale. */
export function coreOnGold(state: RunState, amount: number): void {
  const card = coreAwake(state, 'frothing');
  if (!card || amount <= 0) return;
  card.core!.spent = (card.core!.spent ?? 0) + amount;
  while (card.core!.spent! >= 10) {
    card.core!.spent! -= 10;
    conjureToHand(state, ALE_IDS.map((id) => CARD_INDEX[id]).filter((d): d is CardDef => !!d), 1);
  }
}
/** FROTHING: casting an Ale, and SPELLBOUND: each of your first 2 Shop spells each turn, give your minions the Pulse. */
export function coreOnSpell(state: RunState, spell: CardDef, shopSpell: boolean): void {
  const froth = ALE_IDS.includes(spell.id) ? coreAwake(state, 'frothing') : undefined;
  if (froth) pulseAll(state, 'Frothing Core', froth);
  const bound = shopSpell && (state.shopSpellsThisTurn ?? 0) <= 2 ? coreAwake(state, 'spellbound') : undefined;
  if (bound) pulseAll(state, 'Spellbound Core', bound);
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
/** GRAVE: the minion on the Core's other side when `card`, beside it, is destroyed in the Shop (combat has its own). */
export const coreGraveOf = (state: RunState, card: BoardCard): BoardCard | undefined => acrossFrom(state, 'grave', card);
function acrossFrom(state: RunState, awakening: string, card: BoardCard): BoardCard | undefined {
  const core = coreAwake(state, awakening);
  if (!core || core === card) return undefined;
  const c = state.board.indexOf(core), at = state.board.indexOf(card);
  return at >= 0 && Math.abs(at - c) === 1 ? state.board[c + (c - at)] : undefined;
}

/** The Core awakens at `CORE_AWAKEN_AT` Shards: choose 1 of 3. GENESIS: a second one, right after. */
function offerAwakening(state: RunState, core: CoreState): void {
  const nx = state.nexus!;
  const allowed = ancientCoreIs(state, 'genesis') ? 2 : 1;
  if (coreShardCount(core) < CORE_AWAKEN_AT || core.awake.length >= allowed || nx.offered > core.awake.length) return;
  const rng = makeRng(state.rngCursor);
  const pool = CORE_AWAKENINGS.map((a) => a.id).filter((id) => !core.awake.includes(id));
  const ids: string[] = [];
  while (ids.length < 3 && pool.length > 0) ids.push(pool.splice(rng.int(pool.length), 1)[0]!);
  state.rngCursor = rng.state();
  nx.offered += 1;
  queueHeroOffer(state, 'core', ids);
}
export function pickAwakening(state: RunState, id: string): boolean {
  const card = coreOf(state);
  if (!card || !CORE_AWAKENING_INDEX[id] || card.core!.awake.includes(id)) return false;
  card.core!.awake = [...card.core!.awake, id];
  compileCore(state, card);
  return true;
}

/** The action boundary: War's Battle Shard, the Ancient's effects on the Core, and an Awakening that is due. */
/** Shop damage never takes the Core: it is left at 1 Health. */
export function coreSurvives(card: BoardCard): boolean {
  if (!isCore(card)) return false;
  card.health = Math.max(1, card.health);
  return true;
}
/** THE BACKSTOP: whatever an action did to her cards, she has exactly ONE Core after it. Each known remover skips it on
 *  its own; this catches the ones nobody has met yet. A Core turned into something else turns back in place; one that is
 *  gone returns where it stood; a copy made in the Shop is dropped (copies are for a fight only). */
function keepCore(state: RunState, before: RunState): void {
  const had = coreOf(before);
  const mine = had && [...state.board, ...state.hand].find((c) => isCore(c) && c.uid === had.uid) || coreOf(state);
  const only = (zone: BoardCard[]): BoardCard[] => zone.some((c) => isCore(c) && c !== mine) ? zone.filter((c) => !isCore(c) || c === mine) : zone;
  if (mine) { state.board = only(state.board); state.hand = only(state.hand); return; }
  if (!had) return;
  const core = structuredClone(had);
  const turned = state.board.findIndex((c) => c.uid === had.uid);
  const at = before.board.indexOf(had);
  if (turned >= 0) state.board[turned] = core;
  else if (at >= 0 && state.board.length < CONFIG.boardMax) state.board.splice(Math.min(at, state.board.length), 0, core);
  else state.hand.push(core);
}
export function syncCore(state: RunState, before: RunState): void {
  if (!state.nexus || state === before) return;
  keepCore(state, before);
  if (state.phase !== 'recruit') return;
  const card = coreOf(state);
  if (!card) return;
  if (ancientCoreIs(state, 'fortune') && !state.runeEquipment?.some((r) => r.equipmentId === 'shardcutter')) { // held for the run
    (state.runeEquipment ??= []).push({ runeId: 'nexus', equipmentId: 'shardcutter' });
    grantRuneEquipment(state, 'nexus', 'shardcutter');
  }
  if (ancientCoreIs(state, 'war') && !state.nexus.war) { state.nexus.war = true; addShard(state, 'shard_battle'); }
  compileCore(state, card);
  offerAwakening(state, card.core!);
}
