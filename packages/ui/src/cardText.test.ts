import { describe, it, expect } from 'vitest';
import { ALL_CARDS, CARD_INDEX } from '@game/content';
import { liveCardText } from './instView';
import { abhorrentHorrorText, cadenceProgressText, drunkenOafText, cardSummonsImp, cardTypeTallyText, chefRaagText, escalatingCastText, guelProgressText, monkProgressText, packLeaderText, ritualistText, runescaleText, sergeantText, soulsmanText, stepProgress, summonBuffText, summonFlatZooText, summonImproveText, summonScalingText, shootingStarText, spellThresholdText, watcherText, shopBuffImproveText, perCardPlayedText, withImpStats } from './cardText';

describe('stepProgress — Gemgorge Fiend’s cast meter (owner ask 2026-08-08)', () => {
  it('reads 0/3 on a fresh body and climbs with the casts IT witnessed', () => {
    // Per-instance (`rubyCastTick`), so a Fiend bought mid-run starts empty rather than inheriting the run's
    // lifetime cast total — the counter would otherwise open at "2/3" on a card that had seen nothing.
    expect(stepProgress('k_gemgorge', {})).toEqual({ current: 0, total: 3 });
    expect(stepProgress('k_gemgorge', { rubyCastTick: 1 })).toEqual({ current: 1, total: 3 });
    expect(stepProgress('k_gemgorge', { rubyCastTick: 2 })).toEqual({ current: 2, total: 3 });
    expect(stepProgress('k_gemgorge', { rubyCastTick: 3 })).toEqual({ current: 3, total: 3 });
    expect(stepProgress('k_gemgorge', { rubyCastTick: 4 }), 'wraps past the payout').toEqual({ current: 1, total: 3 });
  });
});

describe('stepProgress — Avenge / gold-spent / Bleed counters', () => {
  it('Avenge units show 0/N on the board and tick with the death tally in combat, cyclic', () => {
    expect(stepProgress('soulsman', {})).toEqual({ current: 0, total: 4, avenge: true });            // Avenge (4) — shop: 0/4
    expect(stepProgress('soulsman', { avengeSeen: 3 })).toEqual({ current: 3, total: 4, avenge: true });
    expect(stepProgress('soulsman', { avengeSeen: 4 })).toEqual({ current: 4, total: 4, avenge: true }); // procs here…
    expect(stepProgress('soulsman', { avengeSeen: 5 })).toEqual({ current: 1, total: 4, avenge: true }); // …then wraps
    expect(stepProgress('solaris', { avengeSeen: 5 })).toEqual({ current: 5, total: 5, avenge: true });  // Avenge (5)
  });
  it('Korok / Banksly count cards bought (the buyTick meter), cyclic', () => {
    expect(stepProgress('acid', {})).toBeNull();                        // Korok — no meter passed
    expect(stepProgress('acid', { buyTick: 3 })).toEqual({ current: 3, total: 4 });    // every 4
    expect(stepProgress('banksly', { buyTick: 6 })).toEqual({ current: 2, total: 4 }); // every 4, wrapped
  });
  it('Bloodbinder counts GLOBAL combat attacks (bleedAttacks), cyclic; 0/N on the board', () => {
    expect(stepProgress('bloodbinder', {})).toEqual({ current: 0, total: 4 });
    expect(stepProgress('bloodbinder', { bleedAttacks: 4 })).toEqual({ current: 4, total: 4 });
    expect(stepProgress('bloodbinder', { bleedAttacks: 5 })).toEqual({ current: 1, total: 4 });
  });
});

describe('cardText helpers', () => {
  it('drunkenOafText prints the live rep count once an Ale has been cast', () => {
    // The card-text rule: "Repeat for every ale cast this turn" is live state, so the printed line must fold in
    // the number of repeats it will ACTUALLY do — 1 + Ales, not the base rate alone.
    expect(drunkenOafText('dw_oaf', false, 0), 'a dry turn needs no live value').toBeNull();
    expect(drunkenOafText('dw_oaf', false, undefined), 'no Ale data → printed text stands').toBeNull();
    expect(drunkenOafText('dw_oaf', false, 1)).toContain('{{2 times}}');   // 1 Ale → base + 1
    expect(drunkenOafText('dw_oaf', false, 3)).toContain('{{4 times}}');
    expect(drunkenOafText('dw_oaf', false, 3)).toContain('+3/+3');        // the per-rep rate (owner balance 2026-08-15)
    expect(drunkenOafText('dw_oaf', true, 3)).toContain('+6/+6');         // golden doubles the rate...
    expect(drunkenOafText('dw_oaf', true, 3)).toContain('{{4 times}}');   // ...not the rep count
    expect(drunkenOafText('dw_oaf', false, 1)).toContain('**1** Ale cast');   // singular
    expect(drunkenOafText('dw_oaf', false, 2)).toContain('**2** Ales cast');  // plural
    expect(drunkenOafText('sandbag', false, 3), 'other cards are untouched').toBeNull();
  });

  it('chefRaagText shows the live Imp-Aura grant, floored at +1/+1 (golden-aware)', () => {
    expect(chefRaagText('chefraag', false, undefined)).toBeNull();                       // no aura → printed +1/+1 stands
    expect(chefRaagText('chefraag', false, { attack: 0, health: 0 })).toBeNull();        // still the floor
    expect(chefRaagText('chefraag', false, { attack: 3, health: 2 })).toContain('{{+3/+2}}');
    expect(chefRaagText('chefraag', false, { attack: 3, health: 2 })).toContain('**+2/+2**'); // the Imps clause is left alone
    expect(chefRaagText('chefraag', true, { attack: 3, health: 2 })).toContain('{{+6/+4}}');  // golden doubles the grant
    expect(chefRaagText('chefraag', false, { attack: 5, health: 0 })).toContain('{{+5/+1}}'); // each half floors on its own
    expect(chefRaagText('sandbag', false, { attack: 3, health: 2 })).toBeNull();
  });
  it('runescaleText shows Runescale Drake’s live per-spell rate (base + every-4 improve, golden-aware)', () => {
    expect(runescaleText('runescale', false, 0)).toBeNull(); // rate still base → printed base is accurate
    expect(runescaleText('runescale', false, 3)).toBeNull(); // 3 < 4 → not improved yet
    // spellProgress 4 → base 2 + 1 = +3/+3 per-spell rate (first group only; the "+1/+1" improve clause stays).
    expect(runescaleText('runescale', false, 4)).toContain('{{+3/+3}}');
    expect(runescaleText('runescale', false, 4)).toContain('**+1/+1**');
    // Golden doubles the rate: (2 + 1) × 2 = +6/+6.
    expect(runescaleText('runescale', true, 4)).toContain('{{+6/+6}}');
    expect(runescaleText('sandbag', false, 4)).toBeNull();
  });
  it('packLeaderText shows the live total grant from the on-board Beast tally (summonBonus), golden-aware', () => {
    // Pack Leader accrues +3/+3 into summonBonus per Beast played WHILE on board; SoC spends the whole tally.
    // 2 Beasts → summonBonus 6 → +6/+6 grant. The enemy's tally rides its snapshot the same way.
    expect(packLeaderText('packleader', 6, false)).toContain('{{+6/+6}}'); // total grant = tally
    expect(packLeaderText('packleader', 6, false)).toContain('+3/+3'); // per-Beast rate shown
    expect(packLeaderText('packleader', 0, false)).toBeNull(); // none witnessed → printed rate is accurate
    expect(packLeaderText('packleader', 6, true)).toContain('{{+12/+12}}'); // golden doubles the grant
    expect(packLeaderText('packleader', 6, true)).toContain('+6/+6'); // golden per-Beast rate
  });
  it('escalatingCastText is DORMANT — no live card uses endOfTurnCastSpellEscalating', () => {
    // Vineweaver Drake was its only consumer and was retired 2026-07-20. The helper (and the factory it
    // reads) are kept as primitives for future content; until a card adopts one, this must return null for
    // every card rather than silently mis-render. Re-point this test at the new card when one adopts it.
    for (const c of ALL_CARDS) expect(escalatingCastText(c.id, false, 3, 0, 0)).toBeNull();
    expect(escalatingCastText('sandbag', false, 3, 0, 0)).toBeNull();
  });
  it("monkProgressText shows Flowing Monk's live grant + countdown to the next step (golden-aware)", () => {
    // 0 overflows: grant +2/+2, 5 to the next step — the current value shows from the very start.
    expect(monkProgressText('monk', false, 0)).toContain('{{+2/+2}}');
    expect(monkProgressText('monk', false, 0)).toContain('{{5 to go}}');
    // 7 overflows: floor(7/5)=1 → grant +4/+4; 7%5=2 → 3 to the next step.
    expect(monkProgressText('monk', false, 7)).toContain('{{+4/+4}}');
    expect(monkProgressText('monk', false, 7)).toContain('{{3 to go}}');
    // Golden, 5 overflows: 2 × (1 + 1) × 2 = +8/+8; per-step shows +4/+4.
    expect(monkProgressText('monk', true, 5)).toContain('{{+8/+8}}');
    expect(monkProgressText('monk', true, 5)).toContain('**+4/+4**');
    // A tripled golden carrying a flat combine bonus (+10) reads base 4 + 10 = +14/+14.
    expect(monkProgressText('monk', true, 0, 10)).toContain('{{+14/+14}}');
    expect(monkProgressText('monk', true, 0, 10)).toContain('{{5 to go}}');
    // Non-Monk card → null (falls back to printed text).
    expect(monkProgressText('sandbag', false, 3)).toBeNull();
  });
  it('guelProgressText shows Guel’s live grant + countdown to the next step (golden-aware)', () => {
    // 0 spells cast: grant +1/+1, 4 to the next step.
    expect(guelProgressText('guel', false, 0)).toContain('{{+1/+1}}');
    expect(guelProgressText('guel', false, 0)).toContain('{{4 to go}}');
    // 5 spells: floor(5/4)=1 → grant +2/+2; 5%4=1 → 3 to the next step.
    expect(guelProgressText('guel', false, 5)).toContain('{{+2/+2}}');
    expect(guelProgressText('guel', false, 5)).toContain('{{3 to go}}');
    // Golden, 4 spells: (1 + floor(4/4)) × 2 = +4/+4; per-step shows +2/+2.
    expect(guelProgressText('guel', true, 4)).toContain('{{+4/+4}}');
    expect(guelProgressText('guel', true, 4)).toContain('**+2/+2**');
    // Non-Guel card → null (falls back to printed text).
    expect(guelProgressText('sandbag', false, 8)).toBeNull();
  });


  // Grim is a FLAT grant since 2026-09-28 (+6/+5 since 2026-12-15, was +8/+8) (R-AURA-03) — no live-varying magnitude, so every surface prints the
  // card text as-is, whatever the Echo tally.
  it('Grim prints its flat grant on every surface (owner ruling 2026-09-28)', () => {
    const bag = { tier: 6, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 9, undeadBuyAtk: 0, soulsmanGold: 0 };
    expect(liveCardText('grim', bag as never).text).toBe('**Echo:** Give all Friendly and summoned Beasts **+6/+5**. Improves with **Spell Power**.');
    expect(liveCardText('grim', { ...bag, golden: true } as never).goldenText).toBe('**Echo:** Give all Friendly and summoned Beasts **+12/+10**. Improves with **Spell Power**.');
  });

  it('run-wide metric helpers surface live values (Soulsman gold, Eternal Knight tally)', () => {
    // Soulsman: total max-Gold earned this run.
    expect(soulsmanText('soulsman', 5)).toContain('{{Gained 5 Gold this run.}}');
    expect(soulsmanText('soulsman', 0)).toBeNull();
    expect(soulsmanText('grim', 5)).toBeNull();
    // Spear Warden: run-wide card-type enchant accrued from deaths — the live total IN PLACE, plus the death count.
    expect(cardTypeTallyText('knit', { attack: 8, health: 4 })).toContain('Has **{{+8/+4}}**');
    expect(cardTypeTallyText('knit', { attack: 8, health: 4 })).toContain('{{2}} so far');
    // A Gilded one prints its doubled bonus and rate; the death count stays the real one (R-SPEARWARDEN-GILD-01).
    expect(cardTypeTallyText('knit', { attack: 8, health: 4 }, true)).toBe('Has **{{+16/+8}}** (+8/+4 for every **Spear Warden** that died this game; {{2}} so far).');
    expect(cardTypeTallyText('knit', { attack: 0, health: 0 })).toBeNull();
    expect(cardTypeTallyText('spore', { attack: 9, health: 6 })).toBeNull();
  });

  it('sergeantText shows the live Deathrattle HP grant (base + accrual, golden-aware)', () => {
    expect(sergeantText('sergeant', false, 4)).toContain('{{+6 Health}}'); // 2 base + 4 accrued
    expect(sergeantText('sergeant', true, 4)).toContain('{{+8 Health}}'); // 4 base (golden) + 4 accrued
    expect(sergeantText('sergeant', false, 0)).toBeNull(); // no accrual yet → printed text
    expect(sergeantText('grim', false, 4)).toBeNull(); // not Sergeant
  });

  it('summonImproveText (Den Mother) shows the live per-play grant = (2 base + accrued), golden-aware', () => {
    expect(summonImproveText('mamabear', 4, false)).toContain('{{+6/+6}}'); // 2 base + 4 accrued
    expect(summonImproveText('mamabear', 2, true)).toContain('{{+8/+8}}'); // (2 + 2) × 2 golden (from goldenText)
    expect(summonImproveText('mamabear', 0, false)).toBeNull(); // no accrual yet → printed +2/+2
    expect(summonImproveText('sandbag', 4, false)).toBeNull(); // not a per-summon-improve card
  });

  it('stepProgress (Astral Spellcore) reads the per-copy spell meter Avenge-style, N/3, wrapping after a payout', () => {
    expect(stepProgress('ce3_spellcore', { spellProgress: 0 })).toEqual({ current: 0, total: 3 });
    expect(stepProgress('ce3_spellcore', { spellProgress: 2 })).toEqual({ current: 2, total: 3 });
    expect(stepProgress('ce3_spellcore', { spellProgress: 3 })).toEqual({ current: 3, total: 3 });
    expect(stepProgress('ce3_spellcore', { spellProgress: 4 })).toEqual({ current: 1, total: 3 });
  });

  it('shootingStarText (Rocket Power, set 3 Celestials) keeps the per-tick +3/+3 and appends the tick count (×N), N = 1 + spells cast this turn', () => {
    expect(shootingStarText('ce3_shootingstar', 0, false)).toBeNull(); // nothing cast → the printed base is the whole truth
    // The REPEAT form (R-REPEAT-01): the rate stays as printed, the count rides the "Repeat" sentence — Mother Moss's
    // house style. It used to green the summed +9/+9 in place of the rate, which under "Repeat …" read as per tick.
    expect(shootingStarText('ce3_shootingstar', 2, false)).toBe('**Shout:** give **this shop +3/+3**. Repeat for every Shop spell you cast this turn {{(×3)}}.'); // base + two repeats (owner 2026-09-14)
    expect(shootingStarText('ce3_shootingstar', 3, true)).toBe('**Shout:** give **this shop +6/+6**. Repeat for every Shop spell you cast this turn {{(×4)}}.'); // gilded doubles the rate, never the count
    expect(shootingStarText('ce3_shootingstar', 2, false)).not.toContain('+9/+9');
    expect(shootingStarText('ce3_twinstar', 3, false)).toBeNull(); // not the scaler
  });

  it('summonScalingText (Spirit Worgen) greens the per-play gain = base × (1 + spells cast this turn)', () => {
    expect(summonScalingText('spiritworgen', 3, false)).toContain('{{+12/+12}}'); // base 3 × (1 + 3 spells)
    expect(summonScalingText('spiritworgen', 2, true)).toContain('{{+18/+18}}'); // golden base 6 × (1 + 2 spells)
    expect(summonScalingText('spiritworgen', 0, false)).toBeNull(); // no spells this turn → printed +3/+3
    expect(summonScalingText('grim', 3, false)).toBeNull(); // not a spells-this-turn scaler
  });


  it('watcherText is retired — a named-spell caster prints only the spell (R-TEXT-01, owner 2026-09-09)', () => {
    // Watcher and the Hierophant say "cast Lantern of Souls." and stop; the Lantern's own hover preview carries
    // the live value. The helper never rewrites the caster's text again, whatever the spell power.
    expect(watcherText('watcher', false, 2, 2)).toBeNull();
    expect(watcherText('watcher', true, 2, 2)).toBeNull();
    expect(CARD_INDEX['watcher']!.text).toBe('**Rally:** cast **Lantern of Souls**.');
    expect(CARD_INDEX['u3_hierophant']!.text).toBe('**Avenge (3):** cast **Lantern of Souls**.');
    for (const id of ['watcher', 'u3_hierophant', 'anubis']) {
      expect(CARD_INDEX[id]!.text, id + ' names the spell and nothing about its value').not.toMatch(/\+\d/);
    }
  });

  it('abhorrentHorrorText shows the pending Start-of-Combat gain from Fodder consumed this turn (golden-aware)', () => {
    // 4/4 of Fodder consumed → it'll gain +4/+4 next combat (green); golden doubles to +8/+8.
    expect(abhorrentHorrorText('abhorrenthorror', { attack: 4, health: 4 }, false)).toContain('{{+4/+4 next combat}}');
    expect(abhorrentHorrorText('abhorrenthorror', { attack: 4, health: 4 }, true)).toContain('{{+8/+8 next combat}}');
    // Nothing consumed yet, or a non-Abhorrent card → null (falls back to printed text).
    expect(abhorrentHorrorText('abhorrenthorror', { attack: 0, health: 0 }, false)).toBeNull();
    expect(abhorrentHorrorText('abhorrenthorror', undefined, false)).toBeNull();
    expect(abhorrentHorrorText('sandbag', { attack: 4, health: 4 }, false)).toBeNull();
  });

  it('cadenceProgressText prints Frontdrake\u2019s ARMED state (R-VOSS-ARMED-01): armed on the End of Turn before it fires', () => {
    // every:3: eotTick 0, 1 not armed; 2 armed (this turn's End of Turn fires it); 3 just fired, not armed; 5 armed again.
    expect(cadenceProgressText('frontdrake', 0)).toContain('{{Not armed now.}}');
    expect(cadenceProgressText('frontdrake', 1)).toContain('{{Not armed now.}}');
    expect(cadenceProgressText('frontdrake', 2)).toContain('{{Armed now.}}');
    expect(cadenceProgressText('frontdrake', 5)).toContain('{{Armed now.}}');
    expect(cadenceProgressText('frontdrake', 3)).toContain('{{Not armed now.}}');
    expect(cadenceProgressText('sandbag', 1)).toBeNull(); // not a cadence card
  });

  it("cadenceProgressText is golden-aware: a gilded Bellringer copies ADJACENT minions", () => {
    // Owner report 2026-07-31: the gilded card printed the PLAIN "minion to the left" line — the helper always
    // read `def.text`, erasing the golden difference on every recruit surface.
    expect(cadenceProgressText('n2_bellringer', 0, true)).toContain('adjacent');
    expect(cadenceProgressText('n2_bellringer', 0, true)).toContain('{{Not armed now.}}'); // R-VOSS-ARMED-01
    expect(cadenceProgressText('n2_bellringer', 1)).toContain('{{Armed now.}}');
    expect(cadenceProgressText('n2_bellringer', 0)).toContain('left'); // the plain card keeps its own line
    expect(cadenceProgressText('n2_bellringer', 0)).not.toContain('adjacent');
  });

  it('spellThresholdText never throws on markdown thresholds (the "Nothing to repeat" crash)', () => {
    // 2026-08-01 (Mike's crash report): this helper built `new RegExp` from the printed "**8 Shop spells**" —
    // in a template literal `\*` is just `*`, so the pattern began with `**` and threw SyntaxError, taking the
    // whole shop down whenever a Mykel rendered. Plain-string replace now; this pins both halves.
    const mykel = Object.values(CARD_INDEX).find((c) => c.effects.some((e) => e.do === 'spellCastTriggerAdjacentShouts'));
    if (!mykel) return; // card retired — nothing to pin
    for (const golden of [false, true]) {
      const out = spellThresholdText(mykel.id, golden, 3);
      expect(out, 'the countdown should inject').toContain('more Shop spell');
    }
  });

  it('cadenceProgressText also covers Money Maker and Stonehorn Archivist (every 2): armed one turn in two', () => {
    expect(cadenceProgressText('moneymaker', 0)).toContain('{{Not armed now.}}');
    expect(cadenceProgressText('moneymaker', 1)).toContain('{{Armed now.}}');
    expect(cadenceProgressText('b2_stonehorn', 0)).toContain('{{Not armed now.}}');
    expect(cadenceProgressText('b2_stonehorn', 1)).toContain('{{Armed now.}}');
  });

  it('ritualistText shows the live per-tick Imp/Fodder grant = accrued eotBonus + next step (golden-aware)', () => {
    // eotBonus rides the run board (climbs by `step` each End of Turn, then grants the new total). The live text
    // shows the NEXT grant = current accrual + one more step. Only the FIRST magnitude (the grant) is greened;
    // the "improves by +1/+1" step stays printed.
    expect(ritualistText('ritualist', false, 0)).toBeNull(); // never triggered → printed base (+1/+1) is accurate
    expect(ritualistText('ritualist', false, 3)).toContain('{{+4/+4}}'); // accrued 3 + step 1 = next grant +4
    expect(ritualistText('ritualist', false, 3)).toContain('**+1/+1**'); // the step magnitude is left printed
    expect(ritualistText('ritualist', true, 6)).toContain('{{+8/+8}}'); // golden step 2: accrued 6 + 2 = +8
    expect(ritualistText('sandbag', false, 3)).toBeNull(); // not Ritualist
  });

  it('summonFlatZooText shows Beardsley’s NEXT-summon grant under Rune of the Zoo', () => {
    // Ordinal scaling: (summons so far + 1) × base × golden. Beardsley's base is +2/+1 since the owner balance
    // 2026-11-06 (+1/+1 from 2026-10-07, 3 from the 2026-08-18 rework, 6 before); this helper reads params.attack
    // and params.health, so its Zoo arithmetic follows. Null without the rune (undefined zooSummons), so the printed text stands everywhere the rune isn't live.
    expect(summonFlatZooText('b2_beardsley', false, undefined)).toBeNull();
    expect(summonFlatZooText('b2_beardsley', false, 0)).toContain('{{+2/+1}}');   // next summon is the 1st
    expect(summonFlatZooText('b2_beardsley', false, 2)).toContain('{{+6/+3}}');   // next summon is the 3rd
    expect(summonFlatZooText('b2_beardsley', true, 1)).toContain('{{+8/+4}}');    // gilded ×2 × ordinal 2
    expect(summonFlatZooText('sandbag', false, 2)).toBeNull(); // not a flat summon-buff card
  });

  it('summonBuffText shows Kennelmaster’s live summon Attack buff (base + Avenge bonus)', () => {
    // Kennelmaster's summon buff is +(1 + summonBonus×1) ATTACK ONLY (owner rework 2026-11-14, R-KENNEL-01); the
    // printed "+1 Attack" becomes live via the effect's own base + stepAttack params.
    expect(summonBuffText('kennel', 0)).toBeNull(); // fresh → falls back to printed +1 Attack
    expect(summonBuffText('kennel', 2)).toContain('{{+3 Attack}}'); // base 1 + summonBonus 2 × step 1
    expect(summonBuffText('sandbag', 3)).toBeNull(); // not a summon-buff / aura card
    // Trophy Stalker's growing Rally (base 5): golden doubles the live grant so the printed number matches the
    // real +10/+10 effect (owner-caught: it was under-showing +5/+5). Non-golden stays base+bonus.
    expect(summonBuffText('trophystalker', 5)).toContain('{{+10/+10}}'); // (5 + 5) × 1
    expect(summonBuffText('trophystalker', 5, true)).toContain('{{+20/+20}}'); // (5 + 5) × 2 golden
  });

  it('the Beast rewrite kept both injection sites live (owner rulings 2026-09-28, R-AURA-03)', () => {
    // Kennelmaster / Trophy Stalker dropped the "Beast Aura" noun for "all your Beasts", leaving the
    // bold "**+N Attack**" / "**+N/+N**" tokens the helpers regex into. Assert the injected text keeps the live
    // number AND the new wording, so a future re-word that drops the token can't silently strand the value.
    // Kennelmaster since its 2026-11-14 rework: only the GRANT is live; the "Improve this by +N Attack" step stays printed.
    expect(summonBuffText('kennel', 2)).toBe('When you summon a **Beast**, give it {{+3 Attack}}. **Avenge (3):** Improve this by **+1 Attack**.');
    expect(summonBuffText('kennel', 2, true)).toBe('When you summon a **Beast**, give it {{+6 Attack}}. **Avenge (3):** Improve this by **+2 Attack**.');
    expect(summonBuffText('trophystalker', 5)).toBe('**Rally:** Give all Friendly and summoned Beasts {{+10/+10}}. Improve this by **+5/+5** whenever Trophy Stalker attacks.');
    for (const s of [summonBuffText('kennel', 2)!, summonBuffText('trophystalker', 5)!]) {
      expect(s).not.toMatch(/Beast Aura|this combat|wherever they are|everywhere/);
    }
  });

});

describe('live values on climbing / per-turn cards (owner ask 2026-07-29)', () => {
  it('Soul Defiler names the spell it casts and lets the Staff carry the live value (owner rework 2026-09-23)', () => {
    // It was a single-stat buff that climbed every trigger and alternated Attack/Health (owner balance
    // 2026-08-18), with `shopBuffImproveText` folding the climbed magnitude in. Since 2026-09-23 it casts a Staff
    // of Guel — the sanctioned named-spell exception: the card names the spell, the spell's hover preview
    // carries the number — so the climbing helper stands down and the printed text is the whole truth.
    expect(shopBuffImproveText('dm_curator', 0)).toBeNull();
    expect(shopBuffImproveText('dm_curator', 2, false), 'no climbing magnitude on the card any more').toBeNull();
    // Owner balance 2026-12-10: Staff of Guel only (it cast Picnic too since 2026-10-10).
    expect(CARD_INDEX['dm_curator']!.text).toBe('**End of Turn:** cast **Staff of Guel**.');
    expect(CARD_INDEX['dm_curator']!.goldenText).toBe('**End of Turn:** cast **Staff of Guel** **twice**.');
  });

  // Kringle (ex-Closing-Time Foreman). This used to assert '{{+4 Attack}}' — written when the card really was
  // Attack-only, and left behind by the two rebalances that made it +1/+1 and then +1/+2. It was therefore
  // pinning the bug in place: the live text dropped the Health half (owner report 2026-08-26). Since 2026-09-22
  // Kringle is the REPEAT form (R-REPEAT-01): the per-tick rate stays printed with both halves and the live
  // value is the tick count, base + one per card, in Mother Moss's `(×N)` style.
  it('Kringle prints its per-tick grant with BOTH halves and the live tick count', () => {
    expect(perCardPlayedText('dw_foreman', 0), 'nothing played yet — printed rate stands').toBeNull();
    expect(perCardPlayedText('dw_foreman', 4, false)!).toContain('+1/+2**. Repeat for every card you played this turn {{(×5)}}');
    expect(perCardPlayedText('dw_foreman', 4, true)!).toContain('+2/+4**. Repeat for every card you played this turn {{(×5)}}');
    // Striker moved to the REPEAT form too (owner 2026-09-24): per-tick rate printed, the live tick count appended.
    expect(perCardPlayedText('dw3_striker', 0), 'nothing played yet — printed text stands').toBeNull();
    expect(perCardPlayedText('dw3_striker', 4, false)!).toBe('**End of Turn:** give adjacent minions **+1 Attack**. Repeat for every card played this turn {{(×5)}}.');
    expect(perCardPlayedText('dw3_striker', 2, true)!).toContain('**+2 Attack**. Repeat for every card played this turn {{(×3)}}');
  });
});

describe('every-N-spells counters (owner ask 2026-08-03: "Baal needs a counter under him, x/2")', () => {
  it('Baal shows a cyclic x/2 driven by its spellProgress meter', () => {
    expect(stepProgress('dw_baal', { spellProgress: 0 })).toEqual({ current: 0, total: 2 });
    expect(stepProgress('dw_baal', { spellProgress: 1 })).toEqual({ current: 1, total: 2 });
    expect(stepProgress('dw_baal', { spellProgress: 2 })).toEqual({ current: 2, total: 2 });
    // The factory subtracts `every` on fire, so a live instance wraps rather than climbing — but a raw 3
    // must still read as 1/2 rather than 3/2, matching every other cyclic meter.
    expect(stepProgress('dw_baal', { spellProgress: 3 })).toEqual({ current: 1, total: 2 });
  });

  it('the branch is generic — High King Mykel gets its x/5 too (planner balance 2026-12-01; was x/8)', () => {
    // Both were printing a static threshold with no progress before this branch existed.
    expect(stepProgress('dw_brisbane', { spellProgress: 3 })).toEqual({ current: 3, total: 5 });
  });

  it('does not hijack Guel, which has its own meter', () => {
    expect(stepProgress('guel', { spellProgress: 5 })?.total).toBe(4);
  });
});

/**
 * Runic Archivist's sell meter (owner ask 2026-08-04 — "runic archivist needs a tally counter below it").
 *
 * `soldProgress` is stored ALREADY reduced (`% every`), unlike every other meter here, so this branch must NOT
 * run it through the cyclic helper — doing so would turn a fresh 0 into a phantom reading.
 */
describe('stepProgress — Runic Archivist sell meter', () => {
  it('counts sales toward the threshold and resets after it fires', () => {
    expect(stepProgress('d2_archivist', { soldProgress: 0 })).toEqual({ current: 0, total: 5 });
    expect(stepProgress('d2_archivist', { soldProgress: 3 })).toEqual({ current: 3, total: 5 });
    expect(stepProgress('d2_archivist', { soldProgress: 4 })).toEqual({ current: 4, total: 5 });
    // The factory stores `progress % every`, so the fifth sale lands back on 0 — it just paid out.
    expect(stepProgress('d2_archivist', { soldProgress: 0 })).toEqual({ current: 0, total: 5 });
  });

  it('shows no counter in combat — you cannot sell mid-fight', () => {
    expect(stepProgress('d2_archivist', {})).toBeNull();
  });
});

describe('withImpStats — live summoned-Imp X/Y (owner ask 2026-08-11)', () => {
  const aura = { attack: 1, health: 1 }; // Imp Aura +1/+1 → a summoned Imp is 2/2

  it('gates on cards that actually SUMMON an Imp', () => {
    expect(cardSummonsImp('dm_wrangler')).toBe(true);   // startOfCombat summonImps
    expect(cardSummonsImp('dm_shepherd')).toBe(true);   // deathrattleSummon tokenId impscrap (rework 2026-08-18)
    expect(cardSummonsImp('dm_errand')).toBe(true);     // rallySummonImpBuffImps
    expect(cardSummonsImp('impking')).toBe(true);       // deathrattleSummon tokenId impscrap
    expect(cardSummonsImp('dm_broodwright')).toBe(false); // REACTS to summons, doesn't summon
    expect(cardSummonsImp('badgington')).toBe(false);   // no Imps at all
  });

  it('annotates the summoned Imp with its live stats, wrapped in {{…}} (green, no golden-double)', () => {
    const t = withImpStats('dm_wrangler', CARD_INDEX['dm_wrangler']!.text, aura);
    expect(t).toContain('Imp {{(2/2)}}');
  });

  it('anchors to the SUMMON phrase — a later "your Imps +1/+1" mention is untouched', () => {
    const t = withImpStats('dm_errand', CARD_INDEX['dm_errand']!.text, aura);
    expect(t).toContain('summon an **Imp {{(2/2)}}**'); // the summoned body
    expect(t).toContain('your **Imps +1/+1**');          // the buff mention, unchanged
    expect(t.match(/\{\{\(2\/2\)\}\}/g)?.length, 'exactly one annotation').toBe(1);
  });

  it('handles plural summons ("Summon 2 Imps" / "Summon 4 Imps")', () => {
    // dm_shepherd summons 2 Imps since the owner's 2026-09-23 balance pass (gilded 4), so BOTH its texts now
    // exercise the plural branch of the annotation regex.
    expect(withImpStats('dm_shepherd', CARD_INDEX['dm_shepherd']!.text, aura)).toContain('Summon **2 Imps {{(2/2)}}**');
    const t = withImpStats('dm_shepherd', CARD_INDEX['dm_shepherd']!.goldenText!, aura);
    expect(t).toContain('Summon **4 Imps {{(2/2)}}**');
  });

  it('shows the 1/1 base with no Imp Aura, and leaves non-summoners alone', () => {
    expect(withImpStats('dm_wrangler', CARD_INDEX['dm_wrangler']!.text, undefined)).toContain('Imp {{(1/1)}}');
    const bad = CARD_INDEX['badgington']!.text;
    expect(withImpStats('badgington', bad, aura)).toBe(bad); // untouched
    const bw = CARD_INDEX['dm_broodwright']!.text;
    expect(withImpStats('dm_broodwright', bw, aura)).toBe(bw); // untouched despite "summon an Imp" in text
  });
});
