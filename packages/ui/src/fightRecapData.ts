import { CARD_INDEX } from '@game/content';
import type { CombatResult, Keyword } from '@game/core';
import { ANNOUNCER_HIGH_ODDS, ANNOUNCER_LOW_ODDS } from './announcer';

/**
 * FIGHT RECAP (owner ask 2026-09-24): the pure derivations behind the redesigned post-combat summary. Nothing
 * here computes an outcome. Every number is read off the recorded fight (`CombatResult`: its event log, its
 * carry-backs, its odds) so the recap can never disagree with what the replay showed.
 */

// ── Odds ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface OddsLike { win: number; draw: number; lose: number; avgLossDamage: number; avgWinDamage?: number }

export interface OddsRecap {
  /** "Upset!" for a win the odds gave at most ANNOUNCER_LOW_ODDS; "Heartbreaker" for a loss they gave at least
   *  ANNOUNCER_HIGH_ODDS. The SAME thresholds (and comparisons) the announcer uses for its lines. */
  tag: 'upset' | 'heartbreaker' | null;
  /** Whole-percent Win / Draw / Loss that always sum to 100 (largest remainder), for the bar's labels. The bar
   *  is ALWAYS shown, 100/0 included (owner ask 2026-09-24: "keep the odds bar"). */
  pcts: { win: number; draw: number; lose: number };
  /** The average damage a WIN here deals, rounded, beside the Win odds (owner ask 2026-09-25). Null when no sim
   *  won, or on odds recorded before the probe tracked it. */
  winDmg: number | null;
  /** The average damage a LOSS here costs you, rounded, beside the Loss odds. Null when no sim lost. */
  lossDmg: number | null;
}

/** Round three shares to whole percents that sum to exactly 100 (largest remainder). */
export function wholePercents(win: number, draw: number, lose: number): { win: number; draw: number; lose: number } {
  const raw = [win, draw, lose].map((p) => Math.max(0, p) * 100);
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return { win: 0, draw: 0, lose: 0 };
  const scaled = raw.map((r) => (r / total) * 100);
  const floor = scaled.map(Math.floor);
  let left = 100 - floor.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => [v - floor[i]!, i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (const [, i] of order) { if (left <= 0) break; floor[i]!++; left--; }
  return { win: floor[0]!, draw: floor[1]!, lose: floor[2]! };
}

export function oddsRecap(odds: OddsLike | null | undefined, result: 'win' | 'lose' | 'draw' | null): OddsRecap | null {
  if (!odds) return null;
  const pcts = wholePercents(odds.win, odds.draw, odds.lose);
  const tag = result === 'win' && odds.win <= ANNOUNCER_LOW_ODDS ? 'upset'
    : result === 'lose' && odds.win >= ANNOUNCER_HIGH_ODDS ? 'heartbreaker'
    : null;
  const winDmg = odds.win > 0 && odds.avgWinDamage !== undefined ? Math.round(odds.avgWinDamage) : null;
  const lossDmg = odds.lose > 0 ? Math.round(odds.avgLossDamage) : null;
  return { tag, pcts, winDmg, lossDmg };
}

// ── What you keep ──────────────────────────────────────────────────────────────────────────────────────────

export interface GainItem {
  key: string;
  /** The card whose art the mini card shows, when there is one. */
  cardId?: string;
  /** Otherwise an `Icon` name. */
  icon?: string;
  label: string;
  chip: string;
  /** Lasts for the next Shop only (Gold, free rerolls): drawn in blue, where everything kept for good is gold. */
  next?: true;
}

const sv = (a: number, h: number): string => `+${a}/+${h}`;
const nameOf = (id: string): string => CARD_INDEX[id]?.name ?? id;

/** Player-facing names of the keywords an Engraved minion can keep (`ENGRAVE_KEEPS_KEYWORDS`), the renamed terms. */
const KEPT_KEYWORD_NAME: Partial<Record<Keyword, string>> = {
  T: 'Taunt', DS: 'Ward', RW: 'Resilient Ward', V: 'Execute', W: 'Flurry', R: 'Rise', RB: 'Rebirth', C: 'Cleave',
  IMM: 'Immune', ST: 'Stealth', CR: 'Critical Strike', CH: 'Charge', DY: 'Decoy',
};
/** "+Ward +Taunt": the chip for keywords an Engraved minion kept. A Resilient Ward rides beside its Ward, so the pair
 *  prints once, as the Resilient Ward. */
export function engravedKeywordChip(keywords: readonly Keyword[]): string {
  const shown = keywords.includes('RW') ? keywords.filter((k) => k !== 'DS') : keywords;
  return shown.map((k) => `+${KEPT_KEYWORD_NAME[k] ?? k}`).join(' ');
}

/**
 * The permanent gains a fight left behind, as mini-card items (the same carry-back channels `combatGains`
 * reads, one item each, with kept stats broken out per minion so each gets its own portrait). [] = nothing
 * lasting, in which case the recap hides the section outright.
 */
export function combatGainItems(r: CombatResult | null | undefined, board: readonly { uid: string; cardId: string }[] = [], hand: readonly { uid: string; cardId: string }[] = []): GainItem[] {
  if (!r) return [];
  const out: GainItem[] = [];
  if (r.playerSpellPower && (r.playerSpellPower.attack || r.playerSpellPower.health)) {
    out.push({ key: 'sp', cardId: 'staffofguel', label: 'Your spells', chip: sv(r.playerSpellPower.attack, r.playerSpellPower.health) });
  }
  if (r.playerMaxGoldGain) out.push({ key: 'gold', cardId: 'emberpouch', label: 'Maximum Gold', chip: `+${r.playerMaxGoldGain}` });
  // Everything the fight left on your Shop, your Rubies and your tribes (R-SUMMARY-PANEL-01).
  const both = (key: string, g: { attack: number; health: number } | undefined, label: string, pic: Pick<GainItem, 'cardId' | 'icon'>, next?: true): void => {
    if (g && (g.attack || g.health)) out.push({ key, ...pic, label, chip: sv(g.attack, g.health), ...(next ? { next } : {}) });
  };
  both('shop', r.playerTavernBuyGain, 'Your Shop', { cardId: 'spellcart' });
  both('slot', r.playerRightmostSlotBuff, 'Rightmost in Shop', { cardId: 'spellcart' });
  both('ruby', r.playerRubyBonusGain, 'Your Rubies', { cardId: 'ruby' });
  both('warband', r.playerBoardBuffGain, 'Your warband', { icon: 'sword' });
  both('attachments', r.playerMagneticBuffGain, 'Attachments', { icon: 'magnetic' });
  both('whelps', r.playerHoardGain, 'Your Whelps', { icon: 'flame' });
  // The Undead Attack bonus and the Undead aura are two channels for one thing the player reads as "my Undead".
  const undeadAtk = r.playerUndeadBuyAtkGain ?? 0, aura = r.playerUndeadAuraGain;
  if (aura && (aura.attack || aura.health)) both('undead', { attack: undeadAtk + aura.attack, health: aura.health }, 'Your Undead', { cardId: 'lanternofsouls' });
  else if (undeadAtk) out.push({ key: 'undead', cardId: 'lanternofsouls', label: 'Your Undead', chip: `+${undeadAtk} Attack` });
  if (r.playerImpBuffGain && (r.playerImpBuffGain.attack || r.playerImpBuffGain.health)) {
    out.push({ key: 'imp', cardId: 'impscrap', label: 'Your Imps', chip: sv(r.playerImpBuffGain.attack, r.playerImpBuffGain.health) });
  }
  if (r.playerFodderBuffGain && (r.playerFodderBuffGain.attack || r.playerFodderBuffGain.health)) {
    out.push({ key: 'fodderbuff', icon: 'fodder', label: 'Your Fodder', chip: sv(r.playerFodderBuffGain.attack, r.playerFodderBuffGain.health) });
  }
  (r.playerCardBuffs ?? []).forEach((b, i) => {
    if (b.attack || b.health) out.push({ key: `cb${i}`, cardId: b.cardId, label: `Every ${nameOf(b.cardId)}`, chip: sv(b.attack, b.health) });
  });
  // Kept / engraved combat stats, per minion (merged when one body kept stats more than once).
  // `sourceUid` is the RUN-board card's uid (combat instances carry it back to their card), so the run board
  // resolves it first; combat uids are the fallback for hand-built results.
  const initial = new Map<string, string>([...(r.initial?.player ?? []).map((m) => [m.uid, m.cardId] as const), ...board.map((c) => [c.uid, c.cardId] as const)]);
  for (const e of r.events) {
    if (e.type === 'summon' && e.side === 'player' && !initial.has(e.minion.uid)) initial.set(e.minion.uid, e.minion.cardId);
    else if (e.type === 'tagIn' && e.side === 'player') for (const m of e.minions) if (!initial.has(m.uid)) initial.set(m.uid, m.cardId); // R-DUOS-FX-01
  }
  const kept = new Map<string, { a: number; h: number }>();
  for (const b of r.playerPermaBuffs ?? []) {
    const t = kept.get(b.sourceUid) ?? { a: 0, h: 0 };
    t.a += b.attack; t.h += b.health;
    kept.set(b.sourceUid, t);
  }
  for (const [uid, t] of kept) {
    if (!t.a && !t.h) continue;
    const cardId = initial.get(uid);
    out.push({ key: `pb${uid}`, cardId, icon: cardId ? undefined : 'engrave', label: cardId ? nameOf(cardId) : 'A minion', chip: sv(t.a, t.h) });
  }
  // Engraved keywords (owner 2026-10-21, R-ENGRAVE-03): one item per minion that kept keywords it gained in combat.
  for (const { sourceUid, keywords } of r.playerPermaKeywords ?? []) {
    if (keywords.length === 0) continue;
    const cardId = initial.get(sourceUid);
    out.push({ key: `pk${sourceUid}`, cardId, icon: cardId ? undefined : 'engrave', label: cardId ? nameOf(cardId) : 'A minion', chip: engravedKeywordChip(keywords) });
  }
  // Cards still in your hand that grew (merged per card, like the kept stats above).
  const inHand = new Map(hand.map((c) => [c.uid, c.cardId] as const));
  const grew = new Map<string, { attack: number; health: number }>();
  for (const b of r.playerHandBuffs ?? []) {
    const t = grew.get(b.uid) ?? { attack: 0, health: 0 };
    grew.set(b.uid, { attack: t.attack + b.attack, health: t.health + b.health });
  }
  for (const [uid, t] of grew) {
    const cardId = inHand.get(uid);
    if (cardId) both(`hb${uid}`, t, nameOf(cardId), { cardId });
  }
  if (r.playerFodderGrants) out.push({ key: 'fodder', icon: 'fodder', label: 'Fodder next Shop', chip: `+${r.playerFodderGrants}`, next: true });
  both('nextshop', r.playerNextShopBuff, 'Next Shop only', { cardId: 'spellcart' }, true);
  if (r.playerBonusGold) out.push({ key: 'bonusgold', cardId: 'carnivalcoin', label: 'Gold next Shop', chip: `+${r.playerBonusGold}`, next: true });
  if (r.playerFreeRolls) out.push({ key: 'rolls', cardId: 'refreshtexts', label: r.playerFreeRolls === 1 ? 'Free reroll' : 'Free rerolls', chip: `+${r.playerFreeRolls}`, next: true });
  const rubies = (r.playerRubyGrants ?? 0) + (r.playerRubyMints ?? 0) + (r.playerRubyGrantIds?.length ?? 0);
  if (rubies) out.push({ key: 'rubies', cardId: 'ruby', label: 'To hand', chip: `+${rubies}` });
  if (r.playerSlaughterCopy) out.push({ key: 'copy', cardId: r.playerSlaughterCopy, label: nameOf(r.playerSlaughterCopy), chip: 'To hand' });
  (r.playerHandGrants ?? []).forEach((id, i) => out.push({ key: `hg${i}`, cardId: id, label: nameOf(id), chip: 'To hand' }));
  return out;
}
