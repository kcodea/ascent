/**
 * APPROVED RULES — domain `targeting`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const TARGETING_RULES: GameRule[] = [
  {
    id: 'R-TARGET-01',
    title: '"A random friendly <tribe>" means the whole side, EXCEPT the card doing the picking (amended 2026-09-29)',
    statement:
      'An effect that gives "a random friendly Dwarf" (or any random friendly member of a type) picks from every '
      + 'living friendly minion of that type, with ONE exclusion: a minion never picks itself (R-TARGET-03), whether '
      + 'or not "another" is printed. A lone Gangplank, the only Dwarf, has no recipient and its buff does nothing. '
      + 'When the effect has no minion body doing the picking (a spell), "friendly" is the whole side, the spell\'s '
      + 'own target included.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'decisions.json q-gangplank-self-buff (Rulebook board, 2026-09-09)', quote: 'APPROVE — keep as printed: it may buff itself.' },
      { kind: 'owner-chat', ref: 'Bug Board 38d186a6 (round 2, 2026-09-09) — the report that raised it', quote: 'gangplank can buff itsself if its the only dwarf on board' },
      { kind: 'owner-chat', ref: 'Rules-wiki review, 2026-09-29 (supersedes the 2026-09-09 "may buff itself" ruling)', quote: 'yes, a card should not be able to pick itself' },
    ],
    cardText: 'When a card is added to your hand, give a **random** friendly **Dwarf +1/+2**.',
    contentIds: ['dw_gangplank'],
    currentBehaviour:
      'Conforms since R-TARGET-03 (2026-09-18): `onGainCardBuffTribe` (arena.ts) picks via `others()`, so Gangplank '
      + 'never picks itself. Pinned by handGainInCombat.test.ts ("paying its OTHER Dwarf, never itself"). The '
      + 'spell half (no picking body, the target stays eligible) is what set3/spells.ts, factories.ts and recruit.ts '
      + 'cite this rule for.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/handGainInCombat.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-TARGET-02',
    title: '"other" / "another" excludes only this body; "different" excludes every copy of the same-named card',
    statement:
      'When an effect\'s printed text says "other" or "another", the source INSTANCE is ineligible and nothing else '
      + 'is — a same-named copy is a legal target (exclude by uid). When it says "different", NO copy of the '
      + 'same-named card is eligible, the source included (exclude by card identity). Lieutenant Thane\'s Rally and '
      + 'Menagerie Mammoth\'s Echo are "different"; Hank Pepe, Hoard Cleric, Better Bot, the Chef and the Chipper '
      + 'Sticker are "other". A Discover triggered by playing a card never offers that card itself, and needs no '
      + 'qualifier for it — "Discover" carries the exclusion on its own.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (vocabulary ruling)', quote: 'other/another means that that same named card can be targeted, but the effect cannot target the card itself. different means that the effect cannot target any copy of the same named card.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (the calls)', quote: 'thane should say different. menagerie mammoth should say different. the sea urchin/joker etc is slightly different. discovers shouldnt offer themselves as options and dont need the different terminology as of now.' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts (friends() + uid filters; rallyGiveAttackToOthers excludeId); packages/core/src/effects/factories.ts deathrattleSummonRandomTribe (excludeSelf = card identity); packages/sim/src/recruit.ts battlecryDiscoverMinion (exclude: self.cardId)' },
    ],
    contentIds: ['dw_thane', 'b2_mammoth', 'dw3_hankpepe', 'seaurchin'],
    currentBehaviour:
      'Conforms — 2026-09-10: the audit found every "other"/"another" text excluding by uid (19 of 21) and two '
      + 'excluding by card identity (Thane, Mammoth); those two texts now print "different". The Discover-on-play '
      + 'family (Sea Urchin, Joker, Wayfinder, Clockwork, Jeweler, Cage Breaker) excludes its own card without a '
      + 'printed qualifier, by ruling. Note `excludeSelf` means uid in onSpellCastBuffRandomTribe and card identity '
      + 'in deathrattleSummonRandomTribe — the pinning test names both so the overload cannot drift silently.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/targetVocabulary.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-TARGET-03',
    title: 'No card targets itself — every CHOSEN friendly recipient excludes the source',
    statement:
      'Wherever a card\'s effect CHOOSES a friendly minion — an aimed Shout, '
      + 'a random-friendly picker, a minion-cast targeted spell, an un-aimed re-fire\'s auto-pick — the source is '
      + 'never in the pool, whether or not the text prints "other". No fallback to self: with no other eligible body '
      + 'the effect finds no recipient and does nothing (an aimed Shout alone on the board plays as a plain body and '
      + 'is never prompted to aim). Positional and identity reads are NOT choices and keep their membership: '
      + '"adjacent", "left-most / right-most", "on this", "your minions", and Paragon\'s "a minion of every type" '
      + '(which it is — the owner\'s worked example has it collecting its own payout).' 
      + ' AIMED EQUIPMENT IS OUTSIDE THIS RULE since 2026-12-15 (R-EQUIP-AIM-03): the player may aim an Equipment at '
      + 'the minion that granted it whenever that minion is a viable target. An Equipment\'s RANDOM second pick '
      + '(the Culling Knife\'s Beast) is still a random picker and still skips its granter.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner handoff, 2026-09-18 (Cage Breaker / EMS, then made global)', quote: 'no card should be able to target itself' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts othersOnBoard; packages/core/src/effects/factories.ts otherFriends; packages/core/src/effects/arena.ts others; packages/sim/src/reducer.ts (battlecryTarget refuses target.uid === card.uid; activateEquipment refuses granted.sourceUids); productionBots/visibleState.ts + legalActions.ts mirror both' },
    ],
    contentIds: ['u3_cagebreaker', 'u3_ems', 'dw_runemaster', 'gravetwin', 'e3_frank', 'e3_sculptor', 'dw_gangplank', 'dw_oaf', 'dw_billings', 'k_candleconduit', 'monk', 'd2_broodwhelp', 'dw_dorrin', 'dm_agent', 'b2_magepup', 'beetle', 'squirlscout', 'c3_familiar', 'runesnout_archivist'],
    currentBehaviour:
      'Conforms — 2026-09-18: every aimed Shout and aimed Equipment refuses a self-target in the reducer (the aim UI '
      + 'and the bot view mirror it); the three phase helpers carry the rule for random pickers and minion-cast spells; '
      + 'the old "fall back to self" auto-picks (battlecryBuffTarget, battlecryGrantKeyword, Baby Gastrid, Appetite '
      + 'Agent) are gone. Behaviour changed for: Bloodpot / Titan Hammer (never the granter), Auric Runemaster, '
      + 'Gravetwin, Gangplank, Drunken Oaf, Billings, Candle Conduit, Flowing Monk, Runekeg (excludeSelf implied), '
      + 'Squirl Scout, Orbiting Familiar, Runic Archivist, Runesnout Archivist, Mage-Pup, Runic Beetle, Brood Whelp / '
      + 'Twilight Emissary re-fires, Rot Weaver, Spell Drummer, named-spell casters with an aimed spell.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/docbot/noSelfTarget.test.ts', 'packages/sim/src/reworks0918.test.ts'], lastVerifiedAt: '2026-09-18' },
  },
  {
    id: 'R-TARGET-04',
    title: 'A bot aims only where the engine will accept — a refused aim is never a stall',
    statement:
      'Every automated player (the greedy DEFAULT_BOT, the balance pilots, the production bots) chooses an aimed '
      + 'Shout\'s target from the SAME pool the reducer enforces — never the aiming body (R-TARGET-03), never an '
      + 'off-tribe body for a `targetTribe` Shout — by probing the reducer (or a mirror of its guards) before it '
      + 'commits. When nothing on the board, in the shop or in hand is aimable it cancels the prompt like a '
      + 'click-away. It never returns an aim the reducer will refuse: a refused action returns the same state, and '
      + 'every lobby / replay / balance play-out loop reads "same state" as a stalled seat and stops, so a bad aim '
      + 'is a lobby that never finishes, not a wasted Shout.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'docbot-scan', ref: 'Balance 9/23 tranche 1 (2026-09-23): the seed-4 drakko lobby stalled at round 15 — a 2/3 Beggy out-scored every Demon, the greedy bot aimed Appetite Agent (targetTribe demon) at it, the reducer refused, playOut broke on next === s' },
      { kind: 'code', ref: 'packages/sim/src/bots/policy.ts (pendingTarget branch probes reduce() per candidate, falls back shop → hand → cancelChoice); packages/sim/src/balance/pilots.ts (the same legal() probe)' },
      { kind: 'test', ref: 'packages/sim/src/bots/bots.test.ts "bot aim — the greedy bot only aims where the engine will accept"' },
    ],
    contentIds: ['dm_agent'],
    currentBehaviour:
      'Conforms — 2026-09-23: the greedy bot skips its own body and any candidate the reducer refuses, prefers the '
      + 'highest-scored legal board body, then a shop or hand target, then cancels. The pilots already probed the '
      + 'reducer; the production bots mirror the guards in visibleState / legalActions. No owner ruling was needed: '
      + 'the rule restates R-TARGET-03 and the tribe guard from the automated player\'s side.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/bots/bots.test.ts', 'packages/sim/src/lobby/runLobby.test.ts'], lastVerifiedAt: '2026-09-23' },
  },
  {
    id: 'R-TARGET-05',
    title: 'A Choose One minion holds its board slot through the aim step, and only a cancel sends it home',
    statement:
      'A Choose One minion dropped on the board stands in the slot it was dropped on for the WHOLE unresolved play: '
      + 'the Choose One prompt AND, when the picked branch needs a target, the aim step that follows. The aim line '
      + 'starts from that board slot. It returns to the hand only when the player cancels (at either step); once the '
      + 'target is picked the play commits into that same slot. Presentation only: the reducer still commits nothing '
      + 'until the branch and target are settled (the card stays in `run.hand`, its slot on `pendingTarget.toIndex`), '
      + 'so a cancel stays a pure no-op (no Gold, no counters, no RNG).',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-09-25 (Runic Beetle)', quote: 'the card should stay on board like it is during the choose animation for that targeting animation, too' },
      { kind: 'code', ref: 'packages/ui/src/chooseOneHold.ts chooseOneHeldSlot (reads run.chooseOne OR a deferred run.pendingTarget); packages/ui/src/Recruit.tsx chooseOnePreview / chooseOnePreviewUid / captureCoalesce' },
    ],
    contentIds: ['beetle', 'godfodder'],
    currentBehaviour:
      'Conforms — 2026-09-25: the board preview and the hand-row hide read one gate that covers both open steps. '
      + 'Before, the preview read only `run.chooseOne`, so picking a targeted branch dropped it and the card jumped '
      + 'back into the hand with the aim beam starting there.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/chooseOneHold.test.ts'], lastVerifiedAt: '2026-09-25' },
  },
  {
    id: 'R-TARGET-06',
    title: 'A targeted Shout re-fired without an aim picks a random legal target, in the Shop and in combat',
    statement:
      'Played from hand, a targeted Shout is aimed by the player. When it is RE-FIRED (Resonance, Myra, Echoing Roar or '
      + 'an End-of-Turn replay in the Shop; Dawnclaw / Ryme, a Rally re-fire or an Ancient of Time in combat) there is no '
      + 'aim, so it picks a RANDOM target from the bodies it could legally target: never itself (R-TARGET-03), and only '
      + 'bodies the effect can act on. Gravetwin: a friendly Echo minion (its Echo is copied; a combat copy also carries '
      + 'back to Gravetwin, so it fires next Shop if Gravetwin survives). Auric Runemaster: a friendly minion that is not '
      + 'Gilded (a combat Gild lasts for that fight, R-REALTIME-04). Graverobber: any other friendly minion (it is '
      + 'destroyed at once, its Echo fires, and a spell of its tier goes to hand). With no legal target the Shout does '
      + 'nothing. The pick is seeded: the Shop draws from the run\u2019s random cursor, combat from the fight\u2019s, '
      + 'the same way Baby Gastrid and Appetite Agent pick on a re-fire, so a replay picks the same body.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (#1755 question 2: "when re-fired they have no target, so they do nothing. Should they pick a random target instead?")', quote: 'yes they should pick a random target.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts refireTarget + battlecryCopyEcho / battlecryGildTarget / battlecryDestroyForSpell; packages/core/src/effects/factories.ts the three combat halves (ctx.rng.pick); ShoutCarry.copiedEchoes folded in settleCombat' },
    ],
    contentIds: ['gravetwin', 'dw_runemaster', 'graverobber'],
    currentBehaviour:
      'Conforms, FIXED 2026-09-26: a re-fire of these three had no target and did nothing in either phase (the Shop '
      + 'bodies returned on a missing target; the #1755 combat halves were empty).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shoutRefireTargets.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-TARGET-07',
    title: 'Every targeted effect the player did not aim picks a RANDOM legal target, re-rolled per trigger',
    statement:
      'R-TARGET-06 made universal. Whenever a TARGETED minion effect fires without the player choosing its target (Shrieker '
      + 'or Moira at End of Turn, Myra, Resonance, Echoing Roar, Drakko / Orivax extra fires of a re-fire, a rune-triggered '
      + 'Shout, High King Mykel, Dawnclaw / Ryme / an Ancient of Time in combat, a combat re-fire settled in the Shop, a '
      + 'Shout fired off a borrowed card, a Roomworks re-fire, or an aim stranded when the turn ends), it picks a RANDOM '
      + 'body from the targets it could legally take: never itself (R-TARGET-03), honouring its tribe and aim filters. '
      + 'Never "the highest-Attack", "the left-most" or "the first". Each trigger is its own seeded draw (the run cursor '
      + 'in the Shop, the fight’s rng in combat), so repeated triggers can land on different bodies and a replay '
      + 'picks the same ones. The same holds when a minion or rune CASTS a named TARGETED spell with no player aim '
      + '(`castSpellFromMinion` / `castSpellWithoutAim` in the Shop, `castNamedSpellInCombat` and the combat cast '
      + 'paths): a random legal OTHER friend; with none, the cast fizzles and is not counted. Cage Breaker fired '
      + 'this way destroys a random other friendly Undead, then Discovers. A target the player DID choose (playing the card from hand) is used as chosen, including '
      + 'by that play’s own Drakko / Warm Embers repeats (`applyBattlecryTarget`).',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-10-10 (two Humphrys + two Shriekers, the buff always on the 125/124 Shrieker)', quote: 'it picks a random minion from the available options, not the same one every time.' },
      { kind: 'owner-chat', ref: 'PR #2027 ruling 1, 2026-10-10 (Cage Breaker re-fire)', quote: 'Yes, random Undead' },
      { kind: 'owner-chat', ref: 'PR #2027 ruling 2, 2026-10-10 (a minion or rune casting a named targeted spell)', quote: 'Yes, random too' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts pickAutoTarget (+ battlecryBuffTarget / battlecryGrantKeyword); packages/core/src/effects/factories.ts combat halves; packages/sim/src/recruit.ts refireTarget (Roomworks, Cage Breaker, Baby Gastrid, Appetite Agent, Gravetwin, Runemaster, Graverobber); packages/sim/src/reducer.ts endRecruitTurn stranded aim; packages/sim/src/recruit.ts castSpellFromMinion + pickRandomSpellTarget; packages/core/src/combat/simulate.ts (Meteor Storm / Celestial casts, a taught Echo cast)' },
    ],
    contentIds: ['d2_humphry', 'emissary', 'd2_broodwhelp', 'd2_roomworks', 'd2_shrieker', 'u3_cagebreaker', 'dw_dorrin', 'dm_agent'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-10: the un-aimed fallback of `battlecryBuffTarget` and `battlecryGrantKeyword` took the '
      + 'highest-Attack legal friend in both phases, Roomworks took the left-most End of Turn minion, the stranded-aim '
      + 'resolve took the highest-Attack "carry" (self included on an untyped aim), and Cage Breaker did nothing. All now '
      + 'draw through the one `pickAutoTarget` helper. A named targeted cast by a minion in the Shop aimed at the '
      + 'highest-Attack other friend (the caster itself on a lone board); it now picks at random and fizzles alone. '
      + 'The combat cast paths were already random and now share the helper (same draw).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/autoTargetRandom.test.ts'], lastVerifiedAt: '2026-10-10' },
  },
  {
    id: 'R-ONE-PER-TRIBE-ALL-01',
    title: 'An All-types minion takes its own slot in every "one minion of each type" spread',
    statement:
      'Great Pot, Shared Table, Fatecarver and Paragon / Standard Bearer give ONE friendly minion of each type. '
      + 'An All-types minion (printed All types, or marked All by the Anomaly Reactor) '
      + 'always gets its own buff, whatever other types are on the board. A dual-type minion fills both its slots and is '
      + 'never buffed twice; a spell-added type counts; a neutral minion has no type and is skipped.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-10-18 (Great Pot cast on a board with an All-types minion)', quote: "i used great pot here and it didnt buff my all type - that's a bug" },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts onePerTribeTargets (Great Pot `buffOnePerTribe`, Rune of the Shared Table in noteSpellCast); packages/core/src/effects/arena.ts onSpellCastBuffOnePerTribe (Fatecarver, the convention)' },
    ],
    contentIds: ['greatpot', 'rune_shared_table', 'n2_paragon', 'n2_standardbearer'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-18: Great Pot and Shared Table read only the printed tribe and second tribe, so an '
      + 'All-types minion (printed neutral) looked typeless and was skipped. Both now share `onePerTribeTargets`, which '
      + 'follows the Fatecarver convention.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/onePerTribeAllTypes.test.ts'], lastVerifiedAt: '2026-10-18' },
  },
  {
    id: 'R-ONE-PER-TRIBE-RANDOM-01',
    title: '"A minion of each type" always means a random minion of that type',
    statement:
      'Every effect that gives something to "a minion of each type" picks a random minion of each type, in the Shop and in '
      + 'combat: Standard Bearer, Paragon, Brackus with the Ancient of Bonds, Fatecarver, Furlboggen, Great Pot, Five '
      + 'Banners, Shared Table, United Front, Merrin with the Ancient of Bonds and Mimic with the Ancient of War. It is never '
      + 'the left-most minion. Each trigger picks again. The pick is seeded, so a replay picks the same minions. All-types '
      + 'minions still take their own slot on top (R-ONE-PER-TRIBE-ALL-01).',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-16 (replaces the same-day "change to left most for those 3")', quote: 'we want the "a minion of each type" mechanic to be random, not left most' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts randomClaimOrder / oneOfEachType; packages/core/src/combat/simulate.ts unitedFrontRecipients; packages/sim/src/recruit.ts onePerTribeTargets, bannerRecipientsOf' },
    ],
    contentIds: ['n2_standardbearer', 'n2_paragon', 'n2_fatecarver', 'greatpot', 'rune_shared_table', 'rune_five_banners'],
    currentBehaviour:
      'Conforms, FIXED 2026-12-16: only Standard Bearer, Paragon and the Brackus grant were random; every other effect took '
      + 'the left-most minion of each type. All four pickers now claim types in one seeded random order (`randomClaimOrder`).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/eachTypeRandom.test.ts'], lastVerifiedAt: '2026-12-16' },
  },
  {
    id: 'R-WRIT-ALL-TYPES-01',
    title: 'Deep Delve Writ steals an All-types minion as a Dwarf',
    statement:
      'Deep Delve Writ steals a random Dwarf from the Shop. An All-types minion (printed All types, such as Paragon or '
      + 'Standard Bearer, or a displaced body marked All by the Anomaly Reactor) counts as a Dwarf: it is a legal steal, '
      + 'and a Shop whose only Dwarf-counting offer is All-types lets the Writ cast. With no Dwarf and no All-types offer '
      + 'the Writ still fizzles and stays in hand.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-10-20', quote: 'paragon/other all types should be stolen from deep delve writs' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts offerIsTribe (spellStealShop pool); packages/sim/src/spellFizzle.ts spellStealShop gate' },
    ],
    contentIds: ['deepdelvewrit', 'n2_paragon', 'n2_standardbearer'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-20: the fizzle gate in front of the steal read only the printed tribe and second tribe, so a '
      + 'Shop whose only Dwarf-counting offer was All-types refused the cast. The gate and the steal now share `offerIsTribe`, '
      + 'which also reads the All-types and added-type marks a displaced body carries.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/writAllTypes.test.ts'], lastVerifiedAt: '2026-10-20' },
  },
  {
    id: 'R-ALL-TYPES-EVERYWHERE-01',
    title: 'An All-types minion counts as every tribe in every tribe pool, count and check',
    statement:
      'An All-types minion (printed All types, such as Paragon or Standard Bearer, or marked All by the Anomaly Reactor) '
      + 'counts as every tribe, never as neutral. In a pool of cards of a tribe (an offer, a grant, a summon, a Discover or a '
      + 'refill) an All-types card belongs to the pool of every tribe. In a count or a check of a tribe (Dragons played, a Beast '
      + 'target, a dying Kobold, a Mech that lost its shield) an All-types minion is that tribe. Pools keep their seeded order: '
      + 'the All-types cards simply join the filter in their usual place.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21, on the raw-tribe sites listed in #2181 (Hoardflame, Sigil of Kinship, the tribe pools and the tribe rune drip, Spellhide, the Dragon checks, the cast gates)', quote: 'yes' },
      { kind: 'owner-chat', ref: 'Owner rule 2026-08-26', quote: 'all types need to trigger all types of interactions' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts defIsTribe / isTribe / isTribeNatural; packages/core/src/combat/tribe.ts defIsTribe / bodyIsTribe; packages/core/src/combat/simulate.ts isTribeOf' },
    ],
    contentIds: ['hoardflame', 'sigilkinship', 'rune_basic_dragon', 'rune_spellhide', 'rune_ancestral_roar', 'n2_paragon', 'n2_standardbearer'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-21: about forty sites in recruit.ts, reducer.ts, spellFizzle.ts, simulate.ts, factories.ts and '
      + 'arena.ts read only the printed tribe and second tribe, so an All-types card was missing from tribe pools (Sigil of '
      + 'Kinship, the tribe rune drip, the Pantry rune, Discover and conjure by tribe, the random-tribe summons) and failed tribe '
      + 'checks (the Dragon count of Hoardflame, Spellhide, Last Word, Shared Reflection, Company Rate, Ancestral Roar, '
      + 'Candlelight Toll, Gemstorm, Shared Circuit, Salvage). All now use the shared predicates. Left as they are: type COUNTING '
      + 'sites (most common type, distinct types, the two different end types of Centerline, the archived type of Wishbone) and bot scoring.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/allTypesEverywhere.test.ts', 'packages/sim/src/docbot/tribePredicates.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-TARGET-GREVLIN-01',
    title: 'Grevlin & Co.: a random friendly Demon consumes, Grevlin included',
    statement:
      'Every 3rd minion sold, the Grevlin & Co. consume is performed by ONE random friendly Demon drawn from the board '
      + '(the shared `isTribe` predicate, so All-types bodies count) with Grevlin himself in the pool, an owner '
      + 'exemption from R-TARGET-03. The chosen Demon eats the right-most Shop minion (R-ORD-03), gains its stats and '
      + 'carries the consume record (`shopEaten.eaterUid`) and `onConsume`. One draw off the run cursor per bite, and '
      + 'none when Grevlin is the only Demon (he eats, exactly as before). Gilded eats twice; each bite is its own pick.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug fix 2026-10-22', quote: 'grevlin & co shouldnt be him consuming 100% of the time, it should be a random friendly demon. (himself included)' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts minionSoldConsumeRightmost; grevlinEater' },
    ],
    contentIds: ['dm_grevlin'],
    currentBehaviour: 'Conforms (2026-10-22). Before, Grevlin was always the eater.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/grevlinRandomEater.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-TARGET-CANCEL-01',
    title: 'Any aim opened from the hand can be cancelled: the card goes back to hand and nothing was played',
    statement:
      'Playing a card that needs a target commits nothing until the target is picked. An aimed Shout minion, a Mage-Pup '
      + 'with a taught aimed spell, a Choose One branch that needs a target and Common Ground\u2019s second pick all stay in '
      + '`run.hand` while the aim is open; a minion only SHOWS in the slot it was dropped on (R-TARGET-05). A click or tap '
      + 'off a legal target, a right-click, or Esc cancels: the card is back in hand, no counter ticked, no trigger or '
      + 'quest heard it, no random draw was spent and the board is untouched. Picking a target runs the whole play then, '
      + 'once, in its usual order. Esc goes to whatever else is open first (the menu, the Compendium, an inspected card). '
      + 'A hero power or Equipment aim backs out on the same right-click and Esc. The exception is a committed aim loaded '
      + 'from a save made before this rule: its body is on the board, so it cannot be cancelled and resolves as it did.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-11-03 (a Shout mid-aim)', quote: 'both choose one and shouts etc should be able to click back and not play the card/send it back to hand.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts play (holdPlayForAim, aimPick), battlecryTarget, cancelChoice, reduce (a held play skips settleAction; the commit runs it as a play); packages/ui/src/Recruit.tsx the aim effect (cancelAim, rightClick, escape)' },
    ],
    currentBehaviour:
      'Conforms (2026-11-03). Before, an aimed Shout landed on the board and paid every play meter before the aim opened, '
      + 'so there was nothing to go back to, and a Choose One play ticked the per-play quests when its prompt opened.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/aimCancel.test.ts', 'packages/ui/src/chooseOneHold.test.ts'], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-TIMER-AIM-01',
    title: 'Choosing a target never pauses the Shop clock, and 0:00 sends the card back to hand',
    statement:
      'An aim is part of the turn, not a Discover: the Shop clock keeps running while the player picks a target. The '
      + 'overlay decisions (a Discover, a Choose One prompt, a quest, power, Runeforge or Ancient offer, a scouting reveal) '
      + 'still hold it. If the clock reaches 0:00 under an aim that was opened from the hand, the aim closes exactly like a '
      + 'cancel (R-TARGET-CANCEL-01), because the play has not happened and plays are locked from 0:00 (R-TIMER-LOCK-01). '
      + 'A held Shout that somehow reaches End Turn with its aim still open (a recording, a bot) completes on a random '
      + 'legal target (R-TARGET-07); the live game cannot, since pressing End Turn is a click off target. Versus: the '
      + 'server deadline is unchanged, and the client closes the aim on the same `shopClockExpired`.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-11-03', quote: 'shop time should not pause while choosing a minion in a case lke this' },
      { kind: 'code', ref: 'packages/ui/src/turnClock.ts shopDecisionOpen; packages/ui/src/Recruit.tsx (the countdown gate); packages/sim/src/reducer.ts shopClockExpired' },
    ],
    currentBehaviour: 'Conforms (2026-11-03). Before, `pendingTarget` was one of the decisions that held the clock.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/aimClock.test.ts', 'packages/sim/src/aimCancel.test.ts'], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-AIM-HOVER-01',
    title: 'No card hover while a card effect waits for its target',
    statement:
      'While a card effect is aimed (a targeted Shout such as Runic Beetle, a spell that asks for a second target), the '
      + 'minions it could land on show no hover effect: no hover glow and no reference tip. It looks the same as aiming '
      + 'a targeted spell dragged from hand. The aimed minion still shows its target highlight, and the controls the aim '
      + 'leaves usable (End Turn) stay usable.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13', quote: 'when targeting a unit with an action like selecting which unit to apply runic beetle\'s effect, i dont want the card hover effect to happen. it doesnt happen when targeting a unit with a targeted spell. it should be the same for card effect targeting' },
      { kind: 'code', ref: 'fx/flurry-given: packages/ui/src/styles.css (body.aimpick); packages/ui/src/Recruit.tsx (the pending-target aim effect sets the flag)' },
    ],
    currentBehaviour: 'PARTIAL from 2026-11-13: covers the warband and Shop minions under a card-effect aim (`pendingTarget`). '
      + 'The hand still pops on hover under the aim, and the hero power and Equipment aims are unchanged (no owner '
      + 'ruling on those). Pinned at the source (the rule, the flag, the rect-based pick); not seen in game by the '
      + 'author when it was written.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/aimHover.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-TARGET-CHIMERUS-01',
    title: 'Chimerus gives its Health to 2 DIFFERENT friendly Dragons: never itself, never another Chimerus',
    statement:
      'Chimerus\x27s Rally picks 2 friendly Dragons that are not a Chimerus (R-TARGET-02, "different": no copy of the same-named card, the source '
      + 'included, Gilded or not), in a fight and in the Shop. A Gilded Chimerus hands out twice from the same pool. With no other Dragon it '
      + 'gives nothing.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25 (balance)', quote: 'chimerus - add "different" so that it cannot buff another chimerus or itself.' },
      { kind: 'code', ref: 'packages/content/src/cards/set1/dragons.ts (chimerus, excludeId); packages/core/src/effects/arena.ts rallyGiveHealthToDragons' },
    ],
    contentIds: ['chimerus'],
    currentBehaviour: 'Conforms from 2026-11-25 (feat/game-breaker-and-balance). Before, two Chimerus fed each other; a Chimerus never fed itself.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/chimerusDifferent.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-TARGET-EQUIP-GOLDEN-01',
    title: 'A hero power that cannot target Gilded minions never blocks an Equipment aim',
    statement:
      'Swap cannot target a Gilded minion. That restriction belongs to the aim of Swap itself. While an Equipment is the armed aim, every friendly '
      + 'minion the Equipment may legally target can be picked, Gilded or not, whichever hero you play.',
    domain: 'targeting',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-29 (the owner forwarded a player report from Discord)', quote: 'for some reason I cannot cast bloodpot on my gilded dragon. is it only allowed once per minion now?' },
      { kind: 'code', ref: 'packages/ui/src/aimTargetRules.ts (heroAimRefusesGolden); packages/ui/src/Recruit.tsx (minionAt in the shared aim)' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-29 (fix/equip-aim-golden). Before, the shared aim ran the Gilded check of Swap for every aim, so with the Swap hero no '
      + 'Equipment could be aimed at a Gilded minion. The reducer never refused it; only the picker did.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/aimTargetRules.test.ts'], lastVerifiedAt: '2026-11-29' },
  },
  // ── Cascades, 2026-11-29: the one Equipment aim rule, and scripted players answering an aim ──
  {
    id: "R-EQUIP-AIM-01",
    title: "One rule says what an Equipment may be aimed at, and the picker, the reducer and the bots all ask it",
    statement: "What an aimed Equipment may be pointed at is decided in one place. The reducer, the aim picker, the bots' view and a fire with nothing aimed all ask it, so the picker lights exactly what the reducer accepts. A friendly aim takes a minion on your board, of the type the Equipment names when it names one (All-types minions and added types count), never of a type the Equipment rules out (`targetNotTribe`, the Culling Knife's non-Beast), with no exclusion for the minion that granted the Equipment (R-EQUIP-AIM-03). A Shop aim takes a minion in the Shop row, never a spell or a Ruby. A two-step aim (`secondTarget`) takes a first pick, then a different friendly minion of any type, and nothing is paid until both are picked; no Equipment uses it since 2026-11-30. The Culling Knife aims only a non-Beast to destroy; the Umbra that granted it takes its stats (R-EQUIP-AIM-02). An Equipment that returns a card to hand (Leash) has no legal aim while the hand is full. An illegal or missing aim is no activation at all: no Gold, no charge. A fire with nothing aimed picks a random legal target.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "card-text", ref: "b2_fetch", quote: "**Equip Treat Bag (1):** give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn." },
      { kind: "card-text", ref: "dm_finedining", quote: "**Equip Napkin (1):** choose a minion in the Shop. A random friendly **Demon Consumes** it." },
      { kind: "card-text", ref: "b2_packelder", quote: "**Equip Culling Knife (3):** destroy a friendly non-**Beast** and give its stats to a random **Beast**." },
      { kind: "code", ref: "packages/sim/src/equipmentAim.ts equipmentAimStepLegal, resolveEquipmentAim, equipmentAimLegal, equipmentRandomSecondPool; packages/content/src/equipment.ts EquipmentDefinition (targetMode, targetTribe, targetNotTribe, secondTarget, randomSecond, needsHandRoom, mayTargetSelf); packages/sim/src/reducer.ts activateEquipment" },
    ],
    currentBehaviour: "Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. The Equipment that already existed keep their aims (R-TARGET-03, R-TARGET-EQUIP-GOLDEN-01). Builder readings the owner has not confirmed: Soul Jar may be aimed at Jargus itself; an Amplified second trigger with nothing left to aim at picks a random legal target.",
    contentIds: ["b2_fetch", "b2_houndmaster", "b2_packelder", "dm_finedining", "dm_pitwarden"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/equipmentAim.test.ts", "packages/sim/src/cascadesBeasts.test.ts", "packages/sim/src/cascadesDemonsDragons.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-EQUIP-AIM-03",
    title: "An Equipment may always be aimed at the minion that granted it, when that minion is a viable target",
    statement: "The minion that granted an Equipment is judged like any other minion on your board. If it passes the Equipment's own checks (the type it names, the type it rules out, not Gilded for the Leash, a free hand slot, a minion in the Shop) the player may aim at it, the picker lights it, and the bots see it as legal. If it fails one, it is refused like any other minion would be: Umbra is a Beast, so the Culling Knife, which takes a non-Beast, never aims at Umbra. The exceptions are the Leash (R-EQUIP-COPIES-01) and Disperse (R-EQUIP-DISPERSE-01), which never take a minion that granted them. Fetch may Treat Bag itself, EMS may Deathfibrillate itself, Titan Sculptor may hammer itself. This covers the AIM only: a random second pick (the Culling Knife's Beast) still skips the granter (R-TARGET-03).",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-15 (after player feedback: 'Fetch cannot target himself')", quote: "Equipment should always be able to aim at its own minion if they are a viable target" },
      { kind: "code", ref: "packages/sim/src/equipmentAim.ts equipmentAimStepLegal (no self-exclusion); equipmentRandomSecondPool (still skips the granter)" },
    ],
    currentBehaviour: "Conforms from 2026-12-15. Before, an aim never landed on the granter (R-TARGET-03, owner 2026-09-18) unless the Equipment carried the opt-out (Bloodpot, Napkin, Soul Jar). Builder reading the owner has not confirmed: the random second pick keeps skipping the granter.",
    contentIds: ["b2_fetch", "b2_houndmaster", "u3_ems", "e3_sculptor", "e3_frank", "dm_finedining", "dm_pitwarden"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/docbot/noSelfTarget.test.ts", "packages/sim/src/equipment.test.ts", "packages/sim/src/equipmentAim.test.ts"], lastVerifiedAt: "2026-12-15" },
  },
  {
    id: "R-EQUIP-DISPERSE-01",
    title: "Disperse gives stats to a different minion, never an Everything that granted it",
    statement: "Everything's Disperse takes a DIFFERENT friendly minion. It can never land on an Everything that granted it, so not on itself and not on another copy you control ('different' reads as it does for Wolvie, Griff and Chimerus). The aim is refused before any Gold or charge is spent, the picker does not light it, and a free fire (Rune of Counterrotation, Rune of Dismantling) skips it too, as it does for the Leash. With no other minion on your board Disperse cannot be used.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-27", quote: "the rune that gives the everything minion needs a \"different\" modifier. It can currently target itself which is broken" },
      { kind: "code", ref: "packages/content/src/equipment.ts DISPERSE neverItsGranter; packages/sim/src/equipmentAim.ts equipmentAimStepLegal; packages/sim/src/recruit.ts fireEquipmentFree" },
    ],
    currentBehaviour: "Fixed 2026-12-27. Before, Everything could take its own stats and doubled every use. Builder reading the owner has not confirmed: another Everything is refused too.",
    contentIds: ["s6_n_everything"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/season1PlannerBake.test.ts", "packages/sim/src/docbot/noSelfTarget.test.ts"], lastVerifiedAt: "2026-12-27" },
  },
  {
    id: "R-EQUIP-AIM-02",
    title: "The Culling Knife aims only a friendly non-Beast; a random other friendly Beast takes the stats",
    statement: "Using the Culling Knife you pick one friendly minion that is not a Beast, nothing else. A Beast is never a legal aim: that includes an All-types minion, a dual-type Beast and a minion with Beast added, and Umbra itself. One random friendly Beast takes the picked minion's current Attack and Health (double when Gilded): one seeded pick per use, from every Beast on your board except the picked minion. The Umbra that granted the Knife is one of them (owner 2026-12-21, an exception to R-TARGET-03), so while Umbra stands the Knife always has a Beast to give to. All-types minions and added types count as Beasts. With no Beast left, or no non-Beast, nothing lights and nothing is paid. The stats land first, then the picked minion dies a real Shop death (its Echo fires, death watchers hear it, a Rise or Rebirth body returns).",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-21 (asked: can Umbra itself take the stats?)", quote: "Umbra can take them" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-15 (balance / adjustments)", quote: "culling knife - destroy a friendly non-Beast and give its stats to a random Beast." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-10 (asked: is the chosen minion destroyed?)", quote: "Destroyed (Recommended)" },
      { kind: "card-text", ref: "b2_packelder", quote: "**Equip Culling Knife (3):** destroy a friendly non-**Beast** and give its stats to a random **Beast**." },
      { kind: "code", ref: "packages/content/src/equipment.ts CULLING_KNIFE (targetNotTribe, randomSecond, randomSecondTribe); packages/sim/src/equipmentAim.ts equipmentAimStepLegal + equipmentRandomSecondPool; packages/sim/src/recruit.ts equipmentDestroyGiveStats" },
    ],
    currentBehaviour: "Conforms from 2026-12-15. Before (2026-12-10) the granting Umbra took the stats; before that (2026-11-30) a random other friendly minion of any type did. From 2026-12-21 the granting Umbra may be the random Beast (`mayTargetSelf`). Cascades (Set 5) is not live.",
    contentIds: ["b2_packelder"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/equipmentAim.test.ts", "packages/sim/src/cascadesBeasts.test.ts"], lastVerifiedAt: "2026-12-15" },
  },
  {
    id: "R-EQUIP-NO-AIM-01",
    title: "An aimed Equipment with nothing it may aim at is not ready: the slot greys out and a press opens no aim",
    statement: "An Equipment that needs a target can be pressed only when at least one minion is a legal aim right now (R-EQUIP-AIM-01). With none, the slot stays visible but is not ready, the same as when you cannot pay for it, and a press does nothing: no aim prompt, no aim line, no Gold, no charge. The Culling Knife with no Beast on the board (the Umbra sold) has no heir, so it has no legal aim (R-EQUIP-AIM-02). The same holds for the Leash with a full hand and the Napkin with no minion in the Shop. An Equipment that needs no target is unaffected.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-21 (Mike's live report, with screenshot)", quote: "the Culling Knife isn't doing anything" },
      { kind: "card-text", ref: "b2_packelder", quote: "**Equip Culling Knife (3):** destroy a friendly non-**Beast** and give its stats to a random **Beast**." },
      { kind: "code", ref: "packages/sim/src/equipmentAim.ts equipmentHasLegalAim; packages/ui/src/StatusBar.tsx equipReady" },
    ],
    currentBehaviour: "Conforms from 2026-12-21 (fix/culling-knife-noop). Before, the slot read ready whenever you could pay: with Umbra as the only Beast the press armed the Knife, showed 'Select a non-Beast to destroy', lit nothing, and the release cancelled with nothing spent, which read as a broken Equipment. The reducer always refused it; only the slot disagreed.",
    contentIds: ["b2_packelder", "b2_houndmaster", "dm_finedining"],
    enforcement: { kind: "scenario", refs: ["packages/ui/src/cullingKnifeNoAim.test.tsx", "packages/sim/src/equipmentAim.test.ts"], lastVerifiedAt: "2026-12-21" },
  },
  {
    id: "R-AMPLIFIED-SHELVED-01",
    title: "The Amplified Equipment state is shelved: nothing that grants it is offered in any set",
    statement: "No set offers a way to Amplify an Equipment. The runes Amplification, Grand Workshop and Empty Hands are archived (in neither forge, offered in no set), and the minions Calibration Master and Amplification Agnus are archived (in no pool, never drawn, offered or Discovered). All five still resolve by id, and the Amplified machinery stays in the engine, so a saved run or a replay that already holds one keeps working exactly as before. Cascades' own rune list no longer adds Empty Hands.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-10 (Cascades balance notes)", quote: "let's actually drop the amplified effect for now as well, archive any cards/minions/runes that amplify equipment for now." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-10 (asked: how far should the archive go?)", quote: "All sets (Recommended)" },
      { kind: "code", ref: "packages/content/src/runes.ts ARCHIVED_RUNES; packages/content/src/cards/archive.ts ARCHIVED_CARDS; packages/content/src/sets.ts SETS.set5.runes.include" },
    ],
    currentBehaviour: "Conforms from 2026-12-10. Before, Set 3 offered all five and Cascades offered Empty Hands. The Calibration Wrench Equipment definition stays (its granter is archived, so nothing grants it).",
    contentIds: ["rune_amplification", "rune_grand_workshop", "rune_empty_hands", "n3_calibration", "n3_agnus"],
    enforcement: { kind: "scenario", refs: ["packages/content/src/setsUnchangedFromMain.test.ts", "packages/sim/src/set3RuneList.test.ts", "packages/content/src/cascadesRoster.test.ts"], lastVerifiedAt: "2026-12-10" },
  },
  {
    id: "R-AIM-ANSWER-01",
    title: "A scripted player answers an open aim with a target the game accepts",
    statement: "Every scripted player (the lobby seat recorder, the tools harnesses, the test play-outs) answers an open aim through one function: the first body the reducer accepts, board left to right, then the Shop, then the hand; with none, it backs out of the aim. It draws no random number. The left-most body is still tried first, so recordings that worked do not move. The seat recorder also stops replaying a card whose aim found nothing this turn.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "fix-pr", ref: "feat/outskirts-32 commit 5a1c2e731: autoplayRun answered every aim with the left-most board body; an aim with its own rule (Baby Gastrid: a friendly Dwarf) refused it, the state did not move, and the recording ended (autoplayRun(11, soren) stopped at wave 6)" },
      { kind: "code", ref: "packages/sim/src/aimAnswer.ts pendingAimAnswer; packages/sim/src/snapshot.ts autoplayRun" },
    ],
    currentBehaviour: "Conforms from 2026-11-29. This reaches live games through generated lobby seats: a seat that used to stall on such an aim now plays on.",
    enforcement: { kind: "scenario", refs: ["packages/sim/src/autoplayAim.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-AIM-POINTER-01",
    title: "Three targeting pointers, and how a pointer meets its target",
    statement: "An aim draws one of three pointers: blue for spells, Shouts and other cards, gold for hero powers and Equipment, red for Rubies. The tip is always exactly at the cursor and never jumps to the target; when the aim is played, only the hit comes from the middle of the target. The head keeps one size at any distance and is part of the ribbon, with no seam. The ring on a valid minion sits over its card but under its Attack, Health and medallion badges, and the ribbon is drawn over every ring with no ring line showing through it.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Michael 2027-01-01: \"When targeting a unit, can we not have it snap to the center visually? We can still have the effect emit from the center of the target\"; \"I think it can remain the same size throughout\"; \"I want the ribbon over the ring\"; \"I like all of these settings\"" },
      { kind: "code", ref: "packages/ui/src/hardAim (looks.ts, shape.ts, gl.ts, engine.ts, AimRing.tsx); packages/ui/src/pixiFx.ts setAimLine" },
    ],
    currentBehaviour: "Conforms from 2027-01-01 on machines with a graphics card. Phones, tablets and machines without WebGL 2 keep the earlier flat lines (blue, and red for Rubies). A spectator sees the watched player's aim end on the target's middle (R-SPECTATE-AIM-01), not at their exact cursor.",
    enforcement: { kind: "scenario", refs: ["packages/ui/src/hardAim/shape.test.ts"], lastVerifiedAt: "2027-01-01" },
  },
  {
    id: "R-AIM-PREVIEW-01",
    title: "While a hero power or Equipment is aimed, a hover shows the one card and never hides the pointer",
    statement: "While a hero power or Equipment is being aimed, hovering a minion previews that card alone: its picture, text and stats. The cards it names and the keyword boxes stay away until the aim ends and the card is hovered again, and the pointer is drawn over the preview.",
    domain: "targeting",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Michael 2027-01-01", quote: "when hovering a card, you cant even see the pointer if theres enough stuff showing. can we make it so when using the pointer, it just shows the card preview and card stats? not all of the other associated cards? like ruby and whatnot for kobold" },
      { kind: "code", ref: "packages/ui/src/Card.tsx (refSolo); packages/ui/src/styles.css (body.aimpower); packages/ui/src/Recruit.tsx (the power and Equipment aim sets the flag); packages/ui/src/hardAim/hardAim.css" },
    ],
    currentBehaviour: "Conforms from 2027-01-01. Leaving out the keyword boxes too is the builder's reading of \"just ... the card preview and card stats\". Drawing over the preview covers the new gold pointer only, not the plain line used on phones and without WebGL 2. Other aims show no hover preview at all (R-AIM-HOVER-01).",
    enforcement: { kind: "scenario", refs: ["packages/ui/src/aimHover.test.ts"], lastVerifiedAt: "2027-01-01" },
  },
];
