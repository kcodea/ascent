import { CARD_INDEX, season1ForkBase } from '@game/content';
import { SEASON1_RUNES, isCardOrFork, isShopPoolSpell, makeRng, SPEAR_WARDEN_ID, type CardDef, type Keyword } from '@game/core';
import { addBuff, captureBuffFx, improveReps, isTribe, onePerTribeTargets, shopArenaFor, type SocRuneReplay } from './recruit';
import { runeStacksOf } from './runeDup';
import { poolOf } from './cardPool';
import { procRuneId, type BoardCard, type RunState } from './state';

/**
 * ── SEASON 1 RUNES (set 6, owner planner board 2026-12-21): the Shop halves ──────────────────────────────────────────
 *
 * Each chokepoint in `recruit.ts` / `reducer.ts` is one call into this file. The combat halves live in `simulate.ts`, the
 * numbers in core/src/season1Runes.ts. Every grant is per copy held. A Shop grant is permanent, like every Shop buff.
 */
const N = SEASON1_RUNES;

/** Does this run hold the shipped `flag` under its SEASON 1 rule (`season1: true` on the reward)? */
export const s1RuneHeld = (state: Pick<RunState, 'season1Runes'>, flag: string): boolean => !!state.season1Runes?.[flag];

/** WARM-UP: the Gold a friendly minion's granted Rally banks for next turn (0 = not held). */
export const warmUpRallyGold = (state: RunState): number =>
  state.questFlags?.runeWarmUp && s1RuneHeld(state, 'runeWarmUp') ? N.warmUpGold * runeStacksOf(state, 'rune_warm_up') : 0;

/** GOLDEN HANDSHAKE: what the NEXT Gild gives, per copy. +3/+2, and every Gild improves it by the same amount. */
export function handshakeGrant(improves: number): { attack: number; health: number } {
  return { attack: N.goldenHandshake.attack * (improves + 1), health: N.goldenHandshake.health * (improves + 1) };
}
export function handshakeOnGild(state: RunState): void {
  const g = handshakeGrant(state.season1HandshakeImproves ?? 0);
  state.season1HandshakeImproves = (state.season1HandshakeImproves ?? 0) + 1;
  const k = runeStacksOf(state, 'rune_golden_handshake');
  procRuneId(state, 'rune_golden_handshake');
  captureBuffFx(state, undefined, 'spell', () => { for (const c of state.board) addBuff(c, 'Golden Handshake', g.attack * k, g.health * k); });
}

/** SECOND WIND: a friendly minion Rose in the Shop, so every minion on your board gets +3/+2. */
export function secondWindOnShopRise(state: RunState): void {
  const k = runeStacksOf(state, 'rune_second_wind');
  procRuneId(state, 'rune_second_wind');
  captureBuffFx(state, undefined, 'spell', () => { for (const c of state.board) addBuff(c, 'Second Wind', N.secondWind.attack * k, N.secondWind.health * k); });
}

/** GRAVE TITHE: a friendly minion Rose in the Shop, so 1 Gold next turn. */
export function graveTitheOnShopRise(state: RunState): void {
  if (!state.questFlags?.runeGraveTithe || !s1RuneHeld(state, 'runeGraveTithe')) return;
  procRuneId(state, 'rune_grave_tithe');
  state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + N.graveTitheGold * runeStacksOf(state, 'rune_grave_tithe');
}

/** TRADE-IN: call after each sale is recorded. The turn's 3rd sale makes the next card bought free (one per copy held). */
export function tradeInOnSale(state: RunState): void {
  if (!state.runeTradeInSells || (state.soldThisTurn?.length ?? 0) !== state.runeTradeInSells) return;
  const k = runeStacksOf(state, 'rune_trade_in');
  procRuneId(state, 'rune_trade_in');
  state.nextCardFree = (state.nextCardFree ?? 0) + k;
  state.tradeInFree = (state.tradeInFree ?? 0) + k;
}

/** GREVLIN INCORPORATED: how many Sells a card with a "every N minions sold" meter needs (Grevlin & Co. only: 2). */
export const minionSoldEvery = (cardId: string, printed: number, grevlinInc: boolean): number =>
  grevlinInc && season1ForkBase(cardId) === 'dm_grevlin' ? Math.min(printed, N.grevlinSells) : printed;

/** GREVLIN INCORPORATED, on the pick: a held Grevlin already past the new threshold sits one Sell short of a bite, so taking
 *  the rune never pays by itself and its meter reads true (Deep Bond's rule). */
export function grevlinIncOnAcquire(state: RunState): void {
  for (const c of [...state.board, ...state.hand]) {
    if (season1ForkBase(c.cardId) === 'dm_grevlin' && (c.soldProgress ?? 0) >= N.grevlinSells) c.soldProgress = N.grevlinSells - 1;
  }
}

/** DISCOVERABILITY: the extra casts a Discovered card arrives with (a Shop spell only, one per copy held). */
export const discoverabilityExtraCasts = (state: RunState, def: CardDef): number =>
  state.questFlags?.runeDiscoverability && isShopPoolSpell(def, poolOf(state).all) ? runeStacksOf(state, 's6_rune_discoverability') : 0;

/** INSATIABILITY: how many MORE friendly minions a Devour Soul feeds. */
export const insatiabilityExtras = (state: RunState): number =>
  state.questFlags?.runeInsatiability ? runeStacksOf(state, 's6_rune_insatiability') : 0;

/** FATED: a Shop spell was cast, so one random friendly minion of each type gets +2/+3. */
export function fatedOnShopSpell(state: RunState): void {
  if (!state.questFlags?.runeFated || state.board.length === 0) return;
  for (let k = 0; k < runeStacksOf(state, 's6_rune_fated'); k++) {
    const rng = makeRng(state.rngCursor);
    const each = onePerTribeTargets(state.board, rng);
    state.rngCursor = rng.state();
    if (each.length === 0) return;
    procRuneId(state, 's6_rune_fated');
    captureBuffFx(state, undefined, 'spell', () => { for (const c of each) addBuff(c, 'Fated', N.fated.attack, N.fated.health); });
  }
}

/** ARMORED HIDE: a friendly Beast took damage in the Shop, so it gets +2/+2. */
export function armoredHideOnShopDamaged(state: RunState, victim: BoardCard): void {
  if (!state.questFlags?.runeArmoredHide || !state.board.includes(victim) || !isTribe(victim, 'beast')) return;
  const k = runeStacksOf(state, 's6_rune_armored_hide');
  procRuneId(state, 's6_rune_armored_hide');
  captureBuffFx(state, undefined, 'spell', () => addBuff(victim, 'Armored Hide', N.armoredHide.attack * k, N.armoredHide.health * k));
}

/** HORNED UP and AGGRESSIVE, the Shop half: a Beast's Shop Rally is its attack there (every "when a friendly Beast attacks"
 *  effect hears it, Bloodmoon included). */
export function beastAttackRunesShop(state: RunState, rallier: BoardCard): void {
  const f = state.questFlags;
  if ((!f?.runeHornedUp && !f?.runeAggressive) || !state.board.includes(rallier) || !isTribe(rallier, 'beast')) return;
  if (f.runeHornedUp) {
    const n = N.hornedUpAttack * runeStacksOf(state, 's6_rune_horned_up');
    procRuneId(state, 's6_rune_horned_up');
    captureBuffFx(state, undefined, 'spell', () => { for (const c of state.board) if (isTribe(c, 'beast')) addBuff(c, 'Horned Up', n, 0); });
  }
  if (f.runeAggressive) {
    const ag = N.aggressive;
    for (let k = 0; k < ag.times * runeStacksOf(state, 's6_rune_aggressive') && state.board.includes(rallier); k++) {
      procRuneId(state, 's6_rune_aggressive');
      const arena = shopArenaFor(state, rallier);
      arena.tick(() => arena.woundAll([rallier], ag.damage, ag.health, () => addBuff(rallier, 'Aggressive', ag.attack, 0)));
    }
  }
}

/** SYMPHONY (the card): "Improves for every Symphony played this game", by the same amount it gives. Raised once per copy
 *  PLAYED from hand (plain or Gilded), after its own Shout, by `step` (x Rune of Mastery): the Conductor rule. */
export function symphonyOnPlayed(state: RunState, played: BoardCard): void {
  const p = CARD_INDEX[played.cardId]?.effects.find((e) => e.do === 'shoutBuffDifferentTypes')?.params as { step?: number; playedTally?: string } | undefined;
  if (!p?.playedTally) return;
  const step = Number(p.step ?? 0) * improveReps(state);
  const cur = state.cardBuffs?.[p.playedTally] ?? { attack: 0, health: 0 };
  state.cardBuffs = { ...(state.cardBuffs ?? {}), [p.playedTally]: { attack: cur.attack + step, health: cur.health + step } };
}

const give = (c: BoardCard, ...kws: Keyword[]): void => { for (const k of kws) if (!c.keywords.includes(k)) c.keywords = [...c.keywords, k]; };

/** The Shop twins of the two Season 1 Start of Combat rules (Combat Prowess / Lasting Cadence replays, `socRuneReplaysOf`);
 *  what they give there is permanent, like every Shop replay. */
export function season1SocReplays(state: RunState): SocRuneReplay[] {
  const out: SocRuneReplay[] = [];
  if (state.questFlags?.runeBastion && s1RuneHeld(state, 'runeBastion')) out.push({ id: 's6_rune_bastion', kind: 'rune', label: 'Bastion', fire: (st) => {
    for (let k = 0; k < runeStacksOf(st, 'rune_bastion'); k++) {
      for (const c of st.board.slice(0, N.bastionTargets)) give(c, ...((c.keywords.includes('DS') ? ['RW'] : ['DS']) as Keyword[]));
    }
  } });
  if (state.questFlags?.runeNightWatch && s1RuneHeld(state, 'runeNightWatch')) out.push({ id: 's6_rune_night_watch', kind: 'rune', label: 'Night Watch', fire: (st) => {
    for (const c of st.board) if (isCardOrFork(c.cardId, SPEAR_WARDEN_ID)) give(c, 'R');
  } });
  return out;
}
