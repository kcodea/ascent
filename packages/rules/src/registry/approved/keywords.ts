/**
 * APPROVED RULES — domain `keywords`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const KEYWORDS_RULES: GameRule[] = [
  {
    id: 'R-RISE-02',
    title: 'Rise works outside combat — a Shop destroy follows combat\'s death sequence',
    statement:
      'A minion destroyed in the Shop (sold-by-effect, consumed, sacrificed) dies the way it would in combat: its '
      + 'departure is a consequence of its own, and a body with Rise returns in the Shop exactly as it would in a '
      + 'fight (base Attack, 1 Health — R-RISE-01). Rise is a keyword, not a combat-only keyword.',
    domain: 'keywords',
    status: 'approved',
    evidence: [{ kind: 'fix-pr', ref: '#1289 (owner ruling 2026-08-28)', quote: 'makes Rise fire in the shop (owner ruling)' }],
    currentBehaviour:
      'Conforms — #1289/#1290: every Shop destroy routes through one helper that follows combat\'s death sequence and fires Rise.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopDestroy.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-RISE-04',
    title: 'A risen body is the card as printed: improvements reset, Auras re-applied, in both phases',
    statement:
      'When a body returns via Rise it is the card AS PRINTED: base Attack (golden doubled), 1 Health, the printed '
      + 'keywords minus the spent Rise. Everything the instance had accrued goes with the buffs — a per-instance '
      + 'improvement (the grown Echo of Sergey, the tally of a Chef, an overflow bank, an End-of-Turn escalation), a copied '
      + 'Echo, a granted keyword. The Auras of the run are then re-applied on top, as for any fresh copy: the Undead '
      + 'Aura, a per-card Aura (the Spear Warden one). The same rule in both phases.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-09 (Deathfibrillator reports)', quote: 'it rose with its buffed text still. this should reset per our rise rules … the deathswarmer and the new spear warden were both deathfibrillatored and neither have undead attack aura buffs nor the spear warden buff.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts riseReturn (a fresh body from the def + cardBuff + the buy Auras); packages/core/src/combat/simulate.ts the Rise block (resets + applyAuras(m, true))' },
    ],
    contentIds: ['sergeant', 'knit', 'deathswarmer'],
    currentBehaviour:
      'Conforms — 2026-09-09: the shop Rise builds the body fresh instead of spreading the dying card (which had '
      + 'carried buffs and improvements) and folds in the per-card enchant + buy Auras; the combat Rise now also '
      + 'clears the per-instance improvements it used to keep. The Undead Aura is a display fold on both.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3Undead.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-RISE-05',
    title: 'Echo first, THEN the Rise attempts — a dying body holds no slot; its Echo takes the freed room and a return with no room overflows',
    statement:
      'A minion with Rise (or Rebirth) that dies resolves in this order, in BOTH phases and for ALL Rise/Echo '
      + 'interactions: it dies and leaves its slot → its Echo fires (an Echo that summons lands in the freed slot) '
      + '→ THEN it attempts to return, to the right of what its Echo summoned. If the board is full by then, the '
      + 'return finds no room: that counts as an overflow (Squatimus, Flowing Monk pay off) and the body stays dead. '
      + 'A Rise minion whose Echo summons nothing still rises on a full board. REVERSES the 2026-09-09 reading '
      + '(the rising body held its slot through its Echo, so the Echo summon overflowed and the body returned) — '
      + 'which the owner reported as "the minion rises BEFORE its Echo triggers".',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner handoff 2026-09-18 (Deathfibrillator on a 7-body board)', quote: 'it gives the minion Rise and kills it, but then that minion rises BEFORE its Echo triggers. This is wrong. The Echo should trigger from the death of the minion, THEN the minion attempts to rise. This is true for ALL Rise/Echo interactions.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-09 (Rodrick / Squatimus report) — SUPERSEDED on the slot-hold; kept for "a return that does not fit counts as overflowing"', quote: 'it DOES count as overflowing if a rising minion does not fit.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts killOrReborn (no slot reservation; `occupied` = living); packages/sim/src/recruit.ts settlePendingDeath + destroyMinionInShop (every dying body is `vacatingUid`) + riseReturn / rebirthReturn → fireSummonOverflow' },
    ],
    contentIds: ['u3_rodrick', 'u3_squatimus', 'u3_ems'],
    currentBehaviour:
      "Conforms — 2026-09-18: combat dropped the `risingReserved` hold, so the Echo's summons place into the freed "
      + 'slot and the return is gated on `living < 7` afterwards (an overflow when it fails); the shop marks a rising '
      + 'body `vacatingUid` like any other dying body, so the summon path discounts it, and `riseReturn` / '
      + '`rebirthReturn` fire the overflow dispatcher when the return has no room.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3Undead.test.ts', 'packages/core/src/combat/simulate.test.ts', 'packages/core/src/combat/rebirth.test.ts', 'packages/sim/src/shopDestroy.test.ts'], lastVerifiedAt: '2026-09-18' },
  },
  // ── THE 2026-09-21/22 BUG-FIX SWEEP ────────────────────────────────────────────────────────────────
  // Every fix below shipped with a regression test; the owner ruled each one in chat. This block is the
  // standing contract in action: a bug fix is not done until its rule is here (CLAUDE.md, "Bug fixes
  // become rules").
  {
    id: 'R-PUMMEL-01',
    title: 'A Pummel tally is per instance and LIFETIME, and pays at most its printed per-combat cap',
    statement:
      'Pummel (X) counts the damage THIS BODY has dealt over its whole life. The tally is per instance and never '
      + 'resets: it carries from combat to settle to shop to the next combat, it rides a served snapshot, and a '
      + 'Rise or Rebirth return keeps it. A payout is owed each time the tally crosses a multiple of X, but at '
      + 'most the card\'s printed cap per combat (once, unless it prints "(Max N per combat.)", R-PUMMEL-02); '
      + 'crossings past the cap in a fight are spent, not banked. Every readout '
      + 'prints progress toward the NEXT payout (the tally modulo X, over X), on the board, in the shop and in '
      + 'combat, and the combat badge ticks on the beat the damage lands.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-21 (Pummel carry-over report)', quote: 'Pummel is broken, it is resetting to 0/X after combat. It needs to carry over from turn to turn and combat to shop' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-21 (Han Gover, once per combat)', quote: 'change this card\'s effect to match the text' },
      { kind: 'fix-pr', ref: 'PR #1607 (the PUMMEL keyword + the pummel-trigger effect) and PR #1616 (carry-over) — packages/core/src/combat/simulate.ts damageMeterOf/pummelFired, packages/sim/src/recruit.ts carry-back, packages/ui/src/cardText.ts stepProgress' },
    ],
    contentIds: ['dw3_hangover', 'k3_goldvein'],
    currentBehaviour:
      'Conforms — 2026-09-21 (PRs #1607 and #1616). The tally used to be rebuilt from the current fight\'s `dmg` '
      + 'events, so it read 0/X again in every shop; it is now seeded from the run card, carried back whole, and '
      + 'the once-per-combat rider is a per-fight payout count (`pummelFires`, was the `pummelFired` flag until '
      + '2026-09-24) rather than a reset of the meter.',
    enforcement: {
      kind: 'scenario',
      refs: [
        'packages/core/src/combat/pummelTrigger.test.ts',
        'packages/sim/src/set3Dwarves.test.ts',
        'packages/sim/src/goldvein.test.ts',
        'packages/ui/src/damageMeterBadge.test.ts',
      ],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-PUMMEL-02',
    title: 'A Pummel\'s per-combat cap is a card parameter: once by default, "(Max N per combat.)" pays up to N',
    statement:
      'Each Pummel (X) card declares how many payouts it may make in one combat (`maxPerCombat`, default 1 = '
      + '"(Once per combat.)"). Within that cap it pays once for EVERY multiple of X the tally crosses, including '
      + 'several multiples crossed by one hit, and each payout is its own pummelTrigger. The count is per combat '
      + 'instance: a fresh combat re-arms it, and so does a Rise / Rebirth return (R-RETURN-RESET-01, owner 2026-10-21). Han Gover prints "(Max 5 per combat.)" and '
      + 'pays up to 5 Ales, never a 6th; Goldvein and Maestro Lux stay once per combat.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content list 2026-09-24 (Han Gover)', quote: 'Han Gover -> (Max 5 per combat.)' },
      { kind: 'owner-chat', ref: 'Owner content list 2026-09-24 (Maestro Lux)', quote: 'Maestro Lux -> Pummel (12): Get a random Celestial. (Once per combat.)' },
    ],
    contentIds: ['dw3_hangover', 'k3_goldvein', 'ce3_starcharter'],
    currentBehaviour:
      'Conforms — 2026-09-24. `noteDamageDealt` (packages/core/src/combat/simulate.ts) reads `params.maxPerCombat` '
      + 'and counts payouts on the instance (`pummelFires`).',
    enforcement: {
      kind: 'scenario',
      refs: [
        'packages/core/src/combat/pummelTrigger.test.ts',
        'packages/sim/src/set3Dwarves.test.ts',
        'packages/sim/src/goldvein.test.ts',
        'packages/sim/src/koboldCelestialDwarf0924.test.ts',
      ],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-EXECUTE-01',
    title: 'Execute is the Venom keyword (V), renamed: one mechanic, one name everywhere a player reads it',
    statement:
      'Execute is the player-facing name of the keyword coded `V` (formerly Venomous): any damage the minion deals to a '
      + 'minion destroys it, and the keyword is lost after use. Every surface a player reads (card text, keyword pills, '
      + 'the glossary, combat floats, the Compendium) prints "Execute". The minion Venom carries it. Every card that '
      + '"gives Execute" grants this same keyword; there is no second mechanic.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Beast/Dragon batch 2026-09-24', quote: 'Execute is what we renamed Venom. it\'s the same mechanic as that but reworded. to this effect, make sure the minion Venom has the keyword Execute.' },
      { kind: 'code', ref: 'packages/content/src/cards/set1/neutral.ts venom (keywords [\'V\']); packages/ui/src/keywordGlossary.ts execute; packages/ui/src/terms.ts; packages/sim/src/docbot/textParse/lexicon.ts KEYWORD_LEXICON.V' },
    ],
    contentIds: ['venom', 'b2_raven', 'b2_tort'],
    currentBehaviour:
      'Conforms. The display name was already Execute (terms.ts, the glossary, floats, quest text); Venom already carried '
      + '`V`. The Doc Bot text lexicon now reads "Execute" as the canonical name (Venomous kept as the alternate).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/beastDragonBatch0924.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-EXECUTE-02',
    title: '"Give another Beast Execute": Raven and Tort pick a random other Beast that lacks it',
    statement:
      'Raven ("Rally: give another Beast Execute.") and Tort ("Avenge (4): give another Beast Execute.") grant Execute to a '
      + 'RANDOM other friendly Beast that does not already have it (seeded, never the source, never wasted); gilded grants '
      + 'it to 2 different Beasts; with no legal Beast nothing happens. Raven\'s Rally fires in combat and on every Shop Rally '
      + 'replay; Tort\'s Avenge is a combat trigger like every Avenge. A Shop grant is permanent; a combat grant lasts the '
      + 'fight and is spent on use like any Execute.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Beast/Dragon batch 2026-09-24', quote: 'Raven: "Rally: give another Beast Execute." Tort: "Avenge (4): give another Beast Execute."' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts rallyGrantKeywordRandomTribe; packages/core/src/effects/factories.ts rallyGrantKeywordRandomTribe / avengeGrantKeywordRandomTribe; packages/sim/src/recruit.ts rallyGrantKeywordRandomTribe' },
    ],
    contentIds: ['b2_raven', 'b2_tort'],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-29 by R-CARDNOTES-1129-02: Tort now has Ward and its Avenge is 5. Conforms (built with the cards, 2026-09-24).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/beastDragonBatch0924.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-ECHOKW-01',
    title: 'Wolvie: "Echo: give a different friendly Beast Rise" picks ONE random other Beast that is not a Wolvie; gilded picks 2',
    statement:
      'Wolvie\'s Echo gives a RANDOM other friendly Beast Rise, in combat and wherever an Echo fires (the Shop, End of Turn, '
      + 'borrowed plays, proc\'d Echoes). Another Wolvie (plain or Gilded) is NEVER a target, so Wolvies cannot chain Rise into '
      + 'each other (owner 2026-12-06). A Beast that lacks Rise is preferred so the keyword is not wasted. No eligible Beast '
      + 'means nothing happens. No stats since 2026-10-07. Gilded: 2 different eligible Beasts (the house keyword-grant gild). '
      + 'A combat Rise is live that fight; a Shop Rise is the permanent keyword. The text says "a different friendly Beast" '
      + '(the wording of "random different Beasts"; owner 2026-12-06), not "non-Wolvie".',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Beast/Dragon batch 2026-09-24 (Wolvie correction)', quote: 'Wolvie becomes: "Taunt. Echo: Give a Beast +2/+4 and Rise."' },
      { kind: 'owner-handoff', ref: 'Owner 2026-10-07 (Wolvie rework)', quote: 'Taunt. Echo: Give a friendly Beast Rise.' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06', quote: 'Change wolvie to be different beast so it cannot give another wolvie rise' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06 (the wording)', quote: 'wolvie needs a "different" text so wolvie cant give wolvies beasts' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts deathrattleBuffRandomTribe (keyword rider, excludeSameCard); packages/core/src/effects/factories.ts + packages/sim/src/recruit.ts deathrattleBuffRandomTribe wrappers' },
    ],
    cardText: '**Taunt. Echo:** give a different friendly **Beast** **Rise**.',
    contentIds: ['b2_wolvie'],
    currentBehaviour: 'Conforms. 2026-12-06: `excludeSameCard` keeps other Wolvies out of the target pool. Stats dropped 2026-10-07; gilded follows the house 2-body gild.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/wolvieNoChain.test.ts', 'packages/sim/src/beastDragonBatch0924.test.ts', 'packages/sim/src/beastBatchAug12.test.ts', 'packages/sim/src/borrowedEcho.test.ts', 'packages/ui/src/choreo/echoTendrils.test.ts'],
      lastVerifiedAt: '2026-12-06',
    },
  },
  {
    id: 'R-RWARD-01',
    title: 'Resilient Ward takes 2 hits to break: the first strips the Resilient layer and leaves a plain Ward',
    statement:
      'Resilient Ward (`RW`) always rides beside Ward (`DS`), so every "has Ward" check sees a Ward. In combat the FIRST '
      + 'damage instance on it is absorbed exactly like a Ward\'s (it blocks Execute and the venom is not spent) but only '
      + 'strips `RW` (a `wardDowngrade` event); the minion keeps a plain Ward, and the SECOND instance breaks that Ward as '
      + 'usual (`shield`, `onLoseDivineShield`). The downgrade is not a Ward break (no break watcher, no break tally). A '
      + 'shield-bypassing destroy skips both layers; each separate hit (a Flurry swing, a Cleave splash) is its own hit. '
      + 'Rebirth returns the full body with its Resilient Ward. On the run card it is permanent like Ward, and it '
      + 'serialises as a keyword in snapshots and copies. Look: the Ward shell in red and orange with an orange outline; '
      + 'the downgrade bursts the orange layer off, as a Ward bursts (R-FX-WARD-SNAP-01), on the Ward-break beat, revealing the plain Ward.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients + Resilient Ward)', quote: 'Takes 2 hits to break: the first hit breaks it down to a NORMAL Ward (the damage is absorbed); the second hit breaks the Ward as usual.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts applyDamage (the RW branch) + killOrReborn (resilientBroken); packages/core/src/combat/minion.ts instantiate (RW implies DS); packages/ui/src/Card.tsx WardGlass' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Granted today only by the dev-only Ancient of War on the Warden (Scene Builder, Set 3).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/core/src/combat/resilientWard.test.ts', 'packages/ui/src/resilientWard.test.tsx'],
      lastVerifiedAt: '2026-09-26',
    },
  },
  {
    id: 'R-REBIRTH-FX-01',
    title: 'Rebirth reads at a glance (an ember held at the foot of the card), and it burns away and comes back in one white of its own, in combat AND the Shop',
    statement:
      'Every card with Rebirth holds the ember it comes back from, lit at the foot of its frame: it breathes, and white fire licks up both lower sides from it (over the frame, under the stats). It is the same '
      + 'white as its death and return, on every surface (Shop, board, hand, combat, previews) and on the oval and the Taunt shield alike, distinct from Rise (circling souls) and Ward (glass shell). When it dies, its whole '
      + 'card burns in to one white ember, its Attack and Health with it. The ember waits in its place for as long as the return takes. In the last 340 ms before the '
      + 'return, at normal speed, the ember beats, white fire runs up both sides of the place, and the card grows back between the two streams with the numbers it returns with. They meet at the top and it is '
      + 'whole on the first frame of the return, with one strike of white light from under it. It is the same white on every minion: no tribe, side or phase changes it. It adds no time before the return, '
      + 'and it has settled before the next beat plays. With no room to come back, the ember goes out. The Shop plays the same thing. A minion with both Rebirth and Rise burns first, as Rebirth goes first. '
      + 'Presentation only: the idle look is one looping picture with no animation of its own, and its still where that does not play.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Rebirth look v2)', quote: 'improve rebirth effect? its not noticeable and ugly' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (PR #1745 review)', quote: 'it should be on top of the card, not behind it. also, it needs the same combat beat style as rise, so it rises before the next beat occurs.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the effects page, where the return in the tribe\'s color was picked', quote: 'ok they are all done' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, after round 4 of the concepts, ending the tribe color', quote: 'make rebirth not color agnostic - it should be its own keyword effect like rise/etc have.' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, picking Burns Back with the two white streams', quote: 'do A, but add in the animation from C in white without the number s staying' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, on the round 5 page', quote: 'looks good - build it' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-31, on the blue fire a living Rebirth card still wore', quote: 'okay this needs to change the blue effect thing too, make it fit the animation we built' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-31, picking from four looks', quote: 'C held ember' },
      { kind: 'code', ref: 'packages/ui/src/rebirthReturn/ (rebirthDraw, rebirthBody, rebirthFx, rebirthNumbers, rebirthSound); packages/ui/src/Card.tsx RebirthAura; scripts/kwfx/rebirthLook.mjs (the look), scripts/kwfx/rise-bake.mjs (its picture); packages/ui/src/choreo/score.ts rebirthFx; packages/ui/src/choreo/channels/aura.ts reformRebirth; packages/sim/src/recruit.ts rebirthReturn (`rebirth: true` on the shop cue)' },
    ],
    contentIds: ['dw_exgalloper'],
    currentBehaviour: "Conforms (2026-09-26): the return's read-lead now finds its death even when the killer's own reaction beat sits between them (the 1v1 'instant attack' report); the Shop cue carries `rebirth: true`. From 2026-12-29 the death and return are one white effect (rebirthReturn/), which replaced the tribe-colored rebirth-flame and the blue fire that burned the body. From 2026-12-31 the standing look is Held ember, which replaced the blue veil, frame glow and crown. On a card with its text showing, its glow fades out before the name, which it would wash out. The sound of the death and return was not heard by the owner in the game before the build.",
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/rebirthReturn/rebirthReturn.test.ts', 'packages/ui/src/rebirthLook.test.tsx', 'packages/ui/src/kwfx/kwfx.test.ts', 'packages/ui/src/choreo/score.test.ts', 'packages/sim/src/set3RunesTrancheC.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-REBIRTH-VEIL-EDGE-01',
    title: "Rebirth's glow on a card fades out softly; it never ends in a straight line",
    statement:
      'The fire and glow a Rebirth card wears fade out on their own, on every surface (the board and Shop tile, the hover and Inspect card, '
      + 'gilded, oval and Taunt shield). The picture has room past the card on every side and is clear all along its edge, so no '
      + 'flame or glow ends in a straight line.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report, 2026-10-24 (Exgalloper Inspect card)', quote: "rebirth cuts off with a horizontal line, can you fix that so it's the full oval/fade it better or w/e" },
      { kind: 'code', ref: 'scripts/kwfx/rebirthLook.mjs; scripts/kwfx/rise-bake.mjs (the size of each picture)' },
    ],
    contentIds: ['dw_exgalloper'],
    currentBehaviour:
      'Conforms. From 2026-12-31 (Held ember) no fire lies on the portrait but the ember itself, and the whole look is one picture, clear at its edge. Until 2026-10-24, the veil image was exactly the window box; its bottom '
      + "tongues are rooted on the window's edge, so their bases and blur were sliced off at the box bottom, and on the "
      + 'oval frame (whose art is overfilled past that box) the slice showed as a hard horizontal line across the bottom of '
      + 'the portrait, just above the mechanic gem.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/kwfx/kwfx.test.ts'], lastVerifiedAt: '2026-12-31' },
  },
  {
    id: 'R-WARDFX-01',
    title: 'A Ward that breaks from an attack bursts AT THE CONTACT of that swing, once',
    statement:
      'When a swing breaks a Ward (on the attacker or the defender), the Ward-break burst (ward-break-burst) and '
      + 'sound play at the lunge contact, on the same frame as the strike impact, never after the death dissolve that '
      + 'follows. The hit results of the swing sit in the beat after the attack beat, so the lunge reads that beat too; the '
      + 'result moment then skips any Ward the lunge already burst, so it plays exactly once. The first '
      + 'hit on a Resilient Ward (the downgrade) follows the same rule. A Ward broken with no lunge (a non-attack hit) keeps the result '
      + 'moment Ward-break cue.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Ward break FX)', quote: 'i feel like the ward lost isnt playing when a normal ward breaks for some reason - can you check on this' },
      { kind: 'code', ref: 'packages/ui/src/useCombatReplay.ts (the attack branch claims the shield / wardDowngrade events into breakWards; contactWardIdxRef); packages/ui/src/choreo/score.ts auraBreak passes the event index' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-26: measured on the dev build, the burst played 313ms after contact (after the death dissolve); it now plays 2ms after contact, once.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/wardBreakContact.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-PUMMEL-BADGE-01',
    title: 'Every Pummel card shows its live n/X progress badge, in the shop and in combat',
    statement:
      'Any minion that prints "Pummel (X)" shows a progress badge reading its lifetime damage tally modulo X, over X '
      + '(R-PUMMEL-01), on the board in the shop (a fresh 0/X included) and in combat, ticking on the beat each hit '
      + 'lands. Which cards get the badge is DERIVED from the damage-meter registry (core `DAMAGE_METER_MARKERS` via '
      + '`damageMeterOf`), never a hand-kept list, so a new Pummel card shows its badge with no UI edit.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-03 (Kobe Pummel badge fix approval)', quote: 'yes' },
      { kind: 'code', ref: "Finding 2026-10-03: Kobe's Pummel progress badge never showed, because packages/ui/src/cardText.ts stepProgress gated the badge on a hand-kept list of three damage-meter factory ids that left out Kobe's dealtDamageGetRandomRuby" },
    ],
    contentIds: ['k_kobe', 'dw3_hangover', 'k3_goldvein', 'ce3_starcharter'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-03: stepProgress now keys on damageMeterOf(def); Kobe reads 0/15 fresh in the shop and '
      + '0/15, 5/15, 10/15, 0/15 across three 5-damage hits in combat. The guard test re-derives every printed Pummel '
      + 'from card text and fails if any lacks a registered meter or a badge on either surface.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/pummelBadge.test.ts', 'packages/ui/src/damageMeterBadge.test.ts'], lastVerifiedAt: '2026-10-03' },
  },
  {
    id: 'R-PUMMEL-03',
    title: 'Tauntbreaker: Rally strips Taunt and Rise from its target (its Pummel was removed 2026-12-10)',
    statement:
      'SINCE 2026-12-10 (owner, R-BALANCE-1210-01) Tauntbreaker is an 8/2 with Flurry, Ward and "Rally: Remove Taunt and Rise '
      + 'from the target." and has NO Pummel; the Pummel sentences below describe the card from 2026-10-03 to that date. '
      + 'Tauntbreaker read "Rally: Remove Taunt and Rise from the target. Pummel (25): Get a random Shop Spell. (Once per '
      + 'combat)". Each attack removes Taunt AND Rise from the minion it strikes (with no target, as in a Shop Rally replay, '
      + 'nothing happens and no friendly is disarmed). Its Pummel is the shared lifetime damage meter (R-PUMMEL-01) and pays a '
      + 'random Shop Spell (the run\'s set pool, at or below the shop tier, never a reward-only token) the moment the meter '
      + 'crosses a multiple of 25, flying to hand mid-fight. It pays at most ONCE per combat (R-PUMMEL-02): further crossings '
      + 'in the same fight are spent, the tally still carries between combats, and the next fight can pay again. Gilded gets '
      + '2 Shop Spells per payout, still once; the threshold stays 25.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner card changes 2026-10-03 (Tauntbreaker)', quote: 'Tauntbreaker -> Rally: Remove Taunt and Rise from the target. Pummel (25): Get a random Shop Spell.' },
      { kind: 'owner-chat', ref: 'Owner ruling on PR #1939, 2026-10-03', quote: 'give tauntbreaker a once per combat flag' },
      { kind: 'code', ref: 'packages/content/src/cards/set1/neutral.ts tauntbreaker; packages/core/src/combat/simulate.ts noteDamageDealt (dealtDamageGetRandomSpell, maxPerCombat default 1); packages/ui/src/cardText.ts stepProgress' },
    ],
    contentIds: ['tauntbreaker'],
    currentBehaviour: 'Conforms (built with the change, 2026-10-03).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/tauntbreakerVenom1003.test.ts', 'packages/ui/src/tauntbreakerVenomText.test.ts'],
      lastVerifiedAt: '2026-10-03',
    },
  },
  {
    id: 'R-EXECUTE-03',
    title: 'Venom prints its Execute keyword in its body text',
    statement:
      'Venom\'s card text reads "Execute." so the Execute keyword pill and glossary entry show on every surface. The '
      + 'mechanic is unchanged: Venom already carried the Execute keyword (R-EXECUTE-01).',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner card changes 2026-10-03 (Venom)', quote: 'Venom -> Execute. just needs the text keyword added to body' },
    ],
    contentIds: ['venom'],
    currentBehaviour: 'Conforms (2026-10-03). The body text was empty before; the V keyword was already on the card.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/tauntbreakerVenom1003.test.ts', 'packages/ui/src/tauntbreakerVenomText.test.ts'],
      lastVerifiedAt: '2026-10-03',
    },
  },
  {
    id: 'R-PUMMEL-SUMMON-01',
    title: 'Pummel can summon: Impossible Todd\'s Pummel (20) summons an Imp beside it, once per combat',
    statement:
      'A Pummel (X) payout can SUMMON a token. Impossible Todd: "Pummel (20): Summon an Imp. (Once per combat.)" Every '
      + 'Pummel rule holds (R-PUMMEL-01): the tally is the body\'s own LIFETIME damage dealt, a payout per multiple of 20 '
      + 'crossed, at most one per combat, crossings past the cap are spent. Each payout plays the Pummel trigger flash and '
      + 'then summons `count` (2 gilded) Imps beside the body through the one combat summon, in real time on the hit '
      + 'that crossed, so the board cap, the summon grants and the side\'s Imp Aura apply as for any summon; a full board '
      + 'summons nothing. Todd no longer grows itself and no longer has Ward (owner ruling).',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner balance batch 2026-10-10 (Impossible Todd; remove the self-buff and remove Ward)', quote: 'When a friendly Demon deals damage, give your Imps +2/+1. Pummel (20): Summon an Imp. (Once per combat.)' },
      { kind: 'code', ref: 'packages/core/src/types.ts DAMAGE_METER_MARKERS dealtDamageSummonToken; packages/core/src/combat/simulate.ts noteDamageDealt (the summon branch, ctx.summon); packages/content/src/cards/set2/demons.ts dm_todd' },
    ],
    contentIds: ['dm_todd', 'impscrap'],
    cardText: 'When a friendly **Demon** deals damage, give your **Imps +2/+1**. **Pummel (20):** Summon an **Imp**. (Once per combat.)',
    currentBehaviour: 'Conforms (2026-10-10). Before it Todd gained +1/+2 permanently per instance and had Ward, with no Pummel.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balanceBatch1010.test.ts'], lastVerifiedAt: '2026-10-10' },
  },
  {
    id: 'R-EXECUTE-04',
    title: 'Execute always kills: any landed damage from an Execute source destroys the minion, and nothing after the hit saves it',
    statement:
      'Any damage greater than 0 that an Execute source lands on an enemy minion destroys it, on that hit, from every combat '
      + 'path: attacking, being attacked (retaliation), Cleave and splash, Execute granted mid-fight (Raven, Tort), and a '
      + 'landed hit an Execute body deals by an effect that names it as the dealer (a Bleed, an Echo spray). The kill is '
      + 'marked when the damage is applied, so a Health gain, heal or buff that resolves later in the same damage resolution '
      + '(Axeman gaining +3/+3 as its own retaliation lands, the wave buffs from Rad Rachel) cannot save it. A hit that is fully '
      + 'prevented deals no damage and does not execute: Ward and Resilient Ward absorb it, Immune and 0-damage hits are '
      + 'non-events, and the Execute is not spent. Death processing is otherwise normal: Echo fires and Rise / Rebirth return '
      + 'the body as a fresh one. Side-neutral. The Shop has no enemy minions, so there is no Shop Execute path.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-15 (Venom vs Axeman)', quote: 'my venom hit an axeman and it didnt kill it - can you make sure execute full kills any minion it hits as long as it deals dmg to it' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts executed / isFelled / applyDamage (Execute block) / killOrReborn / living / resolveEchoDeath' },
    ],
    contentIds: ['venom', 'dm_chosenfiend', 'b2_raven', 'b2_tort', 'bloodbinder', 'dm_felspikes'],
    currentBehaviour:
      'Conforms as of 2026-10-15. Before, Execute set the victim to 0 Health but the death check came later in the clash: '
      + 'Venom hitting Axeman took it to 0, then the retaliation from Axeman landed (a friendly Demon dealing damage) and its '
      + '+3/+3 lifted it back to 3 Health, so it survived. Effect damage from an Execute body (Bleed, Echo spray) did not '
      + 'execute at all.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/execute.test.ts'], lastVerifiedAt: '2026-10-15' },
  },
  {
    id: 'R-RETURN-RESET-01',
    title: 'A body that returns through Rise or Rebirth starts every per-body per-combat limit fresh',
    statement:
      'Every once-per-combat or N-per-combat limit that belongs to one minion is spent per BODY. When that minion dies and '
      + 'comes back through Rise or Rebirth, the returned body starts all of those limits fresh, then spends them until '
      + 'the next removal and return; each removal and return resets them again. Covered: every Pummel cap (Tauntbreaker, '
      + 'Impossible Todd, Kobe, Han Gover, Goldvein, Maestro Lux), Evolving Abomination\'s Rally double, '
      + 'Whaloo\'s Runebind casts, Immune Iggy and Bounty Bot\'s immune swings (the immune shield shows again on the '
      + 'fresh swings), Gryphon\'s free refreshes, Yeti\'s reflection and Foamguard (R-DWARF-1021-02). The Pummel damage '
      + 'tally itself is not a limit and keeps counting (R-PUMMEL-01). Unchanged: side-wide budgets (Deathtouched Apple, '
      + 'Dragonscale, Author\'s Hand, the hero Pummel latch), per-TURN limits (Candleback Bulwark, Tamby, Reflector) '
      + 'and Lord of the Risen\'s once-per-combat Rise regain. Bounded: a reset needs a spent Rise or Rebirth, and nothing '
      + 'reset grants either back to its own body, so it cannot loop. The live "left this combat" card text restarts too.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21, extending the Foamguard ruling (#2198) to every per-combat limit', quote: 'yes' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21 on Foamguard (R-DWARF-1021-02)', quote: "no it should rise and gain ward, then reset when it's removed again" },
      { kind: 'code', ref: 'packages/core/src/combat/minion.ts resetPerCombatLimits / freshAttackImmune; packages/core/src/combat/simulate.ts killOrReborn (Rebirth and Rise branches); packages/ui/src/useCombatReplay.ts computeFrame (reborn branch)' },
    ],
    contentIds: ['tauntbreaker', 'dm_todd', 'k_kobe', 'dw3_hangover', 'k3_goldvein', 'ce3_starcharter', 'n2_abomination', 'd3_whaloo', 'd3_iggy', 'bountybot', 'gryphon', 'n3_yeti', 'dw3_foamguard'],
    currentBehaviour:
      'Conforms (2026-10-21). Before, only Foamguard re-armed; every other per-body cap stayed spent after a Rise or Rebirth. '
      + 'Brood Matron left the list on 2026-11-20: her rework to an Avenge (2) card removed the Imp cap.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/riseResetLimits.test.ts', 'packages/ui/src/riseResetLiveText.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-AVENGE-PER-COMBAT-01',
    title: 'An Avenge (N) counts one phase only: its progress never carries into a fight or from one fight to the next',
    statement:
      'Avenge (N) fires each time N friendly minions have died in the CURRENT fight. Every fight starts the count at 0 and '
      + 'whatever partial progress is left when the fight ends is discarded. This holds for every Avenge in the game: a '
      + 'minion (its counter lives on the combat body, new every fight), a rune or a hero power such as Hoard (the fight '
      + 'death count of the side), and every hero Avenge an Ancient of Death pairing adds. Those pairings also count '
      + 'Shop deaths (R-ANCFIX-10 and the per-pairing rules): a Shop death ticks the count and the Nth Shop death of '
      + 'that Shop phase fires right then, but the Shop count is discarded as the fight starts and the fight count is '
      + 'discarded as it settles, so no progress ever crosses a phase boundary. One shared mechanism: `simulate` tests '
      + 'every hero Avenge with `avengeDue` (the fight death count alone; a carried `tick` on a stored snapshot is '
      + 'ignored, for both sides) and the run zeroes every Avenge count with `ancientAvengeReset` at the two boundaries. '
      + 'A counter worded "When N friendly minions die" is NOT an Avenge and keeps carrying over (Rune of Body Counting, '
      + 'Braum with the Ancient of Death). Real time: the countdown and everything the Avenge moves print the value the '
      + 'engine has resolved by the beat on screen, so Gambler with the Ancient of Death shows the Dice lock dropping '
      + 'the moment the Avenge fires (the power text, the pill on the power and the locked line all read '
      + '`ancientDiceLockTurns`), and settle lands on that same number. Supersedes the "one running count across the '
      + 'Shop and combat" clause of: R-ANCXEROX-01, R-ANCPASS3-13, R-ANCTRADES-01, R-ANCGORR-01, R-ANCNADJA-01, R-ANCRAYSE-01, R-ANCCASSEN-01, R-ANCPASS2-08, R-ANCKESHI-01, R-ANCRASCAL-01, R-ANCGAMBLER-01, R-ANCPETE-01, R-ANCFLINT-01, R-ANCJUGGLER-01, R-ANCMERRIN-01, R-ANCVALE-01, R-ANCCINDY-01, R-ANCPASS1-03, R-ANCPASS1-17, R-ANCFIX-10.',
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-11-18 (Hunch x Death and the Dice (Death) power text)', quote: "bug - avenge (x): do not carry over combat to combat. if it were 'when x minions die' that carries over, but avenge means it needs to happen in combat. we also need to make sure that we show real time values for this kind of metric as well, so the locked number should drop in combat from the avenge triggers etc." },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts avengeDue; packages/sim/src/ancients.ts AVENGE_COUNT_FIELDS / ancientAvengeReset / ancientDiceLockTurns / ancientAfterCombat; packages/sim/src/reducer.ts preparePlayerCombatSide; packages/ui/src/StatusBar.tsx diceLock' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-18. Before, every Ancient of Death hero Avenge ran ONE count across the Shop and every fight '
      + '(3 deaths in one fight and 1 in the next fired an Avenge (4)), and the Dice lock pill did not move during a fight. '
      + 'OPEN for the owner: whether Shop deaths should count at all (the keyword wiki said they do not; the 2026-11-16 '
      + 'ruling says the Ancient Avenges count them, kept here within one Shop phase). Gildmaster and Cindy with the '
      + 'Ancient of Death are no longer Avenges (R-ANCIENT-CARRYOVER-01, 2026-11-19: "When N friendly minions die", '
      + 'carried like Braum); Cassen is Avenge (5) (R-ANCIENT-CARRYOVER-02).',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/avengePerCombat.test.ts', 'packages/sim/src/avengePerCombat.test.ts'], lastVerifiedAt: '2026-11-18' },
  },
  {
    id: 'R-HECKLER-SHOWN-01',
    title: 'A "give Taunt" effect shows even when the target already Taunts',
    statement:
      "When Arena Heckler's Start of Combat gives the minion opposite it Taunt and that minion already has Taunt, the "
      + "effect still shows exactly as it does on a minion without Taunt: the Heckler's own trigger effect and the Taunt "
      + "arriving on the target both play, and the Heckler still attacks it immediately. Nothing about the target changes "
      + "and it never holds a second Taunt. The same holds for the adjacent minion a Gilded Heckler also reaches.",
    domain: 'keywords',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-19', quote: "for arena heckler, if the unit he is meant to target already has taunt, the medallion effect nor the taunt apply effect occurs. can we have this effect happen regardless of whether the unit has taunt or not?" },
      { kind: 'code', ref: 'fx/trigger-pulse-replacements: packages/core/src/effects/arena.ts (scGrantEnemyTaunt, the showKeywordGrant verb); packages/core/src/effects/factories.ts (the combat adapter logs the keyword event); packages/sim/src/recruit.ts (the shop adapter no-ops)' },
    ],
    currentBehaviour: "LIVE from 2026-11-19. The engine logs the same keyword event a real grant logs, with the Heckler as "
      + "its source and its Start of Combat stamp, and leaves the target's keywords alone; before this it logged nothing, "
      + "so the fight had no event for either effect to play on. Arena Heckler only: every other effect that gives a "
      + "keyword a target may already have still shows nothing in that case. The test pins the engine's event, not the "
      + "two effects on screen.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/reworks0918.test.ts', 'packages/ui/src/fx/tauntBeam.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  // ── QUEST, the minion keyword (owner design 2026-11-25; rulings confirmed in the session of 2026-11-29 and 2026-11-30) ──
  {
    id: "R-MINIONQUEST-01",
    title: "Quest (minion keyword): one goal counted on the copy on your board, one Reward paid once",
    statement: "A Quest minion tracks one behaviour toward a printed count and pays its Reward when it completes. Progress belongs to the copy: it starts at 0 when the minion enters your board, counts only while that minion is on your board (never in hand, never in the Shop), and persists across turns and fights. The minion never counts its own arrival: its own play, its own Shout and the buffs it received on the way in do not count. Another copy of the card starts its own Quest at 0. Once it has paid, more of the same behaviour pays nothing until the Quest resets at the next Start of Turn (R-MINIONQUEST-RESET-01, since 2026-12-19; it was one-time before). Both sides work the same way: an enemy Quest minion counts, completes and evolves in a fight exactly like yours. This is not the run-level quest system.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30 (answering the listed assumptions: progress counts only while the minion is on your board; a reward that cannot resolve mid-combat waits for the next Shop; evolve keeps stats and happens mid-combat; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric rewards; a Gilded one whose reward is a card gives one Gilded copy)", quote: "Assumptions look good. Gilded hibernstor would grant a gilded griff though" },
      { kind: "owner-chat", ref: "Owner ruling 2026-11-25 (Quest keyword design): a Quest minion that dies stops tracking for that fight, what it counted stays, and a Risen copy does not track. Recorded in docs/GAME-RULES.md, \"Quest (minion keyword)\"" },
      { kind: "code", ref: "packages/core/src/types.ts CardDef.quest; packages/sim/src/minionQuest.ts (syncMinionQuests, tickMinionQuests, settleMinionQuests); packages/core/src/combat/simulate.ts tickMinionQuests" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. The cards are its sixteen Quest minions. Not built: the goals that only happen in the Shop (play, Consume, Sell, Gold spent) have no combat half (Rubies got one 2026-12-03, R-MINIONQUEST-RUBIES-01), a recorded or bot seat has no logic for a Shop-side reward, and a Duos reserve board that tags in mid-fight does not track.",
    example: "Hibernator (\"Quest: play 6 Beasts. Reward: get Griff.\") is played with two Beasts already on the board: its tally reads 0/6. Four Beasts played later it reads 4/6. A second Hibernator played now reads 0/6.",
    enforcement: { kind: "scenario", refs: ["packages/sim/src/minionQuest.test.ts", "packages/core/src/combat/minionQuest.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-MINIONQUEST-02",
    title: "A Quest minion that dies stops tracking for that fight; what it counted is kept; a Risen body or a copy does not track",
    statement: "A Quest minion that dies in a fight stops counting for the rest of that fight. What it counted before dying is kept and written back to the board card, whether the fight was won or lost. A Risen or Rebirth body does not track, and neither does a copy or a summoned body: only the body that came from the board card counts.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner ruling 2026-11-25 (Quest keyword design): a Quest minion that dies stops tracking for that fight, what it counted stays, and a Risen copy does not track. Recorded in docs/GAME-RULES.md, \"Quest (minion keyword)\"" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30 (answering the listed assumptions: progress counts only while the minion is on your board; a reward that cannot resolve mid-combat waits for the next Shop; evolve keeps stats and happens mid-combat; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric rewards; a Gilded one whose reward is a card gives one Gilded copy)", quote: "Assumptions look good. Gilded hibernstor would grant a gilded griff though" },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts tickMinionQuests (only a body seeded with a counter tracks); packages/sim/src/minionQuest.ts carryBackMinionQuests" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it.",
    example: "Sparky (\"Quest: this deals 60 damage.\") is at 41, deals 9 and dies. It comes home at 50. If it Rises in that fight, the hits of the Risen body add nothing.",
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/minionQuest.test.ts", "packages/sim/src/minionQuest.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-MINIONQUEST-03",
    title: "A Quest Reward lands at once in the Shop; out of the Shop only an evolve does, and the rest waits for the next Shop",
    statement: "An evolve happens the moment the Quest completes: in the Shop, at End of Turn or mid-fight. Every other Reward (a Discover, max Gold, a card, a Shop buff, a Triple Reward) is given at once when the Quest completes with the Shop open. When it completes at End of Turn or in a fight it waits, and is paid at the start of the next Shop, once. A Quest that End of Turn fills evolves before the fight is prepared, so the new form fights. Gold that a completed Quest or an Evolve pays through Bounty Board follows the same timing.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30 (answering the listed assumptions: progress counts only while the minion is on your board; a reward that cannot resolve mid-combat waits for the next Shop; evolve keeps stats and happens mid-combat; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric rewards; a Gilded one whose reward is a card gives one Gilded copy)", quote: "Assumptions look good. Gilded hibernstor would grant a gilded griff though" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts settleMinionQuests (shopOpen), payBountyBoard; packages/sim/src/reducer.ts (the Start of Turn settle)" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it.",
    example: "Pack Mother fills \"summon 15 Beasts in combat\" during a fight: nothing opens in the fight, and the Tier 6 Beast Discover opens at the start of the next Shop. Silverback fills \"trigger 10 Rallies\" in the same fight: it becomes Kong right there.",
    contentIds: ["rune_bounty_board"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/minionQuest.test.ts", "packages/core/src/combat/minionQuest.test.ts", "packages/sim/src/cascadesNeutrals.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-MINIONQUEST-04",
    title: "Evolve keeps the body: stats, buffs, Gilded and keywords stay, and it happens mid-fight",
    statement: "A Quest evolve changes the card and keeps the body. Current stats, buffs, Gilded and keywords stay; the new form's printed keywords and text are added. It happens where the Quest completes, mid-fight included, on the fighting body, and the board card follows. A change to what the minion does is always an evolve and is worded \"When <goal>, **Evolve** into **X**.\" (R-EVOLVE-TEXT-01; an Evolve minion is not a Quest, R-EVOLVE-NOT-QUEST-01), never \"becomes\"; it plays the evolve animation like any other. The evolved card carries no Quest.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30 (answering the listed assumptions: progress counts only while the minion is on your board; a reward that cannot resolve mid-combat waits for the next Shop; evolve keeps stats and happens mid-combat; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric rewards; a Gilded one whose reward is a card gives one Gilded copy)", quote: "Assumptions look good. Gilded hibernstor would grant a gilded griff though" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "Come up with a name for flashovers base form. Flashover will be evolved. Make stopwatch an evolved form" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30 (on Flashover)", quote: "a minion like should \"becomes xyz\" should always be considered evolve, instead." },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts evolveBoardCard (the same swap as an ascend); packages/core/src/combat/simulate.ts (the ascension queue)" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it.",
    example: "A 14/20 Silverback with Ward triggers its tenth Rally mid-fight: it is now a 14/20 Kong with Ward, Flurry and Cleave, and it is a 14/20 Kong on the board after the fight.",
    contentIds: ["b2_silverback", "b2_kong", "dm_sparky", "dm_pitlord", "d2_towncrier", "d2_herald", "d2_flashover", "d2_flashover_lit", "dw_youngthane", "dw_warthane", "dw_vaultguard", "dw_vaultlord", "n2_stopwatch", "n2_stopwatch_done"],
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/minionQuest.test.ts", "packages/sim/src/minionQuest.test.ts", "packages/sim/src/cascadesBeasts.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-VAULT-LORD-01",
    title: "Vault Lord: when it is attacked, both neighbours gain the attacker's Attack for this combat",
    statement: "Vault Lord has Taunt and Resilient Ward. Each swing really aimed at it gives both living adjacent minions the attacker's current Attack, after the attacker's Rally and before the hit lands, for this combat only. A swing a Decoy takes does not count; the follow-up that then reaches it does. Cleave and splash hits do not count. Each Flurry swing counts. Gilded gives double. It works the same on both sides.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-23 (planner screenshot of Vault Lord)", quote: "why is vault lord not showing this text in game? [...] we need to make sure the evolved texts are carried from the planner. please fix this" },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (the VAULT LORD step of the swing); packages/core/src/effects/factories.ts whenAttackedGiveAttackAdjacent" },
    ],
    currentBehaviour: "Conforms from 2026-12-23. Builder readings the owner has not confirmed: the Attack is read after the attacker's Rally; Gilded doubles it.",
    example: "A 9/9 enemy attacks your Vault Lord standing between a 2/2 and a 5/5. They become 11/2 and 14/5, then the hit lands on the Resilient Ward.",
    contentIds: ["dw_vaultlord"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/evolvedForms.test.ts"], lastVerifiedAt: "2026-12-23" },
  },
  {
    id: "R-MINIONQUEST-05",
    title: "A \"minions of its type\" Quest rolls its type when the card shows up",
    statement: "A Quest that counts \"minions of its type\" (Triple Seeker) rolls its type when the copy shows up: on its Shop offer, where the type is printed before you buy, or the moment it reaches your hand another way. The type comes from the types in the game, on the seeded run cursor. Each copy rolls its own. The roll survives the buy, the hand, the board and a save, is not rolled again while the Quest is open (each reset re-rolls it, R-MINIONQUEST-REROLL-01), and does not change the minion's own type. Only minions of that type played from hand count.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30", quote: "Has a random type every time it shows up" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "remove the \"has a different type every time it shows up\" text so it just says the quest" },
      { kind: "card-text", ref: "n2_tripleseeker", quote: "**Quest:** play **6** minions of its type. **Reward:** get a **Triple Reward**. (This card can't be Gilded.)" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts syncMinionQuestTypes" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. Builder reading the owner has not confirmed: a copy that reaches the hand without a Shop offer rolls there.",
    contentIds: ["n2_tripleseeker"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/cascadesNeutrals.test.ts", "packages/sim/src/minionQuest.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  {
    id: "R-MINIONQUEST-SURVIVE-01",
    title: "\"Survive a turn\" counts only when the minion did not die in that turn's combat",
    statement: "A \"survive a turn\" Quest (Time Capsule) counts one at Start of Turn for a minion on your board that did not die in the combat before. If it died, nothing is counted and nothing is paid: it keeps its count and tries again next turn. A minion that died and came back through Rise or Rebirth did die.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-15", quote: "time capsule bug -> it needs to NOT die the combat before. it is currently just triggering next turn no matter what" },
      { kind: "card-text", ref: "n2_timecapsule", quote: "**Quest:** survive a turn. **Reward:** **Discover** a minion from the tier above you." },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts minionQuests (died); packages/sim/src/minionQuest.ts carryBackMinionQuests, tickMinionQuestTurns" },
    ],
    currentBehaviour: "Conforms from 2026-12-15. Before, it counted every Start of Turn on the board, so it always paid the next turn. Builder reading the owner has not confirmed: a Rise or Rebirth counts as dying.",
    contentIds: ["n2_timecapsule"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/cascadesNeutrals.test.ts"], lastVerifiedAt: "2026-12-15" },
  },
  {
    id: "R-ROOKIE-TIERS-01",
    title: "Season 1's Rookie Discovers a Kobold from Tier 2 or 3",
    statement: "Season 1's Rookie (Quest: get 6 Rubies) rewards a Discover of a Kobold from Tier 2 or Tier 3. Both tiers are in one pool, so an offer can mix them. Gilded: two such Discovers.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner 2026-12-24", quote: "Change rookie to discover a t2 or t3 instead of just t3" },
      { kind: "owner-chat", ref: "Owner 2026-12-24", quote: "Change rookie to 6 rubies for the quest instead of 4." },
      { kind: "code", ref: "packages/content/src/cards/set6/kobolds.ts (fork of k_rookieminer: minTier 2)" },
    ],
    contentIds: ["s6_k_rookieminer"],
    example: "Your sixth Ruby lands with Rookie on the board. The Discover can show Scrapper (Tier 2) beside Pickles (Tier 3).",
    enforcement: { kind: "scenario", refs: ["packages/sim/src/season1Kobolds.test.ts"], lastVerifiedAt: "2026-12-24" },
  },
  {
    id: "R-MINIONQUEST-RUBIES-01",
    title: "A \"get N Rubies\" Quest counts a Ruby won in a fight on that Ruby's beat, once",
    statement: "A Ruby that reaches your hand during a fight (a Rally, an Avenge, a re-fired Shout, a random Ruby, a Gem Sage's copy) counts toward a \"get N Rubies\" Quest the moment it flies to your hand, one count per Ruby, and the tally moves on that beat. The Ruby is still added to your hand when the fight settles, and that does not count it again. Like every combat count, a Quest minion that died earlier in the fight does not count it (R-MINIONQUEST-02).",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-03", quote: "I'm pretty sure some of our cascades evolve minions also aren't tracking data in real time and we definitely need them to. That is our standard is real time updating." },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (the onGetRuby listener beside tickMinionQuests); packages/sim/src/minionQuest.ts withMinionQuestKindHeld; packages/sim/src/reducer.ts (the three combat Ruby mints at settle)" },
    ],
    currentBehaviour: "Conforms, FIXED 2026-12-03: the goal had no combat half, so the tally stood still for the whole fight and caught up at settle, and a Ruby won after the Quest minion died still counted. Builder reading the owner has not confirmed: a Ruby the full hand drops at settle still counted when it flew to the hand. Cascades only (Set 5, not live).",
    example: "Rookie is at 2 of 10. Tunneller Rik Rallies twice in the fight: the tally reads 3 on the first Ruby and 4 on the second, and it is 4 after the fight.",
    contentIds: ["k_rookieminer"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/cascadesRubyQuestCombat.test.ts"], lastVerifiedAt: "2026-12-03" },
  },
  {
    id: "R-EVOLVE-TEXT-01",
    title: "An Evolve minion prints only \"When <goal>, Evolve into X\"; Evolve is a keyword pill and the evolved card is the hover reference",
    statement: "Every Evolve minion prints exactly \"When <goal>, **Evolve** into **<Name>**.\" (any keyword it already has, such as Taunt, stays in front; until 2026-12-19 it read \"**Quest:** <goal>. **Reward:** **Evolve** into **<Name>**.\", R-EVOLVE-NOT-QUEST-01). The Reward never restates what the evolved form does, on the plain or the Gilded card: the evolved card shows as the hover reference beside the Quest minion and carries that text. The live Quest counter and countdown still print as before. Evolve is a keyword: its pill and its Compendium glossary row read \"The minion permanently changes into the referenced evolution.\"",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-18/19 (Quest / Evolve split): Evolve minions are no longer Quests; text \"When <goal>, Evolve into X.\" with the approved wording per card" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-03", quote: "all evolve minions should just say Reward: Evolve into X. and then the reference is the evolution. Evolve should be a keyword that says 'The minion permanently changes into the referenced evolution.'" },
      { kind: "card-text", ref: "b2_silverback", quote: "**Quest:** trigger **10 Rallies**. **Reward:** **Evolve** into **Kong**." },
      { kind: "code", ref: "packages/content/src/cards/set5/*.ts (the seven evolve Quest texts); packages/ui/src/keywordGlossary.ts (the evolve entry); packages/ui/src/rulesWiki/kwBuild.ts (the evolve answer)" },
    ],
    currentBehaviour: "Conforms as of 2026-12-19 (the When wording). Every Evolve minion is Cascades: Silverback, Sparky, Earphones, Suulo, Young Thane, Vault Guard, Little Batty and Pocket Watch.",
    example: "Suulo reads \"When you cast 12 Shop spells in combat, Evolve into Flashover.\" Hovering it shows the Flashover card beside it and an Evolve pill.",
    contentIds: ["b2_silverback", "dm_sparky", "d2_towncrier", "d2_flashover", "dw_youngthane", "dw_vaultguard", "k_littlebatty", "n2_stopwatch"],
    enforcement: { kind: "scenario", refs: ["packages/ui/src/detectCardKeywords.test.ts"], lastVerifiedAt: "2026-12-03" },
  },
  // ── THE QUEST / EVOLVE SPLIT (owner design 2026-12-18/19) ──
  {
    id: "R-MINIONQUEST-RESET-01",
    title: "A Quest resets at the start of the next turn after it completes, and can complete again",
    statement: "After a Quest minion completes and pays, its Quest resets at the start of the next turn: the count goes back to 0 and it can complete and pay again. A Quest that completes in the Shop stays complete for the rest of that turn and resets at the next Start of Turn. One that a fight or End of Turn fills is paid at the next Start of Turn and resets on that same Start of Turn, so it counts again that turn. A Quest that a Start of Turn count fills (Time Capsule) completes that turn and resets at the next one. A paid Gilded copy a triple made resets the same way, in hand or on the board. Bounty Board pays again on every completion. Evolve minions never reset.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-18/19 (Quest / Evolve split), item 2", quote: "after completing, the Quest resets at the start of the next turn" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts startOfTurnMinionQuests, resetMinionQuests; packages/sim/src/reducer.ts (the Start of Turn quest pass)" },
    ],
    currentBehaviour: "Conforms from 2026-12-19. Before, a Quest paid once and the Again! spell (now archived) reset it. Builder reading the owner has not confirmed: a Quest a fight fills resets on the Start of Turn that pays it (not one turn later).",
    example: "Piggy (\"Sell 6 minions. Reward: +1 max Gold.\") completes on the sixth sale: +1 max Gold, and it reads complete for the rest of the turn. At the next Start of Turn it reads 0/6, and six more sales pay +1 max Gold again.",
    contentIds: ["b2_packmother", "b2_hibernator", "dm_smallprint", "dm_moshmellows", "dw_piggy", "dw_goldminer", "k_rookieminer", "n2_timecapsule", "n2_tripleseeker", "n2_whitebeltwalter", "n2_gilligan"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/questEvolveSplit.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-MINIONQUEST-OVERFLOW-01",
    title: "Progress after a Quest completes and before it resets is lost",
    statement: "A completed Quest counts nothing until it resets: more of the same behaviour in the meantime (the rest of that turn, its fight) does not count, and nothing past the goal carries into the reset. The reset always starts at 0.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-18/19 (Quest / Evolve split), item 2", quote: "Progress after completion and before the reset is lost" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts minionQuestArmed (a paid Quest does not count), resetMinionQuests (back to 0)" },
    ],
    currentBehaviour: "Conforms from 2026-12-19.",
    example: "Piggy at 5 of 6 sells four minions in one turn: the first sale completes it, the other three count nothing, and at the next Start of Turn it reads 0/6.",
    contentIds: ["b2_packmother", "dw_piggy"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/questEvolveSplit.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-EVOLVE-NOT-QUEST-01",
    title: "Evolve minions are not Quests: \"When <goal>, Evolve into X\", and nothing that reads Quests counts them",
    statement: "A minion that evolves when it reaches a goal is an Evolve minion, not a Quest minion. Its text is \"When <goal>, **Evolve** into **X**.\" (R-EVOLVE-TEXT-01). It does not count as a Quest for anything: Questie never Discovers it, and it never resets. An effect pays for an Evolve only when its text names Evolves (Bounty Board, R-BOUNTY-EVOLVE-01). Its tally under the card still shows the live count.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-18/19 (Quest / Evolve split), items 1, 3 and 4", quote: "Evolve minions do NOT count as Quests for anything" },
      { kind: "code", ref: "packages/core/src/types.ts isQuestMinion / isEvolveMinion; packages/sim/src/recruit.ts discoverFilter('quest') (Questie)" },
    ],
    currentBehaviour: "Conforms from 2026-12-19. Before, Questie could offer an Evolve minion. From 2026-12-19 to 2026-12-27 an Evolve paid no Bounty Board Gold; the owner then had the rune name Evolves (R-BOUNTY-EVOLVE-01).",
    example: "Questie can offer Piggy, a Quest minion. It can never offer Pocket Watch, an Evolve minion.",
    contentIds: ["b2_silverback", "dm_sparky", "d2_towncrier", "d2_flashover", "dw_youngthane", "dw_vaultguard", "k_littlebatty", "n2_stopwatch", "rune_bounty_board", "rune_questie"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/questEvolveSplit.test.ts", "packages/sim/src/cascadesNeutrals.test.ts", "packages/ui/src/detectCardKeywords.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-MINIONQUEST-REROLL-01",
    title: "Triple Seeker re-rolls its type each time its Quest resets",
    statement: "A \"minions of its type\" Quest (Triple Seeker) rolls a new type each time its Quest resets: a plain random pick from the same pool as its first roll (the run's types), on the seeded run cursor. It can roll the same type twice in a row. An open Quest never re-rolls. The printed text shows the current type.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-18/19 (Quest / Evolve split), item 8", quote: "re-rolls each time its Quest resets, so it isn't the same tribe every time" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts resetMinionQuests (ownTypePool)" },
    ],
    currentBehaviour: "Conforms from 2026-12-19. Before, the type never changed after the first roll.",
    example: "A Triple Seeker that wanted Beasts pays its Triple Reward. At the next Start of Turn it reads 0/5 and wants Dragons (or Beasts again).",
    contentIds: ["n2_tripleseeker"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/questEvolveSplit.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-RICOCHET-01",
    title: "Ricochet: when this attacks, half its damage (rounded up) also hits 2 random other enemy minions, in the swing's clash",
    statement: "Ricochet (badge RC) triggers when its minion attacks, once per swing. Half the damage the swing deals its target (Attack, doubled by a Critical Strike), rounded up, is also dealt to 2 distinct random enemy minions still standing, never the swing's target and never the hero, picked on the fight's seeded stream. With one other enemy it hits that one; with none, nothing. Each hit is ordinary damage dealt by the attacker: a Ward absorbs it, the struck minions do not hit back, and a kill is the attacker's. It is part of the swing's simultaneous clash, like Cleave: its hits land after the main hit and the retaliation, and its deaths resolve with the clash's, where Cleave's sit (splash victims, then the target, then the attacker). Combat only, both sides alike. Pit Lord has it instead of Cleave; it is in no keyword grant pool.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "i want a new type of keyword - collateral damage -> half of this minion's damage is also dealt to 2 random enemy minions. give pitlord collateral damage instead of cleave, adn make an animation for this effect as it'll be re-used." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "call the keyword Quake instead of collateral damage" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "let's try ricochet" },
      { kind: "card-text", ref: "dm_pitlord", quote: "**Ricochet.**" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "remove the deals 4 dmg to all enemies thing from pit lord, so he's just Ricochet." },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (the Ricochet block in the clash, `tagRicochetHit`); packages/core/src/types.ts (RICOCHET_TARGETS, ricochetSplashAmount); packages/ui/src/ricochetFx/; packages/ui/src/choreo/channels/ricochetHits.ts" },
    ],
    currentBehaviour: "Conforms. Built 2026-11-30 for Cascades (Set 5, not live). Builder readings the owner has not confirmed: the glossary wording; it triggers on attacking only; the amount is half the swing's damage (Crit included) rounded up, read before the target's Ward; it never hits the target or the hero; the targets are minions still standing when the splash lands (a neighbour Cleave already felled is not picked; one Cleave hit and left standing can be, and takes both); Execute rides it as it rides Cleave's splash; its deaths resolve with the clash's, splash victims first; Engraved keeps it like Cleave; it is in no grant pool, Discover, rune or hero power.",
    example: "A 7 Attack Pit Lord attacks a Taunt with four other enemies on the board: the Taunt takes 7, and two of the other four, picked at random, take 4 each. Neither hits back.",
    contentIds: ["dm_pitlord", "dm_sparky"],
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/ricochet.test.ts", "packages/ui/src/choreo/ricochetBeat.test.ts", "packages/sim/src/cascadesDemonsDragons.test.ts"], lastVerifiedAt: "2026-11-30" },
  },
  {
    id: "R-CHARGE-01",
    title: "Charge: the hit back a minion takes during its own attack is halved, rounded down",
    statement: "Charge (badge CH) halves the damage its minion takes from the hit back of the minion it attacks, during its own swing, rounded down (a 1 Attack hit back deals 0). Nothing else is halved: not a hit it takes when it is attacked, not effect or spell damage. A Ward on it still takes the halved hit; a hit back halved to 0 is no hit, so it pops no Ward and carries no Execute (the Execute is not spent). A defender's Execute rides any halved hit of 1 or more. Immune takes nothing either way. A Gilded Charge is the same keyword (no doubling). Combat only, both sides alike. Distinct from the summon param `charge: true` (\"attacks immediately\").",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-19 (Location Builder board, Charlie)", quote: "charge - new keyword, this minion takes 50% damage while attacking." },
      { kind: "owner-chat", ref: "Owner pick 2026-12-19 (Charge + Decoy concept page)", quote: "Keywords + animations" },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (the retaliation in the clash, `tagChargeHit`); packages/core/src/types.ts (chargeCounterDamage, CHARGE_HALVED_KEY); packages/ui/src/chargeDecoy/" },
    ],
    currentBehaviour: "Conforms from 2026-12-19. No live card carries it yet. Builder readings the owner has not confirmed: only the defender's hit back during its own swing is halved (not damage taken when attacked, not effects); rounding is down (from the owner's concept example, a 3/1 into a 1 Attack defender takes 0); a hit halved to 0 leaves a Ward up and carries no Execute; Engraved keeps it.",
    example: "A 3/1 Charge attacks a 1/3: it takes 0 and lives. A 3/20 Charge attacks a 5/40: it takes 2.",
    contentIds: [],
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/chargeDecoy.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-DECOY-01",
    title: "Decoy: when summoned, the next enemy attack at its side hits it first; if that kills it, the attacker then attacks its first target",
    statement: "Decoy (badge DY) arms when its minion is SUMMONED in combat (any summon, a Rise or Rebirth return included); a Decoy on the opening board never arms. The next enemy attack aimed at its side is redirected onto it, whatever it was aimed at (a Taunt included), and the Decoy is spent; a swing already aimed at it spends it too. Several Decoys step in in the order they were summoned, one attack each; a Stealthed one keeps its place, a dead one is dropped. If that swing kills the Decoy (a Rise that undoes the death still counts) and the attacker still stands, the attacker makes a separate attack (its own wind-up and triggers, one swing, never redirected again) at the target it first aimed at, if that target is still on the board and attackable. If the Decoy survives, the attack ends. An aimed swing (a vanguard golem, a forced strike) is never redirected. Combat only, both sides alike, on the fight's seeded stream.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Owner design 2026-12-19 (Location Builder board, Isaac)", quote: "When this minion is summoned, the attacker hits this first. if it kills it, it then attacks its first target, too." },
      { kind: "owner-chat", ref: "Owner pick 2026-12-19 (Charge + Decoy concept page)", quote: "Keywords + animations" },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts (`pendingDecoys`, `takeDecoy`, the redirect and follow-up in `performAttack`); packages/core/src/types.ts (attack.decoyFrom / attack.followUp); packages/ui/src/chargeDecoy/" },
    ],
    currentBehaviour: "Conforms from 2026-12-19. No live card carries it yet. Builder readings the owner has not confirmed: a Decoy on the opening board never arms (\"when summoned\"); a Rise or Rebirth return re-arms it (a Rise is a summon, owner 2026-08-12); Decoy beats Taunt for that one attack; first summoned, first to step in; the follow-up is one swing and never redirected; a Flurry attacker's second swing still follows; Engraved keeps it.",
    example: "A Decoy Imp is summoned while the enemy's 3/100 is about to swing at your Taunt. The swing hits the Imp instead and kills it, so the 3/100 settles, then attacks your Taunt in a new attack.",
    contentIds: [],
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/chargeDecoy.test.ts"], lastVerifiedAt: "2026-12-19" },
  },
  {
    id: "R-EVOLVE-FLURRY-01",
    title: "An Evolve earned by the first attack of a Flurry happens before the second attack",
    statement: "When the first attack of a Flurry fills a minion's Evolve, the minion evolves between the two attacks, once everything the first attack set off has settled. The second attack is made with the new form: its keywords, Rally and other effects are already active. This holds for the attacker and for every other minion on either side whose count that attack filled, and for every other mid-fight transform (Tara, Spirit Pup). A Flurry gained by evolving does not add an attack to the one that earned it.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Ascent project chat, 2026-12-31", quote: "also evolve should happen mid-flurry attack and effects should take hold then as well, not after a flurry's double attack." },
      { kind: "code", ref: "packages/core/src/combat/simulate.ts performAttack (flushAscensions between the swings)" },
    ],
    currentBehaviour: "Conforms from 2026-12-31. Before, every transform waited for the whole attack, so a Flurry's second attack was made with the old form. A Flurry attack made inside another minion's attack (a minion that attacks immediately) still waits until that outer attack reaches a clean moment, so no minion changes in the middle of its own attack. Builder readings the owner has not confirmed: Tara and Spirit Pup follow the same timing; a Flurry gained by evolving starts with the next attack.",
    example: "A Silverback with Flurry triggers its last Rally on its first attack. It becomes Kong, then attacks again as Kong: the Rally gives your Beasts +8/+8 and Cleave hits the neighbours.",
    contentIds: ["b2_silverback", "s6_b2_silverback", "b2_kong"],
    enforcement: { kind: "scenario", refs: ["packages/core/src/combat/minionQuest.test.ts"], lastVerifiedAt: "2026-12-31" },
  },
  {
    id: "R-EVOLVE-ART-01",
    title: "An evolving minion shows its old art until the flip, and its new art from then on, in every phase",
    statement: "A minion that evolves is drawn as the card it was until its evolve animation turns edge-on, and as its new form from that moment on. This holds for every card that evolves, also when several cards evolve into the same form. An evolve that happened in a fight is over when the fight is left: the next Shop shows the new form from its first frame and does not play the evolve again, however the fight was left.",
    domain: "keywords",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Ascent project chat, 2026-12-31", quote: "also some evolve weirdness when a minion evoles in combat with their art showing early sometimes, then in shop showing old art til mouseover" },
      { kind: "code", ref: "packages/ui/src/questFx/questFxConfig.ts questEvolveSource (every card behind a form); packages/ui/src/Unit.tsx (the held face); packages/sim/src/reducer.ts settleCombat (`shown`: no Shop stamp for a fight's evolve)" },
    ],
    currentBehaviour: "Conforms from 2026-12-31. Before, only one card per evolved form was known, so Season 1's Silverback, Sparky and Smolder showed their new art at the start of the animation; and a fight left before its result was settled made the next Shop put the old card back.",
    example: "Season 1's Silverback fills its count in a fight: it shakes and lifts as Silverback, and turns over as Kong. The next Shop opens before the hero strike has landed (Versus): it opens with Kong on your board.",
    contentIds: ["s6_b2_silverback", "s6_dm_sparky", "s6_d2_flashover"],
    enforcement: { kind: "scenario", refs: ["packages/ui/src/questFx/evolveKeywords.test.tsx", "packages/sim/src/minionQuest.test.ts"], lastVerifiedAt: "2026-12-31" },
  },
];
