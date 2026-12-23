/**
 * WHO BUFFED A SHOP MINION (R-SHOP-STIR-01). `captureShopStir` wraps one minion trigger, one spell cast or one rune payout, measures what
 * it gave the Shop's offers, and pushes one record on `RunState.shopStirFx`, so the Shop can show the buff leaving the
 * minion (or the pointer, or the rune's badge) that gave it and landing on the minions that got it.
 *
 * READ-ONLY by construction, like `recordSotBeat`: it snapshots and diffs, never draws from the RNG, and nothing in the
 * sim reads the records back.
 */
import { CARD_INDEX } from '@game/content';
import type { RunState, ShopCard, ShopStirFx } from './state';

/** What an offer has gained so far that a source can give: its own ledger, without its Rubies (they have their own gem). */
function ownOf(o: ShopCard): { a: number; h: number } {
  let a = o.atk ?? 0, h = o.hp ?? 0;
  for (const b of o.buffs ?? []) if (b.source === 'Ruby') { a -= b.attack; h -= b.health; }
  return { a, h };
}

/** Does the run-wide Shop bonus show on this offer live (`offerBuyStats`)? The rest carry it baked, or not at all. */
function readsShopWide(o: ShopCard): boolean {
  return !o.held && !o.starform && !CARD_INDEX[o.cardId]?.keywords.includes('FD');
}

function shopWide(s: RunState): { a: number; h: number } {
  return {
    a: (s.tavernBuyBonus?.atk ?? 0) + (s.tavernBuyBonusTurn?.atk ?? 0),
    h: (s.tavernBuyBonus?.hp ?? 0) + (s.tavernBuyBonusTurn?.hp ?? 0),
  };
}

export type ShopStirSource = Omit<ShopStirFx, 'hits' | 'all'>;

/** A RUNE that buffs the Shop's minions itself (Merchant's Chorus, Showcase, Collections): the mist leaves its badge
 *  (owner 2026-12-23). A spell or a minion inside it still owns what it gave. */
export function captureRuneStir(s: RunState, runeId: string, run: () => void): void {
  captureShopStir(s, { kind: 'rune', cardId: runeId, runeId }, run);
}

/** AN ANCIENT that buffs the Shop's minions (Brackus x Death, Drakko x Bonds): the mist leaves the hero power button
 *  (R-RUNE-SHOP-MIST-01). */
export function captureHeroStir(s: RunState, run: () => void): void {
  captureShopStir(s, { kind: 'heroPower', cardId: s.heroId ?? '' }, run);
}

/** Run one source and record what it gave the Shop. What a deeper capture already recorded stays that source's. */
export function captureShopStir(s: RunState, source: ShopStirSource, run: () => void): void {
  if (s.shop.length === 0) { run(); return; }
  const before = new Map(s.shop.map((o) => [o.uid, { cardId: o.cardId, ...ownOf(o) }]));
  const wide = shopWide(s);
  const start = s.shopStirFx?.length ?? 0;
  run();
  const now = shopWide(s), wa = now.a - wide.a, wh = now.h - wide.h;
  const inner = (s.shopStirFx ?? []).slice(start);
  const hits: ShopStirFx['hits'] = [];
  let minions = 0;
  for (const o of s.shop) {
    if (CARD_INDEX[o.cardId]?.spell) continue;
    minions++;
    const was = before.get(o.uid);
    if (!was || was.cardId !== o.cardId) continue; // it just arrived, or became another minion: not a buff
    const own = ownOf(o), live = readsShopWide(o);
    let attack = own.a - was.a + (live ? wa : 0), health = own.h - was.h + (live ? wh : 0);
    for (const r of inner) for (const h of r.hits) if (h.uid === o.uid) { attack -= h.attack; health -= h.health; }
    if (attack < 0 || health < 0 || attack + health === 0) continue; // a swap or a loss is not a gift
    hits.push({ uid: o.uid, attack, health });
  }
  if (hits.length === 0) return;
  (s.shopStirFx ??= []).push({ ...source, all: wa > 0 || wh > 0 || (hits.length > 1 && hits.length === minions), hits });
  s.shopStirFxSeq = (s.shopStirFxSeq ?? 0) + 1;
}
