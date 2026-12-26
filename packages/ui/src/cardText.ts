import { minionQuestDefOf, type MinionQuestDef, enchantMul, grimKillBonus, deathTallySummon, playedTallyBonus, eotArmed, aleGrantCount, damageMeterOf, damageMeterReading, handSummonOnDeathCap, improvingGrant, rubyCastGainOf, shopSpellGrowth, warColtGrant, type GrantedEchoSummon, type Keyword, type Tribe } from '@game/core';
import { CARD_INDEX, equipmentOf, season1ForkBase } from '@game/content';
import { boardBuffImproveGrant, minionSoldEvery, chooseOneBranchText, hatcherTier, whisperSpellsToNext, whisperValue, goldSpentEvery, MOUNTAINBOND_ID, BRILL_ID, endOfTurnCadenceCountdown, type TurnCountdown } from '@game/sim';

/** Effect `do` names that summon a fresh Imp (the `impscrap` token) — the gate for the live "(X/Y)" Imp-stat
 *  annotation below. `deathrattleSummon` / `avengeBuffImps` are generic summoners, so they only count when
 *  their `tokenId` is the Imp. */
const IMP_SUMMON_DOS = new Set(['summonImps', 'rallySummonImpBuffImps', 'deathrattleImpsOverflowGrant', 'spellSummonImpsNextCombat']);

/** Runes whose reward SUMMONS Imps in combat (base 1/1 + the run's Imp Aura) — the same "(X/Y)" annotation as
 *  imp-summoning minions, but on the rune's forge text. */
const RUNE_IMP_SUMMONERS = new Set(['rune_brood', 'rune_broodpit', 'rune_finality']);

/** Does this card/rune SUMMON an Imp (not merely mention or buff Imps)? */
export function cardSummonsImp(id: string): boolean {
  if (RUNE_IMP_SUMMONERS.has(id)) return true;
  const def = CARD_INDEX[id];
  if (!def) return false;
  return def.effects.some((e) =>
    IMP_SUMMON_DOS.has(e.do)
    || ((e.do === 'deathrattleSummon' || e.do === 'avengeBuffImps') && (e.params as { tokenId?: string } | undefined)?.tokenId === 'impscrap'));
}

/**
 * Live Imp-stat annotation (owner ask 2026-08-11): any card/rune that SUMMONS an Imp should print the Imp's
 * CURRENT stats — base 1/1 plus the run-wide Imp Aura — updating in real time. This injects "(X/Y)" right after
 * the Imp in the `summon … Imp(s)` phrase (anchored to "summon" so a mention like "give your Imps +1/+1" is left
 * alone), wrapped in `{{…}}` so the Card paints it green AND excludes it from the golden `doubleNums` pass (Imp
 * tokens are never golden — the golden effect scales the COUNT/buffs, not the token's own body).
 *
 * A no-op for non-summoners and when the text has no `summon … Imp` phrase, so it's safe to run over any text.
 */
export function withImpStats(id: string, text: string, impAura?: { attack: number; health: number }, wrap = true): string {
  if (!cardSummonsImp(id)) return text;
  const x = 1 + (impAura?.attack ?? 0);
  const y = 1 + (impAura?.health ?? 0);
  // `wrap` emits the green {{…}} marker (Card renders it); rune text goes through plain `mdBold`, which doesn't
  // process {{…}}, so runes pass wrap=false for a plain "(X/Y)". Anchor to "summon … Imp(s)" within one sentence;
  // only the first match (the summoned body) is annotated.
  const stat = wrap ? `{{(${x}/${y})}}` : `(${x}/${y})`;
  return text.replace(/(\bsummons?\b[^.]*?\b)(Imps?)\b/i, `$1$2 ${stat}`);
}

/** How many of `playedThisTurn` (card ids) belong to any of `tribes` (dual-types count). */
function countPlayed(playedThisTurn: string[] | undefined, tribes: Tribe[]): number {
  return (playedThisTurn ?? []).filter((id) => {
    const d = CARD_INDEX[id];
    return !!d && tribes.some((t) => d.tribe === t || d.tribe2 === t);
  }).length;
}

/**
 * A summon-buff card (Kennelmaster / Bristleback Matron) shows its *current* buff magnitude
 * (the card's base buff + its accrued `summonBonus` from Avenge / triple-combine). The boosted
 * number is wrapped in a `{{…}}` marker so the Card renders it green (a modified value) and
 * leaves it out of the golden `doubleNums` doubling. Returns null when there's nothing to change
 * (no summon buff, or no bonus) so callers fall back to the card's printed text.
 *
 * Shared by the recruit board (`instView`) and combat units (`Unit`) so a Kennelmaster reads the
 * same boosted value in the shop, the warband, and mid-fight (where `summonBonus` can climb).
 */
/**
 * Beardsley under Rune of the Zoo (combat): the flat summon grant scales with the running combat-summon
 * count — the NEXT summon gets base × golden × (summons so far + 1). The live value is the hard rule: the
 * combat card must print what the next trigger will actually grant, not the flat base. `zooSummons` is the
 * player's combat-summon tally at the current beat (null/undefined = no rune / not in combat → printed text).
 */
export function summonFlatZooText(cardId: string, golden: boolean, zooSummons: number | null | undefined): string | null {
  if (zooSummons == null) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onSummonTribeBuffFlat');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number };
  const reps = Math.max(1, zooSummons + 1); // the NEXT summon's ordinal
  const m = Number(p?.attack ?? 6) * (golden ? 2 : 1) * reps;
  const h = Number(p?.health ?? 6) * (golden ? 2 : 1) * reps;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${m}/+${h}}}`);
}

/**
 * Beardsley's escalating summon buff: the per-Beast grant is base + improve × ⌊summonBonus / every⌋ (× golden),
 * where `summonBonus` is Beasts summoned so far with this on board. Injects the current grant into the FIRST
 * +N/+N (leaving the "Improves +N/+N" step as printed) and appends the countdown to the next step. Only for the
 * escalating shape (an `improve` param); returns null otherwise so the flat/zoo helpers handle their cases.
 */
export function summonEscalatingText(cardId: string, golden: boolean, summonBonus: number | null | undefined, zooSummons?: number | null): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onSummonTribeBuffFlat' && (e.params as { improve?: number } | undefined)?.improve);
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; improve?: number; improveHealth?: number; every?: number };
  const seen = Math.max(0, summonBonus ?? 0);
  const base = Number(p?.attack ?? 3);
  const baseHealth = Number(p?.health ?? base); // Beardsley's grant is uneven since 2026-11-06 (+2/+1)
  const improve = Number(p?.improve ?? 3);
  const every = Math.max(1, Number(p?.every ?? 3));
  // Every-1 reads the count raw: an in-place gild halves it (GOLD_SCALED_ACCRUAL_CARDS), so a half-count is legal here.
  const count = every <= 1 ? seen : Math.floor(seen / every);
  // The Health step can differ from the Attack step (Beardsley improves +2/+1 since 2026-11-18).
  const improveHealth = Number(p?.improveHealth ?? improve);
  // Rune of the Zoo (combat only): the NEXT summon's grant is scaled by its ordinal, as the engine does.
  const reps = zooSummons == null ? 1 : Math.max(1, zooSummons + 1);
  const cur = (base + improve * count) * (golden ? 2 : 1) * reps;
  const curHealth = (baseHealth + improveHealth * count) * (golden ? 2 : 1) * reps;
  const toNext = every - (seen % every);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const live = src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${cur}/+${curHealth}}}`);
  // An every-summon improve (Flo Rida / Beardsley, owner 2026-10-07: "...and improve this") steps on EVERY Beast, so
  // a "1 to next step" countdown says nothing; the current value is the whole story.
  return every <= 1 ? live : `${live} {{${toNext} to next step}}`;
}

export function summonBuffText(cardId: string, summonBonus: number, golden = false): string | null {
  if (summonBonus <= 0) return null; // baseline: fall back to printed text (golden's `doubleNums` handles it)
  const def = CARD_INDEX[cardId];
  // `buffOnSummon` (legacy summon-buff) or Kennelmaster's `scBeastAura` (Start of Combat: all Beasts +N this combat) or Trophy
  // Stalker's `rallyTribeAuraGrowing`. All grant `(base + summonBonus) × golden`, so the same live magnitude
  // injects into the printed "+N/+N". Golden must be folded in here: the injected value is wrapped in `{{…}}`,
  // which the Card EXCLUDES from its generic golden `doubleNums` pass — so an un-doubled inject under-showed a
  // golden copy's real grant (owner-caught on golden Trophy Stalker: effect gave +10/+10, text read +5/+5).
  const eff = def?.effects.find((e) => e.do === 'buffOnSummon' || e.do === 'scBeastAura' || e.do === 'rallyTribeAuraGrowing'
    // Paragon (owner 2026-12-14): the same (base + summonBonus) x golden grant, only when the card prints an improve.
    || (e.do === 'onRallyBuffOnePerTribe' && typeof (e.params as { improve?: unknown } | undefined)?.improve === 'number'));
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; stepAttack?: number; stepHealth?: number };
  const base = Number(p?.attack ?? 1);
  // The accrual applies per stat (`scBeastAura`'s stepAttack/stepHealth, default 1 = the symmetric shape).
  const m = (base + summonBonus * Number(p?.stepAttack ?? 1)) * (golden ? 2 : 1);
  // Golden-aware template (same fix as cadenceProgressText, 2026-07-31): a golden card's tail text can differ
  // ("twice as much"), so the injection must start from the golden line, not the plain one.
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  // Attack-only cards (Kennelmaster since 2026-07-21) print "**+N Attack**", not "**+N/+N**" — inject into
  // whichever shape the card actually uses, or the live value silently goes stale.
  if (Number(p?.stepHealth ?? 1) === 0 || Number(p?.health ?? 1) === 0) {
    return src.replace(/\*\*\+\d+ Attack\*\*/, `{{+${m} Attack}}`);
  }
  const h = (Number(p?.health ?? base) + summonBonus * Number(p?.stepHealth ?? 1)) * (golden ? 2 : 1);
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${m}/+${h}}}`);
}

/**
 * Mama Bear (`summonBuffTribeImprove`) hands out a buff that GROWS: the grant is (base + accrued) × golden,
 * and the accrued (`summonBonus`) climbs by base each summon. Surface the *current* grant magnitude (green)
 * in place of the printed "+N/+N" — the first number (the grant) only; the second (the per-summon improve
 * step) stays printed. Golden reads from goldenText and doubles the live grant. Returns null with no accrual
 * (falls back to the printed text), matching `summonBuffText`'s contract.
 */
/**
 * Soul Defiler — its Shop buff CLIMBS every trigger, so the printed "+1/+1" goes stale on the first End of
 * Turn. Prints the magnitude it will actually give next (owner ask 2026-07-29: show the current value, on every
 * card that has one).
 *
 * The accrual rides `summonBonus`, the same field `summonBuffTribeImprove` uses — hence the shared shape here.
 */
export function shopBuffImproveText(cardId: string, summonBonus: number, golden = false): string | null {
  if (summonBonus <= 0) return null; // not yet climbed — the printed base is still accurate
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'buffShopPermanent' && (e.params as { improve?: number } | undefined)?.improve);
  if (!def || !eff) return null;
  const params = eff.params as { attack?: number; alternate?: boolean };
  const base = Number(params?.attack ?? 1);
  const m = (base + summonBonus) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  // Soul Defiler (owner balance 2026-08-18): a SINGLE-stat buff that alternates Attack (even triggers) /
  // Health (odd) each round, printed as "**+N Attack**". Fold in the live magnitude AND the stat it will hit
  // next, so the printed value never goes stale (the hard live-text rule).
  if (params?.alternate) {
    const stat = summonBonus % 2 === 0 ? 'Attack' : 'Health';
    return src.replace(/\*\*\+\d+ (?:Attack|Health)\*\*/, `{{+${m} ${stat}}}`);
  }
  // Replace only the FIRST magnitude — the second is the "improves by" step, which does not change.
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${m}/+${m}}}`);
}

/**
 * Sunscale (Cascades, 2026-11-29) — "After you trigger a Shout, this gains +2/+2. When you play 4 cards, improve
 * this by +2/+2." The gain it takes RIGHT NOW is (base + its improve tally) x golden; the tally rides `summonBonus`
 * (raised by `cardsPlayedImproveSelf`). Replaces only the FIRST magnitude: the second is the improve step, which
 * never changes. The countdown to the next improve is the cards-played counter on the card. Null until it has
 * improved (the printed base is accurate until then).
 */
export function shoutGainImprovingText(cardId: string, golden: boolean, summonBonus: number): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onBattlecryBuffSelfImproving');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number } | undefined;
  const mult = golden ? 2 : 1;
  const a = (Number(p?.attack ?? 1) + summonBonus) * mult;
  const h = (Number(p?.health ?? 1) + summonBonus) * mult;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${a}/+${h}}}`);
}

export function summonImproveText(cardId: string, summonBonus: number, golden: boolean): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'summonBuffTribeImprove');
  if (!def || !eff) return null;
  const base = Number((eff.params as { attack?: number })?.attack ?? 3);
  const m = (base + summonBonus) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${m}/+${m}}}`);
}

/**
 * Beyond the Summit — the "(up to Tier 7)" clause is a PROMISE, and most runs can't keep it. Tier 7 needs the
 * Summit rift or a hero/quest that grants access (`hasTier7Access`), so the printed text says only "one tier
 * higher" and this appends the Tier-7 clause when — and only when — the run actually qualifies
 * (owner 2026-07-28: "the tooltip should say (Up to tier 7) ONLY if the criteria is met").
 */
/**
 * Doubletap Brewer (`grantRandomAle` with `bonusAtTier`, owner 2026-10-10): "End of Turn: Get a Dwarven Ale. Get another
 * if you are Shop Tier 5+." Once the run's Shop Tier meets the condition, the green note says how many Ales the next End
 * of Turn hands over RIGHT NOW (the shared `aleGrantCount`, the same count both phases pay). Below the tier the printed
 * text is exact (one Ale, two gilded), so null.
 */
export function aleTierText(cardId: string, golden: boolean, tier: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'grantRandomAle' && typeof e.params?.bonusAtTier === 'number');
  if (!def || !eff) return null;
  const at = Number(eff.params?.bonusAtTier);
  if (tier < at) return null;
  const n = aleGrantCount(eff.params, tier, golden);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} {{(${n} Ales now)}}`;
}

export function summitTierText(cardId: string, tier7Access: boolean): string | null {
  if (cardId !== 'beyondsummit' || !tier7Access) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  return `${def.text.replace(/\.$/, '')} {{(up to Tier 7)}}`;
}


/**
 * Menagerie Mammoth (`onSummonTribeBuffImproveSelf`) — an Attack-only grant that climbs by `step` every time it
 * pays out, permanently. Same contract as `summonImproveText`, but the printed magnitude is "**+N Attack**"
 * rather than a "+N/+N" pair, so it needs its own replace.
 */
export function attackGrantImproveText(cardId: string, summonBonus: number, golden: boolean, mammothHealth = false): string | null {
  // With the Rune of the Mammoth the text must go live even at ZERO procs — the printed "+3 Attack" is
  // under-selling a grant that is actually +3/+3 (the hard live-text rule).
  if (summonBonus <= 0 && !mammothHealth) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onSummonTribeBuffImproveSelf');
  if (!def || !eff) return null;
  // Attack-only since the 2026-08-02 third pass; `summonBonus` counts PROCS. The Rune of the Mammoth makes
  // the grant 1:1 symmetric, so BOTH printed magnitudes (the grant and the improve step) switch shape.
  const p = eff.params as { attack?: number; stepAttack?: number };
  const g = golden ? 2 : 1;
  const a = (Number(p?.attack ?? 3) + summonBonus * Number(p?.stepAttack ?? 3)) * g;
  const step = Number(p?.stepAttack ?? 3) * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  if (mammothHealth) {
    // "+N Attack" → "+N/+N", grant first then the improve step.
    return src
      .replace(/\*\*\+\d+ Attack\*\*/, `{{+${a}/+${a}}}`)
      .replace(/\*\*\+\d+ Attack\*\*/, `{{+${step}/+${step}}}`);
  }
  return src.replace(/\*\*\+\d+ Attack\*\*/, `{{+${a} Attack}}`);
}

// Runic Archivist / Mariet (`minionSoldGrantSpell`) and Valyou (`minionSoldBuffSelf` with a Gold payout) have
// NO live-text helper on purpose (owner 2026-10-21: "i dont think we use text for this, just integers"). Their only
// moving number is an every-N countdown, and every every-N card in the game shows that as its integer counter under
// the card (`stepProgress`'s minions-SOLD branch, N/4), never as prose in the text: the convention Astral Spellcore
// (2026-09-11, "the counter, never the text") and Festival Keeper ("use the avenge tally ... and not track on the card")
// set. The printed sentence stays the authored one.

/**
 * Leeds (set 3, owner 2026-10-21; `tribePlayedBuffTribeSellImproving` + the `minionSoldTally` meter): "When you play a
 * Dwarf, give your Dwarves +2/+2. Improves when you Sell 4 minions." The grant is base x (1 + floor(sold / every)) x
 * golden, `soldProgress` being the LIFETIME sales tallied on this copy. Surface the CURRENT grant (green) in place of
 * the printed one. The sales owed to the next step are the integer counter under the card (`stepProgress`, N/4), not
 * prose (owner 2026-10-21), so "Improves when you Sell 4 minions" stays authored. Null while the grant is still the
 * printed one (before the first step).
 */
export function sellImproveText(cardId: string, golden: boolean, soldProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'tribePlayedBuffTribeSellImproving');
  if (!def || !eff || soldProgress <= 0) return null;
  const p = eff.params as { attack?: number; health?: number; sellEvery?: number };
  const every = Math.max(1, Number(p?.sellEvery ?? 4));
  const level = 1 + Math.floor(soldProgress / every);
  if (level <= 1) return null; // the printed grant is still the current one
  const g = golden ? 2 : 1;
  const a = Number(p?.attack ?? 2) * level * g, h = Number(p?.health ?? 2) * level * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\+\d+\/\+\d+/, `{{+${a}/+${h}}}`);
}

/**
 * Rosey (set 3 Kobold, owner 2026-10-22): "When you cast a Ruby, this gains +2/+1 permanently. Improves every 3
 * Refreshes." The grant per Ruby is core's `rubyCastGainOf` (the SAME reading the Shop and combat chokepoints pay),
 * from this copy's Refresh meter (`eotTick`). Surface the CURRENT grant (green) in place of the printed one; the
 * Refreshes owed to the next step are the integer counter under the card (`stepProgress`'s refresh branch), not
 * prose. Null while the printed grant is still the current one.
 */
export function rubyCastGainText(cardId: string, golden: boolean, refreshes: number): string | null {
  const def = CARD_INDEX[cardId];
  const gain = rubyCastGainOf(def, golden, refreshes);
  if (!def || !gain || gain.level <= 1) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\+\d+\/\+\d+/, `{{+${gain.attack}/+${gain.health}}}`);
}

/**
 * Hunter (`onGainAttackBuffImproving`) — its board-wide grant GROWS in steps: each Attack gain gives your minions
 * base × (1 + ⌊fires/every⌋) × golden, where `summonBonus` counts how many times it has FIRED (every = 3 for
 * Hunter). Surface the CURRENT grant (green) in place of the first printed "+N/+N"; the "+step/+step every N"
 * improve clause stays. Null until the grant has actually stepped up (printed base is accurate until then).
 */
export function hunterText(cardId: string, summonBonus: number, golden: boolean): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onGainAttackBuffImproving');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; every?: number };
  const base = Number(p?.attack ?? 1);
  const every = Math.max(1, Number(p?.every ?? 1));
  const steps = Math.floor(Math.max(0, summonBonus) / every);
  if (steps <= 0) return null; // not stepped up yet → the printed base grant is accurate
  const m = base * (1 + steps) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (mt) => (done ? mt : ((done = true), `{{+${m}/+${m}}}`)));
}

/**
 * Vaultkeeper (`tribePlayedGainSelfImproving`, owner rework 2026-10-13, run-wide since 2026-10-20): "When you play a
 * Dragon, gain +3/+3. Improves every 4 Dragons or Dwarves played this game." The gain is base x (1 + floor(tally /
 * every)) x golden, where the tally is the RUN's Dragon-or-Dwarf play count (`RunState.tribeUnionPlays`, resolved by
 * `runTallyFor` into the `spiritTally` slot on every surface; a served foe's snapshot stamps it there). Surface the
 * CURRENT gain (green) in place of the printed one; the countdown to the next step is the N/4 step counter
 * (`stepProgress`), never a fraction in the text. Null until the gain has stepped up (the printed base is accurate
 * until then).
 */
export function vaultkeeperText(cardId: string, golden: boolean, spiritTally: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'tribePlayedGainSelfImproving');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; every?: number };
  const level = 1 + Math.floor(Math.max(0, spiritTally) / Math.max(1, Number(p?.every ?? 3)));
  if (level <= 1) return null;
  const g = golden ? 2 : 1;
  const a = Number(p?.attack ?? 1) * level * g, h = Number(p?.health ?? 1) * level * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (mt) => (done ? mt : ((done = true), `{{+${a}/+${h}}}`)));
}

/**
 * An improving Ruby-strength grant (Alchemist Brisbane, owner rework 2026-10-13: "Your Rubies gain +2/+2. Spend 30 Gold
 * to improve this"). The grant is (base + step x improvements earned) x golden, the improvements riding this copy's
 * `summonBonus` (core's `improvingGrant`). Surface the CURRENT grant (green) in place of the printed one; the Gold
 * still owed is the N/30 step counter. Null until an improvement has been earned. Keyed on the printed improve step,
 * so any card that adds one to these factories gets its live number with no edit here.
 */
export function improvingRubyGrantText(cardId: string, golden: boolean, summonBonus: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => typeof (e.params as { improveAttack?: unknown } | undefined)?.improveAttack === 'number'
    || typeof (e.params as { improveHealth?: unknown } | undefined)?.improveHealth === 'number');
  if (!def || !eff || summonBonus <= 0) return null;
  const v = improvingGrant(eff.params ?? {}, summonBonus);
  const g = golden ? 2 : 1;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (mt) => (done ? mt : ((done = true), `{{+${v.attack * g}/+${v.health * g}}}`)));
}
/**
 * A transform card (Spirit Pup) appends its live "N to go" countdown (highlighted green) so the
 * player sees how many spells remain before it transforms. `spellProgress` is the per-instance
 * tally; returns null for non-transform cards so callers fall back to the printed text.
 */
export function transformProgressText(cardId: string, spellProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'spellCastTransform');
  if (!def || !eff) return null;
  const at = Number((eff.params as { at?: number })?.at ?? 10);
  return `${def.text} {{${Math.max(0, at - spellProgress)} to go}}`;
}

/** QUEST (minion keyword): the per-copy state the live text reads. Board / hand cards and combat units both carry it. */
export interface MinionQuestTextState { minionQuestProgress?: number; minionQuestDone?: boolean; minionQuestTribe?: Tribe; minionQuestRolled?: MinionQuestDef }
export const minionQuestPlural = (t: Tribe): string => (t === 'undead' ? 'Undead' : t === 'dwarf' ? 'Dwarves' : `${t.charAt(0).toUpperCase()}${t.slice(1)}s`);
/** The words an `ownType` Quest prints until its copy has rolled a type (then they become that type, "Beasts"). */
export const MINION_QUEST_OWN_TYPE = 'minions of its type';
/** The words of a ROLLED Quest (Pip). One phrase per goal and reward kind its pool holds; a kind with no phrase here
 *  fails `pipQuest.test.ts`. Gilded doubles the reward's numbers, never the goal (the Quest rule). */
export function rolledQuestText(q: MinionQuestDef, golden: boolean): string {
  const n = q.goal.count;
  const g = golden ? 2 : 1;
  const goal = ((): string => {
    switch (q.goal.kind) {
      case 'play': return `play **${n}** ${q.goal.tribe ? minionQuestPlural(q.goal.tribe) : 'minions'}`;
      case 'sell': return `Sell **${n}** minions`;
      case 'goldSpent': return `spend **${n} Gold**`;
      case 'gainCard': return `add **${n} cards** to your hand`;
      default: return '';
    }
  })();
  const r = q.reward;
  const reward = ((): string => {
    switch (r.kind) {
      case 'discover': return golden ? '**Discover 2** minions' : '**Discover** a minion';
      case 'discoverSpell': return golden ? '**Discover 2** spells' : '**Discover** a spell';
      case 'gold': return `gain **${r.amount * g} Gold**`;
      case 'shopBuff': return `give minions in the Shop **+${r.attack * g}/+${r.health * g}**`;
      case 'boardBuffImprove': return `give your minions **+${r.attack * g}/+${r.health * g}**`;
      default: return '';
    }
  })();
  return `**Quest:** ${goal}. **Reward:** ${reward}.`;
}
/**
 * QUEST, THE MINION KEYWORD: a Quest minion's live text on every surface (the post-pass of
 * `liveCardText`, so the shop, board, hand, Discover, end screen and the combat `Unit` all agree).
 *
 * The live count is NOT printed in the text (owner 2026-11-30): the Quest tally badge under the minion shows it. An `ownType`
 * goal's "minions of its type" becomes the type this copy rolled. Once the Quest has PAID, everything from
 * `**Quest:**` on is replaced by "**Quest:** complete." (an evolve needs nothing here: the minion is its new form
 * and prints that form's own text). Returns `text` untouched for a card with no Quest.
 */
export function minionQuestText(cardId: string, text: string, p: MinionQuestTextState, golden = false): string {
  // PIP: the Quest this copy rolled, spelled out, or (paid) the promise of the next one.
  if (p.minionQuestRolled) return p.minionQuestDone ? '**Quest:** complete. A new one starts next turn.' : rolledQuestText(p.minionQuestRolled, golden);
  const q = CARD_INDEX[cardId]?.quest;
  if (!q) return text;
  const at = text.indexOf('**Quest:**');
  if (p.minionQuestDone) return at < 0 ? text : `${text.slice(0, at)}**Quest:** complete.`;
  let out = text;
  if (q.goal.kind === 'play' && q.goal.ownType && p.minionQuestTribe) out = out.replace(MINION_QUEST_OWN_TYPE, minionQuestPlural(p.minionQuestTribe));
  // No x/y counter in the text (owner 2026-11-30: "quest minions dont need to show the x/y in the body since they will have a
  // tracker at the bottom"): the Quest tally badge under the minion carries the live count on every surface.
  return out;
}

/**
 * Tara's ascend countdown: once she accumulates `ascendAt` stat-grants in combat she becomes Taragosa.
 * When `ascendProgress > 0` appends a green "{{N to go}}" so the player can watch the threshold approach.
 * Returns null when there's no progress yet (falls back to printed text) or once the threshold is met
 * (she's ascending this combat settle — no countdown needed).
 */
export function ascendProgressText(cardId: string, ascendProgress: number): string | null {
  if (ascendProgress <= 0) return null;
  const def = CARD_INDEX[cardId];
  if (!def?.ascendAt || !def.ascendInto) return null;
  const remaining = Math.max(0, def.ascendAt - ascendProgress);
  if (remaining <= 0) return null;
  return `${def.text} {{${remaining} to go}}`;
}

/**
 * Frontdrake's cadence ("Every N turns, get a Dragon") appends a live countdown (green), where
 * M = every − (eotTick mod every) and `eotTick` advances once per End of Turn. When M === 1 the cadence
 * lands at THIS turn's End of Turn (eotTick is one shy of a multiple), so it reads "End of this turn."
 * instead of a count. Returns null for non-cadence cards so callers fall back to the printed text.
 */
/**
 * Groveweaver's summon grant GROWS with every spell cast while it's on board (`summonBonus`), but its printed
 * "+2/+4" never moved — so the card advertised its base rate forever (owner report 2026-07-25). Fold the live
 * value in, the same way `summonBuffText` does for the Start-of-Combat auras.
 *
 * Deliberately shaped as its own helper rather than folded into `summonBuffText`: that one injects into an
 * Attack-only or symmetric "+N/+N", while this grant is ASYMMETRIC (+2/+4) and each stat picks up the bonus.
 */
export function asymSummonBuffText(cardId: string, summonBonus: number, golden = false): string | null {
  if (summonBonus <= 0) return null; // at base the printed text is already accurate
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'summonBuffTribeAsym');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; team?: boolean } | undefined;
  const g = golden ? 2 : 1;
  const a = (Number(p?.attack ?? 2) + summonBonus) * g;
  const h = (Number(p?.health ?? 4) + summonBonus) * g;
  const base = golden ? (def.goldenText ?? def.text) : def.text;
  return base.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${a}/+${h}}}`);
}

/**
 * Cards whose BEHAVIOUR a rune changes must say so on the card (owner rule 2026-08-02, following the Rune of
 * the Mammoth pattern): the printed rule is inaccurate the moment the rune is owned. Applied as a POST-pass
 * over whatever live text the chain resolved, so it composes with every value-injecting helper. Green-marked,
 * like every live value.
 */
export interface RuneTextFlags { matriarch?: boolean; brokerage?: boolean; livingTreasure?: boolean; /** Rune of Gambling: Gamble prints "minion AND spell". */ gambling?: boolean; /** Rune of the Vaultkeeper: each Vaultkeeper gain also lands on an adjacent Dragon. */ vaultkeeper?: boolean;
  /** Deep Bond (Set 2 Epic, 2026-11-23): Mountainbond prints its live 5 Gold threshold (`runeRewrittenText`). */ deepBond?: boolean;
  /** High King (owner 2026-11-29): Dwarf King, Brill prints its live 8 Gold threshold (`runeRewrittenText`). */ highKing?: boolean;
  /** Uninvited Guests (Set 2 Epic, 2026-11-23): Party Crasher prints "your Kobolds and Beasts" (`runeRewrittenText`). */ uninvitedGuests?: boolean;
  /** Spellmaiden (Set 2, 2026-11-23): the run's banked Shop spell power, so the card prints what its sale gives NOW.
   *  Rides this channel because every surface (shop, board, hand, combat) already threads it. */ bankedSpellPower?: { attack: number; health: number };
  /** Griff's Nest (Cascades Epic Beast rune): Griff prints "(Twice per combat)" (`handSummonCapText`, R-GRIFF-TEXT-01). */ griffsNest?: boolean;
  /** Set 2 runes, owner 2026-12-10. Walk the Plank: Gangplank prints "3 random friendly Dwarves". Good Boy: Kennelmaster
   *  prints its grant as +N/+N. Earthquaking / Symphony: Earthbreaker / Conductor carry a "Triggers twice" note. */
  walkThePlank?: boolean; goodBoy?: boolean; earthquaking?: boolean; symphony?: boolean;
  /** Season 1 runes (set 6). Insatiability: Devour Soul names how many friends it feeds. Grevlin Incorporated: Grevlin & Co.
   *  prints its 2 Sells. */ insatiability?: number; grevlinInc?: boolean }
export function runeModifiedNote(cardId: string, flags: RuneTextFlags | undefined): string | null {
  if (!flags) return null;
  if (flags.vaultkeeper && cardId === 'd2_herzog') return '{{Also gives its gains to an adjacent Dragon (Vaultkeeper).}}';
  if (flags.matriarch && cardId === 'b2_runebloom') return '{{Triggers twice (Matriarch).}}';
  if (flags.earthquaking && season1ForkBase(cardId) === 'd2_scalechanter') return '{{Triggers twice (Earthquaking).}}';
  if (flags.symphony && cardId === 'n2_conductor') return '{{Triggers twice (Symphony).}}';
  if (flags.brokerage && cardId === 'k_rubybroker') return '{{No per-turn limit (Brokerage).}}';
  if (flags.livingTreasure && cardId === 'gemheart-shard') return '{{Rebirth (Living Treasure).}}';
  // (Facetwright's "gives both effects" note used to live here. It is now the general (Both) rendering below,
  // which every "does both branches" source shares — a card that does both must READ as doing both, not carry
  // a footnote under a "Choose One:" label that is no longer true.)
  return null;
}

/**
 * RUNE REWRITES (Set 2 Epic runes, owner 2026-11-23): a rune that changes a NUMBER or a TARGET in a card's own rule
 * rewrites that part of the printed text in place (green), on both variants, instead of a footnote, so the card says
 * what it does right now (the live-text rule). Applied by `liveCardText`'s post-pass on every surface:
 *  · Deep Bond: Mountainbond's "Every **8 Gold**" reads "Every 5 Gold" (`goldSpentEvery`, the threshold the sim pays on).
 *  · Uninvited Guests: Party Crasher's "your **Kobolds**" reads "your Kobolds and Beasts".
 *  · Spellmaiden: its sale's gain at the run's banked spell power right now.
 */
export function runeRewrittenText(cardId: string, text: string, flags: RuneTextFlags | undefined, golden = false): string {
  if (!flags) return text;
  if (flags.griffsNest) text = handSummonCapText(cardId, text, true); // Griff: a no-op for every other card
  if (cardId === MOUNTAINBOND_ID && flags.deepBond) {
    const printed = Number((CARD_INDEX[cardId]?.effects.find((e) => e.on === 'goldSpent')?.params as { every?: number } | undefined)?.every ?? 8);
    const every = goldSpentEvery(cardId, printed, true);
    return text.replace(/\*\*\d+ Gold\*\* spent/, `{{${every} Gold}} spent`);
  }
  if (season1ForkBase(cardId) === BRILL_ID && flags.highKing) { // a Season 1 fork of Brill too
    const printed = Number((CARD_INDEX[cardId]?.effects.find((e) => e.on === 'goldSpent')?.params as { every?: number } | undefined)?.every ?? 10);
    const every = goldSpentEvery(cardId, printed, false, true);
    return text.replace(/\*\*\d+ Gold\*\* spent/, `{{${every} Gold}} spent`);
  }
  // Insatiability (Season 1): Devour Soul feeds one more friend per copy. Grevlin Incorporated: 3 Sells read 2.
  if (cardId === 'devour' && flags.insatiability) return text.replace('a random other friend', `{{${1 + flags.insatiability} random}} other friends`);
  if (flags.grevlinInc && season1ForkBase(cardId) === 'dm_grevlin') return text.replace(/\*\*Sell (\d+) minions\*\*/, (_m, n: string) => `{{Sell ${minionSoldEvery(cardId, Number(n), true)} minions}}`);
  // Walk the Plank: "a random friendly Dwarf" is 3 of them.
  if (cardId === 'dw_gangplank' && flags.walkThePlank) return text.replace('a **random** friendly **Dwarf', '{{3 random}} friendly **Dwarves');
  // Good Boy: every "+N Attack" Kennelmaster prints (the grant, live or not, and the improve step) is +N/+N. The Season 1
  // fork too: the engine pays it +N/+N under the rune (factories.ts / recruit.ts), so its text must say so.
  if (season1ForkBase(cardId) === 'kennel' && flags.goodBoy) return text.replace(/(?:\*\*|\{\{)\+(\d+) Attack(?:\*\*|\}\})/g, (_m, n: string) => `{{+${n}/+${n}}}`);
  if (cardId === 'k_gemstorm' && flags.uninvitedGuests) return text.replace('your **Kobolds**', 'your {{Kobolds and Beasts}}');
  if (cardId === 'n2_spellmaiden' && flags.bankedSpellPower) {
    const sp = flags.bankedSpellPower;
    const k = golden ? 2 : 1; // the gain: x2 adds the current amount once, x3 (Gilded) twice
    if (sp.attack <= 0 && sp.health <= 0) return text;
    return `${text} {{(Gain +${sp.attack * k}/+${sp.health * k} now.)}}`;
  }
  return text;
}

/** "Once" / "Twice" / "3 times": a per-combat cap in words. */
export function perCombatWord(n: number): string {
  return n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`;
}

/**
 * GRIFF'S CAP, PRINTED (owner 2026-12-04, R-GRIFF-TEXT-01): a hand card that summons itself on a friendly death prints
 * how many times it can do so THIS combat. The number is `handSummonOnDeathCap` from `@game/core`, the very function
 * combat caps on, so "(Once per combat)" becomes "(Twice per combat)" under Griff's Nest and can never drift from what
 * the engine does. A changed count is green, like every live value. Any other card is returned untouched.
 */
export function handSummonCapText(cardId: string, text: string, griffsNest: boolean): string {
  const eff = CARD_INDEX[cardId]?.effects.find((e) => e.do === 'handSummonOnTribeDeath');
  if (!eff) return text;
  const cap = handSummonOnDeathCap(eff.params, griffsNest);
  if (cap === handSummonOnDeathCap(eff.params, false)) return text;
  return text.replace(/\((?:Once|Twice|\d+ times) per combat\)/, `({{${perCombatWord(cap)} per combat}})`);
}

/**
 * (BOTH) — the printed text for a Choose One whose branches are ALL enabled (see `chooseBothActive` in
 * `@game/sim`, the single predicate every consumer reads). The leading "Choose One:" label is replaced by a
 * coloured **(Both)** and BOTH option texts print after it, so the card says exactly what it will do rather
 * than offering a choice it will not ask for (owner ruling 2026-08-28).
 *
 * Golden-aware, like every other live-text helper: a golden instance reads each option's `goldenText`, which
 * is where the doubled magnitude lives. Returns null for a card with no Choose One.
 *
 * Spell-power-aware too (review finding 2026-09-22, bug 23c340fb): a SPELL Choose One under (Both) — a Crest
 * of the Climb in hand off a forked Crown / Prismpick charge, an armed Dealer, or the Facetwright rune — casts
 * BOTH branches through the folding factories, so each branch prints through the same `chooseOneBranchText`
 * the Choose One window uses (`{{+4/+1}}` / `{{+5 Health}}` under +0/+1 power), never the authored base. A
 * minion Choose One (a Battlecry, never a cast) is returned untouched by that helper, so its text is unchanged.
 */
export function chooseBothText(cardId: string, golden: boolean, bonusA = 0, bonusH = 0): string | null {
  const opts = CARD_INDEX[cardId]?.chooseOne;
  if (!opts?.length) return null;
  // `<<…>>` is the TRIBE-coloured marker (owner 2026-08-28) — not `{{…}}`, whose green means "a modified
  // value of this card's own rule". A Kobold's (Both) reads in the Kobold orange, a Beast's in Beast green.
  return `<<(Both)>> ${opts.map((_o, i) => chooseOneBranchText(cardId, i, golden, bonusA, bonusH)).join(' ')}`;
}

export function cadenceProgressText(cardId: string, eotTick: number, golden = false): string | null {
  const def = CARD_INDEX[cardId];
  // Any "every N turns" End-of-Turn effect: Frontdrake's Dragon conjure, Money Maker's card grant, or
  // Bellringer Voss's neighbour copy.
  const eff = def?.effects.find((e) => e.on === 'endOfTurn' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (!def || !eff) return null;
  const every = Math.max(1, Number((eff.params as { every?: number })?.every ?? 3));
  // BELLRINGER VOSS (R-VOSS-ARMED-01): the live state is ARMED or not, read off core's `eotArmed` (the rule his End of
  // Turn resolves on, in every phase).
  // ...and, since the owner's follow-up ruling, every End of Turn cadence minion (Frontdrake, Money Maker, Stonehorn).
  if (eff.do === 'endOfTurnCopyNeighbour' || eff.do === 'endOfTurnGrantTribe' || eff.do === 'endOfTurnGrantSpellChoice' || eff.do === 'endOfTurnCopyLeftmostHandCard') {
    const base = golden ? (def.goldenText ?? def.text) : def.text;
    return `${base} {{${eotArmed(eotTick, every) ? 'Armed now.' : 'Not armed now.'}}}`;
  }
  const toNext = every - (eotTick % every);
  const note = toNext === 1 ? 'End of this turn.' : `Next in ${toNext} turns.`;
  // Golden-aware: a gilded Bellringer copies ADJACENT minions, not just the left one — reading `def.text`
  // here erased that difference on every surface (owner report 2026-07-31).
  const base = golden ? (def.goldenText ?? def.text) : def.text;
  return `${base} {{${note}}}`;
}

/**
 * Spirit Worgen's on-play per-Beast/Dragon gain (+base/+base each time you play a Beast or Dragon) is improved
 * by another full `base` for every spell cast this turn — so the current per-play value is base × (1 + spells).
 * Fold that live "+X/+X" (green) into the first printed grant once a spell's been cast this turn; null otherwise
 * (the printed text is already accurate). Golden-aware: reads the golden text + doubled base for a golden copy.
 */
export function summonScalingText(cardId: string, spellsThisTurn: number, golden: boolean): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'summonBuffSelfTribe');
  if (!def || !eff) return null;
  if (spellsThisTurn <= 0) return null; // nothing live → printed text is accurate
  const base = Number((eff.params as { attack?: number })?.attack ?? 3) * (golden ? 2 : 1);
  const per = base * (1 + spellsThisTurn);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(`+${base}/+${base}`, `{{+${per}/+${per}}}`); // first "+base/+base" = the per-play grant
}

/**
 * CINDERCHEF (`rallyBuffSelf` with `perShopSpell`, owner 2026-11-15): "Rally: gain +1/+1 for each Shop spell cast this turn".
 * The "for each" LUMP form (R-REPEAT-01), so the printed rate stays and the ONE grant its next Rally lands right now is
 * appended green, Humphry's house style: `(+N/+N)` with N = rate × Shop spells this turn (golden doubles the rate).
 * Printed at zero too ("(+0/+0)"): the card does nothing until a Shop spell is cast, and the text says so. In combat
 * the count is live (the fight's Shop casts included). Null for every other card.
 */
export function shopSpellRallyText(cardId: string, golden: boolean, shopSpellsThisTurn: number): string | null {
  const def = CARD_INDEX[cardId];
  // The REPEAT form (planner balance 2026-12-01, R-REPEAT-01): "Rally: gain +1/+1. Repeat for each Shop spell cast this
  // turn." The printed step stays; how many times the next Rally lands is folded into the Repeat sentence, `(×N)` with
  // N = 1 + Shop spells this turn, once a spell has been cast (before that the printed text is the whole truth).
  const rep = def?.effects.find((e) => e.do === 'rallyBuffSelf' && (e.params as { repeatPerShopSpell?: unknown } | undefined)?.repeatPerShopSpell === true);
  if (def && rep) {
    if (shopSpellsThisTurn <= 0) return null;
    const src = golden ? (def.goldenText ?? def.text) : def.text;
    const live = `{{(×${1 + shopSpellsThisTurn})}}`;
    const m = /(Repeat for each [^.]*?)(\.)/.exec(src);
    return m ? src.replace(m[0], `${m[1]} ${live}${m[2]}`) : `${src} ${live}`;
  }
  const eff = def?.effects.find((e) => e.do === 'rallyBuffSelf' && (e.params as { perShopSpell?: unknown } | undefined)?.perShopSpell === true);
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number } | undefined;
  const g = golden ? 2 : 1;
  const n = Math.max(0, shopSpellsThisTurn);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} {{(+${Number(p?.attack ?? 1) * g * n}/+${Number(p?.health ?? 1) * g * n})}}`;
}

/**
 * Rocket Power (`battlecryBuffThisShopPerSpellsThisTurn`, set 3 Celestials; was Shooting Star) — "give this shop
 * +3/+3. Repeat for every Shop spell you cast this turn": the REPEAT form (R-REPEAT-01, owner 2026-09-22), so the
 * live text keeps the per-tick rate as printed and appends how many times it lands right now, `(×N)` with
 * N = 1 + spells cast this turn — Mother Moss's and Kringle's house style — once a spell has been cast; null
 * before (the printed base is the whole truth). It used to green the summed total in place of the rate, which
 * under the "Repeat" sentence read as the per-tick grant. Reads `spellsThisTurn`, the tally the factory loops on.
 */
export function shootingStarText(cardId: string, spellsThisTurn: number, golden: boolean): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'battlecryBuffThisShopPerSpellsThisTurn');
  if (!def || !eff) return null;
  if (spellsThisTurn <= 0) return null; // the printed base IS the current value
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  // Fold the count into the "Repeat …" sentence (before its full stop); a text without that sentence gets it appended.
  const live = `{{(×${1 + spellsThisTurn})}}`;
  const m = /(Repeat for every [^.]*?)(\.)(?!.*Repeat for every)/.exec(src);
  return m ? src.replace(m[0], `${m[1]} ${live}${m[2]}`) : `${src} ${live}`;
}

/**
 * Pack Leader (`scTribeBuffPerPlayed`) — Start of Combat buff that scales +perPlayed for each Beast you PLAYED
 * this turn. Surface the current grant (green) — (base + perPlayed × played) × golden — in place of the first
 * printed "+A/+B" (the grant), leaving the "+step/+step" improve rate. Null before any qualifying play.
 */
export function scTribeBuffPerPlayedText(cardId: string, golden: boolean, playedThisTurn: string[] | number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'scTribeBuffPerPlayed');
  if (!def || !eff) return null;
  const tribe = String((eff.params as { tribe?: string })?.tribe ?? 'beast') as Tribe;
  // Player: count the qualifying plays from the card-id array. Enemy (served board): the count is pre-computed
  // in its snapshot (`beastsPlayed`) — the card ids aren't carried — so a number passes straight through.
  const played = typeof playedThisTurn === 'number' ? playedThisTurn : countPlayed(playedThisTurn, [tribe]);
  if (played <= 0) return null;
  const base = Number((eff.params as { attack?: number })?.attack ?? 2);
  const per = Number((eff.params as { perPlayed?: number })?.perPlayed ?? 2);
  const x = (base + per * played) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (m) => (done ? m : ((done = true), `{{+${x}/+${x}}}`)));
}

/**
 * SHREDDER (`endOfTurnBuffEndsPerUnusedEquipment`, set 3 Neutrals 2026-09-18) — "+4/+4 for every Equipment unused
 * this turn" folded into the total it will ACTUALLY grant right now: the per-Equipment rate × the held Equipment
 * whose charge is still unspent (`unusedEquipmentCount`). The count is what changes as the player presses the slot,
 * so it is always shown; the rate stays in the parenthetical so the card still explains itself.
 */
/**
 * Gilligan (owner 2026-12-15): a Quest whose Reward improves each time it pays this run. Prints the grant the NEXT
 * payout gives: (base + improve x payouts so far) x Gilded, the same formula the payout uses (`boardBuffImproveGrant`).
 * Null until it has improved, so a fresh card keeps its printed text.
 */
export function questBuffImproveText(cardId: string, golden: boolean, steps: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const reward = def?.quest?.reward;
  if (!def || reward?.kind !== 'boardBuffImprove' || !steps) return null;
  const g = boardBuffImproveGrant(reward, steps, golden ? 2 : 1);
  const printed = (golden ? def.goldenText : undefined) ?? def.text;
  return printed.replace(/\*\*\+\d+\/\+\d+\*\*/, `**{{+${g.attack}/+${g.health}}}**`);
}

export function shredderText(cardId: string, golden: boolean, unusedEquipment: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'endOfTurnBuffEndsPerUnusedEquipment');
  if (!def || !eff) return null;
  const n = unusedEquipment ?? 0;
  const mult = golden ? 2 : 1;
  const a = Number((eff.params as { attack?: number })?.attack ?? 4) * mult;
  const h = Number((eff.params as { health?: number })?.health ?? 4) * mult;
  // `scope: 'all'` (owner Set 3 batch 2026-10-13): the whole board, not the two ends.
  const who = (eff.params as { scope?: string })?.scope === 'all' ? 'your minions' : 'your left-most and right-most minions';
  return `**End of Turn:** give ${who} **{{+${a * n}/+${h * n}}}** (+${a}/+${h} for each Equipment unused this turn: **${n}**).`;
}

/**
 * SCROLLZ (owner 2026-11-10) — "The first Shop spell you buy each turn costs 1 less." The discount is counted for the
 * TURN (`shopSpellsBoughtThisTurn`), so the card says whether this turn's is still there: "Ready this turn." until a
 * Shop spell is bought, then "Used this turn." (the wording Emissary's free first spell prints on the hero power).
 * Every recruit surface passes the count (a held or offered copy would arrive with the turn's discount already
 * spent). Combat passes none (no Shop there, and the next turn starts ready), so the printed text stands.
 */
export function firstShopSpellDiscountText(cardId: string, golden: boolean, shopSpellsBought: number | undefined): string | null {
  if (cardId !== 'd3_scrolldrake' || shopSpellsBought === undefined) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const base = golden ? def.goldenText ?? def.text : def.text;
  return `${base} ${shopSpellsBought === 0 ? 'Ready this turn.' : 'Used this turn.'}`;
}

/**
 * GOLDEN MONKEY (`onSellDiscover` with `tierOffset`, owner Set 3 batch 2026-10-13): "Discover a minion from the Tier
 * above yours (up to Tier 6)" — the tier it will ACTUALLY offer depends on the live Shop tier, so the printed text
 * names it: the current Shop tier + the offset, capped at the card's `maxTier` (default 7; the same cap the factory
 * applies).
 */
export function sellDiscoverTierText(cardId: string, golden: boolean, tier: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.on === 'onSell' && e.do === 'onSellDiscover' && typeof e.params?.tierOffset === 'number');
  if (!def || !eff || tier === undefined) return null;
  const at = Math.min(typeof eff.params?.maxTier === 'number' ? eff.params.maxTier : 7, tier + Number(eff.params?.tierOffset));
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/ \(up to Tier \d\)/, '').replace(/\.$/, ` {{(Tier ${at})}}.`);
}

/**
 * Bicycle Bob (`overflowBuffRandomTribePerPlayed`) — an overflow gives a random other <tribe> minion +A/+H, and the
 * grant improves by the base for every <tribe> minion PLAYED this turn: (base × (1 + played)) × golden. Print the
 * CURRENT grant (green) in place of the printed "+A/+H" (the hard live-value rule, both chains). `playedOf` answers
 * the count for the card's tribe — the player counts its `playedThisTurn` ids through the shared tribe predicate,
 * a served foe reads its snapshot's per-tribe map. Null before any qualifying play (the printed base is exact).
 */
export function overflowPerPlayedText(cardId: string, golden: boolean, playedOf: (tribe: Tribe) => number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'overflowBuffRandomTribePerPlayed');
  if (!def || !eff) return null;
  const p = eff.params as { tribe?: string; attack?: number; health?: number } | undefined;
  const tribe = String(p?.tribe ?? 'undead') as Tribe;
  const played = playedOf(tribe);
  if (played <= 0) return null;
  const g = golden ? 2 : 1;
  const a = Number(p?.attack ?? 1) * (1 + played) * g;
  const h = Number(p?.health ?? 1) * (1 + played) * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (m) => (done ? m : ((done = true), `{{+${a}/+${h}}}`)));
}

/**
 * DRUNKEN OAF (`scBuffRandomTribePerAle`) — Start of Combat gives a Dwarf +A/+H, repeated once more for every
 * Dwarven Ale cast this turn, so the reps are `1 + ales`. Spell out what it will ACTUALLY do right now: the rep
 * count and the total stats it's about to hand out, alongside the unchanged per-rep rate. Returns null on a dry
 * turn (0 Ales → one rep → the printed text is already exact), matching every sibling helper's contract.
 */
export function drunkenOafText(cardId: string, golden: boolean, alesThisTurn: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'scBuffRandomTribePerAle');
  if (!def || !eff) return null;
  const ales = alesThisTurn ?? 0;
  if (ales <= 0) return null; // no Ales yet → the printed "give a Dwarf +2/+2. Repeat for…" stands
  const mult = golden ? 2 : 1;
  const a = Number((eff.params as { attack?: number })?.attack ?? 2) * mult;
  const h = Number((eff.params as { health?: number })?.health ?? 2) * mult;
  const reps = 1 + ales;
  const tribe = String((eff.params as { tribe?: string })?.tribe ?? 'dwarf');
  const label = tribe.charAt(0).toUpperCase() + tribe.slice(1);
  // Each rep re-rolls its target, so the honest headline is "N times", not one fat number on one body.
  return `**Start of Combat:** give a **${label}** **+${a}/+${h}**, {{${reps} times}} (**${ales}** Ale${ales === 1 ? '' : 's'} cast this turn).`;
}

/**
 * Pack Leader (`scTribeBuffImproving`, step 0) — Start of Combat spends its permanent per-instance tally
 * (`summonBonus`, accrued +step per Beast played WHILE on board) as a +X/+X Beast buff, where X = tally ×
 * golden. Surface the CURRENT total grant (green) alongside the per-Beast rate. Returns null before any Beast
 * has been witnessed (the printed "+step/+step per Beast" text is accurate), matching the sibling contracts.
 */
export function packLeaderText(cardId: string, summonBonus: number, golden: boolean): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'scTribeBuffImproving');
  const countEff = def?.effects.find((e) => e.do === 'countTribeSummon');
  if (!def || !eff || !countEff) return null;
  const step = Number((countEff.params as { step?: number })?.step ?? 3);
  const mult = golden ? 2 : 1;
  const x = summonBonus * mult; // total grant right now (tally already holds `step` per Beast)
  const per = step * mult; // per-Beast rate, golden-aware
  return `**Start of Combat:** Give your **Beasts** {{+${x}/+${x}}}, **+${per}/+${per}** per **Beast** played while on the board.`;
}

/**
 * Chef Raag's Echo buffs your whole board by your run-wide **Imp Aura**, FLOORED at +1/+1 (so a fresh Raag with
 * no Imp buffs still pays a baseline) and doubled when golden. Surface the CURRENT grant (green) in place of the
 * first printed "+N/+N"; the "Improve your Imps by +2/+2" clause that follows is left alone. Mirrors the
 * `deathrattleBuffAllByImpAura` factory exactly — keep the two in step. Returns null for other cards, or when the
 * live value already equals the printed base (no aura yet), so the printed text stands.
 */
export function chefRaagText(cardId: string, golden: boolean, impAura?: { attack: number; health: number }): string | null {
  const def = CARD_INDEX[cardId];
  if (!def?.effects.some((e) => e.do === 'deathrattleBuffAllByImpAura')) return null;
  const mult = golden ? 2 : 1;
  const a = Math.max(1, impAura?.attack ?? 0) * mult;
  const h = Math.max(1, impAura?.health ?? 0) * mult;
  if (a === mult && h === mult) return null; // still the floor → the printed +1/+1 (golden +2/+2) is accurate
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/g, (m) => (done ? m : ((done = true), `{{+${a}/+${h}}}`)));
}

/**
 * Runescale Drake's Start-of-Combat Dragon buff is a PER-SPELL rate applied to every spell cast this turn. The
 * rate = base + `step` for every `every` (4) spells cast while THIS instance has been on the board (per-instance
 * `spellProgress`). Surface the CURRENT per-spell rate (green) — (base + step·⌊progress/every⌋) × golden — by
 * replacing ONLY the first "+A/+B" group (the per-spell rate), leaving the "+1/+1 every 4" improve clause. Returns
 * null until the rate has actually improved (before then the printed base rate is already accurate).
 */
export function runescaleText(cardId: string, golden: boolean, spellProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'scTribeBuffPerSpellImproving');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; step?: number; every?: number };
  const base = Number(p?.attack ?? 2);
  const step = Number(p?.step ?? 1);
  const every = Math.max(1, Number(p?.every ?? 4));
  const mult = golden ? 2 : 1;
  const rate = (base + step * Math.floor(Math.max(0, spellProgress) / every)) * mult;
  if (rate === base * mult) return null; // no improvement yet → printed base rate is accurate
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (m) => (done ? m : ((done = true), `{{+${rate}/+${rate}}}`)));
}

/**
 * PETAH (owner 2026-12-10, R-PETAH-IMPROVE-01): its spell-cast grant grows by `stepAttack`/`stepHealth` for every
 * `improveEvery` Shop spells cast while THIS instance was on the board (`spellProgress`). Print the grant it gives
 * right now (green) in place of the first "+A/+B"; the improve clause's own "+A/+B" stays. Null until it has improved.
 * The countdown to the next step is the step counter under the card (`stepProgress`).
 */
export function spellImproveGrantText(cardId: string, golden: boolean, spellProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onSpellCastBuffRandomTribe' && typeof (e.params as { improveEvery?: number } | undefined)?.improveEvery === 'number');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; improveEvery?: number; stepAttack?: number; stepHealth?: number };
  const steps = Math.floor(Math.max(0, spellProgress) / Math.max(1, Number(p.improveEvery ?? 3)));
  if (steps <= 0) return null; // not improved yet: the printed grant is accurate
  const mult = golden ? 2 : 1;
  const a = (Number(p.attack ?? 0) + steps * Number(p.stepAttack ?? 0)) * mult;
  const h = (Number(p.health ?? 0) + steps * Number(p.stepHealth ?? 0)) * mult;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (m) => (done ? m : ((done = true), `{{+${a}/+${h}}}`)));
}

/**
 * Vineweaver Drake casts an escalating spell (Growth) each End of Turn — the Nth End of Turn fires N casts
 * (golden doubles). Surface BOTH live values green: how much each cast grants right now (the spell's base
 * grant + current spell power) and how many casts land at the NEXT End of Turn ((eotTick+1)×, golden ×2), so
 * the payoff is legible before it fires. Returns null for non-matching cards (falls back to printed text).
 */
export function escalatingCastText(
  cardId: string, golden: boolean, eotTick: number, spellBonus: number, spellBonusH: number,
): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'endOfTurnCastSpellEscalating');
  if (!def || !eff) return null;
  const spell = CARD_INDEX[String((eff.params as { spellId?: string })?.spellId ?? '')];
  const buff = spell?.effects.find((e) => e.do === 'spellBuffAll')?.params as { attack?: number; health?: number } | undefined;
  if (!spell || !buff) return null;
  const atk = (buff.attack ?? 0) + spellBonus;
  const hp = (buff.health ?? 0) + spellBonusH;
  const casts = Math.max(1, eotTick + 1) * (golden ? 2 : 1); // the NEXT End of Turn's cast count
  const times = casts === 1 ? '' : ` {{${casts}×}}`;
  return `**End of Turn:** Cast **${spell.name}** {{+${atk}/+${hp}}}${times}. Repeats +1 each End of Turn.`;
}

/**
 * Cling Drone grows +1/+1 every time a Cling is magnetized (the run-wide `cling` enchant). Surface its
 * *current* accumulated bonus (green) so the player can see it climbing — the printed rule alone doesn't
 * show how big your Clings have become. Returns null with no accumulated buff (falls back to printed text).
 */
export function clingProgressText(cardId: string, enchant: { attack: number; health: number } | undefined): string | null {
  if (cardId !== 'cling' || !enchant || (enchant.attack <= 0 && enchant.health <= 0)) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  return `${def.text} {{Now +${enchant.attack}/+${enchant.health}.}}`;
}

/**
 * Archmagus Guel scales PER-INSTANCE with spells cast while HE is on the board (`spellProgress`, the
 * Spirit Pup counter — owner ruling 2026-07-05: no improvement unless he's on board, so a fresh shop /
 * hand copy reads at base): the grant is +X/+X where X = base + floor(spellProgress / 4) (×2 golden),
 * stepping up every 4 on-board spells. Show the live current grant AND the countdown to the next step —
 * both green ({{…}}) — plus the per-step size (golden-aware). Null for non-Guel cards (printed text).
 */
/**
 * High King Mykel — a COUNTDOWN, because the card is a threshold and a bare "when you cast 8" tells you nothing
 * about where you are (owner ask 2026-07-29). `spellProgress` is the per-instance meter the factory advances.
 */
/**
 * ANCIENT WANDERER — "Has +1/+1 for every 3 Gold you have spent this run".
 *
 * The hardest case of the live-text rule in this batch, because the number IS the card: a Wanderer's printed
 * "+1/+1" is a RATE, and what the player needs to read is the stat block it is actually carrying right now.
 * So the printed magnitude is replaced with the live total (green) and the rate moves into a parenthetical,
 * followed by the countdown to the next step — the same shape `perGoldSpentText` uses for Baby Gastrid.
 *
 * `goldSpentRun` is the RUN total (`RunState.goldSpent`), NOT the per-turn `goldSpent` every other helper here
 * reads: the card says "this run". At 0 spent there is nothing live to fold, so the printed text stands.
 */
export function ancientWandererText(cardId: string, goldSpentRun: number, golden = false): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'goldSpentScaleSelf');
  if (!def || !eff) return null;
  const p = eff.params as { per?: number; attack?: number; health?: number } | undefined;
  const per = Math.max(1, Number(p?.per ?? 3));
  const g = Math.max(0, goldSpentRun);
  const mul = golden ? 2 : 1;
  const a = Math.floor(g / per) * Number(p?.attack ?? 1) * mul;
  const h = Math.floor(g / per) * Number(p?.health ?? 1) * mul;
  if (a === 0 && h === 0) return null; // nothing spent yet — the printed rate is already the whole truth
  const toNext = per - (g % per);
  // Plain parentheses, no `_italics_` — the Card renderer only knows **bold** and the {{…}} / ((…)) markers.
  return `Has **{{+${a}/+${h}}}** (+${Number(p?.attack ?? 1) * mul}/+${Number(p?.health ?? 1) * mul} per **${per} Gold** spent this run; {{${toNext} more}} to the next).`;
}

/**
 * MUSTER GENERAL — its Trooper is the token's printed line (3/3 since the owner's 2026-09-23 balance; 1/1
 * before) only until the first Avenge fires; after that the printed line is a stale number, which the
 * live-text rule calls a defect. `summonBonus` is the permanent per-instance accrual (carried back after each
 * combat), so fold it into the summoned line. The base is read off the TOKEN the effect names, so a reprice
 * of the Trooper needs no edit here.
 */
export function musterTrooperText(cardId: string, summonBonus: number, golden = false): string | null {
  if (summonBonus <= 0) return null; // no Avenge has fired — the printed line is accurate
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'avengeSummonAttackImproving');
  if (!def || !eff) return null;
  const token = CARD_INDEX[String((eff.params as { cardId?: string } | undefined)?.cardId ?? '')];
  const baseA = token?.attack ?? 1;
  const baseH = token?.health ?? 1;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  // Without the leading `**`, so the gilded "**Gilded 3/3 Trooper**" is rewritten too (the old `**1/1 Trooper**`
  // pattern never matched the gilded line, which therefore printed a stale 1/1 all along).
  return src.replace(`${baseA}/${baseH} Trooper`, `{{${baseA + summonBonus}/${baseH + summonBonus}}} Trooper`);
}

export function spellThresholdText(cardId: string, golden: boolean, spellProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'spellCastTriggerAdjacentShouts');
  if (!def || !eff) return null;
  const every = Math.max(1, Number((eff.params as { every?: number })?.every ?? 8));
  const toNext = every - (spellProgress % every);
  const base = (golden && def.goldenText) || def.text;
  // Replace the printed threshold with the countdown; the rest of the sentence still explains what happens.
  // PLAIN-string replace, deliberately: this used to be `new RegExp(`\*\*${every}...`)`, and in a template
  // literal `\*` is just `*` — the pattern began with `**` and threw "Nothing to repeat", crashing the whole
  // shop the moment a Mykel rendered (Mike's crash report 2026-08-01). Nothing here needs a regex.
  return base.replace(`**${every} Shop spells**`, `**{{${toNext} more Shop spell${toNext === 1 ? '' : 's'}}}**`);
}

export function guelProgressText(cardId: string, golden: boolean, spellProgress: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'spellCastBuffOthers');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; count?: number } | undefined;
  const base = Number(p?.attack ?? 1);
  const count = Number(p?.count ?? 2);
  const mult = golden ? 2 : 1;
  const cur = (base + Math.floor(spellProgress / 4)) * mult; // the current grant size
  const per = base * mult; // the per-4-spells improvement size (golden ×2)
  const toNext = 4 - (spellProgress % 4); // on-board spells until the next step
  return `After a spell is cast (in the Shop phase or in combat), give ${count} other friendly minions {{+${cur}/+${cur}}}. Improves by **+${per}/+${per}** per 4 spells with this on board, {{${toNext} to go}}.`;
}

/**
 * VAULTKEEPER (`onTribePlayedBuffSelfPerSpell`; removed 2026-10-10, RESTORED 2026-11-14 with the owner's revert,
 * R-VAULT-02): "Gain +2/+2 whenever you play a Dragon. Improves +2/+2 for every 4 spells cast this game." The per-Dragon
 * grant SCALES with the run's lifetime spell count: base x (1 + floor(spells / per)) x golden, read live (retroactive).
 * Injects the current grant into the FIRST printed "+A/+H" (the "Improves" step stays the base rate) and appends the
 * countdown to the next step. `spells` is the UMBRELLA the factory reads (Shop Spells + Rubies). `{{…}}` renders green
 * and is excluded from the golden doubling, so golden is folded in here.
 */
export function herzogText(cardId: string, golden: boolean, spells: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onTribePlayedBuffSelfPerSpell');
  if (!def || !eff) return null;
  const per = Math.max(1, Number((eff.params as { per?: number } | undefined)?.per ?? 4));
  const base = Number((eff.params as { base?: number } | undefined)?.base ?? 1);
  // Match the FACTORY exactly: grant = base x (1 + step), so a base-2 Vaultkeeper improves +2/+2 per step
  // (2 -> 4 -> 6), gilded 4 -> 8 -> 12.
  const n = Math.max(0, spells);
  const cur = base * (1 + Math.floor(n / per)) * (golden ? 2 : 1);
  const toNext = per - (n % per);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${cur}/+${cur}}}`) + ` {{${toNext} ${toNext === 1 ? 'spell' : 'spells'} to next step}}`;
}

/**
 * HUMPHRY (R-HUMPHRY-01): "+2/+2, plus +2/+2 for every other Dragon played this turn (+X/+Y)". Generic over a
 * `battlecryBuffTarget` with `perPlayedTribe`: the live (+X/+Y) is the ONE lump buff its Shout lands right now, the
 * baseline plus one step per OTHER Dragon played (owner 2026-10-10: "+2/+2 baseline, not 0/0 baseline"). That is the
 * same number on every surface: an unplayed copy (hand, Shop, Discover) would add its own play and then not count it,
 * and a board / combat body's Shout can only re-fire, where every Dragon played is an other. Never +0/+0. Golden-aware.
 * Null for every other card.
 */
export function perPlayedTargetText(cardId: string, golden: boolean, played: (tribe: string) => number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'battlecryBuffTarget' && typeof (e.params as { perPlayedTribe?: unknown } | undefined)?.perPlayedTribe === 'string');
  if (!def || !eff) return null;
  const p = eff.params as { perPlayedTribe: string; attack?: number; health?: number };
  const n = 1 + Math.max(0, played(p.perPlayedTribe));
  const g = golden ? 2 : 1;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} {{(+${Number(p.attack ?? 0) * g * n}/+${Number(p.health ?? 0) * g * n})}}`;
}

/**
 * Flowing Monk scales with overflows seen: each overflow Engraves `count` friends +X/+X where X = base ×
 * (1 + floor(overflows / every)) (×2 golden) — the tally rides in `summonBonus`. Show the live current
 * grant AND the countdown to the next step (both green), so the card always states its current value.
 * Generic over the `overflowBuffRandom` effect; null for other cards (fall back to printed text).
 */
export function monkProgressText(cardId: string, golden: boolean, summonBonus: number, overflowBonus = 0): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'overflowBuffRandom');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; count?: number; improveEvery?: number } | undefined;
  const base = Number(p?.attack ?? 2);
  const count = Number(p?.count ?? 2);
  const every = Math.max(1, Number(p?.improveEvery ?? 5));
  const mult = golden ? 2 : 1;
  // Current grant = the stepped magnitude + the flat triple top-up (golden combine of the two highest copies).
  const cur = base * (1 + Math.floor(summonBonus / every)) * mult + overflowBonus;
  const per = base * mult; // the per-step improvement size (golden ×2)
  const toNext = every - (summonBonus % every); // overflows until the next step
  return `**Overflow:** Engrave ${count} friendly minions {{+${cur}/+${cur}}}, kept after combat. Improves by **+${per}/+${per}** every ${every} overflows, {{${toNext} to go}}.`;
}

/**
 * Crypt Drake: "Every N ally attacks, give your minions +X/+X. Improves every M attacks." — folds the
 * CURRENT grant (base + the accrued permanent improvement, riding `summonBonus`) into the printed number,
 * and appends the live countdown to the next proc in combat. Returns null when neither is live yet
 * (fresh copy in the shop → the printed base is already correct).
 */
export function cryptDrakeText(cardId: string, golden: boolean, attackSeen: number, bonus = 0): string | null {
  if (attackSeen <= 0 && bonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onAllyAttackBuffAll');
  if (!def || !eff) return null;
  const every = Math.max(1, Number((eff.params as { every?: number } | undefined)?.every ?? 2));
  let src = golden ? (def.goldenText ?? def.text) : def.text;
  if (bonus > 0) {
    // The grant magnitude climbed — print the CURRENT value green (first occurrence = the grant; the
    // trailing "Improves +X/+X" keeps the printed step, which stays correct).
    const base = Number((eff.params as { step?: number } | undefined)?.step ?? 2) * (golden ? 2 : 1);
    const cur = base + bonus;
    src = src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${cur}/+${cur}}}`);
  }
  if (attackSeen <= 0) return src; // shop view after combats: live magnitude, no countdown
  const toNext = every - (attackSeen % every); // attacks until the next proc (= `every` right after a proc)
  return `${src} {{${toNext} to go}}`;
}

/**
 * Karthus: "Slaughter: give your Undead +N Attack permanently. Improves +step each Slaughter." — folds the
 * CURRENT grant (base + the accrued improvement, riding `summonBonus`) into the printed number once it has
 * climbed. Returns null until then (the printed base is already correct).
 */
export function karthusText(cardId: string, golden: boolean, bonus: number): string | null {
  if (bonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onKillBuffUndeadAttack');
  if (!def || !eff) return null;
  const base = Number((eff.params as { attack?: number } | undefined)?.attack ?? 3) * (golden ? 2 : 1);
  const total = base + bonus;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+ Attack\*\*/, `{{+${total} Attack}}`);
}

/**
 * Abhorrent Horror gains, at the next Start of Combat, +Attack/+Health equal to all Fodder consumed this
 * turn. Surface that pending gain live (green) in the shop so the player watches it climb as they consume
 * more Fodder — golden doubles it. Returns null with nothing consumed yet (falls back to the printed text).
 */
export function abhorrentHorrorText(
  cardId: string,
  fodderConsumed: { attack: number; health: number } | undefined,
  golden: boolean,
): string | null {
  if (cardId !== 'abhorrenthorror' || !fodderConsumed) return null;
  const m = golden ? 2 : 1;
  const a = fodderConsumed.attack * m;
  const h = fodderConsumed.health * m;
  if (a <= 0 && h <= 0) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} {{+${a}/+${h} next combat}}`;
}

/**
 * Sergeant's Deathrattle gives "+N Health" where N grows each time Sergeant gains Attack in combat.
 * Shows the *current* HP grant (base + hpGrantBonus) highlighted green once it starts climbing.
 * Returns null until it has actually improved (no bonus → falls back to printed text).
 */
export function sergeantText(cardId: string, golden: boolean, hpGrantBonus: number): string | null {
  if (hpGrantBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'deathrattleBuffAllHealth');
  if (!def || !eff) return null;
  const base = Number((eff.params as { health?: number })?.health ?? 2) * (golden ? 2 : 1);
  const total = base + hpGrantBonus;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+ Health\*\*/, `{{+${total} Health}}`);
}

/**
 * Ritualist's End-of-Turn Fodder/Imp buff climbs by `step` every trigger (`eotBonus` accumulates on the instance).
 * Shows the live value it will give NEXT tick — `eotBonus + step` — with the changed number green. Returns null
 * until it has triggered at least once (the printed +step/+step is already accurate). Works in the shop (reads the
 * BoardCard's `eotBonus`) and in combat (reads the seeded MinionSnapshot `eotBonus`).
 */
export function ritualistText(cardId: string, golden: boolean, eotBonus: number): string | null {
  if (eotBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'buffFodderImpsImproving');
  if (!def || !eff) return null;
  const step = Number((eff.params as { step?: number })?.step ?? 3) * (golden ? 2 : 1);
  const next = eotBonus + step; // eotBonus climbs by `step` each trigger, then buffs Fodder/Imps by the new total
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${next}/+${next}}}`); // only the FIRST magnitude (the grant, not the step)
}

/**
 * Watcher casts Lantern of Souls on Rally — your Undead get +(base + spell power)/+(spell power) for the rest
 * of the run, folding the run's spell power into BOTH stats exactly like a shop-cast Lantern (+3/+0 base,
 * +5/+2 with +2/+2). Its printed "+3/+0" becomes the live value (highlighted green), so the card always
 * states the current Lantern buff. Golden casts it twice (the buff doubles). Returns null for other cards or
 * a zero bonus (the printed +3/+0 — golden +6/+0 — is already accurate).
 */
export function watcherText(_cardId: string, _golden: boolean, _spellBonusAttack: number, _spellBonusHealth: number): string | null {
  // RETIRED 2026-09-09 (owner ruling, R-TEXT-01): a minion that casts a NAMED spell prints only the spell's name —
  // "Rally: cast Lantern of Souls." — and the spell's hover preview carries its live value (spell power folded
  // in, as for a Ruby). Restating the number on the caster was the drift this rule ends. Kept as a no-op so the
  // live-text chain and its callers need no edit; a future caster wanting a restated value is a rule change.
  return null;
}

/**
 * Grim (owner 2026-11-29: "Improves with Spell Power"): an Echo tribe buff that adds the side's Shop-spell power to its
 * base grant (`deathrattleBuffTribe` with `spellPower: true`; Gilded doubles the total). Prints the grant the Echo
 * would make RIGHT NOW in place of the printed "+8/+8", on every surface: the Shop chain passes the run's spell power,
 * the combat chain the fighting side's live value. Null for other cards, and at zero spell power (the print is exact).
 */
export function spellPowerEchoText(cardId: string, golden: boolean, spellBonusAttack: number, spellBonusHealth: number): string | null {
  if (!spellBonusAttack && !spellBonusHealth) return null;
  const def = CARD_INDEX[cardId];
  // Season 1 Fatecarver (`onSpellCastBuffOnePerTribe` with `spellPower: true`) folds spell power the same way.
  const eff = def?.effects.find((e) => (e.do === 'deathrattleBuffTribe' || e.do === 'onSpellCastBuffOnePerTribe') && (e.params as { spellPower?: boolean } | undefined)?.spellPower === true);
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number };
  const g = golden ? 2 : 1;
  const a = (Number(p?.attack ?? 0) + spellBonusAttack) * g;
  const h = (Number(p?.health ?? 0) + spellBonusHealth) * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${a}/+${h}}}`);
}

/**
 * Season 1 Grim ("Improves for every Grim killed this game"): an Echo tribe buff whose base grows by the run's Grim-kill
 * tally (`killTally` on `deathrattleBuffTribe`, read through `grimKillBonus`, the effect's own read; Gilded doubles the
 * total). Prints the grant the Echo would make RIGHT NOW in place of the printed "+3/+3", plus how many Grims died, on
 * both chains (each side's own run `cardBuffs`). Null for other cards, and with no Grim killed yet (the print is exact).
 */
export function grimKillText(cardId: string, golden: boolean, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'deathrattleBuffTribe' && typeof (e.params as { killTally?: unknown } | undefined)?.killTally === 'string');
  if (!def || !eff) return null;
  const bonus = grimKillBonus(eff.params, cardBuffs);
  if (bonus.attack <= 0 && bonus.health <= 0) return null;
  const p = eff.params as { attack?: number; health?: number; killTally?: string };
  const step = def.effects.find((e) => e.do === 'cardDeathScaler' && (e.params as { cardId?: string } | undefined)?.cardId === p.killTally)?.params as { attack?: number; health?: number } | undefined;
  const per = Number(step?.attack ?? 0) || Number(step?.health ?? 0);
  const killed = per > 0 ? Math.round((Number(step?.attack ?? 0) > 0 ? bonus.attack : bonus.health) / per) : 0;
  const g = golden ? 2 : 1;
  const a = (Number(p.attack ?? 0) + bonus.attack) * g;
  const h = (Number(p.health ?? 0) + bonus.health) * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${a}/+${h}}}`)} {{${killed} killed so far}}`;
}

/**
 * Season 1 Mort (R-S6-MORT-01): the Skeletons his Echo summons RIGHT NOW, and how many more Morts must die for the next
 * one, on both chains (each side's own run `cardBuffs`). Null for other cards, and before any Mort died (the print is exact).
 */
export function deathTallySummonText(cardId: string, golden: boolean, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const t = deathTallySummon(def?.effects.find((e) => e.params?.deathTally !== undefined)?.params, cardBuffs);
  if (!def || !t || t.deaths <= 0) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const now = t.more > 0 ? src.replace(/\*\*\d+ (\w+)\*\*/, (_m, what: string) => `{{${t.count * (golden ? 2 : 1)} ${what}}}`) : src;
  return `${now} {{${t.per - (t.deaths % t.per)} to go}}`;
}

/**
 * Thundering Abomination (Engraved): shows how many permanent stats it has gained mid-combat.
 * Appends "{{+A/+H so far}}" (green) once it starts accumulating. Returns null with no accrual.
 */
export function engraveTallyText(cardId: string, permaGain: { attack: number; health: number } | undefined): string | null {
  if (!permaGain || (permaGain.attack <= 0 && permaGain.health <= 0)) return null;
  const def = CARD_INDEX[cardId];
  if (!def?.keywords.includes('EG')) return null;
  const { attack: a, health: h } = permaGain;
  const parts: string[] = [];
  if (a > 0) parts.push(`+${a} Attack`);
  if (h > 0) parts.push(`+${h} Health`);
  return `${def.text} {{${parts.join(', ')} so far}}`;
}

/**
 * Trail Forager's sell value climbs +1 per Beast played (the per-instance `sellBonus`). Surface the CURRENT
 * sell value (green) in place of the printed "2g", so the card always states what it'll sell for right now.
 * Returns null with no accrual (the printed base is accurate). Golden doubles the base (bonus is pre-doubled).
 */
export function trailForagerText(cardId: string, golden: boolean, sellBonus: number): string | null {
  const def = CARD_INDEX[cardId];
  if (!def || sellBonus <= 0) return null;
  if (cardId === 'trailforager') {
    const value = 3 * (golden ? 2 : 1) + sellBonus;
    const src = golden ? (def.goldenText ?? def.text) : def.text;
    return src.replace(/\*\*\d+g\*\*/, `{{${value}g}}`);
  }
  // Starpath Vendor (audit 2026-08-06): the same `sellBonus` accrual, capped — show the accrued value in
  // place of the printed "+1", so "gain +1 sell value, up to +3" reads "{{+2}} sell value, up to +3" as it
  // climbs. Gated on the effect rather than a new id so a future sell-value Orbit card is covered for free.
  if (def.effects.some((e) => e.do === 'orbitSellValue')) {
    const src = golden ? (def.goldenText ?? def.text) : def.text;
    return src.replace(/\*\*\+\d+ sell value\*\*/, `{{+${sellBonus} sell value}}`);
  }
  return null;
}

/** Thundeer — its per-proc grant IMPROVES by `step` each fire (`onAllyTribeAttackBuffSelf`'s accrual rides
 *  `summonBonus`). Audit find 2026-08-06: the text printed a permanent "+10/+10" while the real grant climbed.
 *  Null until it has climbed, so the printed base stays authoritative; then the CURRENT grant, green. */
export function thundeerText(cardId: string, summonBonus: number, golden: boolean): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onAllyTribeAttackBuffSelf');
  if (!def || !eff) return null;
  const base = ((eff.params as { attack?: number })?.attack ?? 10) * (golden ? 2 : 1);
  const cur = base + summonBonus;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/gain \*\*\+\d+\/\+\d+\*\*/, `gain {{+${cur}/+${cur}}}`);
}

/**
 * King Oona / Broodwright — a summon-buff whose base magnitude IMPROVES on Avenge. Same contract as
 * `summonBuffText` (which covers the other summon-buff shapes): null until the bonus has actually climbed, so
 * the printed base stays authoritative; then the CURRENT grant, green, in place of the first printed "+N/+N".
 * Found by the 2026-07-31 audit — both cards' Avenge had been silently outgrowing their printed number.
 */
export function improvingSummonText(cardId: string, summonBonus: number, golden = false): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onSummonTribeBuffThenDouble' || e.do === 'onSummonImpBuff');
  if (!def || !eff) return null;
  // Per-stat steps (Oona improves +1/+2 per Avenge since 2026-08-02; defaults keep Broodwright's +1/+1).
  const p = eff.params as { attack?: number; health?: number; stepAttack?: number; stepHealth?: number };
  const a = (Number(p?.attack ?? 1) + summonBonus * Number(p?.stepAttack ?? 1)) * (golden ? 2 : 1);
  const h = (Number(p?.health ?? 1) + summonBonus * Number(p?.stepHealth ?? 1)) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${a}/+${h}}}`);
}

/**
 * Rouge Rogue — its per-Imp-attack grant escalates DURING a fight (per-combat `summonBonus`; the improvement
 * deliberately does not persist — see the carry-back exclusion in `simulate`). Combat-only in practice: in the
 * shop the bonus is always 0 and the printed base stands.
 */
export function rougeRogueText(cardId: string, golden: boolean, summonBonus: number): string | null {
  if (summonBonus <= 0) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onImpAttackBuffImps');
  if (!def || !eff) return null;
  const base = Number((eff.params as { attack?: number })?.attack ?? 3);
  const m = (base + summonBonus) * (golden ? 2 : 1);
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${m}/+${m}}}`);
}

/**
 * The Dragon spell-copiers name the ACTUAL spell they will hand over (owner ask 2026-07-31: a card whose grant
 * shifts with cards played must say what it is giving). Three cards, three sources: Recaller reads the last
 * Shop spell cast this turn, Spellvault Drake the first this turn, Spell Warden its own since-placed record.
 * Null (printed text) until the spell exists — before any cast there is nothing to name.
 */
export function copyCastSpellText(cardId: string, golden: boolean, names: {
  firstThisTurn?: string; lastThisTurn?: string; keeperFirst?: string;
}): string | null {
  // Recaller is an Equip minion since the 2026-12-11 balance (Equip Recollection). Its live text kept the old Shout
  // wording, so it read "Shout" from the first Shop spell of a turn on (Discord report 2026-12-21, R-RECALLER-TEXT-01).
  // Tune-Up is never copied (`except`), so a turn whose last spell is Tune-Up prints the rule, not a name.
  if (cardId === 'd2_recaller' && names.lastThisTurn && names.lastThisTurn !== 'Tune-Up') {
    const n = `{{${names.lastThisTurn}}}`;
    return golden
      ? `**Equip Recollection (1):** get **2** copies of ${n}, the last **Shop spell** you cast this turn. (Except Tune-Up)`
      : `**Equip Recollection (1):** get a copy of ${n}, the last **Shop spell** you cast this turn. (Except Tune-Up)`;
  }
  if (cardId === 'd2_runefire' && names.lastThisTurn) {
    const n = `{{${names.lastThisTurn}}}`;
    return golden
      ? `**End of Turn:** cast ${n}, the last **Shop spell** you cast this turn, **2 additional** times.`
      : `**End of Turn:** cast ${n}, the last **Shop spell** you cast this turn, again.`;
  }
  if (cardId === 'd2_spellvault' && names.firstThisTurn && names.firstThisTurn !== CARD_INDEX['seconddraft']?.name) { // Second Draft is never copied
    const n = `{{${names.firstThisTurn}}}`;
    return golden
      ? `**End of Turn:** get **2** copies of ${n}, the first **Shop spell** you cast this turn.`
      : `**End of Turn:** get a copy of ${n}, the first **Shop spell** you cast this turn.`;
  }
  // Comet Conductor (owner 2026-09-11: "needs to reference the spell it is going to grant, like Steward of
  // Spells"): the Rally copies the turn's FIRST spell, which the run remembers and combat carries per side.
  if (cardId === 'ce3_conductor' && names.firstThisTurn) {
    const n = `{{${names.firstThisTurn}}}`;
    return golden
      ? `**Rally:** get **2** copies of ${n}, the first **Shop spell** you cast this turn.`
      : `**Rally:** get a copy of ${n}, the first **Shop spell** you cast this turn.`;
  }
  if (cardId === 'd2_spellkeeper' && names.keeperFirst) {
    const n = `{{${names.keeperFirst}}}`;
    return golden
      ? `After you cast your **second Shop spell** each turn, get **2** copies of the first (${n}).`
      : `After you cast your **second Shop spell** each turn, get a copy of the first (${n}).`;
  }
  return null;
}

/** Steward of Spells — the printed rule plus a live " (X)" suffix naming the ACTUAL spell it will copy at End of
 *  Turn (owner 2026-10-09: "End of Turn: Get a copy of the last spell cast. (X)"). X is the run's
 *  `lastSpellCastId` → its name, the exact field `spellCopyRecent` reads: run-lifetime, any real spell cast
 *  (hand, minion or rune casts), never a Gift or a Ruby. Highlighted green like every other live value. Null
 *  until a spell has been cast, so the base text (no parentheses) stands; static surfaces with no run state
 *  pass no name and print the base text too. */
export function stewardText(cardId: string, golden: boolean, lastSpellName: string | undefined): string | null {
  if (cardId !== 'stewardofspells' || !lastSpellName) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} ({{${lastSpellName}}})`;
}

/** Sporebat (rework 2026-08-07) stores the run's last-cast spell — its printed text must NAME what it will
 *  actually cast (owner ask), the same live rule Steward of Spells follows. Base text when nothing stored. */
export function sporebatText(cardId: string, golden: boolean, lastSpellName: string | undefined): string | null {
  if (cardId !== 'sporebat' || !lastSpellName) return null;
  const name = `{{${lastSpellName}}}`;
  return golden
    ? `**Taunt.** Store the last spell you cast. **Echo:** cast ${name} on a random friendly Beast **twice**.`
    : `**Taunt.** Store the last spell you cast. **Echo:** cast ${name} on a random friendly Beast.`;
}

/** RUNESNOUT ARCHIVIST — its Echo casts the WHOLE journal, so the text has to name what is actually in it
 *  right now (the live-value rule), not the abstract "every remembered spell". Base text while the journal is
 *  empty, since then the printed line is already accurate. */
export function archivistText(cardId: string, golden: boolean, remembered: readonly string[] | undefined): string | null {
  if (cardId !== 'runesnout_archivist' || !remembered || remembered.length === 0) return null;
  const names = remembered.map((n) => `{{${n}}}`).join(', ');
  const twice = golden ? ' **twice**' : '';
  return `Remember the first **Shop spell** you cast each turn. **Echo:** cast ${names} on random friendly **Beasts**${twice}.`;
}

/** ASHEN HEIR — the bank is the whole card, so print what the next Imp would actually inherit. Combat-only
 *  (the bank is per-fight), and null at zero so the shop shows the printed rule. */
export function ashenHeirText(cardId: string, bank: { attack: number; health: number } | undefined): string | null {
  if (cardId !== 'ashen_heir' || !bank || (bank.attack <= 0 && bank.health <= 0)) return null;
  // A non-empty bank only exists when the Imps have been wiped out — so the live line says what the NEXT Imp
  // to arrive would inherit, which is the only thing the bank can still do.
  return `Whenever an **Imp** dies, another friendly Imp gains its stats. Waiting for the next Imp: **+${bank.attack}/+${bank.health}**.`;
}

/**
 * Squirl Scout's grant snowballs: each played raises the run-wide `squirlScoutBuff` by 3 (×2 golden). Surface
 * the grant a play NOW would make — (squirlScoutBuff + step) — green, in place of the FIRST printed "+N/+N"
 * (the grant); the second (the per-play improve) stays. Null before any accrual (printed base is accurate).
 */
export function squirlScoutText(cardId: string, golden: boolean, squirlScoutBuff: number): string | null {
  if (cardId !== 'squirlscout' || squirlScoutBuff <= 0) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const step = Number((def.effects.find((e) => e.do === 'battlecryScoutSpread')?.params as { step?: number })?.step ?? 3);
  const next = squirlScoutBuff + step * (golden ? 2 : 1); // what playing this one now would grant per Beast
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let done = false;
  return src.replace(/\+\d+\/\+\d+/g, (m) => (done ? m : ((done = true), `{{+${next}/+${next}}}`)));
}

/**
 * Conductor (owner 2026-10-24: "every played conductor should buff every other conductor's buff" + "it improves
 * by +3/+3 each trigger of the shout") — the grant is (base + the RUN-WIDE improvement) × golden, plus any legacy
 * per-copy accrual (`summonBonus`, the 2026-09-23 design) the caller folds into `improvement`. It is the SAME
 * number on every surface: a Shop offer, a Discover, a hand card, a board body and a combat body all print what
 * the NEXT trigger of this copy grants, because the arena body grants first and improves after. Surfaced green in
 * place of the FIRST printed "+A/+B"; the SECOND (the step) is rewritten under Rune of Mastery (`reps` > 1).
 * Null when neither moved (the printed text is accurate).
 */
// `_reps` (Rune of Mastery) used to rewrite the printed step; since 2026-12-05 the text names no step (R-CONDUCTOR-PER-PLAYED-01).
export function conductorText(cardId: string, golden: boolean, improvement: number, _reps = 1): string | null {
  if (cardId !== 'n2_conductor' || improvement <= 0) return null;
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const params = (def.effects.find((e) => e.do === 'battlecryConductorAdjacent')?.params ?? {}) as { attack?: number; health?: number };
  const g = golden ? 2 : 1;
  const a = (Number(params.attack ?? 3) + improvement) * g;
  const h = (Number(params.health ?? 3) + improvement) * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  let i = 0;
  return src.replace(/\+\d+\/\+\d+/g, (m) => {
    const k = i++;
    if (k === 0) return improvement > 0 ? `{{+${a}/+${h}}}` : m;
    return m;
  });
}

/**
 * SYMPHONY (Season 1): "give 3 minions of different types +2/+2. Improves for every Symphony played this game." Prints the
 * grant its Shout makes RIGHT NOW in place of the printed one, on both chains, off the run's `playedTally`
 * (`playedTallyBonus`, the effect's own read; Gilded doubles the total). Null until one has been played.
 */
export function playedTallyText(cardId: string, golden: boolean, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const p = def?.effects.find((e) => e.do === 'shoutBuffDifferentTypes')?.params as { attack?: number; health?: number } | undefined;
  if (!def || !p) return null;
  const bonus = playedTallyBonus(p as Record<string, unknown>, cardBuffs);
  if (bonus.attack <= 0 && bonus.health <= 0) return null;
  const g = golden ? 2 : 1;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return src.replace(/\*\*\+\d+\/\+\d+\*\*/, `{{+${(Number(p.attack ?? 0) + bonus.attack) * g}/+${(Number(p.health ?? 0) + bonus.health) * g}}}`);
}

export function soulsmanText(cardId: string, goldGained: number): string | null {
  return season1ForkBase(cardId) === 'soulsman' && goldGained > 0 ? ` {{Gained ${goldGained} Gold this run.}}` : null;
}
/**
 * SPEAR WARDEN — "Has +4/+2 for every Spear Warden that died this game" (owner rework 2026-09-18).
 *
 * The printed "+4/+2" is a RATE; what the player needs to read is the stat block the body is carrying right
 * now. Same shape as Ancient Wanderer: the live total replaces the magnitude (green), the rate moves into a
 * parenthetical, and the death COUNT it came from is named. `enchant` is the run-wide `cardBuffs.knit` entry —
 * the one channel every death feeds (`noteCardDeath` in simulate.ts), so the count is derived from it rather
 * than tracked twice. No deaths yet → the printed sentence is already the whole truth.
 */
export function cardTypeTallyText(cardId: string, enchant: { attack: number; health: number } | undefined, golden = false): string | null {
  if (!enchant || (enchant.attack <= 0 && enchant.health <= 0)) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'cardDeathScaler');
  if (!def || !eff) return null;
  const p = eff.params as { attack?: number; health?: number; team?: boolean } | undefined;
  const perA = Number(p?.attack ?? 1);
  const perH = Number(p?.health ?? 1);
  const per = perA > 0 ? perA : perH;
  const total = perA > 0 ? enchant.attack : enchant.health;
  // Ceil, not floor: a save from before the 2026-09-18 rework carries +3/+2 stacks, which still mean "a death".
  const deaths = per > 0 ? Math.ceil(total / per) : 0;
  if (deaths <= 0) return null;
  // A TEAM tally (Salandaman, R-DUOS-SALANDAMAN-TEAM-01): the enchant already holds the teammate's deaths (their
  // `cardDeath` team effects land on it), so the total and the count are the team's.
  const which = p?.team ? `each of your team's **${def.name}s**` : `every **${def.name}**`;
  const x = enchantMul(def, golden); // a Gilded Spear Warden prints its doubled bonus and rate
  return `Has **{{+${enchant.attack * x}/+${enchant.health * x}}}** (+${perA * x}/+${perH * x} for ${which} that died this game; {{${deaths}}} so far).`;
}

/**
 * LEGACY live text for a `deathrattleBuffTribeByTally` card: prints (Echoes so far + 1 for its own) x the per-Echo
 * rate in place. Grim used it from 2026-09-24 to 2026-09-28; since the owner's 2026-09-28 ruling (R-AURA-03) Grim is a
 * flat "Echo: Give all Beasts +8/+8 this combat" and no live card carries the tally effect, so this returns null for
 * every card today. Kept (with its Unit.tsx / instView wiring) so a re-introduced tally card prints live at once.
 * `includeSelf = false` is an enemy snapshot's frozen tally. Always returns a line for a tally card, else null.
 */
export function echoTallyText(cardId: string, echoesSoFar: number, golden = false, includeSelf = true): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'deathrattleBuffTribeByTally');
  if (!def || !eff) return null;
  const params = (eff.params ?? {}) as { attack?: number; health?: number; per?: number; tribe?: string };
  const per = typeof params.per === 'number' ? params.per : 1;
  const n = (Math.max(0, echoesSoFar) + (includeSelf ? 1 : 0)) * (golden ? 2 : 1);
  const a = n * (typeof params.attack === 'number' ? params.attack : per);
  const h = n * (typeof params.health === 'number' ? params.health : per);
  const tribe = params.tribe && params.tribe !== 'any' ? `${params.tribe[0]!.toUpperCase()}${params.tribe.slice(1)} ` : '';
  const g = golden ? 2 : 1;
  const rateA = g * (typeof params.attack === 'number' ? params.attack : per);
  const rateH = g * (typeof params.health === 'number' ? params.health : per);
  return `**Echo:** Give your **${tribe}Aura** **{{+${a}/+${h}}}**. Improves by **+${rateA}/+${rateH}** for every **Echo** triggered this game.`;
}

/**
 * Baby Gastrid (ex-Quartermaster Dorrin) — "+N Health per Gold spent this turn" folded into the ACTUAL Health it will grant now.
 *
 * The hard rule (CLAUDE.md): a card whose magnitude depends on live run state prints the number it will really
 * produce, not the rate. At 0 Gold spent the rate is all there is to say, so the printed text stands; once you
 * have spent anything, the total replaces it and the rate moves into the parenthetical so the card still explains
 * itself.
 */
/**
 * Kringle (ex-Closing-Time Foreman) and Striker — the "cards played this turn" End-of-Turn pair, both the REPEAT
 * form (owner ruling 2026-09-22, R-REPEAT-01; Striker moved from the lump form 2026-09-24): "give … +1/+2. Repeat
 * for every card you played this turn" — the base lands once, then once more per card, each its own tick — so
 * the per-tick rate IS the printed number and the live count is how many times it lands: `(×N)`, N = 1 + cards
 * played, Mother Moss's house style.
 *
 * Same rule as `perGoldSpentText` underneath: a live magnitude prints what it will really produce. Nothing
 * played yet means the printed text is already exact, so it stands.
 */
export function perCardPlayedText(cardId: string, cardsPlayedThisTurn: number, golden = false): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'endOfTurnBuffEndsTribePerCard' || e.do === 'endOfTurnBuffAdjacentPerCard');
  if (!def || !eff) return null;
  if (cardsPlayedThisTurn <= 0) return null;
  const params = (eff.params ?? {}) as { attack?: number; health?: number };
  const mult = golden ? 2 : 1;
  const perA = Number(params.attack ?? 1) * mult;
  const perH = Number(params.health ?? 0) * mult;
  // BOTH halves. Kringle was rebalanced +1 Attack → +1/+1 → +1/+2 (owner 2026-08-04 / 2026-08-15), but this
  // helper was written for the Attack-only version and never grew a Health term — so the moment you played a
  // card the live text replaced the printed "+1/+2" with "+1 Attack" and the Health silently vanished from the
  // card (owner report 2026-08-26). It reads the effect's params now, so a future reprice needs no edit here.
  const rate = perH > 0 ? `+${perA}/+${perH}` : `+${perA} Attack`;
  // Plain parentheses, no `_italics_` — the Card renderer only knows **bold**, so underscores print literally.
  if (eff.do === 'endOfTurnBuffAdjacentPerCard') {
    // Striker, the REPEAT form (owner 2026-09-24): the per-tick grant as printed, the live tick count appended.
    return `**End of Turn:** give adjacent minions **${rate}**. Repeat for every card played this turn {{(×${1 + cardsPlayedThisTurn})}}.`;
  }
  // Kringle, the REPEAT form: the per-tick grant stays as printed and the live count says how many ticks land
  // right now (the base plus one per card played). Both ENDS of the Dwarf line (owner change 2026-08-28).
  return `**End of Turn:** give your **left and right-most Dwarves ${rate}**. Repeat for every card you played this turn {{(×${1 + cardsPlayedThisTurn})}}.`;
}

/**
 * Goldilox (owner 2026-09-24): "When you cast a Shop spell, gain +3/+2. Gains 2x while in hand." The live value is
 * WHERE the card sits: in the hand every cast pays double, so the hand copy prints the doubled gain it will really
 * take (`{{+6/+4}}`, gilded `{{+12/+8}}`). On the board, in the shop and in combat the printed text is already
 * exact, so it stands (null). The number comes from `shopSpellGrowth`, the same function the sim pays with.
 */
export function shopSpellGrowthText(cardId: string, golden: boolean, inHand: boolean | undefined): string | null {
  if (!inHand) return null;
  const eff = CARD_INDEX[cardId]?.effects.find((e) => e.do === 'shopSpellCastGrowSelf');
  if (!eff) return null;
  const g = shopSpellGrowth(eff.params, golden, true);
  const hm = Number(eff.params?.handMult ?? 1);
  return `When you cast a **Shop spell**, gain **{{+${g.attack}/+${g.health}}}** (${hm}x while in hand).`;
}

/**
 * Huntsman (rune-only token, owner 2026-11-23): "When any minion dies, gain +6/+6 permanently. Gains double in the Shop."
 * The live value is the PHASE: on the Shop's board a death pays the doubled gain, so it prints that number
 * beside the rule ({{+12/+12 now}}, gilded {{+24/+24 now}}). In combat the printed +6/+6 is exact (null).
 */
export function deathGainText(cardId: string, golden: boolean, inShop: boolean | undefined): string | null {
  if (!inShop) return null;
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onAnyDeathGainSelf');
  if (!def || !eff) return null;
  const n = Number(eff.params?.shopTimes ?? 1) * (golden ? 2 : 1);
  const base = golden ? def.goldenText ?? def.text : def.text;
  return base.replace(/ in the Shop\.$/, ` in the Shop {{(+${Number(eff.params?.attack ?? 0) * n}/+${Number(eff.params?.health ?? 0) * n} now)}}.`);
}

export function perGoldSpentText(cardId: string, goldSpentThisTurn: number, golden = false): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'battlecryBuffTargetPerGoldSpent');
  if (!def || !eff) return null;
  if (goldSpentThisTurn <= 0) return null; // nothing spent yet — the printed rate is already accurate
  const per = Number((eff.params as { health?: number })?.health ?? 1) * (golden ? 2 : 1);
  const total = per * goldSpentThisTurn;
  // Name the target the way the printed text does: a `targetTribe` card can only aim at that tribe (Gastrid: Dwarves
  // only, owner 2026-08-04), so the live text must not widen it back to "a friendly minion" (owner report 2026-10-06).
  const tribe = def.targetTribe;
  const noun = tribe ? `**${tribe.charAt(0).toUpperCase()}${tribe.slice(1)}**` : 'minion';
  return `**Shout:** give a friendly ${noun} **{{+${total} Health}}** (+${per} for each Gold spent this turn).`;
}

/**
 * Rope Wrangler (owner rework 2026-09-23): "cast Lasso. Repeat for every 10 Gold spent this turn" — the REPEAT
 * form (R-REPEAT-01), so the live text keeps the per-tick cast as printed (gilded: "twice") and appends how
 * many ticks land right now, `(×N)` with N = 1 + ⌊Gold spent this turn / perGold⌋ — Mother Moss's, Kringle's
 * and Rocket Power's house style — folded into the "Repeat …" sentence. Null while no repeat is owed (the
 * printed base is the whole truth). Generic over the `castSpell` effect with a `perGold` param.
 */
export function castSpellPerGoldText(cardId: string, goldSpentThisTurn: number, golden = false): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'castSpell' && (e.params as { perGold?: number } | undefined)?.perGold);
  if (!def || !eff) return null;
  const perGold = Math.max(1, Number((eff.params as { perGold?: number } | undefined)?.perGold ?? 10));
  const ticks = 1 + Math.floor(Math.max(0, goldSpentThisTurn) / perGold);
  if (ticks <= 1) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const live = `{{(×${ticks})}}`;
  const m = /(Repeat for every [^.]*?)(\.)(?!.*Repeat for every)/.exec(src);
  return m ? src.replace(m[0], `${m[1]} ${live}${m[2]}`) : `${src} ${live}`;
}

export interface StepProgress {
  current: number;
  total: number;
  /** When set, the counter renders THIS text instead of "current/total". Must stay a plain integer reading, never a word
   *  (owner 2026-10-22: "we dont want to show 'refreshes' etc in our counter text"). `current`
   *  still drives the keyed re-bump + the shop hide-at-0 gate, so keep it the value that changes per tick. */
  label?: string;
  /** QUEST (minion keyword): this counter is a Quest's tally. It counts up once and is gone when the Quest is paid, so
   *  `Card` plays the done flare as it leaves instead of the every-N step burst. */
  quest?: true;
  /** QUEST: the Quest on this copy is PAID. Nothing is drawn at rest (a done tally is gone); `Card` plays the done
   *  flare once, on the change from a live tally to this, and that is the only thing it is for. */
  done?: true;
  /** A TURN cadence (Bellringer Voss, Frontdrake, Money Maker, Stonehorn Archivist): `Card` draws this as pips
   *  (`TurnPips`) instead of the x/N text (R-TEXT-TURN-PIPS-01). From the engine's `endOfTurnCadenceCountdown`.
   *  `current` / `total` stay the old cyclic meter, so the step-proc burst still lands on the End of Turn it fires. */
  turns?: TurnCountdown;
  /** An AVENGE meter: `Card` draws `current` of `total` as a tally (`AvengeTally`) instead of x/N text
   *  (R-TEXT-AVENGE-TALLY-01). Cyclic like the text was: N of N on the death that fires, then 1. */
  avenge?: true;
  /** A GOLD SPEND meter: `Card` draws it as the filling plate (`GoldPlate`) instead of x/N text (R-TEXT-GOLD-PLATE-01).
   *  `current` of `total` is Gold spent toward the next fire, cyclic like the text was. */
  gold?: true;
  /** A PUMMEL damage meter: `Card` draws it as hit marks (`HitMarks`) instead of x/N text (R-TEXT-COUNTER-LOOKS-01). */
  pummel?: true;
  /** GOLD SPEND: the Gold in hand, set by the Shop caller, so the plate can show it is within reach. */
  goldHeld?: number;
}

/**
 * Discrete "X/N toward the next step / transform / proc" for the STEP-BASED scalers only — the cards whose
 * *ProgressText helpers above compute a countdown: Guel (per 4 spells), Flowing Monk (every N overflows),
 * Crypt Drake (every N attacks), Frontdrake / Money Maker (every N turns), Spirit Pup (transform at N spells),
 * Tara (ascend at N). Cyclic scalers count 1..N then wrap (matching Guel's "1/4 → 2/4 → 4/4 → 1/4"); the
 * one-time transform / ascend count up to and clamp at the threshold. Continuous accumulators (Kennelmaster,
 * Mama Bear, Sergeant, Grim, Squirl Scout, Trail Forager, …) have no threshold → null (no counter). Keys off
 * effect `do` names so it stays in lock-step with the text helpers and needs no per-id list.
 */
export function stepProgress(
  cardId: string,
  p: { spellProgress?: number; spiritTally?: number; summonBonus?: number; ascendProgress?: number; eotTick?: number; attackSeen?: number; avengeSeen?: number; bleedAttacks?: number; goldTick?: number; buyTick?: number; playTick?: number; shoutTick?: number; soldProgress?: number; grimoireCharged?: boolean; orbitTick?: number; rubyCastTick?: number; damageDealt?: number; goldSpentTurn?: number; /** Deep Bond held: a Mountainbond's meter counts to 5 (`goldSpentEvery`). */ deepBond?: boolean; highKing?: boolean; grevlinInc?: boolean; /** QUEST (minion keyword): this copy's counter, ONLY for a copy that tracks (undefined = no tally), and its paid mark. */ minionQuestProgress?: number; minionQuestDone?: boolean; minionQuestRolled?: MinionQuestDef; /** COMBAT: the body's End of Turn count, read ONLY by Bellringer Voss's armed gem. */ combatEotTick?: number },
): StepProgress | null {
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  const n = (v: unknown, d: number): number => (typeof v === 'number' ? v : d);
  const cyc = (v: number, total: number): StepProgress => ({ current: v <= 0 ? 0 : ((v - 1) % total) + 1, total });

  // QUEST (minion keyword, owner ask 2026-11-29: "quest minions need their tallies below them like avenge and other
  // counters"): the Quest's own counter, current / goal, on every surface that shows a step counter. Only for a copy
  // that TRACKS: the caller passes `minionQuestProgress` for the instance that owns its Quest and leaves it undefined
  // for a copy that does not (a Risen, Rebirth or summoned body, a card not on the board yet), which then shows none.
  // A paid Quest draws none either: it reports `done`, which `Card.tsx` uses only to play the done flare once as the
  // tally leaves. Counts up once and clamps at the goal, like Tara's ascend. First, so a Quest minion's tally is never hidden behind another meter; a copy
  // with no tally falls through to whatever other counter the card has.
  const mq = minionQuestDefOf(def, p);
  if (mq && p.minionQuestProgress !== undefined) {
    const total = Math.max(1, mq.goal.count);
    if (p.minionQuestDone) return { current: total, total, quest: true, done: true };
    return { current: Math.min(Math.max(0, p.minionQuestProgress), total), total, quest: true };
  }

  // Living Grimoire: the Shout meter toward its next charge (owner ask 2026-07-24 — 0/3 once SPENT, counting up
  // to 3). While CHARGED there is no counter at all (owner correction: a 3/3 read as a meter you still had to
  // fill, when in fact the card was ready) — the meter appears only once the charge is used, which is exactly
  // when it carries information.
  //
  // Because the counter now UNMOUNTS on recharge rather than landing on `total`, it can't drive Card's built-in
  // step-proc burst; the "ready again" flourish is fired separately in `Card` off the counter disappearing.
  const rearm = def.effects.find((e) => e.do === 'onBattlecryRearmGrimoire');
  if (rearm) {
    if (p.grimoireCharged) return null; // charged = ready = nothing to show
    const total = Math.max(1, n((rearm.params as { every?: number })?.every, 3));
    return { current: Math.min(p.shoutTick ?? 0, total), total };
  }

  if (def.effects.some((e) => e.do === 'spellCastBuffOthers')) return cyc(p.spellProgress ?? 0, 4); // Guel
  // Petah (owner 2026-12-10): Shop spells toward the next improve of its grant.
  const improving = def.effects.find((e) => e.do === 'onSpellCastBuffRandomTribe' && typeof (e.params as { improveEvery?: number } | undefined)?.improveEvery === 'number');
  if (improving) return cyc(p.spellProgress ?? 0, Math.max(1, n((improving.params as { improveEvery?: number }).improveEvery, 3)));
  // PUMMEL (X) — the DAMAGE meter ("Pummel (40): Get a Dwarven Ale. (Once per combat)" — Han Gover; "Pummel (6):
  // Gain 3 Gold next turn. (Once per combat)" — Goldvein): the running per-instance tally toward X. Tracker, not a
  // fraction in the text (owner 2026-09-11). The READING is core's `damageMeterReading` (owner rule 2026-09-19,
  // reaffirmed with the carry-over ruling 2026-09-21): the tally is LIFETIME and the badge prints progress toward
  // the NEXT payout, `total mod X`, on every surface — 47 reads 7/40 in the shop and in combat, a crossing lands
  // on 0/40, and nothing clamps at X/X (the count keeps growing past this fight's one payout).
  // DERIVED from core's `DAMAGE_METER_MARKERS` via `damageMeterOf` — never a hand-kept list of factory ids. The
  // list this replaced named three of the four markers and silently dropped Kobe's `dealtDamageGetRandomRuby`, so
  // Kobe's badge never showed (fix 2026-10-03, R-PUMMEL-BADGE-01). Any card whose marker joins the registry now
  // gets its badge on every surface with no edit here. The rendered-text lane mirrors this gate structurally
  // (`renderedText.test.tsx`'s `structuralSubject`), and `pummelBadge.test.ts` guards every printed Pummel.
  const dmgMeter = damageMeterOf(def);
  if (dmgMeter) return { ...damageMeterReading(p.damageDealt ?? 0, dmgMeter), pummel: true }; // drawn as hit marks
  // Astral Spellcore: every N Shop spells cast while on the board — the same per-copy `spellProgress` meter as
  // Guel, counting up; Avenge-style N/3 (owner 2026-09-11: the counter, never the text). Keyed on the effect's
  // SHAPE (a `spellCast` watcher with an `every` cadence and a `tribe` payout) rather than its factory id on
  // purpose: the rendered-text lanes derive their live-TEXT subjects from the id literals in this file, and this
  // card's live surface is the counter, not its text.
  const everyN = def.effects.find((e) => e.on === 'spellCast' && typeof (e.params as { every?: unknown } | undefined)?.every === 'number' && typeof (e.params as { tribe?: unknown } | undefined)?.tribe === 'string');
  if (everyN) return cyc(p.spellProgress ?? 0, Math.max(1, n((everyN.params as { every?: number })?.every, 3)));
  // SPIRIT-PLAYED tallies — Festival Keeper (every 3 Spirits → a spell) and Aspect (improves every 3 triggers).
  // Owner ruling 2026-09-11: "festival keeper's tracker (and all trackers like this) should use the avenge
  // tally that we use, and not track on the card." So the per-instance `spiritTally` drives THIS counter,
  // N/every cyclic like Avenge, and the printed text carries no fraction. Keyed on the effect SHAPE (an
  // `onTribePlayed` watcher with an `every` cadence), the same reason as Astral Spellcore above.
  const tribeEvery = def.effects.find((e) => e.on === 'onTribePlayed' && typeof (e.params as { every?: unknown } | undefined)?.every === 'number');
  if (tribeEvery) return cyc(p.spiritTally ?? 0, Math.max(1, n((tribeEvery.params as { every?: number })?.every, 3)));
  const monk = def.effects.find((e) => e.do === 'overflowBuffRandom');
  if (monk) return cyc(p.summonBonus ?? 0, Math.max(1, n((monk.params as { improveEvery?: number })?.improveEvery, 5)));
  // Frack Attack (owner 2026-10-22): its "Repeat after 3 friendly attacks" meter (`attackSeen`, per combat), N/3.
  const frack = def.effects.find((e) => e.do === 'friendlyAttacksPlayRubiesSelf');
  if (frack) return cyc(p.attackSeen ?? 0, Math.max(1, n((frack.params as { every?: number })?.every, 3)));
  // Charlie (Season 1): "After 4 minions attack, this attacks." The per-combat `attackSeen` meter (every OTHER swing,
  // either side), N/4, as Frack Attack's. The combat replay mirrors the sim's tick (`countsAnyAttacks`).
  const charlie = def.effects.find((e) => e.do === 'anyAttacksAttackNow');
  if (charlie) return cyc(p.attackSeen ?? 0, Math.max(1, n((charlie.params as { every?: number })?.every, 4)));
  const crypt = def.effects.find((e) => e.do === 'onAllyAttackBuffAll');
  if (crypt) return cyc(p.attackSeen ?? 0, Math.max(1, n((crypt.params as { every?: number })?.every, 2)));
  // Frontdrake / Money Maker / Vineweaver: cadence ticks at END OF TURN, so it's a SHOP-phase counter —
  // `eotTick` is undefined in combat (Unit.tsx passes no eotTick), where the cadence is irrelevant, so we
  // return null there (no combat counter), mirroring `goldSpent` below. The recruit path always passes it.
  const cadence = def.effects.find((e) => e.on === 'endOfTurn' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (cadence) {
    // COMBAT (R-VOSS-ARMED-01): every cadence minion's gem shows there too, filled while ARMED (its combat End of Turn
    // fires only then).
    if (p.eotTick === undefined && p.combatEotTick !== undefined) {
      const e = Math.max(1, n((cadence.params as { every?: number })?.every, 2));
      return { ...cyc(p.combatEotTick, e), turns: { period: e, turnsLeft: eotArmed(p.combatEotTick, e) ? 0 : 1 } };
    }
    // THE CADENCE GEM (owner 2026-12-03, R-TEXT-TURN-PIPS-01): grey on a turn it does not fire, gold and pulsing on the
    // turn whose End of Turn fires it. The countdown is the engine's (`endOfTurnCadenceCountdown`, the factories' rule).
    // `current` / `total` keep the cyclic meter so the step-proc burst still lands as it fires. Shop only: combat passes
    // no `eotTick`, and the gem does not show there (owner 2026-12-03: "this pill does not need to stay in combat").
    if (p.eotTick === undefined) return null;
    const every = Math.max(1, n((cadence.params as { every?: number })?.every, 3));
    return { ...cyc(p.eotTick, every), turns: endOfTurnCadenceCountdown(p.eotTick, every) };
  }
  // CELESTIAL Orbit (N) / "after N Orbits" (audit 2026-08-06 — Star Cartographer, Worldseed Gardener,
  // Orrery, Astral Shopkeeper shipped with a bare cadence and no counter). `orbitTick` is the per-instance
  // meter the sim keeps (0..N-1, reset on payout), a SHOP-phase accrual: undefined in combat (nothing is
  // played there), where we show no counter — same rule as the End-of-Turn cadences below.
  const orbit = def.effects.find((e) => (e.on === 'orbit' || e.on === 'orbitFired') && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (orbit) {
    if (p.orbitTick === undefined) return null;
    return cyc(p.orbitTick, Math.max(1, n((orbit.params as { every?: number }).every, 3)));
  }
  // Avenge (Solaris, Soulsman, Bone Taxer, Brood Matron, …): the Avenge re-fires every N FRIENDLY deaths (the sim
  // gates on `count % threshold === 0`), so it's a cyclic 1..N counter driven by that side's running death tally.
  // Shows on the board too (`avengeSeen` is undefined outside a fight → 0/N), so a shop unit advertises its Avenge
  // threshold; it ticks up in combat as your units die.
  const avenge = def.effects.find((e) => e.on === 'avenge');
  // Drawn as a TALLY (`AvengeTally`, R-TEXT-AVENGE-TALLY-01): one mark per death needed, filling as they land.
  if (avenge) return { ...cyc(p.avengeSeen ?? 0, Math.max(1, n((avenge.params as { count?: number })?.count, 2))), avenge: true };
  // Bloodbinder: the armed Bleed fires every N GLOBAL combat attack swings (either side). Shows 0/N on the board, ticks in combat.
  const bleed = def.effects.find((e) => e.do === 'scArmBleed');
  if (bleed) return cyc(p.bleedAttacks ?? 0, Math.max(1, n((bleed.params as { every?: number })?.every, 4)));
  // Gold-meter payoffs re-fire every N Gold SPENT while on the board (the `goldTick` meter). SHOP-phase —
  // `goldTick` is a recruit accrual (undefined in combat, where no Gold is spent), so it shows on the shop board.
  const goldSpent = def.effects.find((e) => e.on === 'goldSpent' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (goldSpent) return p.goldTick === undefined ? null : { ...cyc(p.goldTick, goldSpentEvery(cardId, Math.max(1, n((goldSpent.params as { every?: number })?.every, 7)), !!p.deepBond, !!p.highKing)), gold: true };
  // Rope Wrangler (any End-of-Turn `castSpell` with a `perGold` repeat): "Repeat for every 10 Gold spent this turn".
  // The readout under the minion is the turn's Gold spent toward the NEXT repeat, N/10, cyclic like the gold
  // meter above (owner ask 2026-10-13: "needs a gold spent counter under him in recruit phase"). Read off the run's
  // `goldSpentThisTurn`, so it is a SHOP-phase readout: combat passes no `goldSpentTurn` and shows none. The text
  // already prints the live tick count (`castSpellPerGoldText`); this is the at-a-glance progress beside it.
  const perGold = def.effects.find((e) => e.on === 'endOfTurn' && e.do === 'castSpell' && typeof (e.params as { perGold?: unknown } | undefined)?.perGold === 'number');
  if (perGold) {
    if (p.goldSpentTurn === undefined) return null; // combat: no Gold is spent mid-fight
    const step = cyc(Math.max(0, p.goldSpentTurn), Math.max(1, n((perGold.params as { perGold?: number }).perGold, 10)));
    return { ...step, label: `${step.current}/${step.total}`, gold: true }; // drawn as the Gold plate (R-TEXT-GOLD-PLATE-01); the label is the text fallback
  }
  // Hot Hands (Cascades, 2026-11-29): "Every 4th Ruby you cast from your hand", counted per copy while it stands
  // on the board (its own `rubyCastTick`), N/4. A Shop accrual: combat passes no tick (no Ruby is cast from hand
  // mid-fight) and shows none. Keyed on the effect SHAPE (a passive marker with an `every` cadence and a `tribe`), the
  // Astral Spellcore reason: this card's live surface is the counter, not its text.
  const handRuby = def.effects.find((e) => e.on === 'passive' && typeof (e.params as { every?: unknown } | undefined)?.every === 'number' && typeof (e.params as { tribe?: unknown } | undefined)?.tribe === 'string');
  if (handRuby) return p.rubyCastTick === undefined ? null : cyc(p.rubyCastTick, Math.max(1, n((handRuby.params as { every?: number })?.every, 4)));
  // Gemgorge Fiend: its Consume re-fires every N spell+Ruby casts witnessed WHILE ON THE BOARD — a
  // per-instance meter (`rubyCastTick`), so a freshly bought copy reads 0/3 instead of inheriting the run.
  const rubyCast = def.effects.find((e) => e.on === 'rubyCast');
  if (rubyCast) return cyc(p.rubyCastTick ?? 0, Math.max(1, n((rubyCast.params as { every?: number })?.every, 3)));
  // Korok / Banksly: their payoff re-fires every N cards BOUGHT while on the board (the `buyTick` meter) —
  // the buy-count sibling of the Gold meter, likewise a shop-phase accrual (undefined in combat).
  const bought = def.effects.find((e) => e.on === 'cardsBought' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (bought) return p.buyTick === undefined ? null : cyc(p.buyTick, Math.max(1, n((bought.params as { every?: number })?.every, 4)));
  // Hellrider: the REFRESH meter. Its tally rides `eotTick` (see `onShopRefreshGainRightmostShopStats`), so this branch
  // must come before the End-of-Turn cadence one would otherwise claim that field — the two are different
  // triggers sharing one counter.
  const refreshed = def.effects.find((e) => e.on === 'shopRefreshed' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (refreshed) {
    if (p.eotTick === undefined) return null; // combat: refreshes are irrelevant
    // Rosey / Hellrider: the plain integer N/every, counting Refreshes UP (owner 2026-10-22: "change rosey to our typical
    // x/3 setup. we dont want to show 'refreshes' etc in our counter text"). Was a worded "1 Refresh" countdown.
    return cyc(p.eotTick, Math.max(1, n((refreshed.params as { every?: number })?.every, 4)));
  }
  // Runic Archivist: the minions-SOLD meter. Its tally already rides the card as `soldProgress`, and the
  // printed text already counts down — but with no counter the card gave no at-a-glance read of how close the
  // payoff was, which every other every-N card on the board has (owner ask 2026-08-04).
  //
  // Unlike the meters above, `soldProgress` is stored ALREADY REDUCED (`% every`, see `minionSoldGrantSpell`),
  // so it is used directly rather than through `cyc` — wrapping a pre-wrapped value would turn a fresh 0 into
  // a phantom reading. A shop-phase accrual, so no counter in combat, matching the gold/buy/play meters.
  const sold = def.effects.find((e) => e.on === 'minionSold' && (e.params as { count?: number } | undefined)?.count !== undefined);
  if (sold) {
    if (p.soldProgress === undefined) return null; // combat: you cannot sell mid-fight
    const total = minionSoldEvery(cardId, Math.max(1, n((sold.params as { count?: number })?.count, 5)), !!p.grevlinInc);
    return { current: p.soldProgress % total, total };
  }
  // Mountainbond: the cards-PLAYED meter (`playTick`), the twin of the buy meter above. Added with the
  // `cardsPlayed` event (2026-07-29) — without this branch its "after you play 8 cards" printed a static 8 with
  // no indication of progress, which is exactly what the live-value rule forbids.
  const played = def.effects.find((e) => e.on === 'cardsPlayed' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (played) return p.playTick === undefined ? null : cyc(p.playTick, Math.max(1, n((played.params as { every?: number })?.every, 8)));
  // Any "every N SPELLS" card — Baal's Demon consume (every 2), High King Mykel's adjacent-Shout trigger
  // (every 8). Rides the per-instance `spellProgress` meter the factories tick. Written GENERICALLY, keyed on
  // the trigger + an `every` param rather than on a card id, so the next every-N-spells card gets its counter
  // for free; before this branch existed BOTH of these printed a static threshold with no sign of progress,
  // which is exactly what the live-value rule forbids. Guel is unaffected — its own `spellCastBuffOthers`
  // branch is matched earlier.
  const perSpell = def.effects.find((e) => e.on === 'spellCast' && (e.params as { every?: number } | undefined)?.every !== undefined);
  if (perSpell) return cyc(p.spellProgress ?? 0, Math.max(1, n((perSpell.params as { every?: number })?.every, 2)));
  const pup = def.effects.find((e) => e.do === 'spellCastTransform');
  if (pup) { const at = Math.max(1, n((pup.params as { at?: number })?.at, 10)); return { current: Math.min(p.spellProgress ?? 0, at), total: at }; }
  if (def.ascendAt && def.ascendInto) { const at = def.ascendAt; return { current: Math.min(p.ascendProgress ?? 0, at), total: at }; }
  return null;
}

/**
 * Mage-Pup: its Shout casts whatever spell Moonhowl Mentor TAUGHT it, so the printed line must name that
 * spell's actual rule rather than the placeholder "cast the spell this was taught" — which tells the player
 * nothing about what clicking it will do (owner 2026-07-24). The spell id rides on the instance
 * (`taughtSpellId`), so this can only resolve for a real Pup in hand / on the board; an untaught token (or a
 * Compendium preview, which has no instance) falls back to the printed text.
 *
 * `spellText` is the taught spell's OWN live text, passed in already resolved — the Pup inherits the spell's
 * scaling (spell power, per-turn escalation, …) rather than restating a stale base, per the live-text rule.
 */
export function taughtSpellText(cardId: string, taughtSpellId: string | undefined, spellText: string): string | null {
  if (cardId !== 'b2_magepup' || !taughtSpellId) return null;
  const spell = CARD_INDEX[taughtSpellId];
  if (!spell?.spell) return null;
  // Name the spell as well as its rule: the name is how the player recognises what they bought, and the rule
  // is what it does. Mirrors how the shop reads a spell.
  return `**Shout:** cast **${spell.name}**. ${spellText}`;
}

/**
 * Sunmane Herald: a rally carrier grants its printed base PLUS everything it has accumulated, so the printed
 * "+3" understates it the moment the buff has spread. Prints what this body will actually grant next, green via
 * `{{…}}` once it exceeds the base — the live-text rule applied to a value that lives on the combat instance.
 *
 * Returns null in the shop (nothing accumulated yet), so that falls back to the printed text.
 */
export function rallySpreadText(cardId: string, golden: boolean, rallySpreadAtk?: number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'rallySpreadTribeBuff');
  if (!eff || !rallySpreadAtk) return null;
  const base = ((eff.params as { attack?: number } | undefined)?.attack ?? 3) * (golden ? 2 : 1);
  const grant = base + rallySpreadAtk; // what the next rally attack actually hands out
  const src = golden ? (def!.goldenText ?? def!.text) : def!.text;
  return src.replace(`+${base} Attack`, `{{+${grant} Attack}}`);
}

/**
 * SET 3 SPIRITS — the live line for every Spirit whose number moves (the hard rule: a card prints what it does
 * NOW). One helper, keyed by id, so the shop / hand / Discover chain and the combat chain read one truth:
 *  - the Revelers print the SHARED Reveler value (Flame → Attack, Tide → Health, Grove → both; golden 2X);
 *  - Festival Luminary prints +(1 + X) on both stats;
 *  - Aspect prints its current grant (its countdown, and Festival Keeper's whole tracker, live on the step
 *    counter instead — owner 2026-09-11); Forest Colossus the Spirits it has counted; Nurturer and Kindled
 *    Sprite the Spirits played this turn; Old Timber its base +3/+2 grown per Spirit counted. Null when the printed
 *    base is already exact.
 */
export function spiritText(
  cardId: string, golden: boolean,
  p: { revelerX?: number; revelerExtra?: { attack: number; health: number }; spiritTally?: number; spiritsPlayed?: number; spiritDiscount?: number; onBoard?: boolean },
): string | null {
  const g = golden ? 2 : 1;
  const x = Math.max(1, p.revelerX ?? 1);
  // Rune of the Traveling Festival: "your Revelers grant an additional +2/+2" is a FLAT add on top of the shared
  // value (golden doubles the value, never the extra; one +2/+2 however many copies are held), exactly as
  // `revelerSell` pays it (owner 2026-10-23: "their value should just gain that one-time +2 to it").
  const exA = p.revelerExtra?.attack ?? 0, exH = p.revelerExtra?.health ?? 0;
  const tally = p.spiritTally ?? 0;
  const played = p.spiritsPlayed ?? 0;
  const live = (n: number | string): string => `{{${n}}}`;
  switch (cardId) {
    case 'sp3_flamereveler': return x * g > g || exA > 0 ? `**Sell:** give your Spirits **${live(`+${x * g + exA} Attack`)}**, then increase that by 1.` : null;
    case 'sp3_tidereveler': return x * g > g || exH > 0 ? `**Sell:** give your Spirits **${live(`+${x * g + exH} Health`)}**, then increase that by 1.` : null;
    case 'sp3_grovereveler': return x * g > g || exA > 0 || exH > 0 ? `**Sell:** give your minions **${live(`+${x * g + exA}/+${x * g + exH}`)}**, then increase that by 1.` : null;
    case 'sp3_luminary': {
      const v = (1 + x) * g;
      return `**Shout:** give **3** random Spirits **${live(`+${v}/+${v}`)}** (+${g}/+${g} plus ${golden ? 'twice ' : ''}your **Reveler** bonus).`;
    }
    // Festival Keeper: its progress toward the next spell is the STEP COUNTER (`stepProgress`, Avenge-style),
    // never a fraction in the text — owner ruling 2026-09-11. The printed base line is already exact.
    case 'sp3_aspect': {
      // The live GRANT stays in the text (the hard live-value rule); the "N more" countdown moved to the step
      // counter with Festival Keeper's (owner ruling 2026-09-11), so the sentence states the cadence, not the count.
      // Owner handoff 2026-09-18: a +2/+2 step ("+2/+2 … Improves every 3 times this triggers").
      const every = 3;
      const step = 2 * g;
      const level = 1 + Math.floor(tally / every);
      const v = level * step;
      return level > 1 ? `When you play a Spirit, give **3** random Spirits **${live(`+${v}/+${v}`)}**. Improves every **${every}** times this triggers.` : null;
    }
    case 'sp3_treasurer': {
      // The banked discount is the card's whole live value (owner 2026-09-12: "festival treasurer being active
      // should show the discounted price on spirits" — the coin shows it; the card says how much is banked).
      const off = p.spiritDiscount ?? 0;
      return off > 0 ? `Whenever you **Sell** a **Reveler**, your next Spirit costs **${g}** less this turn. ${live(`Next Spirit: −${off} Gold`)}` : null;
    }
    case 'sp3_forestcolossus': {
      // Owner handoff 2026-09-18: a base +3/+2 that improves by +3/+2 per Spirit played since this was played —
      // (1 + tally) steps. Off the board nothing has been counted yet, so the printed base stands.
      if (!p.onBoard || tally <= 0) return null;
      const steps = 1 + tally;
      return `**Start of Combat:** give your Spirits **${live(`+${3 * steps * g}/+${2 * steps * g}`)}**. Improves for every Spirit played.`;
    }
    case 'sp3_nurturer':
      return played > 0 ? `**End of Turn:** give a random Spirit **+${3 * g}/+${4 * g}**. Repeat for every Spirit played this turn ${live(`(×${1 + played})`)}.` : null;
    case 'sp3_kindled':
      // Owner handoff 2026-09-18: PERMANENT; the live value is the total it will gain on its next Rally right now.
      return played > 0 ? `**Rally:** gain **${live(`+${played * g} Attack`)}** permanently (+${g} for every Spirit played this turn).` : null;
    default: return null;
  }
}

/** Does the card PRINT Rise itself — the keyword on its def, or its text opening with a bold keyword run that
 *  names Rise ("**Rise.** …", "**Taunt. Rise.**")? A card that merely GIVES Rise ("give a minion **Rise**")
 *  does not count. */
function printsRise(cardId: string): boolean {
  const def = CARD_INDEX[cardId];
  if (!def) return false;
  return def.keywords.includes('R') || /^\*\*[^*]*\bRise\b/.test(def.text);
}

/**
 * GRANTED RISE (owner ask 2026-09-26: "do you think we should add Rise as text when a minion is given it? i think
 * so"). A minion that HAS Rise right now (keyword `R` on this instance: Lord of the Risen's Undying, Last Stand, a
 * Shout/Echo grant, Ancient of Death regaining it) but whose printed card does not, ENDS its text with
 * "**Rise.**" in the same bold keyword style printed Rise cards use (at the end, so the card's own mechanic keeps
 * the lead and its pill). Driven by the instance's CURRENT keywords, so
 * a spent Rise (the minion already Rose this fight) drops it and a regained one brings it back. A card with no
 * text reads just "**Rise.**". Spells never carry it.
 */
export function withGrantedRise(cardId: string, text: string, keywords: readonly string[] | undefined): string {
  if (!keywords?.includes('R')) return text;
  const def = CARD_INDEX[cardId];
  if (!def || def.spell || def.ruby || printsRise(cardId)) return text;
  // At the END (owner 2026-09-26): "show it at the end so it doesn't replace the minion's main mechanic pill ...
  // it is a granted effect". The card's own mechanic keeps the lead (and its glossary pill).
  return text.trim() ? `${text.trimEnd()} **Rise.**` : '**Rise.**';
}

/** The granted keywords with NO mark on the card body (Rise has its veil, Taunt its frame, Ward its glass, …; these
 *  have none), so a granted one would be invisible. Each ends the text in the bold keyword style, after any Rise. */
const UNMARKED_GRANTS: ReadonlyArray<readonly [Keyword, string]> = [['CR', 'Critical Strike'], ['EG', 'Engraved']];

/**
 * GRANTED KEYWORDS (owner 2026-11-16, R-DISCOVER-PREVIEW-01: Keshi × War's keyword "should SHOW"). `withGrantedRise`,
 * plus a granted Critical Strike / Engraved the printed card does not have (no body mark shows them) ending the text as
 * "**Critical Strike.**" / "**Engraved.**". Driven by the instance's CURRENT keywords, like Rise. Spells never carry it.
 */
export function withGrantedKeywords(cardId: string, text: string, keywords: readonly string[] | undefined): string {
  const out = withGrantedRise(cardId, text, keywords);
  const def = CARD_INDEX[cardId];
  if (!keywords?.length || !def || def.spell || def.ruby) return out;
  let t = out;
  for (const [k, name] of UNMARKED_GRANTS) {
    if (!keywords.includes(k) || def.keywords.includes(k) || new RegExp(String.raw`^\*\*[^*]*\b${name}\b`).test(def.text)) continue;
    t = t.trim() ? `${t.trimEnd()} **${name}.**` : `**${name}.**`;
  }
  return t;
}

/**
 * SET 4 — a WHISPER GRANTER (Galas, Tolan) prints its Whisper's CURRENT value in place (the live-text rule, owner
 * 2026-10-13: "played on turn 10 it shows the current value, e.g. +16/+16"): the same `whisperValue` the cast reads,
 * x2 when Gilded, green when it moved off the printed base; a stepping Whisper (Tome) adds its countdown. Null for any
 * other card. Player-scoped run tallies: an enemy body (no run) passes nothing and so reads its printed base.
 */
/**
 * WHALOO (Set 3, owner 2026-10-14): "When a Dragon attacks, cast Runebind on it. (3 times per combat)". It names the
 * Whisper it casts (the sanctioned named-spell exception: Runebind's hover preview prints its live value), and its cap
 * counts DOWN live in combat ("(2 left this combat)", green) once it has cast. In the Shop (no `used`) it prints as
 * written. Null for any other card.
 */
export function whisperCasterText(cardId: string, golden: boolean, used: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'onDragonAttackCastWhisper');
  if (!def || !eff) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  if (!used) return src;
  const cap = Number(eff.params?.perCombat ?? 3);
  return src.replace(`**(${cap} times per combat)**`, `{{(${Math.max(0, cap - used)} left this combat)}}`);
}

export function whisperGranterText(cardId: string, golden: boolean, run: { spellsCast?: number; rubyCasts?: number; whisperImprove?: Record<string, number>; whisperTick?: number }): string | null {
  const def = CARD_INDEX[cardId];
  const grant = def?.effects.find((e) => e.do === 'grantWhisper');
  // Hatcher (2026-10-15): "Get a random Tier N Dragon. Improves every turn." N = the tier its Whisper gets right now.
  if (def && grant?.params?.tierStep === true) {
    const src = golden ? (def.goldenText ?? def.text) : def.text;
    const tier = hatcherTier({ whisperTick: run.whisperTick });
    return tier > 1 ? src.replace('**Tier 1**', `{{Tier ${tier}}}`) : src;
  }
  const wid = typeof grant?.params?.cardId === 'string' ? grant.params.cardId : '';
  const w = wid ? CARD_INDEX[wid] : undefined;
  if (!def || !w) return null;
  const eff = w.effects.find((e) => e.do === 'whisperBuffTarget');
  const p = (eff?.params ?? {}) as { attack?: number; health?: number; perSpells?: number };
  const g = golden ? 2 : 1;
  const baseA = Number(p.attack ?? 1) * g, baseH = Number(p.health ?? 1) * g;
  const tallies = { spellsCast: run.spellsCast ?? 0, rubyCasts: run.rubyCasts ?? 0, whisperImprove: run.whisperImprove };
  const v = whisperValue(tallies, w);
  const a = v.attack * g, h = v.health * g;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  // The live value is the plain green `{{…}}` marker, never nested in bold: a bold span wears the keyword glow, which
  // washes the green out (owner 2026-10-13: "the green text is clear / green from being buffed").
  let text = a !== baseA || h !== baseH ? src.replace(`**+${baseA}/+${baseH}**`, `{{+${a}/+${h}}}`) : src;
  const toNext = whisperSpellsToNext(tallies, w);
  if (toNext !== undefined) text = text.replace(/spells cast this game\.$/, `spells cast this game, {{${toNext} to go}}.`);
  return text;
}

/**
 * BROOD MATRON (owner 2026-11-22, R-BROOD-01): "Avenge (2): Summon an Imp ... (Max 3 Imps per combat.)". In combat the
 * cap counts DOWN live, "(2 Imps left this combat)", green, once this body's Avenge has summoned. The engine's count
 * (`avengeBuffImps` on `bredCount`) is a pure function of this body's Avenge count: every `count` friendly deaths
 * it summons `summon` Imps (x2 gilded) until `max` (x2 gilded) are spent, and both restart on a Rise / Rebirth
 * return. `avengeSeen` is that count from the replay; undefined / too few deaths = the printed text (the Shop, or
 * before its first Avenge). Null for a card with no capped Avenge summon.
 */
export function avengeSummonCapText(cardId: string, golden: boolean, avengeSeen: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'avengeBuffImps' && Number(e.params?.max ?? 0) > 0);
  if (!def || !eff) return null;
  const g = golden ? 2 : 1;
  const every = Math.max(1, Number(eff.params?.count ?? 3));
  const cap = Number(eff.params?.max) * g;
  const used = Math.min(cap, Math.floor((avengeSeen ?? 0) / every) * Number(eff.params?.summon ?? 0) * g);
  if (used <= 0) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const left = cap - used;
  return src.replace(`(Max ${cap} Imps per combat.)`, `{{(${left} ${left === 1 ? 'Imp' : 'Imps'} left this combat)}}`);
}

/**
 * IMMUNE IGGY (Set 3, 2026-10-15): "Immune while attacking. (Twice per combat)" — in combat its cap counts down LIVE,
 * one per swing (the sim spends one immune swing per attack, Bounty Bot's counter). `attacks` = this body's swings so
 * far this fight (the replay's count); undefined / 0 = the printed text (the Shop, or before its first swing).
 */
export function attackImmuneText(cardId: string, golden: boolean, attacks: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  if (!def?.attackImmuneTurns || def.attackImmuneAlways) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const cap = golden && def.attackImmuneTurnsGilded ? def.attackImmuneTurnsGilded : def.attackImmuneTurns;
  // BOUNTY BOT prints its cap inline ("Immune while attacking (first **2** attacks each combat)"). In combat that
  // count goes live too (owner 2026-10-18, the immune-shield pass: the card shows the remaining uses); before its
  // first swing it stays on the rest of the chain, exactly as before.
  const inline = /\(first \*\*\d+\*\* attacks each combat\)/.exec(src);
  if (inline) return attacks ? src.replace(inline[0], `{{(${Math.max(0, cap - attacks)} left this combat)}}`) : null;
  // Otherwise only a card that prints its cap as "(Twice per combat)" / "(N times per combat)".
  const m = /\*\*\((?:Twice|\d+ times) per combat\)\*\*/.exec(src);
  if (!m) return null;
  if (!attacks) return src;
  return src.replace(m[0], `{{(${Math.max(0, cap - attacks)} left this combat)}}`);
}

/**
 * HUM (Set 3, 2026-10-15): "The first Whisper cast on this each turn is permanent." Once it has kept a Whisper this turn,
 * the text says how many keeps are left (live, green). Null for every other card.
 */
export function humKeepText(cardId: string, golden: boolean, kept: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'whisperKeepOnThis');
  if (!def || !eff) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  if (!kept) return src;
  const cap = (typeof eff.params?.count === 'number' ? eff.params.count : 1) * (golden ? 2 : 1);
  return `${src} {{(${Math.max(0, cap - kept)} left this turn)}}`;
}

/**
 * DUOS-ONLY CARDS (batch A): a "(Once per turn)" / "(Twice per turn)" team trigger (Galfagan, Hippie Hulk, Bratworst
 * Buck) counts down LIVE once it has fired this turn: the printed cap becomes "(N left this turn)" in green. `uses` = this
 * copy's uses this turn (`BoardCard.duosUses`, cleared at the turn boundary); 0 / undefined = the printed text. Null for
 * every card without a Duos per-turn cap.
 */
export function duosTurnCapText(cardId: string, golden: boolean, uses: number | undefined): string | null {
  const def = CARD_INDEX[cardId];
  if (!def?.duos) return null;
  const eff = def.effects.find((e) => (typeof e.params?.perTurn === 'number' && e.params.perTurn > 0) || e.params?.oncePerTurn === true);
  if (!eff) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  if (!uses) return src;
  const cap = typeof eff.params?.perTurn === 'number' ? eff.params.perTurn : 1;
  const m = /\*\*\((?:Once|Twice|\d+ times) per turn\)\*\*/.exec(src);
  if (!m) return src;
  return src.replace(m[0], `{{(${Math.max(0, cap - uses)} left this turn)}}`);
}

/** SEED (Gardener's Whisper, Set 3 2026-10-15): the granted Drake Pup Echo a body carries, as a blue note with its
 *  stack count (owner: "Echo: Summon a 3/3 Drake Pup with Taunt (x12)"). Empty for 0 stacks. */
export function seedEchoNote(stacks: number | undefined): string {
  if (!stacks || stacks <= 0) return '';
  return `[[Echo: Summon a 3/3 Drake Pup with Taunt${stacks > 1 ? ` (x${stacks})` : ''}.]]`;
}

/** The keyword a granted summon Echo's token gets, as cards print it. */
const ECHO_TOKEN_KEYWORD: Readonly<Record<string, string>> = {
  T: 'Taunt', DS: 'Ward', RW: 'Resilient Ward', V: 'Execute', W: 'Flurry', R: 'Rise', RB: 'Rebirth', C: 'Cleave',
  RC: 'Ricochet', ST: 'Stealth', IMM: 'Immune', CR: 'Critical Strike', RL: 'Rally', SL: 'Slaughter', CH: 'Charge', DY: 'Decoy',
};
const pluralName = (name: string): string => (/[^aeiou]y$/i.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`);

/**
 * GRANTED SUMMON ECHOES (owner report 2026-12-01, R-TEXT-GRANTED-ECHO-01: "this sea urchin has the echo summon a baby t
 * rex from beetle - it needs this shown"): every grafted / copied `deathrattleSummon` Echo a body carries beyond its
 * print (a Runic Beetle's), as a blue note in the Seed note's style: "Echo: Summon a T-Rex Baby with Taunt." A Gilded
 * graft names the Gilded token; identical Echoes fold into one note with "(x2)"; different ones each print. Takes the
 * entries `grantedEchoSummonOf` resolved (Shop: from `grantedEffects` / `copiedEcho`; combat: the snapshot's
 * `grantedEchoSummons`), so both chains print the same words. Empty for none.
 */
export function grantedEchoSummonNote(echoes: readonly GrantedEchoSummon[] | undefined): string {
  if (!echoes?.length) return '';
  const groups: { g: GrantedEchoSummon; n: number }[] = [];
  for (const g of echoes) {
    const hit = groups.find((x) => x.g.tokenId === g.tokenId && x.g.count === g.count && !!x.g.gilded === !!g.gilded && x.g.keyword === g.keyword);
    if (hit) hit.n++;
    else groups.push({ g, n: 1 });
  }
  return groups.map(({ g, n }) => {
    const base = CARD_INDEX[g.tokenId]?.name ?? g.tokenId;
    const name = g.gilded ? `Gilded ${base}` : base;
    const what = g.count > 1 ? `${g.count} ${pluralName(name)}` : `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
    const kw = g.keyword ? ECHO_TOKEN_KEYWORD[g.keyword] : undefined;
    return `[[Echo: Summon ${what}${kw ? ` with ${kw}` : ''}${n > 1 ? ` (x${n})` : ''}.]]`;
  }).join(' ');
}

/**
 * WAR COLT (`rallyBuffHandTribePerTribePlayedTurn`, owner 2026-12-11): "Rally: give a Beast in your hand +2/+2
 * permanently for every Beast you played this turn". The "for every" LUMP form (R-REPEAT-01), so the printed rate stays
 * and the ONE grant its next Rally lands right now is appended green, Humphry's and Cinderchef's house style:
 * `(+2N/+2N)`, N = Beasts played this turn (`playedOf`, the count Fetch's Treat Bag reads; golden doubles the rate).
 * Printed at zero too ("(+0/+0)"): the card gives nothing until a Beast has been played this turn, and the text says
 * so. Null for every other card. (Until 2026-12-11 it counted Beasts played this game, from the run tally.)
 */
export function warColtText(cardId: string, golden: boolean, playedOf: (tribe: Tribe) => number): string | null {
  const def = CARD_INDEX[cardId];
  const eff = def?.effects.find((e) => e.do === 'rallyBuffHandTribePerTribePlayedTurn');
  if (!def || !eff) return null;
  const grant = warColtGrant(eff.params, golden, playedOf((typeof eff.params?.tribe === 'string' ? eff.params.tribe : 'beast') as Tribe));
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  return `${src} {{(+${grant.attack}/+${grant.health})}}`;
}

/** How many times a "give. Repeat for every <tribe> you played this turn" Equipment lands right now: 1 + plays. The
 *  tribe it counts, or null for an Equipment of another shape. Shared by the granting card's text and the slot's. */
export function equipRepeatTribe(effectId: string | undefined, params: Record<string, unknown> | undefined): Tribe | null {
  return effectId === 'equipmentBuffTribeTargetPerPlayed' && typeof params?.tribe === 'string' ? (params.tribe as Tribe) : null;
}

/**
 * FETCH (Equip Treat Bag, `equipmentBuffTribeTargetPerPlayed`, Cascades Beasts, owner 2026-11-29): "give a friendly
 * Beast +4/+3. Repeat for every Beast you played this turn": the REPEAT form (R-REPEAT-01), so the per-tick rate stays
 * as printed and how many times it lands right now is folded into the Repeat sentence, `(xN)` with N = 1 + Beasts
 * played this turn (Rocket Power's and Mother Moss's house style), once a Beast has been played; null before (the
 * printed text is the whole truth). Generic over any card whose Equipment has this shape.
 */
export function equipRepeatPerPlayedText(cardId: string, golden: boolean, played: (tribe: Tribe) => number): string | null {
  const def = CARD_INDEX[cardId];
  const eq = equipmentOf(def);
  const tribe = equipRepeatTribe(eq?.effectId, eq?.params);
  if (!def || !tribe) return null;
  const n = Math.max(0, played(tribe));
  if (n <= 0) return null;
  const src = golden ? (def.goldenText ?? def.text) : def.text;
  const live = `{{(\u00d7${1 + n})}}`;
  const m = /(Repeat for every [^.]*?)(\.)(?!.*Repeat for every)/.exec(src);
  return m ? src.replace(m[0], `${m[1]} ${live}${m[2]}`) : `${src} ${live}`;
}
