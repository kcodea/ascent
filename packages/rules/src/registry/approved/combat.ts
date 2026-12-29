/**
 * APPROVED RULES — domain `combat`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';
import { HANDOFF, AVWIN_HANDOFF } from './shared';

export const COMBAT_RULES: GameRule[] = [
  {
    id: 'R-CEL-01',
    title: 'Celestial Alignment locks at combat start',
    statement:
      'Dawn, Dusk and Eclipsed are determined by board position. Alignment locks when combat begins; combat '
      + 'deaths and board contraction do not realign survivors. Eclipsed counts as both Dawn and Dusk. '
      + '(Provisional: Celestials are WIP and this may be revised.)',
    domain: 'combat',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: HANDOFF, quote: 'Alignment locks when combat begins.' }],
    // Alignment lock is pinned behaviorally: "locks at combat setup and combat never re-centres", the
    // ECLIPSE-runs-both-halves cases, and Dawn/Dusk-locked halves all live in celestial.test.ts.
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/celestial.test.ts'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-AVWIN-11',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'] },
    title: 'Rise returns at base Attack and 1 Health',
    statement:
      'A minion that Rises returns with its base Attack and exactly 1 Health, discarding its accumulated '
      + 'instance stats, unless the effect explicitly states a different return-stat rule. Independently '
      + 'applicable standing Auras are evaluated normally after the minion returns; they are not inherited '
      + 'instance buffs.',
    domain: 'combat',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: AVWIN_HANDOFF, quote: 'Rise returns at base Attack and 1 Health.' }],
    currentBehaviour:
      'Conforms: the Rise branch resets to `def.attack × (golden ? 2 : 1)` and health 1, sheds granted '
      + 'keywords/instance buffs, then `applyAuras` re-applies standing auras on top. SHARPENED by R-RISE-01 '
      + '(owner 2026-08-28): the return stats are the base values taken BEFORE any Aura or standing effect, '
      + 'with the Auras re-applied on top of the returned body — measured and pinned there.',
  },

  // ── Sitting-2 / keyword-convention rulings (owner triage 2026-08-28) ───────────────────────────────────
  {
    id: 'R-RISE-01',
    title: 'Rise returns at BASE stats first — Auras apply afterwards, and are never baked into the return',
    statement:
      'A minion that Rises returns at its printed base Attack (×2 while Gilded) and exactly 1 Health, taken '
      + 'BEFORE any Aura or standing effect is added — the return value is the printed body, never the body '
      + 'the Auras had grown. Every independently applicable Aura (Undead, Imp, Beast, Attachment, per-card '
      + 'enchants) is then re-applied to the returned body normally: a Rise under a +3/+2 Undead Aura comes '
      + 'back at base+3 Attack and 3 Health, not base/1 (Auras skipped) and not its pre-death stats (Auras '
      + 'baked in). This SHARPENS R-AVWIN-11 with the ordering: base first, Auras second.',
    domain: 'combat',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'decisions.json q-conv-keyword-r (keyword conventions, 2026-08-28)',
      quote: 'it returns with 1 health and base attack before any auras or effects are added, i.e. undead aura.',
    }],
    currentBehaviour:
      'Conforms (measured 2026-08-28): the Rise branch in simulate.ts resets to `def.attack × (golden ? 2 : 1)` '
      + 'and Health 1, sheds granted keywords / instance buffs / rally gifts, and only THEN calls '
      + '`applyAuras(minion, true)` — the from-base pass that re-adds each side-scoped Aura (including the '
      + 'buy-time slices). Pinned by the Rise-aura probe in temporalWindow.test.ts.',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'], lastVerifiedAt: '2026-08-28' },
  },
  {
    id: 'R-NEXTCOMBAT-02',
    title: 'Next-combat spells carry over to a served board and work for either side',
    statement:
      'A spell cast in the Shop for the next fight travels with the board snapshot and resolves for whichever side '
      + 'holds it: Fleeting Vigor buffs that side\'s starting minions, the banked keywords (Field Maneuvers, Last Stand, '
      + 'Executioner\'s Edge) stamp onto the same bodies, Open the Gates\' Imps join that side, Rallying Offensive '
      + 'doubles that side\'s Rallies, and Marked Target gives the holder\'s FOE\'s right-most minion Taunt at Start of '
      + 'Combat. The player\'s own fight resolves exactly as before. Pre-emptive Assault is the one exception: it is a '
      + 'PLAYER-ONLY carry and is never captured on a snapshot (R-PREEMPTIVE-PLAYER-01).',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Next-combat spell audit, 2026-10-07 (the lost spells)', quote: 'these should carry over.' },
      { kind: 'owner-chat', ref: 'Next-combat spell audit, 2026-10-07', quote: 'rallying offensive and marked target should work for opponents.' },
      { kind: 'code', ref: 'packages/core/src/combat/bankedOpeners.ts applyBankedOpeners; packages/core/src/types.ts QuestCombatMods (rallyDouble, markFoeRightmostTaunt, fleetingVigor, bankedKeywords, bankedImps, attackFirstNext); packages/sim/src/reducer.ts nextCombatBankMods' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-07. Before, these six spells were player-only: pre-baked into the player\'s combat board '
      + 'or a player-only CombatConfig flag, and spent before the snapshot was captured, so a served board lost them. '
      + 'The guard test fails a new next-combat bank that has no snapshot capture or no enemy-side application.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/nextCombatSpells.test.ts', 'packages/sim/src/nextCombatBanks.guard.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-PREEMPTIVE-PLAYER-01',
    title: 'Pre-emptive Assault is a player-only carry: an opponent never holds, casts or applies it',
    statement:
      'Pre-emptive Assault ("your minions attack first next combat") works only in the player\'s own fight. It is never '
      + 'captured on a board snapshot, a served or recorded board never applies it (one recorded before the rule is '
      + 'served without it), and no Start of Combat cast beat ever shows it for an opponent. The player\'s own fight, '
      + 'including its cast beat, is unchanged.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling for PR #1973, 2026-10-07', quote: 'pre-emptive assault is a player only carry. dont let enemies cast this' },
      { kind: 'code', ref: 'packages/sim/src/snapshot.ts snapshotBoard (omits attackFirstNext); packages/sim/src/boardSide.ts sideFromSnapshot (drops it); packages/core/src/combat/bankedOpeners.ts armedCasts (player side only)' },
    ],
    contentIds: ['preemptive'],
    currentBehaviour: 'Conforms (2026-10-07). PR #1969 captured it on the snapshot but kept it inert for opponents; it is no longer captured at all. '
      + 'AMENDED 2026-10-13 by R-SYMMETRY-01: this is now a CAPTURE policy only. The engine treats strike-first as a per-side option '
      + '(`CombatConfig.playerAttacksFirst` / `enemyAttacksFirst`, both at once cancel), so a live opponent (Versus) could hold it; recorded '
      + 'boards still never carry it.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/nextCombatSpells.test.ts', 'packages/sim/src/nextCombatBanks.guard.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-WEAKEN-01',
    title: 'Weaken sets a random enemy\'s Health to exactly 1 at the next Start of Combat, and the screen shows it',
    statement:
      'Weaken, cast in the Shop, arms the next combat. At that fight\'s Start of Combat it shows its cast, then sets a '
      + 'random living enemy above 1 Health to exactly 1 Health (one target per cast; casts stack). The weakened card '
      + 'shows 1 Health from that beat on, not its old Health until the next hit. It works the same when an opponent\'s '
      + 'board cast it, aimed at your minions.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-13 (Set 2 fixes)', quote: "weaken is simply not working, please fix this. it should SET an enemy minion's health to 1 at start of combat." },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the Weaken pass emits `sc` with setHealth: 1); packages/core/src/types.ts CombatEvent sc.setHealth; packages/ui/src/useCombatReplay.ts computeFrame (folds setHealth); packages/sim/src/snapshot.ts socBoard' },
    ],
    contentIds: ['weaken'],
    currentBehaviour:
      'Conforms from 2026-10-13. Before, the engine set the Health but emitted only a narration `sc`, which the replay '
      + 'never folded, so the weakened card kept its full Health on screen until it was hit and the spell looked dead.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/weakenSetsHealth.test.ts', 'packages/core/src/combat/nextCombatSpells.test.ts'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-SYMMETRY-01',
    title: 'Combat is 1:1 symmetric: both sides capture, read, grow, show and carry back exactly the same things',
    statement:
      'Every combat rule runs identically for the two sides. Whatever one side has (live spell power, auras, tallies '
      + 'such as the Echo count, per-card stacks, Pack Mentality growth, Blood Trail, quests that complete mid-fight, '
      + 'Echo Warden, Soulbind / bond mods, hand grants and hand buffs, rune and hero triggers) works the same for the '
      + 'other side, live during the fight, with the same events in the log (side-tagged) and the same carry-backs. '
      + 'Resolving A against B and B against A is the SAME fight up to the side swap. The one permitted difference is '
      + 'the tie-break for things that happen to both sides at once (which side resolves first at Start of Combat, '
      + 'a board-wide spray, which board mints its uids first, which side draws random hand grants from the main RNG '
      + 'stream, and which side the seeded first-attacker coin names first): `CombatConfig.firstSide`, the player by '
      + 'default. A recorded board carries everything the fight of its owner read (its full combat mods including the hero, '
      + 'its run-card uids, its first spell of the turn, Spellhide, its pending combat quests); older boards load with '
      + 'those defaulted to none.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-13 (combat side symmetry)', quote: "all of this just shows bugged logic, then. all of this should work on both sides. it's imperative that both sides are equal in what's captured, represented, buffed etc. they should be 1:1 exact" },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (SIDES / firstSide, stateOf, per-side Pack Mentality / pending quests / Blood Trail / spell power, applyAuras on both starting boards); packages/core/src/types.ts CombatConfig.firstSide / enemyAttacksFirst; packages/sim/src/snapshot.ts + boardSide.ts + opponents.ts (capture + restore)' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-13. Before, the enemy side was a pure accumulation with kept asymmetries: Pack Mentality '
      + 'and Blood Trail were player-only, an enemy Grim / spell power / Imp Aura / per-card stacks stayed frozen all '
      + 'fight, the starting Undead of the enemy never got its Lantern aura, its Herald folded no Echo multipliers, its Echo '
      + 'Warden did nothing, its spell tally started at 0, its hand grants and many rune triggers were silent, and a served '
      + 'board lost its hero mods, pending quests, Spellhide and uid-keyed bonds. R-PREEMPTIVE-PLAYER-01 is now a capture '
      + 'policy only (the engine option is per side).',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/sideSymmetry.test.ts', 'packages/core/src/combat/enemySideLive.test.ts', 'packages/core/src/combat/symmetricCarry.test.ts', 'packages/sim/src/snapshotFidelity.test.ts'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-DEMON-DMG-SHOP-01',
    title: 'A Demon that damages your minions in the Shop is a Demon dealing damage, for every card and rune that says so',
    statement:
      '"When a friendly Demon deals damage" works in the Shop as it does in a fight. Every landed hit by a friendly Demon there '
      + '(Spinetail\x27s Shout, a Shop-fired Fel Spikes or Gasket) fires Rad Rachel, Ruinous Lord, Leech, Axeman, Impossible '
      + 'Todd and the Rune of Ruins once, after the hits and before the damage-taken reactions, and before the Health the same '
      + 'Shout gives. A Shop gain is permanent (R-BUFF-PHASE-01). Ruins pays once per copy held. A spell that damages your '
      + 'minions, or a Beast that is not a Demon, is not a Demon dealing damage.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, with a picture of Ruins', quote: "this + rachel etc will count spinetail's damage dealt, correct?" },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireShopDemonDealtDamage, shop woundAll, onFriendlyDemonDamageBuffSelf; packages/core/src/combat/simulate.ts emitDemonDealtDamage' },
    ],
    contentIds: ['s6_b_spinetail', 'dm_radrachel', 'dm_ruinouslord', 'dm_leech', 'dm_chosenfiend', 'dm_todd', 'dm_felspikes', 'dm_gasket'],
    currentBehaviour: 'Conforms since 2026-12-23. Before, Spinetail\x27s Shop hits woke none of them, and Ruins, Leech, Axeman and Impossible Todd only worked in a fight.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Beasts.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-WOUND-01',
    title: 'Set 4 Beast self-damage never kills: the hit lands, fires damage-taken triggers, and its Health lands with it (Shop and combat)',
    statement:
      'When a Set 4 Beast damages your own Beasts (Hawg: 1 to itself, Eatah: 1 to each), every hit is paired with the Health '
      + 'the same effect grants, as one step that cannot kill: a 1-Health Beast takes the hit (its damage-taken triggers fire, '
      + 'Apua and Alan included) and ends net neutral. In combat the hit is real (a Ward absorbs it; the Health still lands). '
      + 'It works in the Shop and in combat alike. Damage-taken triggers fire in both phases for a landed hit from any '
      + 'source (an attack, a splash, a Blaster in the Shop). Apua and Alan print "permanently", so their combat gains carry '
      + 'back; a Beast killed by a real lethal hit is not saved by its own Apua gain. Gilded Hawg / Eatah repeat the effect '
      + '(a second tick, its own wave), so the watchers answer twice. PRESENTATION ORDER (owner 2026-10-13): every hit lands '
      + 'first on its own beat (each Health visibly drops), then the damage-taken reactions one tick per fire, then each '
      + '+Health one tick each; never merged into the hit beat, in combat and in the Shop.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner handoff 2026-10-13 (Set 4 Beasts, self-damage rule)', quote: 'Self-damage effects from these Beasts never kill a Beast: e.g. Eatah deals 1 then grants +1 Health, so a 1-Health Beast takes the damage (firing damage-taken triggers like Apua/Alan) and ends net neutral. Works in recruit AND combat (cross-phase by default).' },
      { kind: 'owner-chat', ref: 'Owner review 2026-10-13 (Set 4 self-damage beats)', quote: 'the hits should go out first on its own beat, then the buffs following the hits should roll out after. right now it’s all in one immediate beat. fix it' },
      { kind: 'owner-chat', ref: 'Owner handoff 2026-10-13 (Set 4 Beasts)', quote: 'Damage-taken triggers fire in both phases. Buffs from Apua/Alan in combat are combat-only unless the text says "permanently" (it does: these are permanent, so combat gains carry back).' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts (woundAll, withWound, the four Set 4 Beast bodies); packages/core/src/effects/factories.ts (combat woundAll, friendlyTribeHit); packages/sim/src/recruit.ts (shop woundAll, fireShopDamaged)' },
    ],
    contentIds: ['b4_hawg', 'b4_apua', 'b4_eatah', 'b4_alan'],
    currentBehaviour: 'Conforms as of 2026-10-13 (Set 4 is disabled; play it in the Scene Builder).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set4.test.ts'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-IMMUNE-SHIELD-01',
    title: 'Immune while attacking: a clear dome forms at the wind-up of every covered swing and dissipates at the settle (both sides)',
    statement:
      'A minion that is Immune while attacking (Immune Iggy, Bounty Bot, Mauron, a Bloodlust swing) wears a clear '
      + 'dome with a pearl rim, in front of it, on every swing its immunity covers: it forms as the attacker starts its wind-up, travels with it, rings '
      + 'when the counterblow it blocks lands (a defender with no Attack has nothing to deflect), and fades '
      + 'as the attacker settles back into its slot. The engine flags exactly the covered swings (`attack.immune`, '
      + 'read off the same charge count the clash spends), so once "Twice per combat" is spent the later swings show no '
      + 'shield. It plays the same for enemy minions and in every view that replays the fight. The printed "first '
      + '2 attacks each combat" on Bounty Bot counts down live in combat, like Immune Iggy.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-10-18 (immune while attacking FX)', quote: 'make an immune while attacking effect. this would apply to iggy and bounty bot as an example. they should gain a blue/gold shield when they wind up to attack that dissipates when they settle' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the effects page, where the clear dome was picked in place of the blue-and-gold shield', quote: 'ok they are all done' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (immuneSwing on the attack emit); packages/ui/src/choreo/channels/immuneShield.ts; packages/ui/src/choreo/channels/lunge.ts (onWindupStart / onSettle); packages/ui/src/choreo/engine.ts (immune ctx); packages/ui/src/moveFx/combatLooks.ts (immune-shield-form, immune-shield-deflect); packages/ui/src/cardText.ts attackImmuneText' },
    ],
    contentIds: ['d3_iggy', 'bountybot', 'mauron'],
    currentBehaviour: 'Conforms as of 2026-10-18; the clear dome from 2026-12-28 (claude/project-thread-fmk3j7).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/immuneAttackFlag.test.ts', 'packages/ui/src/choreo/immuneShield.test.ts', 'packages/ui/src/dragons1015.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-COMBAT-BODY-GUARD-01',
    title: 'A runaway summon loop is bounded: one side\x27s board holds at most 400 bodies in a fight, then summons are refused',
    statement:
      'A side\x27s combat board keeps its dead in place, so a self-feeding summon loop that keeps the living count under 7 '
      + 'could grow it without end (found 2026-10-28 by the tag-team fuzz: a dev-only Ancient pair, Xerox\x27s Avenge copy plus '
      + 'Genesis\x27s extra body, on a Wolves Den board; every death scan walks the whole board, so the fight never finished). '
      + 'Once a side has held 400 bodies in one fight, any further summon on that side is refused silently, like a full '
      + 'board but with no overflow payoff, and the fight ends normally through the usual attack budget. It is symmetric: '
      + 'the same loop on either side is cut at the same point. Ordinary boards never come near it.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'fix-pr', ref: 'PR #2361 (CI light 1/3 shard hung twice in packages/core/src/combat/tagTeam.test.ts)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts BODY_GUARD / placeSummon' },
    ],
    contentIds: [],
    currentBehaviour: 'Conforms (built 2026-10-28).',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/bodyGuard.test.ts', 'packages/core/src/combat/tagTeam.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-FINAL-HIT-01',
    title: 'The final kill, death or hit of a fight finishes every trigger it sets off, exactly as it would mid-fight',
    statement:
      'A fight ends only once everything its last event set off has resolved: the end is judged at the attack loop head, '
      + 'after the last swing\x27s deaths, Echoes, Avenges, Slaughters, summons, immediate attacks and space fills have all '
      + 'settled, so a trigger that summons keeps the fight going. Every trigger family pays on the final event the same as '
      + 'it would with the fight still running (the probe matrix pins Pummel, Slaughter, Avenge, rune Avenges, Echo summons, '
      + 'kill records, rune on-kill and damage watchers, each against a twin fight that keeps going). Flash with Ancient of '
      + 'War ("Pummel (400): get a copy of a random enemy minion. Twice per combat.") copies a living enemy when one '
      + 'remains; when the crossing hit itself felled the last enemy, it copies the body that hit just struck, and a payout '
      + 'is spent only when a copy is given. Symmetric for both sides.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-11-16 (final hit bug)', quote: 'The final kill or death etc still needs to finish all triggers' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts noteAncientPummel (struck-body fallback); the attack loop head + settleBetweenAttacks' },
    ],
    contentIds: [],
    currentBehaviour: 'Conforms as of 2026-11-16.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/finalHitTriggers.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-SLAUGHTER-MUTUAL-01',
    title: 'Every Slaughter extra fires when the killer dies in the same clash (a mutual kill), exactly like its own Slaughter',
    statement:
      'A minion that kills by attacking and dies to the retaliation in the same clash still triggers its own Slaughter '
      + '(owner 2026-07-17), and every effect that adds to or repeats that Slaughter fires too, mid-fight and on the final '
      + 'hit, for both sides. Law of Teeth (a Beast), War Council (its tribe), Author\x27s Hand (the first Slaughter each '
      + 'combat) and any "Slaughters trigger an additional time" board multiplier re-run the dead killer\x27s own Slaughter '
      + 'effects, resolved on the dead body exactly as its first Slaughter is. Blood Trail still conjures its Beast. Feeding '
      + 'Line still gives the next living Beast after the killer\x27s slot an immediate attack. Bloodscent\x27s permanent '
      + '+4/+4 lands on the dead Beast and carries home to its card. Each extra fire keeps its own beat and counts toward '
      + '"Trigger N Slaughters" as on a normal kill.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-11-17, asked "should Law of Teeth and similar Slaughter effects fire when the killer also dies?"', quote: 'yes' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts performAttack on-kill block (Law of Teeth / War Council / Author\x27s Hand / Blood Trail / Feeding Line) + set2TribalOnKill (Bloodscent)' },
    ],
    contentIds: ['q_law_of_teeth', 'q_war_council', 'q_blood_trail', 'q_feeding_line', 'rune_bloodscent'],
    currentBehaviour: 'Conforms as of 2026-11-17. Before, all six skipped their payout when the killer died in the clash, while its own Slaughter still fired.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/slaughterExtrasMutualKill.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-ODDS-ALL-MODES-01',
    title: 'The Combat Summary odds re-run the exact fight inputs in every mode, from the viewer\x27s own side',
    statement:
      'The win / draw / loss chance and the typical damage in the Combat Summary come from re-running the SAME inputs the '
      + 'real fight ran on (both boards, both run contexts including every hero, rune, quest and Ancient combat mod, the '
      + 'tie-break, and any Duos reserves) on separate odds seeds, read from the viewer\x27s chair. Solo, Practice, Ranked and '
      + 'the Scene Builder stash them in the reducer; Versus 1v1, Versus group, Versus Duos and Ranked Duos stamp them on '
      + 'each seat\x27s view of the one server fight (`perspective: enemy` for the seat that fought as simulate\x27s enemy). A '
      + 'tag-team fight\x27s odds are the TEAM\x27s, for both members. A damage multiplier the real fight applies to the '
      + 'viewer\x27s loss (Practice bots) rides the input, so the typical loss is the real blow. Spectators receive the '
      + 'player\x27s numbers over the spectate tap and never run a probe. The inputs are display only: never archived in '
      + 'Supabase.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-17', quote: 'can we also add summary chance to win etc for duos and our lobby modes?' },
      { kind: 'code', ref: 'packages/sim/src/odds.ts createOddsProbe; packages/sim/src/reducer.ts faceOmen resolveCombatVs; packages/sim/src/versus/combat.ts versusOddsInput; workers/versus/src/core/rankedMatch.ts withoutOddsInputs' },
    ],
    currentBehaviour: 'Conforms as of 2026-11-17. Before, only the solo modes showed odds (every server-resolved Versus / Duos fight and the Scene Builder tag-team fight showed none), and a Practice bot fight\x27s typical loss ignored the bot damage multiplier. Solo odds were already exact with Ancients (every Ancient combat effect rides the side mods the input captures).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/oddsParity.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-GENESIS-INHERIT-01',
    title: 'An extra copy of a summon is a copy of what was summoned, inherited stats included',
    statement:
      'When an effect makes extra copies of a summon (Ancient of Genesis, Echo Warden), each copy arrives as the same '
      + 'body the summon produced, including any stats the summoned body inherits from its summoner. Anvilshade\x27s '
      + 'Charging Soldier takes Anvilshade\x27s Attack, so every extra copy of that Soldier takes it too, never the '
      + 'printed 3/1 token.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-11-21 (67-Attack Anvilshade died with Undying + Ancient of Genesis)', quote: 'the first unit was 67 attack (as it should be) but the other copies were only 3/1. they should have also been 67 attack' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts summonMinion `attackFloor` + placeSummon passing `inheritedAttack` to Echo Warden and summonGenesisExtras; packages/core/src/effects/arena.ts echoSummonInheritAttackAndCharge' },
    ],
    contentIds: ['dw_anvilshade', 'echowarden'],
    currentBehaviour: 'Conforms as of 2026-11-21. Before, Anvilshade raised the Soldier\x27s Attack after the summon returned, so the extra copies (made inside the summon) landed at the printed 3/1.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts', 'packages/sim/src/set2Dwarves.test.ts'], lastVerifiedAt: '2026-11-21' },
  },
  {
    id: 'R-HIT-CLATTER-01',
    title: 'A struck card clatters by the damage it took; large and massive hits send an aftershock; a big kill rings out before it dies',
    statement:
      'Every card that takes damage tumbles on several axes and rings out, harder and longer the more damage THAT card '
      + 'took (never the Flurry swing index, never the Attack shown), except an attacker taking the counter-blow of its '
      + 'own swing, which by default does not react to it. Hits come in four sizes by damage: small up to 49, '
      + 'medium 50 to 149, large 150 to 499, massive 500 and up. A large hit also rattles the two cards next to the '
      + 'struck one; a massive hit sends a much larger aftershock through both rows. A Cleave clatters exactly like any '
      + 'other hit. A swing is as big as the ATTACKER hits: the size of an attack (its aftershock, shake and sounds) comes '
      + 'from what the attacker dealt, never from the counter-blow it took, so a 10 Attack unit swinging into a 5,000 '
      + 'Attack unit is a small hit. A kill by a large or massive hit rings out briefly before its death plays, and the beat waits with '
      + 'it. All of it is presentation: damage still lands at contact, the event order and the result never change, no '
      + 'new freeze is added, and a seek, a Skip, End Combat or leaving the fight returns every card to rest.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-30 (the hit and be-hit animations)', quote: 'we will want to incorporate multiple axis of rotation to create  a real "clattering" effect. we will also have increased effects as damage dealt increases.' },
      { kind: 'owner-chat', ref: 'Owner 2026-11-30 (the four sizes)', quote: 'Small is up to 49. Medium is 50-149. Large is 150-499. Massive is 500.' },
      { kind: 'owner-chat', ref: 'Owner 2026-11-30 (aftershocks)', quote: 'Large and massive should both have aftershocks. But of varying sizes obviously. Large should only affect the two units adjacent to it. Massive will be much larger' },
      { kind: 'owner-chat', ref: 'Owner 2026-11-30 (the attacker sets the size)', quote: 'if a 10 attack unit attacks into a 5000 attack unit, it hsould be a small hit, not a massive one' },
      { kind: 'owner-chat', ref: 'Owner 2026-11-30 (Cleave)', quote: 'I think cleave should clatter just the same as non cleave.' },
      { kind: 'owner-chat', ref: 'Owner 2026-11-30 (death timing)', quote: "As far as death timing goes. I'd be willing to delay a bit to let the effect ring out first" },
      { kind: 'code', ref: 'packages/ui/src/hitClatter/ (clatterPose, clatterPlan, clatterPlayer, playMoment, hitClatterConfig); packages/ui/src/choreo/deathWait.ts + compile.ts Moment.deathWaitMs; packages/ui/src/choreo/engine.ts hitDamage; packages/ui/src/useCombatReplay.ts' },
    ],
    currentBehaviour: 'Conforms as of 2026-11-30 (branch feat/hit-clatter). One exception since 2026-12-19: the minions Broad-Axe Brakka hits move as its own Clean Cut moves them (R-BRAKKA-CUT-01), with no clatter on top. Before, hit effects were sized by the attack event\x27s `swing`, which is the Flurry swing index, so every hit played at the same size, and a struck card only squashed. The pink / purple / blue hit effects (attacker at 500 / 2,000 / 5,000 Attack) stay on, with their own sounds (owner 2026-11-30); on those hits they replace the stock spark burst, and the clatter, aftershock and layered sounds play with them. The dial defaults are the first tuning pass the owner made by eye.',
    enforcement: {
      kind: 'scenario',
      refs: [
        'packages/ui/src/hitClatter/clatterPose.test.ts',
        'packages/ui/src/hitClatter/clatterPlan.test.ts',
        'packages/ui/src/hitClatter/clatterPlayer.test.ts',
        'packages/ui/src/hitClatter/playMoment.test.ts',
        'packages/ui/src/choreo/deathWait.test.ts',
        'packages/ui/src/choreo/engine.test.ts',
      ],
      lastVerifiedAt: '2026-11-30',
    },
  },
  {
    id: 'R-FX-ECHO-FOLLOW-01',
    title: 'The Echo skull follows the dying minion as its row slides',
    statement:
      'When a minion with an Echo dies in combat, the skull and the whole burst it ends in move with that minion\'s slot as '
      + 'the row closes up or makes room for a summon. Once the minion has left the board they stay at its last place, with '
      + 'no jump. The same on both sides, for several deaths at once, and for a minion that returns.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike (LEMON), 2026-12-17, relayed by the owner as something to try', quote: 'can you try having the echo effect follow the unit as it travels?' },
      { kind: 'code', ref: 'packages/ui/src/slotFollow.ts (followSlot); packages/ui/src/echoSkull/echoSkullFx.ts (playEchoSkull, slide)' },
    ],
    currentBehaviour: 'From 2026-12-17 (feat/echo-follows-unit). Before, the skull stayed where the minion stood when it died. The Shop skull is unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/slotFollow.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-COMBAT-SLOT-HOLD-01',
    title: 'A death that ends in a summon never closes its slot (Cleave aside), and dying cards stay where they stood',
    statement:
      'When a minion dies and its own Echo or Deathrattle summons in its place, its slot stays open: the card fades in '
      + 'place, and the first minion it summons appears in that slot without the row closing and opening again. Later '
      + 'summons from the same death open slots of their own; a death and its own summon in the SAME beat close and open '
      + 'together instead. A kill by a Cleave attacker closes the slot as before. '
      + 'A Rise minion returns into the slot it held while dead, without the row moving, and the tokens it summoned '
      + 'while dead stand where they will stay. A Rise minion that finds the board full does not return: its slot stays open '
      + 'too, until the first minion it summoned stands in it, and with no summon of its own the slot closes smoothly. A dead minion that still deals damage later (Fel Spikes) keeps its '
      + 'slot from its death to its last hit. Every dying card shrinks '
      + 'centred on its own slot at its own size, a plain death waits a moment after the killing hit before it plays, '
      + 'and a closing slot closes exactly one row gap. Summons open their slot at combat speed. Presentation only: the '
      + 'event order, damage and result never change.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-01 (combat smoothness, before/after recordings)', quote: "there should never be a \"closing\" animation on an event that ultimately results in summoning a minion except for cleave" },
      { kind: 'owner-chat', ref: 'Mike (LEMON) 2026-12-01, relayed by the owner', quote: 'something with echo summon dies and the warband holds the opening and then JUST before the summon they close and then snap back open' },
      { kind: 'owner-chat', ref: 'Mike (LEMON) 2026-12-01, relayed by the owner', quote: 'certain things like die right away too ... holding for a moment before the death animation' },
      { kind: 'code', ref: 'Coordinator review of the film for PR 3292, 2026-12-22: on a full board the row closed and snapped open again before the summon of a Rise minion that could not return. The owner ruling above already covers it' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (slotSummonsOf, heldSlots, killedByCleave, ghostHolds, frameOf, the holdslot / inslot anims); packages/ui/src/styles.css (.unit.dying, dyingcollapse, summonexpand, .unit.reborn, holdslot, inslot); packages/ui/src/floatConfig.ts (summoned is speed-timed)' },
    ],
    currentBehaviour: 'Conforms as of 2026-12-01 (branch fix/combat-smoothness). Before: a plain dying card drifted ~80px sideways under its neighbour (pinned to the full-size card width, left-aligned) and its slot jumped 24px wider on the first frame; a closing slot overshot by a hard-coded 22px; a Deathrattle summoner closed its slot, then its summon reopened it; a Rise return regrew its held slot from zero (neighbours jumped ~65px in one frame). A Rise that could not return was left out until 2026-12-22 (PR 3292). KNOWN GAP: the Cleave exception never applies in a real fight, because the death is logged one step after the hit and killedByCleave looks only within one step, so a Cleave kill holds its slot like any other.',
    enforcement: {
      kind: 'scenario',
      refs: [
        'packages/ui/src/combatSmoothness.test.ts',
        'packages/ui/src/combatSpeedRestyle.test.ts',
        'packages/ui/src/deathCssSpeed.test.ts',
      ],
      lastVerifiedAt: '2026-12-22',
    },
  },
  {
    id: 'R-COMBAT-GHOST-CLOSE-01',
    title: 'A held slot that is released closes smoothly',
    statement:
      'A dead minion whose slot was held open (Fel Spikes spraying after it died, or any other held body) closes its '
      + 'slot like a death when the hold ends, instead of vanishing in one frame and jumping the row. A slot handed over '
      + 'to the summon that takes it never closes. Presentation only.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-01 (combat smoothness, before/after recordings)', quote: "another area of some jank is like.... triggering fel spikes with multipliers and enemies dying and whatnot, we want the entire experience to feel really smooth and cleanly" },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (frameOf ghostLeaving, prevBeatStart); packages/ui/src/Unit.tsx (ghostleave class); packages/ui/src/styles.css (.unit.ghostleave)' },
    ],
    currentBehaviour: 'Conforms as of 2026-12-01 (branch fix/combat-smoothness). Before, Fel Spikes held slot dropped in one frame after its last volley and three neighbours jumped 65px.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/combatSmoothness.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-SHOP-DESTROY-FX-01',
    title: 'A friendly minion destroyed in the Shop plays a clear death, the same one combat plays',
    statement:
      'Whenever one of your board minions is destroyed in the Shop (Graverobber, a Shop spray such as Fel Spikes, Devour, '
      + 'a devour on arrival, an Ancient or rune that destroys), the card stays in its slot for one short beat and dies '
      + 'on screen: it dips as if struck, then flashes, swells and shrinks away grey, with combat\'s death smoke under it '
      + '(an Echo body pops under its purple skull instead of the smoke). About half a second in all; the neighbours then '
      + 'slide in to close the gap. A body that will Rise fades in place, since it comes straight back. Selling, tripling, '
      + 'returning to hand and transforming never play it. Reduced motion: a plain fade. Presentation only: the board '
      + 'commits exactly as before. THE DESTROY BEAT (owner follow-up, same day): the death gets its own short window '
      + '(360 ms, plus 110 ms for each extra destroy in the same moment, which stagger one by one), and whatever that '
      + 'moment produced after it waits for the window to end: a summon into the freed slot (its pop and landing dust), '
      + 'a buff and its numbers, an Echo payout, a nested reaction in the End of Turn timeline. Each popping death rings '
      + 'the death sound from combat once, as its ghost starts (a Rising body is silent). Rapid input reserves no window; '
      + 'reduced motion reserves the fade.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask, 2026-12-04', quote: 'make a destroy animation for things that destroy a friendly minion in shop phase. it needs to be clean, simple, but be obvious that it destroyed the unit. right now they kinda just go away.' },
      { kind: 'owner-chat', ref: 'Owner review of PR #3028, 2026-12-04', quote: 'the destroy effect is good but it overlaps with summons etc, where it probably needs a quick beat and little sound effect for it' },
      { kind: 'code', ref: 'packages/ui/src/fx/shopDestroyFx.ts (planShopDestroys, playShopDestroyGhost); packages/ui/src/Recruit.tsx (RowFlip cue effect + box cache); packages/sim/src/recruit.ts (fireOnFriendDeath stamps the death cue, spellDevour); packages/ui/src/choreographer/destroyBeat.ts + compileTimeline.ts (the destroy window)' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-04 (feat/shop-destroy-fx). Before, the death cue fired after the body had left the DOM, so '
      + 'its smoke found no anchor and never played, and the card was simply gone in the next frame. A spray death, a '
      + 'devour on arrival and Devour stamped no cue at all. An End of Turn destroy is unchanged (its body stays on '
      + 'screen until the turn commits).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopDestroyCue.test.ts', 'packages/ui/src/fx/shopDestroyFx.test.ts', 'packages/ui/src/choreographer/destroyBeat.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-COMBAT-ROW-CAP-01',
    title: 'A combat row never shows more than seven minions',
    statement:
      'Minions already at 0 Health die before anything is summoned beside them, so a row never draws more than its '
      + 'seven slots, even when a volley drops several minions at once and one of them summons. Presentation order only: '
      + 'the simulation order and result never change.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike (LEMON) 2026-12-01, relayed by the owner', quote: 'ive seen some random moments where like the start of turn board (useually opponent) will expand beyond 7 minions momentarily before fixing itself' },
      { kind: 'code', ref: 'packages/ui/src/choreo/doomedDeaths.ts (hoistDoomedDeaths), wired first in packages/ui/src/choreo/replayOrder.ts' },
    ],
    currentBehaviour: 'Conforms as of 2026-12-01 (branch fix/combat-smoothness). Before, a Start of Combat volley that left four bodies at 0, followed by a Deathrattle summoning five, drew 11 minions in a row for several beats (found by folding 300 random full-board fights).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/combatSmoothness.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-COMBAT-ANIM-LIFETIME-01',
    title: 'A death, summon or Rise animation always plays to its end',
    statement:
      'A dying minion stays on screen until its slot has finished closing, and a summon or a Rise return keeps its '
      + 'entrance until it has finished playing, even when the next beat comes sooner (a summon right after a death, the '
      + 'combat speed ramping up). Nothing is cut off mid-animation and the row never jumps to catch up. A seek, a Skip or '
      + 'the end of the fight drops anything still playing. Presentation only.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-01 (combat smoothness pass 2)', quote: 'look at the REST of combat and find any other potential jank that can be smoothed out' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-01', quote: 'Fix the combat stuff' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (dyingCollapseMs, entranceToken, entranceMs, the lifeRef linger / entrance holds; visibleFrame is the held frame)' },
    ],
    currentBehaviour: 'Conforms as of 2026-12-01 (branch fix/combat-smoothness). Before, measured live with the speed ramp on: a Deathrattle death removed at 0.45 of 0.67 s snapped its neighbours 51px, a summon opening cut by a buff beat snapped 41px, a Rise return pop was cut by its own next swing at 0.36 of 0.7 s.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/combatSmoothness.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-FX-ECHO-SKULL-01',
    title: 'An Echo dissolves the dying card and draws it into its skull, then bursts into a ring of smoke',
    statement:
      'When a minion with an Echo dies, the purple skull pops up on it and the card starts to dissolve almost at once. What is '
      + 'left of the card is then pulled into the skull, holes and all, as one motion, and the skull bursts: a smoky ring comes out of the '
      + 'skull itself and rolls outward, with a few thin curls and embers. The card dissolves and leaves only once. When the '
      + 'Echo goes off on a minion that stays on the board, that minion stays whole and the ring rolls out behind it. The Attack and Health of '
      + 'every minion on the board stay readable, and as those of a dying minion fade the mist closes over them, so no shadow of the medallions is left in it at any combat speed. Nothing darkens the board, and Echoes that go off together overlap. It looks the same in combat for '
      + 'both sides, in the Shop and at End of Turn, and its sounds, their timing and everything that follows an Echo are not changed by it.',
    domain: 'combat',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-27, choosing concept A ("The Same Skull, Cleaner")', quote: 'lock in A for echo' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-27, after watching concept A again', quote: 'at about 30 milliseconds is when the card should start dissolving like the original idea had, and then it moves into that swirling effect. So if you look at option B, the skull echoes, you\'ll see the card sort of dissolving away. We still want that effect to start happening at around the 30 millisecond mark, and then the pull-in effect that you have at about 290 milliseconds, we want that as well. But it should be kind of combined with that original dissolve effect. So maybe it starts a little bit later than 30 milliseconds.' },
      { kind: 'code', ref: 'packages/ui/src/echoSkull/ (echoDraw.ts, echoSkullFx.ts, echoTiming.ts); packages/ui/src/pixiFx.ts (deathrattle)' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-27, playing it in the local preview, with a screenshot of a combat death', quote: 'when the unit echo triggers, you can see a slight shadow of the attack and health medallions underneath' },
      { kind: 'fix-pr', ref: 'PR #3373 (the Echo skull rebuilt as concept A, with the early dissolve, and the medallion shadows gone from the mist)' },
    ],
    currentBehaviour: 'Conforms as of 2026-12-27 (PR #3373). A body with an exit of its own (Grim\'s burn, a cut, an execute, a Rise) keeps it and still gets the skull. PARTIAL: an Echo set off in combat by another minion, without a death, still shows no skull, as before.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/echoSkull/echoSkull.test.ts'], lastVerifiedAt: '2026-12-27' },
  },
];
