/**
 * RENDERED-TEXT RECONCILIATION — the excuse registry (same discipline as `packages/sim/src/docbot/
 * phaseRegistry.ts`): the harness in `renderedText.test.tsx` derives every card the live-text system
 * considers scaling FROM `cardText.ts`'s own dispatch, arms each one with a rich exemplar state, and
 * mounts the real `Card` to prove the DOM shows the helper's computed string. A subject the exemplar
 * bags cannot arm is not silently skipped — it must carry an entry HERE, with a reason a future reader
 * can verify. The needs-triage backlog is ratcheted in the test: it can only shrink.
 */
export interface RenderExcuse {
  /**
   * Why this subject is not swept by the rendered reconciliation:
   *  'per-instance-token' — the live text needs a per-instance field the generic bags must not set
   *                         globally (it would rewrite EVERY card's text, e.g. `taughtSpellId`,
   *                         `chosenOption`). Covered by a dedicated exemplar or excused with a cite.
   *  'accurate-at-any-value' — the card's printed text is already exact under every bag (the helper is
   *                         an annotation that the bags legitimately never fire).
   *  'needs-triage'       — the sweep found it, nobody has ruled yet. Tolerated, ratcheted, reported.
   */
  kind: 'per-instance-token' | 'accurate-at-any-value' | 'needs-triage';
  /** One line a future reader can verify. */
  why: string;
}

/** Card ids the arming sweep may skip, each with a verifiable reason. Keep this SHORT — an entry here is
 *  a card whose rendered text the harness does NOT reconcile. */
export const RENDER_EXCUSED: Readonly<Record<string, RenderExcuse>> = {
  d3_wellwatcher: { kind: 'accurate-at-any-value', why: 'the Whisper of Well Watcher (Well of Dragons) Discovers a Dragon: no printed magnitude that could go stale; the Gilded "twice" is its goldenText, and a held gilded Well prints "twice" live (whisperLiveText)' },
  d3_gardener: { kind: 'accurate-at-any-value', why: 'the Whisper of Gardener (Seed) grants a fixed 3/3 Drake Pup Echo: no printed magnitude that could go stale; the Gilded "twice" is its goldenText, a held gilded Seed prints "twice" live, and every body carrying stacks prints them (seedEchoNote)' },
  d3_baitbrood: { kind: 'accurate-at-any-value', why: 'the Whisper of Bait Brood (Bait) is a fixed +3/+5 and Taunt: no run state scales it; the Gilded +6/+10 is its goldenText, and a held gilded Bait prints +6/+10 live (whisperLiveText)' },
  d3_whispwarder: { kind: 'accurate-at-any-value', why: 'the Whisper of Shelly (Warding Call) grants Ward: no printed magnitude that could go stale; the Gilded Resilient Ward is its goldenText, and a held gilded Warding Call prints it live (whisperLiveText)' },
  duo_cuebee: { kind: 'accurate-at-any-value', why: 'the Whisper of CueBee (Pass, Duos) passes a minion: no printed magnitude that could go stale; the Gilded "Get 2" is its goldenText (goldenCopies hands over 2 plain Passes)' },
  d3_falx: { kind: 'accurate-at-any-value', why: 'the Whisper of Falx (Ripple) triggers a Shout: no printed magnitude that could go stale; the Gilded "twice" is its goldenText, and a held gilded Ripple prints "twice" live (whisperLiveText)' },
  salvatore: { kind: 'accurate-at-any-value', why: 'a FIXED Tier 6 Sell Discover (onSellDiscover, no tierOffset): the printed tier is the real one at any Shop tier; only the Golden Monkey (tierOffset) reads the live tier (sellDiscoverTierText)' },
  // Armadiyo shares the `deathrattleBuffTribe` factory with Grim, whose Echo folds spell power since 2026-11-29
  // (`spellPowerEchoText`, gated on the effect's `spellPower: true` param). Armadiyo carries no such param, so its
  // grant is the flat printed +2/+4 at every spell power (pinned in grimSpellPowerText.test.ts).
  // Standard Bearer shares `onRallyBuffOnePerTribe` with Paragon, whose grant improves since 2026-12-14 (`summonBuffText`,
  // gated on the effect's `improve` param). Standard Bearer carries no such param, so its grant is the flat printed +3/+3.
  n2_standardbearer: { kind: 'accurate-at-any-value', why: 'a flat +3/+3 Rally: it shares onRallyBuffOnePerTribe with Paragon but has no improve param, so no run state scales it (paragonImprove1214.test.ts pins that the helper leaves it alone)' },
  dw_warthane: { kind: 'accurate-at-any-value', why: 'a flat +4/+4 permanent Rally (owner 2026-12-15): it shares rallyBuffSelf with Cinderchef but carries no perShopSpell / repeatPerShopSpell param, so no run state scales it' },
  // The Season 1 Fatecarver fork (`s6_n2_fatecarver`) folds spell power into `onSpellCastBuffOnePerTribe` (`spellPowerEchoText`,
  // gated on `spellPower: true`). The shipped Fatecarver carries no such param: its +7/+7 is flat at every spell power.
  n2_fatecarver: { kind: 'accurate-at-any-value', why: 'a flat +7/+7 per Shop spell: it shares onSpellCastBuffOnePerTribe with the Season 1 fork but has no spellPower param, so no run state scales it (season1NeutralsText.test.ts pins the fork; the helper is gated on the param)' },
  b2_armadiyo: { kind: 'accurate-at-any-value', why: 'a flat +2/+4 Echo: it shares deathrattleBuffTribe with Grim but has no spellPower param, so no run state scales it (grimSpellPowerText.test.ts pins that the helper leaves it alone)' },
  // King Oona doubles a summon's stats — the rule carries no printed magnitude that could go stale, and the
  // live surface is the Avenge meter on the card plate, not the rules text. Same exemption, same reason, as
  // liveTextAudit.test.ts's EXEMPT entry for b2_oona.
  b2_oona: { kind: 'accurate-at-any-value', why: 'text prints no magnitude (stat doubling); the Avenge meter is the live surface (liveTextAudit exemption)' },
  // Bloodbinder's Bleed: the printed rule ("every 4 attacks, deal this minion's Attack") stays true at every
  // tally — the live surfaces are the bleed step counter (stepProgress reads bleedAttacks) and the Attack
  // badge the clause references by name (the sanctioned corner-badge form of the live-text rule).
  bloodbinder: { kind: 'accurate-at-any-value', why: 'magnitude = "this minion’s Attack" (corner badge); progress = the bleedAttacks step counter, not the text' },
  // Living Grimoire: charged/spent state and the 3-Shout recharge live in the step counter (shoutTick /
  // grimoireCharged, surfaced via stepProgress — including the deliberate 0/3 visible-at-zero exception);
  // the rules text itself has no scaling number.
  d2_grimoire: { kind: 'accurate-at-any-value', why: 'no scaling number in the text; recharge progress is the shoutTick step counter (stepProgress)' },
  // Han Gover (2026-09-18; Pummel keyword 2026-09-21): "Pummel (40): Get a Dwarven Ale. (Once per combat)" — the
  // printed threshold X never scales; the running damage tally is the N/40 step counter (stepProgress reads
  // `damageDealt`, the Avenge-style tracker per the owner's 2026-09-11 "trackers, not fractions in the text"
  // ruling), on the board AND in combat, printed as `total mod 40` (a lifetime tally since the carry-over ruling
  // 2026-09-21: 47 reads 7/40, never clamped).
  dw3_hangover: { kind: 'accurate-at-any-value', why: 'no scaling number in the text; the damage meter is the damageDealt step counter (stepProgress)' },
  // Goldvein (2026-09-19): the same Pummel meter with a Gold-next-turn body — "Pummel (6): Gain 3 Gold next turn.
  // (Once per combat)"; the printed threshold never scales, the tally is the N/6 step counter.
  k3_goldvein: { kind: 'accurate-at-any-value', why: 'no scaling number in the text; the damage meter is the damageDealt step counter (stepProgress)' },
  // Kobe (Ruby batch 2026-09-24): "Pummel (15): Get a random Ruby. (Twice per combat)". Became a subject when the
  // Pummel badge gate was derived from core's registry (R-PUMMEL-BADGE-01, 2026-10-03); same reading as its peers.
  k_kobe: { kind: 'accurate-at-any-value', why: 'Kobe (Pummel (15)): no scaling number in the text; the damage meter is the damageDealt step counter (stepProgress)' },
  k3_zapdash: { kind: 'accurate-at-any-value', why: 'Zapdash (Pummel (10), 2026-10-22): no scaling number in the text; the damage meter is the damageDealt step counter (stepProgress)' },
  s6_dw_charlie: { kind: 'accurate-at-any-value', why: 'Charlie (Season 1, 2026-12-21): the printed 4-attack cadence never scales; the per-combat attack meter is the attackSeen step counter (stepProgress, N/4)' },
  k3_frackattack: { kind: 'accurate-at-any-value', why: 'Frack Attack (2026-10-22): the printed 3 Rubies and the 3-attack cadence never scale; the per-combat attack meter is the attackSeen step counter (stepProgress, N/3)' },
  dm_todd: { kind: 'accurate-at-any-value', why: 'Impossible Todd (Pummel (20), owner balance 2026-10-10): the Imp grant is a fixed +2/+1 per instance and the threshold never scales; the damage meter is the damageDealt step counter (stepProgress)' },
  ce3_starcharter: { kind: 'accurate-at-any-value', why: 'Maestro Lux (Pummel (12), 2026-09-24): no scaling number in the text; the damage meter is the damageDealt step counter (stepProgress)' },
  // Goldilox (2026-09-24): the only live value is WHERE the card sits — in the HAND it prints the doubled gain
  // (`inHand`, the hand row). A board body (this harness mounts board/combat Units) prints the exact printed text
  // at every value, so no bag can move it; the hand half is pinned in instView.test.ts and docbotLiveText.test.ts.
  // Brood Whelp + Twilight Emissary (2026-10-10): flat targeted grants on `battlecryBuffTarget`. They became subjects
  // when Humphry's `perPlayedTribe` count joined that factory; `perPlayedTargetText` keys on that param, which only
  // Humphry carries, so their printed numbers are exact under every bag.
  // (Vaultkeeper held an accurate-at-any-value excuse here from 2026-10-10. The 2026-10-13 rework gave it a live gain,
  // so the harness reconciles it now: see its exemplar in renderedText.test.tsx.)
  d2_broodwhelp: { kind: 'accurate-at-any-value', why: 'flat battlecryBuffTarget grant; perPlayedTargetText fires only for a perPlayedTribe card (Humphry)' },
  emissary: { kind: 'accurate-at-any-value', why: 'flat battlecryBuffTarget grant; perPlayedTargetText fires only for a perPlayedTribe card (Humphry)' },
  dw3_goldilox: { kind: 'accurate-at-any-value', why: 'board/combat text is exact at any value; the hand-only doubled gain (inHand) is pinned in instView.test.ts' },
};
