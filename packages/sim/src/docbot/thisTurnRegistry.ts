/**
 * THE "THIS TURN" REGISTRY — R-TURN-01's printed-text half (owner ruling 2026-08-27, q-carry-demand-encore):
 *
 *   "'This turn' terminology runs from shop through that turn's combat, and ends at the start of the next
 *    shop turn. so this effect should absolutely carry over into combat. use this language and logic moving
 *    forward and to retroactively fix issues."
 *
 * The subject list is DERIVED, never hand-curated: `thisTurnRule.test.ts` sweeps every content def whose
 * PRINTED text says "this turn" (cards + golden texts, runes, quests, gifts, hero powers) and requires each
 * id to carry a classification here. A new "this turn" effect therefore cannot ship unclassified, and a
 * stale entry (the text no longer says "this turn") fails loudly.
 *
 * Kinds:
 *   · 'conforms'            — the turn-scoped state IS readable/consumable through that turn's combat
 *                             (threaded into the combat side, resolved at End of Turn while the tally is
 *                             live, or replayed at settle before the rollover clears it). Cite the channel.
 *   · 'no-combat-meaning'   — nothing in the combat half of the turn can consume it (shop costs, sells,
 *                             buys, shop-offer enchants, plays from hand). Say why combat can't touch it.
 *   · 'violation-fixed'     — was a gap; fixed, with the PR/channel cited.
 *   · 'confirmed-violation' — the scan found a real gap that is NOT yet fixed. Visible and ratcheted in the
 *                             test — this list must never grow silently, and each entry cites R-TURN-01.
 */

export interface ThisTurnClassification {
  kind: 'conforms' | 'no-combat-meaning' | 'violation-fixed' | 'confirmed-violation';
  /** One line a future reader can verify, citing the carry channel or the reason combat can't consume it. */
  why: string;
}

export const THIS_TURN_CLASSIFIED: Readonly<Record<string, ThisTurnClassification>> = {
  // ── Equipment ──
  d3_vellum: { kind: 'no-combat-meaning', why: 'Vellum prints the wording of its Equipment Royal Edict: "your next 3 spells cast from hand this turn cast an additional time". Only a spell cast FROM HAND spends a charge, and a fight never casts from hand, so the charges have no combat half to lose. They are cleared at the turn rollover and excused in the carry-over scan for the same reason (R-TURN-01 conform, R-EQUIP-EDICT-01).' },
  k3_prismpick: { kind: 'no-combat-meaning', why: 'Prismpick Artificer prints the wording of its Equipment: "your next Choose One card this turn gains both effects". Choose One is resolved when a HAND card is played in the SHOP — a fight never plays one — so the armed charge has no combat half to lose. It is cleared at the turn rollover and excused in the carry-over scan for the same reason (R-TURN-01 conform).' },

  // ── gifts ──
  gift_encore: { kind: 'violation-fixed', why: 'Demand an Encore, "your Shouts trigger an extra time this turn": the extras used to evaporate at the shop/combat boundary. Fixed 2026-08-27 under R-TURN-01 — threaded as questCombatMods.encoreExtra, consumed by ctx.shoutCarryExtras on EVERY combat-triggered Shout (a turn-long buff, mirroring the shop counter).' },
  gift_arcane_clearance: { kind: 'no-combat-meaning', why: 'this-turn Shop-spell discount; nothing in the combat half of the turn can pay a cost (R-TURN-01 conform)' },
  gift_friends_family: { kind: 'no-combat-meaning', why: 'this-turn Shop-minion discount; nothing in the combat half of the turn can pay a cost (R-TURN-01 conform)' },

  // ── Start-of-Combat readers of a shop-turn tally — the tally IS threaded into the combat side ──
  dw_oaf: { kind: 'conforms', why: 'ARCHIVED. SoC repeats per Dwarven Ale cast this turn — reads arena.alesLastTurn(), threaded as combatSide.alesLastTurn = s.alesCastThisTurn at the faceOmen build' },
  sp3_kindled: { kind: 'conforms', why: 'Rally gains Attack per Spirit played this turn — threaded as combatSide.spiritsPlayed at the faceOmen build, read via ctx.spiritsPlayedFor' },
  u3_bicyclebob: { kind: 'conforms', why: 'overflow grant improves per Undead played this turn — threaded as the per-tribe combatSide.tribesPlayed map at the faceOmen build (and on the board snapshot), read via ctx.playedThisTurnFor(side, "undead") through the shop-and-combat arena body (2026-09-18)' },
  rune_elders_voice: { kind: 'no-combat-meaning', why: "Elder's Voice (owner rework 2026-11-21): End of Turn repeats the first Shout PLAYED this turn twice. It resolves in the Shop's End of Turn off RunState.eldersVoiceShout (recorded at playCard, cleared at the turn flip); a fight never plays a card and runs no End of Turn, so nothing carries" },
  sp3_nurturer: { kind: 'no-combat-meaning', why: 'End of Turn repeats per Spirit played this turn — resolves in the shop at End of Turn (spiritsPlayedThisTurn), nothing to carry' },
  sp3_treasurer: { kind: 'no-combat-meaning', why: 'a Gold discount on the next Spirit bought this turn (RunState.spiritDiscount) — pure shop economy, cleared at the turn flip' },
  abhorrenthorror: { kind: 'conforms', why: 'SoC gains the Fodder consumed this turn — threaded as combatSide.fodderConsumedAtk/Hp at the faceOmen build' },
  runescale: { kind: 'conforms', why: 'SoC buffs per Shop spell cast this turn — reads ctx.spellsThisTurnFor, threaded as combatSide.spellsThisTurn' },

  // ── combat-triggered Shouts whose economy body replays at SETTLE, while the turn is still open ──
  d2_humphry: { kind: 'conforms', why: 'Humphry (owner 2026-10-10): the Shout sizes one lump buff by the Dragons played this turn. A Shop play reads playedThisTurn at play time (its own play included, R-HUMPHRY-01); a combat re-fire reads the frozen per-tribe map (combatSide.tribesPlayed via ctx.playedThisTurnFor) through the shared arena body' },
  d2_recaller: { kind: 'conforms', why: 'Recollection (its Equipment since 2026-12-11; a Shout before) copies the last Shop spell cast this turn (lastSpellThisTurnId, the turn-scoped field, audit 2026-07-31). It is used in the Shop, inside the turn it reads.' },
  dw_dorrin: { kind: 'conforms', why: 'Baby Gastrid: Shout buffs per Gold spent this turn. A combat-triggered fire defers to settle, where the recruit factory reads the still-live goldSpentThisTurn and auto-picks an eligible Dwarf (2026-08-25 fix) — the window read is correct; the buff landing on the run board post-fight is the standing economy-defer convention' },

  // ── instant spells that read the tally at cast (the cast IS inside the window) ──
  s6_patchjob: { kind: 'conforms', why: 'the Season 1 Patch Job: the same cast-time read of goldSpentThisTurn, new numbers' },
  s6_hoardflame: { kind: 'conforms', why: 'the Season 1 Hoardflame: the same cast-time read of the Dragons-played tally, new numbers' },
  s6_dm_jumbo: { kind: 'no-combat-meaning', why: 'the Season 1 Enigma: the same shop-OFFER enchant for this turn as dm_jumbo, new numbers' },
  s6_d3_vellum: { kind: 'no-combat-meaning', why: 'the Season 1 Vellum (Equipment s6_royal_edict): its "next Shop spell this turn casts twice" charge is only spent by a cast FROM HAND, as d3_vellum' },
  patchjob: { kind: 'conforms', why: 'instant: reads goldSpentThisTurn at cast time' },
  hoardflame: { kind: 'conforms', why: 'instant: reads the Dragons-played tally at cast time' },
  crescendo: { kind: 'conforms', why: 'instant: reads the Spirits-played tally (playedThisTurn) at cast time — set 3, 2026-09-10' },
  stellarchorus: { kind: 'conforms', why: 'instant: reads the any-spell tally (spellsThisTurn + rubyCastsThisTurn) at cast time — set 3 tranche II, 2026-09-10' },
  d2_cinderchef: { kind: 'conforms', why: 'Rally reads shopSpellsThisTurn (Shop-pool casts, reset in the rollover); combat seeds it from the recruit turn and raises it LIVE on every mid-fight Shop cast (spellResolved), R-CINDERCHEF-01 — 2026-11-15' },
  ce3_conductor: { kind: 'conforms', why: 'combat Rally reads the first spell id of the recruit turn, frozen on the combat side state at combat start (firstSpellThisTurnId) — set 3 Celestials, 2026-09-11' },
  ce3_shootingstar: { kind: 'conforms', why: 'Shout reads spellsThisTurn at play time (the Spirit Worgen read), instant; a combat-triggered fire defers to settle (replayEconomyBattlecry), before the rollover clears the tally — set 3 Celestials Starform roster, 2026-09-12' },

  // ── End-of-Turn consumers — EoT resolves in the shop half, with the whole turn\'s tally live ──
  chronostaff: { kind: 'conforms', why: '"EoT effects trigger 1 more time this turn": folded into endOfTurnRepeats at faceOmen, so the extra applies to the EoT that ends this very turn' },
  ropewrangler: { kind: 'conforms', why: 'EoT casts Lasso, repeated per 10 Gold spent this turn — resolves at EoT with the full tally' },
  dw_foreman: { kind: 'conforms', why: 'EoT buffs per card played this turn — resolves at EoT with the full tally' },
  dw3_striker: { kind: 'conforms', why: 'Kringle-shaped (set 3): EoT buffs its neighbours per card played this turn — resolves at EoT with the full tally' },
  n3_shredder: { kind: 'conforms', why: 'Shredder (set 3, 2026-09-18): EoT buffs the ends per held Equipment UNUSED this turn — resolves at EoT reading the per-Equipment usedThisTurn marks BEFORE expireEquipmentTurn clears them (the Amplification ordering); nothing to carry into combat' },
  d2_runefire: { kind: 'conforms', why: 'ARCHIVED. EoT re-casts the last Shop spell cast this turn — resolves at EoT while the record is live' },
  d2_spellvault: { kind: 'conforms', why: 'ARCHIVED. EoT copies the first Shop spell cast this turn — resolves at EoT while the record is live' },
  rune_spending: { kind: 'conforms', why: 'EoT buffs per Gold spent this turn — resolves at EoT with the full tally' },
  rune_recollection: { kind: 'conforms', why: 'EoT copies the first spell cast this turn — resolves at EoT while the record is live' },
  rune_action: { kind: 'conforms', why: 'EoT buffs per card played this turn — resolves at EoT with the full tally' },
  rune_recurrence: { kind: 'conforms', why: 'EoT re-casts the first Shop spell cast this turn — resolves at EoT while the record is live' },
  rune_lapidary: { kind: 'conforms', why: 'EoT plays a Ruby per card played this turn — resolves at EoT with the full tally; the Ruby buffs bake onto the board before combat' },
  rune_ancestral_roar: { kind: 'conforms', why: 'EoT gives every Dragon one +6/+6 lump per Shout FIRE this turn (balance 9/23) — resolves at EoT with the full `shoutFiresThisTurn` tally; the buffs bake onto the board before combat' },

  // ── shop-action scopes: nothing in the combat half can consume them ──
  quicksale: { kind: 'no-combat-meaning', why: '"the next minion you sell this turn": selling exists only in the shop half' },
  funeralonloan: { kind: 'no-combat-meaning', why: '"if you play it this turn": playing from hand exists only in the shop half; the borrowed flag is run bookkeeping cleared at the rollover' },
  spiritworgen: { kind: 'no-combat-meaning', why: 'the improve clause reads spells cast this turn at TRIGGER time, and its trigger (you play a Beast/Dragon) exists only in the shop half' },
  dm_jumbo: { kind: 'no-combat-meaning', why: 'Enigma: shop-OFFER enchant for this turn (tavernBuyBonusTurn); same shape as dm_nightmarket' },
  dm_nightmarket: { kind: 'no-combat-meaning', why: 'shop-OFFER enchant for this turn; a bought minion\'s stats bake permanently, the un-bought enchant enchants offers combat never sees' },
  rune_merchants_chorus: { kind: 'no-combat-meaning', why: 'shop-OFFER enchant for this turn (tavernBuyBonusTurn); same shape as dm_nightmarket' },

  // ── hero powers ──
  'hero:frank': { kind: 'no-combat-meaning', why: 'Frantic Frank\'s Clearance marks SHOP minions 2 Gold this turn; costs exist only in the shop half' },
  'hero:sable': { kind: 'conforms', why: 'Soulbind\'s bond is threaded as questCombatMods.soulbind and simulate() mirrors stat gains between the bound bodies IN combat — the bind spans the whole turn as printed' },
  'hero:mimic': { kind: 'conforms', why: 'the adopted power is the run\'s power until the next turn-start Discover replaces it, so it is live through this turn\'s combat' },

  // ── The Storyteller's legends (2026-12-27) ──
  fable_inventor: { kind: 'no-combat-meaning', why: 'Inventor (Fable): the Discovered Equipment "is free this turn", and an Equipment is used only in the Shop' },

  // ── Set 3 batch 2, tranche B (2026-09-16) ──
  sp_lastorders: { kind: 'no-combat-meaning', why: 'Last Orders (Cascades): "your next Ale this turn casts twice" multiplies an Ale CAST FROM HAND (`lastOrdersArmed`, read by `spellCasts`, the hand-cast count); a fight never casts from hand, and the turn rollover clears the charge (the Last Call rune shape)' },
  rune_quick_release: { kind: 'no-combat-meaning', why: 'Quick Release: "your next Equipment activation costs 0 this turn" — an Equipment PRICE, and Equipment activates only in the shop; the arm (`quickReleaseArmed`) is spent by the next activation or cleared at the rollover (R-TURN-01 conform)' },
  // ── Cascades Beasts (owner 2026-11-29) ──
  b2_warcolt: { kind: 'conforms', why: 'War Colt (owner 2026-12-11): Rally, a Beast in hand gains +2/+2 for every Beast you played this turn. A Shop Rally reads the live count (`playedThisTurnFor`); a combat Rally reads the per-side `tribesPlayedThisTurn` frozen at the faceOmen capture, before the rollover clears it, the same seed Fetch and Humphry use. Pinned by packages/sim/src/balance1211.test.ts' },
  b2_fetch: { kind: 'no-combat-meaning', why: 'Fetch prints the wording of its Equipment Treat Bag: "Repeat for every Beast you played this turn". An Equipment activates only in the Shop, where the count (`playedThisTurnFor`) is live, so nothing in the combat half of the turn can read or lose it' },
};
