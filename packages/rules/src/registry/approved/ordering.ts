/**
 * APPROVED RULES — domain `ordering`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const ORDERING_RULES: GameRule[] = [
  {
    id: 'R-ORD-01',
    title: 'Improving grants read their step live, even mid-wave',
    statement:
      'An improving grant re-reads its current step for EVERY individual application, including within one '
      + 'simultaneous wave: when one Cleave kills two Mama Pups under Beardsley, the four summoned Pups are '
      + 'paid +3/+3, +3/+3, +3/+3, then +6/+6 — the step advances mid-resolution. Depth-first resolution '
      + 'with live magnitudes is the engine-wide rule.',
    domain: 'ordering',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-order-improve-steps-mid-resolution (triage round 2, 2026-08-27)', quote: 'APPROVE — live steps are the rule; every summon re-reads the current step, waves included.' }],
    currentBehaviour: 'Conforms — golden G4 (orderGoldens.test.ts) pins the mid-wave step advance.',
    enforcement: { kind: 'oracle', refs: ['orderGoldens'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-ORD-02',
    title: 'Shop: on-summon auras resolve before the played minion\'s own Shout',
    statement:
      'Playing a minion fires on-summon auras on it (with live improve steps) BEFORE its own Shout/Battlecry '
      + 'resolves: Den Mother grants the played Pennycat the base +2/+2, improves, and Pennycat\'s '
      + 'Shout-summoned Stray then receives the improved +4/+4. This is combat\'s R-ORD-01 rule applied '
      + 'consistently in the shop.',
    domain: 'ordering',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-order-shop-aura-before-shout (triage round 2, 2026-08-27)', quote: 'APPROVE — aura-first with live improve steps is the rule (matches combat\'s G4 ruling).' }],
    currentBehaviour: 'Conforms — golden G6 (orderGoldens.test.ts) pins aura-before-Shout with the improved grant on the token.',
    enforcement: { kind: 'oracle', refs: ['orderGoldens'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-ORD-03',
    title: 'A right-most Consume always takes the right-most edible offer — a bonus bite never displaces it',
    statement:
      'A card that Consumes "the right-most minion in the Shop" (Bob Blart, Grevlin & Co., Hunger) eats the '
      + 'right-most EDIBLE offer — the last minion in the row, skipping any spell or Ruby to its right — every time '
      + 'it fires, and the check never fails while an edible offer exists. An extra Consume granted alongside it '
      + '(Bottomless Banquet\'s "the first Consume each turn eats twice") takes ANOTHER offer and must not shift the '
      + 'row under the primary pick: the named target is still eaten.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (Mike\'s report, relayed)', quote: 'blart always consumes right-most and never fails that check' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts consumeShopMinion (the primary offer re-resolved by uid after the Banquet bite); rightmostShopMinion; consumeShopRightmost' },
    ],
    contentIds: ['dm_gourmand', 'dm_grevlin'],
    currentBehaviour:
      'Conforms — 2026-09-10 (PR #1401). The Banquet bite spliced the row BEFORE the primary bite, so a right-most '
      + 'index fell off the end: only the left-most was eaten and the right-most survived.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2Demons.test.ts', 'packages/sim/src/set2FinalQuests.test.ts', 'packages/sim/src/contentBatchAug14.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-ORD-04',
    title: 'A shop Rise resolves — and is SHOWN — after its Echo, on its own beat',
    statement:
      'When a minion with Rise dies in the shop (Deathfibrillator, Cage Breaker, Funeral on Loan), its Echo and the '
      + 'death watchers resolve first and the body returns afterwards — and the presentation must read the same way: '
      + 'the return is its own beat, opened after the death/Echo beat closes, exactly as combat gives the reborn '
      + 'return its own resolution step. The risen body may never land in the same commit as the Echo.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (bug report)', quote: 'deathfibrillator - the minion is rising before triggering the echo, which is wrong. a minion\'s echo always goes off before it rises.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts settlePendingDeath (death beat `system:destroy:shopDeath`, then a `system:destroy:shopRise` beat for riseReturn + fireOnRise); packages/core/src/combat/simulate.ts killOrReborn (the second nextStep before `reborn`)' },
    ],
    contentIds: ['u3_ems', 'u3_cagebreaker'],
    currentBehaviour:
      'Conforms — 2026-09-10 (PR #1402). The state order was already Echo → watchers → Rise (R-RISE-05); the shop '
      + 'ran the return inside the death beat, so the new body was on screen the instant the Echo played.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3Undead.test.ts', 'packages/sim/src/shopDestroy.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-ORD-05',
    title: '"Attacks immediately" cuts the line — right after its summon, before the next normal attacker, and between the swings of a Flurry',
    statement:
      "A minion summoned to \"attack immediately\" (Living Echoes' Sunmane Herald, Kurse's Gemheart Golem, "
      + "Violet Whelp's Whelp, Tamer's whelp, Spear Warden, Charging Soldier, Trooper, …) strikes as soon as its "
      + 'summon lands and the event that summoned it has settled, BEFORE the next normal attacker is chosen. That '
      + 'holds for every summon point between attacks, including one made after the death cascade (a "while you '
      + 'have space" rune filling a freed slot). It DOES interrupt a Flurry: a summon queued by swing 1 lands and '
      + 'strikes between the two swings (never inside the lunge of swing 2), then the Flurry minion swings again if it '
      + 'still lives. Several summoned together each summon and strike in '
      + 'summon order. The immediate strike does not consume or shift the normal attack pointer; the body then '
      + 'joins the rotation (appended at the right) and takes its regular turn too.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (bug report)', quote: "when the sunmane is summoned, it is supposed to attack immediately after being summoned, cutting in front of the order. a \"attacks immediately\" mechanic cuts the line. this doesn't interrupt a flurry attack, but it does interrupt other attack orderings if something is summoned to attack immediately." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Flurry reversal)', quote: 'revert one attack immediately change - a minion summoned that attacks immediately SHOULD interrupt a flurry. sorry for the mistake on my end there' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts performAttack (the between-swings flush at the top of the swing loop); settleBetweenAttacks (flush → resummons → fillFreeSlots, repeated while an immediate attacker is queued); performAttack wind-up flush scoped by windupSeq' },
    ],
    contentIds: ['rune_living_echoes', 'b2_sunmane', 'k3_kurse', 'twilightwhelp'],
    currentBehaviour:
      "Conforms — 2026-09-26. Living Echoes summoned in fillFreeSlots AFTER the between-attacks flush, so the "
      + "deferred Sunmane waited for the NEXT attacker's wind-up flush: that attacker lunged, the Sunmane landed and "
      + "swung, then the lunge's hit landed. Separately, the wind-up flush drained summons left by a Flurry's first "
      + 'swing between its two swings. REVISED later 2026-09-26 by the owner: the Flurry IS interrupted, cleanly '
      + '(fix/immediate-interrupts-flurry): the summon strikes between the swings, not inside the lunge of swing 2.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/attackImmediatelyOrder.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-NEXTCOMBAT-03',
    title: 'Every next-combat spell shows its cast at Start of Combat, on its caster\'s side',
    statement:
      'When a banked next-combat spell resolves, the fight shows it being CAST as a Start of Combat beat of its own: '
      + 'the spell\'s card appears through the same cast preview a rune\'s cast uses, then its effect lands (the buff, '
      + 'the keyword, the Imps, the Taunt, Weaken\'s Health drop); a spell that acts later in the fight (Decoy Sigil, '
      + 'Solid Ground, Stolen Initiative) shows its cast as the fight opens. The player\'s casts show on the player\'s '
      + 'side, where rune previews show; an opponent\'s show on the RIGHT side of the screen, mirrored opposite the '
      + 'player\'s. The beat is part of the recorded combat log, so a replay shows it too.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Next-combat spell audit, 2026-10-07 (the cast beat)', quote: "we need to show these spells being cast in a start of combat beat. can you use the spell preview that we use for runes except that can also be for start of combat spell casts? for opponents, they should cast on the right side of the screen opposite where the player's side is." },
      { kind: 'code', ref: 'packages/core/src/types.ts CombatEvent bankedCast; packages/core/src/combat/bankedOpeners.ts openingEvents; packages/ui/src/choreo/kinds.ts (bankedCast kind), score.ts (bankedCastFx), channels/bankedCast.ts; packages/ui/src/castPreview.ts showBankedCastPreviews' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-07. Before, only Fleeting Vigor had a Start of Combat moment (a narration line and its '
      + 'buffs); the other banks were pre-baked into the starting board or acted silently.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/bankedCast.test.ts', 'packages/sim/src/nextCombatSpells.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-FX-WAVE-WINDUP-01',
    title: 'A volley a swing\x27s wind-up sprays plays before the strike, as its own beat, with the effect its card binds',
    statement:
      'When a swing\x27s own wind-up produces a wave volley (Gasket\x27s Rally, one wave per pass), the attacker holds its '
      + 'wind-up while each pass plays as its own beat, then strikes (or settles, when a pass killed its target). A pass is '
      + 'not the melee exchange, and the clash after the passes keeps its melee pair. The card chooses how a pass is shown: '
      + 'a per-unit effect plays once on every unit the pass struck (the defender included), thinned evenly to its fan '
      + 'budget when the pass is wide; a board-wide effect plays ONCE per pass, never on the card\x27s own melee strike, and '
      + 'leaves each victim its ordinary hit. Gasket: his own effect and its sound play on him at the Rally medallion '
      + 'pulse, he holds the wind-up a little longer so the damage lands on the sizzle in that sound, the board-wide burst '
      + 'plays once on each pass, and each pass stays a brief moment after its damage before anything that follows it. '
      + 'Since 2026-12-16 Gasket\x27s effect and burst are one fel fire roar per pass (R-FELFIRE-FX-01).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner FX for Gasket 2026-10-10', quote: 'plays on all valid targets, aka all non-friendly demons' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, Gasket Rally effect', quote: 'its the effect on gasket himself, bind it to on rally- making the global hit now' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, Gasket board-wide burst', quote: 'i added a gasket-burst effect that i want to go off right after the rally effect' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, Gasket damage timing', quote: 'i want the damage to hold a bit while also moving the sizzle a bit earlier in the sound clip' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, Gasket breath', quote: 'can there be a 200ms pause AFTER the damage is dealt before any followup reactions occur? just a brief moment' },
      { kind: 'code', ref: 'fx/gasket-rally: packages/ui/src/choreo/score.ts (pass fan-out); packages/ui/src/choreo/channels/windupWaves.ts passSettleMs; packages/ui/src/choreo/bindings.ts (pass, holdMs, settleMs); packages/ui/src/useCombatReplay.ts (own-Rally also + hold, the settle on the beat clock)' },
      { kind: 'code', ref: 'packages/ui/src/choreo/channels/windupWaves.ts wavesAheadOf; packages/ui/src/combatBeats.ts meleePairOfImpact/attackerOfImpact (skip wave beats); packages/ui/src/fx/fanBudget.ts; packages/ui/src/choreo/score.ts (struck fan-out intensity)' },
    ],
    contentIds: ['dm_gasket'],
    currentBehaviour: 'Conforms as of 2026-11-12 (fx/gasket-rally). PARTIAL on timing: the wind-up hold that lines the damage up '
      + 'with the sizzle is tuned for 1x; the hold scales with combat speed and the sound does not, so at faster speeds the '
      + 'damage lands before the sizzle. The hold itself (holdMs) is pinned only as binding data, not by a timeline test.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/gasketBeats.test.ts', 'packages/ui/src/choreo/score.test.ts', 'packages/ui/src/choreo/bindings.test.ts'], lastVerifiedAt: '2026-11-12' },
  },
  {
    id: 'R-DEMON-DMG-BEATS-01',
    title: 'A buff a Demon\x27s landed hit causes plays at that hit, with a tendril from its source, before anything after it',
    statement:
      'When a friendly Demon\x27s landed hit fires a reaction that buffs (Rad Rachel, Ruinous Lord, Impossible Todd, Leech, '
      + 'Axeman), that reaction presents in real time, at the hit: a tendril of the source\x27s tribe flies from the source to '
      + 'each minion it buffs, and the number lands with it (a pass that fires it many times plays one tick per '
      + 'fire: R-DEMON-DMG-BEATS-02). For a wave pass (Gasket\x27s Rally, a Fel Spikes volley) the pass lands, '
      + 'then its reactions play as their own beat, then the next pass or the parked swing\x27s strike: Gilded Gasket is '
      + 'pass, reactions, pass, reactions, strike. A melee hit\x27s reactions play right after the clash, before the next '
      + 'attack. The Shop presents the same reactions as their own nested beats under the hit, one tendril per (pass, '
      + 'source, minion). Presentation only: the engine already resolves each buff at its hit, and nothing about the '
      + 'outcome changes.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-11 (Rad Rachel tendrils, real-time Demon-damage buffs)', quote: 'with gasket, when gasket winds up and ralliy procs, damaging the units it does, rad rachel\x27s tendrils should go out THEN, before the gasket\x27s attack goes off' },
      { kind: 'code', ref: 'packages/ui/src/choreo/hitReactions.ts hitReactionStart; packages/ui/src/choreo/compile.ts + combatBeats.ts buildBeats (the wave split); packages/ui/src/choreo/clock.ts holdMs (lead + read); packages/ui/src/useCombatReplay.ts echoDeliveryLead/scheduleEchoVolleys; packages/core/src/presentation/policies.ts (ownBeat on the friendlyDemonDealtDamage reactions); packages/sim/src/recruit.ts fireShopDemonDealtDamage' },
    ],
    contentIds: ['dm_radrachel', 'dm_ruinouslord', 'dm_todd', 'dm_gasket', 'dm_felspikes'],
    currentBehaviour: 'Conforms as of 2026-10-11. Before, a pass folded its reactions into the hit: no tendril, and the numbers appeared when the stat hold timed out.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/demonDamageBeats.test.ts'], lastVerifiedAt: '2026-10-11' },
  },
  {
    id: 'R-DEMON-DMG-BEATS-02',
    title: 'Every trigger fire is its own tick: a pass lands whole, then its reactions step in one fire at a time; no reactor ever folds into the pass',
    statement:
      'Every trigger fire of a reaction gets its own tick. A wave pass (each Gasket Rally pass, each Fel Spikes volley) is '
      + 'its own beat and lands whole (every hit at once, no left-to-right sweep). Its reactions then play as one tick per '
      + 'landed hit: every reactor that hit fired (Rad Rachel, Ruinous Lord, Impossible Todd, Leech, Axeman, Ruins) '
      + 'plays in that tick, and every buffed minion\x27s number steps up by that one fire, never the summed lump. Ticks are '
      + 'REACTION_TICK_MS (160 ms) apart, the chain compressed to at most REACTION_CHAIN_CAP_MS (1.6 s), both one tunable '
      + 'constant in choreo/hitReactions.ts; the beat clock, the Fel Spikes spike schedule and the volley hold all wait '
      + 'reactionChainMs(ticks). The reaction beat exists whatever else the reactors emit (a Todd Imp aura, a Ruins '
      + 'pulse): those ride the reaction beat and never fold the reactions back into the pass. The same per-fire stepping '
      + 'applies to a stand-alone buff wave of several fires (a cleaving Demon\x27s hits) and a multiplied Rally (Gilded '
      + 'Echohorn\x27s procs). A spell\x27s buffs (Dragonflame) are never chained: its presentation is the reference. Tendrils '
      + 'draw on every tick while the ribbons alive at once fit CHAIN_RIBBON_BUDGET, else the full fan on the first tick '
      + 'and the later ticks are told by their number steps. Presentation only.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-13 (Demon-damage timing)', quote: 'The demon damage animation timings feel off and go off in instant chunks instead of feeling smooth like our dragonflame triggering minions' },
      { kind: 'owner-chat', ref: 'Owner answers 2026-10-13', quote: 'every trigger of the effect should get its own beat, like every volley from fel spikes, every rally trigger from gasket. the buffs should per tick if possible.' },
      { kind: 'owner-chat', ref: 'Owner answers 2026-10-13 (keep the pass whole)', quote: 'the whole pass i think so it doesnt take forever to show and look kinda goofy' },
      { kind: 'owner-chat', ref: 'Owner answers 2026-10-13 (Dragonflame is the reference)', quote: 'the dragonflame animation seems like it\x27s perfect already assuming it is working correctly.' },
      { kind: 'code', ref: 'packages/ui/src/choreo/hitReactions.ts (reactionTicks, reactionChainMs, chainTendrilPlan, REACTION_TICK_MS); packages/ui/src/choreo/clashOrder.ts (the wave partition); packages/ui/src/choreo/compile.ts (Moment.ticks); packages/ui/src/choreo/clock.ts; packages/ui/src/useCombatReplay.ts fireBuffChain / scheduleEchoVolleys / echoDeliveryLead' },
    ],
    contentIds: ['dm_radrachel', 'dm_ruinouslord', 'dm_todd', 'dm_leech', 'dm_chosenfiend', 'dm_gasket', 'dm_felspikes', 'b2_echohorn', 'd2_flamebeat', 'd2_warflame'],
    currentBehaviour: 'Conforms as of 2026-10-13. Before, a Todd aura or a Ruins pulse folded the reactions into the pass (no tendril, the numbers snapped in at the next beat), and a pass\x27s reactions were one summed tendril and roll per minion.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/demonDamageTicks.test.ts'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-ECHO-LAUNCH-01',
    title: 'A forced Echo with no death and no rally (Rune of the Herald) still throws its spike volley from the living body',
    statement:
      'A projectile Echo (Fel Spikes) launches its volley from whatever fired it: from the body as it dies, from the '
      + 'living body when a Rally forces it (Echohorn, Spots), AND from the living body when a rune fires it with no '
      + 'death and no rally (Rune of the Herald: "Start of Combat: trigger all your Echoes"). The rune-fired volley '
      + 'launches as the rune pulses, on the rally timing, and the first wave is held until the spikes connect, so the '
      + 'numbers land on the strike. A golden second pass is part of the same launch; a spray a death or a rally already '
      + 'launched is never launched twice. Presentation only.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Bug Board report d3a682a6 (2026-10-12, wave 10)', quote: 'fel spikes when triggered from start of combat rune (maybe minion too) doesn\x27t play the animation.' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts unsignalledEchoLaunch / echoDeliveryLead / scheduleEchoVolleys (the cue effect\x27s forced-Echo block)' },
    ],
    contentIds: ['dm_felspikes', 'rune_herald'],
    currentBehaviour: 'Conforms as of 2026-10-24. Before, a Herald-fired Fel Spikes spray had no death or rally to launch from, so no spikes flew while the damage beat still hid the stock hit burst: the damage landed with no animation.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/heraldEchoLaunch.test.ts'], lastVerifiedAt: '2026-10-24' },
  },
  {
    id: 'R-DEMON-DMG-DEATH-01',
    title: 'A pass lands whole, then its Demon-damage reactions buff, THEN deaths are checked: a body is buffed before it can die to the pass',
    statement:
      'For a wave pass of Demon damage (each Gasket Rally pass, each Fel Spikes volley, either side), every hit of the '
      + 'pass is dealt first, then every reaction those landed hits fire (Rad Rachel, Ruinous Lord, Impossible Todd, '
      + 'Leech, Axeman, Ruins) resolves in hit order, and only then are deaths checked. A minion the pass took to 0 '
      + 'or below is still on the board for those reactions and is buffed like any other: it dies only if the damage beat '
      + 'its Health after the buffs (Echohorn 4/3 hit for 4 with Rachel paying +1 Health per landed hit survives; a hit '
      + 'bigger than the buffs still kills). Echo, Rise and Avenge follow the corrected deaths. The Shop spray already '
      + 'buffs every board minion before its single death check after the spray, so both phases agree. The same holds however '
      + 'the pass is triggered: a death, a Rally, or a Start-of-Combat trigger of the Echo (Spots). Side-neutral.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-13 (PR #2074 test)', quote: 'i think the echohorn dies before getting the buff which is \'true\' but it shouldnt die, and should actually get the buffs from rachel. if the damage is > the buff from rachel, then yea it dies, but i think it\'s bugged.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts withWave / flushDemonReactions / emitDemonDealtDamage / living (pendingCountsLiving) / resolveEchoDeath; packages/sim/src/recruit.ts shopSprayExceptTribe' },
      { kind: 'owner-chat', ref: 'Bug report 4657b2d2 (owner playtest, build c4001453b, 2026-10-12)', quote: 'the start of combat effect here triggered fel spike which killed echohorn which was then unable to receive rad rachel\'s buff - this is incorrect, the echohorn should have received the buff here and lived because it all happens in the same instance.' },
    ],
    contentIds: ['dm_gasket', 'dm_felspikes', 'dm_radrachel', 'dm_ruinouslord', 'dm_todd', 'dm_leech', 'dm_chosenfiend', 'b2_echohorn', 'b2_spots'],
    currentBehaviour: 'Conforms as of 2026-10-13. Before, each hit fired its reactions at once and a reactor buffed only bodies still above 0, so a minion the pass had already taken to 0 missed every buff and died. 2026-10-23: bug report 4657b2d2 (a Spots Start-of-Combat trigger of the Fel Spikes Echo killing Echohorn before Rachel\'s buffs) was filed on a build from before that fix; current code conforms on the SoC-trigger path too, now pinned by its own scenario.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/demonDamageDeathOrder.test.ts', 'packages/ui/src/choreographer/demonDamageTicks.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-RISE-ROW-01',
    title: 'A Rising body holds its slot through its Echo: death, Echo hits, reaction ticks, +Health, then the Rise, with no row reflow',
    statement:
      'When a minion with Rise dies and its Echo fires before it returns (Eatah: "Echo: Deal 1 damage to your Beasts and '
      + 'give them +1 Health"), the replay plays its death beat, then the clash reactions to the blow that killed it, then '
      + 'the Echo: every hit on its own beat, then each reaction fire as its own tick on the shared reaction stride, then '
      + 'the +Health; then the Rise. The dead body\'s slot is HELD (an invisible ghost) from its Rise death until its '
      + 'Rise returns, so no other minion slides into it and back out. A Rise that finds no room (the body stays dead) '
      + 'holds nothing and its slot closes as before. Presentation only: the engine order (Echo first, then the Rise, '
      + 'R-WOUND-01 for the self-damage) is unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-14 (Eatah in combat)', quote: 'eatah is doing really janky stuff in combat. the timing of everything is bad and it janks the board around when it rises and plays the animation etc. can you clean this up' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts computeFrame (risingHeld: the ghost slot from a rise death to its reborn); packages/core/src/effects/factories.ts woundAll (hits + held reactions in one wave, then the Health wave)' },
    ],
    contentIds: ['b4_eatah'],
    currentBehaviour: 'Conforms from 2026-10-14. Before, the dead body left the row on the first beat that was not its own damage (the clash reactions, then the +Health beat), the survivors slid into its slot, and slid back out when it rose.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/eatahRiseRow.test.ts'], lastVerifiedAt: '2026-10-14' },
  },
  {
    id: 'R-EMBERS-LATE-01',
    title: 'Embers doubles the FINAL Health: it resolves after every other shop buff of the refresh',
    statement:
      'Embers ("When you refresh, double the Health of the right-most minion in the Shop") resolves in the '
      + 'POST-BUFF phase of the refresh. The refresh pins its right-most minion; the doubling runs once at the end of the '
      + 'action, after every additive shop buff that action landed (Veinstorm Rubies, slot enchants, run-wide and '
      + 'this-turn Shop buffs, tribe buy-auras, the cast watchers of a Shop spell such as Infernal Ink, Start of Turn '
      + 'effects on the turn-start roll, the Pete contraband swap). So the right-most reads 2 x (base + buffs). A pinned offer '
      + 'replaced in its slot before the phase runs (Pete) passes the doubling to the current right-most; a kept offer '
      + 'through two refreshes in one action doubles twice. One doubling per copy held; a Starform doubles once (rule 4).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-18 (Rune of the Embers tooltip screenshot)', quote: 'this rune should happen after all buffs are applied etc, like veinstorm, stat buffs etc etc' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyShopRefreshed (pins `embersPending`) + resolveRefreshMultipliers; packages/sim/src/reducer.ts reduce (runs the phase right after reduceCore)' },
    ],
    contentIds: ['rune_embers'],
    currentBehaviour: 'Conforms from 2026-10-18. Before, the doubling ran inside the refresh tail, so a buff that landed later in the same action (Infernal Ink on a Sigil of Kinship cast) added on top of the undoubled Health, and the Pete contraband swap replaced the doubled offer.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/embersAfterShopBuffs.test.ts'], lastVerifiedAt: '2026-10-18' },
  },
  {
    id: 'R-ORD-RISE-ECHO-01',
    title: "Echo summons in a Rising attacker's slot attack next, then the returned body, then the rest",
    statement:
      'When a minion with Rise or Rebirth dies on its OWN swing and its Echo summons land in its slot, the next '
      + 'attacker for that side is the first of those summons, in normal left-to-right order (exactly as they would '
      + 'without Rise), then the returned body (which sits to their right), then the minions to its right. The '
      + 'attack pointer rewinds to whatever stood LEFT of the attacker before the swing. With no summon in the slot '
      + 'this is the old Rise rewind unchanged: the returned body attacks next. Symmetric for both sides; a summon '
      + 'that dies before its turn is skipped as usual; an "attacks immediately" summon still cuts the line first '
      + '(R-ORD-05) and then also takes this regular turn.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-23 on bug report fba394b7 (Bullseye Rises, its Echo Dawnclaw was skipped)', quote: 'in the dawnclaw case, yeah the dawnclaw would attack next, then the bullseye etc.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts attack loop (leftBeforeSwing: the Rise / Rebirth return rewind)' },
    ],
    contentIds: ['b2_bullseye', 'b2_dawnclaw'],
    currentBehaviour: 'Conforms from 2026-10-23. Before, the rewind put the pointer just left of the RETURNED body, which sits to the right of its Echo summons, so the risen body attacked next and its Echo summons were skipped until the rotation wrapped.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/riseEchoOrder.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-FX-RALLY-OWN-01',
    title: 'Every Rally plays the On Rally effect bound to its card when it fires',
    statement:
      'The "On Rally" effect of a Rally card (bound in the FX workbench) plays each time that Rally fires in combat. A Rally that '
      + 'fires the effect of another unit (Echohorn, Deathsayer) plays it from the rallier to that ally. Every other Rally '
      + '("Rally: do X", e.g. Chorus Drake, Cinderchef) plays it on the rallier itself, at the moment its medallion lights '
      + 'at the top of the swing. One fire plays it once, never on both paths.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Chorus Drake FX', quote: 'when his rally goes off, i want a burst of different musical notes from his medallion' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, approving the hook', quote: 'Yes, add the hook' },
      { kind: 'code', ref: 'fix/fx-own-rally-slot: packages/ui/src/choreo/channels/rallyFired.ts ownRallyBindingFor; packages/ui/src/useCombatReplay.ts (onRallyPulse)' },
    ],
    contentIds: ['d2_chorus'],
    currentBehaviour: 'Conforms from 2026-11-04 (fix/fx-own-rally-slot). Before, the workbench offered On Rally for every Rally card but only an ally-proc Rally (one that logs a rally event) ever played it; the binding of an ordinary Rally never fired.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/rallyFired.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-CUSTOM-FLY-LIFE-01',
    title: 'A flying copy of a Custom image layer moves for its whole life, then is gone',
    statement:
      'When a Custom image layer flies its copies (Speed, Gravity or Spin on), every copy behaves like a burst particle: it '
      + 'keeps moving for its full Duration from its own start and then disappears. It never stops mid-air and lingers while '
      + 'later copies are still flying. A copy with no Fly motion keeps the old behaviour and holds its last look until the '
      + 'layer ends.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Chorus Drake music notes', quote: 'the notes spread out then stop. i want them to burst out and fade' },
      { kind: 'code', ref: 'fix/fx-fly-copy-life: packages/ui/src/fx/customGeometry.ts copyVisibleAt; packages/ui/src/fx/primitives/custom.ts (update)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-04 (fix/fx-fly-copy-life). Before, the Fly group (PR 2580) froze a flying copy at the end of its Duration and kept it drawn until the whole layer finished.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/customGeometry.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-RALLY-FLOAT-01',
    title: 'A Rally number lands just after the Rally effect, not before it',
    statement:
      'When a Rally minion with its own On Rally effect rallies, the number its Rally produces on itself (a stat or Spell '
      + 'Power gain, including the rising Spell Power flourish and its number) appears just after that effect goes off, a short read after the medallion lights at the top of the '
      + 'swing. Damage numbers and numbers on other units keep their usual timing, and a Rally with no On Rally effect '
      + 'shows its number when the swing starts, as before.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Chorus Drake Rally', quote: 'is it possible to delay the spell buff effect the +1, until just after the rally fx goes off?' },
      { kind: 'code', ref: 'fix/fx-rally-float-after-fx: packages/ui/src/choreo/channels/rallyFired.ts splitOwnRallyFloats + ownRallyFloatDelayMs; packages/ui/src/choreo/score.ts (float cue)' },
    ],
    contentIds: ['d2_chorus'],
    currentBehaviour: 'Conforms from 2026-11-04 (fix/fx-rally-float-after-fx). Before, the float fired at the start of the swing, ahead of the On Rally effect that plays at the top of the wind-up. The Spell Power flourish followed from 2026-11-04 (fix/fx-rally-spellpower-after-fx, useCombatReplay beat-start loop + isOwnNarration).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/rallyFired.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-KEGHANDS-WATCH-01',
    title: 'Edward Keg-hands plays his effect whenever an Ale is cast while he is on the board',
    statement:
      'Every time an Ale is cast in the Shop while Edward Keg-hands is on the board, his own effect plays on him, on '
      + 'each copy of him on the board. A spell that is not an Ale, or an Ale with no Keg-hands on the board, plays nothing.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, FX workbench units', quote: "keghands-watcher-pulse - created this to go off when keghands' mechanic triggers. basically whenever an ale is cast while he is on board" },
      { kind: 'code', ref: 'feat/fx-ward-given-epic-watchers: packages/ui/src/choreo/aleWatcher.ts; packages/ui/src/Recruit.tsx fireAleWatchers' },
    ],
    contentIds: ['dw_edward'],
    currentBehaviour: 'Conforms from 2026-11-04 (feat/fx-ward-given-epic-watchers), in the Shop. Combat casts no Ales, so there is no combat path.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/aleWatcher.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-WARD-GIVEN-01',
    title: 'A Ward given by another minion travels from the giver, and the Ward appears when it lands',
    statement:
      'When a minion gives Ward to others (the Echo of Lastlight is one), two motes of light (R-FX-WARD-SNAP-01) fly from '
      + 'the giver to each minion that gains Ward, aimed at where that minion ends up, and each Ward appears, with its sound, '
      + 'only when they land. This holds whether the Echo fires on death or is forced (Spots at Start of Combat). '
      + 'When the Echo fires more than once (Sylus), each fire plays in turn: effect then Wards, then effect then Wards, '
      + 'never every Ward at once.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Lastlight', quote: 'i want to make an effect from lastlight that travels to the target and THEN the ward effect deploys' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Lastlight with Sylus', quote: 'i need it to go tendrils >ward deployed, then tendrils > ward deployed with multiple triggers' },
      { kind: 'code', ref: 'feat/fx-ward-given-epic-watchers: packages/ui/src/fx/wardGivenLaunch.ts; packages/ui/src/choreo/channels/wardGiven.ts; packages/ui/src/fx/wardHold.ts' },
    ],
    contentIds: ['n2_lastlight'],
    currentBehaviour: 'Conforms from 2026-11-04 (feat/fx-ward-given-epic-watchers) in combat. Other Ward-giving cards gain the slot in the workbench but need a binding to travel.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/wardGiven.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-WARD-GAIN-EVERY-01',
    title: 'Every Ward gained plays the Ward-gained effect, on every minion that gains it',
    statement:
      'The Ward-gained effect (R-FX-WARD-SNAP-01) plays on each minion at the moment its Ward appears, whatever gave '
      + 'it: a Ward-gain of its own, an Echo, a Start of Combat grant, or another minion. One effect per minion, never one '
      + 'for the whole group. Several at once start one after another, 85 ms apart at 1x.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Oathshield Orin', quote: 'i want that to apply on any target at the moment the shield is deployed. so lastlights echo should also cause that effect to happen' },
      { kind: 'code', ref: 'feat/fx-ward-given-epic-watchers: packages/ui/src/choreo/channels/wardGiven.ts extraWardGainsIn; packages/ui/src/choreo/score.ts' },
    ],
    currentBehaviour: 'Conforms from 2026-11-04 (feat/fx-ward-given-epic-watchers) in combat. Before, only a standalone Ward-gain beat played it.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/wardGiven.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-WARD-GAIN-THEN-BREAK-01',
    title: 'A Ward given as a swing winds up shows before that swing breaks it',
    statement:
      'When an effect gives a minion Ward as an attack winds up and that same attack breaks the Ward, the Ward forms on a beat '
      + 'of its own and the hit breaks it on the next. The attacker holds its wind-up while the Ward forms. A Ward that '
      + 'survives the attack is unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report (Suulomade), 2026-12-09, relayed by Kevin: "Branch off and fix this"', quote: 'The ward given by Rossler\x27s ability when a unit is being attack isn\x27t visually showing (it is working though).' },
      { kind: 'code', ref: 'packages/ui/src/choreo/hitReactions.ts wardGainSplitEnd; packages/ui/src/choreo/compile.ts; packages/ui/src/combatBeats.ts; packages/ui/src/choreo/channels/windupWaves.ts wardGainAheadOf' },
    ],
    currentBehaviour: 'Fixed 2026-12-09. Before, the Ward gain and the hit that spent it were one beat, so the frame drew the Ward already gone.',
    example: 'Rossler wears Charming. A foe swings at his minion. The foe rears back, a Ward forms on the minion, then the hit lands and the Ward breaks.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/wardGainThenBreak.test.ts'], lastVerifiedAt: '2026-12-09' },
  },
  {
    id: 'R-FX-WARD-SNAP-01',
    title: 'A Ward gathers out of swirling light, fills tile by tile, and snaps down into place; a broken Ward melts into mist, blown away from the hit',
    statement:
      'Gaining Ward is one move, whoever gives it: streams of light swirl in from all around, two lights climb the rim, and the glass fills in '
      + 'tile by tile behind them, clear enough that the art is never covered. It grows a little too big, then snaps down into place 400 ms after it began, with a '
      + 'flash that fades out softly. When something else gives the Ward, two white hot motes leave the '
      + 'giver first, swing wide and meet in the receiver. Breaking a Ward: the '
      + 'glass swells white hot for a blink with a light where the blow landed, then melts away in torn patches while curls of mist and glowing motes are blown off '
      + 'the far side. The glass stays on its minion; the mist and motes stay where they came off it and always play to their end, apart from a skipped fight. The minion gives a little, away from the blow. A Resilient Ward does '
      + 'the same in orange, and drops to a plain blue Ward on its first hit (R-RWARD-01). It is the same in the Shop, at '
      + 'End of Turn and in combat, on both sides of the table. The card may swell a little; gaining Ward never pushes a minion, moves the target or '
      + 'shakes the table. The minion wears its own standing Ward from the moment the shield snaps down. If the Ward '
      + 'breaks, the minion falls or the fight is skipped part way, the effect and the rest of its sound stop and nothing is left behind. A sale is R-FX-WARD-HELD-01.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2027-01-01, Ward project thread (his build from the concept page)', quote: 'Ward look, started from E. Swirl and tiles' },
      { kind: 'owner-chat', ref: 'Michael, 2027-01-01 10:17 PM ET, Ward project thread (his build of the break, then "build this into the game")', quote: 'Ward break, started from D. Blown to mist' },
      { kind: 'owner-chat', ref: 'Michael, 2027-01-01, Ward project thread', quote: 'I like gathered light the most so far, but can we try to emulate what happens today and also have like this like big swirling light gathering effect?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-21, Ward concept page', quote: 'i dont want minions being pushed around from application, dial that down and dial up the loss of ward slightly' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-21, Ward concept page', quote: 'the glare on the minion needs an eased fade though cause its jarring when it goes away' },
      { kind: 'code', ref: 'packages/ui/src/fx/wardSnapClock.ts; packages/ui/src/fx/wardSnapDraw.ts; packages/ui/src/fx/primitives/wardSnap.ts; packages/ui/src/fx/wardSnapLive.ts; packages/ui/src/fx/wardMix.ts' },
    ],
    contentIds: ['n2_lastlight'],
    currentBehaviour: 'Conforms from 2027-01-01; the big Ward of 2026-12-22 and its break into plates are replaced. A minion that already has Ward and gets a Resilient one only turns orange, and a minion summoned with Ward on it arrives wearing it: neither plays the forming effect.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/wardSnap.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: 'R-FX-WARD-OWN-01',
    title: 'A minion that gives itself Ward forms the same one, with no lights flying in first and a quieter sound',
    statement:
      'When a minion gives itself Ward (Oathshield Orin, Gem Bastion, Black Ice, Foamguard), the Ward forms the same way as any other '
      + '(R-FX-WARD-SNAP-01), but at once: nothing flies in from a giver. Its sound is the Ward sound, quieter. It breaks the same way too. '
      + 'It is the same in the Shop and in combat, on both sides.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, Claude Code session 2026-12-23', quote: 'the ward animation is a bit too much for minions like oatshield - can we open a concept page for that animation to improve it?' },
      { kind: 'owner-chat', ref: 'Michael, 2027-01-01, Ward project thread (his build, tuned on Oathshield Orin)', quote: 'Ward look, started from E. Swirl and tiles' },
      { kind: 'code', ref: 'packages/ui/src/choreo/channels/wardGiven.ts (OWN_WARD_EFFECTS); packages/ui/src/fx/wardGivenLaunch.ts; packages/ui/src/fx/wardMix.ts' },
    ],
    contentIds: ['dw_orin'],
    currentBehaviour: 'Conforms from 2027-01-01. Michael\x27s build replaces the calm Ward Kevin picked on 2026-12-23 ("round the rim"); its two climbing lights live on in the new one. Michael sent one build, and that it serves both kinds is the build\x27s reading.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/wardSnap.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: 'R-FX-EPIC-FIRE-01',
    title: 'An Epic minion plays its effect whenever its extra fires happen',
    statement:
      'Every minion that wears the Epic medallion and adds extra fires to other effects (Drakko, Sylus, Chronos, Uron, …) '
      + 'plays its own effect on itself each time it actually adds a fire, in the Shop and in combat. A count that adds no '
      + 'fire, or a trigger with no such minion on the board, plays nothing. Telling it never adds a beat of its own.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Drakko', quote: 'ok i made an effect for drakko whenever hits mechanic faires' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-04, Epic medallion', quote: 'i want the drakko-effect to trigger on ANY of the units that have the epic.png medallion tied to them' },
      { kind: 'code', ref: 'feat/fx-ward-given-epic-watchers: packages/core/src/types.ts epicFire event; packages/sim/src/recruit.ts stampEpicFire; packages/ui/src/choreo/replayOrder.ts epicFiresOf' },
    ],
    contentIds: ['drummer', 'sylus', 'chronos'],
    currentBehaviour: 'PARTIAL from 2026-11-04 (feat/fx-ward-given-epic-watchers): every Epic card except Edward Keg-hands (his own Ale effect, R-FX-KEGHANDS-WATCH-01) and the archived Constellation Prime. In combat, Drakko can also pulse when he repeats a Shout-less trigger. Since 2026-12-31 Suulomades, Queen Morro, Grand Architect and Danny wear the medallion and are bound to the effect. Suulomades plays it; Queen Morro and Danny do not yet, because the engine sends no epicFire for their extra casts, and Grand Architect adds Equipment charges, which has no fire to mark.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/epicFire.test.ts', 'packages/ui/src/choreo/epicFireReplay.test.ts'], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: 'R-FX-SELL-01',
    title: 'A minion with a Sell medallion plays its On Sell effect as it is sold, and so does the sale Quick Sale boosts',
    statement:
      'When you sell a minion that wears the Sell medallion, its On Sell effect plays where you let it go, on top of the '
      + 'usual sell sound and coins. When a sale cashes the bonus Gold from Quick Sale, the On Sell effect of Quick Sale '
      + 'plays on the minion sold, whatever minion it is. The same effect never plays twice for one sale, and other '
      + 'effects bound to these cards (their voice lines) are untouched.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, sell effect', quote: 'i want this to trigger on any card with a sell medallion, but i dont want to overwrite any other effects tied to sell cards' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, Quick Sale', quote: 'can you wire it to fire on the unit that triggers the additional gold from the quick sell shop spell?' },
      { kind: 'code', ref: 'feat/fx-sell: packages/ui/src/sellMedallion.ts; packages/ui/src/Recruit.tsx (sold presentation); packages/ui/src/choreo/bindings.json (sell rows)' },
    ],
    contentIds: ['d2_riverdrake', 'n2_salesman', 'quicksale'],
    currentBehaviour: 'Conforms from 2026-11-09 (feat/fx-sell) for a sale you make by hand and for spectators. A whole-board sale (Rune Altar) plays no On Sell effect. Since 2026-12-28 the card turning to gold and the coins play on EVERY sale by hand (R-FX-BOARD-LOOKS-01); the On Sell effect adds its sound to that, so the picture never plays twice.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/sellMedallion.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-BUFF-WATCHER-01',
    title: 'A minion with its own buff effect plays it on each minion it buffs, and its own effect on itself',
    statement:
      'When a minion that has its own buff effect buffs other minions (Beardsley, Vicious and Kennelmaster bite each '
      + 'Beast they buff), that effect lands on each buffed minion in place of the usual trail, and the buffing minion '
      + 'plays its own On Watcher effect from itself to each minion it buffs, so a beam or particles authored to travel '
      + 'cross from the buffer to that minion. This holds in the Shop, at End of Turn and in combat. An effect set to '
      + 'follow its card stays on its cards while they move: each end of a travelling effect rides its own card. '
      + 'When one buffer hits several minions at once (a whole-board Beast buff), its effects play on each but their '
      + 'sound plays once. Several buffers buffing at once take turns, left-most first and 90 ms apart, in the Shop as in '
      + 'combat (two Beardsleys on one summoned Beast: one watcher, then the other). In the Shop and in combat a minion '
      + 'takes ONE bite however many buffers with an On Watcher effect hit it at once (the first one), while every buffer '
      + 'still plays its own On Watcher effect; a buffer with no On Watcher effect (King Oona, Karwind) still plays per buffer.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, one bite in combat', quote: 'change it to combat as well' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, one bite', quote: 'i want both watchers to play but can we try playing only one bite effect ?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, two Beardsleys', quote: 'when two beardsleys are on the board, i dont see both their effects going off. can we have them slightly staggered?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, Kennelmaster sound', quote: 'the sound is playing multiple times at the exact same time. how can we make it so it only plays once in those instances?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, watcher beam', quote: 'i want to see the beam travel from kennelmaster to a beast, for example' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, effects on moving cards', quote: 'there are moments where the cards can be moving while the effect is still going off. is it possible to more precisely follow the cards position throughout the animation?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-09, Beast bite', quote: 'i want to replace the tendrils for beardsley and vicious and kennel master. these should land on the target, ill create a separate effect that should emmit from the beast itself' },
      { kind: 'code', ref: 'feat/fx-sell: packages/ui/src/choreo/buffWatcher.ts; packages/ui/src/Recruit.tsx (replayBuffFxEvents); packages/ui/src/useCombatReplay.ts (fireBuffCasts); packages/ui/src/choreo/bindings.json' },
    ],
    contentIds: ['b2_beardsley', 'b2_florida', 'kennel'],
    currentBehaviour: 'Conforms from 2026-11-09 (feat/fx-sell).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/buffWatcher.test.ts'], lastVerifiedAt: '2026-11-09' },
  },
  {
    id: 'R-FX-EXECUTE-GIVEN-01',
    title: 'An Execute given by another minion travels from the giver, and the Execute appears when it lands',
    statement:
      'When a minion gives another minion Execute and has its own "On Execute given" effect (the Rally of Raven, the '
      + 'Avenge of Tort), the effect flies from the giver to each minion that gains Execute, and that minion shows its '
      + 'Execute only when the effect lands. A Rally sends it as the Rally medallion pulses; any other giver sends it as '
      + 'the grant happens. A giver that gives Execute to two minions sends one effect to each. The same holds in every '
      + 'phase: a Rally forced in the Shop sends it on the beat of the giver. The effect lands on the minion where it ends '
      + 'up: when the row shifts while the effect flies (a death closing a gap), the effect follows the minion.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, Execute applications', quote: 'applying execute is another effect much like ward, that applies instantly. i want you to understand the fx change we did to ward (specifically look at lastlight as an example of how it is applied in combat) and get ready for me to send you a tendril effect for execute applications' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, the effect', quote: 'ok i saved it called execute-beam' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, the picture and the sound that travel are the new ones (R-FX-EXECUTE-THROUGH-01); execute-beam is retired', quote: "use mike's idea for execute - build it" },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, asked whether the beam should also play when a Rally is forced in the Shop', quote: 'Yes, add the Shop' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, the beam landing on the old slot after a death shifted the row', quote: 'can we make sure it travels to where they are despite shifting around?' },
      { kind: 'code', ref: 'fx/execute-given: packages/ui/src/fx/settledSlot.ts (trackSettledSlot); packages/ui/src/fx/executeGivenLaunch.ts; packages/ui/src/choreo/channels/executeGiven.ts; packages/ui/src/fx/executeHold.ts; packages/ui/src/Card.tsx (the held aura); the Shop: packages/ui/src/choreographer/consequencePresenters.ts (keywordChanged carries the giver) + packages/ui/src/Recruit.tsx (keywordChanged cue)' },
    ],
    contentIds: ['b2_raven', 'b2_tort'],
    currentBehaviour: 'PARTIAL from 2026-11-12 (fx/execute-given): combat, and every Shop Rally that plays as an End of Turn beat (the '
      + 'keywordChanged consequence on the beat of the giver). Not covered: a Rally forced in the Shop OUTSIDE the End of Turn '
      + 'beats (the Echo of Scavvers on a body destroyed mid-turn) still shows Execute at once, and a quiet repeat tick '
      + 'skips the effect with its other cues. The pure parts are pinned (which grants travel, when each leaves, the hold, '
      + 'the giver reaching the Shop cue); the scheduled play itself needs a live renderer and is not under test.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/executeGiven.test.ts', 'packages/ui/src/choreo/channels/executeGivenShop.test.ts', 'packages/ui/src/fx/settledSlot.test.ts'], lastVerifiedAt: '2026-11-12' },
  },
  {
    id: 'R-FX-RISE-GIVEN-01',
    title: 'A Rise given by another minion travels from the giver, one after another, and the Rise appears when it lands',
    statement:
      'When a minion gives another minion Rise (Mumi, Wolvie, Anubis, Gravewarden, the Rise option of Runic Beetle), '
      + 'its souls (R-FX-RISE-SOULS-01) travel from the giver to each minion that gains Rise, and that minion shows its Rise only when its own '
      + 'effect lands. When more than one Rise is given at the same time, the effects leave one after another with a gap '
      + 'between them, never all at once. An Echo sends them from the slot of the dead giver after its skull; a living giver '
      + 'sends them as the grant happens. The same holds in every phase: a Rise given on the beat of a minion in the Shop '
      + 'travels from that minion. The effect lands on the minion where it ends up when the row shifts.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, the Rise beam', quote: 'i made a rise beam as well. should be wired in all the exact same ways as the ward beam and execute beam were. make sure when rise is applied twice from and echo. they are staggered, really any instance of more than one rise being applied at the same time should be staggered. this effect should work in both shop and in combat.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, Runic Beetle', quote: 'runic beetle should case the rise effect when selecting the rise option of his choose 1' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, the first Beetle wiring only reached End of Turn beats', quote: 'No beam played' },
      { kind: 'code', ref: 'fx/rise-given: packages/ui/src/fx/riseGivenLaunch.ts; packages/ui/src/choreo/channels/riseGiven.ts; packages/ui/src/fx/riseHold.ts; packages/ui/src/Card.tsx (the held dome); packages/ui/src/riseReturn/riseGivenFx.ts; packages/ui/src/useCombatReplay.ts (beat start + both Echo skull sites); the Shop: packages/ui/src/Recruit.tsx (keywordChanged cue)' },
    ],
    contentIds: ['mumi', 'b2_wolvie', 'anubis', 'gravewarden', 'beetle'],
    currentBehaviour: 'PARTIAL from 2026-11-12 (fx/rise-given): combat (an Echo, a forced Echo, a Start of Combat), and every Shop '
      + 'grant that plays as an End of Turn beat of a minion, plus a Rise given by a minion played mid-turn (Runic Beetle, '
      + 'read off the board because a mid-turn action carries no presentation batch). A Shop giver that never '
      + 'reaches the screen shows the Rise with its landing sound and no travel. Not covered: a Rise from a spell, a rune or a hero power (no giver minion), '
      + 'and a quiet repeat tick. A cascade rings its sounds on its first three effects only. The pure parts are pinned '
      + '(which grants travel, the gap, the hold, every call site); the scheduled play itself needs a live renderer and '
      + 'is not under test.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/riseGiven.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-FX-RISE-SOULS-01',
    title: 'Rise is given by two souls that leave the giver together and become the two souls the minion wears',
    statement:
      'Whenever a minion is given Rise, two small souls leave the giver together, weave round each other across the open lane beside the row, and reach the minion after 380 ms at normal speed. '
      + 'There they run round its rim, slow down, and end exactly where the two souls of the standing look are, turning as fast, while that look comes up under them: no jump and no second picture. '
      + 'The road and the soft swell round the minion lie under the cards; only the run round the rim is over the minion, and it never covers its Attack or Health. '
      + 'A living giver lets go of a little vapor; the empty place of a dead one gathers it before the first souls leave. It is the same for a minion, a spell, a rune and a hero power, on both sides, in the Shop, at End of Turn and in combat, '
      + 'and in the blue and red of the Risen Ancients. It adds no time to any beat. With reduced motion, and in a Skip, the look just appears when they would have landed. '
      + 'It sounds like two swishes as they leave and a soft landing with a brush: no wraith, no breath and no bell. The first three of several at once sound, the later ones quieter.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, asking for it', quote: 'the rise application from wolvie/lord of the risen etc needs updating' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, picking "Two Souls Set Out" for a Rise being given', quote: 'A for all 3 rise' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, on its sound, "Two swishes"', quote: 'swish is good' },
      { kind: 'code', ref: 'packages/ui/src/riseReturn/ (riseGiven, riseGivenFx, riseSound); packages/ui/src/fx/riseGivenLaunch.ts (launchRise, the one way there); packages/ui/src/kwfx/riseClock.ts; packages/ui/src/fx/riseHold.ts; packages/ui/src/styles.css (riseborn)' },
    ],
    currentBehaviour:
      'From 2026-12-22 (feat/rise-given). The standing look is one looping picture whose clock no script can read, so where its souls are is worked out from when the look came and went. '
      + 'After 3 to 12 seconds with no Rise of that color on screen the browser may or may not have started it over, and on a phone it is a still: there the arriving souls can fade out at one place of the rim while the look comes up at another. '
      + 'PARTIAL: the road, where the souls end, that nothing is left, the layers, the hold and the sound list are pinned by the tests. The look is not.',
    example: 'Wolvie dies and gives two Beasts Rise: vapor gathers in its empty place, then two souls leave for the first Beast and two more for the second.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/riseReturn/riseGiven.test.ts', 'packages/ui/src/choreo/channels/riseGiven.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-FX-KEYWORD-ORIGIN-01',
    title: 'Rise, Execute or Ward given by something that is not a minion sends its beam from where that thing is',
    statement:
      'When Rise, Execute or Ward is given to a minion and no minion gave it, the beam of that keyword (for Rise, its two souls, R-FX-RISE-SOULS-01) still travels to the '
      + 'receiver and the keyword shows when it lands. It leaves from the cause: a targeted spell sends it from the mouse '
      + 'pointer, an untargeted spell from the hero portrait, a hero power from the hero power slot, and a rune from the '
      + 'slot of that rune. Several given at once leave one after another. When a minion both gives a keyword by its own '
      + 'beam and buffs the same minion, the beam replaces the buff tendril.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, spells', quote: 'when playing any spell that applies execute, ward, or rise from a non-source (card or targetable spell) have the tendril go from the hero portrait to the card. when playing from a targetable spell, have it go from the mouse pointer to the target' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, hero power and runes', quote: 'one specific use case is The Risen Lord, who\'s hero power rises a target unit, in that case i also want the tendril to come from the hero power slot. this same logic should apply from any RUNE slot that applies these effects' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, runes', quote: 'in that case, it would tendril from the rune slot itself' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, Runic Beetle', quote: 'we can remove the buff tendril effect from the rune beetle rise' },
      { kind: 'code', ref: 'fx/rise-given: packages/ui/src/fx/keywordOrigin.ts; packages/ui/src/fx/keywordBeam.ts; packages/ui/src/fx/runeKeywordBeams.ts; packages/ui/src/store.ts (noteShopActionOrigin in dispatch); packages/ui/src/Recruit.tsx (the mid-turn board read, the Ward read, the keywordChanged cue, the buff tendril filter); packages/ui/src/useCombatReplay.ts' },
    ],
    currentBehaviour: 'PARTIAL from 2026-11-13 (fx/rise-given). Covered: in the Shop mid-turn, on a warband minion OR a Shop offer (owner 2026-11-13: "i can bulwark a minion in shop, it should get the same effect"), a targeted spell (pointer), an '
      + 'untargeted spell (hero portrait) and a hero power (its slot), read off the board against the action the store '
      + 'noted; at End of Turn, a rune or hero beat (its slot); in combat, a rune of EITHER side (the player: its slot; the foe: its rune badge beside the foe portrait), found by the '
      + 'rune fire beside a grant that names no giving minion; at Start of Turn, any source (the recorder notes each '
      + 'keyword gain on the beat of its source, and the beam leaves that source). From 2026-12-23 R-RUNE-KEYWORD-GIVEN-01 adds the runes that give Rise mid-turn in the Shop, Equipment, Ancients in a fight and Resilient Ward. Not covered: '
      + 'a Ward a minion already had refreshed. The pure parts are pinned (the origin of each action, the rune grants in '
      + 'a beat, every call site); the scheduled play needs a live renderer and none of it has been seen in game by '
      + 'the author.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/keywordOrigin.test.ts', 'packages/sim/src/sotBeatKeywords.test.ts', 'packages/ui/src/sotBeats.test.ts', 'packages/ui/src/fx/keywordBeamUnits.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-FX-FLURRY-GIVEN-01',
    title: 'A Flurry given to a minion travels on the Flurry beam, and the Flurry shows when it lands',
    statement:
      'When a minion is given Flurry, the Flurry beam travels to it and its Flurry look appears only when the beam lands. '
      + 'A minion with its own "On Flurry given" effect (the Flurry option of Runic Beetle) sends it from itself, and that '
      + 'beam replaces its buff tendril on the same minion. With no giving minion the beam leaves from the cause, by the '
      + 'same rule as Rise, Execute and Ward (R-FX-KEYWORD-ORIGIN-01): the pointer, the hero portrait, the hero power '
      + 'slot or the slot of the rune.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, after the Rise beam merged', quote: 'we should probably make a flurry beam huh' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, the effect', quote: 'ok saved flurry-beam' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, the sounds', quote: 'i want it to be a woosh of air and multiple airy swings of a sword or dagger' },
      { kind: 'code', ref: 'fx/flurry-given: packages/ui/src/choreo/channels/flurryGiven.ts; packages/ui/src/fx/keywordBeam.ts (KEYWORD_BEAMS.W, the per-card def); packages/ui/src/fx/flurryHold.ts; packages/ui/src/Card.tsx (the held swirl); packages/ui/src/Recruit.tsx (the mid-turn board read); packages/ui/src/fx/runeKeywordBeams.ts' },
    ],
    contentIds: ['beetle'],
    currentBehaviour: 'NOTE 2026-12-11: Runic Beetle has its Flurry option again (R-BALANCE-1211-02), so it sends this effect. Earlier note, 2026-11-29: Runic Beetle no longer has a Flurry option (R-CARDNOTES-1129-13), so no minion sends this effect today. PARTIAL from 2026-11-13 (fx/flurry-given): Runic Beetle in the Shop, and the non-minion origins wherever '
      + 'R-FX-KEYWORD-ORIGIN-01 covers them. No card gives another minion Flurry in combat today, so there is no combat '
      + 'minion path. In combat a rune-given Flurry is matched only when the grant names no source. The pure parts are '
      + 'pinned (the giver, a real play through the reducer, the call sites); none of it had been seen in game by the '
      + 'author when it was written.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/flurryGiven.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-FX-CRIT-GIVEN-01',
    title: 'Critical Strike given to a minion travels on the Crit beam',
    statement:
      'When a minion is given Critical Strike by something that is not a minion, the Crit beam travels to it from the '
      + 'cause, by the same rule as Rise, Execute, Ward and Flurry (R-FX-KEYWORD-ORIGIN-01): the pointer for a targeted '
      + 'spell, the hero portrait for an untargeted one, the hero power slot, or the slot of the rune. Several at once '
      + 'leave one after another.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13', quote: 'now im making a crit beam. fx is crit-beam' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, on the foe', quote: 'all of these effects should also be reflected  on the opponents runes, units and spells' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, on the combat runes', quote: 'i thought i was very clear that these effects should come from runes that apply these effects to minions' },
      { kind: 'code', ref: 'fx/flurry-given: packages/ui/src/fx/keywordBeam.ts (KEYWORD_BEAMS.CR); packages/ui/src/Recruit.tsx (the mid-turn board read, the End of Turn keyword cue); packages/core/src/combat/simulate.ts (runeVanguard, runeCenterline log the grant); packages/ui/src/fx/runeKeywordBeams.ts (bankedKeywordGrantsIn)' },
    ],
    currentBehaviour: 'PARTIAL from 2026-11-13: the Shop (a mid-turn grant read off the board, and a rune or hero '
      + 'grant at End of Turn) and combat. In combat the engine now logs a `keyword` event when a rune (Vanguard, '
      + 'Centerline) gives Critical Strike, and the beam leaves the slot of the rune; a keyword banked by a spell for '
      + 'the next combat (the Edge of the Executioner) leaves where its cast card shows. The foe is covered the same way: its runes leave its rune badge, '
      + 'its banked spell leaves its mirrored cast card. A rising sting as it leaves and a blade shing as it lands (owner pick). Critical Strike has no look on the card, so nothing is held '
      + 'until the beam lands. Pinned at the source only; not seen in game by the author when it was written.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/critBeam.test.ts', 'packages/ui/src/fx/keywordOrigin.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-FEL-SKEWER-01',
    title: 'Fel Spikes throws a crystal that goes through the minion, and the damage lands with it',
    statement:
      'Fel Spikes throws one fel crystal at each minion it hits. The crystal goes through the minion, its tip shows behind the card on the far side, and it shatters. The '
      + 'struck card is pushed along the shot and held until then. The damage number lands with the hit, also when the '
      + 'thrower died on its own attack. Both sides look the same, turned over.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the concept sheet', quote: 'i like skewer, branch off and build that too' },
      { kind: 'owner-chat', ref: 'Owner scope change, 2026-12-17: Skewer is only for the Fel Spikes minion; the five runes get their own look' },
      { kind: 'code', ref: 'packages/ui/src/fx/skewerDraw.ts; packages/ui/src/fx/primitives/skewer.ts; packages/ui/src/fx/primitives/knock.ts; packages/ui/src/fx/defs/fel-skewer.json; packages/ui/src/useCombatReplay.ts (impactReadMs, echoDeliveryLead)' },
    ],
    contentIds: ['dm_felspikes'],
    currentBehaviour: 'From 2026-12-17 (feat/fel-spike-skewer), combat only, as before. The runes, Backdraft and Gasket do not use it.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/skewer.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-IMP-GRIN-01',
    title: 'An Imp buff shows a burning purple grin on each Imp, and the stats go up as it sinks in',
    statement:
      'When something gives your Imps stats, a burning purple grin opens on each Imp on the board and sinks into the card, and the '
      + 'number goes up at that moment. It replaces the ribbon. It plays in the Shop, at End of Turn and in combat, the same on '
      + 'both sides. Another buff while the grin is up joins it and lands after the one before. A buff for all minions that '
      + 'lands on an Imp keeps its ribbon. With no Imp on the board, a small Imp fades in beside the giver, takes the grin and the buff, and fades away. '
      + 'It shows an Imp\'s numbers before and after the buff; a foe\'s Imp in combat shows no numbers.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the second concept sheet (Wicked Grin, purple)', quote: 'We like the grin, go ahead and build that' },
      { kind: 'code', ref: 'packages/ui/src/impGrin/grinDraw.ts; packages/ui/src/impGrin/grinFx.ts; packages/ui/src/choreo/impBuffs.ts; packages/ui/src/useCombatReplay.ts (fireBuffCasts, fireBuffChain); packages/ui/src/Recruit.tsx' },
    ],
    contentIds: ['impscrap'],
    currentBehaviour: 'From 2026-12-17 (feat/imp-wicked-grin). Cards in the hand keep the ribbon. The build without Imps and the joined landings are my reading, not the owner\'s words.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/impGrin/grin.test.ts', 'packages/ui/src/choreo/impBuffs.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-DRAGONFLAME-BREATH-01',
    title: 'Dragonflame is one breath of white gold fire over each minion it buffs, and the stats go up as it passes',
    statement:
      'Each time Dragonflame buffs a minion, one short breath of white gold fire washes over that minion, from its own side of the '
      + 'table toward the far side, and its stats go up as the fire passes. It plays for every cast, whoever cast it (you, a rune '
      + 'or a minion), in the Shop, at End of Turn and in combat, the same on both sides. Two breaths on one minion in the same '
      + 'moment follow each other.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the Dragonflame concept page (concept L, Breath)', quote: 'Use breath for dragon flame, go ahead and build that' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the first ten concepts', quote: 'definitely the white gold color for this' },
      { kind: 'code', ref: 'packages/ui/src/dragonBreath/breathDraw.ts; packages/ui/src/dragonBreath/breathFx.ts; packages/ui/src/fx/playDef.ts (playBreath)' },
    ],
    contentIds: ['sp_dragonflame'],
    currentBehaviour: 'From 2026-12-17 (feat/dragonflame-breath). The numbers start at 200 ms at 1x. Hoardflame and other spells are unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/dragonBreath/breath.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-GROWTH-SEEDS-01',
    title: 'Growth throws seeds from whatever cast it into the Attack and Health of every minion it buffs, and the stats go up as they land',
    statement:
      'Each time Growth is cast, glowing seeds leave whatever cast it: the spot where the player let go of the spell, the minion '
      + 'that cast it, or the rune that cast it. Two seeds fly to every minion on the caster\'s side, one into its Attack and one '
      + 'into its Health, and the stats go up as they land. It plays for every cast, in the Shop, at End of Turn and in combat, '
      + 'the same on both sides.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the Growth concept page (Seeds)', quote: 'Seeds is cool for growth' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on where the seeds start', quote: 'for a hand cast make it come from the players mouse when they release the spell? If it\'s like a Tara in combat, have it come from the Tara etc' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17', quote: 'Build the growth animation' },
      { kind: 'code', ref: 'packages/ui/src/growthSeeds/seedDraw.ts; packages/ui/src/growthSeeds/seedFx.ts; packages/ui/src/fx/playDef.ts (playSeeds)' },
    ],
    contentIds: ['growth'],
    currentBehaviour: 'From 2026-12-17 (feat/growth-seeds). The numbers start at 330 ms at 1x. Other spells are unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/growthSeeds/seeds.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-GROWTH-SEEDS-02',
    title: 'Growth cast more than once in one moment throws its seeds one cast after another, each with its own number',
    statement:
      'When one source casts Growth more than once in the same moment (Sparkscale beside Queen Morro, a Gilded caster), each '
      + 'cast is its own throw of seeds, 300 ms after the one before at 1x, and every minion\'s stats go up once per throw, as '
      + 'that throw lands. It is not shown as a multicast.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, after playing the Seeds branch', quote: 'sparkscale with morro probably needs a slight beat timing adjustment. they both fire immediately where id rather it be slightly separated' },
      { kind: 'code', ref: 'packages/ui/src/growthSeeds/seedDraw.ts (SEED.again); packages/ui/src/useCombatReplay.ts (seedStepAt, seedStrikes); packages/ui/src/choreo/channels/buffCast.ts (count)' },
    ],
    contentIds: ['growth', 'd3_morro', 'd2_sparkscale'],
    currentBehaviour: 'From 2026-12-18 (feat/waking-rift-starfall). Measured in combat at 1x, Sparkscale beside Queen Morro: numbers step at 350 ms and 648 ms; the seeds land at 330 ms and 630 ms.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/growthSeeds/seeds.test.ts', 'packages/ui/src/choreo/channels/buffCast.test.ts'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-UNDEAD-SOUL-EDGE-01',
    title: 'The Undead Aura rising draws the Soul Edge on every Undead it reaches, and the Attack goes up as the blades meet',
    statement:
      'When the Undead Aura rises, two blades of teal soul light split at the far corner of each Undead it reaches and race '
      + 'down both edges of the card. They meet at the Attack number with one sharp glint and a ring that pulses out from the '
      + 'number, and the number goes up then. The blades replace the buff ribbon on those Undead. It plays in the Shop (your '
      + 'board and the Undead on offer), at End of Turn and in combat, the same on both sides. The Undead Aura sound is unchanged. Lantern of Souls has its own look instead (R-FX-LANTERN-SOULS-01). '
      + 'An Undead that was just played gets its blades too, on its own card in its slot, even while it is still sliding in. '
      + 'Blades are never drawn where there is no card.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the Undead Aura concept page (Soul Edge II)', quote: 'Soul edge 2 is cool build that' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, with a Shop screenshot of a just-played Deathswarmer', quote: 'the soul edge buff isnt on the minion played and it should be, please fix that' },
      { kind: 'code', ref: 'packages/ui/src/soulEdge/edgeDraw.ts; packages/ui/src/soulEdge/edgeFx.ts; packages/ui/src/choreo/undeadAura.ts; packages/ui/src/Recruit.tsx (fireAuraWave, replayBuffFxEvents, the End-of-Turn presenter); packages/ui/src/useCombatReplay.ts (fireBuffCasts, fireSelfBuffs, fireCombatAuraWave); packages/sim/src/recruit.ts (auraChanged undeadAura)' },
    ],
    contentIds: ['deathswarmer', 'karthus', 'forsakenweaver', 'watcher', 'u3_hierophant', 'u3_ending', 'lanternofsouls'],
    currentBehaviour: 'From 2026-12-18 (feat/undead-soul-edge). The blades meet 260 ms after they start at 1x and the last light is gone at 660 ms. Combat logs no Aura event for most rises, so a rise is known by its source (choreo/undeadAura.ts: four minion effects, four rune names, Lantern of Souls); a new source of the Undead Aura must be added there. With no Undead on screen the old screen surge still plays for the player. At End of Turn the minion that raised the Aura keeps its own pulse and the Shop offers show no blades.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/soulEdge/edge.test.ts'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-WAKING-RIFT-STARFALL-01',
    title: 'Waking Rift drops a blue star, then a gold star, on every minion it buffs, and the stats go up with the landings',
    statement:
      'Each time Waking Rift is cast, a blue rift star drops onto every minion on the caster\'s side and slams into the card, '
      + 'one after another down the row. Then a bigger gold star drops on each for the second +5/+5. The stats start to go up as '
      + 'the blue star lands and reach the full value with the gold one. It plays for every cast, in the Shop, at End of Turn '
      + 'and in combat, the same on both sides.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the Waking Rift concept page (Starfall)', quote: 'Startfall looks good, build that' },
      { kind: 'code', ref: 'packages/ui/src/riftStars/starDraw.ts; packages/ui/src/riftStars/starFx.ts; packages/ui/src/fx/playDef.ts (playStarfall); packages/ui/src/fx/spellCastFx.ts (releaseCastFx)' },
    ],
    contentIds: ['sparkplug'],
    currentBehaviour: 'From 2026-12-17 (feat/waking-rift-starfall). First landing at 180 ms at 1x, 40 ms per minion down the row, gold 300 ms after blue. In combat the effect starts with the buffs whichever the log puts first, the cast or its buffs.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/riftStars/stars.test.ts', 'packages/ui/src/fx/spellCastFx.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-ECHO-LAUNCH-02',
    title: 'An Echo triggered by a swing throws one volley from its own minion, and the damage waits for it',
    statement:
      'When an attacker triggers another minion\'s Echo as it winds up (Echohorn on Fel Spikes), the attacker holds still, '
      + 'one announcement shows on the Echo\'s minion (the attacker\'s own Rally effect, or the stock skull when it has none), '
      + 'and that minion throws one volley per trigger. A volley it throws later, as it dies, is thrown once, by its death. Every trigger of a swing looks the same: the signal, then the volley '
      + '360 ms later, and the attacker does not flash again. The hit, the shake, '
      + 'the number and the health change happen together, once, when the volley lands. The same on both sides and at '
      + 'every combat speed.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report, 2026-12-17, Echohorn beside two Fel Spikes', quote: 'the damage instance like seems to come after with a second shake from fel spikes as well, something about it isnt super clean' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, after the first fix', quote: 'im still seeing the double trigger from echohorn, but the second shake is gone' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the same board with Sylus', quote: 'the first trigger of it is perfect, then the second double fires quickly' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (parkedVolleys, onWindupHeld, echoContactsRef, rallyLaunchDelayMs, midSwingRally); packages/ui/src/choreo/channels/float.ts (announcesItself); packages/ui/src/fx/defs/echohorn-target-sparkle.json' },
    ],
    contentIds: ['b2_echohorn', 'dm_felspikes'],
    currentBehaviour: 'From 2026-12-17 (feat/fel-spike-skewer). Before, the held swing went straight on to the damage and the volley landed about 330 ms after its own numbers, and the trigger showed a purple skull plus three rings.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/echohornVolley.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-RUNE-SPIKE-FX-01',
    title: 'Pitchforks, Imp Legion, Hellfire and Wildfire throw their hits from the right body, and each lands as it connects',
    statement:
      'These four runes play the fel fire of R-FELFIRE-FX-01. Each throw leaves the body the rune names: the summoned Imp '
      + '(Pitchforks), the dying Imp (Imp Legion), the Demon that attacked or died (Hellfire) and the enemy that died '
      + '(Wildfire: the enemy your minion killed, its Attack flung at one random enemy). A body that already left '
      + 'the board throws from where it stood. The throws launch as the rune fires and the damage numbers land as they '
      + 'connect. A Hellfire volley that hits every enemy is one spray on one beat; a Hellfire attack waits '
      + 'with the Demon reared back until its volley lands, then the Demon strikes.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13', quote: 'for pitchforks and other similar runes/effects, use the fel spikes animation' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (tagRuneHit, runeVolley wave tag, trigger `from`); packages/core/src/effects/factories.ts (Imp Legion trigger); packages/ui/src/choreo/channels/runeHits.ts; packages/ui/src/useCombatReplay.ts (scheduleRuneSpikes, runeSpikeLead); packages/ui/src/choreo/score.ts (stock burst claim); packages/ui/src/choreo/bindings.json (rune_* damage)' },
    ],
    contentIds: ['rune_pitchforks', 'rune_imp_legion', 'rune_hellfire', 'rune_wildfire'],
    currentBehaviour: 'From 2026-11-13 (feat/rune-fel-spike-fx), combat only (none of them deals damage in the Shop). '
      + 'Pitchforks hits split apart by a reaction each get their own throw and beat. Fel fire since 2026-12-17. Mirror Sheen was the fifth until then, when it got its own effect (R-MIRROR-TENDRIL-FX-01). Seen in game headless for all of them.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/channels/runeHits.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-MIRROR-TENDRIL-FX-01',
    title: 'Mirror Sheen: the broken Ward charges the rune, and the rune throws the glass at the enemy',
    statement:
      'When a minion loses its Ward under Rune of Mirror Sheen, the Ward breaks into its own glass, which floats in front '
      + 'of that minion. The energy of the Ward flows into the rune, the rune holds it for a moment, then a tendril bursts '
      + 'out of the slot of the rune, catches the glass and carries it into the enemy the rune picked. The damage number, '
      + 'the Health, the shove and the flash all land together, 770 ms after the Ward breaks. The next beat waits for that '
      + 'hit. Wards broken by one blow break together, share one charge and land together. A Ward that breaks while the '
      + 'rune is charging joins that charge. It looks the same from either side. Only the timing changes, never a result.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the length of the charge', quote: 'm6 long is perfect' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-17, on where the glass waits', quote: 'i wanted the same shards from before floating on the layer IN FRONT' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, passing on feedback', quote: 'can we have some energy flow like into the rune first before the tendril bursts out? it needs a bit more time before it goes off' },
      { kind: 'code', ref: 'packages/ui/src/choreo/channels/wardFlights.ts; packages/ui/src/choreo/mirrorOrder.ts; packages/ui/src/fx/wardClock.ts; packages/ui/src/fx/wardGlassDraw.ts; packages/ui/src/fx/primitives/wardGlass.ts; packages/ui/src/useCombatReplay.ts' },
    ],
    contentIds: ['rune_mirror_sheen'],
    currentBehaviour: 'From 2026-12-17, combat only (the rune does nothing in the Shop). One addition is NOT approved yet: for '
      + 'one second after a burst the rune stays hot, and the next Ward skips the charge and lands in 320 ms. '
      + 'HOT_RUNE_MS in wardClock.ts sets it, and 0 turns it off. A hit off a Ward broken by another hit of the rune starts '
      + 'as that hit lands. There is no sound of its own yet, only the Ward break.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/wardGlass.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-FELFIRE-FX-01',
    title: 'Demon fire attacks burn the target open, Gasket roars once per pass and Hellfire roars low, each landing with its damage',
    statement:
      'Backdraft throws one ember at each enemy it hits (two when Gilded): the card catches fire, burns open, and the fire '
      + 'bursts out as its damage number shows. Tyrant (from the damaged Demon), Pitchforks, Imp Legion and Wildfire use the '
      + 'same attack, from the body R-RUNE-SPIKE-FX-01 names. Hellfire sends one short, low roar from the Demon that attacked '
      + 'or died to every enemy, behind the cards, with nothing drawn in first. Gasket\x27s Rally is ONE attack per pass: air and embers are drawn out of every '
      + 'minion the pass will hit, on both sides, into Gasket, it goes quiet for a moment, then one roar goes out and reaches '
      + 'every victim as the damage shows. Each Gilded pass has its own roar. A spared Demon has nothing drawn in from it and '
      + 'no fire lands on it: the fire passes behind it. A pass told in pieces still roars once. Damage numbers stay on top of the fire. Gasket keeps its sound, its '
      + 'hold and the breath after each pass. All look the same on either side of the board, follow the combat speed, and '
      + 'leave nothing behind after a Skip, a seek or the end of the fight. Presentation only.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-16, pick from the four fel fire concepts', quote: 'fel green fits demon. can we use burnthrough for the backdraft minion, and backdraft for gasket\x27s attack?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, approving the same fire for the other Demon attacks', quote: 'pitchforks gets backdraft, make a new effect for mirror sheen' },
      { kind: 'code', ref: 'packages/ui/src/felFire (fireMesh, felFireDraw, felFireFx); packages/ui/src/choreo/bindings.ts (scene); packages/ui/src/choreo/channels/windupWaves.ts scenePassOf; packages/ui/src/choreo/score.ts (pass fan-out); packages/ui/src/useCombatReplay.ts (runeSpikeLead, scheduleRuneSpikes, the beat clock, onRallyPulse)' },
    ],
    contentIds: ['dm_backdraft', 'dm_gasket', 'dm_hellfiretyrant', 'rune_pitchforks', 'rune_imp_legion', 'rune_wildfire', 'rune_hellfire'],
    currentBehaviour: 'Conforms as of 2026-12-17. Replaces the fel spike on Backdraft and the four runes, and the `gasket` and `gasket-burst` pictures on Gasket. '
      + 'Tyrant had no attack effect before. Combat only. Above 8x speed nothing is drawn.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/felFire/felFire.test.ts', 'packages/ui/src/choreo/score.test.ts', 'packages/ui/src/choreo/bindings.test.ts', 'packages/ui/src/choreo/channels/runeHits.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-FX-TAUNT-GIVEN-01',
    title: 'Taunt given to a minion travels on the Taunt beam, and the shield frame shows when it lands',
    statement:
      'When a minion already in play is given Taunt, the Taunt beam travels to it and its shield frame appears only when '
      + 'the beam lands. The beam leaves from the cause, by the same rule as Rise, Execute, Ward, Flurry and Critical '
      + 'Strike (R-FX-KEYWORD-ORIGIN-01): the pointer for a targeted spell, the hero portrait for an untargeted one, the '
      + 'hero power slot, the slot of the rune, or the cast card of a spell banked for the fight. Either side.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13', quote: 'now im making a taunt beam' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13, on the foe', quote: 'all of these effects should also be reflected  on the opponents runes, units and spells' },
      { kind: 'code', ref: 'fx/taunt-given: packages/ui/src/fx/keywordBeam.ts (KEYWORD_BEAMS.T); packages/ui/src/fx/tauntHold.ts; packages/ui/src/Card.tsx (tauntShown); packages/ui/src/Recruit.tsx (the mid-turn board read, the End of Turn and Start of Turn cues); packages/ui/src/fx/runeKeywordBeams.ts' },
    ],
    currentBehaviour: 'PARTIAL from 2026-11-13 (fx/taunt-given). Covered: the Shop (a targeted spell or gift mid-turn, a rune or '
      + 'hero grant at End of Turn or Start of Turn) and, in combat, Marked Target (the Taunt leaves the cast card of the '
      + 'caster for the foe minion it marks) and any rune grant the engine logs. NOT covered: a body that ARRIVES with '
      + 'Taunt (a summon, a Discover that grants it, Summoning Bulwark on a new body) is not a travel. A MINION that gives '
      + 'Taunt in combat (Arena Heckler, to the enemy opposite it) sends the beam from itself, either side. A whoosh as it leaves; the existing Taunt sound rings as it lands, and the Shop no longer also rings it at the grant when a beam is coming. Pinned on a real simulated fight (Marked '
      + 'Target) and at the source; not seen in game by the author when it was written.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/tauntBeam.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-FX-ANCIENT-TENDRIL-01',
    title: 'An Ancient that gives a minion stats plays the hero power tendril to it, in the Shop and in combat',
    statement:
      "Whenever an Ancient gives one of your minions stats, the buff tendril travels from your hero power button to that "
      + "minion the moment the stats land: in the Shop, at Start of Turn, at End of Turn and in combat (from the foe's "
      + "power button for a foe's Ancient). It is one rule for every hero and every Ancient: a grant attributed to an Ancient "
      + "(its name, or the power name a pairing prints) is the hero power's own grant, so it leaves the button even when a "
      + "minion set it off. A grant with its own authored effect keeps it (Blade Mastery's effect, for Gorun's Ancients). "
      + "A grant made inside a spell cast keeps its tendril; the spell's own effect presents the cast's buffs.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-16', quote: 'When ancients buff things like that, they should have a tendril animation. Make sure this is wired.' },
      { kind: 'code', ref: 'feat/ancient-buff-tendrils: packages/sim/src/ancientBuffFx.ts (isAncientBuffLabel); packages/sim/src/recruit.ts (addBuff tags a fromHeroPower record, captureBuffFx leaves that share to it); packages/ui/src/choreo/bindings.ts (heroPowerBuffLabelFor resolves every Ancient name); packages/ui/src/useCombatReplay.ts (fireBuffCasts: a hero power label outranks the cast effect)' },
    ],
    currentBehaviour: "PARTIAL from 2026-11-16 (feat/ancient-buff-tendrils). Covered: every Ancient stat grant on a board minion in "
      + "the Shop, at Start of Turn and at End of Turn (an Ancient entry's own beat), and every combat grant labelled with an "
      + "Ancient's name or its power name. NOT covered: a grant to a card in hand or to a Shop offer (no tendril route "
      + "there); keyword grants (Ward, Flurry, Rise, Rally) keep their keyword presentation; an Ancient reaction nested "
      + "inside another source's End of Turn beat shows that source's ribbon. In combat a grant labelled with an Ancient's "
      + "name plays the tendril with no hero clip. From 2026-11-17 five Bonds pairings pick their own starting point "
      + "(R-FX-ANCIENT-ORIGIN-01).",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/ancientTendrilsShop.test.ts', 'packages/ui/src/ancientTendrilsCombat.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-FX-ANCIENT-ORIGIN-01',
    title: 'Some Ancient pairings start their tendril at a minion, or show a self buff, instead of at the hero power',
    statement:
      "An Ancient's stat grant starts at the hero power button unless its pairing says otherwise. Frank x Bonds starts at "
      + "the sold Clearance minion. Warden x Bonds starts at the Ward minion that gained stats. Midas x Bonds starts at "
      + "the Gilded minion that gained stats. Drakko x Bonds plays no tendril: each Drakko plays the self buff effect on "
      + "itself. Albus x Bonds stays at the hero power button. The same in the Shop and in combat, for either side.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-17', quote: 'frank should tendril from the minion, drakko should just show a self buff on drakkos themselves, warden should go from the minion as well, albus goes from hero power, this should show tendrils from the minion that was buffed' },
      { kind: 'code', ref: 'feat/tendril-origins-final-hold: packages/sim/src/ancientBuffFx.ts (ANCIENT_GRANT_ORIGIN); packages/sim/src/recruit.ts (addBuff reads the origin, captureBuffFx claims a self share); packages/sim/src/ancients.ts (grantOriginMod on the combat mods); packages/core/src/combat/simulate.ts (buff.from); packages/ui/src/choreo/channels/buffCast.ts (buffOriginOf)' },
    ],
    currentBehaviour: "ACTIVE from 2026-11-17 (feat/tendril-origins-final-hold). The last clause of the ruling was read as Midas x "
      + "Bonds (the minion whose gain set the grant off), flagged for the owner. Shop: the five pairings above. Combat: Warden, "
      + "Midas and Drakko x Bonds (Frank's and Albus' grants are Shop only). End of Turn presents the batch as it did before. "
      + "A snapshot recorded before this change plays its foe's grant from the hero power button.",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/ancientTendrilOrigins.test.ts', 'packages/ui/src/ancientTendrilsShop.test.ts', 'packages/ui/src/ancientTendrilsCombat.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-FINAL-CONSEQUENCES-01',
    title: "The fight's last effects finish on screen before it hands back to the Shop",
    statement:
      "When a fight ends, everything its last beats set off finishes playing and shows its result before the fight hands "
      + "back to the Shop, at every playback speed: Avenge buffs and summons, cards added to your hand landing in the hand, "
      + "Gold and max Gold gains, and every other stat roll. When nothing is still playing, the fight ends exactly as fast "
      + "as before.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-17', quote: "as long as it goes off and shows the result of the avenge, that's what's most important. any cards added to hand as well etc before returning to shop" },
      { kind: 'code', ref: 'feat/tendril-origins-final-hold: packages/ui/src/choreo/finalHold.ts (ConsequenceLedger, pendingConsequenceMs, defReadMs); packages/ui/src/useCombatReplay.ts (scheduleRoll / landing dust / coins / hand coalesce / Avenge def note the ledger; the final hold re-checks it before done)' },
    ],
    currentBehaviour: "ACTIVE from 2026-11-17. The replay notes the end it scheduled for each consequence (a stat roll's strike "
      + "plus its roll, a def's own visual end, the hand coalesce's authored length) and the final hold waits out the latest "
      + "one, re-checking when it runs out. Not covered: a consequence that plays no def and rolls no number (a keyword "
      + "gain keeps its own one-shot).",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/finalHold.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-FX-ANCIENT-PROC-01',
    title: 'Ancient triggers play the rune proc',
    statement:
      "When an Ancient's effect fires from an event (a death or Avenge, a Ward breaking, a sale, a buy, a spell cast, a "
      + "Shout, a Refresh, a Triple Reward, a Pummel crossing, Start of Combat, Start of Turn, End of Turn, and the rest), "
      + "your hero power button plays the same burst a rune badge plays when that rune triggers, once per fire, the moment "
      + "it fires: in the Shop, on the Ancient's own Start of Turn and End of Turn beats, and mid-fight. A delayed reward "
      + "flashes when its trigger happens (Warden x Fortune flashes at each Ward break; the Gold lands next turn as normal "
      + "Gold). The flash marks the trigger; the hero power tendril still shows any stats the Ancient gives. Passive "
      + "modifiers (prices, cadences, shapes of the hero power's own use) and the hero power's own click do not flash.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-17', quote: "this should play the same animation that runes do when they trigger in combat or in recruit so that the player knows it triggered." },
      { kind: 'code', ref: 'feat/ancient-trigger-procs: packages/sim/src/ancients.ts (procAncient, ancientSotSource); packages/core/src/combat/simulate.ts (ANCIENT_PROC_FLAG, ancientProc); packages/sim/src/ancientProcs.ts (isAncientProcFlag aliases); packages/ui/src/ancientProcFx.ts (the runeTriggered burst on the power button); packages/ui/src/Recruit.tsx (Start of Turn / End of Turn beats)' },
    ],
    currentBehaviour: "LIVE from 2026-11-17 (feat/ancient-trigger-procs) for every event-fired pairing of every hero Ancients "
      + "reach (191 pairing x phase rows, `ANCIENT_PROC_PHASES` in packages/sim/src/ancientProcs.testkit.ts), the Duos heroes "
      + "(Priestess, Magician, Cindy) included since Ancients reached Duos (#2758; feat/ancient-procs-duos). Not covered: Cindy x "
      + "Bonds' Link mirror (a stat link on both teammates' runs; the mirrored gain itself shows). Like the rune "
      + "burst it plays on the player's own button only; a foe's Ancient pulses its marker in the log but shows no burst. "
      + "A combat proc is its own short beat (the rune trigger's hold). From 2026-12-28 the burst is in the picked Ancient's colour (R-FX-RUNE-LOOKS-01).",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientProcs.test.ts', 'packages/ui/src/ancientProcFx.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-FX-TRIGGER-STOCK-01',
    title: "A trigger shows its own effect; the medallion pulse is gone",
    statement:
      "The medallion's trigger pulse (the glow flash and expanding ring, in every colour: gold, Rally yellow, Watcher "
      + "light blue, crit red, and the progress glow) is not drawn anywhere in the game. When a minion's trigger fires it "
      + "shows the effect that trigger has (the card's own, or the stock effect for that kind of trigger) and nothing on "
      + "the medallion otherwise. A card's own effect outranks the stock one, except on a Rally, which shows both (R-FX-RALLY-MEDALLION-01). A trigger effect that plays on its own card "
      + "in combat rides that card, and the part of it the effect is anchored to, for as long as it plays. The trigger's "
      + "sound is unchanged. An Avenge is the exception: it has an effect of its own, the fist and then the frame "
      + "(R-FX-AVENGE-FIST-01), not the stock one.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-19', quote: "what is this medallion pulse called? and can you find every single card that it is currently tied to? i want to start creating effects to replace it" },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-19', quote: "yes, wire them and tell me what i should save each as in the workbench" },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-19', quote: "i also see avenge emitting that same old pulse effect, i want this pulse effect removed entirely from the game at this point" },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-19', quote: "the medallion effect is not coming from the medallion when crownveins rally goes off. can we made sure it stays tracking to the medallion?" },
      { kind: 'code', ref: 'fx/trigger-pulse-replacements: packages/ui/src/choreo/stockTriggerFx.ts (STOCK_TRIGGER_DEFS, triggerFxFor); packages/ui/src/choreo/channels/triggerPulse.ts (triggerPulseScan); packages/ui/src/Card.tsx + styles.css (the .cgem pulse classes and their CSS removed); packages/ui/src/fx/playDef.ts (trackUnits); packages/ui/src/choreo/score.ts (playCardMechanic, deathFx plays the Echo slot); packages/ui/src/Recruit.tsx (the End of Turn beat)' },
    ],
    currentBehaviour: "LIVE from 2026-11-19. The pulse's CSS and the classes that drew it are deleted. Start of Combat, "
      + "End of Turn and Rally play the owner's 'medallion' def as their stock effect (Avenge did until 2026-12-27). Echo and Watcher have a stock "
      + "slot by def name (echo-stock, watcher-stock) with nothing saved, so an Echo shows nothing on its medallion and a "
      + "Watcher shows only its card-frame bloom. Also left with no medallion cue: Karwind's crit, a Rise or Rebirth "
      + "firing, a cadence card's progress tick, Start of Turn, a granted Rally or Echo, and any other combat effect with "
      + "no bound def. PARTIAL: the state that used to feed the pulse (the per-beat scan's pulse list, the rally and "
      + "watcher nonces, the shop's pulse sets) is still computed and now unused, and the enforcement refs pin the stock "
      + "resolver and the scan, not the absence of the CSS.",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/stockTriggerFx.test.ts', 'packages/ui/src/choreo/channels/triggerPulse.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: 'R-FX-ANCIENT-TENDRIL-02',
    title: "Each Ancient's stat grant plays that Ancient's own tendril once one is authored",
    statement:
      "Every stat grant an Ancient makes plays that Ancient's own tendril effect (one per Ancient: Death, Fortune, War, "
      + "Genesis, Time, Bonds), in the Shop, at Start of Turn, at End of Turn and in combat, wherever the pairing starts it "
      + "(the hero power button, or the minion that set it off). An Ancient with no tendril of its own yet plays the generic "
      + "buff tendril, exactly as before. Where the tendril starts is unchanged. When one grant buffs several minions, each "
      + "Ancient's tendril can cascade one minion after another (set per effect), and each minion's stats land when its own "
      + "tendril arrives.",
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-21', quote: "Let's start a project where I'm going to create bespoke tendril effects for each of the 6 ancients when they trigger a combat or shop effect." },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-21 (question card)', quote: 'Minion-origin grants: "Yes, bespoke"; until authored: "Generic gold trail".' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-21', quote: 'is it possible to stagger the effect for certain ancients? ... Yes, wire it' },
      { kind: 'code', ref: 'feat/ancient-tendril-fx: packages/ui/src/fx/ancientTendrils.ts (ancient-tendril-<id> lookup, label to Ancient); packages/ui/src/buffFxRender.ts (fireBuffFx ancient); packages/sim/src/recruit.ts + ancients.ts (BuffFxEvent.ancient on hero-power and trigger-origin Shop records); packages/ui/src/choreo/channels/buffCast.ts (BuffCast.label)' },
    ],
    currentBehaviour: "From 2026-11-21 (feat/ancient-tendril-fx): the routing is wired and all six Ancients have their own "
      + "tendril (ancient-tendril-<death|fortune|war|genesis|time|bonds>, each with a launch and a hit sound). Covered: Shop hero-power and minion-origin records, Start and End of "
      + "Turn hero beats labelled with an Ancient's name, and combat grants labelled with an Ancient's name or power name. "
      + "A power-name label ('Aegis' is Warden x Bonds and Warden x Time) resolves through the side's picked Ancient, known "
      + "for the player only: a foe's ambiguous 'Aegis' grant plays the generic trail. Self-buff pairings (Drakko x Bonds) "
      + "draw no tendril. In combat a saved Ancient tendril outranks the triggering minion's own buff effect. Stagger: an "
      + "Ancient's tendrils fired within 120 ms of each other are one burst (fireBuffFx's ancientBurstIndex, per Ancient); "
      + "recipient k plays with playDef index k, so each layer's workbench Stagger delays it by Stagger x k, and the "
      + "returned landing time adds the landing layer's Stagger x k. Sound layers do not stagger, and the no-stacking "
      + "rule still lets only the first tendril of a burst sound. From 2026-12-28 the picture, the cascade and the landing are "
      + "R-FX-RUNE-LOOKS-01's (packages/ui/src/moveFx/runeLooks.ts); a saved def supplies only the sounds.",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/ancientTendrilDefs.test.ts', 'packages/ui/src/ancientTendrilReadiness.test.ts'], lastVerifiedAt: '2026-11-21' },
  },
  // ── Cascades, 2026-11-29: the Quest complete and evolve moments, and "after ... attacks" ──
  {
    id: "R-FX-MINIONQUEST-01",
    title: "Quest complete and evolve play as their own moments, in the Shop and in a fight",
    statement: "When a Quest completes, an exclamation point pops in on the minion's top rim, holds a beat, and bursts into sparks and dust, and only when that has fully played does its reward appear: a Discover opens, a card enters the hand, the Shop's numbers or the Gold pill move, or the evolve begins. When a minion evolves, the card itself shakes, lifts, flips over, flips back as the new card with sparks and a ring going out, and lands; the swap happens while the card is edge-on. The keywords the new form adds (its Ward, Taunt, Flurry, Cleave and the rest) appear only when it lands, never before the swap or at it; until the swap the card shows its old form with its old keywords, and its stats change with the face. In a fight each is its own beat, in order: the event that finished the Quest, the Quest complete beat, then the evolve beat, and nothing else resolves while the card is flipping. An evolve earned at End of Turn plays on the Shop board before the fight starts. A minion that dies as it completes plays none. Normal, accelerated and skipped playback reach the same final state as the raw log, and a skip leaves nothing scheduled. The Shop and the fight read one table of times. Tara's ascension and Spirit Pup's transform are untouched.",
    domain: "ordering",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30", quote: "quest minions need their tallies below them like avenge and other counters. we need a quest complete animation, and we need an evolve animation." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30 (after the first look, which he rated 1/10)", quote: "Quest complete should have an exclamation point show up and burst with like sparks and dust. Evolution should be a shake, card lift, card flip and when it flips back over it's the new card with pixi sparks and a ring emanating then it lands back down. This will need its own combat beat as well." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "For quest rewards, I want the quest animation to go off first fully, then a discover or whatever would happen after" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30 (rapid play)", quote: "can you clean that up and make sure in combat and in recruit that it stays with the minion and completes cleanly?" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "for vault lord (and others) when a minion evolves, dont grant it the ward etc until the new minion plops down. he gained it before the animation played." },
      { kind: "code", ref: "packages/ui/src/questFx/questRewardHold.ts (what the Shop holds back, and until when); packages/ui/src/sotBeats.ts planSotBeats (a Quest beat's lead); packages/ui/src/choreo/questBeats.ts; packages/ui/src/choreo/replayOrder.ts; packages/ui/src/choreo/clock.ts questHoldMs; packages/ui/src/questFxConfig.ts QUEST_FX; packages/ui/src/questFx.ts (playEvolve onLand at EVOLVE_AT.land); packages/ui/src/questFx/evolveHold.ts (combat: the face at the edge, the added keywords at the landing); packages/ui/src/Recruit.tsx (RunState.minionQuestFx; QuestStamp.evolveKw, eotEvolveAloft); packages/ui/src/fx/defs/minion-quest-complete.json, minion-evolve-gather.json, minion-evolve.json" },
    ],
    currentBehaviour: "PARTIAL, rebuilt 2026-11-30 to the owner's description (Cascades, not live); the owner has not yet approved the rebuilt look. From 2026-11-30 (round 6) every reward waits for the Quest complete beat to end (packages/ui/src/questFx/questRewardHold.ts, sotBeats.ts planSotBeats). Known gaps: a Reward paid at the start of the next Shop is wired to that minion's Start of Turn beat but that path was never watched live (tests only); skip and accelerated playback are covered by tests only; round 8 (2026-11-30): the effects follow their minion, end cleanly when it leaves, run independently when several overlap (one live Shop entry per stamp), are exempt from rapid-input shortening, and never stop a sound they started (questFx/questFxFollow.test.ts); the first evolve of a session measured one long frame at the swap (18 ms at 1920x1080) with no script in it, and an unexplained 33 to 49 ms frame appeared in about one combat capture in four, not tied to these effects and not ruled out. 2026-11-30 (owner report, Vault Lord): the new form's keywords used to show before the animation (Shop: on the commit, before the Quest complete; combat, either side: on the evolve beat's first frame, on the old face; End of Turn: at the swap); they now appear on the landing frame in every path (engine unchanged; questFx/evolveKeywords.test.tsx). Fixed on the way: effects once failed to draw for a whole session when a def was read before the Pixi primitives had loaded (packages/ui/src/fx/playDef.ts).",
    enforcement: { kind: "scenario", refs: ["packages/ui/src/choreo/questBeats.test.ts", "packages/ui/src/questTally.test.tsx", "packages/ui/src/questFx/questRewardHold.test.ts", "packages/ui/src/questFx/questFxFollow.test.ts", "packages/ui/src/questFx/evolveKeywords.test.tsx"], lastVerifiedAt: "2026-11-30" },
  },
  {
    id: "R-AFTER-SWING-01",
    title: "\"After ... attacks\" waits for the swing to finish",
    statement: "An effect worded \"After a friendly Beast attacks\" or \"After this attacks\" lands once the attack that raised it has fully resolved (its damage, the deaths and what they set off), as its own step. So the attacker swings at its old Attack. Each swing of a Flurry settles its own. A minion that died attacking still attacked; an effect whose owner is dead pays nothing. In the Shop a Rally firing counts as that minion's attack.",
    domain: "ordering",
    status: "approved",
    evidence: [
      { kind: "card-text", ref: "b2_bloodmoon", quote: "After a friendly **Beast** attacks, give your **Beasts** **+4/+6**." },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (the after-the-swing queue, drained when a swing has resolved); packages/core/src/effects/cascadesBeasts.ts" },
    ],
    currentBehaviour: "Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. Builder readings the owner has not confirmed: a Shop Rally counts as an attack, and the buff reaches the Beasts alive at that moment only.",
    contentIds: ["b2_bloodmoon"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/cascadesBeasts.test.ts", "packages/sim/src/cascadesDemonsDragons.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-HANDSUMMON-BEAT-01",
    title: "A minion summoned from the hand is its own combat beat, after the death and the return that caused it",
    statement: "In combat, a minion summoned out of the hand on a death (Griff, Tide Caller and Dreaming Deep) is its own beat, credited to the hand card. It plays after everything that caused it has shown: the death, the dying minion's Echo, then its Rise or Rebirth return. The clock waits a short lead before it, then holds the whole effect (the hand card lifts, the light travels, the minion forms and settles) before the next swing; nothing else resolves in that window. Two hand summons in one death step are two beats, in order. Skipped and accelerated playback reach the same board.",
    domain: "ordering",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "the summon from hand animation also needs to be fixed up and cleaned up. it should have its own beat in combat and be very clean when it triggers" },
      { kind: "code", ref: "packages/ui/src/choreo/kinds.ts (a summon carrying fromHandUid compiles to the handSummon kind); packages/ui/src/choreo/clock.ts handSummonShownMs; packages/ui/src/handSummonConfig.ts HAND_SUMMON_LEAD_MS, handSummonBeatMs" },
    ],
    currentBehaviour: "Built 2026-11-30. No live set reaches it (Set 2 has no hand-summon card); the owner has not yet seen it. A Shop hand summon has no combat beat: it plays on the commit that made it. The Rally summon of Seedling Spirit is absorbed into the wind-up of its swing (it never leads a moment), so it stays part of that swing.",
    contentIds: ["b2_griff", "sp3_dreamtide"],
    enforcement: { kind: "scenario", refs: ["packages/ui/src/choreo/handSummonBeat.test.ts", "packages/sim/src/griffAfterRise.test.ts"], lastVerifiedAt: "2026-11-30" },
  },
  {
    id: "R-COMBAT-ENTER-ONCE-01",
    title: "A minion summoned mid-fight enters once: the opening arrival never replays on it",
    statement: "The foe board's arrival bounce plays only at the opening of a fight, under the curtain. A minion summoned during the fight (any source, either side) enters with its summon and nothing else; when its summon beat ends it stays exactly where it landed.",
    domain: "ordering",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30 (critic review of the hand-summon round 4, relayed)", quote: "the summon from hand animation is a 6/10, please clean it up and make it a AAA experience" },
      { kind: "code", ref: "packages/ui/src/styles.css (the enemyarrive rule, scoped to :not(.fighting))" },
    ],
    currentBehaviour: "Fixed 2026-11-30. Before, every foe summoned mid-fight replayed the opening arrival when its summon beat ended (it sank to nothing, jumped 64 px and bounced back in), so an enemy Griff looked summoned twice.",
    enforcement: { kind: "scenario", refs: ["packages/ui/src/enemyArriveOnce.test.ts"], lastVerifiedAt: "2026-11-30" },
  },
  {
    id: 'R-GANGPLANK-LANDHO-01',
    title: 'Gangplank\'s buff is Land Ho: light from his spyglass finds the Dwarf, and the card goes white hot on the hit',
    statement:
      'Each time Gangplank buffs a Dwarf, a wink of light shows on his spyglass, a pool of gold light slides along the row to that Dwarf, '
      + 'and a lens closes on the card\'s rim. On the hit the whole card goes white hot for a moment, with no sparks or star on its art, '
      + 'while two rings, a crown of shards and a few flecks push out across the table from under it. The rings, arcs and shards are '
      + 'drawn under the cards, so no stat badge is covered. The number changes on the hit. It plays in place of the stock Dwarf tendril, '
      + 'once per Dwarf buffed, in the Shop, at Start of Turn, at End of Turn and in combat, the same on both sides, and it is gone '
      + 'within about a second. Both ends ride their cards, so it stays on them as they move. It has a sound for the light and one on the hit, and several Dwarves buffed at once ring once. With no other Dwarf to buff, nothing plays.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, on the Gangplank concept sheet', quote: 'land ho is the best. can you add a bit more oomph to the landing?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, same message', quote: 'i dont like the inner sparks. id rather the subject light up like white hot for a moment' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-17, picking from the five Land Ho variations', quote: 'lets do A in dwarf gold' },
      { kind: 'code', ref: 'packages/ui/src/fx/landHoDraw.ts; packages/ui/src/fx/primitives/landHo.ts; packages/ui/src/fx/defs/gangplank-land-ho.json; packages/ui/src/choreo/bindings.ts (inShop, shopSourceBuffDefFor); packages/ui/src/buffFxRender.ts (fireBuffFx)' },
    ],
    contentIds: ['dw_gangplank'],
    currentBehaviour:
      'From 2026-12-17 (feat/gangplank-land-ho). PARTIAL: the drawing, the binding, the Shop swap and the Shop number hold are pinned by the test. '
      + 'Combat uses the route every source card\'s own buff effect already takes (fireBuffCasts), which the test does not drive, and the owner has not yet '
      + 'watched combat in the game. Its sweep sound is the stock gold buff trail\'s and its hit is the Ancient of Fortune hit clip. Gilded Gangplank plays the same effect.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/landHo.test.ts'], lastVerifiedAt: '2026-12-17' },
  },
  {
    id: 'R-MILESTONE-LOCKIN-01',
    title: 'A stat milestone is Lock In: the medallion lifts off, turns over, its new parts lock on, and it slaps back down',
    statement:
      'When the Attack or Health number a player sees reaches a milestone, that medallion lifts off its minion, turns over once to the bare new ring, '
      + 'the new version\'s own parts fly in and lock on, and it slaps back into its seat at its own size with one quick bounce, and from the slap on it looks exactly like the resting badge (glow included), so nothing changes when the effect ends, all in under a second and in that medallion\'s own colour. '
      + 'It happens in the Shop, in hand and in combat, on both sides, at the fight\'s speed. The badge keeps its old frame until then. A jump over several '
      + 'milestones plays once, for the highest. A milestone plays the first time a minion reaches it, not again when it is knocked down and buffed back. '
      + 'The medallion stays on its card as the card moves, also when the player picks the minion up, plays it or puts it down mid-effect; if the minion is sold or destroyed, the medallion goes with it. Its light stays behind it, so its number is always readable. Several at once ripple left to right, lift less, and share one sound. '
      + 'Nothing plays when a card arrives already past a milestone.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, asking for the effect', quote: 'floating up and off the minion for a sec and spinning like a coin as they go \'DUNNN\' and appear as the new version and slap back down' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, picking from the five concepts', quote: 'C - lock in, own color' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the build', quote: 'theres still a slight visual change in colors and whatnot from the animation to the resting version ... maybe we can apply the glow the moment the madallion slams down then?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the build (the medallion landed at 72% size)', quote: 'can we have it smoothly bounce back to the right size quicker?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the build', quote: 'confirming that the medallions will track the unit as it moves ... as units can be put on board or sold during the timing of this animation' },
      { kind: 'code', ref: 'packages/ui/src/fx/milestoneCoin.ts; packages/ui/src/fx/lockInPose.ts; packages/ui/src/fx/lockInDraw.ts; packages/ui/src/Card.tsx (useWornMilestone); packages/ui/src/fx/defs/milestone-lock-in.json' },
    ],
    currentBehaviour:
      'From 2026-12-18 (feat/milestone-lock-in). Before, the frame swapped the moment the stat changed and one burst played at the badge, in the Shop and in hand only. '
      + 'Playing in combat and only the first time are the builder\'s calls: both were stated to the owner, who has not yet seen them in the game. "First time" lasts while the card stays on that screen. '
      + 'The sounds are the rune arrival clip on the lock and the Ancient of Fortune hit clip on the slap.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/lockIn.test.tsx'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-THANE-CLANG-01',
    title: 'Lieutenant Thane\'s Rally is one swing of his great sword: it stops with a clang, and a golden wave runs down the row',
    statement:
      'When Lieutenant Thane gives other minions Attack, the great sword from his own art, already lit gold, starts point down and swings round once, '
      + 'stopping dead just past the row with a flash, sparks and ONE heavy clang. The blow shakes a wave of golden light loose that rolls down the row, flat on the '
      + 'table and under the cards. Each ally it strikes lights up white hot and cools through gold, and its Attack goes up as the wave strikes it, not before. '
      + 'The sword stays stuck a moment, shivering, then fades. Nothing is drawn on the Attack medallion. One swing strikes both allies; a Gilded Thane swings twice, and an ally picked twice '
      + 'goes up once per swing. It plays in place of the Dwarf tendril wherever his Rally fires (combat, the Shop, End of Turn), on both sides, at the fight\'s speed, and it is over before '
      + 'his attack lands. The enemy\'s swing is the player\'s turned top to bottom: the enemy Thane stays where he stands in the row. A Skip draws nothing and ends on the same numbers.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, asking for the effect', quote: 'i want to utilize his massive sword from his artwork and classic dwarf gold effects' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the concepts', quote: 'i want variations that look like they fly along the ground towards the targets and whatnot. more like a holy aura' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the Radiant Wave', quote: 'a few variations, one of which stops the animation where i screenshotted and it clangs with sparks' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the concepts', quote: 'lets remove the weird attack medallion burst' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the sound', quote: 'lets use the heavy sound' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, picking it', quote: 'build the clang version into the game' },
      { kind: 'code', ref: 'packages/ui/src/thaneClang/clangDraw.ts; packages/ui/src/thaneClang/clangFx.ts; packages/ui/src/thaneClang/swordMesh.ts; packages/ui/src/choreo/thaneClang.ts; packages/ui/src/useCombatReplay.ts (swingThane); packages/ui/src/buffFxRender.ts (fireBuffFx); packages/ui/src/Recruit.tsx (statGain)' },
    ],
    contentIds: ['dw_thane'],
    currentBehaviour:
      'From 2026-12-18 (feat/thane-clang). PARTIAL: the drawing, the swings and landing times, which buffs are his, the joining of a swing already under way and the End of Turn hold are pinned by the test. '
      + 'The combat hook (useCombatReplay) was checked on filmed frames of the real game (his own swing, Gilded, the enemy side, 4x, End of Turn), not by a test. A copy of his Rally on another minion keeps that minion\'s own ribbon. '
      + 'At most two allies share a swing, so a third one given Attack in the same moment is struck by the next.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/thaneClang/clang.test.ts'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-FX-SUNMANE-WAVE-01',
    title: 'Sunmane\'s Rally is the Solar Wave: the attack starts, then one ring of daylight lights each Beast and leaves an arc',
    statement:
      'When the spreading Rally goes off (Sunmane, a Beast it grafted, or the Rune of the Sunpony), the attack starts first: '
      + 'the attacker pulls back and the Rally goes off 120 ms in. A soft sun forms where it leaves from (the attacker\'s arc, '
      + 'or the rune\'s socket for the rune) and one clean ring of daylight rolls out at 3 px a ms, green with a gold core. '
      + 'Each Beast lights as the ring reaches it: its number goes up, a soft wash of light, a thin ring out from its frame, '
      + 'and an arc draws on along the top of its frame. No rays, no flames, no slam ring. The strike connects no sooner than '
      + '150 ms after the first Beast lit, and no sooner than 90 ms after the attacker\'s own gain (the rune). The rune\'s wave '
      + 'leaves 110 ms after the carrier\'s own wave lit its last Beast. '
      + 'The arc is a tapered sliver on top of the oval frame, 58 degrees each side, thicker at +4 and at +9, on every Beast '
      + 'carrying the Rally in combat, on both sides; Sunmane itself has none. It flares when its carrier attacks. No count is '
      + 'shown, on the arc or on a hit: the arc alone says the minion has it, and the Attack number shows the gain. The engine '
      + 'marks each buff the spreading Rally gives (rallySpread, presentation only, no state kept); a log from before the mark '
      + 'plays the old Rally. '
      + 'Sound: Sunmane\'s call on the launch (softer and a touch higher from a carrier or the rune), a soft whoosh as the ring '
      + 'leaves, and a punch as each Beast lights, a step higher and a little quieter each time. Every other Rally is unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, picking the round 5 concept ("Solar Wave, clean")', quote: 'Yea the solar wave one is good. Build it' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-18, on the order of the attack and the Rally', quote: 'Have the attack start then the rally animation go off, not the animation before the attack' },
      { kind: 'owner-chat', ref: 'Owner and Mike, 2026-12-18, relayed: remove the stack count numbers (no plate, no hit tag); the arc alone is the carrier signal', quote: 'REMOVE the stack count numbers entirely' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts rallySpreadTribeBuff (rallySpread mark); packages/ui/src/sunWave/wavePlan.ts; packages/ui/src/sunWave/waveFx.ts; packages/ui/src/sunWave/arcStore.ts; packages/ui/src/sunWave/SunArc.tsx; packages/ui/src/choreo/channels/lunge.ts (onSpreadLaunch); packages/ui/src/useCombatReplay.ts' },
    ],
    contentIds: ['b2_sunmane', 'rune_sunpony'],
    currentBehaviour:
      'From 2026-12-18 (feat/sunmane-solar-wave). Before, the attacker held at the top of its wind-up while a yellow pulse and a '
      + 'green ribbon per Beast played, then struck, and a carrier wore no mark. The wave launches 120 ms into the game\'s 540 ms '
      + 'wind-up (the concept pulled back for 110 ms), so the strike rarely needs to hold for it. The rune badge still bounces as '
      + 'the beat starts, not as the rune\'s wave leaves, and the rune keeps its own trigger sound instead of the concept\'s '
      + 'trigger pulse. The arc is drawn on oval frames only (a Taunt shield has no oval rim to sit on). The stock On '
      + 'Rally effect stands down for a wave swing (the wave is that Rally\'s effect); a card\'s own authored one still plays. Carrier card text is unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/sunmaneWaveMark.test.ts', 'packages/ui/src/sunWave/wavePlan.test.ts', 'packages/ui/src/sunWave/waveFx.test.ts', 'packages/ui/src/choreo/channels/lungeSpread.test.ts'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-FX-FLASHOVER-FUSE-01',
    title: 'Flashover\'s Attack burns in on a fuse: a spark to the Health number, a fuse under the card, red turning gold, and the Attack ignites',
    statement:
      'When Flashover gives a Dragon Attack because it gained Health, Flashover\'s frame flares and it flicks a spark at that Dragon\'s Health number. '
      + 'The spark lights a fuse that burns along the bottom of the card, red at the Health end turning gold toward the Attack end, and the Attack number ignites '
      + 'with a gold ring and a burst of sparks. The Health goes up as the spark hits it; the Attack Flashover gave goes up as the fuse ignites, not before. '
      + 'A Gilded Flashover or two Flashovers burn ONE fuse carrying the full amount (the engine gives one grant, from the first Flashover). '
      + 'Many Dragons lit at once (Matriarch) burn one fuse each in one play, with one flare on Flashover and one set of sounds. A Dragon that gains Health again '
      + 'while its fuse burns rides that fuse; after it ignites, a new gain lights a new one. When Flashover itself gains Health its fuse lights with no spark. '
      + 'It replaces the stock Dragon ribbon for this grant only, in combat, the Shop, Start and End of Turn, on both sides, at the fight\'s speed; everything '
      + 'lies flat on the table and every ring pushes out from the card or the number. A Skip draws nothing and ends on the same numbers. '
      + 'Sounds: fireworks ignite with the spark, a short fuse hiss while it burns, crit shing with the Attack pill sound at the ignite.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, approving concept B "Fuse" on the Flashover concept page (artifact KW3yX1cXWG7WPzYWrR1B87), relayed by the session that ran the review', quote: 'APPROVED CONCEPT: concept B "Fuse"' },
      { kind: 'owner-chat', ref: 'Owner ruling, 2026-12-19, relayed by the session that ran the review', quote: 'a Gilded Flashover or two Flashovers burn ONE fuse with the FULL Attack amount (e.g. +8), not two shares' },
      { kind: 'code', ref: 'packages/ui/src/flashoverFuse/fuseDraw.ts; packages/ui/src/flashoverFuse/fuseFx.ts; packages/ui/src/flashoverFuse/fuseShare.ts; packages/ui/src/flashoverFuse/fuseSound.ts; packages/ui/src/audio/codeClips.ts (CARD_FX_CLIPS); packages/ui/src/useCombatReplay.ts (fireBuffCasts, scheduleRoll); packages/ui/src/Recruit.tsx (per-action replay + hold pass, statGain, castFanOutGain, Start of Turn gain cue); packages/ui/src/sfx.ts (flashoverFuse)' },
    ],
    contentIds: ['d2_flashover_lit'],
    currentBehaviour:
      'From 2026-12-19 (feat/flashover-fuse). Before, Flashover\'s grant drew the stock Dragon ribbon in combat (from the first Flashover) and nothing of its own in '
      + 'the Shop, where its Attack is folded into the record of the Health gain that set it off (a board diff); the Shop reads that share back out the way '
      + '`flashoverShopGain` gives it. The concept\'s "second share burns over the top" is dropped (owner ruling). The Health lands as the spark hits it (230 ms) '
      + 'by swapping the unit\'s one hold for an Attack-only one, so a Health gain that already had its own later timing (a breath, a grin, a destroy beat) keeps '
      + 'it and the fuse is then picture only. A Dragon whose gains already step one by one (an authored buff def) takes the ignite as one more proportional step. '
      + 'A Dragon that also buffed itself in that moment leaves its number to the fuse until the ignite. The fuse\'s three clips are Flashover\'s own (a phone decodes them ahead only while Suulo or Flashover can act). '
      + 'Not measured on the perf rig or filmed yet.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/flashoverFuse/fuse.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-FX-FLASHOVER-FUSE-02',
    title: 'A Dragon that buffs itself in the Shop gets Flashover\'s fuse too (Matriarch)',
    statement:
      'In the Shop, a Dragon whose own effect gave it Health (Matriarch\'s "When you cast a spell, give your minions +4 Health" includes Matriarch) burns '
      + 'Flashover\'s fuse like every other Dragon that gained Health in that moment, and its Attack lands at the ignite.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-12-19, screenshot of a Shop board with Matriarch and Flashover', quote: 'the flashover effect isnt working on the matriarch for some reason' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx (the destroy-beat hold pass and the self-buff pulse effect); packages/sim/src/recruit.ts (captureBuffFx skips the source\'s own gain)' },
    ],
    contentIds: ['d2_flashover_lit', 'd3_matriarch'],
    currentBehaviour:
      'Fixed 2026-12-19 (feat/flashover-fuse). `captureBuffFx` records no self-buff (a source\'s own gain is the pulse channel\'s), so Matriarch\'s own +Health '
      + 'and the Attack Flashover gave her had no record and the fuse never lit on her. The Shop now reads that gain off the board diff: the hold pass holds the '
      + 'Attack for the ignite and the self-buff pulse lights the fuse. Combat was not affected (its buff events carry Flashover as the source).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/flashoverFuse/fuse.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-SYLUS-ECHO-AGAIN-01',
    title: 'Every Echo repeat a Sylus adds is its own moment: his smoke calls the dead minion back, the skull bursts again, and that Echo goes off again',
    statement:
      'When a Sylus makes an Echo go off again, each repeat is shown on its own, after the Echo itself has read. Pale green smoke breathes off that Sylus and one curling thread runs '
      + 'to the place of the minion whose Echo it is. Its purple Echo skull pops up there again, a faint green ghost of the minion shows through, and a smoke ring closes round it. As the ring closes '
      + 'the skull bursts and the minion\'s OWN Echo effect plays again, with its own numbers, summons and hits landing then and not before. One whole round per repeat: a Gilded Sylus shows two, and each '
      + 'Sylus marks the repeats he adds. It is the same on both sides, lies under the cards, never darkens the board, and works wherever an Echo can go off (combat, the Shop, End of Turn, Start of Turn). '
      + 'The dead minion\'s place stays open until its last repeat; if a summon already stands there the smoke goes to that minion with no ghost, and a living minion gets no ghost either. '
      + 'It is presentation only: the order, results and randomness of the fight are unchanged, and a Skip or rapid Shop play ends on the same numbers. '
      + 'Its sound sits at the level of the game\'s other special effects, never above them.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, picking it', quote: 'build Echo Again for Sylus into the game with Wraith sound' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the skull', quote: 'I think it actually makes sense to have the purple skull echo effect occur the second time when Silas\'s effect goes off too.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the sketch', quote: 'The echo again effect for Silas is such a good spot.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the level of the new effects', quote: 'all of these new effects that we\'ve added so far feel a bit loud ... see what their levels are at, and make sure we add some compression and or bring down volume to be in line with some of the sound effects that exist already today' },
      { kind: 'code', ref: 'packages/core/src/simulate.ts (echoAgain); packages/sim/src/recruit.ts (fireEchoAgain); packages/ui/src/sylusEcho/; packages/ui/src/choreo/echoAgainShop.ts; packages/ui/src/choreo/channels/echoAgain.ts; packages/ui/src/choreographer/compileTimeline.ts; packages/ui/src/sotBeats.ts; packages/ui/src/useCombatReplay.ts; packages/ui/src/Recruit.tsx' },
    ],
    contentIds: ['sylus'],
    currentBehaviour:
      'From 2026-12-19 (feat/sylus-echo-again). PARTIAL: the signal per repeat, the picture, its times, the fight holds, the Shop plan, Start of Turn and End of Turn are pinned by the tests. The screen hooks (useCombatReplay, '
      + 'Recruit) were checked on filmed frames of the real game (plain, Gilded, enemy side, far end of the row, an attacker\'s death, summons, Jensen & Fi, Fel Spikes, 2x, a Shop destroy, End of Turn); Start of Turn was not filmed. '
      + 'In the Shop, numbers a repeat gives through Rubies follow the Ruby effect\'s own timing instead of waiting for the ring. Extra Echoes from other sources (runes, quests) keep their old look. '
      + 'The sound plays at -26.2 dB (it was -23.1; both gains x0.70, the rise 0.28 and the surge 0.553), measured beside the game\'s other special effects at about -20 to -27 dB; the test pins the two gains, not the measured level.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/sylusEcho/echoAgain.test.ts', 'packages/sim/src/sylusEchoAgain.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-FX-RISE-RETURN-01',
    title: 'A minion with Rise comes apart in mist when it dies, and is slammed whole as its return begins',
    statement:
      'When a minion with Rise dies, its card breaks into pieces that hang over its slot while mist pours out and turns round it. In the last 380 ms before its return, '
      + 'at normal speed, the mist and then the pieces are drawn back in, and the body is whole on the first frame of the return, with one slam of light from under the card. '
      + 'It adds no time to a fight and changes no order. When minions are summoned before it returns, the card melts into mist at once instead (its pieces stay within its own place and are gone by 390 ms) and only '
      + 'two souls stay, circling close together in the empty place: they move with the row, lean toward each minion as it appears, and the pieces form again in the same last 380 ms. When it cannot '
      + 'come back, because the board is full, the souls drift off and nothing at all is left there by 900 ms, before the first summon takes the place. An Echo that summons nothing leaves the plain return as it was. All of it lies under the cards, so no other minion and no number is '
      + 'covered. It looks the same on both sides and in the Shop, takes the blue and red of the Risen Ancients (as do the two souls that bring that Rise), and scales with combat speed. It sounds like the game\'s own '
      + 'break and return with a heavy slam under the landing: no moan, no breath, no gong and no bell. Rebirth has its own return (R-REBIRTH-FX-01).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, picking the concept and its strength', quote: "rise -> today amplified soft is great. let's build that" },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, on the sound of the same concept', quote: 'today amplified is really good but get rid of that moan or whatever' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, picking the look a minion with Rise wears (R-PERF-KEYWORD-AURA-01). The return stays as approved', quote: 'two souls, vapor is perfect. build that for rise' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, the red and blue Rises: the Shop death and the beam that brings them were still green', quote: 'the lord of the risen rise colors for the various effects need to get the updated rise animations' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, with a screenshot of a Rise minion whose Echo was summoning: the pieces hung over the board and behind its neighbors', quote: 'when a rise minion summons stuff it kinda looks a bit funky here. can you edit the animation for these interactions too?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, picking "Two Souls Wait" for a Rise that summons', quote: 'A for all 3 rise' },
      { kind: 'code', ref: 'packages/ui/src/riseReturn/ (riseDraw, riseAhead, riseFx, riseSound, shopRises); packages/ui/src/choreo/channels/aura.ts; packages/ui/src/useCombatReplay.ts; packages/ui/src/Recruit.tsx' },
    ],
    currentBehaviour:
      'From 2026-12-22 (feat/rise-amplified). In the Shop the return is 510 ms after the death, so the pieces hang for less time than in a fight, and a card that summons closes again before its pieces have fully melted. There, one that cannot return goes at twice the pace, because the summon is on the board a third of a second later. What comes next is read ahead in the finished log and only picks the picture. PARTIAL: that the pieces start and end as the whole card, '
      + 'wait for a late return, what the log says comes next (from real fights), that nothing is drawn after 860 ms when it cannot return, the lean, the wait being unchanged, the sound list, and the Shop pairing are pinned by the test. The look is not.',
    example: 'A minion with Rise is destroyed: it breaks up, mist swirls where it stood, the pieces fly home, and it slams back with 1 Health.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/riseReturn/riseReturn.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-FX-EXECUTE-THROUGH-01',
    title: 'Execute is a red rim with two lights; its kill is one bolt straight through, and the screen never darkens',
    statement:
      'A minion with Execute wears a calm red rim with two small lights running round it (R-PERF-KEYWORD-AURA-01). When a minion is given Execute, a red light leaves the giver, splits at the '
      + 'card, meets on its far side, and the look fades in there. When a minion executes another, on the exact frame of the hit the look goes out, one bolt runs straight through the victim the way the blow went, and the '
      + 'victim\'s card breaks into pieces that fly on with the blood. Nothing darkens the screen or the table, ever, and no ring spreads out from either card. The damage number shows on the hit as on any other hit. It sounds like Hot grip when it is given and Cut and crunch when it kills. A plain hit effect or hit sound never plays on top of it. It adds no time to a fight and changes no order. '
      + 'It is the same for both sides, for an attacker and for a defender, for every minion a Cleave executes, and for an Execute with no swing behind it, and it scales with combat speed. A minion that comes back with Rise keeps '
      + 'its own way of falling, and so do Grim, Jensen and Fi and anyone under the Clean Cut: they get the bolt and the blood only. The old application sound (slice, blood and ding) is not used.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, picking the look, the light and the kill', quote: "use mike's idea for execute - build it" },
      { kind: 'owner-chat', ref: 'Mike (Lemon), 2026-12-22, passed on by the owner as the feedback for Execute', quote: 'no but the screen darkening has to go' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, on the old sound', quote: 'the application sound effect for execute is bad' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, on the damage number over the kill: it stays as it is', quote: 'i think dmg should show' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22, approving the sounds after the build', quote: 'Execute sounds: are Hot grip and Cut and crunch okay? yes' },
      { kind: 'code', ref: 'packages/ui/src/executeFx/ (executeDraw, executeFx, executeKills, executeSound); packages/ui/src/fx/executeGivenLaunch.ts; packages/ui/src/choreo/engine.ts (onStrikeLead); packages/ui/src/useCombatReplay.ts' },
    ],
    currentBehaviour:
      'From 2026-12-22 (feat/execute-firm). Each sound mix is one list in executeSound.ts. With reduced motion, or in a Skip, none of it is drawn. PARTIAL: who is named as killer '
      + 'and victim, that nothing dark is drawn, both sides mirroring, the pieces, the sound lists and the clean-up calls are pinned by the test. The look is not.',
    example: 'A minion with Execute attacks a 60 Health minion for 6: a red bolt goes through it, its card shatters and flies on, and the attacker walks home without its red rim.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/executeFx/executeFx.test.ts', 'packages/ui/src/choreo/channels/impact.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-GALLOWS-AXE-01',
    title: 'Gallows throws his axe: it sticks in the Rally\'s target on the frame his own swing lands',
    statement:
      'When Gallows attacks, the Rally\'s damage is an axe he throws. In ms from the start of the swing at normal speed: the axe comes up '
      + 'out of his painting and is drawn back (30 to 230), leaves his hand at 300, flies straight at the enemy the Rally hit, turning end '
      + 'over end, and sticks in at 550, on the frame his own swing lands. It shakes, goes up in a small puff of smoke from 880 and is gone by '
      + '1090. His own lunge and hit are the standard ones. Both damage numbers land together and never cover each other, also when one enemy '
      + 'takes both. Gilded throws two axes, one at each enemy. A Ward stops the axe: it does not stick. The axe is the hit, so the stock '
      + 'damage burst does not play on top of it. A Rally or a wind-up buff that holds the swing holds the axe too. '
      + 'When something else sets his Rally off, with no swing of his own (Rallying at Start of Combat, any other rune, an Echo), he throws the same axe '
      + 'from where he stands, once for each Rally, and it sticks in as that Rally\'s damage shows. It looks the same from both '
      + 'sides, scales with combat speed and is cleared by a skip or a stop. It is this card\'s alone. The smoke puff and the axe\'s soft shadow come '
      + 'from the approved concept (the exception R-FX-NO-DARKEN-01 allows). Only who was hit and who was Warded, as the engine logged them, decide what is shown.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for this version of the concept', quote: 'for gallows, can you take the one long swing and make it look more like an axe throw directly at the minion, lodging into them the disappearing?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, approving Axe Throw with its sound', quote: 'gallows is perfect , build that' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-24, on Rallying setting his Rally off at Start of Combat', quote: 'this didnt trigger gallows animation - i thought we fixed this' },
      { kind: 'code', ref: 'packages/ui/src/gallowsAxe/ (axePlan, axeDraw, axeMesh, axeFx, axeMix); packages/ui/src/choreo/compile.ts and combatBeats.ts (strikeJoinsAxe); packages/ui/src/useCombatReplay.ts; packages/ui/src/sfx.ts gallowsAxe' },
    ],
    contentIds: ['s6_u_gallows'],
    currentBehaviour:
      'From 2026-12-23 (feat/gallows-axe-throw). Before it, the Rally\'s number popped alone at 550 and his own swing landed on a later beat, about 700 ms after. '
      + 'PARTIAL: who it is thrown at, the shared beat, the gap between the numbers, the flight, the hold, the clean end and the missing stock burst are pinned by the test. '
      + 'The look was checked on filmed frames of the real game (plain, Gilded, the enemy side, a Ward, one enemy, kills, 2x), not by a test. '
      + 'From 2026-12-24 (fix/gallows-free-rally) a Rally of his set off without a swing throws too (`freeAxes`, pinned by the test); before it, only the stock burst showed. A parked swing throws nothing and keeps the stock burst. When the axe sets off something else first (an Echo that summons), his swing still lands on its own later beat. '
      + 'Above 8x (a Skip) or with nothing to draw on, only the numbers land.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/gallowsAxe/axe.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-BRAKKA-CUT-01',
    title: 'Broad-Axe Brakka attacks with the Clean Cut: a rush, one line, a held breath, then every minion hit comes apart',
    statement:
      'Broad-Axe Brakka\'s whole attack is the Clean Cut, in place of the standard lunge and Cleave and never on top of them. In ms '
      + 'from the start of the attack at normal speed: Brakka winds up straight back from the middle minion (0 to 190), stands still for a breath (to 310), kicks off at 320 and is on it at 490: a fast lunge aimed at that minion from the first frame, gathering speed all the way, quick but never a warp. From the side Brakka stops at its near shoulder, clear of the card beside it. As Brakka arrives one '
      + 'thin gold line is drawn across everyone the blow reaches, all holds still, and at 650 they all come apart along the line. Every damage number, broken Ward, '
      + 'critical strike and counter lands exactly then, and the fight moves on from there. A survivor\'s halves are one card '
      + 'again at 1100; Brakka is home by 970. A dying minion\'s halves never close: its normal death takes them. A minion whose Ward takes the '
      + 'hit is never cut; its Ward breaks as usual. Attack and Health stay whole, readable and on top throughout. A Rally or a '
      + 'wind-up buff holds the coil exactly as long as it holds a lunge. It scales with combat speed, looks the same from both '
      + 'sides, and however it ends (a skip, a stop, a death) every card is whole. It sounds like an axe: the slice, with a heavy swing and thud as Brakka reaches them, and no metal clang as the halves close. Its sound is no louder than the game\'s other special effects. Only who was hit, who was Warded and who died, as the '
      + 'engine logged them, decide what is shown. It is this card\'s alone: another minion with Cleave keeps the Cleave it has.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, approving Brakka\'s Clean Cut once its darkening was gone ("Braca" is voice typing)', quote: "For Braca, let's remove all darkening, and let's make that something we do in general unless explicitly asked for other effects. Once we do that, let's open up a new session and build it in game." },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, after testing the first build in the game: the run took about 110 ms', quote: 'the lunge for brakka\'s cleave is not showing correctly. it looks like he is warping at the opponent' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, after testing the 250 ms run', quote: 'the brakka lunge now feels a bit slow, can we have him wind up, pause briefly and then attack with a faster lunge?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the same lunge', quote: 'lets make sure the lunge looks like its accurately headed for the center target of the swipe as well' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the sound levels of the new effects, this one included', quote: "all of these new effects that we've added so far feel a bit loud ... see what their levels are at, and make sure we add some compression and or bring down volume to be in line with some of the sound effects that exist already today" },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-20, on the attack having only the slice for a sound', quote: "there isn't any sort of impact sound. It's more of just the slice sound, which I want to keep, but I would also like there to be like a heavy swipe thud type sound, like he's striking with an axe across." },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-20, picking from five versions played for them', quote: "Let's do B body slam, but there's a metal clang at the way end of the sound effect that I want to make sure is not part of this." },
      { kind: 'code', ref: 'packages/ui/src/cleanCut/ (cutPlan, cutDraw, cutMesh, cutFx, cutCues); packages/ui/src/useCombatReplay.ts; packages/ui/src/sfx.ts cleanCutCoil / cleanCutStrike / cleanCutOpen' },
    ],
    contentIds: ['dw_brakka'],
    currentBehaviour:
      'From 2026-12-19 (feat/brakka-clean-cut). The lunge takes 170 ms after a 120 ms pause; the first build took about 110 after a jerk backwards (a warp), the second 250 with no pause (slow). PARTIAL: who is cut, the times, the still pause, that the lunge is aimed at the middle minion and never jumps, slows or turns back, the holds for a Rally or a buff, the halves, and the clean end after a stop are pinned by the test. '
      + 'The hook in useCombatReplay was checked on filmed frames of the real game (three, two at the edge, kills, Wards, the enemy side, a Rally, Flurry, Gilded, 4x), not by a test. '
      + 'The log puts a Ward broken before the first wound in a moment of its own; for Brakka the rest of that blow now follows at once, where other attackers still wait a beat. '
      + 'Above 8x (a Skip) or with nothing to draw on, Brakka still swings and the numbers still land, with no cut drawn. The sound ("Sword song") was picked by the builder from the concept\'s three. It measured -15.9 dB; every level was cut to 0.40 of what it was, about -24, where the game\'s special effects sit at -20 to -27. The test pins the levels, not the loudness itself. '
      + 'From 2026-12-20 the blow is a whoosh, a body slam and a punch peaking at 490, and the clang at 1069 is gone. Its loudest moment is about 1 dB up, near -20, the top of that range. The test pins when the blow lands and that nothing starts after the cards let go.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cleanCut/cut.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-FX-NO-DARKEN-01',
    title: 'No effect darkens the board unless the owner asks for it on that effect',
    statement:
      'A card, rune or spell effect never darkens the board, the cards or anything behind them: no dimming, no shade, no dark smoke. It reads '
      + 'by its own light. Dust is pale. The one exception is an effect the owner has asked to darken, by name.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on Brakka\'s Clean Cut and every effect after it', quote: "For Braca, let's remove all darkening, and let's make that something we do in general unless explicitly asked for other effects. Once we do that, let's open up a new session and build it in game." },
      { kind: 'code', ref: 'packages/ui/src/cleanCut/cutDraw.ts; .claude/skills/ascent-fx-concepts/SKILL.md look rule 9' },
    ],
    currentBehaviour:
      'PARTIAL: from 2026-12-19 it holds for new effects, and the test pins it for the Clean Cut only. Effects made before the ruling were left as they are. Those that still darken: '
      + 'Gasket\'s pull (felFire/felFireDraw.ts) and the Imp grin (impGrin/grinDraw.ts) darken the card they are on; Waking Rift\'s falling stars (riftStars/starDraw.ts) cast a shadow on the table; '
      + 'and the board dims behind many hero attack styles on their bigger hits (the Dim dial in each hero*/ config, drawn by heroAttack/damageFormation.ts; strongest in Combo\'s cut-in, Fireworks, Arcana and Written in the Stars). '
      + 'Found by searching the code on 2026-12-19, so an authored def whose own colours are dark may be missing from this list.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cleanCut/cut.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-DRAKKO-BEAT-01',
    title: 'Drakko\'s Second Beat: his heart beats twice, a ring closes on the minion, and its Shout goes off again',
    statement:
      'Each time a Drakko makes a Shout go off again, his heart beats twice first, and the Shout goes off on the second beat\'s tail, 330 ms after it began. '
      + 'His card punches at 0 and, bigger, at 115 ms. From each beat a rose and red oval aura rings out, over his own card art but under his numbers, with one small '
      + 'breath of smoke. From 185 ms a thin red ring closes onto the minion whose Shout repeats. The ring stays with that minion wherever it goes (a lunge, a leap, '
      + 'a slide along the row) until it fades. Then the Shout plays in that minion\'s own normal effect, with nothing of Drakko\'s added, and its numbers go up with '
      + 'it, not before. The effects overlap, they never queue: his heart beats while the fire before is still playing, and no effect makes his beat wait for it to finish, though a '
      + 'repeat\'s numbers never land before those of the fire before it. One beat for each repeat he causes: one for a Drakko, two for a Gilded one, and two Drakkos still beat once, on the one that counts. A Shout '
      + 'that goes off again because of something else (a rune, a hero, another minion) never makes him beat: the engine names the Drakko that caused a repeat. It '
      + 'plays in the Shop, at Start and End of Turn and in combat, on both sides, at the fight\'s speed, and never makes a fight longer. A Skip draws nothing and ends '
      + 'on the same board. His drum sounds twice, soft then harder, at the level of the game\'s other special effects, never above them.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the Second Beat concept ("Draco" is voice typing for Drakko)', quote: 'For second beat, let\'s make that the aura follows the unit. For example, Humphrey\'s lunge, it should follow him during that animation while it is around. Let\'s also have the aura that comes out of Draco be on top of his unit art and not below it.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, approving the build', quote: 'once thats done, build drakko\'s' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, testing Drakko with Warhorn Captain (then made general for all the new effects)', quote: 'there is a lot of overall time that it takes for both effects to go off at the same time. We can\'t have them waiting for each other in order, and instead we need them to be able to pair with each other to happen more at the same time.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the sound of all the new effects', quote: 'all of these new effects that we\'ve added so far feel a bit loud ... see what their levels are at, and make sure we add some compression and or bring down volume to be in line with some of the sound effects that exist already today' },
      { kind: 'code', ref: 'packages/core/src/types.ts (drakkoOfFire); packages/core/src/effects/factories.ts (fireShout); packages/sim/src/recruit.ts (recordShoutAgain); packages/ui/src/drakkoBeat/beatFx.ts; packages/ui/src/drakkoBeat/beatDraw.ts; packages/ui/src/choreo/drakkoBeatShop.ts; packages/ui/src/choreo/channels/drakkoRepeat.ts; packages/ui/src/choreographer/compileTimeline.ts; packages/ui/src/sotBeats.ts' },
    ],
    contentIds: ['drummer'],
    currentBehaviour:
      'From 2026-12-19 (feat/drakko-second-beat). Before, a repeat looked like a second copy of the Shout, with nothing on Drakko but his stock pulse in combat. PARTIAL: the engine mark, '
      + 'the picture\'s times, the following, the clearing, the Shop, Start of Turn and End of Turn plans are pinned by the tests. The combat hook (useCombatReplay) and the Shop '
      + 'screen (Recruit) were checked on filmed frames of the real game, not by a test. In combat the beat plays inside the wait that already stood between two fires, so it starts '
      + 'while the fire before it is still finishing. In the Shop and at Start and End of Turn his heart starts 70 ms after the fire before goes off, so a repeat goes off 400 ms after it (later only where that fire\'s '
      + 'own numbers land later), and a long run of repeats is squeezed to share three seconds. '
      + 'In the Shop, what a repeat does to a Shop offer\'s numbers, to Gold or to Rubies shows at once; a minion\'s numbers and new cards wait for their beat. '
      + 'A Discover a repeat gives does not wait: it comes up with his beat, which plays behind the menu (R-DISCOVER-STAYS-01). '
      + 'His drum plays at about -26 dB (it was -23.6; the game\'s special effects measure -20 to -27): the test pins its two gains, 0.134 and 0.223, not the loudness itself.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/drakkoSecondBeat.test.ts', 'packages/ui/src/drakkoBeat/secondBeat.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-DISCOVER-STAYS-01',
    title: 'The Discover menu stays on screen from one pick to the next',
    statement:
      'When one pick leads straight to another Discover (a Shout that Drakko makes go off again, a Gilded Discover, any queue of them), the menu stays on screen from one pick '
      + 'to the next and only its cards change. It never closes and opens again in between. An effect that belongs to the next offer plays behind the open menu, never in front of it, '
      + 'and never holds the offer back. The only waits that still close the menu are for a death, for a finishing Quest and for a curtain.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, testing Drakko with Muckslinger ("Draco" is voice typing for Drakko)', quote: 'shout units that cause discovers with Draco cause a delay where the discover menu disappears and then reappears briefly after because they\'re technically discovering two different minions from the shout because they\'re being doubled by Draco. We want that discover menu to stay up. It shouldn\'t blink out and then blink again.' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx (discoverDeathHold, DiscoverOverlay); packages/ui/src/discoverEntrance/DiscoverDialog.tsx' },
      { kind: 'fix-pr', ref: 'kcodea/ascent#3260' },
    ],
    contentIds: ['drummer', 'n2_muckslinger'],
    currentBehaviour:
      'From 2026-12-19 (feat/drakko-second-beat). While Drakko\'s Second Beat was being built, the second offer waited 330 ms for his heart, with the menu gone. Every Discover '
      + 'shares one menu and one hold, so any queue behaves the same. PARTIAL: the test mounts the real Shop and picks through a Muckslinger beside a Drakko and a Gilded Drakko; '
      + 'other queues have no test of their own. That his beat is behind the menu comes from the page\'s layers (the effects at 110, the menu at 160), not from a test.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/drakkoBeat/discoverStays.test.tsx'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-CAPTAIN-HORN-01',
    title: 'Warhorn Captain sounds the horn: one full, separate effect for every time his Shout fires',
    statement:
      'When Warhorn Captain\'s Shout gives the other Dwarves stats he rears back and sounds his horn: a shiny golden impact leaves him '
      + '200 ms in, and a short streak of gold light runs beneath the cards to each Dwarf it buffs. The nearest Dwarf is struck first, '
      + 'and each Dwarf\'s number goes up as its own light lands. It replaces the Dwarf ribbon (never both) in every phase, from every '
      + 'source that sets his Shout off, and looks the same on both sides. A Shout that fires more than once (Drakko, a rune, Dawnclaw) '
      + 'shows that many full horns, with the stats going up once for each. They overlap and never queue: the next horn starts as the '
      + 'light of the one before lands its numbers, it plays at the same time as whatever set it off (Drakko\'s beat), and what comes next '
      + 'waits only for the last Dwarf to be struck. A number never goes up before its own light. '
      + 'One soft thump and one bright ting per Shout, however many Dwarves hear it, and never the sound of a horn. Dwarf gold light '
      + 'only: no runes, no dimmed board, no shake, nothing over the stat numbers. Other Dwarves keep their own effect.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-19, on the concept page: the shiny impact as the effect leaves him', quote: 'For Warhorn Captain, let\'s do soft bump, but then add a little kind of shiny impact effect as well. As the effect is let out from Captain.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-19, on the sound', quote: 'lets not use horns in the sound effect, more of a simple impact sound' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-19, approving the concept', quote: 'Build it' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, playing it together with Drakko\'s beat (relayed by the session running the five effects)', quote: 'there is a lot of overall time that it takes for both effects to go off at the same time. We can\'t have them waiting for each other in order, and instead we need them to be able to pair with each other to happen more at the same time.' },
      { kind: 'code', ref: 'packages/ui/src/captainHorn/hornFx.ts; packages/ui/src/captainHorn/hornDraw.ts; packages/ui/src/captainHorn/hornNumber.ts; packages/ui/src/choreo/captainHorn.ts; packages/ui/src/choreo/shoutChain.ts; packages/ui/src/useCombatReplay.ts; packages/sim/src/recruit.ts captureShoutFx (shoutFires, display only)' },
    ],
    contentIds: ['dw_ironlung'],
    currentBehaviour:
      'From 2026-12-19 (feat/captain-horn); overlapping since 2026-12-20 (400 ms from one horn to the next, a beat held 450 ms). PARTIAL: '
      + 'the drawing, the strike times, the repeat count and stepped numbers, the overlap, the joining of a Shout already under way, the '
      + 'room each Shout gets in a chain, a beat and a fight, a second gain staying withheld until its own light, and Drakko\'s heart '
      + 'starting while the horn before still plays, with the next horn as his ring closes (400 ms apart), are pinned by the tests. The Shop and combat '
      + 'hooks (Recruit, useCombatReplay) were checked on filmed frames of the real game, not by a test. With no other Dwarf on the board he '
      + 'still blows the horn in the Shop and in a fight, without the ting; at Start and End of Turn nothing plays then.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/captainHorn/horn.test.ts', 'packages/ui/src/captainHorn/hornBeats.test.ts', 'packages/ui/src/captainHorn/hornRolls.test.tsx', 'packages/sim/src/captainHornStamp.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-GRIM-SKULL-01',
    title: 'Grim\'s Echo is the Skull Breaks: his bone mask rises, shatters, and a shard carries the stats to each Beast',
    statement:
      'When Grim\'s Echo goes off, the game\'s purple Echo skull plays first. On its burst his card burns away in green and the bone mask from his own art rises out of his slot to about card size. '
      + 'Green fire lights its eyes, it trembles and cracks, and 380 ms after the burst it shatters. One shard flies to each Beast under a thin green thread and strikes them all at 520 ms, with a green ring out '
      + 'from the card and a small jolt, and each number goes up as its shard lands, not before. It is gone by 1100 ms. The board is never darkened, nothing is drawn on the stat badges, and the shake is small. '
      + 'It plays in place of the Beast ribbon for Grim only. Every time his Echo goes off is one full effect of its own, one after another (a Sylus, a rune, two Grims). When a Sylus makes it go off again, the next mask rises as his ring closes, with that repeat\'s own shards and numbers, never late and never twice. With no Beast to give to, the mask still breaks and no shard flies. '
      + 'When he falls his slot stays open until the last shards have landed, so the mask never covers another card. A Grim that has not died stays where he is: the mask rises over his card, and his own share lands with the rest. A Beast that arrives later and inherits the gift never raises the mask again. Cut in two by Brakka\'s Clean Cut, the halves are how his card leaves: it does not come back whole to burn. '
      + 'It is the same in combat, the Shop and at End of Turn, on both sides, and at the fight\'s speed. A Skip draws nothing and ends on the same numbers. '
      + 'Sound, Bone and Bell: a low bell as the mask rises, the fire in its eyes, the break, and one soft hit for all the Beasts together, played no louder than the game\'s other special effects. Grim\'s voice lines are unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, picking it', quote: 'For Grim, let\'s use the skull breaks with Bone and Bell, and let\'s reduce the overall effect size and intensity by about 30%. And let\'s reduce the sound of the bell by about 50%. And then we can start a session and build this in game.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the level of the new effect sounds', quote: 'all of these new effects that we\'ve added so far feel a bit loud ... see what their levels are at, and make sure we add some compression and or bring down volume to be in line with some of the sound effects that exist already today' },
      { kind: 'code', ref: 'packages/ui/src/grimSkull/skullMix.ts; packages/ui/src/grimSkull/skullDraw.ts; packages/ui/src/grimSkull/skullFx.ts; packages/ui/src/grimSkull/maskMesh.ts; packages/ui/src/grimSkull/shopSkulls.ts; packages/ui/src/choreo/grimSkull.ts; packages/ui/src/useCombatReplay.ts (breakSkulls); packages/ui/src/buffFxRender.ts (fireBuffFx); packages/ui/src/Recruit.tsx (grimGain, splitShopGifts); packages/ui/src/choreographer/consequencePresenters.ts (echoOwner)' },
    ],
    contentIds: ['grim'],
    currentBehaviour:
      'From 2026-12-19 (feat/grim-skull-breaks). PARTIAL: which fight events are his Echo, the beat waits, the plays and their cleanup, the Shop plan, the landing times and the four sound gains are pinned by the test. '
      + 'The sound was measured at -18.2 dB as first built, against about -20 to -27 dB for the game\'s other special effects; every gain is now 0.46 of that, which puts it at about -24.3 dB with the same balance. '
      + 'The combat and Shop hooks were checked on filmed frames of the real game, not by a test. From 2026-12-20 a Sylus repeat breaks its own mask in a fight, the Shop and at End of Turn, and the shown numbers were read off every filmed frame. A Shout repeated by a Drakko that sets him off is pinned on its plan only, not filmed. '
      + 'Destroyed in the Shop, his card leaves with the Shop\'s own destroy pop instead of burning. Armadiyo gives the same kind of gift and keeps the stock ribbon.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/grimSkull/grimSkull.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-CHRONOS-DRAW-01',
    title: 'Chronos draws in time: he channels every End of Turn repeat he adds, and the minion owns its own effect',
    statement:
      'Before each End of Turn repeat a Chronos adds, he rises a little, glows softly and sways slowly (four or five times a second, '
      + 'about two units) for the whole time the repeat is his: a soft blue aura opens on the table under him, which does not sway, and '
      + 'small wisps curl in. Second selves of the repeating minion slide out from under it and fold back home in four steps, each '
      + 'with a soft oval ring out from its card, the last one brightest. As the last one lands the minion\'s own End of Turn effect '
      + 'plays again exactly as its first fire did: the effect belongs to the minion, Chronos only draws it in. He lets go 600 ms after '
      + 'the repeat starts, or when what it set off is done if that is later, with one soft ring, and is gone 130 ms after that. '
      + 'A Gilded Chronos channels through both his repeats and lets go once. He rests while each first fire plays. '
      + 'Only the repeats a Chronos adds get it: a repeat from Chrono Staff, Parliament of Flame, Uron, a rune or an Ancient plays as it '
      + 'did. Two Chronos never add up, so only the best one (Gilded first, then the left-most) draws. A repeat from a rune, the hero or a '
      + 'quest has no card to draw selves from, so only Chronos channels. It is the same in the Shop\'s End of Turn and for an End of '
      + 'Turn fired in a fight, on both sides, at every speed; a Skip draws nothing and ends on the same numbers. It never makes End of '
      + 'Turn longer: the lead-in plays over the end of what came before. Soft blue that never reads as Ward, nothing over the stat '
      + 'badges, and the board is never darkened. Sound, Drawn In: a soft swell of air that peaks as the repeat starts and four quiet '
      + 'clock ticks, rising, as the selves come home; no hum and no held note, no louder than the game\'s other special effects.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the concept page: the moment to show', quote: 'focusing on the moment in which Chronos triggers it the second time, while the end of turn effect should be owned by the character itself' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the concept page: the channel', quote: "let's have Chronos glowing and shaking the entire time his effect is active. So it looks like he is channeling the additional end of turn effect." },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, picking it', quote: 'For Chronos, I really like the drawing in time' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the sound', quote: 'I do not like the hum sound at all' },
      { kind: 'code', ref: 'packages/core/src/types.ts chronosOfFire; packages/sim/src/recruit.ts applyEndOfTurnBody (chronosMark, display only); packages/core/src/effects/factories.ts replayCombatEndOfTurn; packages/ui/src/chronosDraw/*; packages/ui/src/Recruit.tsx playEndOfTurnAuthoritative; packages/ui/src/useCombatReplay.ts; packages/ui/src/sfx.ts CHRONOS_DRAW_MIX' },
    ],
    contentIds: ['chronos'],
    currentBehaviour:
      'From 2026-12-20 (feat/chronos-drawing-in-time). PARTIAL: which fires are his (plain, Gilded, two Chronos, Uron, Chrono Staff), '
      + 'the mark on every tick of a repeat, the channels and their lead-ins at End of Turn, the fight lead-in, the picture, the play and '
      + 'its cleanup, the sound times and gains, and that End of Turn is exactly as long with him (6816 ms on a board of four End of Turn '
      + 'minions and a Gilded Chronos, before and after) are pinned by the tests. The sound was measured offline at about -25.4 dB at its '
      + 'loudest, beside Drakko (-24.4) and Sylus (-24.6) measured the same way. The Shop and fight hooks were checked on headless frames, '
      + 'not by a test. Not covered: Djinn\'s Cadence and a Shout that replays an End of Turn run all his repeats inside one beat, so '
      + 'nothing draws there yet.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/chronosDraw/chronosDraw.test.ts', 'packages/sim/src/chronosDraw.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-DAWNCLAW-WRAP-01',
    title: 'Dawnclaw\'s Echo is Wrapped in Sound: one call sets off both neighbours\' Shouts at the same moment',
    statement:
      'When Dawnclaw\'s Echo goes off, the game\'s purple Echo skull plays first. On its burst Dawnclaw comes back as a see-through turquoise spirit of its own card (no numbers, '
      + 'never fully solid) with a soft turquoise glow behind it; its smoke stays behind the spirit. 90 ms later it calls: three turquoise waves roll out to BOTH neighbours at once, '
      + 'curl round them and close into rings on their edges; at 320 ms the rings tighten, both neighbours flash and both Shouts go off at the same moment, each with its own '
      + 'normal effect and sound, with a small shake. The spirit fades into its light. A Gilded Dawnclaw calls twice, 480 ms apart, both neighbours each time, and its spirit stays '
      + 'until the second call. Waves go only to a neighbour whose Shout is really set off: with one, one; with none, only the skull plays. When the Echo goes off without a death '
      + '(the Shop, a rune, a Sylus) the card itself glows and calls instead of a spirit. A repeat of a neighbour\'s Shout (Drakko, Orivax) follows on from the shared moment. '
      + 'If going off together would change what a Shout does, the Shouts keep the engine\'s order, one call each. Every number shown equals the engine\'s once a call has landed; '
      + 'a Skip draws nothing and ends on the same numbers. It is the same in combat, the Shop and at End of Turn, on both sides, at every speed. The board is never darkened '
      + 'and nothing is drawn over the stat badges. Sound, Rune blast: a rush as it calls and a hit with a soft whoomp as the rings close, no louder than the game\'s other special '
      + 'effects; the Shouts and the skull keep their own sounds. Ryme, Shrieker, Moira and Mykel still set Shouts off one at a time (R-SHRIEKER-BEATS-01).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the order of Dawnclaw\'s Shouts (relayed by the session running the effect pages)', quote: 'the effect needs to happen at the same time for both. Both sides need to happen.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, picking the effect and its sound', quote: 'Okay, the Dawn Claw effect with Rune Blast looks awesome and sounds awesome. Let\'s lock that in.' },
      { kind: 'fix-pr', ref: 'PR feat/dawnclaw-wrapped-in-sound (2026-12-20)' },
      { kind: 'code', ref: 'packages/ui/src/choreo/dawnclawCalls.ts (pairDawnclawCalls in replayOrder); packages/ui/src/choreo/compile.ts + packages/ui/src/combatBeats.ts (joined Shouts share a moment); packages/ui/src/dawnclawWrap/ (wrapTiming, wrapDraw, wrapFx, wrapFight, wrapMix); packages/ui/src/choreo/shoutChain.ts (dawnclawCallsOf, planShoutChain); packages/ui/src/choreo/echoAgainShop.ts; packages/ui/src/choreographer/compileTimeline.ts placeChildren; packages/ui/src/useCombatReplay.ts (wrapHold, callWrap, onShoutProc); packages/ui/src/Recruit.tsx (shopWrapCall); packages/ui/src/sfx.ts dawnclawCall' },
    ],
    contentIds: ['b2_dawnclaw'],
    currentBehaviour:
      'From 2026-12-20 (feat/dawnclaw-wrapped-in-sound). PARTIAL: the pairing of the engine\'s fires into calls, that the board equals the engine at the end and after every '
      + 'call, the cases with one neighbour, none, Ryme, and a pair that does not commute, the Shop and End of Turn call times, and the Shop clip list are pinned by tests. '
      + 'The drawing and the combat and Shop hooks were checked on filmed frames of the real game, not by a test. The concept\'s sound levels measured about -28 dB as played; '
      + 'every gain is 1.2 of those, about -26 dB, inside the -20 to -27 dB of the game\'s other special effects.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/dawnclawCalls.test.ts', 'packages/ui/src/choreographer/shoutChainDawnclawMykel.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-JENSEN-GIFT-01',
    title: 'Jensen & Fi\'s Deathrattle is the Parting Gift: their dynamite lands on the killer, and the killer leaves the board exactly as it blows',
    statement:
      'When Jensen & Fi\'s Deathrattle destroys the minion that killed them, the game\'s purple Echo skull plays first. On its burst a soft gold ring pulses out of their empty place, and their bundle of dynamite, fuse lit, '
      + 'tumbles across the table toward the killer, rising toward the viewer (bigger, its shadow sliding away). It bounces once just short with a puff of pale dust at 330 ms, drops onto the killer at 440 ms '
      + 'with a second puff and a small jolt, and sits there while the fuse burns down and the killer trembles more and more in a growing warm glow. At 682 ms it blows: a fireball, the killer\'s card goes white '
      + 'hot and bursts into pieces, the other cards are knocked away a little and settle, and it is all gone by about 1350 ms. The killer\'s card and its numbers stay on the board until that blast and leave '
      + 'with it, never before; no damage number is shown for it. Jensen & Fi\'s place stays open until it has gone off. The board is never darkened, the dust and smoke are pale, and the blast and the pieces '
      + 'lie under the other cards so no stat badge is covered. Whatever the killer does when it dies (its own Deathrattle, a Rise or Rebirth) plays after the blast, in the engine\'s order. '
      + 'With no killer left to destroy (no killer, or it fell too) nothing is thrown and the fight looks as it did. It is the same on both sides and at every combat speed; a Skip draws nothing and ends on the same board. '
      + 'Sound, Fuse and big bang: a throw, the lit fuse, a bounce, a thud as it lands, then fireworks and a big boom at the blast, no louder than the game\'s other special effects. Their voice lines are unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, picking it from the concept page (voice typing: "Jensen and fee" = Jensen & Fi)', quote: 'For Jensen and fee, the A parting gift option is fantastic, and let\'s keep that one.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, handing over his own picture of the bundle (Reference Art/dynamite.webp), shipped cropped and small as packages/ui/src/jensenGift/dynamite.webp with its painted spark taken out so the live one burns there', quote: 'i created a new dynamite image to use instead of the one you cut out' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-19, on the level of the new effect sounds', quote: 'all of these new effects that we\'ve added so far feel a bit loud ... bring down volume to be in line with some of the sound effects that exist already today' },
      { kind: 'code', ref: 'packages/ui/src/jensenGift/giftFx.ts; packages/ui/src/jensenGift/giftDraw.ts; packages/ui/src/jensenGift/giftMix.ts; packages/ui/src/jensenGift/dynamiteArt.ts; packages/ui/src/choreo/partingGift.ts; packages/ui/src/choreo/compile.ts + combatBeats.ts (the blast is its own beat); packages/ui/src/choreo/doomedDeaths.ts; packages/ui/src/useCombatReplay.ts; packages/ui/src/styles.css (data-blown)' },
    ],
    contentIds: ['jenkins'],
    currentBehaviour:
      'From 2026-12-20 (feat/jensen-parting-gift). PARTIAL: which hits are a gift and who threw it, the blast as its own moment in both compilers, the beat clock waiting for the fuse, the pose times, '
      + 'the cleanup and the six sound gains are pinned by the test. The fight hooks were checked on filmed frames of the real game (killer across, far corner, enemy side, a Sylus repeat, a Warded and a Rising killer), '
      + 'not by a test. The engine only destroys the killer once: a Sylus repeat after it has gone (even one that came back) throws nothing more. The sound was not heard by the builder. Its level: every gain is the approved mix times 0.38, '
      + 'which renders exactly as loud as Grim\'s Bone and Bell over its loudest 400 ms (the blast; the fuse before it is about 6 dB quieter), so about -24 dB in the game. Phones and reduced motion take the same path as the other new effects: reduced motion keeps the cards still, a Skip draws nothing.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/jensenGift/gift.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-RACHEL-HORNS-01',
    title: 'Rad Rachel\'s Lightning Horns: her gift runs down the row as lightning, and each number goes up as it is struck',
    statement:
      'When Rad Rachel gives your minions stats (a Demon dealt damage), two horns of lightning curl up from behind her card, past her top edge on your side and turned over on the enemy side, '
      + 'and their tips strike her neighbours. The lightning jumps minion to minion, about 47 ms each, out to both ends of her row, on the table around the cards and never over the art or the stat numbers. '
      + 'Each minion it reaches flashes white hot for a moment and two soft, slightly blurred rings leave its card, white at the centre and fading into a faint purple haze; its number goes up on that strike, not before and not after. '
      + 'Rachel is struck at 90 ms, the last minion of a full row by about 280, and everything is gone by about 500; a small shake goes with the strike. The board is never darkened. '
      + 'It replaces the Demon ribbon for Rachel only (Ruinous Lord, Impossible Todd and every other card keep theirs) and plays where the game already shows her reaction, so a fight is no longer for it. '
      + 'Several triggers on one hit (two Rachels, or a Gasket Rally striking many minions) show one set of horns and one run with the numbers combined; a new trigger while her horns are still up sends a lighter run of lightning without horns. '
      + 'It is the same in combat, the Shop and at End of Turn, on both sides, at every combat speed, and a Skip ends on the same numbers. '
      + 'Sound, Electric, softer: a short wind-up, a soft electric zap and a touch of a heavy hit, once per trigger; a repeat plays only a quieter zap, two triggers on one moment are heard once, and a pile of them is softened and capped so it never grates over a long fight.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the concept page, picking it', quote: 'For Rad Rachel, I really like the lightning horns option' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the rings (the Softer Rings version)', quote: 'the two rings that burst out from each unit are slightly subdued and maybe slightly blurred just a little bit, but we still have that light, bright, white, hot energy feel' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the sound', quote: 'this effect will be triggering multiple times each combat? So I want to make sure that the sound isn\'t too grating over time' },
      { kind: 'code', ref: 'packages/ui/src/rachelHorns/hornsPlan.ts; packages/ui/src/rachelHorns/hornsDraw.ts; packages/ui/src/rachelHorns/hornsFx.ts; packages/ui/src/rachelHorns/hornsMix.ts; packages/ui/src/useCombatReplay.ts (stormRachels); packages/ui/src/buffFxRender.ts (fireBuffFx); packages/ui/src/Recruit.tsx (End of Turn); packages/ui/src/sfx.ts (rachelHorns)' },
    ],
    contentIds: ['dm_radrachel'],
    currentBehaviour:
      'From 2026-12-20 (feat/rachel-lightning-horns). PARTIAL: which buffs are hers, the hit times, the row distances, the horns\' height and direction, the lighter repeat, the picture budget, the Shop run, '
      + 'the routing away from the stock ribbon and the sound mix and pile limits are pinned by the test. The combat and Shop hooks were checked on filmed frames of the real game (her in the middle, at an end, '
      + 'on the enemy side, a Gasket burst and a full row of seven), not by a test. The horns reach 72% of the concept\'s height, because the game\'s two rows sit closer together than the concept\'s and the tips '
      + 'went under the other row\'s cards. Fight length measured unchanged (about 20.4 s and 16.6 s for two seeded Demon fights, with and without it). The sound measures about -33 LUFS integrated, '
      + 'about 3 dB under Drakko\'s heartbeat, at the level approved on the concept page.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/rachelHorns/rachelHorns.test.ts'], lastVerifiedAt: '2026-12-20' },
  },
  {
    id: 'R-TRIBE-BUFF-01',
    title: 'Tribe buff effects: a Dwarf, Demon, Spirit, Mech, Neutral, Dragon, Beast, Undead or all-types minion that buffs its allies plays its own tribe\'s effect, once for the whole row',
    statement:
      'When a minion gives its allies stats and has no effect of its own, the buff plays the effect of its tribe: Dwarf "Polish", Demon "Smoke Pact", Spirit "Ribbon on Still Water", Mech "Signal Out" '
      + '(its giver has a soft blurred pulse, not a ring), Neutral "From Below", Dragon "Uncoil", Beast "Pack Run", Undead "Soul Dive" (two pale souls for each Undead swell as they drift down the row, '
      + 'circle part of the way round its rim and slide in under it; it glows and one soft ring rolls out), and an all-types minion (Paragon, Standard Bearer) "Aurora Braid", which lights each ally in that ally\'s own tribe\'s color '
      + 'with only a thin pale line in it, never washed out white. Armadiyo plays "Green Lights": from his last place when his Echo goes off as he dies, from where he stands when it goes off while he lives, '
      + 'every time it goes off, and a Beast summoned after it takes its share the way it always has. "Soft Breath" (Dragon) and "Green Lights" (Beast) are spare looks: ONE table in the code says which '
      + 'look each tribe and each named card plays, and the Dev menu can switch a tribe between its two on the developer\'s own screen; players only ever see the table. '
      + 'Uncoil\'s coils and aura never open into points, spikes, stars or swirls, and its ripple bends the card\'s own picture softly (the table under it does not bend). '
      + 'It is drawn once for each giver and moment, for the whole row, nearest ally first, about a second long, on the table under the cards; what crosses over the cards (Uncoil\'s tendrils, Armadiyo\'s lights) '
      + 'is cut out round every Attack and Health of the row, so it never covers a stat number, and nothing darkens the board. '
      + 'Each ally\'s number goes up exactly when the effect reaches that ally, once per gift. Another gift, or another giver, plays over the first; it never waits, and a fight is no longer for it. '
      + 'It is the same in the Shop, at Start and End of Turn and in combat, on both sides, and a minion that just died gives from its last place. A Skip ends on the same numbers. '
      + 'Karwind is an ordinary Dragon here: every Dragon a Shout pulse of his reaches plays Uncoil from him, in the Shop, at Start and End of Turn and in a fight, and his old flame ring, orange flash and red "2x" are gone (his voice lines stay). '
      + 'Kobold and Celestial keep the ribbon until each has an approved effect; every minion with an effect of its own keeps it (in the Shop, a Shop buff effect such as Broodfire\'s fire or '
      + 'Kennelmaster\'s bite; a card whose own effect is the Shop\'s only plays its tribe\'s in a fight), and so do Ancients. Runes, quests, hero powers and other '
      + 'sources that are not minions keep the gold trail. A ribbon that links one Shout to the next is not a buff and stays. '
      + 'Each play has one sound however many allies it reaches; two on one moment are heard once, and a pile of them is softened and capped.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the concept page, with the six effects locked', quote: 'Okay, I want to build all of those into the game now.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the concept session (Paragon)', quote: 'the paragon effect feels extremely heavy on the glow effects, its hard to see the colors coming through' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the concept session (Dragon)', quote: 'lock in uncoil and build it for dragons' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the concept session (Soft Breath)', quote: 'can we also wire in soft breath as another option to use? for now we will default to uncoil, but i want to have that one avilable to use as well' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the concept session (Armadiyo)', quote: 'and what about the armadiyo effect we nailed down? is that built as well? that could serve as another option for general beaset tribe buff stuff' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the concept session (Beast)', quote: 'lock in pack run with the "before" sound effect' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, relayed by the concept session (Undead)', quote: 'lets do soul dive E' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, relayed by the concept session (Undead: keep the rim ending; a centre-dive change was meant for another effect)', quote: 'We need to undo what we just did for soul dive.' },
      { kind: 'fix-pr', ref: 'claude/undead-soul-dive-b3a90c: Undead Soul Dive; packages/ui/src/tribeBuff/looks/soulDive.ts, tribeTiming.ts (undead: soulDive), tribeMix.ts (Grave Fog\'s sound), TribeBuffLooks.tsx (Dev row)' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, relayed by the session that started the Karwind build', quote: 'lets add the new dragon tribe effect to karwind and remove his old effect' },
      { kind: 'fix-pr', ref: 'claude/karwind-uncoil-a76688: Karwind on Uncoil; packages/ui/src/choreo/bindings.json (his buffWave / minionBuffed flame-ring rows removed), packages/ui/src/Recruit.tsx (the Shout-watcher flash draws only Bane\'s haze), packages/ui/src/Card.tsx + styles.css (the orange flame flash), packages/ui/src/choreo/recruitMoments.ts + recruitCues.ts + bindings.ts (the Shop crit ring and critDef)' },
      { kind: 'fix-pr', ref: 'PR #3283 (claude/fx-move-with-card): Paragon colors, Uncoil, Soft Breath, Green Lights, Pack Run, the look table and the Dev switch; packages/ui/src/tribeBuff/tribeTiming.ts (TRIBE_LOOK, CARD_LOOK, TRIAL_LOOK), looks/uncoil.ts, looks/softBreath.ts, looks/greenLights.ts, looks/packRun.ts, tribeFx.ts (over layer, numbers kept clear), choreo/channels/buffCast.ts (arrived), TribeBuffLooks.tsx' },
      { kind: 'code', ref: 'packages/ui/src/tribeBuff/tribeTiming.ts (lookOf, tribeHitAt); packages/ui/src/tribeBuff/looks/ (one file per tribe); packages/ui/src/tribeBuff/tribeFx.ts (askTribe, tribeHold); packages/ui/src/tribeBuff/tribeMix.ts; packages/ui/src/buffFxRender.ts (tribeLookFor, fireBuffFx); packages/ui/src/useCombatReplay.ts (fireBuffChain); packages/ui/src/Recruit.tsx (holds); packages/ui/src/choreo/bindings.json (Paragon and Standard Bearer)' },
    ],
    contentIds: ['n2_paragon', 'n2_standardbearer', 'karwind'],
    currentBehaviour:
      'From 2026-12-21 (claude/tribe-buff-effects-8b1b8c). PARTIAL: which minion plays which effect, the hit times, one play per giver and moment, overlap, the picture budget, the fallen giver, Skip, the Shop path, '
      + 'the withheld number at Start and End of Turn and the sound mix and pile limits are pinned by the test. The combat hooks were checked on filmed frames of the real game, not by a test: a fight for Dwarf, Demon, '
      + 'Spirit, Mech and Paragon, a fallen giver and the enemy side, and the Shop for Dwarf, Neutral and Spirit. An ally in another row than its giver keeps the ribbon. The third play in a row at once is drawn '
      + 'lighter and past six no more are drawn; the numbers are never affected. Fight length measured within 1% with and without it at 1x (four seeded fights). '
      + 'That Neutral means minions only was the build\'s reading, reported to the owner as a choice to change. '
      + 'From 2026-12-21 (PR #3283): Dragons, Beasts and Armadiyo as above, pinned by the test (who plays what, the table and the Dev switch, a Broodfire in a fight, the Beast that arrives after the Echo, '
      + 'the numbers cut out of what crosses over the cards, the picture budget of both surfaces, the sounds); the looks were compared frame by frame with the concept strips and filmed in the real game: '
      + 'Brood Whelp in the Shop, Dragons and Beasts in a fight, Armadiyo dying, alive, beside Sylus and on the enemy side. Soft Breath is on no card yet. '
      + 'From 2026-12-22 (claude/undead-soul-dive-b3a90c): every Undead with no effect of its own plays Soul Dive (Squatimus, Bicycle Bob and Flowing Monk keep their Overflow, the Undead Aura its soul edges), '
      + 'pinned by the test (every Undead card, the hit times, all of it under the cards, the picture budget, the sound). The look was compared frame by frame with the concept\'s option E and filmed in the real game in a Set 3 scene: '
      + 'the giver in the middle of a full Shop row and at the row\'s end. NOT filmed: one ally alone, a fight and the enemy side (the test covers all three). '
      + 'Its sound is Grave Fog\'s, raised to about -26 dB at the loudest 400 ms to sit with the other tribe looks. '
      + 'From 2026-12-21 (claude/karwind-uncoil-a76688): Karwind uncoils, pinned by karwindUncoil.test.ts (no buff binding, his voice kept, Uncoil in the Shop and a fight, '
      + 'each Dragon a pulse reaches is a gift, his own +4/+4 is not). Filmed in the real game beside Cleric: a Shout in the Shop, a gilded Karwind, and a fight where '
      + 'Embercrest re-fires the Shouts. A gilded Karwind\'s two Shop pulses are one +8/+8 record per Dragon (the Shop records a buffer\'s gain once per action, as for '
      + 'every gilded buffer), so the Shop plays one Uncoil per Dragon and the number rolls the whole +8/+8; a fight logs each pulse as its own buff. Start and End of Turn were not filmed.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/tribeBuff/tribeBuff.test.ts', 'packages/ui/src/tribeBuff/karwindUncoil.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-SQUATIMUS-WRAITHS-01',
    title: 'Squatimus\'s Overflow: what had no room becomes magic, and he sends it down the row in waves',
    statement:
      'When minions are summoned with no space on a board where a Squatimus stands, they leap up over the row together, are seen for a blink, then come apart into motes and thin strands of teal magic, and Squatimus pulls the magic in. '
      + 'They are never squeezed into the row and the row never moves aside. He rears up and slams 620 ms after they leap, and a wave of light rolls out from him along the row each way (one way only when he stands at an end) and stops at the last minion. '
      + 'As a wave passes under a minion its aura pulses out and its numbers go up: on the wave, not before it and not after it. '
      + 'TWO ripples a minion for one Echo, never more, however many had no room: two slams 90 ms apart with one ring each, or one slam with two rings when only one had no room; any further payouts join the second slam, so no stat is lost. '
      + 'Several Squatimuses on one board answer the same bodies together and share that limit. '
      + 'The Echo\'s own skull and the first minion to arrive come first, and when Sylus makes the Echo go off again the whole thing plays again after the first payoff. '
      + 'It is the same in combat, the Shop, Start of Turn and End of Turn, on both sides and at every combat speed, and a Skip ends on the same numbers. The board is never darkened and no effect covers a stat number. '
      + 'Sound, Grave magic: one cue as the bodies come apart and one at the slam, together with the slam\'s own two sounds, with no whoosh and no breath. '
      + 'Bicycle Bob and Flowing Monk share the opening with a payoff of their own (R-OVERFLOW-PICKS-01); every other Overflow card keeps the look it had.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, picking it from the concept page ("Squadamus" = Squatimus): "Into Wraiths, with the waves"', quote: 'we can start building the Squadamus version into the game with Grave Magic sound effect.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (overflowed) and packages/core/src/types.ts (overflow); packages/sim/src/recruit.ts (fireSummonOverflow, captureBuffFx); packages/ui/src/choreo/overflowBodies.ts; packages/ui/src/overflow/ (overflowPlan.ts, overflowTiming.ts, wraithDraw.ts, squatDraw.ts, overflowFx.ts, shopWraiths.ts, overflowMix.ts); packages/ui/src/useCombatReplay.ts (payOverflow); packages/ui/src/Recruit.tsx; packages/ui/src/choreographer/compileTimeline.ts' },
    ],
    contentIds: ['u3_squatimus'],
    currentBehaviour:
      'From 2026-12-21 (feat/squatimus-overflow). PARTIAL: the two-ripple limit, when each number goes up, which gifts belong to which Echo (both sides, two Squatimuses, a Sylus repeat), how long the next beat waits, '
      + 'the picture budget, that nothing in it is dark, the sound cues, and what the engine tells the Shop and End of Turn are pinned by the tests. The drawing and the fight, Shop and End of Turn hooks were checked on filmed frames of the real game '
      + 'against the approved concept\'s frames (him in the middle and at both ends, 1, 2 and 5 with no room, both sides, two of him, with Sylus), not by a test. '
      + 'The engine logs one display-only "overflow" event for each body with no room; a fight recorded before it has none and shows the old ribbons. '
      + 'The sound was not heard by the builder. Reduced motion takes the same path as the other new effects.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/overflow/overflow.test.ts', 'packages/sim/src/overflowSignal.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-OVERFLOW-PICKS-01',
    title: 'An Overflow that picks a minion or two, or buffs only itself: the same magic, sent as a ribbon of light, or kept',
    statement:
      'Bicycle Bob and Flowing Monk open exactly like Squatimus: what had no room leaps, comes apart into teal magic and is pulled in, with the same Grave magic sound and no slam. '
      + 'The card then rises a little and gives off a soft aura, and a ribbon of light arcs to each minion it picked over the open table toward the middle of the board: never along the row behind the minions, never over a stat number. '
      + 'As the ribbon lands, 185 ms after it left, that minion gives off the same aura and its numbers go up. The targets are the ones the game picked. '
      + 'AN OVERFLOW THAT ONLY BUFFS ITS OWN CARD sends nothing out: soft wisps wind in round it as it rises, and its own aura opens as its numbers go up. That is chosen by what the Overflow did, never by a card\'s name: '
      + 'a card that normally picks or buffs others keeps its own effect even when it is the only one there to buff. '
      + 'At most two rings a minion for one Echo, on the card and on its targets, however often one is picked and whichever cards pay; every stat gain still lands. '
      + 'One Overflow is one beat: Flowing Monk\'s own count moves with it and never cuts it into pieces. '
      + 'It is the same in combat, the Shop and End of Turn, on both sides, and a Skip ends on the same numbers.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, on the concept page, about the Bicycle Bob and Flowing Monk versions', quote: 'Build them' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, about their auras, which are smaller and dimmer than Squatimus\'s', quote: 'reduce their size quite a bit' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, about the "Itself only" version', quote: 'Add it' },
      { kind: 'code', ref: 'packages/ui/src/overflow/overflowKind.ts (payKind, REACHES_OTHERS), payoff.ts (settle), pickDraw.ts; packages/ui/src/choreo/overflowBodies.ts (isOverflowTally); packages/sim/src/recruit.ts (fireSummonOverflow)' },
    ],
    contentIds: ['u3_bicyclebob', 'monk'],
    currentBehaviour:
      'From 2026-12-21 (feat/squatimus-overflow). PARTIAL: which card plays which payoff, when each number goes up, the two-ring limit for every mix of cards, the arc staying off the row, one beat per Overflow, and the Shop and End of Turn signals are pinned by the tests. '
      + 'The drawing was checked on filmed frames of the real game against the approved concept\'s frames, not by a test. '
      + 'NO LIVE CARD buffs only itself with its Overflow, so players cannot see that version yet; it is tested and filmed with a made-up card. Cratering Hulk buffs all your Undead and keeps the look it had. '
      + 'SEVERAL OVERFLOW CARDS ON ONE BOARD share one opening and pay in the game\'s order, 80 ms apart, with thinner ribbons (TOGETHER in payoff.ts): the owner asked to see that look and has not signed it off, so it is a choice that may change, not part of this rule. '
      + 'The gold glow Flowing Monk used to show each time its count went up no longer plays with an Overflow, because it covered his card. The sound was not heard by the builder.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/overflow/overflow.test.ts', 'packages/sim/src/overflowSignal.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-RUNE-OVERFLOW-FX-01',
    title: 'A rune whose Overflow buffs your minions plays Squatimus\'s Overflow, from the rune\'s badge',
    statement:
      'Rune of the Crowded Crypt and Rune of Overflow pay for a summon that had no room with Squatimus\'s effect (R-SQUATIMUS-WRAITHS-01): the bodies leap and come apart into teal magic, the magic is pulled to the rune\'s badge, '
      + 'and the slam\'s waves roll in from the end of the row nearest the badge, along the whole row. Each minion\'s numbers go up as the wave passes under it. No minion rears up for a rune. '
      + 'Beside a Squatimus the two share one opening and the same limit of two ripples a minion. The badge lights as it does for any rune that fires. '
      + 'It is the same in the Shop, at End of Turn and in a fight, and on both sides. A rune whose Overflow raises the Undead Aura (Rune of the Dead Weight) keeps the Undead Aura\'s own effect.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (fireSummonOverflow, overflowGifts); packages/ui/src/overflow/overflowKind.ts (runeGiver, RUNE_PAYS); packages/ui/src/choreo/overflowBodies.ts; packages/ui/src/overflow/overflowFx.ts (seatBadge)' },
    ],
    contentIds: ['rune_crowded_crypt', 's6_rune_overflow', 'rune_overflow'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: who pays, which gifts belong to it on both sides, one beat per Overflow, when each number goes up and what the Shop and End of Turn are told are pinned by the tests. It was not watched on screen. '
      + 'Rune of Overflow pays in the Shop phase since 2026-12-25 (R-RUNE-OVERFLOW-SHOP-01), so it plays there too.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/overflow/overflow.test.ts', 'packages/sim/src/overflowSignal.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-RUNE-SOUL-EDGE-01',
    title: 'A rune that raises your Undead Aura draws the Undead Aura\'s blades in every phase',
    statement:
      'When a rune raises your Undead Aura, two blades of soul light go down each Undead it reaches (R-UNDEAD-SOUL-EDGE-01), in the Shop, at End of Turn and in a fight, on both sides. '
      + 'Outside a fight that is your board and the Shop\'s minions. The Health that Rune of the Soul Furnace adds plays them as its own numbers go up. '
      + 'While Rune of the Grim Toast is held your Dwarves show them too, because they get the Undead Aura. The gold trail from a rune\'s badge in a fight stays as it was.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/ui/src/choreo/undeadAura.ts (RISER_LABELS, TOAST_LABEL); packages/sim/src/recruit.ts (auraFxTargets); packages/ui/src/Recruit.tsx (undeadAura presenter)' },
    ],
    contentIds: ['rune_wake', 'rune_dead_weight', 'rune_soul_furnace', 'rune_grim_toast', 'rune_soul_toll'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: which buffs are blades, who the Aura reaches and what End of Turn is told are pinned by the tests; it was not watched on screen. '
      + 'At End of Turn a rune\'s rise used to be a sound only. The Soul Furnace\'s Health is a moment of its own in the fight log, so it plays its own pair of blades just after the Attack\'s.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeEffectSources.test.ts', 'packages/ui/src/fx/runeEffects.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-RUNE-IMP-GRIN-01',
    title: 'A rune that buffs your Imps makes them grin, from the rune\'s badge',
    statement:
      'When Rune of Summoning or Rune of the Cinder Ledger raises your Imp Aura, the Wicked Grin (R-IMP-GRIN-01) starts at the rune\'s badge. '
      + 'Each Imp it lands on grins and its number goes up with it; with no Imp to land on, one small Imp fades in beside the badge. '
      + 'It is the same in the Shop, at End of Turn and in a fight, and on both sides. The gold trail does not play on an Imp that grins.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (runeBuffsImps, impRuneSince); packages/ui/src/choreo/impBuffs.ts (impRuneOf); packages/ui/src/impGrin/grinFx.ts (badgeGiver); packages/ui/src/Recruit.tsx; packages/ui/src/useCombatReplay.ts' },
    ],
    contentIds: ['rune_summoning', 'rune_cinder_ledger'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: which rune is named in each phase and that its part is never swallowed by another buff are pinned by the tests; it was not watched on screen. '
      + 'Rune of the Cinder Ledger does not buff Imps that are already standing in that fight, so its grin is always the one beside its badge.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeEffectSources.test.ts', 'packages/ui/src/fx/runeEffects.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-RUNE-SHOP-MIST-01',
    title: 'Every rune and Ancient that buffs the Shop shows the Shop buff, from its badge or the hero power button',
    statement:
      'A rune that gives stats to minions in the Shop sends the purple mist of R-SHOP-STIR-01 from its badge, whenever it pays: as it is picked, on a sale, on a refresh, on a cast and at End of Turn, where a minion, a spell or a rune may set it off. '
      + 'An Ancient that does it sends the mist from the hero power button. '
      + 'In a fight, a rune that buffs your Shop shows the pop-up of R-SHOP-STIR-02 over its badge each time it pays, with the amounts it gave. '
      + 'When a minion and a rune buff the Shop in the same moment, each sends its own mist. Quest rewards keep their own look.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/sim/src/shopStir.ts (captureRuneStir, captureHeroStir); packages/sim/src/recruit.ts; packages/sim/src/ancients.ts; packages/core/src/combat/simulate.ts (fireTrigger shop); packages/ui/src/shopStir/stirShop.ts (eotStirsOf), shopNote.ts (runeShopNoteOf), fightPlan.ts' },
    ],
    contentIds: ['rune_wheel', 'rune_shop_madness', 'rune_embers', 'rune_liquidation', 'rune_aftermarket', 'rune_infernal_ink', 'rune_merchants_chorus', 'rune_spellmarket', 'rune_drunk_shopkeeper', 'rune_reinvestment', 'rune_remains'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: who gave what in the Shop, at End of Turn and in a fight is pinned by the tests; it was not watched on screen. '
      + 'What an Ancient or a rune pays the Shop as a fight ends is not shown: the Shop is under the curtain then. Reinvestment still pays its total once, after the fight; the pop-ups only say what each summon earned.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopStir.test.ts', 'packages/sim/src/ancientsBrackus.test.ts', 'packages/ui/src/shopStir/shopStir.test.ts', 'packages/ui/src/fx/runeEffects.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-RUNE-KEYWORD-GIVEN-01',
    title: 'Every rune, Ancient, hero power and Equipment that gives a keyword sends it from its own place',
    statement:
      'This completes R-FX-KEYWORD-ORIGIN-01. A Ward made Resilient travels like a Ward, in orange, and the plain Ward stays until it lands (Bastion, Warden with the Ancient of War). '
      + 'A Ward a summoned minion arrives with leaves the badge once the minion is on the board (Undertow). '
      + 'An Ancient or a hero power that gives a keyword in a fight sends it from the hero power button of its side (Gorun with Genesis, Midas with War, Charming). '
      + 'A rune that gives Rise in the Shop phase sends it from its badge: to the card just bought (Shallow Graves), or to the minion about to be destroyed, which waits for it (the Open Grave). '
      + 'An Equipment sends it from its slot (Poop, whose keywords show at once and count in the next combat), unless it has an effect of its own from there (the Deathfibrillator).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/ui/src/fx/runeKeywordBeams.ts; packages/ui/src/fx/keywordOrigin.ts; packages/ui/src/fx/keywordBeam.ts (RW); packages/ui/src/fx/wardHold.ts; packages/ui/src/Recruit.tsx; packages/core/src/combat/simulate.ts (arrivedWarded); packages/sim/src/recruit.ts (openGravePending); packages/sim/src/set3UndeadRunes.ts' },
    ],
    contentIds: ['s6_rune_bastion', 'rune_undertow', 'rune_shallow_graves', 'rune_open_grave'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: which grant leaves which place is pinned by the tests; it was not watched on screen. '
      + 'The minion the Open Grave saves waits about a quarter of a second longer, so its Rise lands first. One destroyed with no pause (a Shout set off again, End of Turn) shows no souls: it dies in the same moment. '
      + 'The Undying body that regains Rise (Lord of the Risen with the Ancient of Death) keeps its own blue look alone.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/keywordOrigin.test.ts', 'packages/ui/src/fx/keywordBeamUnits.test.ts', 'packages/sim/src/set3RuneDesignT1.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-RUNE-RED-RAKE-01',
    title: 'Rune of Aggressive cuts your Beast with Red Rake, from its badge',
    statement:
      'When Rune of Aggressive damages your attacking Beast, it plays Red Rake (R-FX-RED-RAKE-01): the badge of the rune flares, a red streak leaves it, and the Health drops as the blade lands. '
      + 'Each time it does is one cast. The stats it gives keep the gold trail. A hit a Ward takes is not cut.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-23, asking for every rune and Ancient to play the 0.2.38 and 0.2.39 effects', quote: 'all runes and otherwise ancients/etc should trigger appropriate effects.. find every rune that has an effect related to any of the new effects we implemented for 2.38 and 2.39' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-23, about Rune of the Crowded Crypt, as passed on by the owner', quote: 'this doesnt trigger the squatimus overflow effect, it should imo' },
      { kind: 'code', ref: 'packages/ui/src/redRake/rakeCasts.ts (RED_RAKE_RUNES); packages/ui/src/useCombatReplay.ts (rakeBeat)' },
    ],
    contentIds: ['s6_rune_aggressive'],
    currentBehaviour:
      'From 2026-12-23 (feat/rune-effects). PARTIAL: which hits are the rune\u2019s, on which beat and on which side is pinned by the tests; it was not watched on screen.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/redRake/redRake.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-SHOP-STIR-01',
    title: 'A Shop minion buffed by a spell, a minion or a rune is struck by purple mist, and its numbers go up as it is',
    statement:
      'While you shop, a spell, a warband minion or a rune that gives Attack or Health to minions in the Shop sends tendrils of purple mist to them: from your pointer for a spell, from just above the minion for a minion, from its badge for a rune. '
      + 'One minion: two tendrils go round its card in opposite directions and pull in. The whole Shop: a pair for each card, the middle ones struck first. The card draws a breath, flashes and cools, and one faded ring rolls off. '
      + 'Each minion\'s numbers go up at the moment it is struck, once, and no effect covers a stat number. It is the same from a Shout, a cast, Start of Turn and End of Turn. '
      + 'Repeats (a Gilded giver, Drakko, a second cast) play over each other at most 170 ms apart and never queue. '
      + 'When a played minion sets it off, it starts as that minion lands. '
      + 'An Ancient\'s leaves the hero power button (R-RUNE-SHOP-MIST-01). A source that is none of these (a Quest reward, Equipment) keeps its own look, and so does a card with its own Shop effect.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the six locked concepts (Spell: one, Spell: all, Shop: one, Shop: all, Fight: one, Fight: all)', quote: 'Okay, I want to build all of those into the game now.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, asked whether Contract Butcher should have the mist or keep its own burst', quote: 'Switch Butcher' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, about the old burst Market Tormentor still played on itself', quote: 'yes market tormentor should get the new single target effect' },
      { kind: 'owner-chat', ref: "Claude Code session, 2026-12-23, with a screenshot of Rune of the Merchant's Chorus", quote: 'this isnt triggering the new shop buff animations mike built, fix that' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-28, on the Hungry Shard, whose mist now leaves the Core once the Shard is in it', quote: 'the animation you\'re using is the OLD animation. use the one that contract butcher uses.' },
      { kind: 'code', ref: 'packages/sim/src/shopStir.ts (captureShopStir, captureRuneStir); packages/ui/src/shopStir/stirTiming.ts; stirDraw.ts; stirFx.ts; stirShop.ts; stirMix.ts; packages/ui/src/Recruit.tsx; packages/ui/src/sotBeats.ts; packages/ui/src/sfx.ts (shopStir)' },
    ],
    contentIds: ['dm_butcher', 'dm_malphas', 'dm_tormentor', 'staffofguel', 'sp_picnic'],
    currentBehaviour:
      'From 2026-12-20 (claude/shop-buff-effects-c5798c). PARTIAL: which buffs count, who gave them, when each minion is struck, the repeats, the withheld numbers and the sound limits are pinned by the tests; '
      + 'the look was checked on filmed frames of the real game beside the approved sketch. '
      + 'Contract Butcher kept its own Shop burst until later on 2026-12-21 (feat/butcher-shop-mist) and now has the mist; Market Tormentor\'s old burst on itself is gone too (feat/tormentor-shop-mist). Enigma is the one card with its own Shop burst.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopStir.test.ts', 'packages/ui/src/shopStir/shopStir.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-SHOP-STIR-02',
    title: 'A Shop buff given in a fight pops up directly above the minion that gave it, with a light along the Shop\'s edge of the board',
    statement:
      'In a fight, a minion of yours that buffs the Shop (Right Hand Hank\'s Echo, Demon Horse\'s Rally, Malphas\'s Echo, or a Shout, an End of Turn or a Shop spell that something triggers mid-fight: Dawnclaw on Contract Butcher or Market Tormentor, Roomworks on Soul Defiler) shows the word Shop with one glowing circle under it, or three when the whole Shop gets it, '
      + 'and under those an Attack and a Health medallion as big as a card\'s own with the real amounts gained. '
      + 'The pop-up is ALWAYS directly above the minion that gives the buff, wherever it stands, never in the centre of the board or off to one side; only a giver at the very end of the row moves it in, just enough to stay on the board. '
      + 'It never covers an opponent\'s stat numbers. As the buff lands, a light runs from the point of the top gem around the Shop\'s half of the board and glows inward, under the opponent\'s minions, which never react; it stays on the art at every window size and on phones. '
      + 'On a Rally it goes off in the middle of the backswing and the swing leaves after it has played. On an Echo it comes from where the minion fell, as it falls. '
      + 'Repeats by one giver join its pop-up and count the numbers up. A single buff makes no fight longer. Only your own Shop buffs are shown.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-20, on the six locked concepts; the placement above the giver, the medallion size, the edge light and the backswing timing are his rulings in the same review', quote: 'Okay, I want to build all of those into the game now.' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, about Market Tormentor and Contract Butcher', quote: 'they have the ability to trigger their effect in combat from cards like dawnclaw, so lets make sure the combat shop buff effectsa re also wired to them, etc' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts (SHOP_ONLY_SHOUTS gives, resolveCombatSpellCast); packages/ui/src/shopStir/shopNote.ts' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (grantRightmostSlotBuff); packages/ui/src/combatBeats.ts (isRider); packages/ui/src/shopStir/fightPlan.ts; fightDraw.ts; fightFx.ts; edgeLight.ts; popArt.ts; packages/ui/src/shopStirFight/fightMix.ts; packages/ui/src/useCombatReplay.ts' },
    ],
    contentIds: ['dm_butcher', 'dm_curator', 'dm_hank', 'dm_hungerling', 'dm_malphas', 'dm_tormentor', 'dw_aleus', 'ce3_accretionwarden', 'ce3_orbitkeeper', 'ce3_shootingstar'],
    currentBehaviour:
      'From 2026-12-21 (claude/shop-buff-effects-c5798c). PARTIAL: where the pop-up stands, its size, the amounts, the repeats, the beat it joins, the hold on a repeated Rally, the box the edge light covers and Hank\'s signal are pinned by the tests; '
      + 'the look and the light\'s place on the board were checked on filmed frames of the real game (giver in the middle and at both ends, 1, 4 and 7 opponents, 1920x1080, 1366x768 and a phone). '
      + 'Since later on 2026-12-21 (feat/tormentor-shop-mist) Market Tormentor, Rocket Power, The Great Attractor and a Shop spell cast in a fight show it too; the first three said it in words only and the spell said nothing. '
      + 'What they give the Shop, and when it gets it, did not change. With Rune of the Display Case, Market Tormentor\'s pop-up shows the right-most minion only, not the left-most as well. '
      + 'The real rows stand closer together than the sketch\'s, so the pop-up overlaps the top of a giver that is still standing. Its medallions are drawn over the skull burst and the damage number.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/shopStir/fightPops.test.ts', 'packages/ui/src/shopStir/fightSources.test.ts', 'packages/core/src/combat/shopSlotSignal.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-FX-CARD-FOLLOW-01',
    title: 'A card effect moves with its card: what is drawn on a card stays on it, and what joins two cards stays on both',
    statement:
      'An effect that belongs to a card is drawn where that card is on screen at that moment, not where it stood when the effect began. Rims, auras, rings, gleams, light on the card and landings go with their card '
      + 'through a lunge and its return, a knock-back, a close-up, a slide of the row, a lift under the pointer, a reorder and a drag in the Shop, with its lean and its size. It holds for the giver and for every minion it reaches, on both sides. '
      + 'A ribbon, tendril, trail or wisp between two cards keeps an end on each while either moves, and a pop-up over a card stays over it. '
      + 'What belongs to the board stays put, such as the light on the Shop\'s side of the board and Squatimus\'s waves along the row. '
      + 'If a card leaves the board in the middle of an effect, the effect ends where the card last was. An effect the owner wants left in its slot is the exception for a drag (R-FX-PICKED-UP-01). Following never moves, holds or slows a card, and never changes when a hit lands or a number rolls.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, after playing the build with the tribe buff effects', quote: 'i noticed that the new dwarf tribe effect doesnt move with the card. this is a must on all of these effects' },
      { kind: 'code', ref: 'packages/ui/src/cardFollow.ts (CardFollow); packages/ui/src/cardMoves.ts (noteMove); packages/ui/src/cardCarry.ts (carry, span, along); packages/ui/src/felFire/fireMesh.ts (FireBuf.on, along, free)' },
      { kind: 'code', ref: 'packages/ui/src/tribeBuff/tribeFx.ts; packages/ui/src/shopStir/stirFx.ts; packages/ui/src/shopStir/fightFx.ts; packages/ui/src/overflow/overflowFx.ts; packages/ui/src/dawnclawWrap/wrapFx.ts; packages/ui/src/jensenGift/giftFx.ts; packages/ui/src/sylusEcho/echoFx.ts; packages/ui/src/drakkoBeat/beatFx.ts; packages/ui/src/chronosDraw/drawFx.ts' },
    ],
    currentBehaviour:
      'From 2026-12-21 (claude/fx-move-with-card). PARTIAL. It covers the six tribe buffs, the Shop mist and its pop-up in a fight, Overflow, and the earlier effects of Dawnclaw, Jensen & Fi, Sylus, Drakko and Chronos. '
      + 'The tests pin where the helper says a card is (lunge, lean, size, drag, a card that left, no layout read once it has its place), that every picture of the tribe, mist and Overflow effects goes with a moved card, and that Squatimus\'s waves do not. '
      + 'The rest was checked in the real game: the helper against the browser\'s own answer on every frame of a fight (within 3 px) and of a hover, a reorder and a drag in the Shop (within 1 px), and films of a Dwarf giver and target lunging, '
      + 'a target knocked back, a row closing up, both sides, an Overflow payment, the pop-up and a Shop minion dragged as the mist lands. Brakka\'s cut is his attack: it moves his card itself and places its picture by that. '
      + 'Effects authored in the workbench are not covered: they aim at the settled slot (R-BUFFFX-02).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cardFollow.test.ts', 'packages/ui/src/slotFollow.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-FX-COALESCE-01',
    title: 'Every card that appears or goes plays one effect, in the look the owner built for that moment, and a card that forms always ends visible',
    statement:
      'A card that appears from nowhere forms, and a card that is used up burns away, with one effect: a soft lit edge runs over the card itself and uncovers it or takes it, with a glow that builds with it, '
      + 'motes, sparks, dust and a little smoke. Each moment has its own build of it: a card arriving in a hand, a Triple Reward, the plate a minion leaves as it drops, a spell with no target (one aimed at a target goes into its arrow, R-FX-ARROW-DISSOLVE-01), '
      + 'an unused Whisper, what Start of Turn gives, and a Duos pass (out and in). A card in hand is all there 295 ms after it arrives. It is gold for a Gilded card and a Triple Reward, violet for a Whisper, blue otherwise. '
      + 'It never lights a shape before the card is there, never leaves a hard edge where it ends, and stays off the minion that drops out of its plate. Whatever waits for an arrival waits for this length. '
      + 'However it ends (it finishes, the card is touched, sold, played or picked up, the screen closes, the tab is hidden, frames stop), a card that forms is left visible and a card that burns is gone; with reduced motion a card simply appears or goes. '
      + 'What has come off a card (smoke, sparks, dust, motes) stays where it was and always plays to its end, whatever the card does next: picked up, sold, played or dragged away. Only a reset ends it.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, with the list of the eight builds from the page "Card in, card out"', quote: 'very happy with this.' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, asking for the page', quote: 'all of the various ways that a card can either form or deteriorate. I want to see how we can unify this experience where it makes sense, and also focus on cleanliness and performance as well.' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, about a glow that lit the whole shape first', quote: 'this shows as its building and that feels off, can this build with it?' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-31, after picking a minion up right after its drop', quote: 'the smoke from the card drop stops the instant you start dragging it. this should always play in full no matter what comes after. just like the landing smoke and whatnot' },
      { kind: 'code', ref: 'packages/ui/src/cardForm/ (formConfig: the builds; formDraw: the light; formMask: the burn on the card; formFx: playing it); callers: Recruit.tsx, freeFall.ts, moveFx/moveFx.ts (playSpent), OpponentHand.tsx, versus/passLob.ts, versus/useSeatDrag.tsx; useCombatReplay.ts (the result waits formMs)' },
    ],
    currentBehaviour:
      'From 2026-12-30 (PR 3449). PARTIAL. The tests pin the builds, which way each runs, that every end leaves the card visible or the copy gone, which moment plays which build, and that a card picked up or a minion grabbed leaves its light to finish (from 2026-12-31); the picture was checked on film. '
      + 'Before, four effects did this: the coalesce (hand arrivals), the drift coalesce (a drop), the plate dissolve (Whispers, passes) and a light on a spell. Until 2027-01-02 a spell cast on a target burned in its place in the hand, after the cast. '
      + 'Buying, selling, Refresh, summons, deaths, Rise and Rebirth keep their own. A place nobody has a copy of (a drop with no fall, someone leaving a Versus seat) shows the light alone, and a browser that cannot mask past a card\'s own box fades the card instead.',
    example: 'Discover a minion: it is uncovered from its middle outward and readable 295 ms later. An unused Whisper burns from the edges inward in its place in your hand.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cardForm/cardForm.test.ts'], lastVerifiedAt: '2026-12-31' },
  },
  {
    id: 'R-FX-HYDRA-BREATH-01',
    title: 'Hydraskus breathes through his feast: one soft aura under him for the whole run of bites, and nothing of his on the Demons that eat',
    statement:
      'When Hydraskus makes your Demons eat, a soft violet aura opens under him as the first bite starts (over 300 ms) and stays under him for the whole feast, '
      + 'breathing slowly. Before each bite it draws in tight to his rim; as that bite\'s meal shatters it breathes out a soft wave that rolls off across the table '
      + 'with a few motes riding it, then settles back into its slow breathing. His card dips about 2.5% as he draws in and swells about 5% as he breathes out. '
      + 'It lets go within 460 ms of the last bite\'s number going up, whether that is his own only bite, the seventh of a full row, or the last meal of a Shop that ran dry. '
      + 'A Gilded Hydraskus looks the same; two of him are two feasts. The Demons that eat show only Consume\'s own effect: their gain is what they ate, '
      + 'so no buff effect of his (the Demon tribe effect or any other) plays on them, and their numbers go up when Consume lands. '
      + 'When his End of Turn is set off in the middle of the Shop every bite lands at once and he breathes once with them. It cannot happen in a fight: '
      + 'his End of Turn does nothing there. Everything is drawn on the table under the cards and follows his card: the board is never darkened, nothing covers '
      + 'his art or the stat badges, and it has no sound of its own. Other cards and runes that make Demons consume, and the Demon tribe effect for every other giver, are unchanged.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-21, picking Hydraskus\'s effect on the concept page (tab G)', quote: 'G deep breaths' },
      { kind: 'code', ref: 'packages/ui/src/hydraBreath/* (breathTiming, breathPaint, breathFx, eotFeast); packages/ui/src/Recruit.tsx playEndOfTurnAuthoritative (withDeepBreaths, feastEaters in statGain), the shopEaten watcher and the recruitFxSeq buff wave (feastMealOf); packages/sim/src/recruit.ts endOfTurnDemonsConsumeShop (shopEaten[].feast, display only)' },
    ],
    contentIds: ['dm_hydraskus'],
    currentBehaviour:
      'From 2026-12-21 (feat/hydraskus-deep-breaths). PARTIAL. The tests pin the clock (opens 300, draws in to the burst, breathes out to 520, settles by 760, '
      + 'lets go 460 after the last number), the card\'s dip and swell, one feast per Hydraskus over the real compiled End of Turn (alone, a full row, a Shop that runs dry, '
      + 'Gilded, two of him, none without him), that every Demon fed on his beat is named so its gain plays no buff effect of his, and that the meals of a mid-Shop feast '
      + 'name him while no other Consume does, and that the Shop\'s per-action buff wave leaves out exactly those meals (matched by eater and gain, since the capture can name Roomworks as the giver of his own meal). The picture and its timing against the concept were checked on real headless frames, not by a test.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hydraBreath/hydraBreath.test.ts', 'packages/sim/src/hydraskusFeastMark.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-FX-RED-RAKE-01',
    title: 'Damage to your own minions plays Red Rake: one cast from its source, every minion cut on its own beat, one set of sounds',
    statement:
      'When something damages minions on its own side and has no effect of its own for it, it plays Red Rake. The source flares red for 140 ms, then throws a thin red streak '
      + 'to each minion it damages; the streaks are timed to arrive together, nearest first, 18 ms apart. On each minion a red blade slices in across the card on a diagonal '
      + 'for about 125 ms, and as it finishes the hit lands: that minion\'s Health drops on that beat (not before), the card is knocked back along the cut and flushes red, '
      + 'and a burst of soft red light, thin sparks along the cut, a few motes and two faint rings leave it. Everything is gone within about a second. '
      + 'The source is a point: a minion, a rune\'s badge or the pointer, so a rune, a spell or a hero power can play it too. A minion that cuts itself has no streak. '
      + 'One cast has ONE set of sounds however many minions it cuts (a quiet whoosh as the source flares, one slice just before the first hit, one axe thud on it). '
      + 'A source that fires more than once (a Gilded one) is one cast per fire, each on its own beat. Casts play over one another and over other effects, never queued, '
      + 'and a fight is not made longer to fit them beyond the one hit beat. It looks the same on both sides, follows its cards when the row moves, never darkens the board '
      + 'and never covers a stat badge. No minions damaged means nothing plays. A hit a Ward takes is the Ward\'s own break, not a cut. '
      + 'A card that has its own effect for this (Fel Spikes, Gasket, Spinetail) keeps it and never plays Red Rake as well.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, asking for the shared effect on the concept page', quote: 'for like runes and other things that deal damage to your minions' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, same page', quote: 'built to come from a source like a rune or a mouse pointer' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, approving variation D on the concept page', quote: 'Red Rake: Savage' },
      { kind: 'code', ref: 'packages/ui/src/redRake/* (rakeTiming, rakePaint, rakeFx, rakeCasts); packages/ui/src/useCombatReplay.ts rakeBeat (combat); packages/ui/src/Recruit.tsx replayBuffFxEvents (Shop); packages/ui/src/sfx.ts redRake' },
    ],
    contentIds: ['b4_hawg', 'b4_eatah'],
    currentBehaviour:
      'From 2026-12-22 (feat/red-rake-self-damage-fx). PARTIAL. Bound today: Hawg (cuts itself) and Eatah (cuts your Beasts), both in a set that is not live; from 2026-12-23 Rune of Aggressive plays it from its badge (R-RUNE-RED-RAKE-01); no spell '
      + 'or hero power damages your own minions yet. It plays in the Shop and in fights. END OF TURN IS NOT WIRED: a hit that is healed in the same step leaves no End of Turn '
      + 'consequence today, so a source set off at End of Turn shows nothing (as before this change). The tests pin the clock (arrivals 18 ms apart nearest first, the hit 125 ms '
      + 'after the blade arrives, gone within about a second, a self-cut with no streak, nothing for no targets), one set of three sounds per cast and where each is heard, '
      + 'one cast per source per fire over the real fight log (plain, Gilded, a Warded minion left out), that the listed cards have no second hit effect bound, and the Shop\'s '
      + 'grouping of hit records. The picture against the concept, the card\'s knock back and the badge cut-outs were checked on real headless frames, not by a test. '
      + 'The sounds were placed by the concept\'s numbers and were not listened to.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/redRake/redRake.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-SPINETAIL-WHIP-01',
    title: 'Spinetail\'s Shout is his Spin Whip: each fire is one whip, the Health goes at the needle and the +1/+1 comes at the burst',
    statement:
      'Every fire of Spinetail\'s Shout is shown as one Spin Whip, in the Shop, at End or Start of Turn and in a fight, on either side and at every combat speed. '
      + 'He coils, spins twice on the spot, and on the second spin bone needles fly dead straight from his tail into the middle of each of his minions. '
      + 'A minion loses its Health when its own first needle lands, and he loses his as he fires. A minion gets its +1/+1 when its own spines burst, a short hold after its last needle. '
      + 'The loss and the gain are never shown in the same moment, and a number never changes before the picture that carries it. '
      + 'A Shout that fires more than once (Gilded, or fired again by another card) is one whip per fire, each with its own hits and its own gain. '
      + 'Whips overlap what follows and never wait in a line: a fight is no longer than it was without the effect. '
      + 'Every part of the whip moves with its card. Nothing is drawn over a stat badge, the board is not darkened, and nothing but the spines has a hard edge. '
      + 'Spinetail plays this instead of the Beasts\' shared buff effect, the generic self-buff burst and the stock hit burst and damage star; no other card changes.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-22, on the effect concept page: he approved the "Spin Whip" version for Spinetail and picked its sounds by ear. His words were said in the concept session and reached this build as its brief (the timings, the look and the six sound cues), so no quote is given here.' },
      { kind: 'code', ref: 'packages/ui/src/spinWhip/whipTiming.ts (the clock, whipHoldMs, tagWhipBeats); whipDraw.ts and whipNeedle.ts (the picture); whipFx.ts (playWhip); whipMix.ts (the sounds); whipOwed.ts (the numbers held back); whipShop.ts (Shop, End and Start of Turn)' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (lashWhip, lashGains, the hits and gain moments); packages/ui/src/choreo/clock.ts (holdMs); packages/ui/src/choreo/score.ts (no generic self-buff burst on his gain); packages/ui/src/Recruit.tsx (replayBuffFxEvents, statGain); packages/ui/src/tribeBuff/tribeTiming.ts (lookOf)' },
    ],
    currentBehaviour:
      'From 2026-12-22 (feat/spinetail-spin-whip). PARTIAL. The tests pin the whip\'s clock (needles fly straight at the concept\'s speed, hit before burst, farther minions later), the sound cues and their caps, '
      + 'that Spinetail alone leaves the Beasts\' shared effect, how a Shop action\'s records become one whip per fire (once, Gilded, alone), the order of the fight\'s moments on a real fight log (hits, then the two halves of the gain, per fire), '
      + 'that no wait in a fight is longer than before at 1x, 2x and 4x, and that the held numbers step 3/6, 3/5, 4/6 at the needle and the burst and are let go when a fight is skipped. '
      + 'Seen in the real game (headless Chrome, films): the Shop with him alone, in a row of five, in a full row of seven, at the end of the row and Gilded; End of Turn; and a fight on the player\'s side at 1x, 2x and Gilded, with each number changing at its needle and its burst. '
      + 'Not pinned by a test: the picture itself, that it moves with its card, and the wiring inside the fight replay. Not seen on screen: the enemy side, a minion killed by a needle, 4x. Not heard: the sounds. '
      + 'Known gaps: at End or Start of Turn his own +1/+1 shows as the beat commits, not on his burst (only an archived card fires a Shout there today). '
      + 'A needle\'s hit shows no damage star in a fight; the Health badge counts it. A minion that buffs itself when hurt shows its Health drop with that buff, not at its needle.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/spinWhip/spinWhip.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-FX-SHOP-STRIKE-01',
    title: 'Damage your minions take in the Shop looks and sounds as it does in a fight, with a damage number on every hit',
    statement:
      'Whenever an effect damages your own minions outside a fight, in the Shop or at Start or End of Turn, it plays the same effect and sounds as in a fight, whatever set it off: its source destroyed, its Echo triggered, its Rally called. '
      + 'Fel Spikes throws its skewers, Gasket draws in and bursts; a source with no effect of its own plays Red Rake (R-FX-RED-RAKE-01). '
      + 'Every minion hit shows the damage number a fight shows, on each hit. A minion that damages itself or its own side and is healed back (Hawg, Eatah, Spinetail) shows its number too. '
      + 'The order is a fight\'s: the source dies and its skull reads, the volley leaves, the volley lands. A minion\'s Health goes down as it is hit, never before. '
      + 'A minion the hit kills stands until it is hit, and its own Echo comes after its death. '
      + 'What answers the hit (a Ruby, a buff, a summon) comes after the hit. A source that fires more than once is one volley per fire. '
      + 'Fast input shortens the waits and never drops a hit. A NEW EFFECT THAT DAMAGES YOUR MINIONS IN THE SHOP FOLLOWS THIS RULE: it takes Health through the shared hit function, never by itself.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-26, told that a Fel Spikes that dies in the Shop played no spikes and no numbers', quote: 'Yea fix this, we need hit numbers and animations. Make sure to write this into the oracle too for similar effects' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (openShopVolley, landShopStrike); packages/ui/src/shopStrike/* (strikePlan: when, strikeFx: the volley and the number); packages/ui/src/Recruit.tsx (strikePlan, RowFlip, replayBuffFxEvents); packages/ui/src/choreographer/compileTimeline.ts (End of Turn)' },
    ],
    contentIds: ['dm_felspikes', 'dm_gasket'],
    currentBehaviour:
      'From 2026-12-26 (fix/shop-damage-fx). PARTIAL. The tests pin that every Shop hit is recorded with its source, target, amount and volley, that no other line of the Shop engine takes Health from a minion, the times of the plan, and the End of Turn order (skull, volley, hit and death, answer). '
      + 'The picture and the sounds are not pinned by a test. Known gap: Hawg and Eatah have no hit effect at End of Turn.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopStrike.test.ts', 'packages/ui/src/shopStrike/shopStrike.test.ts'], lastVerifiedAt: '2026-12-26' },
  },
  {
    id: 'R-FX-AVENGE-FIST-01',
    title: 'An Avenge going off is the fist, then the frame, starting on the death that fills its tally',
    statement:
      'When a minion\'s Avenge goes off, on either side, the friend\'s light runs low along the table in two twined gold threads into its Avenge medallion. The fist turns gold, swells toward the player and slams down, and its landing lights the frame up both sides; '
      + 'where the two lights meet at the top the whole rim flares outward once. Then the tally empties and the fist is silver again (a Gilded card\'s stays gold). It starts on the death that fills the tally, for every minion whose tally that death fills, whatever the Avenge gives. '
      + 'What the Avenge does keeps its own time and lands over the effect: no beat waits for it and no fight is longer. With no fallen friend to come from, it starts at the fist. An Avenge that goes off twice at once plays once. The trigger sound comes with the slam. '
      + 'It moves with its card and leaves with it, never covers an Attack or Health, and never darkens the board. A card with an Avenge effect of its own keeps that instead.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-27, choosing concept M ("Fist, then Frame") on the Avenge medallion concept page', quote: 'Option M for the Avenge medallion looks perfect.' },
      { kind: 'fix-pr', ref: 'kcodea/ascent#3371' },
      { kind: 'code', ref: 'packages/ui/src/avengeFist/* (avengePlan: who and when, avengeDraw: the picture, fistMesh, avengeFx, tallyHold); packages/ui/src/useCombatReplay.ts (avengePlan); packages/ui/src/AvengeTally.tsx; packages/ui/src/choreo/stockTriggerFx.ts' },
    ],
    currentBehaviour:
      'From 2026-12-27 (feat/avenge-fist-frame-fx). PARTIAL. The tests pin that every Avenge card goes off on each death that fills its tally on both sides, the counting after a rebirth or a summon, one play for several deaths, the order of the fist, the landing and the frame, and the tally waiting for the flare. '
      + 'The picture on screen, the sound and the length of a fight are not pinned by a test. A minion\'s Avenge goes off only in a fight; the Shop\'s Avenges are heroes\' and Ancients\', which have no medallion and keep their own effects. No card has an Avenge effect of its own yet.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/avengeFist/avengeFist.test.ts', 'packages/ui/src/choreo/stockTriggerFx.test.ts'], lastVerifiedAt: '2026-12-27' },
  },
  {
    id: 'R-FX-BOARD-LOOKS-01',
    title: 'The board buttons, Gold, the clock and the pointer play the effects the owner picked, light and gone in about a second',
    statement:
      'Upgrade the Shop: a clear bubble swells round the button while its arrow grows and glows, then it bursts into sparks. Refresh: the button gives while a soft bar of light sweeps across it, and glowing motes fly off its far end. It bends nothing behind it. End Turn: light opens in the gem and one breath leaves its rim. '
      + 'Freeze: a thin fast ring and cold mist cross the whole board and past its edges. Thaw: shards and mist leave each card. The last seconds: fire runs round the clock and closes on it. Gold fuse: a ring closes and pinches out. '
      + 'Gold gained: coins ride a gold mist off the minion that brought it. A sale, every one made by hand: the card turns to light and is gone, and its coins fly well past it. Smart Refresh: threads in the Refresh button\'s own colour run into each changed card. '
      + 'The table and the pointer give a soft puff and a small flash. None of them darkens the board, covers a card\'s Attack or Health, blocks a press or leaves anything behind. A button or card that moves for its effect is back exactly where it was. '
      + 'What plays on a card goes where the card goes.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, Upgrade the Shop', quote: 'lets have the up arrow grow and glow with the bubble before bursting' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, Freeze the Shop', quote: 'this effect needs to be cast across the entire gameboard and beyond' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, playing Refresh in the test build', quote: 'just just have one smooth ripple instead of many. it also shouldnt ripple the UI effect like the cost of refreshing, etc' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat (the clear ripple on the no-target cast and on Refresh)', quote: 'i dont like its warping ripple effect. same with the shop refresh animation' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, picking from the Refresh ideas (A: light round the rim, C: glow and dust)', quote: 'lets combine a and C for shop refresh' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, after playing that one (its trail was "blinky")', quote: 'lets make B, light wash at 145% speed the new refresh animation. lets have the motes that burst out last a bit longer and travel a bit more' },
      { kind: 'fix-pr', ref: 'kcodea/ascent#3389' },
      { kind: 'code', ref: 'packages/ui/src/moveFx/* (looks: what each one is; moves: the picture; moveFx: the player); packages/ui/src/fx/playDef.ts (playBoardLook)' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-g478zb). PARTIAL. The tests pin the list, the lengths, that whatever moves returns to rest, the order of the sale and of the Upgrade, when Smart Refresh swaps the cards, and that the buttons play these. Refresh changed on 2026-12-29 (before, one clear ripple); its motes leave as the bar of light gets to the end, at 145% speed. '
      + 'The picture on screen and the speed are not pinned by a test. A browser that cannot bend what is behind an element, a phone and reduced motion get the effects without the clear ripples. A watched sale shows the coins without the card.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/looks.test.ts', 'packages/ui/src/helpfulRefreshFx.test.tsx', 'packages/ui/src/refreshCooldown.test.tsx'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-POWER-LOOKS-01',
    title: 'The hero power and the Equipment slot play the effects the owner picked, and a used up Equipment stays in its slot',
    statement:
      'A hero power used: its emblem lights and gold mist rolls off all round. It lands on a minion: a gold ribbon leaves the button that was armed and runs into that minion, on its front, wherever its card goes. '
      + 'An Equipment gained or used: heat runs round the rim first, and the click comes where it meets, with embers. The sound of gaining one is on the click. '
      + 'Used up: the slot glows hot, cools and lets go of a few embers while its picture greys. The picture never leaves the slot, and a soft gold light runs over it the first time the player can see it with a charge again. '
      + 'An Amplified use: the outline of the slot lifts off twice. Light round the slot has the slot\'s own square shape. An Equipment with an effect of its own sends that one alone to its target.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'code', ref: 'packages/ui/src/moveFx/powerLooks.ts, powerMoves.ts, powerPlays.ts; packages/ui/src/StatusBar.tsx; packages/ui/src/Recruit.tsx' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-sl0uk7). PARTIAL. The tests pin the lengths, that whatever moves returns to rest, the order of heat and click, the slot\'s shape, where a ribbon starts and ends, and when the returning light plays. '
      + 'The picture on screen is not pinned by a test. The Auctioneer\'s Pulse keeps its own effect on its target. The gold mist also marks a ping and a hero locking in as a lobby opens.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/powerLooks.test.tsx', 'packages/ui/src/equipRail.test.tsx', 'packages/ui/src/useAmplifiedSlotFx.test.tsx'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-SPELL-LOOKS-01',
    title: 'Spells and Rubies play the effects the owner picked: they leave the caster, land in front of the minion, and numbers rise as they land',
    statement:
      'A minion\'s spell opens an arcane ring round it; an ordinary spell lands as a small flash, sparks and a soft glow on the minion it was aimed at, and bends nothing behind it. A spell with no target and no effect of its own: its card burns away where it was let go (R-FX-COALESCE-01), and bends nothing behind it; a repeat of the cast plays a light alone. A cast that is refused, or still waits for a choice, shows nothing; a spell or Ruby that bounces runs as a thread of light from the minion it left to the one it reaches. '
      + 'The Great Pot sends ribbons in its brew\'s colours to each minion it buffs, and Runebind sends a thread that closes as a shell round its minion. Lasso throws a rope that settles round the Shop card, snaps tight, and the card dissolves in a flash without being pulled: it leaves the Shop when it is gone, never before. A Lasso cast from hand is thrown from the next open hand slot, wherever the card was let go; any other Lasso from the thing that cast it. '
      + 'Bloodbinder\'s Bleed is a ruby lance to each marked enemy, Paymaster Pimm throws coins, and an Ale fizzes on the Dwarf that made it. '
      + 'What crosses the board starts at its caster (where the spell was let go, for any other spell from hand) and ends on its target, and follows both while they move. What lands on a minion is drawn in front of it and gives it a small knock in the direction it came from; rings stay behind, so Attack and Health are always readable. '
      + 'A minion\'s new Attack and Health show when the effect reaches it. When a card leaves the board while an effect plays on it, the effect fades out.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (the lasso beam)', quote: 'Make sure that the beam hits the target before the card is stolen from shop and granted to hand.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat', quote: 'the spell cast effect needs to be 50% of its current size. the one on spells like refreshing texts and gold pouch' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat (the clear ripple on the no-target cast and on Refresh)', quote: 'i dont like its warping ripple effect. same with the shop refresh animation' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, picking from the cast ideas (D: the card turns to light); his own settings after it: size 145%, speed 130%', quote: 'i like D for spell cast but lets make it smaller' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, on aimed spells (C: Spark puff; his screenshot: size 155%, strength 70%, speed 130%)', quote: 'lets make C the new target spell effect instead of the bubble effect i dont currently like' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat (Lasso)', quote: 'lasso when casted with the mouse should always be casted from the next open hand slot. lets remove the card  pull movement from the effect and intead have it disolve in a flash' },
      { kind: 'code', ref: 'packages/ui/src/handSlot.ts (the open slot); packages/ui/src/moveFx/spellLooks.ts and spellMoves.ts (the effects, SPELL_HIT, LASSO_HIT); packages/ui/src/moveFx/moveFx.ts (the player); packages/ui/src/fx/playDef.ts and spellCastFx.ts (origin); packages/ui/src/lassoHolds.ts (LASSO_CONTACT_MS)' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-psoru7). PARTIAL. The tests pin the list of effects against the approved one, their lengths, what is drawn in front, that the numbers and the Lasso wait for the landing, and that the stolen card stands still and is held until it has dissolved (2026-12-29; before, the rope pulled it from 2026-12-28). '
      + 'The picture on screen and the speed are not pinned by a test. The card burning away (`holdSpent`, `playSpent`) is from 2026-12-30, as the owner built it; for a day before it shrank and turned to light, which a repeat or a watched cast still shows (`spell-light`). A spell that buffs the whole Shop keeps its own mist and plays no ring.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/spellLooks.test.ts', 'packages/ui/src/moveFx/spentSpell.test.ts', 'packages/ui/src/refusedCast.test.ts', 'packages/ui/src/handSlot.test.ts', 'packages/ui/src/lassoHolds.test.ts', 'packages/ui/src/lassoCascade.test.tsx'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-RUNE-LOOKS-01',
    title: 'Runes, quests and Ancients play the effects the owner picked, each in the colour of what it comes from',
    statement:
      'A rune\'s effect is in the general colour of that rune: light runs round its node as it goes off, an Epic rune draws a seal round itself, its buff flies to the minion and lights it as it lands, its cast sends a bead of light, and it is drawn into its slot when bought. '
      + 'The chains on a rune slot shake and burst off. A quest\'s rim is drawn in light as it completes, and the quest glows each time its reward goes off after that. '
      + 'An Ancient\'s effects are in that Ancient\'s colour: it steps out of its own light on the offer, and lands on the hero power. Each Ancient\'s tendril keeps its own shape and is a little different every time, but always ends on the front of the minion it is for. '
      + 'The Discover has no effect of its own: its cards only fade in, one after the other. '
      + 'What reaches a minion is drawn in front of it, and its number changes as the light lands. What plays on a dialog is drawn over the dialog. Nothing darkens the board, and all of it is gone in about a second and a half.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, after the effects shipped to main: the Discover\'s blue outline comes out, confirmed on a picture of it', quote: 'the discover effect needs to be removed. we dont need it. / yes, remove that effect entirely' },
      { kind: 'code', ref: 'packages/ui/src/moveFx/runeLooks.ts (what each one is), runeMoves.ts (the seal, the tendrils), runeColour.ts (the colours); packages/ui/src/questNodeFx.ts; packages/ui/src/buffFxRender.ts (playRuneBuffTrail, playRuneBuffUnit)' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-0sdrqc). PARTIAL. The tests pin the lengths, that whatever moves returns to rest, when each lands, that what flies is drawn in front, the one that plays over a dialog, that the Discover plays none, one colour for each Ancient, how a rune\'s colour is read from its picture, that a tendril varies but never misses, and when a quest\'s two effects play. '
      + 'The picture on screen is not pinned by a test. A rune is gold until its picture has loaded, and an enemy rune has no node on screen, so its buff only lights the minion.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/runeLooks.test.ts', 'packages/ui/src/ancientTendrilDefs.test.ts', 'packages/ui/src/fx/runeBuffLabel.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-GEAR-LOOKS-01',
    title: 'Each Equipment plays the effect the owner picked, from its button to exactly the minions it changes',
    statement:
      'An Equipment used on a minion sends its effect from the Equipment button to that minion. One that needs no aim sends it to every minion it changes and to no other: Blast Pump to your whole board, Dual Rubetta\'s to your left-most and right-most Kobold, Stellar Lens to the Shop\'s minions. '
      + 'One that gives something else plays on its own button. Prismatic Pick plays over the Choose One window it opens. What lands on a minion is drawn in front of it, and the minion moves a little. '
      + 'A number that waits for the effect moves when the effect arrives, and a minion the Equipment destroys stands until it is hit. If it is gone sooner, the effect finishes where it stood.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Owner, 2026-09-12, where an Equipment effect starts', quote: 'equipment can always be a starting point of an effect' },
      { kind: 'code', ref: 'packages/ui/src/moveFx/gearLooks.ts (what each one is); gearFx.ts (where it goes); packages/ui/src/fx/playDef.ts (playBoardLook); packages/ui/src/Recruit.tsx' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-nlp3dq). PARTIAL. The tests pin the list, the lengths, that whatever moves returns to rest, drawing in front, who each untargeted one reaches and the two arrival times. The picture on screen is not pinned by a test. '
      + 'Bloodpot, Titan Hammer, Blast Pump, Dual Rubetta\'s and Stellar Lens still change the numbers at once, before the effect arrives.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/gearLooks.test.ts', 'packages/ui/src/spiritbinderBeamGuard.test.ts', 'packages/ui/src/equipBeamCascade.test.tsx'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-HAND-LOOKS-01',
    title: 'The hand, rank and hero effects are the ones the owner picked, and the two that show a state last exactly as long as it does',
    statement:
      'A card in hand that got stronger: light runs once round its edge and is absorbed. A Duos pass: a clear ring opens where it leaves and one closes where it lands. '
      + 'A player knocked out: the gold outline leaves the portrait and drifts off. Rank up: light builds behind the old medal, then it bursts and the new one is there, all in the colour of the rank reached. '
      + 'Rank down: the medal tilts, settles lower and a faint ripple passes. The Auctioneer\'s power: a band of light crosses the minion and its outline lights up. '
      + 'An Enchanted offer (Lucky Seat) wears red hearts with a gold outline and a red glow, in a soft red ring, and a card on loan lies under smoke, for as long as that state holds and no longer. '
      + 'Those two sit in front of the card and go wherever it goes, also in the player\'s hand while it is dragged; a heart that has slipped off stays exactly where it was left, and the moving card never drags it along. They never fade, restart or jump while the state holds, and nothing of them shows through a full screen.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, on the hearts of Lucky Seat (Ayse)', quote: "ayse's effect has issues as the trailing hearts slightly drag with movement, but they should be left in their place. also the colors are off, it should be a red heart with gold outline and a red glow" },
      { kind: 'code', ref: 'packages/ui/src/moveFx/handLooks.ts, handMoves.ts, moveMesh.ts (the heart), faces.ts (a medal between the light behind it and in front), moveFx.ts (Look.lasts, Trail, the lift during a drag); packages/ui/src/rank/rankTimeline.ts; packages/ui/src/useCiaEnchantedFx.ts; packages/ui/src/useOnLoanFx.ts' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-4k12qm). PARTIAL. The tests pin what each one is made of, the lengths, that whatever moves returns to rest, that a lasting effect is built only of moves that repeat without a seam, the colour of each rank, that the medal changes on the burst, and that a heart left by a moving card does not move (until 2026-12-28 it followed the card by 30% of its way). '
      + 'The picture on screen, the drag and the speed are not pinned by a test. Under reduced motion nothing moves for them. A phone gets them without the clear ripples. At most one card on loan smokes at a time.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/handLooks.test.ts', 'packages/ui/src/rank/rankTimeline.test.ts', 'packages/ui/src/enchantedUnderOverlays.test.ts', 'packages/ui/src/onLoanMark.test.tsx'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-COMBAT-LOOKS-01',
    title: 'What a minion does, gains, loses and gives plays the effect the owner picked, in front of the minion',
    statement:
      'A Shout and every other trigger play ON the minion\'s medallion, wherever the card is at that moment. Pummel, a Watcher, Echohorn and Edward each have their own effect on the card. '
      + 'A keyword gained and a Rebirth are in the color of the minion\'s tribe, and so is the ribbon a minion\'s buff rides on. A keyword lost shows on the minion that loses it, in the middle of a swing too. '
      + 'Flurry given is white and Critical Strike given is a red cut; Gorun\'s Blade Mastery is a red blade thrown from the hero power. A minion that is Immune while attacking wears a clear dome until it is home again. '
      + 'A Starform forms out of gathered light, and one that is pulled in shrinks to a bead that flies to its minion. '
      + 'What reaches a minion is drawn in front of it, and the number or the keyword it brings shows as it lands. A minion that moves for its effect is back exactly where it was, nothing darkens the board, and all of it is gone in about a second.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the fourth and last round on the effects page, with every effect approved', quote: 'ok they are all done' },
      { kind: 'code', ref: 'packages/ui/src/moveFx/combatLooks.ts (what each one is), combatMoves.ts (the pictures); packages/ui/src/fx/playDef.ts; packages/ui/src/choreo/channels/keywordFired.ts; packages/ui/src/choreo/channels/immuneShield.ts; packages/ui/src/buffFxRender.ts' },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-fmk3j7). PARTIAL. The tests pin the list, the lengths, that whatever moves returns to rest, when each one lands, that what flies is drawn in front, the tribe colors, and which keywords show inside another moment. '
      + 'The picture on screen is not pinned by a test. Most tribes\' buffs have an effect of their own, so the ribbon is seen for Kobolds, Celestials and a giver that is not in the row. A minion with no tribe is in sand.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/combatLooks.test.ts', 'packages/ui/src/choreo/keywordFired.test.ts', 'packages/ui/src/choreo/immuneShield.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-FX-SPELL-REFUSED-01',
    title: 'A spell that is refused plays no cast effect',
    statement:
      'When the game refuses a cast because the spell could do nothing (Mend at 5 Armor or more, a buff with no minion to land on) or its target is not allowed, nothing was cast: no cast effect plays, aimed or not, no Gold is spent, and the card returns to the hand. Only the refusal sound plays.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat', quote: 'the non target spell cast effect triggers even if a spell cast is denied. for example, casting Mend when over 5 armor denies it from being cast. the spell cast effect shouldnt occur then' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx applyDrop (`cast`: the run is unchanged after a refused play); packages/sim/src/spellFizzle.ts (which casts are refused)' },
    ],
    currentBehaviour:
      'From 2026-12-29 (claude/project-thread-psoru7): a hand cast is presented only when the play changed the run. Before, every drop above the spell line was presented. The test pins that a refused Mend leaves the run untouched and that each hand cast in Recruit.tsx asks first; the drag itself was checked by hand in the real game.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/refusedCast.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-RALLY-MEDALLION-01',
    title: 'Every Rally lights the medallion of the minion that rallies, beside any effect of its own',
    statement:
      'Each time a minion\'s Rally goes off, in a fight or in the Shop, the medallion effect plays on that minion, once for each Rally. '
      + 'A Rally with an effect of its own (Chorus Drake\'s notes, Gasket, Echohorn) plays it as well, never instead. '
      + 'A minion that was given Rally lights up like one that is printed with it. The medallion is always the rallying minion\'s, not that of the ally whose effect it sets off.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29', quote: 'i dont see the rally medallion going off on chorus drake. that effect should go off for all rally units, even if they have a bespoke effect unique to them' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (firePulse); packages/ui/src/choreo/stockTriggerFx.ts (isRallyMedallion, lightsShopRally); packages/ui/src/choreo/score.ts (the rallyFx cue); packages/ui/src/Recruit.tsx (the End of Turn beat)' },
    ],
    contentIds: ['d2_chorus', 'dm_gasket', 'b2_echohorn', 'deathsayer', 'b2_sunmane'],
    currentBehaviour:
      'From 2026-12-29 (claude/project-thread-fmk3j7). PARTIAL. Before, a card with its own Rally effect showed that instead, a given Rally showed nothing, and Deathsayer lit the ally. '
      + 'The tests pin that the pulse in a fight plays the medallion without asking what the card has bound, and which Shop beats light it. The picture on screen was checked in a real fight and is not pinned.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreo/stockTriggerFx.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-PICKED-UP-01',
    title: 'An effect the owner wants in place stays in the slot when its card is picked up or sold',
    statement:
      'Some short effects on a card belong to the spot where they went off. When the player picks that card up, to sell it or to move it, such an effect plays to its end where the card was and never travels with the pointer. '
      + 'Until then it goes with its card like every other (R-FX-CARD-FOLLOW-01), so it still lies on a card the board itself is sliding. Paymaster Pimm\'s coins are the first of them, wherever they are used. The owner names each one. '
      + 'Everything a minion just played from the hand shows on itself (its landing dust, its Shout\'s burst), and everything that leaves it for another minion (a buff\'s trail, a beam, the horn, fel fire), is one of them too: picked up, even before it landed, it leaves them on the spot where it came down.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, playing the build with the new effects', quote: "for paymaster pim's effect, the effect follows the card, can we have it play in place instead? so if i go to sell the unit right away, it doesnt drag along with him?" },
      { kind: 'code', ref: 'packages/ui/src/moveFx/look.ts (Look.put), moveFx.ts (the player lets go of a picked up card), spellLooks.ts (coin-shout)' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-30 (project chat)', quote: 'is it possible to have the effect that lands play on the spot it landed? even if the sell window happened earlier than the landing?' },
      { kind: 'code', ref: 'packages/ui/src/landingSpot.ts, noted by freeFall.ts and read by cardFollow.ts, moveFx.ts, Recruit.tsx (restingCenterOf), fx/combatAnchors.ts, fx/unitFrameReads.ts, fx/riseGivenLaunch.ts, fx/wardGivenLaunch.ts, captainHorn, thaneClang, felFire and shopStrike' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-30 (project chat)', quote: 'and did we add all of the logic that would trigger the l anding effect in place if grabbed early?' },
      { kind: 'owner-chat', ref: 'Mike, 2026-12-30, his picks on the landing spot switches page', quote: "Landing dust: stay, Shout burst: stay, Shout going off again: stay, Pimm's coins: stay, Buff trails to friends: stay, Warhorn wave: stay, Hitting your whole row: stay, Beam giving a keyword: stay, Buffs sent up to the Shop: stay, A look it keeps, like Ward: follow" },
    ],
    currentBehaviour:
      'From 2026-12-28 (claude/project-thread-df54kc). Only `coin-shout` has it always: Paymaster Pimm\'s Shout, and the Golden Ruby, which plays the same coins. The light on the card itself ends as the card is picked up. '
      + 'Since 2026-12-30 a minion played from the hand leaves its effects on its spot until 1.5 s after its on-play moment, whether they play on it or start from it, also when they begin before it has landed (until then the horn, a beam or a trail could start where it was let go). A look it wears for good still goes with it. Every other effect on a card still goes along with a drag.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/moveFx/putLooks.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-FX-CHOICE-CAST-01',
    title: 'A Choose One spell shows its cast when the choice casts it: on the picked option, or on the minion it is aimed at',
    statement:
      'Dropping a Choose One spell shows no cast effect, because it can still be cancelled. If the picked option needs no target, that option\'s card shrinks, turns to light and drifts off, and ends as small as any other spell card with no target; the other option just closes. '
      + 'If it needs a target, the option closes and the effect of an aimed spell plays on the minion as it is picked. A pick that is refused and a cancel show nothing. The minions it buffs still show their own buff effect. A spell with a cast effect of its own keeps that.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat (asking for it on Apples)', quote: 'what would happen if we did this new non-target effect with a choose one spell like them apples?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, project chat (and for the aimed ones), then, told how both would play: "lets try those options"', quote: 'and then used the general target spell effect with aiming spells like crest of th eclimb?' },
      { kind: 'code', ref: 'packages/ui/src/choiceCast.ts (when it is cast); packages/ui/src/Recruit.tsx (the pick and the aim); packages/ui/src/moveFx/moveFx.ts (holdChosen); packages/ui/src/versus/spectate.ts' },
    ],
    currentBehaviour:
      'From 2026-12-29 (claude/project-thread-8zlpj3); before, these spells had no cast effect. PARTIAL. The tests pin when the cast happens, and that nothing plays on the drop or a refused pick. The picture on screen is not pinned by a test. A spectator sees the light without the option\'s card. An option that buffs the whole Shop turns to light and the Shop\'s mist leaves from it; for a spectator only the mist plays.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choiceCast.test.ts', 'packages/ui/src/refusedCast.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-SALE-GIVER-01',
    title: 'A minion that buffs others is shown as the giver, and one that buffs its allies and itself plays only its tribe effect',
    statement:
      'When a sale makes a minion on your board buff other minions, each of them is shown receiving it from that minion, with its own buff effect. '
      + 'So is every buff a minion gives because a Shout went off, at End of Turn too: it belongs to that minion, not to the one whose Shout it was. '
      + 'The effect for a minion that buffs itself plays only on a minion that raised its own stats. '
      + 'A minion that buffs its allies and itself at once plays its tribe effect for all of it, with no self-buff effect of its own on top, in the Shop, at End of Turn and in a fight. '
      + 'Where that effect shows nothing on the giver (Dragons and Undead), the giver is lit like the minions it buffs, and its number goes up with that light. '
      + 'With no ally to give to, it does play the self-buff effect. A minion with a self-buff effect of its own keeps it, and Kobolds and Celestials, whose ribbon shows nothing on the giver, keep the shared one.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code project thread, 2026-12-29', quote: 'it seems like the buff itself effect is going off when selling a unit with sailsey with other dwarves on the board' },
      { kind: 'owner-chat', ref: 'Claude Code project thread, 2026-12-29', quote: 'it shoudl be the tribe buff animation, the shine one' },
      { kind: 'owner-chat', ref: 'Project chat, 2026-12-29, asked about the other minions that buff their tribe and themselves', quote: 'Yes to removing self buff from others like salesy' },
      { kind: 'code', ref: 'packages/ui/src/tribeBuff/tribeGift.ts sharesTribeGift, sharesTribeCast, tribeGiftBeats; packages/ui/src/choreo/score.ts' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (the minionSold watchers run inside captureBuffFx; fireBattlecryTriggered opens a trigger for each watcher); packages/ui/src/Recruit.tsx (the self-buff cue skips every recorded target)' },
    ],
    contentIds: ['s6_dw3_salezarsails', 'dw3_hankpepe'],
    currentBehaviour: 'Conforms since 2026-12-29. Before, sale watchers left no record of what they gave, so every Dwarf Sailsey or Hank Pepe raised played the self-buff effect. Since 2026-12-30 every minion like her does the same, in every phase. That Kobolds and Celestials keep the rings was the build\'s reading, reported to the owner.',
    example: 'You Sell a minion with Sailsey and three other Dwarves on the board. The Dwarf shine runs from Sailsey to the three, and none of the four plays the self-buff effect.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/saleGiverFx.test.ts', 'packages/ui/src/tribeBuff/saleShine.test.ts', 'packages/ui/src/choreo/score.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-FX-SOLD-PLAYS-ON-01',
    title: 'What a minion set off plays to its end after the minion is sold',
    statement:
      'Selling a minion never cuts off what it has set off. Effects already playing finish, and the parts still to come (a later wave, its Shout going off again, a beam that has not left yet, an Equipment\'s spark) play when they would have, from the spot where the minion stood. '
      + 'It holds for buying, playing and selling a minion within one second too. A look the minion wears, like its Ward, leaves with it (R-FX-WARD-HELD-01).',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, 2026-12-30 (project thread)', quote: 'what is the logic once the minion is sold? does everythign stop immediately? i think we\'d want everythign to continue playing out' },
      { kind: 'code', ref: 'packages/ui/src/landingSpot.ts (noteSoldSpot, giverRect, leftAt); packages/ui/src/fx/actionPressure.ts (saleLeavesPlaying); packages/ui/src/Recruit.tsx (the cues\' cleanups, the second Shout)' },
    ],
    currentBehaviour:
      'From 2026-12-30 (PR 3440). Before, a sold minion\'s second Shout never showed, and in a quick buy, play, sell the sale dropped every part still to come. The spot is kept for 8 s. The sale of a minion played just before is let through the tidying of rapid input (R-PERF-APM-01) up to four actions a second; '
      + 'faster than that, or on any other quick action, the parts not yet started are still dropped. An effect that came from somewhere else and was riding on a sold card fades out with the card.',
    example: 'Play Broodfire next to Drakko and sell it at once: Drakko\'s ring and the second Shout burst still play over the empty slot.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/soldPlaysOn.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-OONA-BANANA-01',
    title: 'King Oona lobs her painted banana end over end high over the row, and it bursts on the Beast as the stats go up',
    statement:
      'Each time King Oona buffs a Beast, her own painted banana leaves the mouth of her cannon, climbs high over the row while it tumbles end over '
      + 'end, and bursts on that Beast. The Beast\'s stats go up as it lands. It never rolls flat. The splat spreads on the table behind the cards, '
      + 'and what lands on the Beast itself clears at once, so its picture and its Attack and Health stay readable. It lands where the Beast comes to '
      + 'rest, and from then on moves with that Beast. Two Oonas throw one after the other, and every banana is its own throw and its own splat. '
      + 'It looks the same on both sides of the board. Her three sounds, their volume and their timing do not change.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-30', quote: 'I want the entire essence fully in tact and keep the current sound effects. I just want you to clean up the animation and modernize it to our current bar' },
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-30, on the High Lob concept', quote: 'make the high lob look more like it\'s turning over itself instead of rolling flat , does that make sense' },
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-30, on the clip of High Lob with two Oonas and three summons', quote: 'this is great, merge this' },
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-30, the next message, correcting that one', quote: 'build this**' },
      { kind: 'code', ref: 'packages/ui/src/oonaLob/lobDraw.ts; packages/ui/src/oonaLob/lobFx.ts; packages/ui/src/fx/playDef.ts (playBanana)' },
    ],
    contentIds: ['b2_oona'],
    currentBehaviour: 'From 2026-12-30. The banana lands 700 ms after it is thrown and a second Oona throws 90 ms after the first, both as before. The older flat banana plays only where the new pictures could not be loaded. On the concept page Oona also leaned in just before the shot; in the game the shot starts the moment, so only the kick after it plays.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/oonaLob/lob.test.ts', 'packages/ui/src/choreo/oonaBanana.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-FX-EQUIP-COPY-01',
    title: 'Every Equip minion you play plays the equip effect, even when you already hold its Equipment',
    statement:
      'Whenever a minion lands on your board in the Shop and its Equip fires, the equip effect and sound play once, on that minion and on the Equipment slot. '
      + 'It does not matter whether you already hold that Equipment, or whether either copy is Gilded. The Start of Turn re-equip still plays once per Equipment, not once per copy. '
      + 'A rune that hands you an Equipment you already hold adds nothing and plays nothing. The sweep of light over the slot\'s picture still plays only when the picture changes.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, Ascent project chat, 2026-12-30', quote: 'i noticed that if you have an euqipment equippied, playing a second of the sameequip minion doesnt trigger the equipment effect [...] it should' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-15 (each copy is a charge, so a copy is never nothing)', quote: 'playing more equipment minions of equipment already equipped adds a charge to it.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireEquip; packages/sim/src/reducer.ts runeEquip; packages/ui/src/Recruit.tsx (the equip cue effect)' },
    ],
    currentBehaviour: 'Conforms since 2026-12-30. It replaces the owner ruling of 2026-08-28 that a duplicate is silent, made when a duplicate added no charge. The tests pin the cue the screen plays from, not the picture.',
    contentIds: ['e3_frank'],
    example: 'You hold a Bloodpot from one Alchemist Frank and play a second: Frank and the slot flare and clang as they did for the first, and the Bloodpot goes to 2 charges.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/equipment.test.ts', 'packages/sim/src/swapEquips.test.ts', 'packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-FX-FLASHOVER-FUSE-03',
    title: 'Flashover\'s fuse burns in the same fight it evolves in, and on Flashover itself',
    statement:
      'In combat, Flashover\'s fuse burns for every Dragon it gives Attack to from the moment it is Flashover, whether it started the fight that way or evolved '
      + 'during it, on both sides. When Flashover itself gains Health its own fuse lights with the others, with no spark, and its Attack goes up at the ignite. '
      + 'It is the same fuse, sounds and timing either way.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-12-31', quote: 'flashover\'s animation doesnt work in combat?' },
      { kind: 'code', ref: 'packages/ui/src/flashoverFuse/fuseShare.ts (fuseGiversOf, isOwnFuse); packages/ui/src/choreo/channels/buffCast.ts; packages/ui/src/choreo/channels/buffSelf.ts; packages/ui/src/useCombatReplay.ts (fuseGivers)' },
    ],
    contentIds: ['d2_flashover', 'd2_flashover_lit'],
    currentBehaviour:
      'From 2026-12-31. Before, the replay knew each minion only by the card it started the fight with, so a Smolder that evolved '
      + 'mid-fight never lit a fuse, and Flashover\'s own gain was sorted as a self-buff and drew nothing. Other effects looked up by card still read the starting card.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/flashoverFuse/fuse.test.ts'], lastVerifiedAt: '2026-12-31' },
  },
  {
    id: 'R-FX-WARD-HELD-01',
    title: 'A Ward goes with its minion into the hand, there is only ever one, and it melts into light on the sale',
    statement:
      'A Ward that is still forming follows its minion wherever it goes, also when it is picked up, and finishes on it there. The held card never shows a finished Ward '
      + 'while another is still forming. When the minion is sold, its Ward turns to light and fades where it was let go, and light already in the air plays to its end. '
      + 'Nothing is left on the table.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2026-12-31, Ward project thread', quote: 'one thing i noticed was the ward deploy animation looks weird when buying and selling quickly' },
      { kind: 'owner-chat', ref: 'Michael, 2027-01-01, Ward project thread (his build)', quote: 'When you sell it: Melts into light' },
      { kind: 'code', ref: 'packages/ui/src/fx/primitives/wardSnap.ts (ride, lift, letGo); packages/ui/src/fx/wardGivenLaunch.ts (meltSoldWard); packages/ui/src/Card.tsx (copyOf)' },
    ],
    contentIds: ['dw_orin'],
    currentBehaviour: 'Conforms from 2027-01-01. Before, the held copy wore a finished Ward at once while the forming one went on building over the empty spot, and stopped in one frame on the sale. The tests pin the sale, the melt and the held copy\x27s wiring; the following was checked on film.',
    example: 'Play Oathshield Orin, grab him at once and sell him: the light follows him into your hand, the glass closes around him, and it melts as he is sold.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/wardSnap.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: 'R-TANKERCHIEF-FORGE-01',
    title: 'When Tankerchief raises himself, he heats up, swells and bursts into forge sparks, and his stats go up on the burst; no other minion reacts',
    statement:
      'Each time Tankerchief gives himself Attack and Health because another Dwarf gained Attack, he glows gold and swells, then lets go in one burst of forge '
      + 'sparks, and his numbers go up on the burst. Only he plays it: no other minion moves, lights up or is joined to him by a line, and the sparks and light that leave '
      + 'him lie on the table, under the cards. Whatever raised the other Dwarf keeps its own effect. One Dwarf or six at once is one burst of the same size, and '
      + 'quick triggers in a row share bursts. He never bursts before the gain that set it off lands. It is the same in the Shop, at End of Turn and in combat, on '
      + 'both sides, Gilded or not. Something else that raises him in the same moment keeps its own effect.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-31, on the first ideas', quote: 'id rather it be something he does, but it needs to be way simpler than the other ideas' },
      { kind: 'owner-chat', ref: 'Project thread, 2027-01-02, on the concept page', quote: 'Fresh from the forge isn\'t bad but don\'t have other minions react from it, only tsnkerxhief' },
      { kind: 'owner-chat', ref: 'Project thread, 2027-01-02, after that change', quote: 'Build it' },
      { kind: 'fix-pr', ref: 'PR #3460' },
      { kind: 'code', ref: 'packages/ui/src/tankerForge/ (forgeTiming.ts, forgeFx.ts, forgeWho.ts); packages/ui/src/moveFx/forgeLook.ts; packages/ui/src/useCombatReplay.ts (forgeRef); packages/ui/src/Recruit.tsx (ownGain); packages/sim/src/recruit.ts (ownLedger)' },
    ],
    contentIds: ['dw3_tankerchief', 's6_dw3_tankerchief'],
    currentBehaviour:
      'From 2027-01-02. He bursts 280 ms after he starts to glow and all of it is gone by 840 ms, at 1x. Before, he played the stock self-buff rings (in a fight, the blue and gold '
      + 'watcher rings), and at End of Turn the Dwarf effect ran to him from the minion that had raised the other Dwarf. Not drawn on a Skip. With reduced motion he does '
      + 'not swell. Kneel, who works the same way, keeps the stock effect: the owner asked for Tankerchief only.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/tankerForge/forge.test.ts', 'packages/ui/src/choreographer/consequencePresenters.test.ts', 'packages/ui/src/choreo/channels/watcherPulse.test.ts', 'packages/ui/src/choreo/score.test.ts'], lastVerifiedAt: '2027-01-02' },
  },
  {
    id: 'R-FX-ARROW-DISSOLVE-01',
    title: 'A card you aim dissolves into the point its arrow grows from, and comes back out of it when you change your mind',
    statement:
      'The moment an aimed spell, Whisper or Ruby crosses its cast line, its card burns from every outside edge inward and its smoke winds into the exact point the arrow starts from, in the arrow\'s own colour: blue, or red for a Ruby. '
      + 'It takes 120 ms. The arrow starts at once and grows out to the pointer in 40 ms. A cast made before that is over changes nothing: the card still burns to its end, and the motes and ripple left at the point always finish. '
      + 'A card that was not cast (taken back below the line, let go over nothing, called off) runs backwards out of the point onto the real card, which is always left visible. It plays once per aim, and nothing burns in the hand afterwards.',
    domain: 'ordering',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2027-01-02, asking for it', quote: 'there\'s no animation that dissolves the card into the pointer. Can we utilize the various effects that we just put into the game [...] having the card dissolve outside in, so everything coalesces into the origin point of the arrow.' },
      { kind: 'owner-chat', ref: 'Michael, 2027-01-02, with the full list of settings for "Smoke drawn in" from the page "Spell into arrow"', quote: 'these are perfect' },
      { kind: 'code', ref: 'packages/ui/src/cardForm/arrowDraw.ts (the numbers and the light), arrowMask.ts (the burn), arrowFx.ts (playing it); Recruit.tsx (publish, endSession, DragOverlay); hardAim/engine.ts (the arrow\'s reach)' },
    ],
    currentBehaviour:
      'Built 2027-01-02. PARTIAL. The tests pin the numbers, outside in, that the copy always goes and the real card always shows, and where it starts and comes back; the picture was checked frame by frame in the real game beside the page. '
      + 'A spectator or replay viewer sees the watched player\'s arrow but not this. With reduced motion or no effects canvas the card is simply gone, as before. Where the hard light pointer cannot be drawn (phones), the plain arrow is at the pointer at once.',
    example: 'Drag Lantern Light up past the line: its edges burn away, its smoke winds into the spot where you pressed, and the blue arrow springs out of it. Drag back down and the card comes out of that spot into your fingers.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cardForm/arrowFx.test.ts'], lastVerifiedAt: '2027-01-02' },
  },
];
