import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { liveCardText, type LiveTextParams } from './instView';

// Minimal all-zero params — the shape a combat ENEMY minion (no run economy) or a fresh preview passes. Per-card
// tests override just the fields that card needs, so each assertion isolates one live value.
const base: LiveTextParams = {
  tier: 1, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};

describe('liveCardText — the single source of truth shared by shop + combat', () => {
  it('resolves Trail Forager’s live sell value from a carried sellBonus (the owner’s example)', () => {
    // Sells for 3g + 1g per Beast played. sellBonus 4 → 7g, greened. This is what combat now shows on mouseover
    // (sellBonus is carried into the snapshot), where it used to revert to the printed "3g".
    expect(liveCardText('trailforager', { ...base, sellBonus: 4 }).text).toContain('{{7g}}');
    // No accrual (enemy / fresh) → the printed base, not a stale green value.
    expect(liveCardText('trailforager', base).text).toBe(CARD_INDEX['trailforager']!.text);
  });

  it('resolves Rocket Power’s tick count from the turn’s spell tally (set 3 Celestials) — one chain for shop AND combat', () => {
    // The REPEAT form (R-REPEAT-01): the per-tick +3/+3 stays printed and the count rides the "Repeat" sentence.
    expect(liveCardText('ce3_shootingstar', { ...base, spellsThisTurn: 2 }).text).toContain('+3/+3**. Repeat for every Shop spell you cast this turn {{(×3)}}.'); // base + 2 repeats (Rocket Power, owner 2026-09-14)
    expect(liveCardText('ce3_shootingstar', { ...base, spellsThisTurn: 3, golden: true }).goldenText).toContain('+6/+6**. Repeat for every Shop spell you cast this turn {{(×4)}}.');
    expect(liveCardText('ce3_shootingstar', base).text).toBe(CARD_INDEX['ce3_shootingstar']!.text); // nothing cast → base
  });

  it('resolves the combat-only helpers (Crypt Drake attackSeen, cadence eotTick) through the unified path', () => {
    // Crypt Drake counts attacks toward its next proc — attackSeen 1, every 2 → "1 to go". Only ever non-zero in
    // combat, so it's null in the shop; folding it into liveCardText lets combat reuse the same composer.
    expect(liveCardText('cryptdrake', { ...base, attackSeen: 1 }).text).toContain('to go');
    expect(liveCardText('cryptdrake', base).text).toBe(CARD_INDEX['cryptdrake']!.text); // shop: no attacks seen → base
  });

  it('resolves Chef Raag’s Imp-Aura grant from the threaded run aura (and floors it without one)', () => {
    // Guards the PLUMBING, not just the helper: `impAura` has to survive the run → instView → liveCardText hop,
    // which is what actually breaks when a new live value is added (the helper can be right and never called).
    expect(liveCardText('chefraag', { ...base, impAura: { attack: 4, health: 3 } }).text).toContain('{{+4/+3}}');
    // No aura threaded (a fresh run, or a combat ENEMY Raag — enemyScalers carries none) → printed +1/+1 floor.
    expect(liveCardText('chefraag', base).text).toBe(CARD_INDEX['chefraag']!.text);
  });

  it('Ancient Wanderer prints the bonus it HAS right now, at two different run Gold totals', () => {
    // The rune-only batch's live-text card (2026-08-20). "+1/+1 for every 3 Gold you have spent this run" is a
    // RATE; what the card must print is the stat block it is carrying. `goldSpentRun` is the run-lifetime meter
    // — deliberately NOT the per-turn `goldSpent` every other helper here reads.
    const at9 = liveCardText('n2_wanderer', { ...base, goldSpentRun: 9 }).text;
    const at31 = liveCardText('n2_wanderer', { ...base, goldSpentRun: 31 }).text;
    expect(at9, '9 Gold = 3 steps').toContain('{{+6/+6}}'); // +2/+2 a step since 2026-12-10
    expect(at9, '…and the countdown to the next step').toContain('{{3 more}}');
    expect(at31, '31 Gold = 10 steps').toContain('{{+20/+20}}');
    expect(at31).toContain('{{2 more}}');
    expect(at9, 'the two totals must not print the same thing').not.toBe(at31);
    // Nothing spent (a fresh run, or a combat ENEMY Wanderer — no run is threaded) → the printed rate stands.
    expect(liveCardText('n2_wanderer', base).text).toBe(CARD_INDEX['n2_wanderer']!.text);
    // Golden doubles the printed value, not just the stats.
    expect(liveCardText('n2_wanderer', { ...base, golden: true, goldSpentRun: 9 }).text).toContain('{{+12/+12}}');
  });

  it('Muster General prints its Trooper’s CURRENT stat line, and Skybound Ascendant the tier it can reach', () => {
    // Two more from the same batch whose printed numbers move with state: the General's token is 3/3 (owner
    // balance 2026-09-23) only until its first Avenge (the improve rides `summonBonus`), and the Ascendant's
    // ceiling is the RUN's.
    expect(liveCardText('n2_muster', { ...base, summonBonus: 3 }).text).toContain('{{7/7}} Trooper');
    expect(liveCardText('n2_muster', base).text, 'no Avenge yet → the printed 3/3 is accurate').toBe(CARD_INDEX['n2_muster']!.text);
    // Without Tier-7 access the printed promise is a lie — it prints the honest six instead.
    // Skybound reaches Tier 7 on EVERY run (owner ruling 2026-09-09, Bug Board cb45dc41) — the printed 7 is
    // always true, so the text is never rewritten to 6, with or without Tier-7 access.
    expect(liveCardText('d2_ascendant', base).text).toBe(CARD_INDEX['d2_ascendant']!.text);
    expect(liveCardText('d2_ascendant', { ...base, tier7Access: true }).text).toBe(CARD_INDEX['d2_ascendant']!.text);
    const golden = liveCardText('d2_ascendant', { ...base, golden: true }).text;
    expect(golden).toContain('Tier 7');
    expect(golden).not.toContain('Tier 6');
  });

  it('folds in Ritualist’s per-tick grant + the run-wide Eternal Knight tally (metric append) in one call', () => {
    expect(liveCardText('ritualist', { ...base, eotBonus: 6 }).text).toContain('{{+7/+7}}'); // accrued 6 + step 1 (non-golden)
    // Spear Warden (knit): the run-wide death enchant prints its live total IN PLACE (shop + combat share this chain).
    expect(liveCardText('knit', { ...base, cardBuffs: { knit: { attack: 12, health: 6 } } }).text).toContain('Has **{{+12/+6}}**');
    expect(liveCardText('knit', { ...base, cardBuffs: { knit: { attack: 12, health: 6 } } }).text).toContain('{{3}} so far');
  });
});

describe('Goldilox — live text shows the gain it takes RIGHT NOW (owner 2026-09-24)', () => {
  it('in hand it prints the doubled gain; on the board, in the shop and in combat the printed text is already exact', () => {
    const printed = CARD_INDEX['dw3_goldilox']!.text;
    expect(liveCardText('dw3_goldilox', base).text, 'shop offer / Discover').toBe(printed);
    expect(liveCardText('dw3_goldilox', { ...base, onBoard: true }).text, 'board + combat').toBe(printed);
    expect(liveCardText('dw3_goldilox', { ...base, inHand: true }).text).toBe('When you cast a **Shop spell**, gain **{{+6/+4}}** (2x while in hand).');
  });
  it('gilded: +6/+4 printed, +12/+8 live in hand', () => {
    expect(liveCardText('dw3_goldilox', { ...base, golden: true }).goldenText).toBe(CARD_INDEX['dw3_goldilox']!.goldenText);
    expect(liveCardText('dw3_goldilox', { ...base, golden: true, inHand: true }).goldenText).toContain('{{+12/+8}}');
  });
});

describe('owner Dragon batch 2026-10-10: live text', () => {
  // Owner fix 2026-10-10: "humphry should buff +2/+2 baseline, not 0/0 baseline" (R-HUMPHRY-01). The live (+X/+Y) is the
  // baseline plus one step per OTHER Dragon played (both +3/+3 since the owner balance 2026-11-06), the same number on every surface, and NEVER +0/+0.
  it('Humphry prints baseline + every other Dragon played, on every surface, never +0/+0', () => {
    const surfaces = [{ inHand: true }, {}, { onBoard: true }] as const; // hand, Shop / Discover offer (and combat), board
    for (const at of surfaces) {
      expect(liveCardText('d2_humphry', { ...base, ...at }).text, `nothing played: the baseline (${JSON.stringify(at)})`).toContain('{{(+3/+3)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, playedThisTurn: ['d2_embermouth'] }).text).toContain('{{(+6/+6)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, playedThisTurn: ['d2_embermouth', 'stray'] }).text, 'a non-Dragon never counts').toContain('{{(+6/+6)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, tribesPlayed: {} }).text, 'an empty combat tally').toContain('{{(+3/+3)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, golden: true }).goldenText, 'gilded baseline').toContain('{{(+6/+6)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, golden: true, playedThisTurn: ['d2_embermouth'] }).goldenText).toContain('{{(+12/+12)}}');
      expect(liveCardText('d2_humphry', { ...base, ...at, playedThisTurn: ['d2_embermouth'] }).text).not.toContain('+0/+0');
    }
  });
  // Re-pin 2026-10-13: the rune is back to sharing each gain with an adjacent Dragon (the Vaultkeeper rework).
  it('Vaultkeeper prints the Rune of the Vaultkeeper effect as a rune note, only with the rune', () => {
    expect(liveCardText('d2_herzog', { ...base, runeFlags: { vaultkeeper: true } }).text).toContain('Also gives its gains to an adjacent Dragon (Vaultkeeper).');
    expect(liveCardText('d2_herzog', base).text).not.toContain('(Vaultkeeper).'); // no rune, no note (the live grant text: vaultkeeperRevertText1114.test.ts)
  });
});
