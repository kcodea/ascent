import { CARD_INDEX, EPIC_RUNES, GIFT_IDS, RUNES, runeOfferedIn } from '@game/content';
import { canBeGilded, inRunTribes, makeRng, SMART_REFRESH as N, type CardDef, type Rng, type RuneDef, type Tribe } from '@game/core';
import { hasTier7Access, maxTierFor } from './config';
import { poolOf } from './cardPool';
import { addOfferBuff, defIsTribe, hasBattlecry, markGilded, mostCommonTribe } from './recruit';
import { runeStacksOf } from './runeDup';
import { drawOfferId, returnToPool, takeFromPool } from './shop';
import { procRuneId, type RunState, type ShopCard } from './state';

/**
 * ── SMART REFRESHES (Season 1 Epic rune, owner design 2026-12-22): "Your Refreshes are occasionally helpful." ────────
 *
 * 1 in 4 Refreshes you press is helpful, and the 6th is certain (a second copy doubles the odds and halves the wait).
 * A helpful Refresh gets ONE of the outcomes below: only those that help right now, never the same one twice in a row.
 * On top of it, each on its own small chance: a Tier 7 minion, a minion that only runes give, and a Gift in the spell slot.
 *
 * The row is changed IN PLACE after the ordinary draw, so what the Shop already did to it (Apples, Veinstorm, a price cut)
 * stays, and the pool stays honest: the old card goes back, the new one comes out. Kept, held and token offers and the
 * Starform are never touched.
 */
export type HelpfulKind = 'triple' | 'mirror' | 'kin' | 'shelf' | 'shout' | 'blessed';
export type HelpfulBonus = 'stats' | 'ward' | 'rise' | 'gilded' | 'cheap';
export interface HelpfulRefreshState {
  /** Refreshes since the last helpful one. */
  misses: number;
  /** The last outcome, so the next one differs. */
  last?: HelpfulKind;
  /** What the Shop just did. `n` counts them, so the UI plays its magic once for each. */
  shown?: { n: number; kind: HelpfulKind; tribe?: Tribe; bonus?: HelpfulBonus };
  /** The offers the last helpful Refresh changed, as the ordinary draw dealt them (uid kept). Presentation only: the UI
   *  can show the ordinary row for a moment first. Nothing in the engine reads it. */
  was?: ShopCard[];
}

const ID = 's6_rune_smart_refreshes';
const isMinion = (d: CardDef | undefined): d is CardDef => !!d && !d.spell && !d.ruby;
const swappable = (o: ShopCard): boolean => {
  const d = CARD_INDEX[o.cardId];
  return isMinion(d) && !d.token && !o.kept && !o.held && !o.starform;
};

/** Another special Refresh owns this press (the Guiding Candle, an armed Muster, a scripted lesson), so it neither helps nor counts. */
export const helpfulRefreshApplies = (s: RunState): boolean =>
  !!s.questFlags?.runeSmartRefreshes && s.mode !== 'tutorial' && !(s.runeGuidingCandle && s.runeGuidingCandle.left > 0) && !(s.runeMuster && s.board.length > 0);

/** The minions only a rune gives: the tokens in the rewards of the runes this set offers, of a type in this run. */
export function runeRewardMinions(s: Pick<RunState, 'setId' | 'tribes'>): CardDef[] {
  const ids = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') { const d = CARD_INDEX[v]; if (isMinion(d) && d.token && !v.startsWith('duo_')) ids.add(v); }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const r of [...RUNES, ...EPIC_RUNES] as readonly RuneDef[]) if (runeOfferedIn(r, s.setId ?? 'set1')) walk(r.reward);
  return [...ids].map((id) => CARD_INDEX[id]!).filter((d) => inRunTribes(d, s.tribes));
}

/** The minions you hold exactly two plain copies of, so one more makes a triple. */
function pairs(s: RunState): string[] {
  const n = new Map<string, number>();
  for (const c of [...s.board, ...s.hand]) if (!c.golden) n.set(c.cardId, (n.get(c.cardId) ?? 0) + 1);
  return [...n].filter(([id, k]) => k === 2 && isMinion(CARD_INDEX[id]) && !CARD_INDEX[id]!.token && (s.pool[id] ?? 0) > 0).map(([id]) => id);
}

/** An ordinary Refresh: one more miss, and the last helpful row's record is let go. */
const miss = ({ was: _was, ...st }: HelpfulRefreshState): HelpfulRefreshState => ({ ...st, misses: st.misses + 1 });

export function helpfulRefresh(s: RunState): void {
  const k = runeStacksOf(s, ID);
  const st = s.helpfulRefresh ?? { misses: 0 };
  const rng = makeRng(s.rngCursor);
  const done = (next: HelpfulRefreshState): void => { s.rngCursor = rng.state(); s.helpfulRefresh = next; };
  const sure = st.misses + 1 >= Math.ceil(N.sureBy / k);
  if (!(rng.next() < N.chance * k) && !sure) return done(miss(st));
  const slots = s.shop.filter(swappable);
  const drawn = [...s.shop, ...(s.spell ? [s.spell] : [])].map((o) => structuredClone(o));
  if (slots.length === 0) return done(miss(st));

  const stocked = (c: CardDef): boolean => !c.spell && !c.ruby && !c.token && inRunTribes(c, s.tribes) && (s.pool[c.id] ?? 0) > 0;
  const buyable = poolOf(s).buyable.filter(stocked);
  const swap = (o: ShopCard, id: string): void => {
    returnToPool(s, o.cardId);
    takeFromPool(s, id);
    o.cardId = id;
    delete o.cost;
    delete o.minionQuestTribe;
  };
  /** Fill every slot from `pool`, weighted by stock like any Shop draw. A pool that runs dry leaves the rest as drawn. */
  const fill = (pool: readonly CardDef[]): void => {
    for (const o of slots) {
      const id = drawOfferId(rng, pool.filter(stocked), s.pool);
      if (id) swap(o, id);
    }
  };

  const want = pairs(s);
  const tribe = mostCommonTribe(s, rng);
  const kin = tribe && s.board.filter((c) => defIsTribe(CARD_INDEX[c.cardId], tribe, s)).length >= 2 ? buyable.filter((c) => c.tier <= s.tier && defIsTribe(c, tribe, s)) : [];
  const shelf = s.tier + 1 <= (hasTier7Access(s) ? 7 : maxTierFor(s.rift)) ? buyable.filter((c) => c.tier === s.tier + 1) : [];
  const shout = buyable.filter((c) => c.tier <= s.tier && hasBattlecry(c));
  const mirror = s.board.map((c) => c.cardId).filter((id) => isMinion(CARD_INDEX[id]));
  const open: HelpfulKind[] = ['blessed'];
  if (want.length > 0) open.push('triple');
  if (new Set(mirror).size >= 2) open.push('mirror');
  if (kin.length >= slots.length) open.push('kin');
  if (shelf.length > 0) open.push('shelf');
  if (shout.length >= slots.length) open.push('shout');
  const choices = open.filter((x) => x !== st.last);
  const kind = choices.length > 0 ? pickOf(rng, choices) : 'blessed';

  /** The slot nothing may write over (the Triple Finder's copy). */
  let safe: ShopCard | undefined;
  if (kind === 'triple') { safe = slots[0]!; swap(safe, pickOf(rng, want)); safe.contraband = true; }
  else if (kind === 'mirror') {
    const left = [...mirror];
    for (const o of slots) { if (left.length === 0) break; swap(o, left.splice(rng.int(left.length), 1)[0]!); }
  } else if (kind === 'kin') fill(kin);
  else if (kind === 'shelf') fill(shelf);
  else if (kind === 'shout') fill(shout);

  // The extras: each takes a slot of its own from the right, and lands before the Blessed bonus so it is blessed too.
  const spare = slots.filter((o) => o !== safe);
  const extra = (chance: number, pool: () => readonly CardDef[]): void => {
    const hit = rng.next() < chance;
    if (!hit || spare.length === 0) return;
    const P = pool();
    if (P.length === 0) return;
    const o = spare.pop()!;
    swap(o, pickOf(rng, P).id);
    o.contraband = true;
  };
  extra(N.tier7Chance, () => poolOf(s).buyable.filter((c) => c.tier === 7 && stocked(c)));
  extra(N.rewardChance, () => runeRewardMinions(s));
  if (rng.next() < N.giftChance && s.spell) s.spell = { uid: s.spell.uid, cardId: pickOf(rng, GIFT_IDS) };

  let bonus: HelpfulBonus | undefined;
  if (kind === 'blessed') {
    bonus = pickOf(rng, ['stats', 'ward', 'rise', 'gilded', 'cheap'] as const);
    const row = s.shop.filter((o) => isMinion(CARD_INDEX[o.cardId]) && !o.held && !o.starform);
    if (bonus === 'stats') for (const o of row) addOfferBuff(o, 'Smart Refreshes', s.tier, s.tier);
    else if (bonus === 'gilded') { const open = slots.filter((o) => canBeGilded(CARD_INDEX[o.cardId])); if (open.length) markGilded(pickOf(rng, open)); }
    else if (bonus === 'cheap') for (const o of s.spell ? [...row, s.spell] : row) o.quarterCut = (o.quarterCut ?? 0) + 1;
    else {
      const kw = bonus === 'ward' ? 'DS' : 'R';
      for (const o of row) if (!CARD_INDEX[o.cardId]!.keywords.includes(kw) && !o.keywords?.includes(kw)) o.keywords = [...(o.keywords ?? []), kw];
    }
  }
  procRuneId(s, ID);
  const now = new Map([...s.shop, ...(s.spell ? [s.spell] : [])].map((o) => [o.uid, JSON.stringify(o)]));
  const was = drawn.filter((o) => now.get(o.uid) !== JSON.stringify(o));
  done({ misses: 0, last: kind, ...(was.length ? { was } : {}), shown: { n: (st.shown?.n ?? 0) + 1, kind, ...(kind === 'kin' ? { tribe: tribe! } : {}), ...(bonus ? { bonus } : {}) } });
}

const pickOf = <T>(rng: Rng, L: readonly T[]): T => L[rng.int(L.length)]!;
